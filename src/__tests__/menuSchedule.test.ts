// ============================================
// Bite Me Baby — CAT-02: canonical menu schedule (migration 039, CAT-D02=A)
// Admin RPC flow + server gate mirror + customer read scope
// ============================================

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase', async () => {
  const { createSupabaseMock } = await import('./helpers/supabaseMock')
  return {
    supabase: createSupabaseMock(),
    supabaseAdmin: null,
    getCurrentUser: async () => null,
    isAdmin: async () => false,
    default: null,
  }
})

import { supabase } from '@/lib/supabase'
import { setMenuSchedule, publishMenuSchedule, getScheduleForDateAdmin, getPublishedScheduleForDate, mirrorPreOrderScheduleGate, getScheduleForWeek, isoWeekRange, summarizeWeek, checkPublishReady, clampMenusPerDay, checkModeEligibility, type EligibilityItem } from '@/lib/bmbMenuSchedule'

// canonical business dates = BKK (UTC+7): ห้ามใช้ UTC-tomorrow — mock cutoff
// (delivery_start 06:00 − 2ชม.) = (UTC+1d) 21:00 UTC → red ช่วง 21:00–24:00 UTC (CI e684d87 พังบรรทัด 197)
const TOMORROW = new Date(Date.now() + 86400000 + 7 * 3_600_000).toISOString().slice(0, 10)

beforeEach(async () => {
  await (supabase as any).__reset?.()
  ;(supabase as any).__setNoAdmin?.(false)
})

describe('CAT-02 · Admin schedule RPC flow (migration 039 contract)', () => {
  it('set → draft rows saved unpublished; publish flips them; replace-all semantics', async () => {
    expect((await setMenuSchedule(TOMORROW, [{ product_id: 'prod-5' }, { product_id: 'prod-6', delivery_round_key: 'evening' }])).ok).toBe(true)
    let rows = await getScheduleForDateAdmin(TOMORROW)
    expect(rows).toHaveLength(2)
    expect(rows.every((r) => !r.is_published)).toBe(true)
    expect(rows.find((r) => r.product_id === 'prod-6')?.delivery_round_key).toBe('evening')

    expect((await publishMenuSchedule(TOMORROW, true)).ok).toBe(true)
    rows = await getScheduleForDateAdmin(TOMORROW)
    expect(rows.every((r) => r.is_published)).toBe(true)

    // replace-all: a new set replaces the day's rows
    expect((await setMenuSchedule(TOMORROW, [{ product_id: 'prod-5' }])).ok).toBe(true)
    rows = await getScheduleForDateAdmin(TOMORROW)
    expect(rows).toHaveLength(1)
    expect(rows[0].product_id).toBe('prod-5')
    expect(rows[0].is_published).toBe(false)
  })

  it('non-admin caller → ERR_FORBIDDEN (server authority, not UI hiding)', async () => {
    ;(supabase as any).__setNoAdmin?.(true)
    const res = await setMenuSchedule(TOMORROW, [{ product_id: 'prod-5' }])
    expect(res.ok).toBe(false)
    expect(res.error).toContain('ERR_FORBIDDEN')
  })

  it('invalid date (past) → ERR_INVALID_MENU_DATE; unknown product → ERR_PRODUCT_NOT_FOUND', async () => {
    const past = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
    expect((await setMenuSchedule(past, [{ product_id: 'prod-5' }])).error).toContain('ERR_INVALID_MENU_DATE')
    expect((await setMenuSchedule(TOMORROW, [{ product_id: 'prod-nope' }])).error).toContain('ERR_PRODUCT_NOT_FOUND')
  })
})

describe('CAT-02 · customer read scope (anon-safe published-only)', () => {
  it('getPublishedScheduleForDate returns only published rows of that date', async () => {
    await setMenuSchedule(TOMORROW, [{ product_id: 'prod-5' }, { product_id: 'prod-6' }])
    expect(await getPublishedScheduleForDate(TOMORROW)).toHaveLength(0) // draft invisible
    await publishMenuSchedule(TOMORROW, true)
    expect(await getPublishedScheduleForDate(TOMORROW)).toHaveLength(2)
    // R68 time bomb: ห้ามคำนวณวันแยกจาก TOMORROW (now+48h == now+31h ช่วง UTC >= 17:00 → วันเดียวกัน = แดง)
  const noRowsDay = new Date(Date.parse(TOMORROW + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10)
  expect(noRowsDay).not.toBe(TOMORROW)
  expect(await getPublishedScheduleForDate(noRowsDay)).toHaveLength(0)
  })
})

describe('CAT-02 · server gate mirror (trg_menu_gate semantics)', () => {
  it('day WITHOUT published schedule → allowed (039: existing available_preorder gate)', () => {
    const res = mirrorPreOrderScheduleGate([{ product_id: 'prod-5', quantity: 1 }], TOMORROW, [])
    expect(res.allowed).toBe(true)
  })

  it('day WITH published schedule → on-menu allowed, off-menu rejected', () => {
    const rows = [
      { id: 'ms-1', scheduled_date: TOMORROW, product_id: 'prod-5', delivery_round_key: null, is_published: true, note: '' },
      { id: 'ms-2', scheduled_date: TOMORROW, product_id: 'prod-6', delivery_round_key: 'evening', is_published: true, note: '' },
    ]
    expect(mirrorPreOrderScheduleGate([{ product_id: 'prod-5', quantity: 1 }], TOMORROW, rows).allowed).toBe(true)
    expect(mirrorPreOrderScheduleGate([{ product_id: 'prod-6', quantity: 1 }], TOMORROW, rows, 'evening').allowed).toBe(true)
    const r1 = mirrorPreOrderScheduleGate([{ product_id: 'prod-6', quantity: 1 }], TOMORROW, rows, 'morning')
    expect(r1.allowed).toBe(false)
    expect(r1.rejected?.[0].code).toBe('ERR_PRODUCT_NOT_ON_MENU')
    const draft = rows.map((r) => ({ ...r, is_published: false }))
    expect(mirrorPreOrderScheduleGate([{ product_id: 'prod-5', quantity: 1 }], TOMORROW, draft).allowed).toBe(true)
  })

  it('R5/141: สินค้าทั่วไป (ไม่มีเมนู) ส่งร่วมรอบเดียวกับเมนูพรีออเดอร์ได้ — ไม่ reject', () => {
    const rows = [
      { id: 'ms-1', scheduled_date: TOMORROW, product_id: 'prod-5', delivery_round_key: null, is_published: true, note: '' },
    ]
    const res = mirrorPreOrderScheduleGate([{ product_id: 'prod-regular', quantity: 1 }], TOMORROW, rows)
    expect(res.allowed).toBe(true)
  })

  it('R5/141: สินค้าเมนูผูกวันอื่น (boundDates จากปฏิทินแอดมิน) → reject', () => {
    const rows = [
      { id: 'ms-1', scheduled_date: TOMORROW, product_id: 'prod-5', delivery_round_key: null, is_published: true, note: '' },
    ]
    const res = mirrorPreOrderScheduleGate([{ product_id: 'prod-5', quantity: 1 }], TOMORROW, rows, null, null, { 'prod-5': '2099-01-01' })
    expect(res.allowed).toBe(false)
    expect(res.rejected?.[0].code).toBe('ERR_PRODUCT_NOT_ON_MENU')
  })
})

// ============================================
// PHASE 1 — Owner Directive: WEEKLY PRE_ORDER MENU CONTROL
// Migration 123 mirror: server is authority (publish_menu_schedule validates);
// these tests exercise the mock mirror + UI-convenience helpers.
// ============================================

describe('PHASE 1 · publish validation (migration 123, superseded by R206 ceiling in 256)', () => {
  it('R206: publish with 1 entry is ok (ceiling semantics, default 2); with 3 → ERR_MENU_COUNT_INVALID; draft of 1 stays allowed', async () => {
    // incomplete draft is fine (Owner #3) — และ 1 รายการ publish ได้แล้วตามกฎเพดาน R206 (เดิม 123 บังคับเป๊ะ 2)
    expect((await setMenuSchedule(TOMORROW, [{ product_id: 'prod-5' }])).ok).toBe(true)
    const one = await publishMenuSchedule(TOMORROW, true)
    expect(one.ok).toBe(true)

    const D2 = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
    await setMenuSchedule(D2, [{ product_id: 'prod-5' }, { product_id: 'prod-6' }, { product_id: 'prod-1' }])
    const three = await publishMenuSchedule(D2, true)
    expect(three.ok).toBe(false)
    expect(three.error).toContain('ERR_MENU_COUNT_INVALID')
    // unpublish stays unconditional so a non-compliant date can be taken off sale
    expect((await publishMenuSchedule(D2, false)).ok).toBe(true)
  })

  it('exactly 2 valid entries → publish ok (control)', async () => {
    await setMenuSchedule(TOMORROW, [{ product_id: 'prod-5' }, { product_id: 'prod-6' }])
    const res = await publishMenuSchedule(TOMORROW, true)
    expect(res.ok).toBe(true)
    expect((await getScheduleForDateAdmin(TOMORROW)).every((r) => r.is_published)).toBe(true)
  })

  it('R206: ceiling comes from order_policy.preorder_menus_per_day (4 → publish 4 ok, 5 invalid)', async () => {
    const tables = (supabase as any).__tables
    tables.business_settings ??= []
    tables.business_settings.push({ key: 'order_policy', value: { preorder_menus_per_day: 4 } })
    // seed เมนู valid เพิ่มตัวที่ 4 (seed เดิม valid PRE_ORDER มี prod-1/5/6)
    tables.products.push({ ...tables.products.find((x: any) => x.id === 'prod-6'), id: 'prod-7', name: 'เมนูทดสอบเพดาน R206' })
    const D4 = new Date(Date.now() + 4 * 86400000 + 7 * 3_600_000).toISOString().slice(0, 10)
    await setMenuSchedule(D4, [{ product_id: 'prod-5' }, { product_id: 'prod-6' }, { product_id: 'prod-1' }, { product_id: 'prod-7' }])
    expect((await publishMenuSchedule(D4, true)).ok).toBe(true)
    // 5 รายการ (prod-2 มีอยู่จริง — set ผ่านเพราะเช็กแค่มีสินค้า, publish ติดเพดานก่อนเช็ก valid)
    const D5 = new Date(Date.now() + 5 * 86400000 + 7 * 3_600_000).toISOString().slice(0, 10)
    await setMenuSchedule(D5, [{ product_id: 'prod-5' }, { product_id: 'prod-6' }, { product_id: 'prod-1' }, { product_id: 'prod-7' }, { product_id: 'prod-2' }])
    const over = await publishMenuSchedule(D5, true)
    expect(over.ok).toBe(false)
    expect(over.error).toContain('ERR_MENU_COUNT_INVALID')
    expect(over.error).toContain('(max 4 per day)')
  })

  it('R206: ceiling clamps to 1–7 (99 → max 7, 0 → max 1); missing/invalid → default 2', async () => {
    const tables = (supabase as any).__tables
    tables.business_settings ??= []
    tables.business_settings.push({ key: 'order_policy', value: { preorder_menus_per_day: 99 } })
    const D8 = new Date(Date.now() + 8 * 86400000 + 7 * 3_600_000).toISOString().slice(0, 10)
    // เพิ่มสินค้า clone ให้ครบ 8 รายการ (publish เช็กจำนวนก่อน valid — พิสูจน์ clamp 7 จากข้อความ error)
    tables.products.push(
      { ...tables.products.find((x: any) => x.id === 'prod-6'), id: 'prod-7' },
      { ...tables.products.find((x: any) => x.id === 'prod-6'), id: 'prod-8' },
    )
    await setMenuSchedule(D8, ['prod-1', 'prod-2', 'prod-3', 'prod-4', 'prod-5', 'prod-6', 'prod-7', 'prod-8'].map((product_id) => ({ product_id })))
    const over = await publishMenuSchedule(D8, true)
    expect(over.ok).toBe(false)
    expect(over.error).toContain('(max 7 per day)')

    const tables2 = (supabase as any).__tables
    tables2.business_settings = [{ key: 'order_policy', value: { preorder_menus_per_day: 0 } }]
    const D9 = new Date(Date.now() + 9 * 86400000 + 7 * 3_600_000).toISOString().slice(0, 10)
    await setMenuSchedule(D9, [{ product_id: 'prod-5' }, { product_id: 'prod-6' }])
    const overLow = await publishMenuSchedule(D9, true)
    expect(overLow.ok).toBe(false)
    expect(overLow.error).toContain('(max 1 per day)')

    expect(clampMenusPerDay(99)).toBe(7)
    expect(clampMenusPerDay(0)).toBe(1)
    expect(clampMenusPerDay(2.6)).toBe(3)
    expect(clampMenusPerDay('มี7')).toBe(2)
    expect(clampMenusPerDay(undefined)).toBe(2)
  })

  it('R206: disabled product among 1 entry → ERR_PRODUCT_INVALID (valid must equal total, not fixed 2)', async () => {
    await setMenuSchedule(TOMORROW, [{ product_id: 'prod-6' }])
    const p6 = (supabase as any).__tables.products.find((x: any) => x.id === 'prod-6')
    const prev = p6.is_available
    p6.is_available = false
    const res = await publishMenuSchedule(TOMORROW, true)
    expect(res.ok).toBe(false)
    expect(res.error).toContain('ERR_PRODUCT_INVALID')
    p6.is_available = prev
  })

  it('product disabled AFTER scheduling → publish rejected (ERR_PRODUCT_INVALID)', async () => {
    await setMenuSchedule(TOMORROW, [{ product_id: 'prod-5' }, { product_id: 'prod-6' }])
    const p6 = (supabase as any).__tables.products.find((x: any) => x.id === 'prod-6')
    const prev = p6.is_available
    p6.is_available = false
    const res = await publishMenuSchedule(TOMORROW, true)
    expect(res.ok).toBe(false)
    expect(res.error).toContain('ERR_PRODUCT_INVALID')
    p6.is_available = prev
  })

  it('non-PRE_ORDER product among the 2 → ERR_PRODUCT_INVALID (canonical available_preorder)', async () => {
    await setMenuSchedule(TOMORROW, [{ product_id: 'prod-5' }, { product_id: 'prod-2' }]) // prod-2.available_preorder=false
    const res = await publishMenuSchedule(TOMORROW, true)
    expect(res.ok).toBe(false)
    expect(res.error).toContain('ERR_PRODUCT_INVALID')
  })

  it('duplicate payload entries collapse to 1 row (UNIQUE(date,product)) and still publishable', async () => {
    await setMenuSchedule(TOMORROW, [{ product_id: 'prod-5' }, { product_id: 'prod-5' }, { product_id: 'prod-6' }])
    const rows = await getScheduleForDateAdmin(TOMORROW)
    expect(rows).toHaveLength(2)
    expect((await publishMenuSchedule(TOMORROW, true)).ok).toBe(true)
  })

  it('publish with no schedule → ERR_MENU_NOT_FOUND; non-admin publish → ERR_FORBIDDEN', async () => {
    const D3 = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
    const none = await publishMenuSchedule(D3, true)
    expect(none.ok).toBe(false)
    expect(none.error).toContain('ERR_MENU_NOT_FOUND')

    await setMenuSchedule(TOMORROW, [{ product_id: 'prod-5' }, { product_id: 'prod-6' }])
    ;(supabase as any).__setNoAdmin?.(true)
    const forb = await publishMenuSchedule(TOMORROW, true)
    expect(forb.ok).toBe(false)
    expect(forb.error).toContain('ERR_FORBIDDEN')
  })

  it('checkout attempt against a disabled product → ERR_PRODUCT_UNAVAILABLE (025 §5 authority)', async () => {
    const round = (supabase as any).__tables.delivery_rounds.find((x: any) => x.id === 'round-1')
    round.scheduled_date = TOMORROW
    round.date = TOMORROW
    // R5c/142: มีเมนูปฏิทินของวันนั้นก่อน (publish 123 บังคับ 2 รายการ) — เพื่อข้าม requires-menu gate ไปทดสอบตัว product gate
    await setMenuSchedule(TOMORROW, [{ product_id: 'prod-5' }, { product_id: 'prod-1' }])
    await publishMenuSchedule(TOMORROW, true)
    const p5 = (supabase as any).__tables.products.find((x: any) => x.id === 'prod-5')
    const prev = p5.is_available
    p5.is_available = false
    const res = await (supabase as any).rpc('create_order_with_items', {
      p_order_mode: 'PRE_ORDER',
      p_delivery_round_id: 'round-1',
      p_scheduled_date: TOMORROW,
      p_customer_name: 'QA',
      p_customer_phone: '0900000000',
      p_items: [{ product_id: 'prod-5', quantity: 1, options: {} }],
    })
    expect(res.error?.code).toBe('ERR_PRODUCT_UNAVAILABLE')
    p5.is_available = prev
  })
})

describe('PHASE 1 · weekly helpers (14 entries/week = 2/day × 7 days — UI mirror only)', () => {
  it('isoWeekRange returns the Mon–Sun week containing the date', () => {
    const [s, e] = isoWeekRange('2026-10-14') // Wednesday
    expect(s <= '2026-10-14' && '2026-10-14' <= e).toBe(true)
    expect(new Date(s + 'T00:00:00').getDay()).toBe(1) // Monday
    expect(new Date(e + 'T00:00:00').getDay()).toBe(0) // Sunday
  })

  it('getScheduleForWeek + summarizeWeek: 7 days, per-day counts and published flags', async () => {
    const [ws, we] = isoWeekRange(TOMORROW)
    await setMenuSchedule(TOMORROW, [{ product_id: 'prod-5' }, { product_id: 'prod-6' }])
    const draftSum = summarizeWeek(ws, await getScheduleForWeek(ws, we))
    expect(draftSum).toHaveLength(7)
    const day = draftSum.find((d) => d.scheduled_date === TOMORROW)
    expect(day?.rows).toBe(2)
    expect(day?.published).toBe(false)

    await publishMenuSchedule(TOMORROW, true)
    const pubSum = summarizeWeek(ws, await getScheduleForWeek(ws, we))
    expect(pubSum.find((d) => d.scheduled_date === TOMORROW)?.published).toBe(true)
    expect(pubSum.filter((d) => d.rows > 0)).toHaveLength(1)
  })

  it('checkPublishReady mirrors server rules (convenience only — server re-validates)', () => {
    const row = (pid: string) => ({ id: `ms-${pid}`, scheduled_date: TOMORROW, product_id: pid, delivery_round_key: null, is_published: false, note: '' })
    const valid = (id: string) => ['a', 'b', 'c'].includes(id)
    expect(checkPublishReady([], valid).ready).toBe(false)
    // R206: 1 รายการ valid = publish ได้ (default เพดาน 2) — เดิมกฎ 123 ต้องเป๊ะ 2
    expect(checkPublishReady([row('a')], valid).ready).toBe(true)
    expect(checkPublishReady([row('a'), row('b')], valid).ready).toBe(true)
    // เกินเพดาน default 2 → ไม่พร้อม + reason บอกเพดาน; เพดานเดียวกันที่ 4 → พร้อม
    const over = checkPublishReady([row('a'), row('b'), row('c')], valid)
    expect(over.ready).toBe(false)
    expect(over.reason).toContain('เกินเพดาน 2 เมนู/วัน')
    expect(checkPublishReady([row('a'), row('b'), row('c')], valid, 4).ready).toBe(true)
    expect(checkPublishReady([row('a'), row('b')], (id) => id === 'a').ready).toBe(false)
    expect(checkPublishReady([row('a'), row('x')], valid).reason).toContain('ปิด')
  })
})

describe('WAVE 2B · stale-cart eligibility guard (mirror of 025 §5 — client early block)', () => {
  const mk = (over: Partial<EligibilityItem>): EligibilityItem => ({
    product_id: 'p1', name: 'เมนู A', is_available: true, preorder_ok: true, same_day_ok: true, ...over,
  })
  it('disabled product → rejected for both modes', () => {
    expect(checkModeEligibility([mk({ is_available: false })], 'PRE_ORDER').ok).toBe(false)
    expect(checkModeEligibility([mk({ is_available: false })], 'SAME_DAY').rejected).toEqual(['เมนู A'])
  })
  it('R5/141: PRE_ORDER รับสินค้าทุกตัว (preorder_ok = hint) — SAME_DAY ยังเช็ก same_day_ok', () => {
    expect(checkModeEligibility([mk({ same_day_ok: false })], 'SAME_DAY').ok).toBe(false)
    expect(checkModeEligibility([mk({ preorder_ok: false })], 'PRE_ORDER').ok).toBe(true)
    expect(checkModeEligibility([mk({ same_day_ok: false })], 'PRE_ORDER').ok).toBe(true)
    expect(checkModeEligibility([mk({ preorder_ok: false })], 'SAME_DAY').ok).toBe(true)
  })
  it('all valid → ok; rejected list carries display names', () => {
    expect(checkModeEligibility([mk({}), mk({ product_id: 'p2', name: 'เมนู B' })], 'PRE_ORDER').ok).toBe(true)
    const r = checkModeEligibility([mk({ product_id: 'p9', name: 'ปิดแล้ว', is_available: false })], 'PRE_ORDER')
    expect(r.rejected).toEqual(['ปิดแล้ว'])
  })
})
