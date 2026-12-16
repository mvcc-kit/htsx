// Content-Security-Policy pronta para o htsx. Puro: só monta o texto do cabeçalho.

export interface CspOptions {
  /** A página usa o Alpine padrão, que precisa de `unsafe-eval`. */
  alpine?: boolean
  /** Nonce desta resposta, para `<style>` e `<script>` da página. Passe também ao `<Head nonce>`. */
  nonce?: string
  /** Origens extras para `fetch`, htmx e SSE. */
  connect?: readonly string[]
  /** Origens extras de imagem. */
  images?: readonly string[]
  /** Origens extras de script (ex.: Turnstile). */
  scripts?: readonly string[]
  /** Origens extras de iframe. */
  frames?: readonly string[]
  /** Origens extras de CSS (ex.: folha de fontes de outro domínio). */
  styles?: readonly string[]
  /** Origens de fonte, além do próprio site. Sem elas, vale o `default-src 'self'`. */
  fonts?: readonly string[]
  /**
   * Libera o atributo `style="..."` (o que `style={{...}}` gera), com `style-src-attr 'unsafe-inline'`.
   * Sem isso, o navegador ignora todo estilo inline. `<style>` continua exigindo o nonce.
   */
  styleAttributes?: boolean
}

const NONCE = /^[A-Za-z0-9+/_=-]+$/
const ORIGIN = /^(?:https?:\/\/[^\s;,']+|'self'|data:|blob:)$/

function sources(extra: readonly string[] | undefined): string[] {
  for (const source of extra ?? []) {
    // `;` criaria outra diretiva, e aspas, outra palavra-chave
    if (!ORIGIN.test(source)) throw new Error(`htsx: origem inválida na CSP: ${JSON.stringify(source)}`)
  }
  return [...(extra ?? [])]
}

/** `securityHeaders: { 'content-security-policy': contentSecurityPolicy() }`. */
export function contentSecurityPolicy(opts: CspOptions = {}): string {
  if (opts.nonce !== undefined && !NONCE.test(opts.nonce)) throw new Error('htsx: nonce inválido na CSP')
  const nonce = opts.nonce ? [`'nonce-${opts.nonce}'`] : []
  const frames = sources(opts.frames)
  const directives: Array<[string, string[]]> = [
    ['default-src', ["'self'"]],
    ['script-src', ["'self'", ...nonce, ...(opts.alpine ? ["'unsafe-eval'"] : []), ...sources(opts.scripts)]],
    ['style-src', ["'self'", ...nonce, ...sources(opts.styles)]],
    ...(opts.styleAttributes ? [['style-src-attr', ["'unsafe-inline'"]] as [string, string[]]] : []),
    ...(opts.fonts?.length ? [['font-src', ["'self'", ...sources(opts.fonts)]] as [string, string[]]] : []),
    ['img-src', ["'self'", 'data:', ...sources(opts.images)]],
    ['connect-src', ["'self'", ...sources(opts.connect)]],
    ['frame-src', frames.length ? frames : ["'none'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'none'"]],
    ['form-action', ["'self'"]],
    ['frame-ancestors', ["'self'"]],
  ]
  return directives.map(([name, values]) => `${name} ${values.join(' ')}`).join('; ')
}

/** Nonce novo a cada resposta. */
export function createNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/=+$/, '')
}
