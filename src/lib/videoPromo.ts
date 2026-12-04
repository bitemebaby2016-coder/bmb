// ============================================
// Bite Me Baby — WP4 Video Promo pure helpers
// Pure, I/O-free helpers shared by the Admin Marketing WP4 panel,
// the marketing growth API, and tests. No Supabase / DOM access here.
// ============================================

/** Output mode for a WP4 video job. */
export type VideoPromoMode = 'model' | 'overlay'

/** A menu item chosen as a reference/overlay source. */
export interface VideoPromoMenuRef {
  id: string
  name: string
  image_url: string
  price?: number
}

/** Brand text + overlay configuration for a 9:16 promo video. */
export interface VideoPromoBrand {
  brandName: string
  headline: string
  hours: string
  contact: string
}

/** A single menu frame placed inside the 9:16 overlay composition. */
export interface OverlayMenuFrame {
  name: string
  image_url: string
  price?: number
}

/** The composed overlay specification (mode "overlay"). */
export interface OverlaySpec {
  aspect: '9:16'
  brand: VideoPromoBrand
  menuFrames: OverlayMenuFrame[]
}

/** Input for {@link buildVideoPrompt}. */
export interface BuildVideoPromptInput {
  brand: VideoPromoBrand
  menuNames: string[]
  /** The original, user-typed prompt (may be empty). */
  extraPrompt?: string
}

/** Input for {@link buildOverlaySpec}. */
export interface BuildOverlaySpecInput {
  brand: VideoPromoBrand
  menus: VideoPromoMenuRef[]
}

export const DEFAULT_BRAND_NAME = 'Bite Me Baby'
export const MAX_OVERLAY_MENUS = 12

/** Default brand text used when the admin has not typed anything. */
export function defaultVideoPromoBrand(): VideoPromoBrand {
  return {
    brandName: DEFAULT_BRAND_NAME,
    headline: 'WE ARE OPEN',
    hours: '',
    contact: '',
  }
}

function clean(value: string | undefined | null): string {
  return (value ?? '').toString().trim()
}

/**
 * Compose a video prompt (Thai) from brand text + selected menu names +
 * the admin's own prompt. The admin prompt is always preserved verbatim
 * (appended last) so manual edits are never lost.
 */
export function buildVideoPrompt(input: BuildVideoPromptInput): string {
  const brand = input.brand
  const lines: string[] = []

  const brandName = clean(brand.brandName) || DEFAULT_BRAND_NAME
  lines.push(`สร้างวิดีโอโปรโมตแนวตั้ง 9:16 สำหรับแบรนด์ ${brandName}`)

  const headline = clean(brand.headline)
  if (headline) lines.push(`ข้อความหลัก: ${headline}`)

  const hours = clean(brand.hours)
  if (hours) lines.push(`เวลาเปิด-ปิด: ${hours}`)

  const contact = clean(brand.contact)
  if (contact) lines.push(`ช่องทางสั่งซื้อ/ติดต่อ: ${contact}`)

  const menuNames = (input.menuNames ?? []).map(clean).filter(Boolean)
  if (menuNames.length > 0) {
    lines.push(`เมนูที่นำมาใช้เป็น reference/overlay: ${menuNames.join(', ')}`)
    lines.push('ใช้รูปภาพเมนูจริงเป็น reference และ overlay ข้อความแบรนด์ให้ตัวอักษรไทยชัดเจน ไม่เพี้ยน')
  }

  const extra = clean(input.extraPrompt)
  if (extra) lines.push(extra)

  return lines.join('\n')
}

/**
 * Build a 9:16 overlay specification from brand text + selected menus.
 * Returns null when there is nothing to compose (no brand and no menu).
 */
export function buildOverlaySpec(input: BuildOverlaySpecInput): OverlaySpec | null {
  const brand: VideoPromoBrand = {
    brandName: clean(input.brand.brandName) || DEFAULT_BRAND_NAME,
    headline: clean(input.brand.headline),
    hours: clean(input.brand.hours),
    contact: clean(input.brand.contact),
  }
  const menuFrames: OverlayMenuFrame[] = (input.menus ?? [])
    .slice(0, MAX_OVERLAY_MENUS)
    .map((m) => ({
      name: clean(m.name),
      image_url: clean(m.image_url),
      price: typeof m.price === 'number' ? m.price : undefined,
    }))
    .filter((m) => m.name || m.image_url)

  const hasBrand = !!(brand.headline || brand.hours || brand.contact)
  if (!hasBrand && menuFrames.length === 0) return null

  return { aspect: '9:16', brand, menuFrames }
}

/**
 * Human-readable summary of an overlay spec (used for the preview caption
 * and as a safe fallback description when no encoder is available).
 */
export function describeOverlay(spec: OverlaySpec): string {
  const parts: string[] = []
  const b = spec.brand
  if (b.headline) parts.push(b.headline)
  if (b.brandName) parts.push(b.brandName)
  if (b.hours) parts.push(b.hours)
  if (b.contact) parts.push(b.contact)
  const menuCount = spec.menuFrames.length
  const menuLine = menuCount > 0 ? `${menuCount} เมนู` : 'ไม่มีเมนู'
  return `${spec.aspect} · ${parts.join(' · ') || '(ไม่มีข้อความ)'} · ${menuLine}`
}