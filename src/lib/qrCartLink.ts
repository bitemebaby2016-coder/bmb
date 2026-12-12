// ============================================
// Bite Me Baby — Product QR deep-link (?add=) — QR-to-Cart (Owner-approved 2026-12-12)
// ============================================
// สัญญา URL สำหรับ QR รายเมนู (พิมพ์แจก/แอดมินสร้าง):
//   https://biteme-baby.com/shop?add=<b64url(JSON {v:1,id})>
// - แยกจาก ?cart= เดิมโดยสิ้นเชิง: ?cart= = REPLACE (ตั้งตะกร้าตามลิงก์โซเชียล, R104)
//   ส่วน ?add= = ADDITIVE (เพิ่มรายการเดียวลงตะกร้าเดิม ห้ามล้างของเดิม)
//   handler ฝั่ง Layout เรียก cartStore.addItem() โดยตรง — ไม่แตะ effect ?cart=
// - ในลิงก์มีแค่ product id — ไม่มีราคา/ข้อมูลธุรกิจอื่น (ราคา server ยึดใหม่เสมอ)
// - product id มาจาก catalog จริงเท่านั้น ห้าม hardcode ในโค้ดผู้เรียก
// ============================================

import type { Product } from '@/types'
import type { OrderMode } from '@/config/platformConfig'
import { deriveOrderMode } from '@/lib/talkToBite'
import { lineKeyFor } from '@/store/cartStore'

export const QR_ADD_PARAM = 'add'

/** domain canonical เดียวกับ cartShareUrl (src/lib/cartDeepLink.ts) */
export const QR_CANONICAL_ORIGIN = 'https://biteme-baby.com'

function toB64Url(json: string): string {
  const bytes = new TextEncoder().encode(json)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64Url(s: string): string {
  const padded = s.replace(/-/g, '+').replace(/_/g, '/')
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4))
  const bin = atob(padded + pad)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

/** เข้ารหัส product id เดียวเป็นค่า ?add= (id ว่าง = '') */
export function encodeQrParam(productId: string): string {
  const id = (productId ?? '').trim()
  if (!id) return ''
  return toB64Url(JSON.stringify({ v: 1, id }))
}

/** ถอดค่า ?add= → product id ที่ validate แล้ว (ผิดรูป = null ห้ามเดา) */
export function decodeQrParam(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null
  try {
    const parsed = JSON.parse(fromB64Url(raw)) as { v?: unknown; id?: unknown }
    if (!parsed || Number(parsed.v) !== 1) return null
    if (typeof parsed.id !== 'string' || !parsed.id.trim()) return null
    return parsed.id
  } catch {
    return null
  }
}

/**
 * ถอด % ที่อาจโดน re-encode ระหว่างสแกน/คัดลอกข้ามแอป (best-effort สูงสุด 3 ชั้น
 * แบบ normalizeCartParam ของ ?cart=) — ค่าปกติไม่มี % = ไม่ถูกแตะ
 */
export function normalizeQrParam(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null
  const direct = decodeQrParam(raw)
  if (direct) return direct
  let cur = raw
  for (let i = 0; i < 3 && cur.includes('%'); i++) {
    try {
      const dec = decodeURIComponent(cur)
      if (dec === cur) break
      const id = decodeQrParam(dec)
      if (id) return id
      cur = dec
    } catch { break }
  }
  return null
}

/** URL เต็มสำหรับพิมพ์ QR — origin ค่าเริ่มต้น = production canonical */
export function qrProductUrl(productId: string, origin: string = QR_CANONICAL_ORIGIN): string {
  const enc = encodeQrParam(productId)
  return enc ? `${origin}/shop?${QR_ADD_PARAM}=${enc}` : `${origin}/shop`
}

/** เมนูมีกลุ่มแอดออนที่เปิดขายจริง (is_active !== false) — mirror OrderBuilderModal:85-88 */
export function hasActiveAddons(product: Pick<Product, 'addons'>): boolean {
  return (Array.isArray(product.addons) ? product.addons : [])
    .some((a) => (a as unknown as Record<string, unknown>).is_active !== false)
}

/** เมนูสั่งได้ตอนนี้ไหม — มีจริงใน catalog + เปิดขาย + ไม่ archived + มีสิทธิ์อย่างน้อยหนึ่งโหมด */
export function isQrProductOrderable(product: Product | null | undefined): boolean {
  if (!product) return false
  if (product.is_available === false) return false
  if ((product as { archived?: boolean }).archived === true) return false
  return deriveOrderMode(product) !== null
}

export interface QrCartLineLike {
  product: { id: string }
  quantity: number
  customizations?: Record<string, unknown>
  line_mode?: OrderMode
  __line_key?: string
}

/** หาบรรทัดตะกร้าไลน์เดียวกันเป๊ะ (product+mode+options) ด้วย lineKeyFor ตัวเดียวกับ store */
export function findQrExistingLine(
  items: ReadonlyArray<QrCartLineLike>,
  productId: string,
  mode: OrderMode,
  customizations?: Record<string, unknown>,
): QrCartLineLike | null {
  const key = lineKeyFor(productId, mode, customizations ?? {})
  return items.find((i) => (i.__line_key ?? lineKeyFor(i.product.id, i.line_mode, i.customizations)) === key) ?? null
}

export type QrLandingAction =
  | { kind: 'unavailable' }
  | { kind: 'open-builder'; mode: OrderMode }
  | { kind: 'confirm-duplicate'; mode: OrderMode; existingQty: number }
  | { kind: 'add-bare'; mode: OrderMode }

/**
 * ตัดสิน landing ของ QR สำหรับเมนูที่ไม่มีตัวเลือก (bare path เท่านั้น —
 * path ที่มีแอดออนเปิด builder ก่อนแล้วเช็ก duplicate ตอนยืนยันตัวเลือก):
 *  - เมนูใช้ไม่ได้/ไม่มีสิทธิ์ทั้งสองโหมด → unavailable (ห้ามแตะตะกร้า)
 *  - มีแอดออนเปิดขาย → open-builder
 *  - บรรทัดเดียวกันมีในตะกร้าแล้ว → confirm-duplicate (Owner: ถามก่อน +1 ห้ามบวกเงียบ)
 *  - อื่น ๆ → add-bare ด้วย mode จาก deriveOrderMode (canonical ห้าม hardcode)
 */
export function resolveQrLanding(
  product: Product | null | undefined,
  items: ReadonlyArray<QrCartLineLike>,
): QrLandingAction {
  if (!isQrProductOrderable(product)) return { kind: 'unavailable' }
  const p = product as Product
  const mode = deriveOrderMode(p) as OrderMode
  if (hasActiveAddons(p)) return { kind: 'open-builder', mode }
  const existing = findQrExistingLine(items, p.id, mode, {})
  if (existing) return { kind: 'confirm-duplicate', mode, existingQty: existing.quantity }
  return { kind: 'add-bare', mode }
}
