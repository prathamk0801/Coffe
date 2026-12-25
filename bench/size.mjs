/**
 * Download sizes of the build in dist (gzipped where hosts do so) against their limits.
 *
 *   npm run build && node bench/size.mjs
 *
 * If a limit is passed on purpose, raise it here in the same change.
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const LIMITS_KB = {
  'loading screen (first JS + CSS)': 125,
  'all JS': 640,
  fonts: 210,
  'largest picture or HDRI': 1700,
}

const dir = 'dist/assets'
const zipped = (f) => zlib.gzipSync(fs.readFileSync(f)).length / 1000
const size = (f) => fs.statSync(f).size / 1000
const files = fs.readdirSync(dir).map((f) => path.join(dir, f))
const sum = (list, measure) => list.reduce((total, f) => total + measure(f), 0)
const first = [...fs.readFileSync('dist/index.html', 'utf8').matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => path.join('dist', m[1]))

const measured = {
  'loading screen (first JS + CSS)': sum(first, zipped),
  'all JS': sum(
    files.filter((f) => f.endsWith('.js')),
    zipped,
  ),
  fonts: sum(
    files.filter((f) => f.endsWith('.woff2')),
    size,
  ),
  'largest picture or HDRI': Math.max(...files.filter((f) => /\.(hdr|jpg|png|webp)$/.test(f)).map(size)),
}
for (const [name, limit] of Object.entries(LIMITS_KB)) {
  const kb = measured[name]
  const ok = kb > 0 && kb <= limit
  console.log(`${ok ? 'ok  ' : 'OVER'} ${name.padEnd(34)} ${kb.toFixed(0).padStart(5)} kB  (limit ${limit})`)
  if (!ok) process.exitCode = 1
}
