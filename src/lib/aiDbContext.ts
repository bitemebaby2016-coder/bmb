// ============================================
// Bite Me Baby — AI DB Context Builder (AI-CTX / WS-3)
// ============================================
// ดึงข้อมูลจริงจาก Supabase (anon key + RLS เท่านั้น — ไม่ใช้ service role)
// แล้วย่อเป็น context กระชับให้โมเดล "ตอบจาก context เท่านั้น" กันมโนราคา/เมนู
//
// Security:
//   - อ่านผ่าน public client เดิม (src/lib/supabase.ts) — RLS กรองอยู่แล้ว
//   - ตารางที่อ่านมี anon SELECT grant (migration 097/100): products,
//     product_categories, promotions, business_settings
//   - READ-ONLY เด็ดขาด (ตาม AI-02 guardrail)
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
import { resolveActiveBrandId } from './tenantScopedReads'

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
  text: string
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
  end_date: string | null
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
  /** ข้อความ context ที่ inject ได้ทันที ('' ถ้าดึงไม่ได้เลย) */
  text: string
  /** true เมื่อดึงสำเร็จอย่างน้อย 1 ตาราง */
  ok: boolean
  /** ตารางที่ดึงล้มเหลว (skip ข้อมูลส่วนนั้น — ไม่ทำให้ทั้ง context พัง) */
  failedTables: string[]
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

  const [categories, promotions, settings, rounds, schedule] = await Promise.all([
    safeSelect<RawCategory>('product_categories', failedTables, () =>
      supabase.from('product_categories').select('id,name').limit(50)
    ),
    safeSelect<RawPromotion>('promotions', failedTables, () =>
      supabase
        .from('promotions')
        .select('name,description,discount_type,discount_value,min_order_amount,end_date,is_active')
        .eq('is_active', true)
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
  ])

  const ok =
    products.length > 0 || categories.length > 0 || promotions.length > 0 || settings.length > 0
  if (!ok) {
    // ทุกตารางล้มเหลว → ไม่มี context (โมเดลใช้ base prompt และบอกตามจริงแทนการมโน)
    return { text: '', ok: false, failedTables }
  }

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

  // --- โปรโมชันที่ active ---
  if (promotions.length > 0) {
    lines.push('PROMOTIONS (active):')
    for (const promo of promotions) {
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

  return { text: lines.join('\n'), ok: true, failedTables }
}

/**
 * ข้อความ context พร้อมคำสั่งกันมโน — พร้อม inject ใน system message.
 * ใช้ cache (TTL 7 นาที); `forceRefresh = true` เพื่อ bypass cache.
 * ถ้าดึงไม่ได้เลย → คืน '' (โมเดลใช้ base prompt + บอกว่าเช็คข้อมูลไม่ได้ ห้ามเดา).
 */
export async function getDbContextPrompt(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cache && Date.now() - cache.builtAt < CACHE_TTL_MS) {
    return cache.text
  }
  const result = await fetchDbContext(forceRefresh)
  let text = result.ok
    ? result.text + '\n\nห้ามมโน: ตอบจากข้อมูลใน context นี้เท่านั้น ' +
      '(เฉพาะราคา/เมนู/โปรโมชัน/ตั้งค่าร้าน) ถ้าไม่มีข้อมูลใน context ให้บอกตามจริงและแนะนำถามทางร้าน ' +
      'ราคาใช้ตัวเลขจาก context เท่านั้น ห้ามปรับราคาเอง'
    : ''
  // cap รวม suffix กันมโนด้วย — เพดานต้องรวมทุกอย่างที่จะ inject จริง
  if (text.length > MAX_CONTEXT_CHARS) {
    text = text.slice(0, MAX_CONTEXT_CHARS - 3) + '...'
  }
  cache = { builtAt: Date.now(), text }
  return text
}

/** ตรวจว่า cache ยังอยู่ (test/debug) */
export function hasDbContextCache(): boolean {
  return cache !== null
}
