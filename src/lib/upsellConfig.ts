// ============================================
// Bite Me Baby — R152: Upsell / Cross-sell configuration (pure)
// ============================================
// ปัญหาเดิม: "อัพเซล" ไม่มีที่เก็บและไม่มี UI — คำนวณสดด้วย pickRecommendations (rule-based)
//   ทำให้แอดมินคุมรายการที่ลูกค้าเห็นไม่ได้ และสินค้าใหม่/เมนูที่ถูกลบ ลิงก์ผิดได้ง่าย
// R152: เก็บค่าใน business_settings (key = upsell_config) ด้วย API เดิม (get/setBusinessSetting)
//   - mode='auto'   = ใช้สินค้าที่ available ทั้งหมด (สินค้าใหม่โผล่อัตโนมัติ ไม่ต้องแก้)
//   - mode='manual' = ใช้รายการ productIds ที่แอดมินเลือก (มี disabledIds สำหรับปิดชั่วคราว)
//   - perProduct    = ผูกรายคู่ "เมนูหลัก → สินค้าที่แนะนำ" (ถ้าไม่มีคู่นี้ = ใช้ค่ากลาง)
//   - crossSellAddonIds = allowlist ท็อปปิ้งที่โผล่แผง cross-sell (ว่าง = ใช้สวิตช์ cross_sell เดิม)
// pure = ไม่ fetch ตัวเอง · อ่านค่าไม่พัง = default (พฤติกรรมเดิม) · ออเดอร์เก่าไม่กระทบ
// ============================================

import type { Product, ProductAddon } from '@/types'

export const UPSELL_CONFIG_KEY = 'upsell_config'

export type UpsellMode = 'auto' | 'manual'

export interface UpsellConfig {
  /** false = ปิดอัพเซลทั้งระบบ (คงค่าเดิมไว้เปิดครั้งหลัง) */
  enabled: boolean
  mode: UpsellMode
  /** หัวข้อที่โชว์หน้าลูกค้า */
  title: string
  /** จำนวนสูงสุดที่โชว์ */
  maxItems: number
  /** manual: รายการสินค้าที่เลือก (ลำดับ = ลำดับโชว์) */
  productIds: string[]
  /** ปิดชั่วคราว (ยังอยู่ในรายการแต่ไม่โชว์) */
  disabledIds: string[]
  /** เมนูหลัก → สินค้าที่แนะนำ (ไม่มีคู่ = ใช้ค่ากลาง) */
  perProduct: Record<string, string[]>
  /** allowlist ท็อปปิ้งสำหรับแผง cross-sell (ว่าง = fallback สวิตช์ cross_sell ต่อ addon) */
  crossSellAddonIds: string[]
}

export const DEFAULT_UPSELL_CONFIG: UpsellConfig = {
  enabled: true,
  mode: 'auto',
  title: 'อาจอยากลองเพิ่ม',
  maxItems: 4,
  productIds: [],
  disabledIds: [],
  perProduct: {},
  crossSellAddonIds: [],
}

function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0) : []
}

function num(v: unknown, def: number, min: number, max: number): number {
  const n = Number(v)
  if (!Number.isFinite(n)) return def
  return Math.min(max, Math.max(min, Math.floor(n)))
}

/** อ่านค่าที่บันทึกไว้ (ค่าเก่า/ไม่ครบ = default + normalize) */
export function parseUpsellConfig(raw: unknown): UpsellConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_UPSELL_CONFIG, productIds: [], disabledIds: [], perProduct: {}, crossSellAddonIds: [] }
  }
  const r = raw as Record<string, unknown>
  const perProduct: Record<string, string[]> = {}
  if (r.perProduct && typeof r.perProduct === 'object' && !Array.isArray(r.perProduct)) {
    for (const [k, v] of Object.entries(r.perProduct as Record<string, unknown>)) {
      if (k) perProduct[k] = strArray(v)
    }
  }
  return {
    enabled: r.enabled !== false,
    mode: r.mode === 'manual' ? 'manual' : 'auto',
    title: typeof r.title === 'string' && r.title.trim() ? r.title.trim() : DEFAULT_UPSELL_CONFIG.title,
    maxItems: num(r.maxItems, DEFAULT_UPSELL_CONFIG.maxItems, 1, 12),
    productIds: strArray(r.productIds),
    disabledIds: strArray(r.disabledIds),
    perProduct,
    crossSellAddonIds: strArray(r.crossSellAddonIds),
  }
}

/** แอดมินเลือกเองเฉพาะเมนูหลักนี้ไหม (มี key = มีแม้เป็น array ว่าง = ไม่ชวนเลย) */
export function upsellIdsForProduct(cfg: UpsellConfig, productId: string): string[] | null {
  return Object.prototype.hasOwnProperty.call(cfg.perProduct, productId) ? cfg.perProduct[productId] : null
}

function isSellable(p: Product): boolean {
  return p.is_available !== false && !(p as unknown as Record<string, unknown>).archived
}

/**
 * จัดรายการสินค้าที่แนะนำให้ลูกค้าเห็น (ต่อสินค้าหลัก 1 ชิ้น)
 * - auto = ทั้งหมดที่ขายได้ (สินค้าใหม่โผล่เอง) · manual = productIds
 * - perProduct มาก่อนเสมอ · disabledIds ตัดทิ้ง · featured มาก่อน · เรียงตามลำดับที่เลือก
 * - อ้าง product.id จริง + ตัดสินค้าที่หาย/archive แล้วอัตโนมัติ (ไม่มีลิงก์ตาย)
 */
export function resolveUpsellProducts(
  product: Product,
  catalog: Product[],
  cfg: UpsellConfig,
  maxOverride?: number,
): Product[] {
  if (!product || !cfg.enabled) return []
  const all = (catalog || []).filter((p) => p && p.id !== product.id && isSellable(p))
  const byId = new Map(all.map((p) => [p.id, p]))
  const pair = upsellIdsForProduct(cfg, product.id)
  const ids = pair ?? (cfg.mode === 'manual' ? cfg.productIds : all.map((p) => p.id))
  const disabled = new Set(cfg.disabledIds)
  const picked: Product[] = []
  const seen = new Set<string>()
  for (const id of ids) {
    if (seen.has(id) || disabled.has(id)) continue
    const p = byId.get(id)
    if (!p) continue
    seen.add(id)
    picked.push(p)
  }
  // featured ขึ้นก่อน (เสถียรตามลำดับเดิม) — ช่วยให้สินค้าใหม่โดนเลือกง่ายขึ้นเล็กน้อย
  const ranked = [...picked.filter((p) => p.is_featured), ...picked.filter((p) => !p.is_featured)]
  const max = maxOverride ?? cfg.maxItems
  return ranked.slice(0, Math.max(1, max))
}

/**
 * cross-sell: คืน true/false = บังคับให้/ไม่ให้โชว์ท็อปปิ้งตัวนี้
 * คืน null = ไม่มีกฎกลาง → ใช้สวิตช์ cross_sell ต่อ addon เดิม (backward compatible)
 */
export function crossSellDecision(cfg: UpsellConfig, addonId: string): boolean | null {
  if (cfg.crossSellAddonIds.length === 0) return null
  return cfg.crossSellAddonIds.includes(addonId)
}

/** รวมท็อปปิ้งทั้งหมดในร้าน (สำหรับตัวเลือก allowlist cross-sell ในหน้าแอดมิน) */
export function collectAddonGroups(products: Product[]): Array<{ addon: ProductAddon; productId: string; productName: string }> {
  const out: Array<{ addon: ProductAddon; productId: string; productName: string }> = []
  for (const p of products || []) {
    const list = Array.isArray(p.addons) ? p.addons : []
    for (const a of list) {
      if (!a || !a.id) continue
      if ((a as unknown as Record<string, unknown>).is_active === false) continue
      out.push({ addon: a, productId: p.id, productName: p.name })
    }
  }
  return out
}