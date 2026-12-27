// ============================================
// Bite Me Baby — POS order-mode resolver (R237)
// ============================================
// Owner directive 2026-12-27 (live-test): POS must THINK the order mode from
// the cart — "sameday must be orderable in the same round as preorder;
// preorder sticker rule = print before cutoff only; every mode automatic".
//
// WHY: AdminPos sent SAME_DAY unconditionally (except the manual
// advance-print checkbox), so any preorder-only product
// (available_same_day=false) died at the server with
// ERR_PRODUCT_MODE_NOT_ALLOWED (migration 141 mode gate) — no order created.
// Server rules mirrored here (engine = copy of 148 in 255/257/263; pickup
// delegates to the same engine via 184):
//   * SAME_DAY: round must be TODAY (ERR_ROUND_DATE) + every item
//     available_same_day. No cutoff (148).
//   * PRE_ORDER: scheduled_date == round date >= today; cutoff =
//     pre_order_cutoff (145) else delivery_start − cutoff_hours (143);
//     must carry >=1 PUBLISHED menu_schedule item for that date (142);
//     items bound to another date/round rejected per-item (menu gate).
//     General same-day items may ride along in the same PRE_ORDER (141).
// Existing mirrors reused: sameDayEligible/preorderEligible (talkToBite),
// resolveMenuBoundDate (productSchedule), mirrorPreOrderScheduleGate
// (bmbMenuSchedule), roundBookability (deliveryRoundStatus, 145 semantics).
// Server remains the only authority; this decides BEFORE submit and
// explains itself in Thai when no path exists (never a silent dead end).
// ============================================

import { sameDayEligible, preorderEligible } from './talkToBite'
import { resolveMenuBoundDate, bangkokTodayISO, type ProductScheduleMap } from './productSchedule'
import { mirrorPreOrderScheduleGate, type MenuScheduleRow } from './bmbMenuSchedule'
import { roundBookability, type RoundTimeInfo } from './deliveryRoundStatus'

export type PosCartMode = 'SAME_DAY' | 'PRE_ORDER'

export interface PosCartItemLike {
  product_id: string
  name: string
  is_available?: boolean | null
  available_same_day?: boolean | null
  available_preorder?: boolean | null
  is_preorder?: boolean | null
}

export interface PosRoundLike extends RoundTimeInfo {
  id: string
  display_name?: string | null
  round_key?: string | null
  scheduled_date?: string | null
  status?: string | null
}

export type PosModeBlockReason =
  | 'empty'
  | 'never_eligible'
  | 'requires_calendar'
  | 'conflicting_bound_dates'
  | 'no_round_for_bound_date'
  | 'bound_round_mismatch'
  | 'cutoff_passed_all'
  | 'no_same_day_round'

export interface PosModeResolution {
  ok: boolean
  mode: PosCartMode | null
  roundId: string | null
  scheduledDate: string | null
  message: string
  reason?: PosModeBlockReason
  names?: string[]
}

export interface ResolvePosCartModeInput {
  items: PosCartItemLike[]
  scheduleRows: MenuScheduleRow[]
  rounds: PosRoundLike[]
  cutoffHours?: number
  nowUtcMs?: number
  todayISO?: string
}

function roundDateOf(r: PosRoundLike): string {
  return String(r.scheduled_date ?? '').trim()
}

function roundKeyOf(r: PosRoundLike): string {
  return String(r.round_key ?? '').trim()
}

/**
 * Decide the POS order mode from the cart — fully automatic, never hardcoded.
 * 1. Items with NO mode at all -> blocked by name (Owner 2026-12-27: such
 *    items do not exist in the catalog today; non-preorder items ARE
 *    same-day items). Never sent to the RPC to die as a server error.
 * 2. Any preorder-only item (or calendar-bound cart) -> PRE_ORDER path:
 *    bound date decides; same-day items ride along (141). Needs >=1
 *    published calendar item for that date (142) — else blocked with
 *    "publish the menu calendar first" guidance (Owner decision #1).
 *    Round must match the bound round_key and pass cutoff (145).
 * 3. Otherwise -> SAME_DAY on today's active round (148: no cutoff).
 *    R234 advance-print preference layers on top via
 *    resolvePosCartModeWithPreference (Owner decision #2).
 */
export function resolvePosCartMode(input: ResolvePosCartModeInput): PosModeResolution {
  const nowUtcMs = input.nowUtcMs ?? Date.now()
  const today = input.todayISO ?? bangkokTodayISO(nowUtcMs)
  const cutoffHours = input.cutoffHours ?? 2
  const items = input.items ?? []
  if (items.length === 0) {
    return { ok: false, mode: null, roundId: null, scheduledDate: null, reason: 'empty', message: 'ยังไม่มีสินค้าในรายการ' }
  }
  const neverEligible = items.filter((it) => !sameDayEligible(it as never) && !preorderEligible(it as never))
  if (neverEligible.length > 0) {
    const names = neverEligible.map((i) => i.name || i.product_id)
    return {
      ok: false, mode: null, roundId: null, scheduledDate: null,
      reason: 'never_eligible', names,
      message: `สินค้าเหล่านี้ไม่มีสิทธิ์ขายทั้งแบบส่งวันนี้และจองล่วงหน้า: ${names.join(', ')} — เอาออกจากรายการ หรือตั้งค่าสิทธิ์โหมดของสินค้าที่หน้าเมนูก่อน`,
    }
  }
  const unavailable = items.filter((it) => it.is_available === false)
  if (unavailable.length > 0) {
    const names = unavailable.map((i) => i.name || i.product_id)
    return {
      ok: false, mode: null, roundId: null, scheduledDate: null,
      reason: 'never_eligible', names,
      message: `สินค้าถูกปิดขายแล้ว: ${names.join(', ')} — นำออกจากรายการก่อนขาย`,
    }
  }
  const hasPreorderOnly = items.some((it) => !sameDayEligible(it as never))
  const scheduleMap = buildPosScheduleMap(input.scheduleRows ?? [], today)
  const bound = resolveMenuBoundDate(items, scheduleMap)
  // PRE_ORDER path ONLY when a preorder-only item forces it (mirrors web
  // deriveOrderMode: same-day-eligible wins SAME_DAY; server SAME_DAY does
  // not consult the menu gate). A dual item that also sits on tomorrow's
  // calendar still sells today — binding only matters inside PRE_ORDER.
  if (hasPreorderOnly) {
    if (bound.conflict.length > 1) {
      return {
        ok: false, mode: null, roundId: null, scheduledDate: null,
        reason: 'conflicting_bound_dates',
        message: `เมนูในรายการถูกกำหนดวันจัดส่งคนละวันตามปฏิทิน (${bound.conflict.join(', ')}) — แยกขายคนละบิล/คนละรอบก่อน`,
      }
    }
    const date = bound.date
    if (!date) {
      const names = items.filter((it) => !sameDayEligible(it as never)).map((i) => i.name || i.product_id)
      const general = items.filter((it) => sameDayEligible(it as never)).map((i) => i.name || i.product_id)
      return {
        ok: false, mode: null, roundId: null, scheduledDate: null,
        reason: 'requires_calendar', names,
        message:
          `รายการมีสินค้าจองล่วงหน้า (${names.join(', ')}) แต่ยังไม่มีเมนูลงปฏิทินรอบพรีออเดอร์ — ` +
          `ไปลงปฏิทินและเผยแพร่เมนูที่หน้า “ตารางเมนู” ก่อน${general.length ? ` (สินค้าส่งวันนี้ ${general.join(', ')} ขายแยกวันนี้ได้เลย)` : ''} · อย่าฝืนส่งรายการนี้`,
      }
    }
    const dayRounds = (input.rounds ?? []).filter((r) => roundDateOf(r) === date)
    if (dayRounds.length === 0) {
      return {
        ok: false, mode: null, roundId: null, scheduledDate: date,
        reason: 'no_round_for_bound_date',
        message: `วันที่เมนู ${date} ยังไม่มีรอบจัดส่งที่เปิดอยู่ — เปิดรอบของวันที่ ${date} ที่หน้า “รอบจัดส่ง” ก่อนขายรายการนี้`,
      }
    }
    const candidates = dayRounds
      .filter((r) => r.id)
      .sort((a, b) => String(a.delivery_start ?? '').localeCompare(String(b.delivery_start ?? '')))
    let sawCutoffPassed = false
    for (const round of candidates) {
      const gate = mirrorPreOrderScheduleGate(
        items.map((i) => ({ product_id: i.product_id, quantity: 1 })),
        date,
        input.scheduleRows ?? [],
        roundKeyOf(round) || null,
        round.display_name ?? null,
        scheduleMap,
      )
      if (!gate.allowed) continue
      const book = roundBookability(round, {
        isToday: date === today,
        mode: 'PRE_ORDER',
        nowUtcMs,
        preOrderCutoffHours: cutoffHours,
      })
      if (book === 'cutoff_passed' || book === 'window_passed' || book === 'shop_closed') { sawCutoffPassed = true; continue }
      if (book === 'full') continue
      return {
        ok: true, mode: 'PRE_ORDER', roundId: round.id, scheduledDate: date,
        message: `จองล่วงหน้า — รอบวันที่ ${date}${round.display_name ? ` “${round.display_name}”` : ''} (พิมพ์ก่อนคัทออฟได้เลย)`,
      }
    }
    if (sawCutoffPassed) {
      return {
        ok: false, mode: null, roundId: null, scheduledDate: date,
        reason: 'cutoff_passed_all',
        message: `เลยเวลาปิดรับ (คัทออฟ) ของรอบวันที่ ${date} หมดแล้ว — เลื่อนไปลงปฏิทินรอบถัดไปที่ยังไม่เลยคัทออฟ หรือขายเฉพาะสินค้าส่งวันนี้แยกบิล`,
      }
    }
    return {
      ok: false, mode: null, roundId: null, scheduledDate: date,
      reason: 'bound_round_mismatch',
      message: `เมนูในรายการถูกผูกกับรอบอื่นของวันที่ ${date} ตามปฏิทิน — เลือกรอบที่ปฏิทินกำหนด หรือเอาสินค้าที่ผูกอีกรอบออกก่อน`,
    }
  }

  const todayRounds = (input.rounds ?? []).filter((r) => roundDateOf(r) === today)
  const usable = todayRounds.find((r) => roundBookability(r, { isToday: true, mode: 'SAME_DAY', nowUtcMs }) === 'open') ?? todayRounds[0]
  if (!usable?.id) {
    return {
      ok: false, mode: null, roundId: null, scheduledDate: null,
      reason: 'no_same_day_round',
      message: 'วันนี้ยังไม่มีรอบจัดส่งที่เปิดอยู่ — เปิดรอบวันนี้ที่หน้า “รอบจัดส่ง” ก่อนขาย',
    }
  }
  return {
    ok: true, mode: 'SAME_DAY', roundId: usable.id, scheduledDate: null,
    message: `ขายวันนี้ — รอบ “${usable.display_name || usable.id}”`,
  }
}

export interface ResolvePosCartModeWithPreferenceInput extends ResolvePosCartModeInput {
  /** R234 seller intent: “พิมพ์ล่วงหน้า” ticked. Honoured only when legal. */
  preferredRound?: PosRoundLike | null
}

/** Automatic resolution first; R234 advance-print preference second (Owner #2). */
export function resolvePosCartModeWithPreference(
  input: ResolvePosCartModeWithPreferenceInput,
): PosModeResolution {
  const auto = resolvePosCartMode(input)
  if (auto.ok) return auto
  const pref = input.preferredRound
  if (!pref?.id) return auto
  if (auto.reason === 'never_eligible' || auto.reason === 'empty') return auto
  const nowUtcMs = input.nowUtcMs ?? Date.now()
  const today = input.todayISO ?? bangkokTodayISO(nowUtcMs)
  const date = roundDateOf(pref)
  if (!date || date <= today) return auto // advance print needs a FUTURE round
  const scheduleMap = buildPosScheduleMap(input.scheduleRows ?? [], today)
  const bound = resolveMenuBoundDate(input.items ?? [], scheduleMap)
  if (bound.conflict.length > 1) return auto
  // 142: future PRE_ORDER without a calendar item on that date is illegal
  // server-side — the auto block already explains the calendar step.
  if (!bound.date || bound.date !== date) return auto
  const gate = mirrorPreOrderScheduleGate(
    (input.items ?? []).map((i) => ({ product_id: i.product_id, quantity: 1 })),
    date,
    input.scheduleRows ?? [],
    roundKeyOf(pref) || null,
    pref.display_name ?? null,
    scheduleMap,
  )
  if (!gate.allowed) return auto
  const book = roundBookability(pref, {
    isToday: false,
    mode: 'PRE_ORDER',
    nowUtcMs,
    preOrderCutoffHours: input.cutoffHours ?? 2,
  })
  if (book !== 'open') return auto
  return {
    ok: true, mode: 'PRE_ORDER', roundId: pref.id, scheduledDate: date,
    message: `พิมพ์ล่วงหน้า — รอบวันที่ ${date}${pref.display_name ? ` “${pref.display_name}”` : ''} ตามที่เลือก (ผ่านกติกาเซิร์ฟเวอร์ครบ)`,
  }
}

/** product_id → next published bound date (>= today) — same rule as productSchedule. */
export function buildPosScheduleMap(rows: MenuScheduleRow[], today: string): ProductScheduleMap {
  const map: ProductScheduleMap = {}
  for (const r of rows ?? []) {
    if (!r || !r.is_published || !r.scheduled_date || r.scheduled_date < today) continue
    const prev = map[r.product_id]
    if (!prev || r.scheduled_date < prev) map[r.product_id] = r.scheduled_date
  }
  return map
}
