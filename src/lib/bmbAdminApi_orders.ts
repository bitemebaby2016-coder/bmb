// ============================================
// Bite Me Baby Admin API - Orders
// ============================================

import { supabase } from './supabase'
import { resolveOrderDeliveryAddress } from './orderAddress'
import { extractIdempotencyErrorCode, payloadFingerprint } from './orderSubmitKey'
// F-B3 (Owner 2026-12-01): หลัง order สำเร็จ → ผูก PSID จาก opaque handoff token (เงียบ)
import { linkSocialHandoffAfterOrder } from './notifications/notificationManager'
// R21e cosmetic (Owner "รวม confirmOfflinePayment wrappers"): canonical = paymentGateway
// (มี PaymentConfirmResult + ถูกใช้โดย paymentStateMachine test ตรง ๆ) — ไม่มี cycle
// (paymentGateway ไม่ import ไฟล์นี้ · ทั้งคู่เรียก RPC เดียวกัน confirm_offline_payment)
import { confirmOfflinePayment as confirmOfflinePaymentCanonical } from './paymentGateway'
// Owner 2026-11-07: date scope ของหน้า Manage Orders (วันนี้เท่านั้น + แท็บเดือน) — PURE helpers
import { orderMonthKeys, type OrderDateScope } from './orderDateScope'
// R87 (Owner 2026-11-08: "ยกเลิกแล้วให้แจ้งเตือนลูกค้าด้วย") — enqueue แจ้งเตือนลูกค้า
// รายออเดอร์หลัง cancel สำเร็จ (notificationManager = ทาง emit เดียวของ outbox · ไม่มี cycle)
import { emitNotification } from './notifications/notificationManager'

// P0-4 SPLIT (2026-09-18):
//   OrderInput  — client payload (INPUT ONLY, no financial authority)
//   OrderResult — server-authoritative result from RPC `create_order_with_items`
//   OrderForm   — hydrated admin/read model (DB row + items)
// Client MUST NOT send price/subtotal/discount/delivery_fee/total_amount.
export interface OrderItemInput {
  product_id: string
  quantity: number
  options?: Record<string, any>
  special_request?: string
}

export interface OrderInput {
  items: OrderItemInput[]
  delivery_round_id: string
  delivery_method?: string
  delivery_address?: string
  dropoff_latitude?: number
  dropoff_longitude?: number
  customer_name: string
  customer_phone?: string
  payment_method?: string
  special_instructions?: string
  promotion_code?: string
  distance_km?: number
  // ✅ Phase 3B (migration 025 v3): canonical order mode + scheduled date
  order_mode?: 'SAME_DAY' | 'PRE_ORDER'
  scheduled_date?: string
  // TEN-07: branch_id from public checkout or admin context
  branch_id?: string
  // WAVE 5A (migration 124): idempotency key — one per submission; reused on a
  // retry of the SAME payload (orderSubmitKey.ts ring). Omitting = legacy path.
  client_submit_key?: string
  // 129 POS / 048 channel attribution: 'POS' for counter sales, 'WEB' default
  source_channel?: string
  external_ref_id?: string
  // intentionally NO price/subtotal/discount/delivery_fee/total_amount
}

export interface OrderResult {
  id: string
  order_number: string
  status: string
  subtotal: number
  discount_amount: number
  delivery_fee: number
  service_fee: number
  tax_amount: number
  total_amount: number
  payment_status: string
  payment_method: string
  delivery_round_id: string
  customer_ref: string
  // WAVE 5A (124 R3): true = idempotent replay of a previous submit — the same
  // order identity + CURRENT status, no new order was created.
  replay?: boolean
  // ✅ 127 pickup: server-generated collection code (pickup orders only)
  pickup_code?: string | null
}

export interface OrderForm {
  id?: string
  order_number: string
  customer_id: string
  customer_name: string
  customer_phone: string
  delivery_round_id: string
  delivery_method?: string
  provider_id?: string
  provider_name?: string
  status: string
  total_amount: number
  delivery_fee: number
  // [Task 1 · T1-c] optional เพราะมาจาก select('*') — คอลัมน์มีบน orders ณ ตอน hydrate
  // จึงอ่านได้ (ไม่มี = undefined → ฝั่ง display ใช้ 0 และป้าย "ประมาณการ" กำกับเสมอ)
  subtotal?: number
  discount_amount?: number
  payment_method: string
  payment_status: string
  delivery_address: string
  // canonical written address column (orders.dropoff_detail) — fallback source
  dropoff_detail?: string | null
  dropoff_latitude: number
  dropoff_longitude: number
  items: Array<{
    product_id: string
    product_name: string
    quantity: number
    unit_price: number
    item_total?: number
    special_request?: string
    customizations?: Record<string, any>
  }>
  // ✅ Phase 3B (migration 025): canonical order mode + scheduled delivery date
  order_mode?: 'SAME_DAY' | 'PRE_ORDER'
  scheduled_date?: string
  // ✅ STEP 3B-2A: channel attribution + external reference (display only)
  source_channel?: string
  external_ref_id?: string
  // ✅ Owner feature 2026-10-08: customer identity for delivery-place photo lookup
  // (orders.customer_ref = auth user id; select('*') returns it at runtime)
  customer_ref?: string
  // ✅ 127 pickup fulfillment: server-generated collection code + handover stamp
  pickup_code?: string | null
  picked_up_at?: string | null
  handed_by?: string | null
  // R51: หมายเหตุระดับออเดอร์ (orders.special_instructions — select('*') ส่งมาทุกแถว):
  // ช้อนส้อม/ป้ายชนิด POS/ข้อความลูกค้า — ครัวโชว์ในช่อง 📝 + ปริ้นช่อง Notice ของสติกเกอร์
  special_instructions?: string | null
  created_at: string
  updated_at: string
}

/**
 * Hydrate OrderForm rows with their order_items children (including the
 * add-on snapshot stored in order_items.customizations by migration 016).
 * Keeps the existing OrderForm.items contract used across Admin/Orders pages.
 */
export async function hydrateOrderItems(orders: OrderForm[]): Promise<OrderForm[]> {
  // WAVE 5B parity fix (2026-10-16): Production orders has NO delivery_address
  // column — the canonical written address is dropoff_detail (RPC maps
  // p_delivery_address -> dropoff_detail). Normalize every row through the safe
  // fallback so admin reads (เช่น DeliveryManagement ที่อยู่จัดส่ง) แสดงที่อยู่จริง.
  const list = orders || []
  for (const o of list) o.delivery_address = resolveOrderDeliveryAddress(o)
  const withId = list.filter((o) => !!o.id)
  if (withId.length === 0) return list
  const ids = Array.from(new Set(withId.map((o) => o.id as string)))
  let data: any[] | null = null
  try {
    const r = await supabase.from('order_items').select('*').in('order_id', ids)
    if (r.error) { console.error('[hydrateOrderItems] Error:', r.error); return orders || [] }
    data = r.data
  } catch (e) {
    // Degrade gracefully (e.g. test mocks without .in()) — items stay as requested.
    console.warn('[hydrateOrderItems] unavailable, skipping hydration:', String(e).slice(0, 120))
    return orders || []
  }
  if (!data) return orders || []
  for (const o of withId) {
    const children = data.filter((oi) => oi.order_id === o.id)
    o.items = children.map((oi) => ({
      product_id: oi.product_id,
      product_name: oi.product_name,
      quantity: oi.quantity,
      unit_price: Number(oi.unit_price || 0),
      item_total: Number(oi.item_total || 0),
      special_request: oi.special_request || '',
      customizations: oi.customizations || {},
    }))
  }
  return list
}

// ============================================
// Orders API — Supabase-backed
// ============================================

// W4-A: paged order fetch for Admin (server-side filter + range) — canonical data untouched.
// `getOrders()` is preserved unchanged for existing callers.
// STEP 3B-2A: optional orderMode filter (SAME_DAY / PRE_ORDER) — server-side eq.
// Owner 2026-11-07: optional dateScope (default "วันนี้เท่านั้น" ที่หน้า + แท็บเดือนสำหรับอดีต) —
// union สองเงื่อนไข scheduled_date/created_at (ดู orderDateScope.ts · ห้ามซ่อนออเดอร์จริง D-07)
export async function getOrdersPaged(opts: { page: number; pageSize?: number; status?: string; orderMode?: 'SAME_DAY' | 'PRE_ORDER'; branchId?: string; dateScope?: OrderDateScope; orderNumber?: string }): Promise<{ orders: OrderForm[]; total: number }> {
  const pageSize = Math.max(1, Math.min(100, opts.pageSize ?? 25))
  const page = Math.max(0, opts.page)
  const from = page * pageSize
  const to = from + pageSize - 1
  let q = supabase.from('orders').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(from, to)
  // R232: exact order-number search (POS deep-link ?q= + AdminOrders search box).
  // Server-side eq like status/mode — when set it bypasses date scope so a real
  // order can never hide behind “today/page” filters (D-07). Branch filter below
  // still applies as an OR with NULL branch (existing rule unchanged).
  if (opts.orderNumber) q = q.eq('order_number', opts.orderNumber)
  if (opts.status) q = q.eq('status', opts.status)
  
  // STEP 3B-2A: optional orderMode filter (SAME_DAY / PRE_ORDER) — server-side eq.
  if (opts.orderMode) q = q.eq('order_mode', opts.orderMode)
  // Owner 2026-11-07: date scope — OR สองเงื่อนไข (scheduled_date อยู่ในช่วง / created_at อยู่ในช่วง)
  // R232: date scope applies only when NOT searching by exact order number
  if (opts.dateScope && !opts.orderNumber) {
    const s = opts.dateScope
    q = q.or(
      `and(scheduled_date.gte.${s.scheduledFrom},scheduled_date.lte.${s.scheduledTo}),` +
      `and(created_at.gte."${s.createdFrom}",created_at.lt."${s.createdTo}")`,
    )
  }
  // TEN-07: optional branch isolation — filter orders by active branch context
  // D-07 (R1.5, 2026-10-23): ห้ามซ่อนออเดอร์จริง — ออเดอร์ที่ยังไม่ผูกสาขา
  // (branch_id NULL = สร้างจาก checkout ที่ round ไม่มี branch/resolve ไม่สำเร็จ)
  // ต้องโผล่ในทุก branch context ไม่งั้น "ออเดอร์ไม่เข้า" แบบที่ Owner เจอ
  if (opts.branchId) q = q.or(`branch_id.eq.${opts.branchId},branch_id.is.null`)
  const { data, error, count } = await q
  if (error) { console.error('[getOrdersPaged] Error:', error); return { orders: [], total: 0 } }
  const orders = await hydrateOrderItems((data || []) as OrderForm[])
  return { orders, total: count ?? orders.length }
}

// Owner 2026-11-07: แท็บเดือน (ออเดอร์อดีต) — อ่านเฉพาะ 2 คอลัมน์เพื่อคำนวณเดือนที่มีออเดอร์
// (เรียงใหม่→เก่า · limit 5000 ล่าสุดเพียงพอสำหรับการเรียกดูย้อนหลังของร้าน)
export async function getOrderMonthKeys(limit = 5000): Promise<string[]> {
  const { data, error } = await supabase
    .from('orders')
    .select('scheduled_date, created_at')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) { console.error('[getOrderMonthKeys] Error:', error); return [] }
  return orderMonthKeys((data || []) as Array<{ scheduled_date?: string | null; created_at: string }>)
}

export async function getOrders(): Promise<OrderForm[]> {
  const { data, error } = await supabase.from('orders').select('*').order('created_at', { ascending: false })
  if (error) { console.error('[getOrders] Error:', error); return [] }
  return await hydrateOrderItems((data || []) as OrderForm[])
}

// W4-E-1 (D1): aggregated/filtered read helpers — replace full-table getOrders()
// fetches in analytics/admin paths. READ-ONLY; no business logic change.
export async function getOrdersAggregated(): Promise<{ total: number; totalRevenue: number }> {
  try {
    const { count, error } = await supabase
      .from('orders')
      .select('total_amount', { count: 'exact', head: true })
    if (error) { console.error('[getOrdersAggregated] count error:', error); return { total: 0, totalRevenue: 0 } }
    const total = count ?? 0
    let totalRevenue = 0
    const PAGE = 1000
    for (let from = 0; from < total; from += PAGE) {
      const { data, error: sumErr } = await supabase
        .from('orders')
        .select('total_amount')
        .range(from, from + PAGE - 1)
      if (sumErr) { console.error('[getOrdersAggregated] sum error:', sumErr); break }
      for (const r of (data || []) as any[]) totalRevenue += Number(r.total_amount || 0)
      if (!data || data.length < PAGE) break
    }
    return { total, totalRevenue }
  } catch (e) {
    console.error('[getOrdersAggregated] Error:', e)
    return { total: 0, totalRevenue: 0 }
  }
}

export async function getOrdersByStatuses(statuses: string[]): Promise<OrderForm[]> {
  if (!statuses || statuses.length === 0) return []
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .in('status', statuses)
    .order('created_at', { ascending: false })
  if (error) { console.error('[getOrdersByStatuses] Error:', error); return [] }
  return await hydrateOrderItems((data || []) as OrderForm[])
}

export async function getOrdersSince(opts: { sinceISO: string; columns?: string[] }): Promise<any[]> {
  const cols = opts.columns && opts.columns.length > 0 ? opts.columns.join(',') : '*'
  const { data, error } = await supabase
    .from('orders')
    .select(cols)
    .gte('created_at', opts.sinceISO)
    .order('created_at', { ascending: false })
  if (error) { console.error('[getOrdersSince] Error:', error); return [] }
  return (data || []) as any[]
}

// W4-E-1: getOrdersAdmin() removed — dead duplicate of getOrders() (0 callers, verified W4-E-1 audit).

export async function getOrdersByCustomer(customerId: string): Promise<OrderForm[]> {
  const { data, error } = await supabase.from('orders').select('*').eq('customer_id', customerId).order('created_at', { ascending: false })
  if (error) { console.error('[getOrdersByCustomer] Error:', error); return [] }
  return await hydrateOrderItems((data || []) as OrderForm[])
}

export async function getOrder(orderNumber: string): Promise<OrderForm | null> {
  // R232 (Owner live-test root cause): the exactly-one-row helper THROWS on
  // duplicate order_numbers (PGRST116 "multiple rows") — and it threw even
  // before the RPC in updateOrderStatus → POS confirm/print died in the first
  // line after create, order stayed pending, no kitchen job, nothing printed,
  // screen never cleared. Duplicate order_number rows exist in production
  // (random 3-digit suffix).
  // Fix: limit(1) + deterministic newest-first pick (created_at desc) — never
  // throw for duplicates; the transition RPC itself is order_number-keyed and
  // must still run. Real errors (network/RLS) still return null honestly.
  try {
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('order_number', orderNumber)
      .order('created_at', { ascending: false })
      .limit(1)
    if (error) {
      console.error('[getOrder] Error:', error)
      return null
    }
    const row = (data ?? [])[0] as OrderForm | undefined
    if (!row) return null
    const hydrated = await hydrateOrderItems([row])
    return hydrated[0]
  } catch (e) {
    console.error('[getOrder] threw:', e)
    return null
  }
}

// P0-4: createOrder per RPC (server-authoritative). Client sends ONLY input.
// NOTE (2026-09-19): payload keys MUST match the RPC parameter names exactly
// (p_* prefix) — PostgREST returns PGRST202 "no matches found" otherwise.
// WAVE 5A (migration 124): routed through the 19-arg wrapper
// `create_order_with_items_i` — p_client_submit_key gives DB-level double-submit
// protection (same key + same payload = replay of the ORIGINAL order, R3).

/** Thrown ONLY for the three 124 idempotency rejections (definite rollback —
 *  no order exists). Every other failure keeps the legacy `null` contract. */
export class OrderSubmitError extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.name = 'OrderSubmitError'
    this.code = code
  }
}

/**
 * Deterministic fingerprint of the args createOrder sends (client-side mirror
 * of 124 R1): the submit-key ring reuses a key only while this is unchanged.
 */
export function orderInputFingerprint(input: OrderInput): string {
  return payloadFingerprint({
    items: input.items.map((it) => ({ product_id: it.product_id, quantity: it.quantity, options: it.options ?? {}, special_request: it.special_request ?? '' })),
    round: input.delivery_round_id,
    method: input.delivery_method ?? 'self_delivery',
    address: input.delivery_address ?? '',
    lat: input.dropoff_latitude ?? null,
    lon: input.dropoff_longitude ?? null,
    name: input.customer_name,
    phone: input.customer_phone ?? '',
    payment: input.payment_method ?? 'promptpay_qr',
    special: input.special_instructions ?? '',
    promo: input.promotion_code ?? null,
    dist: input.distance_km ?? null,
    mode: input.order_mode ?? 'SAME_DAY',
    date: input.scheduled_date ?? null,
    branch: input.branch_id ?? null,
    channel: input.source_channel ?? null,
    extref: input.external_ref_id ?? null,
  })
}

/** Build the RPC payload shared by the delivery + pickup creation paths.
 *  Optional channel-attribution keys are included ONLY when actually set —
 *  the PWA payload stays byte-identical to the pre-129 contract. */
function buildCreatePayload(input: OrderInput) {
  return {
    p_items: input.items.map((it) => ({
      product_id: it.product_id,
      quantity: it.quantity,
      options: it.options ?? {},
      special_request: it.special_request ?? '',
    })),
    p_delivery_round_id: input.delivery_round_id,
    p_customer_name: input.customer_name,
    p_customer_phone: input.customer_phone ?? '',
    p_payment_method: input.payment_method ?? 'promptpay_qr',
    p_special_instructions: input.special_instructions ?? '',
    p_promotion_code: input.promotion_code ?? undefined,
    p_order_mode: input.order_mode ?? 'SAME_DAY',
    p_scheduled_date: input.scheduled_date ?? undefined,
    p_branch_id: input.branch_id ?? null,
    p_client_submit_key: input.client_submit_key ?? undefined,
    ...(input.source_channel ? { p_source_channel: input.source_channel } : {}),
    ...(input.external_ref_id ? { p_external_ref_id: input.external_ref_id } : {}),
  }
}

/** ผลลัพธ์แบบมีสาเหตุ — CheckoutPage ใช้ (Owner 2026-10-27: "ล้มเหลว" ต้องบอกเหตุจริง) */
export interface CreateOrderOutcome {
  result: OrderResult | null
  /** โค้ด ERR_* จาก server เมื่อ RPC ปฏิเสธ (null = ปัญหาเชื่อมต่อ/ไม่ทราบสาเหตุ) */
  errorCode: string | null
}

/** ดึงโค้ด ERR_* ออกจากข้อความ error ของ server (เช่น "ERR_CUTOFF_PASSED: ...") */
function extractServerErrorCode(message: unknown): string | null {
  const m = /ERR_[A-Z0-9_]+/.exec(String(message ?? ''))
  return m ? m[0] : null
}

export async function createOrderDetailed(input: OrderInput): Promise<CreateOrderOutcome> {
  // 127 pickup: dedicated canonical path (fee=0 + pickup_code server-side).
  if (input.delivery_method === 'pickup') {
    const { data, error } = await supabase.rpc('create_pickup_order_i', {
      ...buildCreatePayload(input),
      p_promotion_code: input.promotion_code ?? undefined,
    })
    if (error) {
      const idem = extractIdempotencyErrorCode(error)
      if (idem) throw new OrderSubmitError(idem)
      console.error('[createOrder:pickup] RPC error:', error)
      return { result: null, errorCode: extractServerErrorCode(error.message) }
    }
    void linkSocialHandoffAfterOrder()
    return { result: data as OrderResult, errorCode: null }
  }

  const payload = {
    ...buildCreatePayload(input),
    p_delivery_method: input.delivery_method ?? 'self_delivery',
    p_delivery_address: input.delivery_address ?? '',
    p_dropoff_latitude: input.dropoff_latitude,
    p_dropoff_longitude: input.dropoff_longitude,
    p_distance_km: input.distance_km ?? undefined,
  }
  const { data, error } = await supabase.rpc('create_order_with_items_i', payload)
  if (error) {
    // 124 idempotency rejections are DEFINITE (tx rolled back — no order) and
    // the caller must know which one (UI message / key-ring recovery) → throw.
    const idem = extractIdempotencyErrorCode(error)
    if (idem) throw new OrderSubmitError(idem)
    console.error('[createOrder] RPC error:', error)
    return { result: null, errorCode: extractServerErrorCode(error.message) }
  }
  void linkSocialHandoffAfterOrder()
    return { result: data as OrderResult, errorCode: null }
}

/** สัญญาเดิม (POS/legacy caller): คืน result หรือ null — ไม่เปิดเผยสาเหตุ */
export async function createOrder(input: OrderInput): Promise<OrderResult | null> {
  return (await createOrderDetailed(input)).result
}
// P0-6 (2026-09-18): order status changes go through the state machine RPC
// `transition_order_status` (allow-list validated server-side + trigger guard).
// Direct `orders.update({status})` from the client is no longer possible:
// RLS denies non-admin updates and the guard trigger rejects illegal jumps.
/**
 * R208 (migration 257): แอดมินบันทึกไรเดอร์นอกที่ร้านเรียกเองติดออเดอร์
 * (ผู้ให้บริการ/เลขงาน/ค่าจ้างจริงติด audit log) — ผ่าน RPC is_admin เท่านั้น
 * ห้าม direct orders.update (RLS/guard trigger บล็อก) เหมือน updateOrderStatus
 */
export async function recordExternalDispatch(input: {
  orderNumber: string
  providerName: string
  externalRefId?: string | null
  providerId?: string | null
  actualCost?: number | null
}): Promise<boolean> {
  const { error } = await supabase.rpc('record_external_dispatch', {
    p_order_number: input.orderNumber,
    p_provider_name: input.providerName,
    p_external_ref_id: input.externalRefId ?? null,
    p_provider_id: input.providerId ?? null,
    p_actual_cost: input.actualCost ?? null,
  })
  if (error) {
    console.error('[recordExternalDispatch] RPC error:', error)
    return false
  }
  return true
}

export async function updateOrderStatus(orderNumber: string, status: string): Promise<OrderForm | null> {
  // R232: best-effort pre-read for the audit log ONLY — a failed/thrown read must
  // never block the transition RPC itself (previously getOrder threw on duplicate
  // order_numbers and the whole confirm died before reaching the server).
  let oldOrder: OrderForm | null = null
  try { oldOrder = await getOrder(orderNumber) } catch { oldOrder = null }

  const { data, error } = await supabase.rpc('transition_order_status', {
    p_order_number: orderNumber,
    p_new_status: status,
  })

  if (error) {
    console.error('[updateOrderStatus] transition error:', error)
    return null
  }

  void data

  // Audit log for order status change
  if (oldOrder && status !== oldOrder.status) {
    const { writeAuditLog } = await import('@/lib/auditLog')
    writeAuditLog({
      action: 'order_status_change' as any,
      entity_type: 'order',
      entity_id: orderNumber,
      description: `[BMB] order #${orderNumber} status changed "${oldOrder.status}" -> "${status}"`,
      metadata: { fromStatus: oldOrder.status, toStatus: status }
    })
  }

  return await getOrder(orderNumber)
}

// P0-5 (2026-09-18): payment confirmations are server-authoritative.
// `confirmOfflinePayment` marks an order paid ONLY when the business rules are
// met (COD -> order delivered; PromptPay -> TXN submitted). No direct write.
// R21e cosmetic: delegate ไป canonical (paymentGateway) — เดิมมี wrapper ซ้ำ 2 ฉบับ
// เรียก RPC เดียวกัน → คง signature { success, error? } ไว้ให้ผู้เรียกเดิม (AdminOrders)
export async function confirmOfflinePayment(orderNumber: string): Promise<{ success: boolean; error?: string }> {
  const r = await confirmOfflinePaymentCanonical(orderNumber)
  if (!r.success) {
    console.error('[confirmOfflinePayment] RPC error:', r.error)
  }
  return { success: r.success, error: r.error }
}

// R10 (Owner 2026-10-27): แอดมินปฏิเสธสลิป/การชำระเงินด้วยมือ (สลิปไม่ถูก/เงินไม่เข้า) —
// server RPC admin_reject_payment (162): payment_status -> failed + audit log
export async function rejectOfflinePayment(orderNumber: string, reason: string): Promise<{ success: boolean; error?: string }> {
  const r = await supabase.rpc('admin_reject_payment', { p_order_number: orderNumber, p_reason: reason })
  if (r.error) {
    console.error('[rejectOfflinePayment] RPC error:', r.error)
    return { success: false, error: r.error.message }
  }
  return { success: true }
}

// REMOVED: markPaymentFailed (dead code - canonical failed path is webhook -> record_payment_result)

// ============================================
// ✅ Phase 3B (migration 025 §3): canonical atomic cancellation.
// Authz (owner pending-only inside the D-5 window; admin any non-delivered),
// capacity release + inventory restore + delivery-assignment cancel + audit all
// happen server-side in ONE transaction. Cancel ≠ refund — payment_status is
// untouched; a paid cancelled order is refunded later via the admin stripe-refund EF.
// ============================================
export interface CancelOrderResult {
  success: boolean
  idempotent?: boolean
  order_number?: string
  status?: string
  order_mode?: string
  previous_status?: string
  capacity_released?: boolean
  inventory_restored?: boolean
  note?: string
  error?: string
}

export async function cancelOrder(orderNumber: string, reason: string = ''): Promise<CancelOrderResult> {
  const r = await supabase.rpc('cancel_order', { p_order_number: orderNumber, p_reason: reason })
  if (r.error) {
    console.error('[cancelOrder] RPC error:', r.error)
    return { success: false, error: r.error.message }
  }
  const data = (r.data ?? {}) as Record<string, any>
  const result: CancelOrderResult = {
    success: data.ok !== false,
    idempotent: data.idempotent === true,
    order_number: data.order_number ?? orderNumber,
    status: data.status ?? 'cancelled',
    order_mode: data.order_mode,
    previous_status: data.previous_status,
    capacity_released: data.capacity_released === true,
    inventory_restored: data.inventory_restored === true,
    note: data.note,
  }
  // R87 (Owner 2026-11-08: "ยกเลิกแล้วให้แจ้งเตือนลูกค้าด้วย") — ทุกเส้นทางแคนเซิ่ล
  // (แอดมิน Manage Orders / ลูกค้า OrdersPage / OrderTrack) วิ่งผ่าน fn นี้ทั้งหมด →
  // หลังยกเลิกสำเร็จ = best-effort แจ้งลูกค้าเจ้าของออเดอร์ 1 ราย (idempotent ราย key)
  // แจ้งไม่ได้ = ไม่ทำให้การยกเลิกล้ม — log เฉย ๆ (การยกเลิกเกิดจริงแล้วที่ server)
  if (result.success) {
    try {
      const { data: row } = await supabase
        .from('orders')
        .select('customer_id')
        .eq('order_number', result.order_number!)
        .maybeSingle()
      if (row?.customer_id) {
        await emitNotification({
          key: `ord-${result.order_number}-cancelled`,
          customerId: row.customer_id,
          title: '🚫 ออเดอร์ถูกยกเลิก',
          body: `ออเดอร์ ${result.order_number} ถูกยกเลิก${reason ? ` · เหตุผล: ${reason}` : ''} — ดูรายละเอียดในหน้าออเดอร์ของคุณ`,
          category: 'Transactional',
          url: '/orders',
        })
      }
    } catch (e) {
      console.warn('[cancelOrder] customer notify skipped (cancel stands):', String((e as Error)?.message || e).slice(0, 120))
    }
  }
  return result
}

// W4-E-1 (D1): the orders-table getDashboardStats() duplicate was removed —
// it was a dead full-table read (0 callers; the canonical stats live in
// bmbAdminApi_users.getDashboardStats, now hardened with aggregated reads).

// ============================================
// C-6 (2026-09-19): server-side refund via Edge Function (admin-only).
// The EF verifies the caller is an admin, validates the order/intent, calls
// the provider Refund API, then persists the result (ledger idempotent).
// Omise cutover (handoff §5.2 step 6): the target EF is chosen by
// payment_intents.provider — omise-paid orders refund through `omise-refund`,
// everything else keeps `stripe-refund`.
// ============================================
export async function stripeRefundOrder(
  orderNumber: string,
  reason?: string,
): Promise<{ success: boolean; data?: any; error?: string }> {
  try {
    let fnName = 'stripe-refund'
    try {
      // R3 (D-08): provider lookup ต้องอ่านผ่าน RPC (ตาราง REVOKE'd) —
      // best-effort แต่ไม่เงียบ: log ชัดเมื่ออ่านไม่ได้ แล้ว fallback EF เดิม
      const { data: intents, error: readErr } = await supabase.rpc('get_payment_intents_for_orders', {
        p_order_numbers: [orderNumber],
      })
      if (readErr) {
        console.warn('[stripeRefundOrder] intent read failed (defaulting to stripe-refund):', readErr.message)
      } else if (Array.isArray(intents) && intents.some((i: any) => i?.provider === 'omise')) {
        fnName = 'omise-refund'
      }
    } catch (e) {
      console.warn('[stripeRefundOrder] provider lookup failed (defaulting to stripe-refund):', String(e).slice(0, 120))
    }
    const { data, error } = await supabase.functions.invoke(fnName, {
      body: { order_number: orderNumber, reason },
    })
    if (error || (data && data.error)) {
      return { success: false, error: (data && data.error) || error?.message || 'refund failed' }
    }
    return { success: true, data }
  } catch (e) {
    return { success: false, error: String(e).slice(0, 200) }
  }
}

// ============================================
// STEP 3B-2A — Operational visibility read helpers (Phase B/C)
// ============================================
// All three are READ-ONLY table reads protected by existing RLS:
//   - order_status_history → migration 040 policy `osh_admin_read` (is_admin only)
//   - delivery_assignments → migration 020 policy `assignments_auth_read`
//     (is_admin OR own-driver scope) — Admin Orders is admin-scoped
//   - audit_logs           → migration 018 admin read (AuditLogPage pattern)
// No new authority, no new RPC, no client-side mutation anywhere.

export interface OrderStatusHistoryRow {
  id: string
  order_number: string
  from_status: string | null
  to_status: string
  changed_at: string
  actor_type: string
  actor_id: string | null
  reason: string | null
  metadata: Record<string, any>
}

/** Authoritative lifecycle trace for one order (oldest→newest). Admin-only per RLS. */
export async function getOrderStatusHistory(orderNumber: string): Promise<OrderStatusHistoryRow[]> {
  try {
    const { data, error } = await supabase
      .from('order_status_history')
      .select('*')
      .eq('order_number', orderNumber)
      .order('changed_at', { ascending: true })
    if (error) { console.error('[getOrderStatusHistory] Error:', error); return [] }
    return (data || []) as OrderStatusHistoryRow[]
  } catch (e) {
    console.warn('[getOrderStatusHistory] unavailable:', String(e).slice(0, 120))
    return []
  }
}

export interface DeliveryAssignmentLiteRow {
  id: string
  order_number: string
  driver_id: string
  status: string
  assigned_at: string | null
  accepted_at: string | null
  picked_up_at: string | null
  in_transit_at: string | null
  delivered_at: string | null
  cancelled_at: string | null
  proof_of_delivery_path?: string | null
  pod_captured_at?: string | null
  decline_reason?: string | null
  cancel_reason?: string | null
}

/** Assignment rows for a page of orders (020 lifecycle) — admin/driver RLS scoped. */
export async function getDeliveryAssignmentsFor(orderNumbers: string[]): Promise<DeliveryAssignmentLiteRow[]> {
  if (!orderNumbers || orderNumbers.length === 0) return []
  try {
    const { data, error } = await supabase
      .from('delivery_assignments')
      .select('*')
      .in('order_number', orderNumbers)
    if (error) { console.error('[getDeliveryAssignmentsFor] Error:', error); return [] }
    return (data || []) as DeliveryAssignmentLiteRow[]
  } catch (e) {
    console.warn('[getDeliveryAssignmentsFor] unavailable:', String(e).slice(0, 120))
    return []
  }
}

/** Generic audit-log read for one order (entity_type='order', entity_id=order_number). */
export async function getOrderAuditTrail(orderNumber: string, limit = 25): Promise<Record<string, any>[]> {
  try {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .eq('entity_type', 'order')
      .eq('entity_id', orderNumber)
      .order('created_at', { ascending: false })
      .limit(limit)
    if (error) { console.error('[getOrderAuditTrail] Error:', error); return [] }
    return (data || []) as Record<string, any>[]
  } catch (e) {
    console.warn('[getOrderAuditTrail] unavailable:', String(e).slice(0, 120))
    return []
  }
}

// ============================================
// STEP 3B-2B — Pre-order queue round reads (Phase B)
// ============================================
// READ-ONLY read of `delivery_rounds` — the canonical capacity/cutoff source of
// truth (migration 017/024/025/038). RLS: `delivery_rounds_public_read`
// (anon+authenticated SELECT). DISPLAY ONLY: the client never enforces
// cutoff/capacity — the server RPCs (025/038) remain the authority.

export async function getRoundsByIds(roundIds: string[]): Promise<Record<string, any>[]> {
  if (!roundIds || roundIds.length === 0) return []
  try {
    const { data, error } = await supabase
      .from('delivery_rounds')
      .select('*')
      .in('id', roundIds)
    if (error) { console.error('[getRoundsByIds] Error:', error); return [] }
    return (data || []) as Record<string, any>[]
  } catch (e) {
    console.warn('[getRoundsByIds] unavailable:', String(e).slice(0, 120))
    return []
  }
}



