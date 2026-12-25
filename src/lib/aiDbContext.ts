// ============================================
// Bite Me Baby — AI DB Context Builder (AI-CTX / WS-3)
// ============================================
// ดึงข้อมูลจริงจาก Supabase (anon key + RLS เท่านั้น — ไม่ใช้ service role)
// แล้วย่อเป็น context กระชับให้โมเดล "ตอบจาก context เท่านั้น" กันมโนราคา/เมนู
//
// Security:
//   - อ่านผ่าน public client เดิม (src/lib/supabase.ts) — RLS กรองอยู่แล้ว
//   - ตารางที่อ่านมี anon SELECT grant (migration 097/100): products,
//     product_categories, promotions, business_settings, delivery_zones (R213)
//   - READ-ONLY เด็ดขาด (ตาม AI-02 guardrail)
//
// R213 (แผน AI Customer Context Rev 2): +โซนค่าส่งจริงจาก delivery_zones (brand/tenant
// scoped) + DELIVERY QUOTE ตามระยะเมื่อมีพิกัดลูกค้า + โปรเข้า context เฉพาะที่ "ใช้ได้จริง
// ณ วันนี้ (BKK)" และอนุมัติแล้วเท่านั้น (R203 pending ห้ามหลุด) — ZERO-FAKE ทุกบล็อก
//
// Cache: 1 fetch ต่อ ~7 นาที (ไม่ query ทุกข้อความ) + invalidate() สำหรับ invalidate
// เมื่อเปลี่ยนหน้าเมนู/แก้แคตตาล็อก
// R96 Phase 3: Product data uses session-based cache with explicit invalidation
// ============================================

import { supabase } from './supabase'
import { getCachedProducts, resetProductCacheForTests } from './productCache'
// R159: ใช้ตรรกะ STORE STATUS + MENU CALENDAR ชุดเดียวกับ server (shopContext.ts)
// ปิดช่องว่าง "context builder สองทาง" (G5) — pure helper ใช้ได้ทั้งฝั่ง client/EF
import {
  buildStoreStatusLines,
  buildMenuCalendarLines,
  type RoundStatusRow,
} from '../../supabase/functions/_shared/storeStatusLines.ts'
// R165: จัดประเภทเมนูตามรอบจัดส่ง/ปฏิทิน (mirror server R100) — ห้ามบอกเมนูยังไม่ลงปฏิทินว่าสั่งวันนี้ได้
import {
  assessProductWindows,
  type ProductWindowStatus,
  type WindowScheduleRow,
  type WindowRound,
} from '../../supabase/functions/_shared/orderWindow.ts'
// R166 Phase 7 (F-TEN1): brand-scoped menu — NULL brand_id = shared (เมนูเดิมไม่หาย)
// R213 (Task 2/6): โซนค่าส่ง scope ตาม tenant ของ brand ที่ resolve (pattern เดียวกับ products)
import { resolveActiveBrandId, resolveActiveTenantId } from './tenantScopedReads'
// R213 (Task 1/2): โซนค่าส่งจริงจาก delivery_zones + quote ตามระยะ — pure helper ชุดเดียวกับ server
import {
  buildDeliveryZonesLines,
  type ZoneRow,
} from '../../supabase/functions/_shared/deliveryZonesLines.ts'
// R213 (Task 5): โปรที่ "ใช้ได้จริง ณ วันนี้" เท่านั้น (วันที่ + อนุมัติแล้ว) — pure helper ชุดเดียวกับ server
import {
  filterPromotionsForContext,
  type PromoContextRow,
} from '../../supabase/functions/_shared/promoContextFilter.ts'
// R222: กติกาส่งฟรี 2 ชั้น — pure helper ชุดเดียวกับ server (geocodePlace/social-ai-worker)
import {
  resolveFreeShippingTiers,
  describeFreeShippingTiers,
} from '../../supabase/functions/_shared/freeShippingTiers.ts'

// จำกัดขนาด context กันโมเดลโดนทิ้ง (R159: ยก 3,500→4,500 เพื่อรองรับ STORE STATUS +
// MENU CALENDAR ให้เท่า server shopContext.ts — ยังเผื่อคำตอบในมือ ~1,500 tokens)
const MAX_CONTEXT_CHARS = 4500

/** วันนี้ (Asia/Bangkok UTC+7) เป็น YYYY-MM-DD — ใช้กรอง delivery_rounds / menu_schedule */
function bkkToday(): string {
  return new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)
}

// ความสดของ cache (7 นาที — handoff แนะ 5–10 นาที)
const CACHE_TTL_MS = 7 * 60 * 1000

interface CacheEntry {
  builtAt: number
  /** false = ดึงไม่ได้เลย (ทุกตารางล้ม) — text คง '' และไม่มีบล็อกค่าส่ง */
  ok: boolean
  /** ข้อความ context ฐาน (ยังไม่รวมบล็อก DELIVERY SERVICE / QUOTE / suffix กันมโน) */
  text: string
  /** แถวโซนค่าส่ง (null = ดึง delivery_zones ล้มเหลว — ZERO-FAKE) · R213 D2: แยกนอก cache เพื่อ quote ต่อเรียก */
  zones: ZoneRow[] | null
}

let cache: CacheEntry | null = null

/** Invalidate the cached DB context (call after catalog/settings changes). */
export function invalidateDbContext(): void {
  cache = null
}

/** Test-only: clear cache synchronously. */
export function resetDbContextCacheForTests(): void {
  cache = null
}

interface RawProduct {
  id: string
  name: string
  price: number
  category_id: string | null
  is_available: boolean
  is_featured: boolean
  stock?: number | null
  brand_id?: string | null
}

interface RawCategory {
  id: string
  name: string
}

interface RawPromotion {
  name: string
  description: string | null
  discount_type: string | null
  discount_value: number | null
  min_order_amount: number | null
  start_date: string | null
  end_date: string | null
  is_banner: boolean | null
  approval_id: string | null
}

/** R213: โซนค่าส่ง (delivery_zones) — scope ตาม tenant/branch ของ brand ที่ resolve */
interface RawZone extends ZoneRow {
  branch_id?: string | null
  tenant_id?: string | null
}

interface RawSetting {
  key: string
  value: Record<string, unknown>
}

/** R159: delivery_rounds subset สำหรับ STORE STATUS (mirror shopContext.ts) */
interface RawRound {
  status: string | null
  display_name: string | null
  cutoff_time: string | null
  pre_order_cutoff: string | null
  delivery_start: string | null
  delivery_end: string | null
  max_capacity: number | string | null
  current_count: number | string | null
  scheduled_date: string | null
  round_key: string | null
}

/** R159: menu_schedule subset สำหรับ MENU CALENDAR (mirror shopContext.ts) */
interface RawScheduleRow {
  scheduled_date: string
  product_id: string
}

export interface DbContextResult {
  /** ข้อความ context ฐาน (ยังไม่รวมบล็อกค่าส่ง/quote/suffix — R213) */
  text: string
  /** true เมื่อดึงสำเร็จอย่างน้อย 1 ตาราง */
  ok: boolean
  /** ตารางที่ดึงล้มเหลว (skip ข้อมูลส่วนนั้น — ไม่ทำให้ทั้ง context พัง) */
  failedTables: string[]
  /** โซนค่าส่งที่ดึงได้ (null = ดึงล้มเหลว — ZERO-FAKE) */
  zones: ZoneRow[] | null
}

/** Read one table; failure of a single table must not break the rest. */
async function safeSelect<T>(
  tableName: string,
  failedTables: string[],
  build: () => PromiseLike<{ data: T[] | null; error: { message?: string } | null }>
): Promise<T[]> {
  try {
    const { data, error } = await build()
    if (error) throw error
    return data ?? []
  } catch (e) {
    console.warn(`[AI DB Context] skip table "${tableName}":`, e instanceof Error ? e.message : e)
    failedTables.push(tableName)
    return []
  }
}

/**
 * R213 (Task 5): ดึงสถานะอนุมัติของโปรแบนเนอร์ (content_approvals) แล้วกรองโปรที่
 * "ใช้ได้จริง ณ วันนี้ (BKK)" — โปรแบนเนอร์ที่รออนุมัติ/ยังไม่ส่งตรวจ ห้ามหลุดเข้า context (R203)
 * อ่านสถานะอนุมัติไม่ได้ (anon/RLS) → โปรแบนเนอร์ถูกตัดทั้งหมด (fail-closed, ZERO-FAKE)
 */
async function filterPromotionsWithApprovals(
  promotions: RawPromotion[],
  failedTables: string[],
): Promise<PromoContextRow[]> {
  const bannerIds = promotions
    .filter((p) => p.is_banner && p.approval_id)
    .map((p) => p.approval_id as string)
  if (bannerIds.length === 0) {
    return filterPromotionsForContext(promotions, new Map<string, string>(), bkkToday())
  }
  let approvalStatusById: ReadonlyMap<string, string> | null = null
  try {
    const { data, error } = await supabase
      .from('content_approvals')
      .select('id,status')
      .in('id', bannerIds)
    if (error) throw error
    approvalStatusById = new Map((data ?? []).map((r) => [String(r.id), String(r.status)]))
  } catch (e) {
    console.warn(
      '[AI DB Context] อ่านสถานะอนุมัติโปรแบนเนอร์ไม่ได้ — ตัดโปรแบนเนอร์ออกจาก context (fail-closed):',
      e instanceof Error ? e.message : e,
    )
    failedTables.push('content_approvals')
  }
  return filterPromotionsForContext(promotions, approvalStatusById, bkkToday())
}

/** ดึงข้อมูลจาก DB (fresh query เสมอ — caller ควรผ่าน cache wrapper) */
async function fetchDbContext(forceRefresh = false): Promise<DbContextResult> {
  const failedTables: string[] = []

  // R96 Phase 3: Use product cache for real-time product data with explicit invalidation
  let products: RawProduct[] = []
  try {
    const cachedProducts = await getCachedProducts(forceRefresh)
    if (cachedProducts && cachedProducts.length > 0) {
      products = cachedProducts.map(p => ({
        id: p.id,
        name: p.name,
        price: p.price,
        category_id: p.category_id,
        is_available: p.is_available,
        is_featured: p.is_featured,
        stock: p.stock ?? null,
        brand_id: (p as unknown as { brand_id?: string | null }).brand_id ?? null,
      }))
    } else {
      // Cache empty or failed — try direct query as fallback
      failedTables.push('products')
      products = await safeSelect<RawProduct>('products', failedTables, () =>
        supabase
          .from('products')
          .select('id,name,price,category_id,is_available,is_featured,stock,brand_id')
          .order('sort_order', { ascending: true })
          .limit(200)
      )
    }
  } catch (e) {
    console.warn('[AI DB Context] product cache failed, falling back to direct query:', e)
    failedTables.push('products')
    products = await safeSelect<RawProduct>('products', failedTables, () =>
      supabase
        .from('products')
        .select('id,name,price,category_id,is_available,is_featured,stock,brand_id')
        .order('sort_order', { ascending: true })
        .limit(200)
    )
  }

  // R166 Phase 7 (F-TEN1): กรองเมนูตาม brand — brand_id NULL = shared (เมนูเดิมไม่หาย)
  const activeBrandId = resolveActiveBrandId()
  if (activeBrandId) {
    products = products.filter((p) => {
      const bid = (p as unknown as { brand_id?: string | null }).brand_id
      return !bid || bid === activeBrandId
    })
  }

  const [categories, promotions, settings, rounds, schedule, zonesRaw] = await Promise.all([
    safeSelect<RawCategory>('product_categories', failedTables, () =>
      supabase.from('product_categories').select('id,name').limit(50)
    ),
    // R213 (Task 5): +วันเริ่ม/แบนเนอร์/คิวอนุมัติ + กรองวันหมดอายุที่ query (or null-safe
    // เพื่อไม่ตัดโปรไม่มีวันหมด) — อนุมัติ/ช่วงวันเต็มตัดสินอีกชั้นที่ filterPromotionsForContext
    safeSelect<RawPromotion>('promotions', failedTables, () =>
      supabase
        .from('promotions')
        .select('name,description,discount_type,discount_value,min_order_amount,start_date,end_date,is_active,is_banner,approval_id')
        .eq('is_active', true)
        .or(`end_date.gte.${bkkToday()},end_date.is.null`)
        .limit(20)
    ),
    safeSelect<RawSetting>('business_settings', failedTables, () =>
      supabase.from('business_settings').select('key,value').limit(40)
    ),
    // R159: รอบจัดส่งวันนี้→อนาคต (mirror shopContext.ts) — สำหรับ STORE STATUS (สด)
    safeSelect<RawRound>('delivery_rounds', failedTables, () =>
      supabase
        .from('delivery_rounds')
        .select('status,display_name,cutoff_time,pre_order_cutoff,delivery_start,delivery_end,max_capacity,current_count,scheduled_date,round_key')
        .or(`scheduled_date.gte.${bkkToday()},scheduled_date.is.null`)
        .order('scheduled_date', { ascending: true })
        .limit(40)
    ),
    // R159: ปฏิทินเมนูจริง (published, วันนี้→) — สำหรับ MENU CALENDAR
    safeSelect<RawScheduleRow>('menu_schedule', failedTables, () =>
      supabase
        .from('menu_schedule')
        .select('scheduled_date,product_id')
        .eq('is_published', true)
        .gte('scheduled_date', bkkToday())
        .order('scheduled_date', { ascending: true })
        .limit(200)
    ),
    // R213 (Task 2): โซนค่าส่งจริงจากแอดมิน (is_active เท่านั้น) — AI ตอบค่าส่งจากตารางนี้เสมอ
    safeSelect<RawZone>('delivery_zones', failedTables, () =>
      supabase
        .from('delivery_zones')
        .select('name,min_distance_km,max_distance_km,fee,is_active,branch_id,tenant_id')
        .eq('is_active', true)
    ),
  ])

  const ok =
    products.length > 0 || categories.length > 0 || promotions.length > 0 || settings.length > 0
  if (!ok) {
    // ทุกตารางล้มเหลว → ไม่มี context (โมเดลใช้ base prompt และบอกตามจริงแทนการมโน)
    return { text: '', ok: false, failedTables, zones: null }
  }

  // R213 (Task 6): โซนค่าส่ง scope ตาม tenant ของ brand ที่ resolve (pattern เดียวกับ products R166
  // — tenant_id NULL = shared) — ผู้เช่าไม่เห็นโซน/ค่าส่งของ tenant อื่น
  // ดึง delivery_zones ล้มเหลว → zones = null (ไม่ใช่ []) เพื่อให้บล็อกบอกตามจริง "ห้ามเดาค่าส่ง"
  const zonesFailed = failedTables.includes('delivery_zones')
  let zones: RawZone[] = zonesFailed ? [] : zonesRaw
  const activeTenantId = resolveActiveTenantId()
  if (activeTenantId && !zonesFailed) {
    zones = zonesRaw.filter((z) => {
      const zt = (z as { tenant_id?: string | null }).tenant_id
      return !zt || zt === activeTenantId
    })
  }

  // R213 (Task 5): โปรที่ AI พูดถึงได้ = ใช้ได้จริง ณ วันนี้ (BKK) + โปรแบนเนอร์ต้อง
  // อนุมัติแล้วเท่านั้น (R203) — อ่านสถานะอนุมัติไม่ได้ = ตัดโปรแบนเนอร์ทิ้ง (fail-closed)
  const visiblePromotions = await filterPromotionsWithApprovals(promotions, failedTables)

  const catName = new Map(categories.map((c) => [c.id, c.name]))
  const available = products.filter((p) => p.is_available)
  const unavailable = products.filter((p) => !p.is_available)

  const lines: string[] = []

  // --- R165: MENU แยกตามรอบจัดส่ง/ปฏิทิน (mirror server R100) ---
  // ห้ามบอกเมนูที่ยังไม่ลงปฏิทิน (pre-order ยังไม่มีวัน) ว่า "ขายได้วันนี้" — ต้องแยกให้ถูก
  const roundsFailed = failedTables.includes('delivery_rounds')
  const scheduleFailed = failedTables.includes('menu_schedule')
  const canClassify = !roundsFailed && !scheduleFailed
  const statusById = new Map<string, ProductWindowStatus>()
  if (canClassify) {
    for (const s of assessProductWindows(
      available.map((p) => p.id),
      schedule as unknown as WindowScheduleRow[],
      rounds as unknown as WindowRound[],
    )) {
      statusById.set(s.product_id, s)
    }
  }

  const groupByCat = (list: RawProduct[]): string[] => {
    const byCat = new Map<string, RawProduct[]>()
    for (const p of list) {
      const key = p.category_id || 'อื่น ๆ'
      if (!byCat.has(key)) byCat.set(key, [])
      byCat.get(key)!.push(p)
    }
    const out: string[] = []
    for (const [catId, items] of byCat) {
      const catLabel = catName.get(catId) || catId
      out.push(
        `  [${catLabel}]: ` +
          items.map((p) => `${p.name} ${p.price}฿${p.is_featured ? '★แนะนำ' : ''}`).join(', '),
      )
    }
    return out
  }

  if (canClassify) {
    const sameDay: RawProduct[] = []
    const preOrder: RawProduct[] = []
    const passed: RawProduct[] = []
    for (const p of available) {
      const st = statusById.get(p.id)
      if (!st || st.reason === 'same_day_open' || st.reason === 'data_unavailable') sameDay.push(p)
      else if (st.reason === 'pre_order_bookable') preOrder.push(p)
      else passed.push(p) // pre_order_day_passed | no_open_round_today
    }
    if (sameDay.length > 0) {
      lines.push('MENU ส่งวันนี้ (Same-Day — สั่งได้วันนี้):')
      lines.push(...groupByCat(sameDay))
    }
    if (preOrder.length > 0) {
      lines.push('MENU พรีออเดอร์ (Pre-Order — จองล่วงหน้าตามวันในปฏิทินเท่านั้น):')
      lines.push(...groupByCat(preOrder))
    }
    if (passed.length > 0) {
      lines.push(
        'MENU ผ่านรอบ/วันนี้ไม่มีรอบ (สั่งไม่ได้ — ห้ามบอกว่าสั่งวันนี้ได้): ' +
          passed.map((p) => p.name).join(', '),
      )
    }
  } else {
    // ดึงรอบ/ปฏิทินไม่ได้ → ห้ามเคลม "วันนี้" (ZERO-FAKE)
    lines.push('MENU (ราคาจาก DB — ยังไม่ยืนยันรอบส่ง ให้บอกให้ลูกค้าเช็ครอบที่หน้าร้าน):')
    lines.push(...groupByCat(available))
  }
  if (unavailable.length > 0) {
    lines.push(`MENU หมดวันนี้ (ห้ามบอกว่าสั่งได้): ${unavailable.map((p) => p.name).join(', ')}`)
  }

  // --- R159: STORE STATUS (สด) + MENU CALENDAR (mirror server shopContext.ts ตรรกะชุดเดียวกัน) ---
  // ZERO-FAKE: ตารางดึงล้มเหลว (อยู่ใน failedTables) = ส่ง null ให้บอกตามจริง ไม่ใช่ [] (ไม่มีข้อมูล)
  lines.push(
    ...buildStoreStatusLines(
      roundsFailed ? null : (rounds as unknown as RoundStatusRow[]),
      settings,
      new Date(),
    ),
  )
  {
    const nameById = new Map(products.map((p) => [p.id, p.name]))
    const calRows = scheduleFailed
      ? null
      : schedule.map((r) => ({
          scheduled_date: r.scheduled_date,
          product_name: nameById.get(r.product_id) || null,
        }))
    lines.push(...buildMenuCalendarLines(calRows, new Date()))
  }

  // --- โปรโมชันที่ active (R213: เฉพาะโปรที่ใช้ได้จริง ณ วันนี้ + อนุมัติแล้ว) ---
  if (visiblePromotions.length > 0) {
    lines.push('PROMOTIONS (active):')
    for (const promo of visiblePromotions) {
      const parts = [promo.name]
      if (promo.discount_type === 'percentage' && promo.discount_value != null) {
        parts.push(`ลด ${promo.discount_value}%`)
      } else if (promo.discount_type === 'fixed_amount' && promo.discount_value != null) {
        parts.push(`ลด ${promo.discount_value}฿`)
      }
      if (promo.min_order_amount) parts.push(`ขั้นต่ำ ${promo.min_order_amount}฿`)
      if (promo.end_date) parts.push(`ถึงวันที่ ${promo.end_date}`)
      if (promo.description) parts.push(`(${promo.description})`)
      lines.push(`  - ${parts.join(' ')}`)
    }
  }

  // --- ตั้งค่าร้าน (เวลาร้าน/โซนส่ง/วิธีชำระ — เลือกเฉพาะ key ที่โมเดลใช้ตอบได้) ---
  if (settings.length > 0) {
    lines.push('STORE SETTINGS:')
    for (const s of settings) {
      // value เป็น JSONB — ย่อเป็น JSON สั้น ๆ (ตัดข้อมูลยาว/ไม่เกี่ยว)
      const brief = JSON.stringify(s.value)
      if (brief && brief.length <= 200) {
        lines.push(`  - ${s.key}: ${brief}`)
      }
    }
  }

  // --- R216 (Owner 2026-12-20): กติกาส่งฟรีจาก delivery_policy ที่แอดมินตั้ง —
  //     ค่าเดียวกับ compute_delivery_fee ฝั่ง server (waiver) · ไม่เปิดใช้ = ห้ามสัญญาส่งฟรี
  //     R222 (Owner 2026-12-23): 2 ชั้น — ชั้นแคบ (150฿/2.5กม.) + ชั้นกว้าง (199฿/3.5กม.)
  //     อ่านค่าจริงจาก delivery_policy ทั้ง 4 คีย์ (ไม่ตั้งชั้นแคบ = ชั้นเดียวแบบเดิม) ---
  const deliveryPolicy = settings.find((s) => s.key === 'delivery_policy')?.value as Record<string, unknown> | undefined
  if (deliveryPolicy && typeof deliveryPolicy === 'object') {
    const enforced = deliveryPolicy.free_shipping_enforced === true
    const threshold = Number(deliveryPolicy.free_shipping_threshold)
    if (enforced && Number.isFinite(threshold)) {
      const tiers = resolveFreeShippingTiers({
        threshold,
        radiusKmWide: deliveryPolicy.free_shipping_radius_km_wide as number | null | undefined,
        thresholdNarrow: deliveryPolicy.free_shipping_threshold_narrow as number | null | undefined,
        radiusKmNarrow: deliveryPolicy.free_shipping_radius_km_narrow as number | null | undefined,
        shopRadiusKm: deliveryPolicy.bite_drive_radius_km as number | null | undefined,
      })
      lines.push(`FREE SHIPPING (ตามที่แอดมินตั้ง — ใช้จริงที่ checkout): ${describeFreeShippingTiers(tiers)}`)
    } else {
      lines.push('FREE SHIPPING: ขณะนี้ร้านยังไม่เปิดใช้โปรส่งฟรี (ห้ามสัญญาส่งฟรีกับลูกค้า)')
    }
  }

  return {
    text: lines.join('\n'),
    ok: true,
    failedTables,
    // ดึงล้มเหลว = null (ZERO-FAKE "ห้ามเดา") · ดึงได้แต่ว่าง = [] ("ไม่มีโซนเปิดใช้")
    zones: zonesFailed ? null : (zones as ZoneRow[]),
  }
}

/**
 * ข้อความ context พร้อมคำสั่งกันมโน — พร้อม inject ใน system message.
 * ใช้ cache (TTL 7 นาที); `forceRefresh = true` เพื่อ bypass cache.
 * ถ้าดึงไม่ได้เลย → คืน '' (โมเดลใช้ base prompt + บอกว่าเช็คข้อมูลไม่ได้ ห้ามเดา).
 *
 * R213 (Task 2/D2): บล็อก DELIVERY SERVICE ต่อท้ายบล็อก STORE SETTINGS — ตารางโซน
 * cache ร่วมได้ แต่ DELIVERY QUOTE (ตามพิกัดลูกค้า) คำนวณ "ต่อเรียก" นอก cache เสมอ
 * เมื่อ caller ส่ง `opts.distanceKm` มา (ไม่ส่ง = ตารางโซนอย่างเดียว AI ขอพิกัดเอง)
 */
export async function getDbContextPrompt(
  forceRefresh = false,
  opts?: { distanceKm?: number | null },
): Promise<string> {
  let entry = cache
  if (forceRefresh || !entry || Date.now() - entry.builtAt >= CACHE_TTL_MS) {
    const result = await fetchDbContext(forceRefresh)
    entry = { builtAt: Date.now(), ok: result.ok, text: result.text, zones: result.zones }
    cache = entry
  }
  if (!entry.ok) return ''

  // --- R228: บล็อกค่าส่ง/QUOTE ต้องอยู่หน้าสุดของข้อความที่ส่งให้โมเดล
  // (เดิมอยู่ท้ายสุดแล้วโดน slice(0, 4500) ตัดหางเมื่อ context ยาว → AI เห็นว่าไม่มี QUOTE
  //  แล้วตอบ "ยังไม่เห็นพิกัด" วนลูปทั้งที่ GPS สำเร็จแล้ว) ---
  const d = opts?.distanceKm ?? null
  const validDistance = typeof d === 'number' && Number.isFinite(d) && d >= 0 && entry.zones !== null
  const deliveryBlock = buildDeliveryZonesLines(entry.zones, validDistance ? (d as number) : null).join('\n')
  let text = deliveryBlock + '\n' + entry.text

  text +=
    '\n\nห้ามมโน: ตอบจากข้อมูลใน context นี้เท่านั้น ' +
    '(เฉพาะราคา/เมนู/โปรโมชัน/ตั้งค่าร้าน) ถ้าไม่มีข้อมูลใน context ให้บอกตามจริงและแนะนำถามทางร้าน ' +
    'ราคาใช้ตัวเลขจาก context เท่านั้น ห้ามปรับราคาเอง ' +
    'ตอบเรื่องระยะ/ค่าส่งจาก DELIVERY SERVICE/DELIVERY QUOTE เท่านั้น ห้ามเดาค่าส่งเอง โปรที่รออนุมัติห้ามบอกลูกค้า'
  // cap รวมทุกอย่างที่จะ inject จริง (บล็อกค่าส่ง + suffix กันมโน)
  if (text.length > MAX_CONTEXT_CHARS) {
    text = text.slice(0, MAX_CONTEXT_CHARS - 3) + '...'
  }
  return text
}

/** ตรวจว่า cache ยังอยู่ (test/debug) */
export function hasDbContextCache(): boolean {
  return cache !== null
}
