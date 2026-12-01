/**
 * Primitivos sem estilo: Dialog (também como gaveta lateral), Menu e Tabs.
 * API composta como a do Radix; comportamento e acessibilidade como os do React Aria
 * (foco preso no diálogo, Esc fecha e devolve o foco, setas no menu e nas abas).
 *
 * Tudo roda no Alpine, sem script próprio (serve com CSP sem `unsafe-inline`).
 * Os ids de ARIA são criados no navegador com `x-id`/`$id`, então nenhuma parte
 * precisa repetir o id da outra. O estado aparece em `data-state` para o CSS.
 * O Dialog usa `x-trap` do plugin `focus`: `head({ alpine: { plugins: ['focus'] } })`.
 */
import { jsx, type HtmlSafeString } from '../jsx-runtime'
import { boolExpr, DIALOG, MENU, menuData, stateExpr, TAB, tabsData, token } from './logic'

type Node = HtmlSafeString | Promise<HtmlSafeString>

/** Atributos extras (class, hx-*, x-*, $*, aria-*, data-*) passam para o elemento. */
export interface PrimitiveProps {
  children?: unknown
  [attr: string]: unknown
}

// ── Dialog ─────────────────────────────────────────────────────────────────────

export interface DialogProps extends PrimitiveProps {
  /** Aberto no primeiro desenho. Padrão: fechado. */
  open?: boolean
}

/** Raiz do diálogo: guarda o estado. Dentro: Trigger, Overlay, Content (com Title, Description, Close). */
export function Dialog({ open = false, children, ...rest }: DialogProps): Node {
  return jsx('div', {
    'x-data': `{ ${DIALOG}: ${open} }`,
    'x-id': "['htsx-dialog-content', 'htsx-dialog-title', 'htsx-dialog-description']",
    'data-htsx-dialog': '',
    'data-state': open ? 'open' : 'closed',
    'x-bind-data-state': stateExpr(DIALOG),
    ...rest,
    children,
  })
}

/** Botão que abre o diálogo. */
export function DialogTrigger({ children, ...rest }: PrimitiveProps): Node {
  return jsx('button', {
    type: 'button',
    'aria-haspopup': 'dialog',
    'x-bind-aria-expanded': boolExpr(DIALOG),
    'x-bind-aria-controls': "$id('htsx-dialog-content')",
    $click: `${DIALOG} = true`,
    ...rest,
    children,
  })
}

/** Fundo atrás do diálogo; clicar fecha. */
export function DialogOverlay({ children, ...rest }: PrimitiveProps): Node {
  return jsx('div', {
    'aria-hidden': 'true',
    'x-show': DIALOG,
    'x-cloak': '',
    'data-state': 'closed',
    'x-bind-data-state': stateExpr(DIALOG),
    $click: `${DIALOG} = false`,
    ...rest,
    children,
  })
}

export interface DialogContentProps extends PrimitiveProps {
  /** Gaveta lateral (sheet): de que lado entra. Só vira `data-side`, para o CSS. */
  side?: 'top' | 'right' | 'bottom' | 'left'
}

/** O diálogo em si: foco preso enquanto aberto, Esc fecha, foco volta para quem abriu. */
export function DialogContent({ side, children, ...rest }: DialogContentProps): Node {
  return jsx('div', {
    role: 'dialog',
    'aria-modal': 'true',
    tabindex: '-1',
    'x-bind-id': "$id('htsx-dialog-content')",
    'x-bind-aria-labelledby': "$id('htsx-dialog-title')",
    'x-bind-aria-describedby': "$id('htsx-dialog-description')",
    'x-show': DIALOG,
    'x-cloak': '',
    'x-trap_inert_noscroll': DIALOG,
    $keydown_escape_prevent_stop: `${DIALOG} = false`,
    'data-side': side,
    'data-state': 'closed',
    'x-bind-data-state': stateExpr(DIALOG),
    ...rest,
    children,
  })
}

/** Título: nomeia o diálogo para leitores de tela. */
export function DialogTitle({ children, ...rest }: PrimitiveProps): Node {
  return jsx('h2', { 'x-bind-id': "$id('htsx-dialog-title')", ...rest, children })
}

/** Descrição curta do diálogo. */
export function DialogDescription({ children, ...rest }: PrimitiveProps): Node {
  return jsx('p', { 'x-bind-id': "$id('htsx-dialog-description')", ...rest, children })
}

/** Botão que fecha (o foco volta para quem abriu). */
export function DialogClose({ children, ...rest }: PrimitiveProps): Node {
  return jsx('button', { type: 'button', $click: `${DIALOG} = false`, ...rest, children })
}

// ── Menu ───────────────────────────────────────────────────────────────────────

/** Raiz do menu de ações. Dentro: MenuTrigger e MenuContent (com MenuItem e MenuSeparator). */
export function Menu({ children, ...rest }: PrimitiveProps): Node {
  return jsx('div', {
    'x-data': menuData(false),
    'x-id': "['htsx-menu-trigger', 'htsx-menu-content']",
    'data-htsx-menu': '',
    'data-state': 'closed',
    'x-bind-data-state': stateExpr(MENU),
    ...rest,
    children,
  })
}

/** Botão do menu: clique, Enter, Espaço ou seta para baixo abrem e focam o primeiro item; seta para cima, o último. */
export function MenuTrigger({ children, ...rest }: PrimitiveProps): Node {
  return jsx('button', {
    type: 'button',
    'aria-haspopup': 'menu',
    'x-ref': `${MENU}Trigger`,
    'x-bind-id': "$id('htsx-menu-trigger')",
    'x-bind-aria-controls': "$id('htsx-menu-content')",
    'x-bind-aria-expanded': boolExpr(MENU),
    $click: `${MENU} ? ${MENU}Hide(false) : ${MENU}Show(0)`,
    '$keydown_arrow-down_prevent': `${MENU}Show(0)`,
    '$keydown_arrow-up_prevent': `${MENU}Show(-1)`,
    // Aberto e com o foco ainda no botão (logo depois do toque ou do clique): Esc fecha.
    $keydown_escape: `if (${MENU}) { $event.preventDefault(); $event.stopPropagation(); ${MENU}Hide(true) }`,
    ...rest,
    children,
  })
}

/** Lista de itens: setas, Home e End movem o foco; Esc fecha e volta ao botão; Tab ou clique fora fecham. */
export function MenuContent({ children, ...rest }: PrimitiveProps): Node {
  return jsx('div', {
    role: 'menu',
    tabindex: '-1',
    'x-bind-id': "$id('htsx-menu-content')",
    'x-bind-aria-labelledby': "$id('htsx-menu-trigger')",
    'x-show': MENU,
    'x-cloak': '',
    'data-state': 'closed',
    'x-bind-data-state': stateExpr(MENU),
    $click_outside: `${MENU}Hide(false)`,
    '$keydown_arrow-down_prevent': `${MENU}Move(1)`,
    '$keydown_arrow-up_prevent': `${MENU}Move(-1)`,
    $keydown_home_prevent: `${MENU}Focus(0)`,
    $keydown_end_prevent: `${MENU}Focus(-1)`,
    $keydown_escape_prevent_stop: `${MENU}Hide(true)`,
    $keydown_tab: `${MENU}Hide(false)`,
    ...rest,
    children,
  })
}

export interface MenuItemProps extends PrimitiveProps {
  /** Com `href`, vira link; sem, botão. */
  href?: string
  /** Fica no menu, mas não recebe foco nem ação. */
  disabled?: boolean
}

/**
 * Item do menu. Escolher fecha o menu (sem trocar o `$click` do app, que pode vir junto).
 * Ação do htmx (`hx-post`...) também funciona aqui.
 */
export function MenuItem({ href, disabled = false, children, ...rest }: MenuItemProps): Node {
  const common = {
    role: 'menuitem',
    tabindex: '-1',
    'aria-disabled': disabled ? 'true' : undefined,
    'data-disabled': disabled ? '' : undefined,
    $click_passive: disabled ? undefined : `${MENU}Hide(true)`,
    ...rest,
    children,
  }
  return href && !disabled ? jsx('a', { href, ...common }) : jsx('button', { type: 'button', disabled: disabled || undefined, ...common })
}

/** Linha entre grupos de itens. */
export function MenuSeparator(rest: PrimitiveProps): Node {
  return jsx('div', { role: 'separator', 'aria-orientation': 'horizontal', ...rest })
}

// ── Tabs ───────────────────────────────────────────────────────────────────────

export interface TabsProps extends PrimitiveProps {
  /** Aba aberta no começo (letras, dígitos, `_` e `-`). */
  defaultValue: string
}

/** Raiz das abas. Dentro: TabsList (com TabsTrigger) e um TabsContent por aba. */
export function Tabs({ defaultValue, children, ...rest }: TabsProps): Node {
  return jsx('div', {
    'x-data': tabsData(defaultValue),
    'x-id': "['htsx-tab', 'htsx-tabpanel']",
    'data-htsx-tabs': '',
    ...rest,
    children,
  })
}

/** Barra das abas: setas esquerda/direita, Home e End trocam de aba. */
export function TabsList({ children, ...rest }: PrimitiveProps): Node {
  return jsx('div', {
    role: 'tablist',
    'aria-orientation': 'horizontal',
    '$keydown_arrow-right_prevent': `${TAB}Move(1)`,
    '$keydown_arrow-left_prevent': `${TAB}Move(-1)`,
    $keydown_home_prevent: `${TAB}Move('first')`,
    $keydown_end_prevent: `${TAB}Move('last')`,
    ...rest,
    children,
  })
}

export interface TabsValueProps extends PrimitiveProps {
  value: string
}

/** Uma aba. Só a ativa entra na ordem do Tab; as outras, pelas setas. */
export function TabsTrigger({ value, children, ...rest }: TabsValueProps): Node {
  const v = token('TabsTrigger', value)
  const active = `${TAB} === '${v}'`
  return jsx('button', {
    type: 'button',
    role: 'tab',
    'x-bind-id': `$id('htsx-tab', '${v}')`,
    'x-bind-aria-controls': `$id('htsx-tabpanel', '${v}')`,
    'x-bind-aria-selected': `${active} ? 'true' : 'false'`,
    'x-bind-tabindex': `${active} ? 0 : -1`,
    'x-bind-data-state': `${active} ? 'active' : 'inactive'`,
    $click: `${TAB} = '${v}'`,
    ...rest,
    children,
  })
}

/** Conteúdo de uma aba; só a ativa aparece. */
export function TabsContent({ value, children, ...rest }: TabsValueProps): Node {
  const v = token('TabsContent', value)
  const active = `${TAB} === '${v}'`
  return jsx('div', {
    role: 'tabpanel',
    tabindex: '0',
    'x-bind-id': `$id('htsx-tabpanel', '${v}')`,
    'x-bind-aria-labelledby': `$id('htsx-tab', '${v}')`,
    'x-show': active,
    'x-cloak': '',
    'x-bind-data-state': `${active} ? 'active' : 'inactive'`,
    ...rest,
    children,
  })
}
