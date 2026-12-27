/**
 * Diálogo e menu só com recursos do navegador, sem Alpine e sem `unsafe-eval` na CSP:
 * `<dialog>` com `commandfor`/`command` e `closedby`, e a Popover API.
 */
import { createElement as h, Fragment, HtmlSafeString, raw } from '../jsx-runtime'
import { escapeAttr } from '../escape'
import type { Children } from '../jsx-types'

type Rendered = HtmlSafeString | Promise<HtmlSafeString>

const DOM_ID = /^[A-Za-z][\w:.-]*$/

function domId(component: string, id: string): string {
  if (!DOM_ID.test(id)) {
    throw new Error(`htsx: ${component}: id ${JSON.stringify(id)} inválido; comece com letra e use só letras, números, ":", ".", "_" ou "-"`)
  }
  return id
}

export interface NativeDialogProps {
  id: string
  /** Texto do botão que abre. Sem ele, use em outro botão: `commandfor={id} command="show-modal"`. */
  triggerLabel?: string
  triggerClass?: string
  title?: string
  description?: string
  /** `any`: Esc e clique no fundo (padrão). `closerequest`: só Esc. `none`: só o botão. */
  closedBy?: 'any' | 'closerequest' | 'none'
  closeLabel?: string
  dialogClass?: string
  children?: Children
}

/** Diálogo modal nativo: o navegador prende o foco, fecha com Esc e devolve o foco a quem abriu. */
export function NativeDialog(props: NativeDialogProps): Rendered {
  const id = domId('NativeDialog', props.id)
  const { triggerLabel, title, description, closeLabel } = props
  return Fragment({ children: [
    triggerLabel && h('button', { type: 'button', commandfor: id, command: 'show-modal', class: props.triggerClass }, triggerLabel),
    h('dialog', {
      id,
      closedby: props.closedBy ?? 'any',
      class: props.dialogClass,
      'aria-labelledby': title && `${id}-title`,
      'aria-describedby': description && `${id}-desc`,
    },
      title && h('h2', { id: `${id}-title` }, title),
      description && h('p', { id: `${id}-desc` }, description),
      props.children,
      closeLabel && h('button', { type: 'button', commandfor: id, command: 'close' }, closeLabel),
    ),
  ] })
}

/** Com `href` vira link; sem, botão. Aceita outros atributos, como `hx-post`. */
export interface NativeMenuItem {
  label: string
  href?: string
  disabled?: boolean
  [attr: string]: unknown
}

export interface NativeMenuProps {
  id: string
  triggerLabel: string
  triggerClass?: string
  menuClass?: string
  items: readonly NativeMenuItem[]
}

/**
 * Lista de ações com a Popover API: Esc e clique fora fecham, Tab percorre os itens.
 * Sem `role="menu"`, que promete setas do teclado ao leitor de tela; quem precisa delas usa `Menu`.
 */
export function NativeMenu(props: NativeMenuProps): Rendered {
  const id = domId('NativeMenu', props.id)
  return Fragment({ children: [
    h('button', { id: `${id}-trigger`, type: 'button', popovertarget: id, class: props.triggerClass }, props.triggerLabel),
    h('div', { id, popover: 'auto', role: 'group', 'aria-labelledby': `${id}-trigger`, class: props.menuClass },
      props.items.map(({ label, href, disabled, ...attrs }) => {
        if (href === undefined) return h('button', { type: 'button', popovertarget: id, popovertargetaction: 'hide', disabled, ...attrs }, label)
        // Link sem href não navega nem recebe foco: é assim que se desliga um link.
        return disabled ? h('a', { role: 'link', 'aria-disabled': 'true', ...attrs }, label) : h('a', { href, ...attrs }, label)
      }),
    ),
  ] })
}

/** Para navegador sem `commandfor` ou `closedby`: abre, fecha e atende ao clique no fundo. */
export const NATIVE_DIALOG_FALLBACK_JS = `document.addEventListener('click',function(e){
var t=e.target,b=t.closest&&t.closest('[commandfor]'),m=b&&document.getElementById(b.getAttribute('commandfor')),c=b&&b.getAttribute('command'),r;
if(m&&m.showModal&&!('commandForElement' in b)){if(c==='show-modal'&&!m.open)m.showModal();else if(c==='close')m.close()}
if(t.tagName==='DIALOG'&&t.open&&t.getAttribute('closedby')==='any'&&!('closedBy' in t)){r=t.getBoundingClientRect();
if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)t.close()}})`

/** Uma vez por página, com o `nonce` da CSP. */
export function NativeDialogFallback(props: { nonce?: string } = {}): HtmlSafeString {
  return raw(`<script${props.nonce ? ` nonce="${escapeAttr(props.nonce)}"` : ''}>${NATIVE_DIALOG_FALLBACK_JS}</script>`)
}
