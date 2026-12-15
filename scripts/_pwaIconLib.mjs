// Shared PNG icon rendering for PWA asset scripts (generate + backfill).
// Uses pngjs (already in node_modules via the `qrcode` dependency) and a
// small bilinear resampler — no new dependencies. Source is flattened onto
// the brand cream (#FFF7ED) first so every output is fully opaque.
import { PNG } from 'pngjs'

export const PWA_ICON_BG = { r: 255, g: 247, b: 237 }

function flattenOntoBg(png) {
  const { width, height, data } = png
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255
    data[i] = Math.round(data[i] * a + PWA_ICON_BG.r * (1 - a))
    data[i + 1] = Math.round(data[i + 1] * a + PWA_ICON_BG.g * (1 - a))
    data[i + 2] = Math.round(data[i + 2] * a + PWA_ICON_BG.b * (1 - a))
    data[i + 3] = 255
  }
  return { width, height, data }
}

export function loadFlattenedPng(buffer) {
  return flattenOntoBg(PNG.sync.read(buffer))
}

function sampleBilinear(src, sw, sh, x, y) {
  const x0 = Math.max(0, Math.min(sw - 1, Math.floor(x)))
  const y0 = Math.max(0, Math.min(sh - 1, Math.floor(y)))
  const x1 = Math.min(sw - 1, x0 + 1)
  const y1 = Math.min(sh - 1, y0 + 1)
  const fx = Math.max(0, Math.min(1, x - x0))
  const fy = Math.max(0, Math.min(1, y - y0))
  const idx = (xx, yy) => (yy * sw + xx) * 4
  const out = [0, 0, 0, 255]
  for (let c = 0; c < 3; c++) {
    const top = src[idx(x0, y0) + c] * (1 - fx) + src[idx(x1, y0) + c] * fx
    const bot = src[idx(x0, y1) + c] * (1 - fx) + src[idx(x1, y1) + c] * fx
    out[c] = Math.round(top * (1 - fy) + bot * fy)
  }
  return out
}

function blankCanvas(size) {
  const png = new PNG({ width: size, height: size })
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = PWA_ICON_BG.r
    png.data[i + 1] = PWA_ICON_BG.g
    png.data[i + 2] = PWA_ICON_BG.b
    png.data[i + 3] = 255
  }
  return png
}

/** Center-square-crop then scale to size×size (purpose "any"). */
export function renderAnyIcon(src, size) {
  const out = blankCanvas(size)
  const side = Math.min(src.width, src.height)
  const ox = Math.floor((src.width - side) / 2)
  const oy = Math.floor((src.height - side) / 2)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sx = ox + ((x + 0.5) * side) / size - 0.5
      const sy = oy + ((y + 0.5) * side) / size - 0.5
      const [r, g, b, a] = sampleBilinear(src.data, src.width, src.height, sx, sy)
      const o = (y * size + x) * 4
      out.data[o] = r
      out.data[o + 1] = g
      out.data[o + 2] = b
      out.data[o + 3] = a
    }
  }
  return out
}

/** Whole logo contained in the central fitRatio box on cream (purpose "maskable"). */
export function renderMaskableIcon(src, size, fitRatio = 0.8) {
  const out = blankCanvas(size)
  const box = size * fitRatio
  const scale = Math.min(box / src.width, box / src.height)
  const dw = Math.max(1, Math.round(src.width * scale))
  const dh = Math.max(1, Math.round(src.height * scale))
  const dx0 = Math.round((size - dw) / 2)
  const dy0 = Math.round((size - dh) / 2)
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const sx = ((x + 0.5) / scale) - 0.5
      const sy = ((y + 0.5) / scale) - 0.5
      const [r, g, b, a] = sampleBilinear(src.data, src.width, src.height, sx, sy)
      const o = ((dy0 + y) * size + (dx0 + x)) * 4
      out.data[o] = r
      out.data[o + 1] = g
      out.data[o + 2] = b
      out.data[o + 3] = a
    }
  }
  return out
}

export function pngBuffer(png) {
  return PNG.sync.write(png)
}

/** The standard 4-file set from one flattened source PNG. */
export function buildIconSetBuffers(src) {
  return {
    icon192: pngBuffer(renderAnyIcon(src, 192)),
    icon512: pngBuffer(renderAnyIcon(src, 512)),
    icon512Maskable: pngBuffer(renderMaskableIcon(src, 512)),
    appleTouch180: pngBuffer(renderAnyIcon(src, 180)),
  }
}
