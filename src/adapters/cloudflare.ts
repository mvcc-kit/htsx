// Modo Cloudflare Workers (runtime): o Worker atende as rotas dinâmicas e deixa os arquivos
// estáticos e as páginas pré-renderizadas com o binding de Static Assets.
// Segue o worker do adapter-cloudflare do SvelteKit. Sem APIs só do Node, exceto
// AsyncLocalStorage (flag `nodejs_als` ou `nodejs_compat` no wrangler).
import type { App, RequestEvent } from '../app/app'
import { canonicalPath } from '../app/request'

/** Mínimo do Static Assets binding (`env.ASSETS`). */
export interface AssetsFetcher {
  fetch(request: Request | string): Promise<Response>
}

/** Mínimo do ExecutionContext do Workers. */
export interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void
  passThroughOnException?(): void
}

/** `event.platform` no Cloudflare. */
export interface CloudflarePlatform<Env = Record<string, unknown>> {
  env: Env
  ctx: WorkerContext
  caches: unknown
  /** Dados de `request.cf` (país, colo, TLS...). */
  cf: unknown
}

/** Gerado por `buildCloudflare` em `.htsx/cloudflare-manifest.json`. */
export interface CloudflareManifest {
  /** Caminhos das páginas pré-renderizadas (ex.: `/sobre`). */
  prerendered: string[]
}

export interface CloudflareOptions {
  /** Nome do binding de assets no wrangler (`assets.binding`). Padrão `ASSETS`. */
  assetsBinding?: string
  manifest?: CloudflareManifest
  /** `event.dev`: mostra a pilha do erro. Só o `dev` do htsx liga. */
  dev?: boolean
}

/** Extras de quem chama, normalmente o `src/server.ts`. */
export interface WorkerFetchOptions {
  /** Valor inicial de `event.locals` nas rotas. */
  locals?: Record<string, unknown>
}

export interface Worker<Env> {
  fetch(request: Request, env: Env, ctx: WorkerContext, opts?: WorkerFetchOptions): Promise<Response>
}

/** As rotas do app como handler do Worker: `routes.fetch(request, env, ctx)` no `main` do wrangler. */
export function cloudflare<Env extends object = Record<string, unknown>>(app: App, opts: CloudflareOptions = {}): Worker<Env> {
  const binding = opts.assetsBinding ?? 'ASSETS'
  const prerendered = new Set(opts.manifest?.prerendered ?? [])
  const slash = app.options.trailingSlash ?? 'never'

  return {
    async fetch(request, env, ctx, fetchOpts) {
      // Páginas pré-renderizadas (`prerender: 'auto'` ou quando o Worker roda antes dos assets)
      if (prerendered.size && (request.method === 'GET' || request.method === 'HEAD')) {
        const url = new URL(request.url)
        let pathname = url.pathname
        try { pathname = decodeURIComponent(pathname) } catch { /* URL inválida: segue como veio */ }
        const stripped = pathname !== '/' ? pathname.replace(/\/$/, '') : pathname
        if (prerendered.has(stripped)) {
          // A mesma barra do app (`trailingSlash`), senão os dois redirecionam em sentidos opostos.
          // Location com o caminho como chegou, codificado: texto com acento não cabe no cabeçalho.
          const canonical = canonicalPath(url.pathname, slash)
          if (canonical !== url.pathname) return new Response(null, { status: 308, headers: { location: canonical + url.search } })
          const assets = (env as Record<string, unknown>)[binding] as AssetsFetcher | undefined
          if (!assets?.fetch) {
            throw new Error(`htsx: binding "${binding}" não existe no env; declare "assets": { "binding": "${binding}", "directory": ".htsx/cloudflare" } no wrangler.jsonc`)
          }
          let res = await assets.fetch(request)
          if (res.status >= 400) {
            // _headers vale para qualquer status; não deixe erro ficar em cache
            res = new Response(res.body, res)
            res.headers.set('cache-control', 'no-store')
          }
          return res
        }
      }

      const platform: CloudflarePlatform<Env> = {
        env,
        ctx,
        caches: (globalThis as { caches?: unknown }).caches,
        cf: (request as { cf?: unknown }).cf,
      }
      return app.respond(request, {
        platform: platform as unknown as Record<string, unknown>,
        getClientAddress: () => request.headers.get('cf-connecting-ip') ?? '',
        locals: fetchOpts?.locals,
        dev: opts.dev,
      })
    },
  }
}

/**
 * Arquivo do Static Assets com `Range`. O Static Assets da Cloudflare ignora `Range` e devolve o arquivo inteiro
 * (200), então o `<video>` não pula para um trecho que ainda não baixou: ao arrastar a linha do tempo, ele volta
 * para o começo, e o Safari pode nem tocar. Passe por aqui os arquivos de mídia, com o Worker antes dos assets
 * nesses caminhos (`assets.run_worker_first`). Se o Static Assets já responder 206, a resposta segue como veio.
 * Um intervalo por pedido (`bytes=0-99`, `bytes=100-`, `bytes=-100`). Vários intervalos, `If-Range` diferente da
 * ETag ou arquivo comprimido voltam inteiros (200), como a especificação permite.
 * O `env.ASSETS` não informa o tamanho (vem sem `Content-Length`), e o 206 precisa dele: com intervalo, o arquivo é
 * lido na memória do Worker. O Static Assets aceita até 25 MiB por arquivo; mídia maior fica melhor no R2.
 */
export async function assetWithRange(request: Request, assets: AssetsFetcher): Promise<Response> {
  const res = await assets.fetch(request)
  if (res.status !== 200 || res.headers.has('content-encoding')) return res
  const headers = new Headers(res.headers)
  headers.set('accept-ranges', 'bytes')
  const range = request.method === 'GET' ? /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range')?.trim() ?? '') : null
  const ifRange = request.headers.get('if-range')
  const etag = res.headers.get('etag')
  const first = range?.[1] ? Number(range[1]) : NaN
  const last = range?.[2] ? Number(range[2]) : NaN
  // Sem intervalo, intervalo que não dá para ler (fim antes do começo, vários) ou If-Range vencido: arquivo inteiro, em stream.
  if (!range || (!range[1] && !range[2]) || last < first || (ifRange !== null && (ifRange !== etag || ifRange.startsWith('W/')))) {
    return new Response(res.body, { status: 200, headers })
  }
  const file = new Uint8Array(await res.arrayBuffer())
  const size = file.byteLength
  const start = range[1] ? first : Math.max(0, size - last)
  const end = range[1] && range[2] ? Math.min(last, size - 1) : size - 1
  headers.delete('content-length')
  if (start > end) {
    headers.set('content-range', `bytes */${size}`)
    return new Response(null, { status: 416, headers })
  }
  headers.set('content-range', `bytes ${start}-${end}/${size}`)
  headers.set('content-length', String(end - start + 1))
  return new Response(file.subarray(start, end + 1), { status: 206, headers })
}

/** `event.platform` tipado. Lança erro fora do Cloudflare (ex.: no prerender do build). */
export function cloudflarePlatform<Env = Record<string, unknown>>(event: Pick<RequestEvent, 'platform' | 'prerendering'>): CloudflarePlatform<Env> {
  const p = event.platform as Partial<CloudflarePlatform<Env>> | undefined
  if (!p?.env || !p.ctx) {
    throw new Error(event.prerendering
      ? 'htsx: env do Cloudflare não existe no prerender; tire prerender da rota ou só leia env quando !event.prerendering'
      : 'htsx: event.platform não veio do Cloudflare; rode o app com cloudflare(app) no Worker')
  }
  return p as CloudflarePlatform<Env>
}
