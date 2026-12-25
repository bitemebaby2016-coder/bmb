// ============================================
// Bite Me Baby — AI DB Context Builder tests (WS-3)
// Offline: supabase client is mocked with a chainable in-memory fake.
// R213 (แผน .kilo/plans/1797482232327 — Task 7.2): +บล็อก DELIVERY SERVICE ปรากฏ
// + ส่ง distanceKm → บล็อก QUOTE (D2: quote ต่อเรียกนอก cache) + โปรกรองวันที่
// + โปรแบนเนอร์ต้องอนุมัติแล้วเท่านั้น (R203 fail-closed) + โซน scope ตาม tenant
// ============================================

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'

// In-memory "database" + query recorder — the builder must query through the
// public client only (anon key + RLS), never service role.
const queries: string[] = []
// R213: จำลอง "ดึงตารางล้มเหลว" รายตาราง (safeSelect ต้องข้ามพร้อม failedTables)
const failTables = new Set<string>()

/** PostgREST or=(...) — mirror รูปแบบที่ใช้จริง: 'col.gte.val,col.is.null' */
function orExprMatches(row: Record<string, unknown>, expr: string): boolean {
  return expr.split(',').some((cond) => {
    const [col, op, ...rest] = cond.split('.')
    const val = rest.join('.')
    if (op === 'is' && val === 'null') return row[col] == null
    if (op === 'eq') return String(row[col]) === val
    if (op === 'gte') return row[col] != null && String(row[col]) >= val
    if (op === 'lte') return row[col] != null && String(row[col]) <= val
    return false
  })
}

function makeChainableFake(db: Record<string, unknown[]>) {
  return {
    from(table: string) {
      queries.push(table)
      const orFilters: string[] = []
      const builder: any = {
        select: () => builder,
        eq: () => builder,
        order: () => builder,
        limit: () => builder,
        or: (expr: string) => {
          orFilters.push(expr)
          return builder
        },
        gte: () => builder,
        in: () => builder,
        then: (resolve: (v: { data: unknown[] | null; error: { message: string } | null }) => void) => {
          if (failTables.has(table)) {
            resolve({ data: null, error: { message: `forced failure: ${table}` } })
            return
          }
          let rows = db[table] ?? []
          for (const expr of orFilters) rows = rows.filter((r) => orExprMatches(r as Record<string, unknown>, expr))
          resolve({ data: rows, error: null })
        },
      }
      return builder
    },
  }
}

vi.mock('@/lib/supabase', () => {
  let currentDb: Record<string, unknown[]> = {}
  const client = {
    from: (table: string) => makeChainableFake(currentDb).from(table),
    __setDb: (db: Record<string, unknown[]>) => { currentDb = db },
  }
  return { supabase: client, default: client }
})

import { supabase } from '@/lib/supabase'
import { useBrandContextStore } from '@/store/resolvedBrandStore'
import {
  getDbContextPrompt,
  invalidateDbContext,
  resetDbContextCacheForTests,
  hasDbContextCache,
} from '@/lib/aiDbContext'

function day(offsetDays: number): string {
  return new Date(Date.now() + (7 * 3600 + offsetDays * 86400) * 1000).toISOString().slice(0, 10)
}

function seedDb(): Record<string, unknown[]> {
  return {
    products: [
      { id: 'p1', name: 'ขนมครก', price: 30, category_id: 'c-dessert', is_available: true, is_featured: true },
      { id: 'p2', name: 'ข้าวเหนียวมะม่วง', price: 65, category_id: 'c-dessert', is_available: true, is_featured: false },
      { id: 'p3', name: 'ชาเย็น', price: 25, category_id: 'c-drink', is_available: false, is_featured: false },
    ],
    product_categories: [
      { id: 'c-dessert', name: 'ขนมหวาน' },
      { id: 'c-drink', name: 'เครื่องดื่ม' },
    ],
    promotions: [
      { name: 'โปรเปิดร้าน', description: null, discount_type: 'percentage', discount_value: 10, min_order_amount: 100, start_date: null, end_date: day(30), is_active: true, is_banner: false, approval_id: null },
    ],
    business_settings: [
      { key: 'opening_hours', value: { open: '08:00', close: '20:00' } },
    ],
    // R159/R165: rounds (วันนี้ active) + schedule (p1 พรีออเดอร์วันถัดไป)
    // p2 ไม่มีแถวปฏิทิน = same-day · p1 มีวันถัดไป = pre-order bookable
    delivery_rounds: [
      { status: 'active', display_name: 'รอบเช้า', cutoff_time: null, pre_order_cutoff: '09:00', delivery_start: '11:00', delivery_end: '13:00', max_capacity: 50, current_count: 10, scheduled_date: day(0), round_key: 'morning' },
    ],
    menu_schedule: [
      { scheduled_date: day(1), product_id: 'p1' },
    ],
    // R213: โซนค่าส่งจริงจาก "แอดมิน" (ค่าจำลองเทียบ seed โปรดักชัน 0–3.5=25฿ / 3.5–10=45฿)
    delivery_zones: [
      { name: 'ในเมือง (ไรเดอร์ร้าน)', min_distance_km: 0, max_distance_km: 3.5, fee: 25, is_active: true, branch_id: 'branch-bite-me-baby-main', tenant_id: 'tenant-bmb-001' },
      { name: 'ไกล (ร้านเรียกไรเดอร์ให้)', min_distance_km: 3.5, max_distance_km: 10, fee: 45, is_active: true, branch_id: 'branch-bite-me-baby-main', tenant_id: 'tenant-bmb-001' },
    ],
    content_approvals: [],
  }
}

beforeEach(() => {
  resetDbContextCacheForTests()
  queries.length = 0
  failTables.clear()
  useBrandContextStore.getState().clearResolved()
  ;(supabase as any).__setDb(seedDb())
})

describe('aiDbContext builder (WS-3)', () => {
  it('builds a compact context with menu grouped by category name', async () => {
    const text = await getDbContextPrompt(true)
    expect(text).toContain('ขนมหวาน')
    expect(text).toContain('ขนมครก 30฿★แนะนำ')
    expect(text).toContain('ข้าวเหนียวมะม่วง 65฿')
  })

it('separates unavailable items (ห้ามบอกว่าสั่งได้)', async () => {
    const text = await getDbContextPrompt(true)
    expect(text).toContain('หมดวันนี้')
    expect(text).toContain('ชาเย็น')
  })

  // R165: แยก MENU ตามรอบจัดส่ง — เมนูยังไม่ลงปฏิทินห้ามอยู่ในกลุ่ม "ส่งวันนี้"
  it('splits MENU by order window (Same-Day vs Pre-Order) — no not-scheduled item under ขายได้วันนี้', async () => {
    const text = await getDbContextPrompt(true)
    expect(text).toContain('MENU ส่งวันนี้ (Same-Day')
    expect(text).toContain('MENU พรีออเดอร์ (Pre-Order')
    // บล็อก Same-Day = จากหัวข้อ Same-Day ถึงหัวข้อ Pre-Order
    const sameDayBlock = text.slice(
      text.indexOf('MENU ส่งวันนี้'),
      text.indexOf('MENU พรีออเดอร์'),
    )
    expect(sameDayBlock).toContain('ข้าวเหนียวมะม่วง') // p2 = same-day
    expect(sameDayBlock).not.toContain('ขนมครก') // p1 = pre-order ต้องไม่อยู่ใน same-day
    expect(text).toContain('ขนมครก') // p1 ยังอยู่ (ในกลุ่ม pre-order)
  })

  it('includes active promotions with discount summary', async () => {
    const text = await getDbContextPrompt(true)
    expect(text).toContain('PROMOTIONS')
    expect(text).toContain('โปรเปิดร้าน')
    expect(text).toContain('ลด 10%')
    expect(text).toContain('ขั้นต่ำ 100฿')
  })

  it('includes store settings', async () => {
    const text = await getDbContextPrompt(true)
    expect(text).toContain('STORE SETTINGS')
    expect(text).toContain('opening_hours')
  })

  it('appends the anti-hallucination directive (ตอบจาก context เท่านั้น)', async () => {
    const text = await getDbContextPrompt(true)
    expect(text).toContain('ห้ามมโน')
    expect(text).toContain('ห้ามปรับราคาเอง')
  })

  // R213 (Task 2): suffix กันมโนขยายครอบค่าส่ง/โปรรออนุมัติ
  it('anti-hallucination directive ครอบค่าส่ง/โปรรออนุมัติ (R213)', async () => {
    const text = await getDbContextPrompt(true)
    expect(text).toContain('ตอบเรื่องระยะ/ค่าส่งจาก DELIVERY SERVICE/DELIVERY QUOTE เท่านั้น ห้ามเดาค่าส่งเอง')
    expect(text).toContain('โปรที่รออนุมัติห้ามบอกลูกค้า')
  })

  it('caches — second call does not re-query the DB', async () => {
    await getDbContextPrompt(true)
    const afterFirst = queries.length
    expect(afterFirst).toBeGreaterThan(0)
    expect(hasDbContextCache()).toBe(true)
    queries.length = 0
    await getDbContextPrompt()
    expect(queries.length).toBe(0)
  })

  it('invalidateDbContext forces a fresh fetch', async () => {
    await getDbContextPrompt(true)
    invalidateDbContext()
    queries.length = 0
    await getDbContextPrompt()
    expect(queries.length).toBeGreaterThan(0)
  })

  it('skips a failed table but keeps the rest', async () => {
    const db = seedDb()
    db.promotions = [] // empty promotion table → ok:false alone doesn't fail all
    ;(supabase as any).__setDb(db)
    const text = await getDbContextPrompt(true)
    expect(text).toContain('MENU')
    expect(text).not.toContain('PROMOTIONS')
  })

  it('returns "" when every table fails (no context — model must not invent data)', async () => {
    ;(supabase as any).__setDb({})
    const text = await getDbContextPrompt(true)
    expect(text).toBe('')
    expect(hasDbContextCache()).toBe(true) // cached as empty to avoid hammering a broken DB
  })

  it('caps context size under the ~1500-token budget (R159: 4,500)', async () => {
    const db = seedDb()
    const many = Array.from({ length: 300 }, (_, i) => ({
      id: `x${i}`,
      name: `เมนูยาวมากเดิมพันทดสอบขนาด-${i}`,
      price: 10,
      category_id: 'c-dessert',
      is_available: true,
      is_featured: false,
    }))
    db.products = many
    ;(supabase as any).__setDb(db)
    const text = await getDbContextPrompt(true)
    expect(text.length).toBeLessThanOrEqual(4500)
    expect(text.endsWith('...')).toBe(true)
  })

  // R159: client context parity with server shopContext.ts (G5)
  it('includes STORE STATUS (สด) from delivery_rounds', async () => {
    const text = await getDbContextPrompt(true)
    expect(text).toContain('STORE STATUS')
    expect(text).toContain('sameDayOpen')
  })

  it('includes MENU CALENDAR from menu_schedule', async () => {
    const text = await getDbContextPrompt(true)
    expect(text).toContain('MENU CALENDAR')
  })

  it('queries delivery_rounds + menu_schedule for parity', async () => {
    await getDbContextPrompt(true)
    expect(queries).toContain('delivery_rounds')
    expect(queries).toContain('menu_schedule')
  })
})

// ============================================
// R213 — บล็อกค่าส่ง (DELIVERY SERVICE / DELIVERY QUOTE)
// ============================================
describe('R213 — DELIVERY SERVICE block in web chat context', () => {
  it('บล็อก DELIVERY SERVICE อยู่หน้าสุด (R228) ด้วยตารางโซนจริงจาก DB', async () => {
    const text = await getDbContextPrompt(true)
    expect(queries).toContain('delivery_zones')
    const blockStart = text.indexOf('DELIVERY SERVICE')
    const settingsStart = text.indexOf('STORE SETTINGS')
    // R228: เดิมอยู่ท้าย STORE SETTINGS แล้วโดน slice ตัดหางเมื่อ context ยาว → ย้ายไปหน้าสุด
    expect(blockStart).toBeGreaterThan(-1)
    expect(blockStart).toBeLessThan(settingsStart)
    expect(text).toContain('DELIVERY SERVICE (โซนค่าส่งจริงจากแอดมิน):')
    expect(text).toContain('0–3.5 กม.: 25฿ (ในเมือง (ไรเดอร์ร้าน))')
    expect(text).toContain('3.5–10 กม.: 45฿ (ไกล (ร้านเรียกไรเดอร์ให้))')
  })

  it('ส่ง distanceKm → มีบรรทัด DELIVERY QUOTE ตามระยะจริง', async () => {
    const text = await getDbContextPrompt(true, { distanceKm: 2 })
    expect(text).toContain('DELIVERY QUOTE (ตามพิกัดลูกค้าปัจจุบัน): ระยะ 2.0 กม. → โซน "ในเมือง (ไรเดอร์ร้าน)" → ค่าส่ง 25฿')
  })

  it('ระยะเกินโซนสุดท้าย → นอกพื้นที่บริการ ไม่เดาค่าส่ง', async () => {
    const text = await getDbContextPrompt(true, { distanceKm: 12 })
    expect(text).toContain('DELIVERY QUOTE: ระยะ 12.0 กม. — อยู่นอกพื้นที่บริการ')
    expect(text).toContain('แนะนำรับที่ร้าน')
  })

  it('ดึง delivery_zones ล้มเหลว → ข้อความห้ามเดา (ZERO-FAKE) และบล็อกอื่นยังอยู่', async () => {
    failTables.add('delivery_zones')
    const text = await getDbContextPrompt(true)
    expect(text).toContain('DELIVERY SERVICE: ยังดึงข้อมูลค่าส่งไม่ได้ — ห้ามเดาค่าส่ง')
    expect(text).toContain('MENU') // context ส่วนอื่นไม่พังตาม
    // (suffix กันมโนอ้างชื่อ "DELIVERY QUOTE" ในตัว — เช็คเฉพาะบรรทัด QUOTE จริง)
    expect(text).not.toContain('DELIVERY QUOTE (ตามพิกัด')
    expect(text).not.toContain('DELIVERY QUOTE:')
  })

  it('ไม่ส่ง distanceKm → ไม่มีบรรทัด QUOTE (AI ใช้ตารางโซน + ขอพิกัดเอง)', async () => {
    const text = await getDbContextPrompt(true)
    expect(text).toContain('DELIVERY SERVICE')
    // (suffix กันมโนอ้างชื่อ "DELIVERY QUOTE" ในตัว — เช็คเฉพาะบรรทัด QUOTE จริง)
    expect(text).not.toContain('DELIVERY QUOTE (ตามพิกัด')
    expect(text).not.toContain('DELIVERY QUOTE:')
  })

  // R213 D2: quote คำนวณต่อเรียกนอก cache — เปลี่ยนระยะได้โดยไม่ re-query
  it('quote ต่อเรียก (D2) — เปลี่ยน distanceKm ได้โดยไม่ยิง DB ซ้ำ', async () => {
    await getDbContextPrompt(true, { distanceKm: 2 })
    const afterFirst = queries.length
    const t5 = await getDbContextPrompt(false, { distanceKm: 5 })
    const t12 = await getDbContextPrompt(false, { distanceKm: 12 })
    expect(queries.length).toBe(afterFirst)
    expect(t5).toContain('โซน "ไกล (ร้านเรียกไรเดอร์ให้)" → ค่าส่ง 45฿')
    expect(t12).toContain('อยู่นอกพื้นที่บริการ')
  })
})

// ============================================
// R213 — PROMOTIONS กรองวันที่ + อนุมัติ (R203 fail-closed)
// ============================================
describe('R213 — PROMOTIONS เฉพาะโปรที่ใช้ได้จริง', () => {
  it('โปรหมดอายุ (end_date ผ่านมาแล้ว) ห้ามอยู่ใน context', async () => {
    const db = seedDb()
    db.promotions = [
      { name: 'โปรหมดอายุ', description: null, discount_type: 'percentage', discount_value: 50, min_order_amount: 0, start_date: null, end_date: day(-2), is_active: true, is_banner: false, approval_id: null },
      { name: 'โปรยังใช้ได้', description: null, discount_type: 'percentage', discount_value: 10, min_order_amount: 0, start_date: null, end_date: day(30), is_active: true, is_banner: false, approval_id: null },
    ]
    ;(supabase as any).__setDb(db)
    const text = await getDbContextPrompt(true)
    expect(text).toContain('โปรยังใช้ได้')
    expect(text).not.toContain('โปรหมดอายุ')
  })

  it('โปรที่ยังไม่เริ่ม (start_date อนาคต) ห้ามอยู่ใน context (ไม่บอกลูกค้าว่าใช้ได้แล้ว)', async () => {
    const db = seedDb()
    db.promotions = [
      { name: 'โปรยังไม่เริ่ม', description: null, discount_type: 'percentage', discount_value: 20, min_order_amount: 0, start_date: day(3), end_date: day(30), is_active: true, is_banner: false, approval_id: null },
      { name: 'โปรปกติ', description: null, discount_type: 'percentage', discount_value: 10, min_order_amount: 0, start_date: null, end_date: day(30), is_active: true, is_banner: false, approval_id: null },
    ]
    ;(supabase as any).__setDb(db)
    const text = await getDbContextPrompt(true)
    expect(text).toContain('โปรปกติ')
    expect(text).not.toContain('โปรยังไม่เริ่ม')
  })

  it('โปรแบนเนอร์รออนุมัติ (status=pending) ห้ามหลุดเข้า context (R203)', async () => {
    const db = seedDb()
    db.promotions = [
      { name: 'โปรแบนเนอร์รออนุมัติ', description: null, discount_type: 'percentage', discount_value: 30, min_order_amount: 0, start_date: null, end_date: day(30), is_active: true, is_banner: true, approval_id: 'cap-1' },
    ]
    db.content_approvals = [{ id: 'cap-1', status: 'pending' }]
    ;(supabase as any).__setDb(db)
    const text = await getDbContextPrompt(true)
    expect(text).not.toContain('โปรแบนเนอร์รออนุมัติ')
  })

  it('โปรแบนเนอร์อนุมัติแล้ว (status=approved) เข้า context ได้', async () => {
    const db = seedDb()
    db.promotions = [
      { name: 'โปรแบนเนอร์อนุมัติแล้ว', description: null, discount_type: 'fixed_amount', discount_value: 20, min_order_amount: 0, start_date: null, end_date: day(30), is_active: true, is_banner: true, approval_id: 'cap-2' },
    ]
    db.content_approvals = [{ id: 'cap-2', status: 'approved' }]
    ;(supabase as any).__setDb(db)
    const text = await getDbContextPrompt(true)
    expect(text).toContain('โปรแบนเนอร์อนุมัติแล้ว')
    expect(text).toContain('ลด 20฿')
  })

  it('โปรแบนเนอร์ที่อ่านสถานะอนุมัติไม่ได้ → ถูกตัดทั้งหมด (fail-closed, บล็อกอื่นคงเดิม)', async () => {
    const db = seedDb()
    db.promotions = [
      { name: 'โปรแบนเนอร์เช็คไม่ได้', description: null, discount_type: 'percentage', discount_value: 15, min_order_amount: 0, start_date: null, end_date: day(30), is_active: true, is_banner: true, approval_id: 'cap-3' },
      { name: 'โปรธรรมดา', description: null, discount_type: 'percentage', discount_value: 5, min_order_amount: 0, start_date: null, end_date: day(30), is_active: true, is_banner: false, approval_id: null },
    ]
    ;(supabase as any).__setDb(db)
    failTables.add('content_approvals')
    const text = await getDbContextPrompt(true)
    expect(text).not.toContain('โปรแบนเนอร์เช็คไม่ได้')
    expect(text).toContain('โปรธรรมดา') // โปรที่ไม่ต้องผ่านอนุมัติยังอยู่
  })

  it('โปรแบนเนอร์ที่ยังไม่ส่งตรวจ (ไม่มี approval_id) ห้ามหลุดเข้า context', async () => {
    const db = seedDb()
    db.promotions = [
      { name: 'โปรแบนเนอร์ยังไม่ส่งตรวจ', description: null, discount_type: 'percentage', discount_value: 15, min_order_amount: 0, start_date: null, end_date: day(30), is_active: true, is_banner: true, approval_id: null },
    ]
    ;(supabase as any).__setDb(db)
    const text = await getDbContextPrompt(true)
    expect(text).not.toContain('โปรแบนเนอร์ยังไม่ส่งตรวจ')
  })
})

// ============================================
// R213 (Task 6) — โซนค่าส่ง scope ตาม tenant ของ brand ที่ resolve
// ============================================
describe('R213 — delivery_zones tenant scoping', () => {
  it('tenant ตรงกับโซน → เห็นโซนของตัวเอง', async () => {
    useBrandContextStore.getState().setResolved({
      slug: 'bmb',
      brand_id: 'brand-bmb-main',
      tenant_id: 'tenant-bmb-001',
      brand: null,
      source: 'url-param',
    })
    const text = await getDbContextPrompt(true)
    expect(text).toContain('DELIVERY SERVICE (โซนค่าส่งจริงจากแอดมิน):')
  })

  it('tenant อื่น → ไม่เห็นโซนของ tenant อื่น (ไม่แชร์ข้าม + ไม่เดา)', async () => {
    useBrandContextStore.getState().setResolved({
      slug: 'other',
      brand_id: 'brand-other',
      tenant_id: 'tenant-other-999',
      brand: null,
      source: 'url-param',
    })
    const text = await getDbContextPrompt(true)
    expect(text).toContain('DELIVERY SERVICE: ขณะนี้ไม่มีโซนจัดส่งเปิดใช้ (แนะนำรับที่ร้าน)')
    expect(text).not.toContain('ในเมือง (ไรเดอร์ร้าน)')
  })
})

// Silence unused-var lint of the Mock type import (used by editor hints only)
void (undefined as unknown as Mock)
