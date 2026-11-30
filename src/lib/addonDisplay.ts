// ============================================
// Bite Me Baby — Add-on display helpers
// Renders the customer's add-on/topping choices stored in cart customizations
// and order_items.customizations as readable lines:
//   e.g. "➕ Extra cheese (Normal, Extra cheese)  +฿15"
// R151: ราคาที่แสดง = ราคาที่คิดเงินจริง (promo_price ถ้ามี · option_prices ทับราคากลุ่ม)
//   และแยก "ราคาต่อหน่วย" (linePrice) กับ "ราคาบรรทัดจริง" (lineTotal = linePrice × จำนวน)
//   เพื่อให้ตัวเลขในตะกร้า/เช็คเอาท์ลงตัวกับยอดรวมที่คูณจำนวนแล้ว
// ใช้ร่วมกันทั้ง client (ตะกร้า/เช็คเอาท์/ติดตาม) และฝั่งพิมพ์ (สติกเกอร์/ใบครัว)
// ราคาคิดเงินจริงยังเป็น server-authoritative เสมอ (migration 016 → 181 → 237
//   compute_addons_price) — ไฟล์นี้เป็น display layer ล้วน
// ============================================

import type { CartItem, Product, ProductAddon } from '@/types'
import { effectiveAddonPrice } from '@/lib/addonMarginGuard'

export interface AddOnLine {
  /** R151: id กลุ่ม add-on (ใช้หาต้นทุน/น้ำหนักกำไรฝั่ง admin) */
  addonId: string
  groupName: string
  kind: 'radio' | 'checkbox' | 'text'
  selections: string[]
  note?: string
  /** ราคารวมของบรรทัดนี้ "ต่อหน่วยสินค้า 1 ชิ้น" (รวม option_prices แล้ว) */
  unitPrice: number
  /** จำนวนที่เลือกในกลุ่มนี้ (text = 1 เมื่อมีข้อความ) */
  units: number
  /** unitPrice × units — ราคาต่อหน่วยสินค้า */
  linePrice: number
  /** linePrice × quantity — ราคาบรรทัดจริงในตะกร้า/บิล */
  lineTotal: number
}

export interface AddOnChoiceSnapshot {
  addonId?: string
  /** R151: ชื่อกลุ่มที่ snapshot ตอนสั่ง (ใช้ตอนพิมพ์/ติดตามที่ไม่มีแคตตาล็อก) */
  addonName?: string
  selections?: string[]
  note?: string
}

export function getAddonForId(addons: ProductAddon[] | undefined, addonId: string): ProductAddon | null {
  const list: any[] = Array.isArray(addons) ? addons : []
  return list.find((a) => String(a.id) === String(addonId)) || null
}

/** R151: ตารางราคาต่อตัวเลือก (option_prices) ที่แอดมินตั้ง — ไม่มี = ใช้ราคากลุ่ม */
export function addonOptionPrices(addon: Partial<ProductAddon> | Record<string, unknown> | null | undefined): Record<string, number> {
  const raw = (addon as Record<string, unknown> | null | undefined)?.option_prices
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = Number(v)
    if (Number.isFinite(n) && n >= 0) out[String(k)] = n
  }
  return out
}

/** R151: ราคาต่อหน่วยของตัวเลือกหนึ่ง (option_prices ทับราคากลุ่ม · ราคากลุ่มใช้ promo_price) */
export function addonOptionPrice(
  addon: Partial<ProductAddon> | Record<string, unknown> | null | undefined,
  option: string,
): number {
  const table = addonOptionPrices(addon)
  const hit = table[String(option)]
  return hit !== undefined ? hit : effectiveAddonPrice(addon)
}

/** R151: ราคารวมของชุดตัวเลือกที่เลือก (ต่อหน่วยสินค้า) */
export function addonSelectionsPrice(
  addon: Partial<ProductAddon> | Record<string, unknown> | null | undefined,
  selections: string[],
): number {
  if (!Array.isArray(selections) || selections.length === 0) return 0
  const table = addonOptionPrices(addon)
  if (Object.keys(table).length === 0) return effectiveAddonPrice(addon) * selections.length
  return selections.reduce((sum, opt) => sum + addonOptionPrice(addon, opt), 0)
}

/** Resolve raw choices (with optional Addon definitions for names/prices). */
export function addOnLinesFromChoices(
  addons: ProductAddon[] | undefined,
  choices: AddOnChoiceSnapshot[] | undefined,
  quantity = 1,
): AddOnLine[] {
  const raw: AddOnChoiceSnapshot[] = Array.isArray(choices) ? choices : []
  const qty = Math.max(1, Number(quantity) || 1)
  const lines: AddOnLine[] = []
  for (const choice of raw) {
    const addon = choice.addonId ? getAddonForId(addons, choice.addonId) : null
    const selections = Array.isArray(choice.selections) ? choice.selections.map(String) : []
    const note = typeof choice.note === 'string' ? choice.note.trim() : ''
    const isText = addon?.type === 'text'
    const isEmpty = selections.length === 0 && note.trim() === ''
    if (isEmpty && !isText) continue
    const units = isText ? (selections.length > 0 || note.trim() !== '' ? 1 : 0) : selections.length
    // ราคารวมของบรรทัด "ต่อหน่วยสินค้า" (option_prices บวกตามตัวเลือกที่เลือก)
    const linePrice = isText ? effectiveAddonPrice(addon) : addonSelectionsPrice(addon, selections)
    lines.push({
      addonId: String(choice.addonId || ''),
      groupName: addon?.name || choice.addonName || String(choice.addonId || ''),
      kind: addon?.type || 'checkbox',
      selections,
      note: isText ? note : undefined,
      // unitPrice = ราคาเฉลี่ยต่อตัวเลือก (ราคากลุ่มเดิม = 15 · units 2 → 15 เหมือนเดิม)
      unitPrice: units > 0 ? linePrice / units : 0,
      units,
      linePrice,
      lineTotal: linePrice * qty,
    })
  }
  return lines
}

/**
 * Resolve the raw customizations object into readable lines (cart context —
 * the product already carries its addon definitions).
 * customizations look like: { addOns: [{ addonId, selections, note }] }
 */
export function resolveAddOnLines(
  product: Product | null | undefined,
  customizations?: Record<string, any> | null,
  quantity = 1,
): AddOnLine[] {
  if (!product) return []
  return addOnLinesFromChoices(product.addons, customizations?.addOns, quantity)
}

/** Client-side add-on estimate for one cart item (server is authoritative). */
export function addOnTotalFor(item: Pick<CartItem, 'product' | 'customizations'>): number {
  return resolveAddOnLines(item.product, item.customizations).reduce((sum, l) => sum + l.linePrice, 0)
}

/** R151: ยอด add-on ของบรรทัดตะกร้า (คูณจำนวนสินค้าแล้ว) — ใช้ตรวจกับยอดรวมที่แสดง */
export function addOnLineTotalFor(item: Pick<CartItem, 'product' | 'customizations'> & { quantity?: number }): number {
  return resolveAddOnLines(item.product, item.customizations, item.quantity).reduce((sum, l) => sum + l.lineTotal, 0)
}

/** One-line summary e.g. "Sweetness: Normal, Extra cheese (+฿15)" — used in compact rows. */
export function addOnSummaryText(item: Pick<CartItem, 'product' | 'customizations'>): string {
  const lines = resolveAddOnLines(item.product, item.customizations)
  if (lines.length === 0) return ''
  return lines.map((l) => {
    const parts: string[] = []
    if (l.groupName) parts.push(l.groupName)
    if (l.selections.length > 0) parts.push(l.selections.join(', '))
    if (l.note && l.note.trim()) parts.push(`("${l.note.trim()}")`)
    let label = parts.join(': ')
    if (l.linePrice > 0) label += ` +฿${l.linePrice}`
    return label
  }).join(' • ')
}