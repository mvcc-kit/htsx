// <img> que não faz a página pular: largura e altura obrigatórias, carregamento adiado e preload da imagem principal.
import { HtmlSafeString, jsx } from './jsx-runtime'
import { collect, isCollecting } from './meta/collector'
import { safeUrl } from './safe-url'

export interface ImageProps {
  src: string
  /** Texto alternativo; `""` se a imagem for só decoração. */
  alt: string
  width: number
  height: number
  /** Imagem principal da página, visível sem rolar: carrega antes das outras, com `<link rel="preload">` no `<head>`. */
  priority?: boolean
  /** Larguras para gerar o `srcset` (ex.: `[400, 800, 1200]`). O servidor de imagens precisa atender a cada URL. */
  widths?: readonly number[]
  /** URL de cada largura de `widths`. Padrão: `?w=<largura>`. */
  buildSrc?: (src: string, width: number) => string
  srcset?: string
  /** Largura da imagem na tela (ex.: `(max-width: 768px) 100vw, 800px`). */
  sizes?: string
  [key: string]: unknown
}

const widthQuery = (src: string, width: number) => `${src}${src.includes('?') ? '&' : '?'}w=${width}`

export function Image({ priority, widths, buildSrc = widthQuery, ...props }: ImageProps): HtmlSafeString | Promise<HtmlSafeString> {
  // Espaço separa a URL da largura no srcset.
  const srcset = props.srcset ?? widths?.map(w => `${buildSrc(props.src, w).replace(/\s/g, '%20')} ${w}w`).join(', ')

  // URL perigosa: o <img> abaixo a troca por "#" e avisa no modo estrito.
  if (priority && isCollecting() && safeUrl(props.src) === props.src) {
    // Mesmos srcset, sizes e crossorigin do <img>: se forem diferentes, o navegador baixa duas vezes.
    const link = jsx('link', {
      rel: 'preload', as: 'image', href: props.src, fetchpriority: 'high',
      imagesrcset: srcset, imagesizes: props.sizes,
      crossorigin: props.crossorigin ?? props.crossOrigin, referrerpolicy: props.referrerpolicy,
    })
    collect({ key: `preload:image:${props.src}`, html: String(link) })
  }

  return jsx('img', {
    loading: priority ? 'eager' : 'lazy',
    decoding: 'async',
    fetchpriority: priority ? 'high' : undefined,
    ...props,
    srcset,
  })
}
