// ============================================
// Bite Me Baby — AI DB Context Builder tests (WS-3)
// Offline: supabase client is mocked with a chainable in-memory fake.
// ============================================

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'

// In-memory "database" + query recorder — the builder must query through the
// public client only (anon key + RLS), never service role.
const queries: string[] = []

function makeChainableFake(db: Record<string, unknown[]>) {
  return {
    from(table: string) {
      queries.push(table)
      const rows = db[table] ?? []
      const builder: any = {
        select: () => builder,
        eq: () => builder,
        order: () => builder,
        limit: () => builder,
        or: () => builder,
        gte: () => builder,
        then: (resolve: (v: { data: unknown[]; error: null }) => void) =>
          resolve({ data: rows, error: null }),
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
      { name: 'โปรเปิดร้าน', description: null, discount_type: 'percentage', discount_value: 10, min_order_amount: 100, end_date: day(30), is_active: true },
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
  }
}

beforeEach(() => {
  resetDbContextCacheForTests()
  queries.length = 0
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

// Silence unused-var lint of the Mock type import (used by editor hints only)
void (undefined as unknown as Mock)