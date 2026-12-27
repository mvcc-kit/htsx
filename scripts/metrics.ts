#!/usr/bin/env bun
// Métricas de cada versão, guardadas em benchmarks/v<versão>.json. O fluxo está em RELEASING.md.
//   bun run metrics                    mede e mostra, sem gravar
//   bun run metrics --save             mede e grava com o número de package.json
//   bun run metrics --compare <a> <b>  compara duas versões gravadas (ex.: 0.1.12-beta 0.1.13-beta)
// Só compare arquivos medidos na mesma máquina: tempo em µs muda de uma para outra. Tamanho não.
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { navigationCss, navigationJs } from '../src/navigation'
import { CASES, measureCase } from './bench'
import { measure } from './size'

const ROOT = path.join(import.meta.dir, '..')
const VENDOR = path.join(ROOT, 'vendor')
const ROUNDS = 5

interface Size { bytes: number; gzip: number }

interface Snapshot {
  version: string
  /** Commit medido. O arquivo entra no commit seguinte, o da versão. */
  commit: string
  date: string
  machine: string
  /** Entradas da biblioteca, minificadas. */
  bundles: Record<string, Size>
  /** O que o navegador baixa. */
  client: Record<string, Size>
  /** Mediana de µs por operação. */
  usPerOp: Record<string, number>
}

const sizeOf = (data: Uint8Array): Size => ({ bytes: data.byteLength, gzip: gzipSync(data, { level: 9 }).byteLength })
const fileOf = (version: string) => path.join(ROOT, 'benchmarks', `v${version}.json`)

async function collect(): Promise<Snapshot> {
  const client: Record<string, Size> = {
    'htsx-nav.js': sizeOf(new TextEncoder().encode(navigationJs)),
    'htsx-nav.css': sizeOf(new TextEncoder().encode(navigationCss)),
  }
  for (const name of readdirSync(VENDOR).filter(f => f.endsWith('.js')).sort()) {
    client[name] = sizeOf(await Bun.file(path.join(VENDOR, name)).bytes())
  }

  // Rodadas intercaladas: um pico da máquina não cai todo no mesmo caso.
  const rounds = CASES.map(() => [] as number[])
  for (let r = 0; r < ROUNDS; r++) {
    for (const [i, [, fn]] of CASES.entries()) rounds[i]!.push(await measureCase(fn, 200))
  }
  const median = (xs: number[]) => Number(xs.sort((a, b) => a - b)[xs.length >> 1]!.toPrecision(3))

  const git = Bun.spawnSync(['git', 'rev-parse', '--short', 'HEAD'], { cwd: ROOT })
  return {
    version: (await Bun.file(path.join(ROOT, 'package.json')).json()).version,
    commit: git.stdout.toString().trim(),
    date: new Date().toISOString().slice(0, 10),
    machine: `bun ${Bun.version}, ${process.platform} ${process.arch}`,
    bundles: Object.fromEntries((await measure()).map(s => [s.entry, { bytes: s.bytes, gzip: s.gzip }])),
    client,
    usPerOp: Object.fromEntries(CASES.map(([name], i) => [name, median(rounds[i]!)])),
  }
}

function row(name: string, before: number | undefined, after: number, unit: string): string {
  const change = before === undefined ? 'novo' : `${after > before ? '+' : ''}${((after / before - 1) * 100).toFixed(1)}%`
  return `| ${name} | ${before ?? '-'} | ${after} ${unit} | ${change} |`
}

function compare(a: Snapshot, b: Snapshot): string {
  const lines = [`| Métrica | ${a.version} | ${b.version} | Mudança |`, '|---|---:|---:|---:|']
  for (const [name, us] of Object.entries(b.usPerOp)) lines.push(row(name, a.usPerOp[name], us, 'µs'))
  for (const [name, s] of Object.entries({ ...b.bundles, ...b.client })) {
    const before = (a.bundles[name] ?? a.client[name])?.bytes
    if (before !== s.bytes) lines.push(row(name, before, s.bytes, 'bytes'))
  }
  return lines.join('\n')
}

const [mode, from, to] = process.argv.slice(2)
if (mode === '--compare' && from && to) {
  console.log(compare(await Bun.file(fileOf(from)).json(), await Bun.file(fileOf(to)).json()))
} else {
  const snapshot = await collect()
  console.log(JSON.stringify(snapshot, null, 2))
  if (mode === '--save') await Bun.write(fileOf(snapshot.version), `${JSON.stringify(snapshot, null, 2)}\n`)
}
