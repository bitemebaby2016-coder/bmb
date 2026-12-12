// ============================================
// Bite Me Baby — Menu Schedule lib (CAT-02, CAT-D02=A)
// Canonical operational schedule = migration 039 menu_schedule + RPCs.
// Admin = RPC callers (set_menu_schedule / publish_menu_schedule).
// Customer = read published rows only (anon RLS policy, migration 056).
// Server (trg_menu_gate / trg_operating_hours / 038 window) remains the
// ONLY order-time authority — everything here is a display mirror.
// ============================================

import { supabase } from './supabase'

export interface MenuScheduleRow {
  id: string
  scheduled_date: string
  product_id: string
  delivery_round_key: string | null
  is_published: boolean
  note: string
}

export interface ScheduleSetItem {
  product_id: string
  delivery_round_key?: string | null
  note?: string
}

export interface ScheduleSetResult {
  ok: boolean
  error?: string
}

// ---------- Admin (RPC — server validates admin + date + items) ----------

export async function setMenuSchedule(scheduledDate: string, items: ScheduleSetItem[]): Promise<ScheduleSetResult> {
  const { data, error } = await supabase.rpc('set_menu_schedule', {
    p_scheduled_date: scheduledDate,
    p_items: items.map((i) => ({ product_id: i.product_id, delivery_round_key: i.delivery_round_key ?? '', note: i.note ?? '' })),
  })
  if (error) { console.error('[setMenuSchedule] Error:', error); return { ok: false, error: String(error.message || error.code || 'ERR_MENU_SCHEDULE') } }
  return { ok: !!data?.ok }
}

export async function publishMenuSchedule(scheduledDate: string, publish: boolean): Promise<ScheduleSetResult> {
  const { data, error } = await supabase.rpc('publish_menu_schedule', { p_scheduled_date: scheduledDate, p_publish: publish })
  if (error) { console.error('[publishMenuSchedule] Error:', error); return { ok: false, error: String(error.message || error.code || 'ERR_MENU_SCHEDULE') } }
  return { ok: !!data?.ok }
}

export async function getScheduleForDateAdmin(scheduledDate: string): Promise<MenuScheduleRow[]> {
  const { data, error } = await supabase.from('menu_schedule').select('*').eq('scheduled_date', scheduledDate)
  if (error) { console.error('[getScheduleForDateAdmin] Error:', error); return [] }
  return (data || []) as MenuScheduleRow[]
}

// ---------- Weekly view (7-day strip — R206: max N/day from order_policy, default 2) ----------

/** R206: เพดานเมนูปฏิทินพรีออเดอร์ต่อวัน — แหล่งเดียวฝั่ง client (ตั้งที่ order_policy.preorder_menus_per_day) */
export const PREORDER_MENUS_PER_DAY_MIN = 1
export const PREORDER_MENUS_PER_DAY_MAX = 7
export const PREORDER_MENUS_PER_DAY_DEFAULT = 2

/** ค่าจาก order_policy (อาจขาด/เป็นข้อความ/เศษส่วน) -> จำนวนเต็ม 1–7, ใช้ไม่ได้ = default 2 (ตรง server migration 256) */
export function clampMenusPerDay(v: unknown): number {
  const n = Number(v)
  if (!Number.isFinite(n)) return PREORDER_MENUS_PER_DAY_DEFAULT
  return Math.min(PREORDER_MENUS_PER_DAY_MAX, Math.max(PREORDER_MENUS_PER_DAY_MIN, Math.round(n)))
}

/** ISO week (Mon–Sun) containing `date` — returns [weekStart, weekEnd] YYYY-MM-DD. */
export function isoWeekRange(date: string): [string, string] {
  const d = new Date(date + 'T00:00:00')
  const day = (d.getDay() + 6) % 7 // Mon=0 … Sun=6
  d.setDate(d.getDate() - day)
  const fmt = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  const start = fmt(d)
  const endD = new Date(d)
  endD.setDate(endD.getDate() + 6)
  return [start, fmt(endD)]
}

/** All schedule rows of an inclusive [from, to] range (one query for the week strip). */
export async function getScheduleForWeek(from: string, to: string): Promise<MenuScheduleRow[]> {
  const { data, error } = await supabase
    .from('menu_schedule').select('*')
    .gte('scheduled_date', from).lte('scheduled_date', to)
  if (error) { console.error('[getScheduleForWeek] Error:', error); return [] }
  return (data || []) as MenuScheduleRow[]
}

export interface WeekDaySummary {
  scheduled_date: string
  rows: number
  published: boolean
}

/**
 * Convenience mirror of migration 256 publish validation (supersedes count rule of 123):
 * per date = number of scheduled entries + whether the date is published.
 * Server (publish_menu_schedule) remains the only authority.
 */
export function summarizeWeek(weekStart: string, rows: MenuScheduleRow[]): WeekDaySummary[] {
  const out: WeekDaySummary[] = []
  const d = new Date(weekStart + 'T00:00:00')
  for (let i = 0; i < 7; i++) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const dayRows = rows.filter((r) => r.scheduled_date === key)
    out.push({
      scheduled_date: key,
      rows: dayRows.length,
      published: dayRows.length > 0 && dayRows.every((r) => r.is_published),
    })
    d.setDate(d.getDate() + 1)
  }
  return out
}

export interface PublishReadyResult {
  ready: boolean
  reason?: string
}

/**
 * UI convenience mirror of migration 256 publish validation (R206 — Owner 2026-12-12):
 * publishable with 1..maxPerDay rows (order_policy.preorder_menus_per_day, default 2),
 * and every product is still valid & PRE_ORDER-eligible.
 * Server re-validates — this only pre-disables the Publish button.
 */
export function checkPublishReady(
  rows: MenuScheduleRow[],
  isProductValid: (productId: string) => boolean,
  maxPerDay: number = PREORDER_MENUS_PER_DAY_DEFAULT,
): PublishReadyResult {
  if (rows.length === 0) return { ready: false, reason: 'ยังไม่มี schedule — Save ก่อน' }
  const ceiling = clampMenusPerDay(maxPerDay)
  if (rows.length > ceiling) return { ready: false, reason: `เกินเพดาน ${ceiling} เมนู/วัน (ตอนนี้ ${rows.length} รายการ) — ลดรายการก่อน Publish` }
  const invalid = rows.filter((r) => !isProductValid(r.product_id))
  if (invalid.length > 0) {
    return { ready: false, reason: `มีเมนูที่ถูกปิด/ไม่ผ่านเกณฑ์ PRE_ORDER ${invalid.length} รายการ` }
  }
  return { ready: true }
}

// ---------- WAVE 2B: stale-cart eligibility guard (client mirror of 025 §5) ----------

export interface EligibilityItem {
  product_id: string
  name?: string
  is_available: boolean
  preorder_ok: boolean
  same_day_ok: boolean
}

export interface EligibilityResult {
  ok: boolean
  rejected: string[]
}

/**
 * Client mirror of migration 025 §5 (ERR_PRODUCT_UNAVAILABLE /
 * ERR_PRODUCT_MODE_NOT_ALLOWED) for carts hydrated from older persisted state:
 * a product disabled (or mode-restricted) AFTER it entered the cart must not
 * reach the order RPC. Server remains the only authority — this only blocks
 * the submit early with a clear message instead of a late RPC rejection.
 */
export function checkModeEligibility(
  items: EligibilityItem[],
  mode: 'SAME_DAY' | 'PRE_ORDER',
): EligibilityResult {
  // R5 (Owner 2026-10-23): PRE_ORDER รับสินค้า "ทุกตัว" ที่ยังขายอยู่ — สินค้าทั่วไป
  // (ไม่ใช่เมนูพรีออเดอร์) เพิ่มได้ทั้งหมดและส่งร่วมรอบเดียวกับเมนูพรีออเดอร์ได้
  // (preorder_ok เหลือเป็น hint แสดงผล/ตารางเมนูเท่านั้น ไม่ใช่ตัว gate อีกต่อไป)
  // เฉพาะ SAME_DAY ที่ยังเช็ก same_day_ok (สินค้า made-to-order ปิดรับวันนี้)
  const rejected = items
    .filter((it) => !it.is_available || (mode === 'PRE_ORDER' ? false : !it.same_day_ok))
    .map((it) => it.name || it.product_id)
  return { ok: rejected.length === 0, rejected }
}

// ---------- Customer (published rows only — anon-safe via 056 policy) ----------

export async function getPublishedScheduleForDate(scheduledDate: string): Promise<MenuScheduleRow[]> {
  // R68 (console noise): วันที่ยังไม่ถูกเลือก ('') = ห้ามยิง server (400/22007 date "")
  if (!scheduledDate) return []
  const { data, error } = await supabase.from('menu_schedule').select('*').eq('scheduled_date', scheduledDate).eq('is_published', true)
  if (error) { console.error('[getPublishedScheduleForDate] Error:', error); return [] }
  return (data || []) as MenuScheduleRow[]
}

// ---------- Round-key link (menu_schedule ↔ delivery_rounds — Owner 2026-10-17) ----------
// The schedule's per-product round selector must show the REAL rounds of the
// chosen date (delivery_rounds.round_key), never a hardcoded vocabulary — this
// is the same key CheckoutPage passes to mirrorPreOrderScheduleGate / the
// create RPC, so menu schedule and pre-order stay linked end-to-end.

export interface RoundKeyOptionSource {
  round_key?: string | null
  display_name?: string | null
  delivery_start?: string | null
  delivery_end?: string | null
  status?: string | null
}

export interface RoundKeyOption {
  key: string
  label: string
}

/** Dropdown options for the schedule round selector — `''` (ทุกรอบ) first, then
 *  one option per REAL delivery_rounds row of the selected date (keyed by
 *  round_key). Closed rounds stay listed (with a ปิดรับ mark) so the admin can
 *  re-assign a menu row to them after reopening. */
export function roundKeyOptions(rounds: RoundKeyOptionSource[]): RoundKeyOption[] {
  const opts: RoundKeyOption[] = [{ key: '', label: 'ทุกรอบ' }]
  const seen = new Set<string>()
  for (const r of rounds) {
    const key = (r.round_key || '').trim()
    if (!key || seen.has(key)) continue
    seen.add(key)
    const time = [r.delivery_start, r.delivery_end]
      .filter(Boolean)
      .map((t) => String(t).slice(0, 5))
      .join('–')
    const closed = (r.status || '').toLowerCase() !== 'active' ? ' · ปิดรับ' : ''
    opts.push({ key, label: `${r.display_name || key}${time ? ` (${time})` : ''}${closed}` })
  }
  return opts
}

/** Admin switch semantics for one delivery round: 'active' ↔ 'closed'. */
export function nextRoundStatus(current: string | null | undefined): 'active' | 'closed' {
  return (current || '').toLowerCase() === 'active' ? 'closed' : 'active'
}

/** Menu on/off switch for one product row of the schedule draft.
 *  on  = on-menu (`''` = ทุกรอบ unless the row already had a round key),
 *  off = '__off__' (excluded on save — same sentinel as the legacy checkbox UI). */
export function toggleDraftEntry(
  draft: Record<string, string>,
  productId: string,
  on: boolean,
): Record<string, string> {
  const n = { ...draft }
  if (on) n[productId] = n[productId] === '__off__' ? '' : (n[productId] ?? '')
  else n[productId] = '__off__'
  return n
}

// ---------- Display mirror (NOT authority — server gate re-decides) ----------
// Mirrors migration 039 trg_menu_gate + 025 mode gate so the customer never
// sees "open" when the order RPC would reject with a schedule rule.

export interface CartMirrorItem {
  product_id: string
  quantity: number
}

export interface ScheduleGateResult {
  allowed: boolean
  rejected?: { product_id: string; code: 'ERR_PRODUCT_NOT_ON_MENU' | 'ERR_PRODUCT_UNAVAILABLE' | 'ERR_PRODUCT_MODE_NOT_ALLOWED' }[]
}

/**
 * Mirror of the server PRE_ORDER schedule gate (migration 141 — R5 Owner 2026-10-23):
 * - สินค้าทั่วไป (ไม่มีเมนูผูกวัน) → ผ่านเสมอ — ส่งร่วมรอบเดียวกับเมนูพรีออเดอร์ได้
 *   (ยกเลิกกฎเดิม "วันที่มีเมนู = รับเฉพาะสินค้าในเมนู")
 * - เมนูที่ถูกผูกวัน/รอบโดยปฏิทินแอดมิน (ตารางเมนู 7 วัน/14 เมนู) → ต้องตรงวันที่
 *   และรอบที่เมนูกำหนด (round key NULL/'' = ทุกรอบ, หรือตรงกับรอบที่เลือก)
 * - boundDates (ProductScheduleMap จากป้ายมุมเมนู): สินค้าผูกวันอื่นอยู่ → reject
 * Server remains authoritative — this only prevents showing "open" when the
 * RPC would reject with ERR_PRODUCT_NOT_ON_MENU.
 */
export function mirrorPreOrderScheduleGate(
  cartItems: CartMirrorItem[],
  scheduledDate: string,
  scheduleRows: MenuScheduleRow[],
  selectedRoundKey?: string | null,
  roundName?: string | null,
  boundDates?: Readonly<Record<string, string>>,
): ScheduleGateResult {
  const published = scheduleRows.filter((r) => r.scheduled_date === scheduledDate && r.is_published)
  const rejected: ScheduleGateResult['rejected'] = []
  for (const it of cartItems) {
    const row = published.find((r) => r.product_id === it.product_id)
    if (row) {
      const roundBound =
        !(row.delivery_round_key == null || row.delivery_round_key === '') &&
        row.delivery_round_key !== selectedRoundKey &&
        row.delivery_round_key !== roundName
      if (roundBound) {
        rejected.push({ product_id: it.product_id, code: 'ERR_PRODUCT_NOT_ON_MENU' })
        continue
      }
    }
    const boundDate = boundDates?.[it.product_id]
    if (boundDate && boundDate !== scheduledDate) {
      rejected.push({ product_id: it.product_id, code: 'ERR_PRODUCT_NOT_ON_MENU' })
    }
  }
  return rejected.length === 0 ? { allowed: true } : { allowed: false, rejected }
}
