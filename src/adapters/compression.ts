// Regras de compressão do modo Bun, sem plataforma. Cloudflare e Nginx já comprimem sozinhos.

/** Abaixo disso, comprimir quase não ganha e o cabeçalho pesa. */
export const MIN_COMPRESS_BYTES = 1024

/** Acima disso, a compressão síncrona prenderia o processo. */
export const MAX_COMPRESS_BYTES = 10 * 1024 * 1024

export type ContentEncoding = 'br' | 'gzip'

// Sem `text/event-stream`: comprimir um fluxo contínuo prenderia os eventos no buffer.
const COMPRESSIBLE = /^(?:text\/(?:html|css|plain|xml|javascript)|application\/(?:javascript|json|xml|manifest\+json)|image\/svg\+xml)\b/i

export function isCompressible(contentType: string | null): boolean {
  return contentType !== null && COMPRESSIBLE.test(contentType)
}

/** Negocia `br` ou `gzip` conforme RFC 9110 (`q=0` desabilita; prefere `br` em empate). */
export function negotiateEncoding(header: string | null): ContentEncoding | null {
  if (!header) return null
  let brQ = -1
  let gzipQ = -1
  let wildQ = -1

  for (const part of header.split(',')) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const semi = trimmed.indexOf(';')
    const name = (semi === -1 ? trimmed : trimmed.slice(0, semi)).trim().toLowerCase()
    let q = 1
    if (semi !== -1) {
      for (const p of trimmed.slice(semi + 1).split(';')) {
        const eq = p.indexOf('=')
        if (eq === -1) continue
        if (p.slice(0, eq).trim().toLowerCase() !== 'q') continue
        const val = Number(p.slice(eq + 1).trim())
        if (!Number.isFinite(val) || val < 0 || val > 1) { q = -1; break }
        q = val
        break
      }
      if (q === -1) continue
    }
    if (name === 'br') brQ = Math.max(brQ, q)
    else if (name === 'gzip' || name === 'x-gzip') gzipQ = Math.max(gzipQ, q)
    else if (name === '*') wildQ = Math.max(wildQ, q)
  }

  const effBr = brQ !== -1 ? brQ : wildQ
  const effGzip = gzipQ !== -1 ? gzipQ : wildQ
  if (effBr <= 0 && effGzip <= 0) return null
  return effBr >= effGzip ? 'br' : 'gzip'
}

/** Cache LRU simples baseado na ordem de inserção do Map. */
export class LruCache<K, V> {
  readonly #map = new Map<K, V>()
  readonly #max: number

  constructor(max: number) {
    this.#max = Math.max(1, max)
  }

  get(key: K): V | undefined {
    const val = this.#map.get(key)
    if (val === undefined) return undefined
    this.#map.delete(key)
    this.#map.set(key, val)
    return val
  }

  set(key: K, val: V): void {
    if (this.#map.has(key)) this.#map.delete(key)
    this.#map.set(key, val)
    if (this.#map.size > this.#max) {
      const oldest = this.#map.keys().next()
      if (!oldest.done) this.#map.delete(oldest.value)
    }
  }

  get size(): number {
    return this.#map.size
  }
}
