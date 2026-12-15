// ============================================
// Bite Me Baby — brand PWA icon generator (Task: PWA logo/install banner, Phase 2)
// Generates the exact-size PNG set Chrome/iOS need (192 any / 512 any /
// 512 maskable / 180 apple-touch) from the admin-uploaded brand logo at
// upload time in the browser (canvas). Pure crop/fit math is exported for
// unit tests; canvas rendering needs a real browser (jsdom cannot rasterize).
//
// Source rules (evidence-based, 2026-12-15 Phase 0):
//   * prod BMB logo_url_icon is a 160x160 webp (too small even for 192);
//     bundled Logo/Head Logo.png is 500x500. Minimum accepted side is 192
//     (upscale to 512 allowed, smoothing on) — below that the icon would be
//     unreadable mush, so upload is rejected with a Thai message.
//   * SVG rejected: manifest icons must be raster PNG for installability.
//   * `any` icons: center-square-crop, full-bleed on brand cream.
//   * maskable: whole logo fitted into the central 80% safe zone on cream
//     (Android masks crop ~20% edges; nothing critical may live there).
//   * apple-touch: opaque cream background (iOS composites on black
//     otherwise and does not accept transparency well).
// Declared sizes are asserted against the produced blobs' real dimensions.
// ============================================

export const BRAND_ICON_BG = '#FFF7ED'
export const BRAND_ICON_MASKABLE_FIT = 0.8
export const BRAND_ICON_MIN_SIDE = 192

export interface BrandIconSpec {
  /** brands column the generated URL is stored in (m258) */
  column: 'logo_url_icon_192' | 'logo_url_icon_512' | 'logo_url_icon_512_maskable' | 'logo_apple_touch_180'
  size: number
  purpose: 'any' | 'maskable'
  kind: 'icon192' | 'icon512' | 'icon512Maskable' | 'appleTouch180'
}

export const BRAND_ICON_SPECS: BrandIconSpec[] = [
  { column: 'logo_url_icon_192', size: 192, purpose: 'any', kind: 'icon192' },
  { column: 'logo_url_icon_512', size: 512, purpose: 'any', kind: 'icon512' },
  { column: 'logo_url_icon_512_maskable', size: 512, purpose: 'maskable', kind: 'icon512Maskable' },
  { column: 'logo_apple_touch_180', size: 180, purpose: 'any', kind: 'appleTouch180' },
]

export interface BrandIconSet {
  icon192: Blob
  icon512: Blob
  icon512Maskable: Blob
  appleTouch180: Blob
}

/** Center square crop rect for a srcW×srcH source (pure). */
export function squareCropRect(srcW: number, srcH: number): { sx: number; sy: number; side: number } {
  const side = Math.min(srcW, srcH)
  return { sx: Math.floor((srcW - side) / 2), sy: Math.floor((srcH - side) / 2), side }
}

/** Contain-fit rect of srcW×srcH inside a size×size box at fitRatio (pure). */
export function containFitRect(
  srcW: number,
  srcH: number,
  size: number,
  fitRatio: number,
): { dx: number; dy: number; dw: number; dh: number } {
  const box = size * fitRatio
  const scale = Math.min(box / srcW, box / srcH)
  const dw = Math.max(1, Math.round(srcW * scale))
  const dh = Math.max(1, Math.round(srcH * scale))
  return { dx: Math.round((size - dw) / 2), dy: Math.round((size - dh) / 2), dw, dh }
}

/** Throw a Thai, admin-readable Error when the source cannot become a valid PWA icon set. */
export function assertUsableBrandLogoSource(meta: {
  width: number
  height: number
  type?: string
  name?: string
}): void {
  const type = (meta.type ?? '').toLowerCase()
  const name = (meta.name ?? '').toLowerCase()
  if (type.includes('svg') || name.endsWith('.svg')) {
    throw new Error('โลโก้ PWA ใช้ไฟล์ SVG ไม่ได้ — กรุณาอัปโหลดไฟล์ PNG หรือ WebP แทนครับ')
  }
  if (!meta.width || !meta.height) {
    throw new Error('อ่านขนาดรูปโลโก้ไม่ได้ — กรุณาเลือกไฟล์รูป PNG/WebP ใหม่ครับ')
  }
  if (Math.min(meta.width, meta.height) < BRAND_ICON_MIN_SIDE) {
    throw new Error(
      `รูปโลโก้เล็กเกินไป (${meta.width}×${meta.height}) — ไอคอน PWA ต้องชัดถึง 512×512 กรุณาใช้ไฟล์ที่มีด้านอย่างน้อย ${BRAND_ICON_MIN_SIDE}×${BRAND_ICON_MIN_SIDE} พิกเซลครับ`,
    )
  }
}

type DrawableSource = CanvasImageSource & { width: number; height: number }

async function loadDrawable(source: Blob): Promise<{ drawable: DrawableSource; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(source)
    return { drawable: bitmap as unknown as DrawableSource, cleanup: () => bitmap.close() }
  }
  const url = URL.createObjectURL(source)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return { drawable: img, cleanup: () => URL.revokeObjectURL(url) }
  } catch (err) {
    URL.revokeObjectURL(url)
    throw err
  }
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('สร้างภาพไอคอน PNG ไม่สำเร็จ (toBlob คืนค่าว่าง)'))
    }, 'image/png')
  })
}

async function assertBlobSize(blob: Blob, expected: number): Promise<void> {
  if (typeof createImageBitmap !== 'function') return
  const bmp = await createImageBitmap(blob)
  const { width, height } = bmp
  bmp.close()
  if (width !== expected || height !== expected) {
    throw new Error(`ไอคอนที่สร้างมีขนาด ${width}×${height} ไม่ตรงที่ประกาศ ${expected}×${expected} — หยุดบันทึกไว้ก่อนครับ`)
  }
}

function renderAny(source: DrawableSource, size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('เบราว์เซอร์สร้าง canvas ไม่ได้ — ลองอัปเดต Chrome แล้วอัปโหลดใหม่ครับ')
  ctx.fillStyle = BRAND_ICON_BG
  ctx.fillRect(0, 0, size, size)
  const { sx, sy, side } = squareCropRect(source.width, source.height)
  ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size)
  return canvas
}

function renderMaskable(source: DrawableSource, size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('เบราว์เซอร์สร้าง canvas ไม่ได้ — ลองอัปเดต Chrome แล้วอัปโหลดใหม่ครับ')
  ctx.fillStyle = BRAND_ICON_BG
  ctx.fillRect(0, 0, size, size)
  const { dx, dy, dw, dh } = containFitRect(source.width, source.height, size, BRAND_ICON_MASKABLE_FIT)
  ctx.drawImage(source, dx, dy, dw, dh)
  return canvas
}

/**
 * Generate the 4-file PWA icon set from an uploaded logo Blob/File.
 * Throws Thai Errors (shown verbatim in AdminBrands) on unusable input.
 */
export async function generateBrandIconSet(source: Blob & { name?: string }): Promise<BrandIconSet> {
  // SVG must be rejected before decoding (a 0x0 placeholder would otherwise
  // trip the unreadable-size message instead of the SVG message).
  const type = (source.type ?? '').toLowerCase()
  const name = (source.name ?? '').toLowerCase()
  if (type.includes('svg') || name.endsWith('.svg')) {
    throw new Error('โลโก้ PWA ใช้ไฟล์ SVG ไม่ได้ — กรุณาอัปโหลดไฟล์ PNG หรือ WebP แทนครับ')
  }
  const { drawable, cleanup } = await loadDrawable(source)
  try {
    assertUsableBrandLogoSource({
      width: drawable.width,
      height: drawable.height,
      type: source.type,
      name: source.name,
    })
    const icon192 = await canvasToPng(renderAny(drawable, 192))
    const icon512 = await canvasToPng(renderAny(drawable, 512))
    const icon512Maskable = await canvasToPng(renderMaskable(drawable, 512))
    const appleTouch180 = await canvasToPng(renderAny(drawable, 180))
    await assertBlobSize(icon192, 192)
    await assertBlobSize(icon512, 512)
    await assertBlobSize(icon512Maskable, 512)
    await assertBlobSize(appleTouch180, 180)
    return { icon192, icon512, icon512Maskable, appleTouch180 }
  } finally {
    cleanup()
  }
}
