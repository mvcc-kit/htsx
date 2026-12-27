// NativeDialog, NativeMenu e Speculation Rules: HTML do servidor e comportamento no Chrome, com CSP sem `unsafe-eval`.
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import path from 'node:path'
import { renderPage, renderToString, speculationRulesTag } from '../index'
import { Head, Meta, Outlet } from '../meta'
import { defineApp, route } from '../kit'
import { NATIVE_DIALOG_FALLBACK_JS, NativeDialog, NativeDialogFallback, NativeMenu } from '../primitives'
import { fileServer } from '../src/build/files'
import { findChrome, open, type App } from '../testing'

const NONCE = 'n0nce'
const assets = fileServer(path.join(import.meta.dir, 'nao-existe'), { vendor: true })

const Demo = () => (
  <>
    <NativeDialog id="confirm" triggerLabel="Apagar" title="Apagar <tudo>?" description="Sem volta" closeLabel="Cancelar"><p id="inside">Corpo</p></NativeDialog>
    <NativeMenu id="actions" triggerLabel="Ações" items={[
      { label: 'Perfil', href: '#perfil' },
      { label: 'Arquivar', 'data-testid': 'archive' },
      { label: 'Bloqueado', href: '/bloqueado', disabled: true },
    ]} />
  </>
)

describe('primitivos nativos: HTML', () => {
  it('escapa texto e atributos, e não usa Alpine', async () => {
    const html = await renderToString(() => <Demo />)
    expect(html).toContain('<button type="button" commandfor="confirm" command="show-modal">Apagar</button><dialog id="confirm" closedby="any" aria-labelledby="confirm-title" aria-describedby="confirm-desc">')
    expect(html).toContain('Apagar &lt;tudo&gt;?')
    expect(html).not.toMatch(/ x-|\$/)
    const evil = await renderToString(() => <NativeDialog id="d" closedBy={'"><script>' as never} />)
    expect(evil).not.toContain('<script>')
  })

  it('espera filho assíncrono', async () => {
    const Later = async () => <p>depois</p>
    expect(await renderToString(() => <NativeDialog id="d"><Later /></NativeDialog>)).toContain('<p>depois</p></dialog>')
  })

  it('recusa id inválido e URL perigosa', () => {
    expect(() => NativeDialog({ id: '1 x' })).toThrow(/htsx: NativeDialog/)
    expect(() => NativeMenu({ id: 'm', triggerLabel: 'x', items: [{ label: 'x', href: 'javascript:alert(1)' }] })).toThrow(/htsx:/)
  })

  it('item com href desligado não é link navegável', async () => {
    expect(await renderToString(() => <Demo />)).toContain('<a role="link" aria-disabled="true">Bloqueado</a>')
  })
})

describe('Speculation Rules: HTML', () => {
  it('fica no <head> com nonce, mesmo com navigation desligada, e não deixa fechar o <script>', async () => {
    const html = await renderPage(() => <html><Head speculationRules={{ excludePaths: ['</script><script>'] }} navigation={false} nonce={NONCE} /><body></body></html>)
    expect(html).toContain(`<script type="speculationrules" nonce="${NONCE}">`)
    expect(html).not.toContain('</script><script>"')
    expect(speculationRulesTag()).not.toContain('"prerender"')
    expect(speculationRulesTag({ prerender: true })).toContain('"prerender"')
  })
})

describe.skipIf(!findChrome())('no Chrome real, com CSP sem unsafe-eval nem unsafe-inline', () => {
  const requests: string[] = []
  const EXCLUDED = ['/logout', '/conta/sair', '/signout', '/aba', '/baixar', '/parcial', '/optout', '/extra/1']
  const app = defineApp({
    securityHeaders: { 'content-security-policy': `default-src 'self'; script-src 'self' 'nonce-${NONCE}'` },
    routes: [
      route('/', { page: () => <html><Head alpine={false} nonce={NONCE} /><body><Demo /><NativeDialogFallback nonce={NONCE} /></body></html> }),
      route('/links', { page: () => (
        <html>
          <Head alpine={false} nonce={NONCE} speculationRules={{ eagerness: 'immediate', excludePaths: ['/extra/*'] }} />
          <body>
            <a href="/logout">1</a><a href="/conta/sair">2</a><a href="/signout?x=1">3</a><a href="/aba" target="aba">4</a>
            <a href="/baixar" download>5</a><a href="/parcial" hx-get="/parcial">6</a><a href="/optout" data-no-prefetch>7</a><a href="/extra/1">8</a>
            <a href="/next?q=1">seguir</a>
            {/* A mesma marca que <Outlet preload> põe em site gerado */}
            <Meta name="htsx-partials" content="/_htsx/partial" data-preload="1" />
            <div hx-boost="true"><a id="boosted" href="/boosted">boost</a><Outlet>conteúdo</Outlet></div>
          </body>
        </html>
      ) }),
      route('/[...rest]', { page: () => <p>x</p> }),
    ],
  })
  let chrome: App
  beforeAll(async () => {
    chrome = await open(async req => {
      requests.push(new URL(req.url).pathname)
      return assets(req) ?? app.respond(req)
    }, '/')
  })
  afterAll(async () => { await chrome?.close() })
  const until = (expression: string) => chrome.evaluate<void>(`new Promise((resolve, reject) => {
    const deadline = performance.now() + 2000;
    const tick = () => ${expression} ? resolve() : performance.now() > deadline ? reject(new Error(${JSON.stringify(expression)})) : setTimeout(tick, 5);
    tick();
  })`)
  const opened = (yes: boolean) => until(`document.getElementById('confirm').open === ${yes}`)
  const backdrop = (x: number, y: number) => chrome.evaluate(`document.getElementById('confirm').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: ${x}, clientY: ${y} }))`)

  it('diálogo abre, prende o foco, fecha com Esc e pelo botão, e devolve o foco', async () => {
    await chrome.press('[command=show-modal]')
    await opened(true)
    expect(await chrome.evaluate<boolean>(`document.getElementById('confirm').matches(':modal') && document.getElementById('confirm').contains(document.activeElement)`)).toBe(true)
    await chrome.key('Escape')
    await opened(false)
    expect(await chrome.evaluate<string>(`document.activeElement.getAttribute('command')`)).toBe('show-modal')
    await chrome.press('[command=show-modal]')
    await opened(true)
    await chrome.press('[command=close]')
    await opened(false)
  })

  it('menu abre, item fecha e Esc fecha', async () => {
    const shown = (yes: boolean) => until(`document.getElementById('actions').matches(':popover-open') === ${yes}`)
    await chrome.press('#actions-trigger')
    await shown(true)
    await chrome.press('[data-testid=archive]')
    await shown(false)
    await chrome.press('#actions-trigger')
    await shown(true)
    await chrome.key('Escape')
    await shown(false)
  })

  it('o reforço para navegador antigo abre, fecha e só trata como fundo o clique fora da caixa', async () => {
    // Tira o suporte nativo: o reforço embutido na página passa a responder.
    await chrome.evaluate(`(() => {
      delete HTMLButtonElement.prototype.commandForElement; delete HTMLDialogElement.prototype.closedBy;
      document.querySelectorAll('[commandfor]').forEach(b => b.addEventListener('command', e => e.preventDefault()));
      document.getElementById('confirm').addEventListener('command', e => e.preventDefault());
    })()`)
    await chrome.press('[command=show-modal]')
    await opened(true)
    const box = await chrome.evaluate<{ left: number; top: number }>(`(({ left, top }) => ({ left, top }))(document.getElementById('confirm').getBoundingClientRect())`)
    await backdrop(box.left + 3, box.top + 3)
    await opened(true)
    await backdrop(1, 1)
    await opened(false)
    expect(() => new Function(NATIVE_DIALOG_FALLBACK_JS)).not.toThrow()
  })

  it('Speculation Rules baixam o link comum, nunca os de fora, e o Outlet preload continua', async () => {
    requests.length = 0
    await chrome.evaluate(`location.href = '/links'`)
    for (let i = 0; i < 600 && !requests.includes('/next'); i++) await Bun.sleep(5)
    expect(requests).toContain('/next')
    await chrome.evaluate(`document.getElementById('boosted').focus()`)
    for (let i = 0; i < 600 && !requests.some(r => r.endsWith('/boosted')); i++) await Bun.sleep(5)
    expect(requests.filter(r => r.endsWith('/boosted'))).toEqual(['/_htsx/partial/boosted'])
    for (const excluded of EXCLUDED) expect(requests).not.toContain(excluded)
  })
})
