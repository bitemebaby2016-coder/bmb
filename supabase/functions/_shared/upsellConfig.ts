// ============================================
// Bite Me Baby — Shared Upsell / Cross-sell configuration (pure, generic)
// ============================================
// R166 (Owner 2026-12-01): ย้าย pure core ของ upsell_config จาก src/lib/upsellConfig.ts
//   มาไว้ที่นี่เป็นแหล่งเดียว (single-source) เพื่อให้ client (Vite) และ server EF
//   (social-ai-worker / social-post-worker) ใช้ตรรกะชุดเดียวกัน — ปิดช่องว่าง
//   "upsell_config มีแค่เว็บ ไม่มี server" (R166 ต่อเนื่องจาก R160)
//
// ไฟล์นี้ห้ามมี Deno/EF API (fetch/Deno) และ forbidden import จาก @/types —
//   นิยาม type โครงสร้าง (UpsellProductLike) แทน · generic <T> คงชนิดฝั่ง caller
//   (client ได้ Product[] คืน, server ได้ชนิดของตัวเอง) · src/lib/upsellConfig.ts
//   เป็น re-export + helper แอดมิน (collectAddonGroups) เท่านั้น
// pure = ไม่ fetch ตัวเอง · อ่านค่าไม่พัง = default (พฤติกรรมเดิม) · ออเดอร์เก่าไม่กระทบ
// ============================================

// ---- type โครงสร้าง (แทน Product/ProductAddon ฝั่ง @/types เพื่อ bundle EF ได้) ----

export interface UpsellAddonLike {
  id: string
  is_active?: boolean | null
}

export interface UpsellProductLike {
  id: string
  name: string
  price: number
  is_available?: boolean | null
  is_featured?: boolean | null
  archived?: boolean | null
  addons?: UpsellAddonLike[] | null
  // R183: cross-date upsell guard — fields for mode eligibility
  available_same_day?: boolean | null
  available_preorder?: boolean | null
  is_preorder?: boolean | null
}

export const UPSELL_CONFIG_KEY = 'upsell_config'

export type UpsellMode = 'auto' | 'manual'

export type OrderMode = 'SAME_DAY' | 'PRE_ORDER' | null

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
  /** allowlist แอดออนสำหรับแผง cross-sell (ว่าง = fallback สวิตช์ cross_sell ต่อ addon) */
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

function isSellable(p: UpsellProductLike): boolean {
  return p.is_available !== false && !(p as unknown as Record<string, unknown>).archived
}

/** R183: ตรวจสอบว่าสินค้าขายได้ในโหมดไหน (mirror talkToBite.deriveOrderMode) */
function getProductOrderMode(p: UpsellProductLike): 'SAME_DAY' | 'PRE_ORDER' | null {
  const pre = p.available_preorder ?? p.is_preorder
  const same = p.available_same_day ?? !p.is_preorder
  if (pre && !same) return 'PRE_ORDER'
  if (same) return 'SAME_DAY'
  return null
}

/**
 * จัดรายการสินค้าที่แนะนำให้ลูกค้าเห็น (ต่อสินค้าหลัก 1 ชิ้น)
 * - auto = ทั้งหมดที่ขายได้ (สินค้าใหม่โผล่เอง) · manual = productIds
 * - perProduct มาก่อนเสมอ · disabledIds ตัดทิ้ง · featured มาก่อน · เรียงตามลำดับที่เลือก
 * - อ้าง product.id จริง + ตัดสินค้าที่หาย/archive แล้วอัตโนมัติ (ไม่มีลิงก์ตาย)
 * - generic <T> คงชนิด caller (client: Product[] · server: row ของตัวเอง)
 * - R183: orderMode — กรองให้แนะนำเฉพาะสินค้าโหมดเดียวกับตะกร้า (ป้องกันอัพเซลข้ามวันที่)
 * - R197: scheduleMap — เมนูจองล่วงหน้า (PRE_ORDER) ต้องมีวันจัดส่งในปฏิทิน (menu_schedule)
 *   จึงแนะนำได้เท่านั้น (Owner 2026-12-11: อัพเซลโชว์เมนูที่ยังไม่ลงปฏิทินและกดสั่งได้จริง —
 *   caller ฝั่งเว็บต้องส่งทั้ง orderMode + scheduleMap มาเสมอ · ไม่ส่ง = พฤติกรรมเดิม R183)
 */
export function resolveUpsellProducts<T extends UpsellProductLike>(
  product: T,
  catalog: T[],
  cfg: UpsellConfig,
  maxOverride?: number,
  orderMode?: OrderMode,
  scheduleMap?: Record<string, string>,
): T[] {
  if (!product || !cfg.enabled) return []
  let all = (catalog || []).filter((p) => p && p.id !== product.id && isSellable(p))
  // R183: cross-date guard — กรองตามโหมดสั่งซื้อของตะกร้า
  if (orderMode) {
    all = all.filter((p) => getProductOrderMode(p) === orderMode)
  }
  // R197: calendar guard — โหมดจองล่วงหน้าต้องมีวันในปฏิทินรอบถัดไป (map จาก menu_schedule published)
  // กรองที่ `all` ก่อนสร้าง byId ⇒ ครอบทั้ง auto/manual/perProduct (ลิงก์ตาย/เมนูยังไม่ลงปฏิทินไม่มีวันโผล่)
  if (orderMode === 'PRE_ORDER' && scheduleMap) {
    all = all.filter((p) => Boolean(scheduleMap[p.id]))
  }
  const byId = new Map(all.map((p) => [p.id, p]))
  const pair = upsellIdsForProduct(cfg, product.id)
  const ids = pair ?? (cfg.mode === 'manual' ? cfg.productIds : all.map((p) => p.id))
  const disabled = new Set(cfg.disabledIds)
  const picked: T[] = []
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
 * cross-sell: คืน true/false = บังคับให้/ไม่ให้โชว์แอดออนตัวนี้
 * คืน null = ไม่มีกฎกลาง → ใช้สวิตช์ cross_sell ต่อ addon เดิม (backward compatible)
 */
export function crossSellDecision(cfg: UpsellConfig, addonId: string): boolean | null {
  if (cfg.crossSellAddonIds.length === 0) return null
  return cfg.crossSellAddonIds.includes(addonId)
}