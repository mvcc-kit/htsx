import { beforeAll, describe, expect, it } from 'bun:test'
import path from 'node:path'
import { assetWithRange, cloudflare, cloudflarePlatform, type WorkerContext } from '../adapter-cloudflare'
import { assetsFromDir, buildCloudflare, parseJsonc, validateWrangler } from '../adapter-cloudflare-build'
import { VENDOR_PATH } from '../index'
import { page } from '../testing'
import { workerApp } from './fixtures/site/app'
import worker from './fixtures/site/worker'

const ROOT = path.join(import.meta.dir, 'fixtures', 'site')
const OUT = path.join(ROOT, '.htsx', 'cloudflare')
const MANIFEST = 'cloudflare-manifest.json'
// lido antes de qualquer build: confere que o arquivo versionado (importado pelo worker.ts) está em dia
const committedManifest = await Bun.file(path.join(ROOT, MANIFEST)).json()

describe('modo Cloudflare: wrangler', () => {
  it('lê JSONC com comentários, "//" dentro de string e vírgula no fim', () => {
    expect(parseJsonc('{ // c\n "a": "http://x", /* b */ "b": [1,], }')).toEqual({ a: 'http://x', b: [1] })
  })

  it('aponta cada erro de configuração com a correção', () => {
    const errs = validateWrangler({ main: 'w.ts', site: {}, assets: { directory: 'dist' } }, 'wrangler.jsonc', path.join(ROOT, '.htsx/cloudflare'), ROOT)
    expect(errs).toEqual([
      'tire "site" de wrangler.jsonc: Workers Sites foi substituído por Static Assets ("assets")',
      'defina "assets.binding" (ex.: "ASSETS") em wrangler.jsonc para o Worker ler as páginas pré-renderizadas',
      '"assets.directory" em wrangler.jsonc é "dist", mas o build grava em ".htsx/cloudflare"; use o mesmo caminho',
      'adicione "compatibility_flags": ["nodejs_als"] em wrangler.jsonc: o htsx usa AsyncLocalStorage para o contexto da requisição',
    ])
    expect(validateWrangler({ assets: { binding: 'ASSETS' } }, 'w.json', OUT, ROOT)).toEqual(['defina "main" em w.json (o Worker), ou tire "assets.binding" se o site for só estático'])
  })
})

describe('modo Cloudflare: build', () => {
  let result: Awaited<ReturnType<typeof buildCloudflare>>
  beforeAll(async () => { result = await buildCloudflare(workerApp, { root: ROOT, manifest: MANIFEST }) })

  it('pré-renderiza o que pode e deixa o resto para o Worker', () => {
    expect([...result.manifest.prerendered].sort()).toEqual(['/', '/about', '/blog', '/blog/ola', '/blog/segundo-post'])
    expect(result.dynamic).toEqual(['/contato', '/ola'])
  })

  it('manifesto do fixture está em dia (o worker.ts importa ele)', async () => {
    expect(committedManifest).toEqual(result.manifest)
  })

  it('_headers com vendor immutable + os do projeto; _redirects; .assetsignore', async () => {
    const headers = await Bun.file(path.join(OUT, '_headers')).text()
    expect(headers).toBe(`/*\n  X-Frame-Options: DENY\n\n${VENDOR_PATH}*\n  Cache-Control: public, max-age=31536000, immutable\n  X-Robots-Tag: noindex\n\n/_htsx/partial/*\n  Cache-Control: public, max-age=300, stale-while-revalidate=86400\n  X-Robots-Tag: noindex\n`)
    expect(await Bun.file(path.join(OUT, '_redirects')).text()).toBe('/x-antigo /about 301\n/antigo /about 308\n')
    expect(await Bun.file(path.join(OUT, '.assetsignore')).text()).toBe('_worker.js\n_routes.json\n')
    expect(await Bun.file(path.join(OUT, 'robots.txt')).exists()).toBe(true)
  })

  it('_headers dentro de static/ → erro', async () => {
    const tmp = path.join(import.meta.dir, '..', '.cache', 'adapters', 'cf-bad')
    await Bun.write(path.join(tmp, 'static', '_headers'), '')
    await expect(buildCloudflare(workerApp, { root: tmp, wrangler: false })).rejects.toThrow('htsx: _headers deve ficar na raiz do projeto, não em static/')
  })
})

describe('modo Cloudflare: Worker', () => {
  let env: { ASSETS: Awaited<ReturnType<typeof assetsFromDir>>; SAUDACAO: string }
  const fromAssets: string[] = []
  const waited: unknown[] = []
  const ctx: WorkerContext = { waitUntil: p => { waited.push(p) } }
  const call = (p: string, init?: RequestInit) => worker.fetch(new Request('https://site.dev' + p, init), env, ctx)

  beforeAll(async () => {
    await buildCloudflare(workerApp, { root: ROOT, manifest: MANIFEST })
    const assets = await assetsFromDir(OUT)
    env = { ASSETS: { fetch: r => { fromAssets.push(new URL(typeof r === 'string' ? r : r.url).pathname); return assets.fetch(r) } }, SAUDACAO: 'Olá do Worker' }
  })

  it('página pré-renderizada vem do binding de assets', async () => {
    const res = await call('/about')
    expect(fromAssets).toEqual(['/about'])
    expect(await (await page(res)).text('h1')).toBe('Sobre')
  })

  it('barra no fim de página pré-renderizada → 308', async () => {
    const res = await call('/about/?x=1')
    expect(res.status).toBe(308)
    expect(res.headers.get('location')).toBe('/about?x=1')
  })

  it('rota dinâmica lê env e usa ctx.waitUntil via cloudflarePlatform', async () => {
    const res = await call('/ola')
    expect(await (await page(res)).text('p')).toBe('Olá do Worker')
    expect(waited.length).toBe(1)
  })

  it('ação de formulário no Worker', async () => {
    const post = (email: string) => call('/contato', { method: 'POST', body: new URLSearchParams({ email }), headers: { origin: 'https://site.dev' } })
    const bad = await post('x')
    expect(bad.status).toBe(400)
    expect(await (await page(bad)).text('[role=alert]')).toBe('E-mail inválido')
    expect(await (await page(await post('a@b.com'))).text('p')).toBe('Recebido')
  })

  it('sem o binding → erro com o trecho do wrangler', async () => {
    const w = cloudflare(workerApp, { manifest: { prerendered: ['/about'] } })
    await expect(w.fetch(new Request('https://x/about'), {}, ctx)).rejects.toThrow('htsx: binding "ASSETS" não existe no env; declare "assets": { "binding": "ASSETS", "directory": ".htsx/cloudflare" } no wrangler.jsonc')
  })

  it('cloudflarePlatform fora do Worker explica o motivo', () => {
    expect(() => cloudflarePlatform({ platform: undefined, prerendering: true })).toThrow(/não existe no prerender/)
    expect(() => cloudflarePlatform({ platform: undefined, prerendering: false })).toThrow(/rode o app com cloudflare\(app\)/)
  })

  it('página pré-renderizada com acento no caminho vem dos assets', async () => {
    const { defineApp, route } = await import('../app')
    const tmp = path.join(import.meta.dir, '..', '.cache', 'adapters', 'cf-acento')
    const app = defineApp({ prerender: true, routes: [route('/olá', { page: () => <p>oi</p> })] })
    const r = await buildCloudflare(app, { root: tmp, wrangler: false, vendor: false })
    expect(r.manifest.prerendered).toEqual(['/olá'])
    const seen: string[] = []
    const assets = await assetsFromDir(r.outDir)
    const w = cloudflare(app, { manifest: r.manifest })
    const res = await w.fetch(new Request('https://x/ol%C3%A1'), { ASSETS: { fetch: (q: Request | string) => { seen.push('assets'); return assets.fetch(q) } } }, ctx)
    expect(seen).toEqual(['assets'])
    expect(await res.text()).toBe('<p>oi</p>')
  })

  it('barra no fim de página pré-renderizada com acento → 308 com o caminho codificado', async () => {
    const { defineApp, route } = await import('../app')
    const app = defineApp({ prerender: true, routes: [route('/olá', { page: () => <p>oi</p> })] })
    const w = cloudflare(app, { manifest: { prerendered: ['/olá'] } })
    const res = await w.fetch(new Request('https://x/ol%C3%A1/?a=1'), { ASSETS: { fetch: async () => new Response('') } }, ctx)
    expect(res.status).toBe(308)
    expect(res.headers.get('location')).toBe('/ol%C3%A1?a=1')
  })

  it("trailingSlash: 'always': o Worker segue a mesma barra do app, sem redirecionar em laço", async () => {
    const { defineApp, route } = await import('../app')
    const app = defineApp({ trailingSlash: 'always', routes: [route('/sobre', { prerender: true, page: () => <p>oi</p> })] })
    const w = cloudflare(app, { manifest: { prerendered: ['/sobre'] } })
    const env = { ASSETS: { fetch: async () => new Response('<p>oi</p>') } }
    const withSlash = await w.fetch(new Request('https://x/sobre/'), env, ctx)
    expect(withSlash.status).toBe(200)
    const without = await w.fetch(new Request('https://x/sobre?a=1'), env, ctx)
    expect(without.status).toBe(308)
    expect(without.headers.get('location')).toBe('/sobre/?a=1')
    expect((await app.respond(new Request('https://x/sobre?a=1'))).headers.get('location')).toBe('/sobre/?a=1')
  })
})


describe('modo Cloudflare: assetWithRange (vídeo e áudio do Static Assets)', () => {
  const BYTES = Uint8Array.from({ length: 100_000 }, (_, i) => i % 251)
  // Como o Static Assets: ignora Range e devolve o arquivo inteiro, em pedaços, com tamanho e ETag forte.
  const assets = {
    fetch: async (q: Request | string) => {
      const req = typeof q === 'string' ? new Request(q) : q
      if (req.headers.get('if-none-match') === '"v1"') return new Response(null, { status: 304, headers: { etag: '"v1"' } })
      const chunks = [BYTES.subarray(0, 30_000), BYTES.subarray(30_000, 64_000), BYTES.subarray(64_000)]
      const body = req.method === 'HEAD' ? null : new ReadableStream<Uint8Array>({ pull(c) { const n = chunks.shift(); n ? c.enqueue(n) : c.close() } })
      return new Response(body, { headers: { 'content-type': 'video/mp4', 'content-length': String(BYTES.length), etag: '"v1"' } })
    },
  }
  const get = (range?: string, extra: Record<string, string> = {}, method = 'GET') =>
    assetWithRange(new Request('https://x/exemplos/a.mp4', { method, headers: { ...(range ? { range } : {}), ...extra } }), assets)

  it('o meio do arquivo, atravessando pedaços: 206 só com os bytes pedidos', async () => {
    const res = await get('bytes=29990-64009')
    expect(res.status).toBe(206)
    expect(res.headers.get('content-range')).toBe('bytes 29990-64009/100000')
    expect(res.headers.get('content-length')).toBe('34020')
    expect(res.headers.get('accept-ranges')).toBe('bytes')
    expect(res.headers.get('content-type')).toBe('video/mp4')
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(BYTES.slice(29990, 64010))
  })

  it('do ponto até o fim, os últimos N bytes e fim além do arquivo', async () => {
    const aberto = await get('bytes=99000-')
    expect(aberto.headers.get('content-range')).toBe('bytes 99000-99999/100000')
    expect(new Uint8Array(await aberto.arrayBuffer())).toEqual(BYTES.slice(99000))
    const sufixo = await get('bytes=-10')
    expect(sufixo.headers.get('content-range')).toBe('bytes 99990-99999/100000')
    expect(new Uint8Array(await sufixo.arrayBuffer())).toEqual(BYTES.slice(99990))
    const alem = await get('bytes=0-999999')
    expect(alem.status).toBe(206)
    expect(alem.headers.get('content-range')).toBe('bytes 0-99999/100000')
  })

  it('sem Range, com vários intervalos, intervalo invertido ou If-Range vencido: arquivo inteiro, avisando que aceita Range', async () => {
    for (const res of [await get(), await get('bytes=0-1,5-6'), await get('bytes=9-3'), await get('bytes=0-9', { 'if-range': '"v0"' })]) {
      expect(res.status).toBe(200)
      expect(res.headers.get('accept-ranges')).toBe('bytes')
      expect((await res.arrayBuffer()).byteLength).toBe(100_000)
    }
    expect((await get('bytes=0-9', { 'if-range': '"v1"' })).status).toBe(206)
  })

  it('começo além do fim → 416 com o tamanho; HEAD → 206 sem corpo; 304 e 404 passam como vieram', async () => {
    const fora = await get('bytes=100000-')
    expect(fora.status).toBe(416)
    expect(fora.headers.get('content-range')).toBe('bytes */100000')
    const head = await get('bytes=0-9', {}, 'HEAD')
    expect(head.status).toBe(206)
    expect(head.body).toBeNull()
    expect((await get('bytes=0-9', { 'if-none-match': '"v1"' })).status).toBe(304)
    const missing = await assetWithRange(new Request('https://x/nada.mp4', { headers: { range: 'bytes=0-9' } }), { fetch: async () => new Response('não', { status: 404 }) })
    expect(missing.status).toBe(404)
  })

  it('arquivo comprimido ou sem tamanho: segue como veio (o intervalo seria do comprimido)', async () => {
    const gz = await assetWithRange(new Request('https://x/a.txt', { headers: { range: 'bytes=0-9' } }), { fetch: async () => new Response('abc', { headers: { 'content-encoding': 'gzip', 'content-length': '3' } }) })
    expect(gz.status).toBe(200)
    expect(gz.headers.get('accept-ranges')).toBeNull()
    const semTamanho = await assetWithRange(new Request('https://x/a.mp4', { headers: { range: 'bytes=0-9' } }), { fetch: async () => new Response(new ReadableStream()) })
    expect(semTamanho.status).toBe(200)
  })

  it('se o Static Assets já responder 206, a resposta segue intacta', async () => {
    const parcial = new Response('0123456789', { status: 206, headers: { 'content-range': 'bytes 0-9/100', 'content-length': '10' } })
    expect(await assetWithRange(new Request('https://x/a.mp4', { headers: { range: 'bytes=0-9' } }), { fetch: async () => parcial })).toBe(parcial)
  })
})
