// Regras dos primitivos (Dialog, Menu, Tabs), sem renderização e sem import.
// O estado vive no Alpine; aqui ficam os nomes, a validação e as expressões.

/** Nomes do estado no `x-data`, com prefixo para não colidir com o do app. */
export const DIALOG = 'htsxDialog'
export const MENU = 'htsxMenu'
export const TAB = 'htsxTab'

const TOKEN = /^[A-Za-z0-9][\w-]{0,63}$/

/**
 * Valor que entra numa expressão do Alpine (`htsxTab = 'x'`). Só letras, dígitos,
 * `_` e `-`: qualquer outra coisa poderia virar código no navegador.
 */
export function token(component: string, value: string): string {
  if (!TOKEN.test(value)) {
    throw new Error(`htsx: ${component}: valor ${JSON.stringify(value)} inválido; use só letras, dígitos, _ e - (até 64)`)
  }
  return value
}

/** `'open'`/`'closed'` para o `data-state`, que o CSS usa para estilo e animação. */
export const stateExpr = (flag: string) => `${flag} ? 'open' : 'closed'`
export const boolExpr = (flag: string) => `${flag} ? 'true' : 'false'`

/** `x-data` do Menu: abrir, fechar e mover o foco entre os itens (como o Radix e o React Aria). */
export function menuData(open: boolean): string {
  return `{ ${MENU}: ${open}, ` +
    `${MENU}Items() { return [...this.$root.querySelectorAll('[role=menuitem]:not([aria-disabled=true])')].filter(el => el.closest('[data-htsx-menu]') === this.$root) }, ` +
    `${MENU}Focus(i) { const items = this.${MENU}Items(); if (items.length) items[(i % items.length + items.length) % items.length].focus() }, ` +
    `${MENU}Move(step) { const items = this.${MENU}Items(); const at = items.indexOf(document.activeElement); this.${MENU}Focus(at === -1 ? (step > 0 ? 0 : -1) : at + step) }, ` +
    `${MENU}Show(i) { this.${MENU} = true; this.$nextTick(() => this.${MENU}Focus(i)) }, ` +
    `${MENU}Hide(returnFocus) { this.${MENU} = false; if (returnFocus) this.$nextTick(() => this.$refs.${MENU}Trigger && this.$refs.${MENU}Trigger.focus()) } }`
}

/** `x-data` das Tabs: aba ativa e setas com ativação automática. */
export function tabsData(value: string): string {
  return `{ ${TAB}: '${token('Tabs', value)}', ` +
    `${TAB}Move(step) { const tabs = [...this.$root.querySelectorAll('[role=tab]')].filter(el => el.closest('[data-htsx-tabs]') === this.$root && !el.disabled); ` +
    `if (!tabs.length) return; const at = tabs.indexOf(document.activeElement); ` +
    `const next = tabs[step === 'first' ? 0 : step === 'last' ? tabs.length - 1 : ((at + step) % tabs.length + tabs.length) % tabs.length]; ` +
    `next.focus(); next.click() } }`
}
