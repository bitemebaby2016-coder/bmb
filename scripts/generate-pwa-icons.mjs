// Regenerates the static fallback PWA icons in public/ from Logo/Head Logo.png
// (500x500 cream "Bite me baby" artwork — Phase 0 evidence 2026-12-15).
// Run: node scripts/generate-pwa-icons.mjs
// These files back the build manifest (vite.config.ts) whenever the dynamic
// /manifest.webmanifest endpoint cannot resolve a brand icon set.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadFlattenedPng, buildIconSetBuffers } from './_pwaIconLib.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const srcPath = join(root, 'Logo', 'Head Logo.png')
const src = loadFlattenedPng(readFileSync(srcPath))
console.log(`source: ${srcPath} (${src.width}x${src.height})`)

const set = buildIconSetBuffers(src)
const files = {
  'pwa-192x192.png': set.icon192,
  'pwa-512x512.png': set.icon512,
  'pwa-512-maskable.png': set.icon512Maskable,
  'apple-touch-icon.png': set.appleTouch180,
}
for (const [name, buf] of Object.entries(files)) {
  const out = join(root, 'public', name)
  writeFileSync(out, buf)
  console.log(`wrote ${out} (${buf.length} bytes)`)
}
