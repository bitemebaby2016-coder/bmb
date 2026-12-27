// ============================================
// Bite Me Baby — R237: POS โหมดขายอัตโนมัติ (คิดโหมดจากตะกร้า)
// Owner live-test 2026-12-27: "sameday ต้องสั่งรอบเดียวกับพรีออเดอร์ได้ ·
// พรีออเดอร์สติกเกอร์กฎคือพิมพ์ก่อนคัทออฟเท่านั้น · โหมดทั้งหมดต้องคิดอัตโนมัติ"
// เดิม POS ส่ง SAME_DAY ตายตัว -> preorder-only (available_same_day=false)
// ตายที่เซิร์ฟเวอร์ ERR_PRODUCT_MODE_NOT_ALLOWED (141) · resolver ใหม่ mirror
// engine จริง (148 copy ใน 255/257/263 + pickup delegate 184):
//   SAME_DAY = รอบวันนี้เท่านั้น ไม่มีคัทออฟ (148)
//   PRE_ORDER = cutoff pre_order_cutoff(145)/delivery_start-cutoff_hours(143)
//     + ต้องมีเมนูปฏิทิน published ของวันนั้น >=1 (142) + เมนูผูกวัน/รอบตรง
//     สินค้าทั่วไปขี่รอบพรีออเดอร์ได้ (141)
// Owner decisions: (#1) ไม่มีสินค้าไร้สิทธิ์สองโหมดในแคตตาล็อก — สินค้าไม่ใช่
// พรีออเดอร์ = same-day · ต้องขึ้นเตือน "ไปลงปฏิทินก่อน" ห้ามฝืนส่ง
// (#2) กล่องพิมพ์ล่วงหน้า R234 คงไว้ แต่โหมดจริง auto ตัดสิน
// ============================================
import { describe, it, expect } from 'vitest'
import {
  resolvePosCartMode,
  resolvePosCartModeWithPreference,
  type PosCartItemLike,
  type PosRoundLike,
} from '@/lib/posOrderMode'
import type { MenuScheduleRow } from '@/lib/bmbMenuSchedule'

// BKK: 2026-12-27 10:00 = 03:00 UTC
const NOW = Date.UTC(2026, 11, 27, 3, 0, 0)
const TODAY = '2026-12-27'
const TOMORROW = '2026-12-28'

function item(over: Partial<PosCartItemLike> & { product_id: string }): PosCartItemLike {
  return { name: over.product_id, is_available: true, ...over }
}
const SAME_ONLY = item({ product_id: 'sd', name: 'เมนูส่งวันนี้', available_same_day: true, available_preorder: false })
const DUAL = item({ product_id: 'dual', name: 'เมนูสองโหมด', available_same_day: true, available_preorder: true })
const PRE_ONLY = item({ product_id: 'po', name: 'เมนูจองล่วงหน้า', available_same_day: false, available_preorder: true })
const NEITHER = item({ product_id: 'none', name: 'สินค้าไม่มีสิทธิ์', available_same_day: false, available_preorder: false })

function round(over: Partial<PosRoundLike> & { id: string }): PosRoundLike {
  return {
    display_name: over.id,
    cutoff_time: '10:30',
    delivery_start: '12:00',
    delivery_end: '14:00',
    ...over,
  }
}
const todayRound = round({ id: 'r-today', display_name: 'รอบเที่ยง', scheduled_date: TODAY })
const tomorrowRound = round({ id: 'r-tom', display_name: 'รอบเที่ยงพรุ่งนี้', scheduled_date: TOMORROW })

function sched(product_id: string, date: string, round_key: string | null = null): MenuScheduleRow {
  return { id: `s-${product_id}-${date}`, scheduled_date: date, product_id, delivery_round_key: round_key, is_published: true, note: '' }
}

describe('R237 · resolvePosCartMode — คิดโหมดอัตโนมัติจากตะกร้า', () => {
  it('ตะกร้าล้วน same-day -> SAME_DAY รอบวันนี้ (148 ไม่มีคัทออฟ)', () => {
    const r = resolvePosCartMode({ items: [SAME_ONLY, DUAL], scheduleRows: [], rounds: [todayRound], nowUtcMs: NOW, todayISO: TODAY })
    expect(r.ok).toBe(true)
    expect(r.mode).toBe('SAME_DAY')
    expect(r.roundId).toBe('r-today')
    expect(r.scheduledDate).toBeNull()
  })

  it('ORDER BUG เดิม: preorder-only ปน same-day + มีเมนูปฏิทิน -> PRE_ORDER รอบที่ผูก (ขี่ร่วมรอบเดียวได้)', () => {
    const r = resolvePosCartMode({
      items: [PRE_ONLY, SAME_ONLY],
      scheduleRows: [sched('po', TOMORROW)],
      rounds: [todayRound, tomorrowRound],
      nowUtcMs: NOW, todayISO: TODAY,
    })
    expect(r.ok).toBe(true)
    expect(r.mode).toBe('PRE_ORDER')
    expect(r.roundId).toBe('r-tom')
    expect(r.scheduledDate).toBe(TOMORROW)
  })

  it('preorder-only แต่ไม่มีเมนูลงปฏิทินใด ๆ -> บล็อก requires_calendar พร้อมสั่งไปลงปฏิทินก่อน (Owner #1)', () => {
    const r = resolvePosCartMode({
      items: [PRE_ONLY, SAME_ONLY],
      scheduleRows: [],
      rounds: [todayRound, tomorrowRound],
      nowUtcMs: NOW, todayISO: TODAY,
    })
    expect(r.ok).toBe(false)
    expect(r.mode).toBeNull()
    expect(r.reason).toBe('requires_calendar')
    expect(r.message).toContain('ลงปฏิทิน')
    expect(r.message).toContain('เมนูจองล่วงหน้า')
    expect(r.message).toContain('ขายแยกวันนี้ได้เลย') // same-day ทางออกยังอยู่
  })

  it('สินค้าไร้สิทธิ์สองโหมด (ถ้ามีในอนาคต) -> บล็อก never_eligible รายชื่อ ห้ามส่ง RPC', () => {
    const r = resolvePosCartMode({ items: [SAME_ONLY, NEITHER], scheduleRows: [], rounds: [todayRound], nowUtcMs: NOW, todayISO: TODAY })
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('never_eligible')
    expect(r.names).toEqual(['สินค้าไม่มีสิทธิ์'])
  })

  it('สินค้าถูกปิดขายหลังเข้าตะกร้า -> บล็อก never_eligible', () => {
    const closed = item({ product_id: 'x', name: 'ปิดแล้ว', available_same_day: true, is_available: false })
    const r = resolvePosCartMode({ items: [closed], scheduleRows: [], rounds: [todayRound], nowUtcMs: NOW, todayISO: TODAY })
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('never_eligible')
    expect(r.message).toContain('ปิดขายแล้ว')
  })

  it('leave: เมนูสองโหมดอย่างเดียว (dual) ไม่บังคับพรีออเดอร์ → SAME_DAY วันนี้ปกติ', () => {
    const r = resolvePosCartMode({ items: [DUAL], scheduleRows: [sched('dual', TOMORROW)], rounds: [todayRound, tomorrowRound], nowUtcMs: NOW, todayISO: TODAY })
    // dual เป็น same-day eligible → ไม่เข้า PRE_ORDER path แม้มีปฏิทินผูกพรุ่งนี้ (เหมือน Checkout: bound date ล็อกเฉพาะเมื่อเลือกโหมดพรี)
    expect(r.ok).toBe(true)
    expect(r.mode).toBe('SAME_DAY')
  })
})


describe('R237 · PRE_ORDER รอบ/คัทออฟ (145) และเมนูผูกวัน', () => {
  it('เมนูผูกวันนี้ก่อนคัทออฟ -> PRE_ORDER วันนี้ รอบที่ตรง round_key', () => {
    const morning = round({ id: 'r-am', display_name: 'รอบเช้า', round_key: 'morning', scheduled_date: TODAY, delivery_start: '08:00', delivery_end: '10:00', pre_order_cutoff: '20:00' })
    const midday = round({ id: 'r-mid', display_name: 'รอบกลางวัน', round_key: 'midday', scheduled_date: TODAY, delivery_start: '12:00', delivery_end: '14:00', pre_order_cutoff: '20:00' })
    const r = resolvePosCartMode({
      items: [PRE_ONLY, SAME_ONLY],
      scheduleRows: [sched('po', TODAY, 'midday')],
      rounds: [morning, midday],
      nowUtcMs: NOW, todayISO: TODAY,
    })
    expect(r.ok).toBe(true)
    expect(r.mode).toBe('PRE_ORDER')
    expect(r.roundId).toBe('r-mid')
    expect(r.scheduledDate).toBe(TODAY)
  })

  it('เลยคัทออฟทุกรอบของวันผูก -> บล็อก cutoff_passed_all บอกเหตุ+ทางออก', () => {
    const late = round({ id: 'r-today', display_name: 'รอบเที่ยง', scheduled_date: TODAY, delivery_start: '11:00', delivery_end: '13:00', pre_order_cutoff: '09:00' })
    const r = resolvePosCartMode({
      items: [PRE_ONLY],
      scheduleRows: [sched('po', TODAY)],
      rounds: [late],
      nowUtcMs: NOW, todayISO: TODAY,
    })
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('cutoff_passed_all')
    expect(r.message).toContain('คัทออฟ')
  })

  it('cutoff_hours จาก policy: delivery_start 12:00 − 3 ชม. = 09:00 < 10:00 -> ผ่านไม่ได้', () => {
    const r = resolvePosCartMode({
      items: [PRE_ONLY],
      scheduleRows: [sched('po', TODAY)],
      rounds: [todayRound],
      nowUtcMs: NOW, todayISO: TODAY, cutoffHours: 3,
    })
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('cutoff_passed_all')
  })

  it('เมนูปฏิทินคนละวันสองใบในตะกร้า -> conflicting_bound_dates (ห้าม merge/เดา)', () => {
    const po2 = item({ product_id: 'po2', name: 'เมนูจองอีกวัน', available_same_day: false, available_preorder: true })
    const r = resolvePosCartMode({
      items: [PRE_ONLY, po2],
      scheduleRows: [sched('po', TOMORROW), sched('po2', '2026-12-29')],
      rounds: [tomorrowRound],
      nowUtcMs: NOW, todayISO: TODAY,
    })
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('conflicting_bound_dates')
  })

  it('วันผูกไม่มีรอบเปิด -> no_round_for_bound_date', () => {
    const r = resolvePosCartMode({
      items: [PRE_ONLY],
      scheduleRows: [sched('po', TOMORROW)],
      rounds: [todayRound],
      nowUtcMs: NOW, todayISO: TODAY,
    })
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('no_round_for_bound_date')
    expect(r.scheduledDate).toBe(TOMORROW)
  })

  it('SAME_DAY ไม่มีรอบวันนี้ -> no_same_day_round', () => {
    const r = resolvePosCartMode({ items: [SAME_ONLY], scheduleRows: [], rounds: [tomorrowRound], nowUtcMs: NOW, todayISO: TODAY })
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('no_same_day_round')
  })

  it('ตะกร้าว่าง -> empty', () => {
    const r = resolvePosCartMode({ items: [], scheduleRows: [], rounds: [todayRound], nowUtcMs: NOW, todayISO: TODAY })
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('empty')
  })
})

describe('R237 · พิมพ์ล่วงหน้า (R234) เป็นแค่เจตนา — auto ตัดสิน (Owner #2)', () => {
  it('auto ผ่านอยู่แล้ว -> ใช้ auto (ไม่สน prefer)', () => {
    const r = resolvePosCartModeWithPreference({
      items: [SAME_ONLY],
      scheduleRows: [],
      rounds: [todayRound, tomorrowRound],
      preferredRound: tomorrowRound,
      nowUtcMs: NOW, todayISO: TODAY,
    })
    expect(r.ok).toBe(true)
    expect(r.mode).toBe('SAME_DAY')
  })

  it('ตะกร้าไม่มีเมนูปฏิทิน + ติ๊กพิมพ์ล่วงหน้า -> ยังบล็อก requires_calendar (ห้ามฝืนส่ง PRE_ORDER วันอิสระ)', () => {
    const r = resolvePosCartModeWithPreference({
      items: [PRE_ONLY, SAME_ONLY],
      scheduleRows: [],
      rounds: [todayRound, tomorrowRound],
      preferredRound: tomorrowRound,
      nowUtcMs: NOW, todayISO: TODAY,
    })
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('requires_calendar')
  })

  it('สินค้าไร้สิทธิ์ + ติ๊กพิมพ์ล่วงหน้า -> ยังบล็อก never_eligible (prefer แก้ไม่ได้)', () => {
    const r = resolvePosCartModeWithPreference({
      items: [NEITHER],
      scheduleRows: [sched('none', TOMORROW)],
      rounds: [tomorrowRound],
      preferredRound: tomorrowRound,
      nowUtcMs: NOW, todayISO: TODAY,
    })
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('never_eligible')
  })
})
