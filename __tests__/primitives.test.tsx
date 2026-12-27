/**
 * Primitivos (Dialog, Menu, Tabs): HTML do servidor e comportamento no navegador real.
 */
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import path from 'node:path'
import { head, inspector, raw, renderPage, renderToString } from '../index'
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogTitle, DialogTrigger,
  Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger,
  Tabs, TabsContent, TabsList, TabsTrigger,
} from '../primitives'
import { page } from '../testing'
import { findChrome, open, type App } from '../testing'
import { menuData, tabsData, token } from '../src/primitives/logic'

const VENDOR = path.join(import.meta.dir, '..', 'vendor')

const Demo = () => (
  <>
    <Dialog id="dialog">
      <DialogTrigger data-testid="open">Abrir menu lateral</DialogTrigger>
      <DialogOverlay data-testid="overlay" />
      <DialogContent side="left" data-testid="sheet">
        <DialogTitle>Navegação</DialogTitle>
        <DialogDescription>Seções do painel</DialogDescription>
        <a href="#a" data-testid="first-link">Caixa de entrada</a>
        <DialogClose data-testid="close">Fechar</DialogClose>
      </DialogContent>
    </Dialog>
    <Menu id="menu">
      <MenuTrigger data-testid="actions">Ações</MenuTrigger>
      <MenuContent data-testid="menu-content">
        <MenuItem data-testid="item-1" $click="$store.picked = 'um'">Um</MenuItem>
        <MenuItem disabled data-testid="item-off">Desligado</MenuItem>
        <MenuSeparator />
        <MenuItem data-testid="item-2">Dois</MenuItem>
      </MenuContent>
    </Menu>
    <Tabs id="tabs" defaultValue="text">
      <TabsList>
        <TabsTrigger value="text" data-testid="tab-text">Texto</TabsTrigger>
        <TabsTrigger value="html" data-testid="tab-html">Formatado</TabsTrigger>
      </TabsList>
      <TabsContent value="text">Corpo em texto</TabsContent>
      <TabsContent value="html">Corpo formatado</TabsContent>
    </Tabs>
  </>
)

describe('tipos de elementos usados com os primitivos', () => {
  it('<datalist> e <style type> são aceitos', async () => {
    const html = await renderToString(() => (
      <>
        <input list="caixas" />
        <datalist id="caixas"><option value="support@x" /></datalist>
        <style type="text/tailwindcss">{raw('@theme { --color-brand: red; }')}</style>
      </>
    ))
    expect(html).toContain('<datalist id="caixas"><option value="support@x"></option></datalist>')
    expect(html).toContain('<style type="text/tailwindcss">@theme')
  })
})

describe('primitivos: HTML do servidor', () => {
  it('Dialog liga ARIA pelo Alpine e começa fechado', async () => {
    const p = await page(await renderToString(() => <Demo />))
    expect(await p.attr('[data-testid=open]', 'aria-haspopup')).toBe('dialog')
    expect(await p.attr('[role=dialog]', 'aria-modal')).toBe('true')
    expect(await p.attr('[role=dialog]', 'data-side')).toBe('left')
    expect(await p.attr('[role=dialog]', 'data-state')).toBe('closed')
    expect(await p.attr('[role=dialog]', 'x-trap.inert.noscroll')).toBe('htsxDialog')
    expect(await p.attr('[role=dialog]', 'x-bind:aria-labelledby')).toBe("$id('htsx-dialog-title')")
  })

  it('Menu: itens com role, desligado sem ação, link quando tem href', async () => {
    const html = await renderToString(() => (
      <Menu><MenuContent><MenuItem href="/x">Link</MenuItem><MenuItem disabled>Off</MenuItem></MenuContent></Menu>
    ))
    const p = await page(html)
    expect((await p.find('[role=menuitem]')).map(e => [e.tag, e.attrs.href ?? null, e.attrs['aria-disabled'] ?? null])).toEqual([
      ['a', '/x', null],
      ['button', null, 'true'],
    ])
    expect(html).not.toContain('x-on:click.passive="htsxMenuHide(true)">Off')
  })

  it('valor de aba fora do formato vira erro (não entra numa expressão do Alpine)', () => {
    expect(() => token('Tabs', "x'; alert(1); '")).toThrow(/htsx: Tabs: valor .* inválido/)
    expect(() => tabsData('ok-1_2')).not.toThrow()
    expect(() => renderToString(() => <TabsTrigger value="a b">x</TabsTrigger>)).toThrow(/TabsTrigger/)
    expect(menuData(false)).toStartWith('{ htsxMenu: false')
  })
})

async function handler(req: Request): Promise<Response> {
  const { pathname } = new URL(req.url)
  if (pathname.startsWith('/vendor/')) {
    return new Response(Bun.file(path.join(VENDOR, path.basename(pathname))), { headers: { 'content-type': 'text/javascript' } })
  }
  return new Response(
    await renderPage(() => (
      <html>
        <head>
          {raw(inspector())}
          {raw(head({ title: 'Primitivos', alpine: { plugins: ['focus'] }, vendor: '/vendor/' }))}
          <style>{raw('[x-cloak]{display:none!important}')}</style>
        </head>
        <body>
          <Demo />
        </body>
      </html>
    )),
    { headers: { 'content-type': 'text/html' } },
  )
}

describe.skipIf(!findChrome())('primitivos: navegador real', () => {
  let app: App
  const focused = () => app.evaluate<string | null>(`document.activeElement?.getAttribute('data-testid') ?? null`)
  /** Espera a condição na página: o Alpine atualiza a tela no quadro seguinte. */
  const until = (expression: string) =>
    app.evaluate<void>(`new Promise((resolve, reject) => {
      const ok = () => { try { return Boolean(${expression}) } catch { return false } };
      const deadline = performance.now() + 2000;
      const tick = () => ok() ? resolve() : performance.now() > deadline ? reject(new Error('não aconteceu: ' + ${JSON.stringify(expression)})) : requestAnimationFrame(tick);
      tick();
    })`)
  const hidden = (selector: string) => until(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).display === 'none'`)
  const focusIs = (testid: string) => until(`document.activeElement?.getAttribute('data-testid') === ${JSON.stringify(testid)}`)
  beforeAll(async () => { app = await open(handler, '/') })
  afterAll(async () => { await app?.close() })

  it('Dialog: abre, prende o foco, Esc fecha e devolve o foco a quem abriu', async () => {
    await app.press('testid:open')
    await app.waitFor('testid:sheet')
    expect(await app.evaluate<string>(`document.querySelector('[role=dialog]').dataset.state`)).toBe('open')
    expect(await app.evaluate<boolean>(`document.querySelector('[role=dialog]').getAttribute('aria-labelledby') === document.querySelector('[role=dialog] h2').id`)).toBe(true)
    // O `x-trap` move o foco depois de o diálogo aparecer.
    await until(`document.querySelector('[data-testid=sheet]').contains(document.activeElement)`)
    await app.key('Escape')
    await hidden('[role=dialog]')
    await focusIs('open')
  })

  it('Dialog: clicar no fundo fecha', async () => {
    await app.press('testid:open')
    await app.waitFor('testid:sheet')
    await app.evaluate(`document.querySelector('[data-testid=overlay]').click()`)
    await hidden('[role=dialog]')
  })

  it('Menu: seta abre no primeiro item, setas pulam o desligado, Esc volta ao botão', async () => {
    await app.evaluate(`document.querySelector('[data-testid=actions]').focus()`)
    await app.key('ArrowDown')
    await app.waitFor('testid:menu-content')
    await focusIs('item-1')
    await app.key('ArrowDown')
    await focusIs('item-2')
    await app.key('ArrowDown')
    await focusIs('item-1')
    await app.key('End')
    await focusIs('item-2')
    await app.key('Escape')
    await focusIs('actions')
    expect(await app.evaluate<string>(`document.querySelector('[data-testid=actions]').getAttribute('aria-expanded')`)).toBe('false')
  })

  it('Menu: escolher roda a ação do app e fecha', async () => {
    await app.press('testid:actions')
    await focusIs('item-1')
    await app.press('testid:item-1')
    await until(`Alpine.store('picked') === 'um'`)
    await hidden('[role=menu]')
  })

  it('Menu: Enter e Espaço no botão abrem; Tab fecha; Esc com foco no botão fecha', async () => {
    for (const k of ['Enter', 'Space'] as const) {
      await app.evaluate(`document.querySelector('[data-testid=actions]').focus()`)
      await app.key(k)
      await focusIs('item-1')
      await app.key('Tab')
      await hidden('[role=menu]')
    }
    // Abre, devolve o foco ao botão sem fechar (como logo depois de um toque) e aperta Esc.
    await app.press('testid:actions')
    await focusIs('item-1')
    await app.evaluate(`document.querySelector('[data-testid=actions]').focus()`)
    await app.key('Escape')
    await hidden('[role=menu]')
    await focusIs('actions')
  })

  it('Tabs: seta troca de aba e de painel; só a ativa entra no Tab', async () => {
    expect(await app.text('text:Corpo em texto')).toBe('Corpo em texto')
    await app.evaluate(`document.querySelector('[data-testid=tab-text]').focus()`)
    await app.key('ArrowRight')
    await app.waitFor('text:Corpo formatado')
    await focusIs('tab-html')
    expect(await app.evaluate<[string, number][]>(`[...document.querySelectorAll('[role=tab]')].map(t => [t.getAttribute('aria-selected'), t.tabIndex])`)).toEqual([['false', -1], ['true', 0]])
    expect(await app.text('text:Corpo em texto')).toBeNull()
  })

  it('celular: toque abre o menu, toque fora fecha, e a captura da página inteira não atrapalha o toque seguinte', async () => {
    await app.goto('/')
    await app.viewport({ width: 390, height: 844 }, { mobile: true })
    const expanded = (v: 'true' | 'false') =>
      until(`document.querySelector('[data-testid=actions]').getAttribute('aria-expanded') === '${v}'`)
    await app.press('testid:actions')
    await expanded('true')
    await app.press('text:Corpo em texto')
    await expanded('false')
    await app.screenshot(path.join(import.meta.dir, '..', 'node_modules', '.cache', 'htsx-full-mobile.png'), { fullPage: true })
    expect(await app.evaluate<number>('innerHeight')).toBe(844)
    await app.press('testid:actions')
    await expanded('true')
    // Esc logo depois do toque (foco ainda no botão) fecha, e o toque seguinte abre de novo.
    await app.key('Escape')
    await expanded('false')
    await app.press('testid:actions')
    await expanded('true')
    await app.key('Escape')
    await app.viewport({ width: 1280, height: 800 })
  })

  it('celular: viewport com toque e tela estreita', async () => {
    await app.viewport({ width: 390, height: 844 }, { mobile: true })
    expect(await app.evaluate<boolean>(`matchMedia('(pointer: coarse)').matches && innerWidth === 390`)).toBe(true)
    await app.viewport({ width: 1280, height: 800 })
  })
})
