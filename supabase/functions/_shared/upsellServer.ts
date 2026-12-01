// ============================================
// Bite Me Baby — Shared server-side upsell context loader (R166, pure orchestration)
// ============================================
// R166 (Owner 2026-12-01): ใช้ให้ server EF (social-ai-worker / social-post-worker)
//   inject upsell_config เหมือน client (R160) — ข้อมูล AI ทุกช่องทางตรงกัน
//   ปิดช่องว่าง "upsell_config มีแค่เว็บ ไม่มี server"
//
// ไฟล์นี้ไม่มี Deno API — รับ fetchJson (ฝั่ง worker ส่ง rest() เข้ามา) เพื่อ bundle/ทดสอบง่าย
//   อ่าน products (มี price) + business_settings.upsell_config → buildUpsellContext (cart-based)
//   หรือ buildUpsellPromoLine (config-based สำหรับโพสต์ที่ไม่มีตะกร้า)
// ZERO-FAKE: ข้อมูลขาด/ดึงไม่ได้ = คืน '' (ห้ามเดา)
// ============================================

import { buildUpsellContext } from './aiUpsellContext.ts'
import { parseUpsellConfig, UPSELL_CONFIG_KEY } from './upsellConfig.ts'

export interface UpsellCatalogProduct {
  id: string
  name: string
  price: number
  is_available?: boolean | null
  is_featured?: boolean | null
  archived?: boolean | null
}

export interface UpsellFetchResult {
  status: number
  j: any
}

export type UpsellFetch = (path: string) => Promise<UpsellFetchResult>

const PRODUCTS_PATH =
  '/rest/v1/products?select=id,name,price,is_available,is_featured&archived=eq.false&limit=300'
const SETTINGS_PATH = `/rest/v1/business_settings?select=value&key=eq.${UPSELL_CONFIG_KEY}&limit=1`

async function loadCatalogAndConfig(fetchJson: UpsellFetch): Promise<{
  catalog: UpsellCatalogProduct[]
  cfg: ReturnType<typeof parseUpsellConfig>
}> {
  const [prodRes, cfgRes] = await Promise.all([fetchJson(PRODUCTS_PATH), fetchJson(SETTINGS_PATH)])
  const catalog: UpsellCatalogProduct[] =
    prodRes && prodRes.status === 200 && Array.isArray(prodRes.j) ? prodRes.j : []
  const rawCfg =
    cfgRes && cfgRes.status === 200 && Array.isArray(cfgRes.j) && cfgRes.j[0] ? cfgRes.j[0].value : null
  return { catalog, cfg: parseUpsellConfig(rawCfg) }
}

/**
 * cart-based upsell (สำหรับตอบคอมเมนต์/ข้อความที่ลูกค้ากำลังสั่ง):
 *   cartProductIds = สินค้าที่ลูกค้าสั่ง/เอ่ยถึง → แนะนำสินค้าอื่นตามที่แอดมินตั้ง
 * คืน '' เมื่อไม่มี cart / ดึงข้อมูลไม่ได้ / ไม่มีอะไรแนะนำ
 */
export async function loadUpsellContext(
  fetchJson: UpsellFetch,
  cartProductIds: string[],
  max = 6,
): Promise<string> {
  if (!cartProductIds || cartProductIds.length === 0) return ''
  const { catalog, cfg } = await loadCatalogAndConfig(fetchJson)
  if (catalog.length === 0) return ''
  const cart = catalog.filter((p) => cartProductIds.includes(p.id))
  return buildUpsellContext(cart, catalog, cfg, max)
}

/**
 * config-based โปรโมชัน (สำหรับโพสต์ที่ไม่มีตะกร้า):
 *   รายการสินค้าที่แอดมินเลือก (manual productIds) หรือ featured (auto) → บรรทัด DATA ให้ AI อ้างอิง
 * คืน '' เมื่อปิด upsell / ไม่มีรายการ / ดึงข้อมูลไม่ได้
 */
export async function loadUpsellPromoLine(fetchJson: UpsellFetch, max = 6): Promise<string> {
  const { catalog, cfg } = await loadCatalogAndConfig(fetchJson)
  if (!cfg.enabled || catalog.length === 0) return ''
  const ids =
    cfg.mode === 'manual' ? cfg.productIds : catalog.filter((p) => p.is_featured).map((p) => p.id)
  const picks = catalog.filter((p) => ids.includes(p.id)).slice(0, Math.max(1, max))
  if (picks.length === 0) return ''
  const list = picks.map((p) => `${p.name} ${p.price}฿`).join(', ')
  return (
    '\nUPSELL (เมนูที่ร้านอยากโปรโมตตามที่แอดมินตั้ง — ใช้ประกอบเนื้อหาได้หากสอดคล้อง ' +
    'ห้ามแต่งราคา/สต็อกเพิ่ม ใช้ข้อมูลจริงจากรายการนี้เท่านั้น): ' +
    list
  )
}