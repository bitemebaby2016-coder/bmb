import { useState, useEffect, useCallback, useRef } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { useNotificationStore } from '@/store/notificationStore'
// R51: แชตออเดอร์ (component เดียวกับลูกค้า/แอดมิน — เขียนผ่าน RPC m182 เท่านั้น)
import { OrderChatPanel } from '@/components/messages/OrderChatPanel'
import { showToast } from '@/components/ui/ToastContainer'
import {
  getOrdersPaged, updateOrderStatus, confirmOfflinePayment, rejectOfflinePayment, stripeRefundOrder, cancelOrder,
  getDeliveryAssignmentsFor, getOrderStatusHistory, getOrderAuditTrail, getRoundsByIds, getOrder,
  getOrderMonthKeys,
} from '@/lib/bmbAdminApi_orders'
// R21 (Owner 2026-10-29): พิมพ์ใบสั่งอาหารเข้าครัว/ใบเสร็จจากเทมเพลตเดิมของระบบ
import {
  loadPrinterSettings, runAutoPrint, printOrderTicket, describePrinterTarget, buildPrintOrderData,
  resolveStickerShift, beginStickerPrintJob, finishStickerPrintJob, settleDeferredKitchenJobs, fetchStickerJobStatuses,
  stickerStatusBadge, isStickerOutstanding, stickerQueueState,
  type PrintJobType, type PrintJobStatus,
} from '@/lib/printService'
// R31: คิวสติกเกอร์ Bluetooth อัตโนมัติ (1 ดวง/ชิ้น ต่อคิว) + แปล error ไทย
import { stickerRollForOrder, printStickerRoll, describeStickerRollError } from '@/lib/stickerQueue'
import { niimbotSupported, niimbotWarmConnection } from '@/lib/niimbotBt'
import type { DeliveryAssignmentLiteRow } from '@/lib/bmbAdminApi_orders'
import { getProductsAdmin } from '@/lib/bmbAdminApi_products'
import { summarizeOrderProfit, formatBaht, formatPct, type CostInput } from '@/lib/marginCalc'
import { detectNewPendingOrders, playKitchenChime } from '@/lib/kitchenAlert'
import { addOnLinesFromChoices } from '@/lib/addonDisplay'
import {
  orderModeBadge, paymentStateBadge, deliveryStateBadge, fulfillmentBadge,
  isCancellable,
} from '@/lib/adminOrderDisplay'
// Owner 2026-11-07: date scope — "ทุกโหมด = วันปัจจุบันเท่านั้น" + แท็บเดือน (อดีต) แถวเดียวกับ mode chips
import { dateScopeForToday, dateScopeForMonth, monthChipLabel } from '@/lib/orderDateScope'
import {
  groupPreOrders, roundCapacityState, roundCutoffState, isPaymentException,
} from '@/lib/preOrderQueue'
import type { RoundLite } from '@/lib/preOrderQueue'
import type { OrderForm } from '@/lib/bmbAdminApi_orders'
import type { Product } from '@/types'
import { useAdminTenantContextStore } from '@/lib/adminTenantContext'
import { getPaymentIntentsFor, getPaymentExceptionOrders, describePaymentConfirmError, paymentConfirmability, type PaymentIntentLite } from '@/lib/paymentExceptions'
import { SlipReviewPanel } from '@/components/admin/SlipReviewPanel'
import { SlipThumb } from '@/components/admin/SlipThumb'

const PAGE_SIZE = 25

// R185: ป้ายสถานะสติกเกอร์ + เกณฑ์ "ค้างพิมพ์" ย้ายไปแหล่งเดียวที่ printService
// (stickerStatusBadge / isStickerOutstanding) — ไฟล์นี้แค่ import มาใช้

const STATUS_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready_for_dispatch', label: 'Ready to dispatch' },
  { key: 'dispatched', label: 'Dispatched' },
  { key: 'in_transit', label: 'In transit' },
  { key: 'arrived', label: 'Arrived' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'failed', label: 'Failed' },
] as const

// STEP 3B-2A: operational status → notification event (in-app surface only —
// SMS/email/push/LINE/pg_cron remain FROZEN per Owner decision 3).
// M4 (2026-10-22): ปุ่มสั่งงานไม่กระจัดอีกต่อไป — เหตุการณ์ notification ของ
// แต่ละ transition ถูกยิงจากหน้าที่เป็นเจ้าของปุ่มนั้น (AdminOrders=ยืนยันออเดอร์
// · AdminKitchen=สายครัว · DeliveryManagement=สายส่ง)

export function AdminOrders() {
  const [orders, setOrders] = useState<OrderForm[]>([])
  // STEP 3B-2A: SAME_DAY / PRE_ORDER is a server-side filter (Phase D display only —
  // the pre-order queue/cutoff/capacity workflow itself belongs to 3B-2B).
  // Phase 4 (RC-6): preset จาก URL (?mode=PRE_ORDER|SAME_DAY) — redirect ของหน้าแยก
  // bookmark เก่า (/admin/pre-orders) ชี้มานี่ → ยังเห็นเฉพาะ PRE_ORDER โดยไม่ต้องมีหน้าแยก
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  // R66-D: preset ?status= — dynamic link จาก Web POS (คิวส่งมอบ/ออเดอร์ล่าสุด)
  // เปิดหน้าออเดอร์ตรงสถานะที่กดมาทันที (ค่าที่ไม่อยู่ใน STATUS_FILTERS = 'all')
  const [filterStatus, setFilterStatus] = useState(() => {
    const s = searchParams.get('status')
    return s && STATUS_FILTERS.some((f) => f.key === s) ? s : 'all'
  })
  const [filterMode, setFilterMode] = useState<'all' | 'SAME_DAY' | 'PRE_ORDER'>(() => {
    const p = searchParams.get('mode')
    return p === 'SAME_DAY' || p === 'PRE_ORDER' ? p : 'all'
  })
  // R232: exact order-number search — preset ?q= from POS deep-link ("รายการนี้")
  const [orderQuery, setOrderQuery] = useState(() => (searchParams.get('q') ?? '').trim())
  // Owner 2026-11-07: date scope — default "วันนี้เท่านั้น" (ทุกโหมด) + แท็บเดือนสำหรับออเดอร์อดีต
  // (กดแท็บเดือนที่ active อยู่ซ้ำ = กลับ "วันนี้" · ใช้ร่วมกับ status/mode filter ได้ทุกชุด)
  const [scope, setScope] = useState<{ kind: 'today' } | { kind: 'month'; month: string }>({ kind: 'today' })
  const [monthKeys, setMonthKeys] = useState<string[]>([])
  const [productById, setProductById] = useState<Record<string, Product>>({})
  // W4-A: server-side pagination — avoids loading the full orders table on every visit.
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [loadError, setLoadError] = useState('')
  // STEP 3B-2A Phase B: delivery-assignment state per order (migration 020 rows, RLS admin).
  const [assignmentByOrder, setAssignmentByOrder] = useState<Record<string, DeliveryAssignmentLiteRow>>({})
  // A2+M5 (2026-10-22): payment_intents ของทุกออเดอร์ในหน้านี้ — query ครั้งเดียวต่อ
  // หน้า (getPaymentIntentsFor = เส้นอ่านเดียวผ่าน paymentGateway) แล้วส่งเป็น props
  // เข้า SlipThumb/SlipReviewPanel (เลิก self-fetch ซ้ำทีละออเดอร์)
  const [intentsByOrder, setIntentsByOrder] = useState<Record<string, PaymentIntentLite[]>>({})
  // R74: สถานะงานสติกเกอร์ (print_jobs job_type='sticker') ต่อออเดอร์ — โชว์ป้ายในหน้าสรุป
  const [stickerStatusByOrder, setStickerStatusByOrder] = useState<Record<string, PrintJobStatus>>({})
  // R185: ตัวกรอง "ค้างพิมพ์สติกเกอร์" (กันหลงออเดอร์) + ออเดอร์ที่กำลังพิมพ์สติกเกอร์อยู่ (กันกดซ้ำ)
  const [stickerOnlyPending, setStickerOnlyPending] = useState(false)
  const [printingStickerFor, setPrintingStickerFor] = useState<string | null>(null)
  // R21 (Owner ask #3): ประตูตรวจสลิปก่อนรับออเดอร์ — เงินโอนค้างตรวจ → ต้องดูรูป
  // + ยืนยัน (confirm_offline_payment ตัวเดิม) ก่อน/พร้อมกด "รับออเดอร์"
  const [slipGate, setSlipGate] = useState<string | null>(null)
  // R3 (D-08): ถ้าอ่าน payment_intents ไม่ได้ ต้องแสดง banner ชัด — ห้ามเงียบจน
  // แอดมินคิดว่า "ไม่มีสลิป" (ต้นเหตุ D-08 เดิมคือ read โดน REVOKE แล้วคืน [])
  const [paymentReadError, setPaymentReadError] = useState('')
  // D-04 (R1.2, 2026-10-23): แผงตรวจสลิป = "ทุกออเดอร์ที่รอตรวจ" ไม่ผูกหน้า/ตัวกรอง/สาขา
  // (เดิมใช้ filteredOrders ของหน้า → ออเดอร์ที่อยู่คนละหน้า/ถูก filter/branch บัง
  //  ไม่โผล่ในแผงเลย = ที่ Owner เจอ "สลิปตรวจไม่ได้")
  const [reviewOrders, setReviewOrders] = useState<OrderForm[]>([])
  // STEP 3B-2B: delivery_rounds rows (canonical capacity/cutoff source of truth) for the
  // PRE_ORDER queue header — DISPLAY ONLY; server RPCs (025/038) enforce the rules.
  const [roundsById, setRoundsById] = useState<Record<string, RoundLite>>({})
  // Phase C inspection: lazily-loaded lifecycle trace + audit trail per expanded order.
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null)
  const [inspect, setInspect] = useState<{ history: any[]; audit: any[]; loading: boolean }>({ history: [], audit: [], loading: false })
  // [Task 3 · T3-a] สำเนา orders ล่าสุดไว้ใน ref — ใช้เทียบหา "ออเดอร์เข้าใหม่"
  // (loadOrders เป็น useCallback ที่ไม่ depend `orders` — closure จะค้างค่าเก่าถ้าไม่มี ref)
  const ordersRef = useRef<OrderForm[]>([])
  const chimeBaselineRef = useRef(false)
  // R215: ธง "ยังติดตั้งอยู่" — ปิดตอน unmount (loadOrders chain ยาว ต้องไม่ setState หลังถอดออก)
  const aliveRef = useRef(true)
  useEffect(() => {
    aliveRef.current = true
    return () => { aliveRef.current = false }
  }, [])

  const loadOrders = useCallback(async (p: number = page, status: string = filterStatus, mode: 'all' | 'SAME_DAY' | 'PRE_ORDER' = filterMode) => {
    setLoadError('')
    // R215: setState หลัง await เมื่อคอมโพเนนต์ถูกถอดออกแล้ว คืน unhandled rejection
    // (vitest จับ "window is not defined" ตอนเทสรื้อ env ก่อน chain ยาวจบ — ทำ summary มี error)
    // → ทุก setState ท้าย chain เช็คสิทธิ์อัปเดตก่อนเสมอ (พฤติกรรม UI ไม่เปลี่ยน)
    const isAlive = () => aliveRef.current
    // Owner 2026-11-07: date scope — "วันนี้" (default) หรือเดือนที่กดจากแท็บ (union สองเงื่อนไข
    // scheduled/created ในชั้น API · ห้ามซ่อนออเดอร์จริง) + แท็บเดือน refresh ทุกโหลด
    const dateScope = scope.kind === 'today' ? dateScopeForToday() : dateScopeForMonth(scope.month)
    const monthKeys = await getOrderMonthKeys()
    if (isAlive()) setMonthKeys(monthKeys)
    const res = await getOrdersPaged({
      page: p,
      pageSize: PAGE_SIZE,
      status: status === 'all' ? undefined : status,
      // RC-1 / Phase 3: mode filter ต้องเป็น server-side — ส่ง `orderMode` เข้า query จริง
      // (bmbAdminApi_orders.ts:147 ทำ .eq('order_mode', ...) อยู่แล้ว) — 'all' = ไม่กรอง
      orderMode: mode === 'all' ? undefined : mode,
      dateScope,
      // R232: exact number search (server eq; bypasses date scope in API layer)
      orderNumber: orderQuery.trim() || undefined,
      
      // TEN-07: filter by active admin branch context\n      branchId: useAdminTenantContextStore.getState().activeBranchId || undefined,
    })
    // [Task 3 · T3-a] เสียงเตือนออเดอร์เข้า — เทียบกับหน้าก่อนหน้าจริงผ่าน ref
    // (โหลดแรกของหน้า = baseline เงียบ ไม่ตีกระดิ่งกับของค้างเก่าทั้งหน้า)
    const prevOrders = ordersRef.current
    const freshPending = chimeBaselineRef.current ? detectNewPendingOrders(prevOrders, res.orders) : []
    chimeBaselineRef.current = true
    ordersRef.current = res.orders
    if (freshPending.length > 0) playKitchenChime()
    if (isAlive()) {
      setOrders(res.orders)
      setTotal(res.total)
    }
    const numbers = res.orders.map((o) => o.order_number)
    const assignments = await getDeliveryAssignmentsFor(numbers)
    const amap: Record<string, DeliveryAssignmentLiteRow> = {}
    for (const a of assignments) amap[a.order_number] = a
    if (isAlive()) setAssignmentByOrder(amap)
    // A2+M5: intents ของทุกออเดอร์ในหน้า — query เดียว (batch) แล้ว map ตาม order_number
    // R3 (D-08): อ่านไม่ได้ = log + banner ชัด (ไม่เงียบ) — ส่วน orders โหลดต่อได้ตามปกติ
    const imap: Record<string, PaymentIntentLite[]> = {}
    let payReadErr = ''
    try {
      const intents = await getPaymentIntentsFor(numbers)
      for (const it of intents) {
        ;(imap[it.order_number] ||= []).push(it)
      }
    } catch (e) {
      payReadErr = String((e as Error)?.message || e)
      console.error('[AdminOrders] payment intents read failed:', payReadErr)
    }
    if (isAlive()) setIntentsByOrder(imap)
    // D-04: แผงตรวจสลิปโหลดรายการ "รอตรวจ" เองต่างหากจากตัวกรองหน้า/สาขา —
    // payment_status='pending' ทั้งหมด (getPaymentExceptionOrders = read-only,
    // RLS admin scope) แล้วเติม intents ของชุดนี้เข้า map เดิม (ยังเป็น
    // query เดียวต่อหน้า — แยกเป็นครั้งที่สองเฉพาะเมื่อมีรายการใหม่ให้ตรวจ)
    // D1 (RT-3.4 · 2026-11-08): ตัดออเดอร์ status='cancelled' ออก — สถานะปิด
    // กระทำอะไรไม่ได้จริง (ปฏิเสธสลิป = guard 162 `ERR_ORDER_CLOSED` ·
    // ยืนยันชำระ = ไม่มีผลกับออเดอร์ยกเลิก) แต่ payment_status ยังค้าง 'pending'
    // → เคยโผล่แผงถาวร + กดปุ่มแล้ว error โดน guard · delivered คงอยู่ (COD
    // ยืนยันเงินสดต้องผ่านแผงนี้)
    const review = (await getPaymentExceptionOrders()).filter(
      (o) => o.payment_status === 'pending' && o.status !== 'cancelled',
    )
    if (isAlive()) setReviewOrders(review)
    const reviewNumbers = review.map((o) => o.order_number).filter((n) => !imap[n])
    if (reviewNumbers.length > 0) {
      try {
        const more = await getPaymentIntentsFor(reviewNumbers)
        for (const it of more) {
          ;(imap[it.order_number] ||= []).push(it)
        }
        if (isAlive()) setIntentsByOrder({ ...imap })
      } catch (e) {
        payReadErr = payReadErr || String((e as Error)?.message || e)
        console.error('[AdminOrders] payment intents (review set) read failed:', payReadErr)
      }
    }
    if (isAlive()) {
      setPaymentReadError(
        payReadErr
          ? `โหลดข้อมูลการชำระเงิน/สลิปไม่สำเร็จ: ${payReadErr} — หลักฐานอาจไม่แสดงในแผงตรวจสลิป`
          : '',
      )
    }
    // 3B-2B: rounds for the current page (queue headers read the DB source of truth)
    const roundIds = Array.from(new Set(res.orders.map((o) => o.delivery_round_id).filter(Boolean))) as string[]
    const rounds = await getRoundsByIds(roundIds)
    const rmap: Record<string, RoundLite> = {}
    for (const r of rounds) rmap[(r as any).id] = r as RoundLite
    if (isAlive()) setRoundsById(rmap)
    const products = await getProductsAdmin()
    const map: Record<string, Product> = {}
    for (const p of products || []) map[p.id] = p
    if (isAlive()) setProductById(map)
    // R74: สถานะสติกเกอร์ของทุกออเดอร์ในหน้า (batch เดียว) — โชว์ป้าย "พิมพ์แล้ว/ยังไม่พิมพ์/ล้มเหลว"
    const stickerStatus = await fetchStickerJobStatuses(numbers)
    if (isAlive()) setStickerStatusByOrder(stickerStatus)
  }, [page, filterStatus, filterMode, scope, orderQuery])

  useEffect(() => {
    loadOrders()
    // R3 (D-07): refresh ทันทีที่กลับเข้าหน้า (ไม่ใช้ realtime — polling/focus เท่านั้น)
    const onFocus = () => { if (!document.hidden) void loadOrders() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [loadOrders])

  function changeFilter(status: string) {
    setFilterStatus(status)
    setPage(0)
  }
  function changeMode(mode: 'all' | 'SAME_DAY' | 'PRE_ORDER') {
    setFilterMode(mode)
    setPage(0)
  }
  // Owner 2026-11-07: เลือกสโคปวัน/เดือน — กดแท็บเดือนที่ active อยู่ซ้ำ = กลับ "วันนี้"
  function changeScope(next: { kind: 'today' } | { kind: 'month'; month: string }) {
    if (next.kind === 'month' && scope.kind === 'month' && scope.month === next.month) {
      setScope({ kind: 'today' })
    } else {
      setScope(next)
    }
    setPage(0)
  }
  function changePage(p: number) {
    setPage(p)
  }
  // R232: ค้นหาเลขออเดอร์เป๊ะ ๆ (ข้ามตัวกรองวันที่/หน้า — ออเดอร์จริงห้ามหายเพราะช่วงวันที่)
  function changeOrderQuery(v: string) {
    setOrderQuery(v)
    setPage(0)
  }

  // M4 (2026-10-22): "รับออเดอร์" (pending→confirmed) = ปุ่มสั่งงานเดียวที่เหลือ
  // ของหน้านี้ (การจัดการออเดอร์) — สายครัวอยู่ที่ AdminKitchen · สายส่งอยู่ที่
  // Dispatch Center (DeliveryManagement) · ปุ่มเดียวกันห้ามมีสองที่
  async function handleAcceptOrder(orderNumber: string) {
    // R21 (Owner ask #3): เงินโอนค้างตรวจสลิป → บังคับผ่าน "ประตูตรวจสลิป" ก่อน
    // (reuse ระบบเดิมทั้งหมด: SlipThumb โชว์รูปจริง + confirm_offline_payment ตัวเดิม)
    const row = orders.find((o) => o.order_number === orderNumber)
    const evidence = intentsByOrder[orderNumber] || []
    if (row?.payment_status === 'pending' && evidence.some((i) => i.slip_path)) {
      setSlipGate(orderNumber)
      return
    }
    // R187: วอร์มการเชื่อมต่อเครื่องพิมพ์ "ตอนนี้" ขณะ gesture ยังสด — หน้าต่างเลือก B1 Pro
    // เด้งในจังหวะคลิกนี้ครั้งเดียว งานพิมพ์อัตโนมัติภายหลังใช้การเชื่อมต่อเดิมเงียบ ๆ
    // (เดิม: เชื่อมตอนพิมพ์หลัง await หลายชั้น gesture หมดอายุ → พังทุกครั้ง)
    void niimbotWarmConnection()
    await acceptOrderCore(orderNumber)
  }

  // ขั้นตอน "รับออเดอร์จริง" (ต่อจากประตูตรวจสลิป หรือออเดอร์ที่ไม่มีสลิปค้างตรวจ)
  async function acceptOrderCore(orderNumber: string) {
    const updated = await updateOrderStatus(orderNumber, 'confirmed')
    loadOrders()
    if (!updated) {
      showToast('ยืนยันออเดอร์ไม่สำเร็จ (state machine rule)', 'error')
      return
    }
    useNotificationStore.getState().triggerEvent('order_confirmed', { orderNumber })
    showToast('ยืนยันออเดอร์แล้ว (pending → confirmed)', 'success')
    // R238 (Owner 2026-12-27 "ออกมาสองดวง" + ขยายศูนย์ออเดอร์): รับออเดอร์เหลือ
    // ทางพิมพ์กระดาษเดียว = สติกเกอร์ Bluetooth — ใบครัวไม่ยิงซ้ำ (defer) แล้วปิด
    // printed หลังสติกเกอร์สำเร็จ · โหลด settings ครั้งเดียวส่งต่อให้ทั้งสองรอบ
    // (กันอ่านคนละค่าจน defer ผิดฝั่ง) · fire-and-forget เหมือนเดิม
    void (async () => {
      const settings = await loadPrinterSettings().catch(() => null)
      const stickerWillPrint = settings?.autoPrintStickers === true && niimbotSupported()
      const kitchenResults = settings
        ? await autoPrintKitchenTicket(orderNumber, settings, stickerWillPrint)
        : []
      const deferredKitchenJobIds = stickerWillPrint ? kitchenResults.map((r) => r.jobId) : []
      await autoPrintStickerRoll(orderNumber, settings, deferredKitchenJobIds, stickerWillPrint)
    })()
    // [Task 3 · T3-a] เสียงเตือนพร้อมใบสั่งครัว — อยู่ในจังหวะ click (user gesture)
    // จึงไม่ติดนโยบาย autoplay ของเบราว์เซอร์
    playKitchenChime()
  }

  // R21 (Owner ask #3): กด "ยืนยันสลิป & รับออเดอร์" ในประตู — ยืนยันเงินด้วย
  // canonical RPC ตัวเดิม (confirm_offline_payment) ก่อน แล้วค่อยรับออเดอร์
  async function handleSlipGateConfirm(orderNumber: string) {
    // R187: วอร์มเครื่องพิมพ์ในจังหวะคลิกนี้เลย (ก่อน await ยืนยันเงิน) — เหตุผลเดียวกับ handleAcceptOrder
    void niimbotWarmConnection()
    setSlipGate(null)
    await handleConfirmPayment(orderNumber)
    await acceptOrderCore(orderNumber)
  }

  // R21 (Owner 2026-10-29) — พิมพ์อัตโนมัติหลัง "รับออเดอร์": ใช้ buildKitchenTicketHtml
  // (เทมเพลตที่มีอยู่แล้ว) + สถานะ autoPrintKitchen + เครื่องพิมพ์ที่ผูกไว้ในตั้งค่า
  // R23 (2026-10-30): แก้ auto-print ไม่ทำงาน — frame ถูกลบก่อน print() เสร็จ → ยิง print แล้วค่อยลบ
  async function autoPrintKitchenTicket(
    orderNumber: string,
    // R238: settings โหลดจาก acceptOrderCore ครั้งเดียว (กันสองรอบอ่านคนละค่า)
    settings: Awaited<ReturnType<typeof loadPrinterSettings>>,
    // R238: true = สติกเกอร์ Bluetooth จะพิมพ์ต่อทันที → ใบครัว defer ไม่ยิงกระดาษซ้ำ
    deferKitchenToSticker = false,
  ): Promise<Array<{ jobId: string; status: PrintJobStatus }>> {
    try {
      // R44: ห้ามข้ามเงียบ — บอกทุกครั้งที่ใบสั่งครัวไม่ถูกยิงอัตโนมัติ
      if (!settings.autoPrintKitchen) {
        showToast('ข้ามพิมพ์ใบสั่งครัวอัตโนมัติ: สวิตช์ Auto-Print ใบสั่งครัวปิดอยู่ — เปิดได้ที่ ตั้งค่า → เครื่องพิมพ์', 'warning')
        return []
      }
      const full = await getOrder(orderNumber)
      if (!full) {
        showToast('ข้ามพิมพ์ใบสั่งครัว: โหลดออเดอร์ไม่สำเร็จ — กดพิมพ์เองจากแถบออเดอร์ได้', 'warning')
        return []
      }
      const target = describePrinterTarget(settings, 'kitchen')
      const results = await runAutoPrint(buildPrintOrderData(full), 'kitchen_ticket', settings, { deferKitchenToSticker })
      if (results.length > 0 && !deferKitchenToSticker) {
        const failed = results.filter((r) => r.status === 'failed')
        if (failed.length > 0) {
          showToast(`พิมพ์ใบสั่งครัวไม่สำเร็จ — ตรวจเครื่องพิมพ์แล้วกดพิมพ์ใหม่`, 'warning')
        } else {
          showToast(`ส่งใบสั่งครัวไปที่ "${target}" แล้ว (สถานะ sent ยังไม่ยืนยันว่ากระดาษออกจริง)`, 'info')
        }
      }
      return results
    } catch (e) {
      console.warn('[AdminOrders] auto-print failed (order unaffected):', e)
      return []
    }
  }

  // R185: รีเฟรชป้ายสถานะสติกเกอร์ของออเดอร์เดียวทันทีหลังพิมพ์ (ไม่ต้องรอโหลดหน้าใหม่/โฟกัสหน้าต่าง)
  // อ่านไม่ได้/ไม่มีงาน = คงป้ายเดิมไว้ (โหลดหน้าใหม่จะตรงเอง) — ห้ามเคลียร์ป้ายที่ถูกต้องทิ้งเงียบ ๆ
  async function refreshStickerStatus(orderNumber: string) {
    const m = await fetchStickerJobStatuses([orderNumber])
    const fresh = m[orderNumber]
    if (!fresh) return
    setStickerStatusByOrder((prev) => (prev[orderNumber] === fresh ? prev : { ...prev, [orderNumber]: fresh }))
  }

  // R31 (Owner 2026-10-30): คิวสติกเกอร์ Bluetooth อัตโนมัติหลังรับออเดอร์ — 1 ดวง/ชิ้น ต่อกันหลายใบ
  // (เว็บ/โซเชียล/ข้อความ = orders กลางอยู่แล้ว → getOrder ตัวเดิม cover ทุกช่องทาง · fire-and-forget)
  async function autoPrintStickerRoll(
    orderNumber: string,
    // R238: settings ชุดเดียวกับรอบใบครัว (null = โหลดไม่สำเร็จทั้งก้อน → ห้ามเดาว่าจะพิมพ์)
    preloadedSettings: Awaited<ReturnType<typeof loadPrinterSettings>> | null = null,
    // R238: งานใบครัวที่ถูกเลื่อนไว้ (defer) — ปิด printed/failed หลังรอบนี้จบ
    deferredKitchenJobIds: string[] = [],
    // R238: true = รอบนี้คือทางพิมพ์กระดาษเดียวจริง (ใบครัว deferred ถูก settle ที่นี่)
    stickerWillPrint = false,
  ) {
    let stickerJobId: string | null = null
    try {
      const settings = preloadedSettings ?? (await loadPrinterSettings().catch(() => null))
      if (!settings) {
        showToast('ข้ามพิมพ์สติกเกอร์อัตโนมัติ: โหลดค่าตั้งค่าเครื่องพิมพ์ไม่สำเร็จ — กดพิมพ์เองจากแถบออเดอร์ได้', 'warning')
        return
      }
      // R44 (Owner 2026-11-01: "ปริ้นอัตโนมัติหายไป"): ห้ามข้ามเงียบ — ทุกจุดที่ไม่พิมพ์ต้องบอกสาเหตุ
      if (!settings.autoPrintStickers) {
        showToast('ข้ามพิมพ์สติกเกอร์อัตโนมัติ: สวิตช์ Auto-Print ปิดอยู่ — เปิดได้ที่ ตั้งค่า → เครื่องพิมพ์ หรือกด “พิมพ์สติกเกอร์” ที่การ์ดออเดอร์', 'warning')
        return
      }
      if (!niimbotSupported()) {
        showToast('ข้ามพิมพ์สติกเกอร์อัตโนมัติ: เบราว์เซอร์นี้ไม่รองรับ Web Bluetooth — เปิดหน้าแอดมินด้วย Chrome/Edge (https)', 'warning')
        return
      }
      const full = await getOrder(orderNumber)
      if (!full) {
        showToast('ข้ามพิมพ์สติกเกอร์อัตโนมัติ: โหลดออเดอร์ไม่สำเร็จ — กดพิมพ์เองจากแถบออเดอร์ได้', 'warning')
        return
      }
      // R74: จับคู่สถานะรอบจัดส่งจาก delivery_round → round_key (morning/midday/evening)
      const shift = await resolveStickerShift(full.delivery_round_id)
      const payload = buildPrintOrderData({ ...full, delivery_shift: shift })
      const roll = stickerRollForOrder(payload)
      // R185: เปิดรอบพิมพ์แบบรู้ state machine (failed→requested→sent · acknowledged ข้าม sent · printed แล้วข้ามอัตโนมัติ)
      const begun = await beginStickerPrintJob(orderNumber)
      if (begun.alreadyPrinted) {
        showToast('ออเดอร์นี้พิมพ์สติกเกอร์ไปแล้ว — ข้ามพิมพ์อัตโนมัติ (พิมพ์ซ้ำได้จากปุ่มที่การ์ดออเดอร์)', 'info')
        // R238: สติกเกอร์เคยพิมพ์แล้ว = กระดาษออกแล้วจริง ปิดงานครัวที่เลื่อนไว้ให้จบวงจร
        if (stickerWillPrint) await settleDeferredKitchenJobs(deferredKitchenJobIds, true)
        return
      }
      stickerJobId = begun.jobId
      showToast(`กำลังพิมพ์สติกเกอร์ 1 ใบ (Bluetooth ต่อคิว)…`, 'info')
      // R33: ชดเชยฟีด + R34: ความสูงหน้าจริง จากหน้าตั้งค่า (default 0 / 709) — ทุกใบเลื่อนเท่ากัน
      // R51: density (1-5 · default 3) จากหน้าตั้งค่าเดียวกัน — "ดังแต่ไม่ออก" = แอดมินเพิ่มได้เอง
      // R234: ส่ง settings ทั้งก้อน (รวม stickerTemplateMode ค้างค่า) ให้คิวเคารพเทมเพลตที่เลือก
      await printStickerRoll(roll, { offsetY: settings.stickerOffsetYPx ?? 0, faceH: settings.stickerFaceHPx ?? 709, density: settings.stickerDensity ?? 3, printerSettings: settings })
      await finishStickerPrintJob(stickerJobId, true)
      // R238: สติกเกอร์สำเร็จ = ใบครัวใบเดียวกันสำเร็จ — ปิดงานครัวที่เลื่อนไว้เป็น printed
      if (stickerWillPrint) await settleDeferredKitchenJobs(deferredKitchenJobIds, true)
      showToast(`✅ สติกเกอร์ 1 ใบ — เครื่องยืนยันครบแล้ว`, 'success')
    } catch (e) {
      console.warn('[AdminOrders] auto sticker roll failed (order unaffected):', e)
      await finishStickerPrintJob(stickerJobId, false, describeStickerRollError(e))
      // R238: สติกเกอร์ล้ม = งานครัวที่เลื่อนไว้ mark failed ด้วยเหตุเดียวกัน (พิมพ์ซ้ำได้จากปุ่ม)
      if (stickerWillPrint && deferredKitchenJobIds.length > 0) {
        await settleDeferredKitchenJobs(deferredKitchenJobIds, false, describeStickerRollError(e))
      }
      showToast('พิมพ์สติกเกอร์อัตโนมัติไม่สำเร็จ: ' + describeStickerRollError(e), 'warning')
    } finally {
      void refreshStickerStatus(orderNumber)
    }
  }

  // R185 (Owner 2026-12-09): พิมพ์สติกเกอร์เองจากปุ่มต่อการ์ด — กันหลงออเดอร์เมื่อพิมพ์อัตโนมัติไม่ผ่าน
  // (สวิตช์ Auto-Print ปิด/เครื่องไม่ต่อ/Bluetooth หลุดตอนรับออเดอร์) · กดเอง = เจตนาชัดเจน
  // จึงข้ามสวิตช์ Auto-Print เสมอ (แต่ยังต้องรองรับ Web Bluetooth) · พิมพ์ซ้ำบนงาน printed
  // พิมพ์กระดาษอย่างเดียว ไม่แตะสถานะเดิม (state machine m128: printed เป็นปลายทาง)
  async function printStickerManually(orderNumber: string) {
    if (printingStickerFor) return
    setPrintingStickerFor(orderNumber)
    let stickerJobId: string | null = null
    try {
      const settings = await loadPrinterSettings()
      if (!niimbotSupported()) {
        showToast('เบราว์เซอร์นี้ไม่รองรับ Web Bluetooth — เปิดหน้าแอดมินด้วย Chrome/Edge (https) แล้วลองใหม่', 'error')
        return
      }
      const full = await getOrder(orderNumber)
      if (!full) {
        showToast('โหลดข้อมูลออเดอร์ไม่สำเร็จ — ลองใหม่', 'error')
        return
      }
      const shift = await resolveStickerShift(full.delivery_round_id)
      const payload = buildPrintOrderData({ ...full, delivery_shift: shift })
      const roll = stickerRollForOrder(payload)
      const begun = await beginStickerPrintJob(orderNumber)
      stickerJobId = begun.alreadyPrinted ? null : begun.jobId
      showToast(begun.alreadyPrinted ? 'กำลังพิมพ์สติกเกอร์ซ้ำ…' : 'กำลังพิมพ์สติกเกอร์…', 'info')
      // R234: ส่ง settings ทั้งก้อน — พิมพ์เองเคารพเทมเพลตค้างค่า (auto/bmb/pos) ชุดเดียวกับออโต้
      await printStickerRoll(roll, { offsetY: settings.stickerOffsetYPx ?? 0, faceH: settings.stickerFaceHPx ?? 709, density: settings.stickerDensity ?? 3, printerSettings: settings })
      await finishStickerPrintJob(stickerJobId, true)
      showToast(begun.alreadyPrinted ? '✅ พิมพ์สติกเกอร์ซ้ำแล้ว' : '✅ สติกเกอร์ 1 ใบ — เครื่องยืนยันครบแล้ว', 'success')
    } catch (e) {
      console.warn('[AdminOrders] manual sticker print failed:', e)
      await finishStickerPrintJob(stickerJobId, false, describeStickerRollError(e))
      showToast('พิมพ์สติกเกอร์ไม่สำเร็จ: ' + describeStickerRollError(e), 'warning')
    } finally {
      setPrintingStickerFor(null)
      void refreshStickerStatus(orderNumber)
    }
  }

  // R21 — แอดมิน "เลือกพิมพ์เอง" ทีละออเดอร์ (enqueue job แบบ idempotent + พิมพ์ทันที)
  async function printOrderManually(orderNumber: string, type: PrintJobType) {
    try {
      const [full, settings] = await Promise.all([getOrder(orderNumber), loadPrinterSettings()])
      if (!full) {
        showToast('โหลดข้อมูลออเดอร์ไม่สำเร็จ — ลองใหม่', 'error')
        return
      }
      const target = describePrinterTarget(settings, type === 'receipt' ? 'receipt' : 'kitchen')
      const outcome = await printOrderTicket(full, type, settings)
      if (outcome === 'sent') {
        showToast(`ส่งงาน${type === 'receipt' ? 'ใบเสร็จ' : 'ใบสั่งครัว'}ไปที่ "${target}" แล้ว (รอเครื่องพิมพ์ยืนยัน)`, 'success')
      } else {
        showToast(`เปิดคำสั่งพิมพ์ไม่สำเร็จ — ตรวจเครื่องพิมพ์ "${target}" ในระบบ`, 'error')
      }
    } catch (e) {
      console.warn('[AdminOrders] manual print failed:', e)
      showToast('พิมพ์ไม่สำเร็จ — ลองใหม่', 'error')
    }
  }

  async function handleConfirmPayment(orderNumber: string) {
    // P0-5: server-authoritative — COD requires delivered, PromptPay requires TXN submitted.
    // A2 (2026-10-22): this is the SINGLE confirm_offline_payment action — it lives
    // only in the SlipReviewPanel ("แผงตรวจสลิปเดียว"); the order rows no longer
    // carry a duplicate confirm button.
    const r = await confirmOfflinePayment(orderNumber)
    loadOrders()

    if (r.success) {
      useNotificationStore.getState().triggerEvent('payment_confirmed', { orderNumber })
      showToast('Payment confirmed', 'success')
      // R10 (Owner 2026-10-27): ยืนยันชำระแล้วเด้งไปหน้าทำงานต่ออัตโนมัติ = เข้าครัว/ผลิต
      navigate('/admin/kitchen')
    } else {
      // D-04 (R1.2): บอกเหตุผลชัดเจนเป็นภาษาไทย (ERR_NO_PAYMENT_INTENT /
      // ERR_INTENT_NOT_PROCESSING / ERR_COD_NOT_DELIVERED ฯลฯ) แทน ERR code ลอย ๆ
      showToast(describePaymentConfirmError(r.error), 'error')
    }
  }

  // R10 (Owner 2026-10-27): "ต้องมีปุ่มที่ปฏิเสธโดยมือแอดมิน เผื่อสลิปไม่ถูกหรือเงินไม่เข้า"
  async function handleRejectPayment(orderNumber: string) {
    const reason = window.prompt(
      `ปฏิเสธการชำระเงินของ ${orderNumber}\nเหตุผล (เช่น สลิปไม่ถูกต้อง / เงินยังไม่เข้า):`,
      'สลิปไม่ถูกต้อง / เงินยังไม่เข้า',
    )
    if (reason === null) return // แอดมินกดยกเลิก
    const r = await rejectOfflinePayment(orderNumber, reason)
    loadOrders()
    if (r.success) {
      showToast(`ปฏิเสธการชำระเงิน ${orderNumber} แล้ว (payment = failed)`, 'success')
    } else {
      showToast(`ปฏิเสธไม่สำเร็จ: ${r.error || 'ไม่ทราบสาเหตุ'}`, 'error')
    }
  }

  async function handleStripeRefund(orderNumber: string) {
    // C-6: server-side Stripe refund (admin-only EF). Full refund by default.
    const r = await stripeRefundOrder(orderNumber)
    loadOrders()
    if (r.success) {
      showToast(`Refund successful (${r.data?.payment_status || 'refund'})`, 'success')
    } else {
      showToast(r.error || 'Refund failed', 'error')
    }
  }

  // STEP 3B-2A GAP-A2: admin cancellation goes through the canonical ATOMIC
  // `cancel_order` RPC (authz + capacity release + inventory restore + delivery-
  // assignment cancel + audit in ONE transaction) — NOT transition_order_status.
  async function handleCancelOrder(orderNumber: string) {
    const reason = window.prompt(`Cancel reason for ${orderNumber} (optional)`)
    if (reason === null) return // operator aborted the prompt
    const r = await cancelOrder(orderNumber, reason)
    await loadOrders()
    if (r.success) {
      showToast(
        r.idempotent ? 'Already cancelled' : `Cancelled (${r.previous_status})${r.capacity_released ? ' · round capacity released' : ''}${r.inventory_restored ? ' · inventory restored' : ''}`,
        'success',
      )
      if (r.note) showToast(r.note, 'info')
    } else {
      showToast(r.error || 'Cannot cancel', 'error')
    }
  }

  // Phase C inspection: status history (order_status_history, migration 040) +
  // audit trail (audit_logs, migration 018) — both admin-RLS read-only.
  async function toggleInspect(orderNumber: string) {
    if (expandedOrder === orderNumber) {
      setExpandedOrder(null)
      return
    }
    setExpandedOrder(orderNumber)
    setInspect({ history: [], audit: [], loading: true })
    const [history, audit] = await Promise.all([
      getOrderStatusHistory(orderNumber),
      getOrderAuditTrail(orderNumber),
    ])
    setInspect({ history, audit, loading: false })
  }

  // W4-A: server already filtered the current page — no client re-filter.
  // R185: ตัวกรอง "ค้างพิมพ์สติกเกอร์" เป็น client filter บนหน้าปัจจุบันเท่านั้น
  // (สถานะสติกเกอร์โหลดแบบ batch ต่อหน้า — ป้ายบอกขอบเขต "(หน้านี้)" ชัด ไม่โม้ว่าครบทั้งระบบ)
  // R187: แยกชั้นตัวนับ — 'stuck' (งานมีอยู่ไม่ printed = พัง/ค้าง ต้องแก้ตอนนี้) vs 'nojob'
  // (รับแล้วแต่ยังไม่มีงานพิมพ์) — เดิมนับรวมจน 🏷 บวมปนงานพังจริง · กรองยังแสดงทั้งคู่ (กันหลง)
  const stickerStuckCount = orders.filter((o) => stickerQueueState(o.status, stickerStatusByOrder[o.order_number]) === 'stuck').length
  const stickerNojobCount = orders.filter((o) => stickerQueueState(o.status, stickerStatusByOrder[o.order_number]) === 'nojob').length
  const stickerPendingCount = stickerStuckCount + stickerNojobCount
  const filteredOrders = stickerOnlyPending
    ? orders.filter((o) => {
        const qs = stickerQueueState(o.status, stickerStatusByOrder[o.order_number])
        return qs === 'stuck' || qs === 'nojob'
      })
    : orders

  // STEP 3B-2B: PRE_ORDER queue grouping (display only — canonical spine columns)
  const preGroupsByKey: Record<string, ReturnType<typeof groupPreOrders>[number]> = {}
  if (filterMode === 'PRE_ORDER') {
    for (const g of groupPreOrders(filteredOrders)) preGroupsByKey[g.key] = g
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold text-brand-accent">📋 Manage Orders</h1>
        <Link to="/admin" className="btn btn-outline">← Dashboard</Link>
      </div>

      <div className="flex gap-2 mb-2 overflow-x-auto">
        {STATUS_FILTERS.map((status) => (
          <button
            key={status.key}
            onClick={() => changeFilter(status.key)}
            className={`px-4 py-2 rounded-full font-medium whitespace-nowrap transition-all ${
              filterStatus === status.key ? 'bg-brand-primary text-white' : 'bg-brand-surface text-brand-accent hover:bg-brand-bg'
            }`}
          >
            {status.label}
          </button>
        ))}
      </div>

      {/* STEP 3B-2A GAP-A4: SAME_DAY / PRE_ORDER distinguishable at filter level (display only) */}
      {/* Owner 2026-11-07: บรรทัดเดียวกัน = สโคปวัน/เดือน — "วันนี้" (default · ทุกโหมดแสดงเฉพาะ
          วันปัจจุบัน) + แท็บเดือนสำหรับ "ออเดอร์อดีต" (กดแท็บเดือนที่ active ซ้ำ = กลับวันนี้) */}
      <div className="flex flex-wrap gap-2 mb-6 items-center" data-testid="admin-orders-scope-row">
        {([
          { key: 'all', label: 'All modes' },
          { key: 'SAME_DAY', label: '⚡ SAME_DAY' },
          { key: 'PRE_ORDER', label: '📅 PRE_ORDER' },
        ] as const).map((mode) => (
          <button
            key={mode.key}
            onClick={() => changeMode(mode.key)}
            className={`px-4 py-2 rounded-full font-medium whitespace-nowrap transition-all text-sm ${
              filterMode === mode.key ? 'bg-brand-accent text-white' : 'bg-brand-surface text-brand-accent hover:bg-brand-bg'
            }`}
          >
            {mode.label}
          </button>
        ))}
        <span className="text-brand-muted px-1 select-none" aria-hidden="true">|</span>
        <button
          type="button"
          data-testid="scope-today"
          onClick={() => changeScope({ kind: 'today' })}
          className={`px-4 py-2 rounded-full font-medium whitespace-nowrap transition-all text-sm ${
            scope.kind === 'today' ? 'bg-brand-primary text-white' : 'bg-brand-surface text-brand-accent hover:bg-brand-bg'
          }`}
        >
          🗓 วันนี้
        </button>
        {monthKeys.map((k) => (
          <button
            key={k}
            type="button"
            data-testid={`scope-month-${k}`}
            onClick={() => changeScope({ kind: 'month', month: k })}
            className={`px-4 py-2 rounded-full font-medium whitespace-nowrap transition-all text-sm ${
              scope.kind === 'month' && scope.month === k ? 'bg-brand-primary text-white' : 'bg-brand-surface text-brand-accent hover:bg-brand-bg'
            }`}
          >
            {monthChipLabel(k)}
          </button>
        ))}
        <span className="text-brand-muted px-1 select-none" aria-hidden="true">|</span>
        {/* R185: กรองเฉพาะออเดอร์ค้างพิมพ์สติกเกอร์ (กันหลงออเดอร์เมื่อพิมพ์อัตโนมัติไม่ผ่าน) */}
        <button
          type="button"
          data-testid="sticker-pending-filter"
          aria-pressed={stickerOnlyPending}
          onClick={() => setStickerOnlyPending((v) => !v)}
          className={`px-4 py-2 rounded-full font-medium whitespace-nowrap transition-all text-sm ${
            stickerOnlyPending
              ? 'bg-amber-600 text-white'
              : stickerStuckCount > 0
                ? 'bg-amber-100 text-amber-900 border border-amber-500'
                : 'bg-brand-surface text-brand-accent hover:bg-brand-bg'
          }`}
        >
          🏷 ค้างพิมพ์สติกเกอร์ (❌ <span data-testid="sticker-pending-count">{stickerStuckCount}</span> · ไม่มีงาน <span data-testid="sticker-nojob-count">{stickerNojobCount}</span>)
        </button>
      </div>

      {/* R185/R187: แถบเตือนค้างพิมพ์ — แยกชั้นชัด (งานค้าง/พัง vs ยังไม่มีงาน) + บอกขอบเขตสโคปวันที่ */}
      {stickerPendingCount > 0 && !stickerOnlyPending && (
        <div className="card mb-3 border border-amber-400 bg-amber-50 text-sm text-amber-900" data-testid="sticker-pending-banner">
          ⚠️ ในหน้านี้มีออเดอร์ค้างพิมพ์สติกเกอร์: <b>❌ เกินคิว/พิมพ์ไม่สำเร็จ {stickerStuckCount} ออเดอร์</b> · 🏷 ยังไม่มีงานพิมพ์ {stickerNojobCount} ออเดอร์ (นับในสโคปวันที่เลือกด้านบน — ย้อนหลังดูที่แท็บเดือน) — กดปุ่ม “🏷 ค้างพิมพ์สติกเกอร์” เพื่อกรองดู หรือกด “🖨 พิมพ์สติกเกอร์” ที่การ์ดออเดอร์ได้เลย
        </div>
      )}

      {/* R232: ค้นหาเลขออเดอร์เป๊ะ ๆ + แถบบอกตัวกรองที่เปิดอยู่ (กัน “ออเดอร์หาย” เพราะตัวกรองแฝง) */}
      <div className="flex flex-wrap gap-2 mb-2 items-center" data-testid="admin-orders-search-row">
        <input
          className="input flex-1 min-w-52"
          placeholder="🔎 ค้นหาเลขออเดอร์เป๊ะ ๆ เช่น BMB-20261226-123"
          value={orderQuery}
          onChange={(e) => changeOrderQuery(e.target.value)}
          data-testid="admin-orders-order-query"
          aria-label="ค้นหาเลขออเดอร์"
        />
        {orderQuery.trim() && (
          <button type="button" className="btn btn-outline btn-sm" onClick={() => changeOrderQuery('')} data-testid="admin-orders-order-clear">ล้างการค้นหา</button>
        )}
      </div>
      <p className="text-xs text-brand-muted mb-3" data-testid="admin-orders-filter-banner">
        กำลังแสดง: {orderQuery.trim()
          ? <><b>ค้นหาเลข “{orderQuery.trim()}”</b> (ข้ามตัวกรองวันที่ — สถานะ/โหมด/สาขายังกรองตามปุ่มด้านบน)</>
          : <>วันที่: <b>{scope.kind === 'today' ? 'วันนี้' : monthChipLabel(scope.month)}</b> · สถานะ: <b>{filterStatus === 'all' ? 'ทุกสถานะ' : filterStatus}</b> · โหมด: <b>{filterMode === 'all' ? 'ทุกโหมด' : filterMode}</b> · หน้า <b>{page + 1}</b> (หน้าแรก = รายการใหม่สุด) — ออเดอร์ที่ค้นหาโดยใช้เลขเป๊ะ ๆ จะข้ามตัวกรองวันที่ให้อัตโนมัติ</>}
      </p>

      {/* R3 (D-08): error ของการอ่าน payment_intents ต้องมองเห็น ไม่หายเงียบ */}
      {paymentReadError && (
        <div className="card mb-3 border border-red-400 bg-red-50 text-sm text-red-700" data-testid="payment-read-error">
          ⚠️ {paymentReadError}
        </div>
      )}

      {/* A2 (2026-10-22): "แผงตรวจสลิปเดียว" — จุดเดียวที่ตรวจหลักฐานการโอน +
          กดยืนยันการชำระเงิน (confirm_offline_payment) · M5: intents query ครั้งเดียว
          ใน loadOrders แล้วส่งต่อเป็น props (SlipThumb เลิก self-fetch)
          · D-04 (R1.2): ส่ง reviewOrders (ทุกออเดอร์รอตรวจ ไม่ผูกตัวกรองหน้า/สาขา) */}
      <SlipReviewPanel
        orders={reviewOrders}
        intentsByOrder={intentsByOrder}
        onConfirmPayment={handleConfirmPayment}
        onRejectPayment={handleRejectPayment}
      />

      {/* R21 (Owner ask #3): ประตูตรวจสลิปก่อนรับออเดอร์ — โชว์รูปสลิปจริง (SlipThumb)
          + ยืนยันด้วย canonical RPC ตัวเดิม ไม่มีการ UPDATE เงินจาก client */}
      {slipGate && (() => {
        const o = orders.find((x) => x.order_number === slipGate) || reviewOrders.find((x) => x.order_number === slipGate)
        const ev = intentsByOrder[slipGate] || []
        const check = o ? paymentConfirmability(o, ev) : null
        return (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" data-testid="slip-gate-modal">
            <div className="card max-w-md w-full p-4 bg-white max-h-[90vh] overflow-y-auto">
              <h3 className="font-bold text-brand-accent mb-2">🧾 ตรวจสลิปก่อนรับออเดอร์ {slipGate}</h3>
              <p className="text-xs text-brand-muted mb-3">
                ออเดอร์นี้มีหลักฐานการโอนค้างตรวจ — ดูรูปสลิปด้านล่าง แล้วยืนยันการชำระเงิน
                (ระบบเดิม = confirm_offline_payment) ก่อน/พร้อมกดรับออเดอร์
              </p>
              <SlipThumb
                orderNumber={slipGate}
                paymentStatus={o?.payment_status || 'pending'}
                paymentMethod={o?.payment_method || ''}
                intents={ev}
              />
              {check && !check.confirmable && (
                <p className="mt-2 text-xs text-amber-700" data-testid={`slip-gate-reason-${slipGate}`}>⚠ {check.reason}</p>
              )}
              <div className="flex gap-2 mt-4 justify-end">
                <button type="button" className="btn btn-outline text-sm" onClick={() => setSlipGate(null)} data-testid="slip-gate-later">
                  ⏳ ไว้ก่อน
                </button>
                <button
                  type="button"
                  className="btn btn-success text-sm disabled:opacity-50"
                  disabled={!check?.confirmable}
                  onClick={() => { void handleSlipGateConfirm(slipGate) }}
                  data-testid={`slip-gate-confirm-accept-${slipGate}`}
                >
                  ✅ ยืนยันสลิป &amp; รับออเดอร์
                </button>
              </div>
            </div>
          </div>
        )
      })()}

<div className="space-y-4">
        {filteredOrders.map((order) => {
          const modeBadge = orderModeBadge(order.order_mode, order.scheduled_date)
          const payBadge = paymentStateBadge(order.payment_status)
          const dlvBadge = deliveryStateBadge(assignmentByOrder[order.order_number])
          // R51: ป้าย "รับที่ร้าน" — pickup ไม่พึ่งไรเดอร์ (ส่งมอบหน้าเคาน์เตอร์ด้วยรหัส)
          const ffbBadge = fulfillmentBadge(order.delivery_method)
          // R185: ป้ายสถานะสติกเกอร์ + ค้างพิมพ์หรือไม่ (แหล่งเดียวที่ printService)
          const stkStatus = stickerStatusByOrder[order.order_number]
          const stkBadge = stickerStatusBadge(stkStatus)
          const stkOutstanding = isStickerOutstanding(order.status, stkStatus)
          // 3B-2B queue context: group header before the first order of each (date|round) group
          const grp = filterMode === 'PRE_ORDER' ? preGroupsByKey[`${order.scheduled_date || '—'}|${order.delivery_round_id || '—'}`] : null
          const cap = grp ? roundCapacityState(roundsById[grp.roundId] ?? null, grp.orders.length) : null
          const cut = grp ? roundCutoffState(roundsById[grp.roundId] ?? null) : null
          const payExcCount = grp ? grp.orders.filter((o) => isPaymentException(o.payment_status)).length : 0
          return (
          <div key={order.id}>
          {grp && grp.orders[0].order_number === order.order_number && (
            <div className="card mb-2" data-testid="preorder-queue-header">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-bold text-brand-accent">📅 {grp.scheduledDate}</span>
                <span className="badge badge-primary">{grp.roundId}</span>
                {roundsById[grp.roundId]?.display_name && <span className="badge badge-primary">{roundsById[grp.roundId].display_name}</span>}
                <span className={`badge ${cap!.cls}`}>{cap!.label}</span>
                <span className="badge badge-info">{cut!.label}</span>
                {roundsById[grp.roundId]?.status && <span className="badge badge-primary">round: {roundsById[grp.roundId].status}</span>}
                {payExcCount > 0 && <span className="badge badge-warning">⚠ payment needs attention: {payExcCount}</span>}
                <span className="text-brand-muted">({grp.orders.length} orders)</span>
              </div>
            </div>
          )}
          <div className="card">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-brand-primary rounded-full flex items-center justify-center text-white font-bold">
                  {order.order_number.slice(-3)}
                </div>
                <div>
                  <div className="font-bold text-brand-accent">{order.order_number}</div>
                  <div className="text-sm text-brand-muted">
                    {order.customer_name} • {order.customer_phone} • {new Date(order.created_at).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  {/* STEP 3B-2A GAP-A3: mode / scheduled date / round / payment / delivery badges */}
                  <div className="flex flex-wrap gap-1 mt-1 text-xs" data-testid="admin-order-badges">
                    {ffbBadge ? <span className={`badge ${ffbBadge.cls}`}>{ffbBadge.label}</span> : null}
                    <span className={`badge ${modeBadge.mode === 'PRE_ORDER' ? 'badge-warning' : modeBadge.mode === 'SAME_DAY' ? 'badge-info' : 'badge-danger'}`}>
                      {modeBadge.label}
                    </span>
                    <span className="badge badge-primary">Round {order.delivery_round_id || '—'}</span>
                    <span className={`badge ${payBadge.cls}`}>{payBadge.label}</span>
                    <span className="badge badge-primary">{order.payment_method || '—'}</span>
                    <span className={`badge ${dlvBadge.cls}`} data-testid="admin-order-delivery-state">{dlvBadge.label}</span>
                    <span className={`badge ${stkBadge.cls}`} data-testid="admin-order-sticker-status">{stkBadge.label}</span>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="font-bold text-brand-primary">฿{order.total_amount}</div>
                {(() => {
                  // [Task 1 · T1-c] กำไร/ออเดอร์ real-time ในระบบหลังบ้าน — เรียก
                  // summarizeOrderProfit → computeOrderProfit ที่มีอยู่แล้ว (ไม่มีสูตรใหม่ ·
                  // ข้อมูลต้นทุนไม่พอ = บอกตรง ๆ ห้ามโชว์ตัวเลขกำไรปลอม)
                  const costById: Record<string, CostInput> = {}
                  for (const i of order.items) {
                    if (costById[i.product_id]) continue
                    const p = productById[i.product_id]
                    if (p) {
                      costById[i.product_id] = {
                        cogs: p.cogs,
                        packagingCost: p.packaging_cost,
                        otherCost: p.other_unit_cost,
                      }
                    }
                  }
                  const sum = summarizeOrderProfit(
                    order.items.map((i) => ({
                      productId: i.product_id,
                      unitPrice: Number(i.unit_price) || 0,
                      quantity: Number(i.quantity) || 0,
                    })),
                    costById,
                    { discountTotal: Number(order.discount_amount) || 0 },
                  )
                  if (sum.status === 'empty') return null
                  if (sum.status === 'no_cost_data') {
                    return (
                      <div className="text-xs text-brand-muted" data-testid="admin-order-profit-pending">
                        📊 กำไร: {sum.message}
                      </div>
                    )
                  }
                  return (
                    <div className="text-xs font-semibold text-emerald-700" data-testid="admin-order-profit">
                      📊 กำไรสุทธิ ~{formatBaht(sum.profit.netProfit)} ({formatPct(sum.profit.netMarginPct)})
                    </div>
                  )
                })()}
                <span className={`badge ${
                  order.status === 'delivered' ? 'badge-success' :
                  order.status === 'preparing' ? 'badge-info' :
                  order.status === 'pending' ? 'badge-warning' : 'badge-primary'
                }`} data-testid="admin-order-status">
                  {order.status}
                </span>
              </div>
            </div>

            <div className="text-sm text-brand-muted mb-3">
              <strong>Items:</strong>
              <ul className="mt-1 space-y-1" data-testid="admin-order-items">
                {order.items.map((i) => {
                  const addonLines = addOnLinesFromChoices(productById[i.product_id]?.addons, i.customizations?.addOns)
                  return (
                    <li key={i.product_id} className="flex items-baseline justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="font-medium text-brand-accent">{i.product_name}</span>
                        <span className="text-brand-muted"> × {i.quantity}</span>
                        {addonLines.length > 0 && (
                          <ul className="pl-3 text-xs text-brand-muted list-disc list-inside">
                            {addonLines.map((line) => (
                              <li key={line.groupName}>
                                {line.groupName}{line.selections.length > 0 ? `: ${line.selections.join(', ')}` : ''}{line.note ? ` · "${line.note.trim()}"` : ''}
                                {line.linePrice > 0 ? `  +฿${line.linePrice}` : ''}
                              </li>
                            ))}
                          </ul>
                        )}
                        {i.special_request && <div className="text-xs text-brand-muted italic">“{i.special_request}”</div>}
                      </div>
                      <span className="whitespace-nowrap">฿{Number(i.unit_price || 0).toFixed(2)}</span>
                    </li>
                  )
                })}
              </ul>
            </div>

            <div className="flex flex-wrap gap-2">
              {/* R51: แชตออเดอร์ — ลูกค้า/ไรเดอร์/ร้าน คุยในเธรดเดียวกัน (poll 10 วิ · m182) */}
              <details className="mt-2" data-testid={`admin-order-chat-${order.order_number}`}>
                <summary className="cursor-pointer text-sm text-brand-accent select-none">💬 แชตออเดอร์ (ลูกค้า/ไรเดอร์/ร้าน)</summary>
                <OrderChatPanel orderNumber={order.order_number} role="admin" />
              </details>
              {/* M4 (2026-10-22): ปุ่มสั่งงานรวมศูนย์ที่หน้าเจ้าของ — รับออเดอร์
                  (pending→confirmed) อยู่ที่นี่ · สายครัว (confirmed→ready) ที่
                  AdminKitchen · สายส่ง (assign/ส่งออกงาน/POD) ที่ Dispatch Center
                  — ปุ่มเดียวกันห้ามมีสองที่ ที่เหลือคือ deep-link ไปบอร์ดที่รับผิดชอบ */}
              {order.status === 'pending' && (
                <button
                  onClick={() => { void handleAcceptOrder(order.order_number) }}
                  className="btn btn-primary text-sm"
                  data-testid={`accept-order-${order.order_number}`}
                >
                  ✅ ยืนยันออเดอร์ (pending → confirmed)
                </button>
              )}
              <Link to="/admin/kitchen" className="btn btn-outline text-sm">🍳 ไป Kitchen</Link>
              {/* N-5 (Owner 2026-11-05): ออเดอร์ "รับที่ร้าน" = ปลายทางส่งมอบคือ POS หน้าร้านเท่านั้น
                  — ห้ามชี้ศูนย์ขนส่ง/มอบงานไรเดอร์ (ทุกทางเข้า: การ์ดออเดอร์ + แจ้งเตือน) */}
              {order.delivery_method === 'pickup' ? (
                <Link to="/admin/pos" className="btn btn-outline text-sm" data-testid={`go-pos-${order.order_number}`}>🛍️ ไป POS (ส่งมอบหน้าร้าน)</Link>
              ) : (
                <Link to={`/admin/delivery?focus=${order.order_number}`} className="btn btn-outline text-sm">🛵 ไป Dispatch</Link>
              )}

              {/* R21 (Owner 2026-10-29): เลือกพิมพ์เองต่อออเดอร์ — ใช้เทมเพลตเดิมของระบบ */}
              <button
                className="btn btn-outline text-sm"
                data-testid={`print-receipt-${order.order_number}`}
                onClick={() => { void printOrderManually(order.order_number, 'receipt') }}
              >
                🧾 พิมพ์ใบเสร็จ
              </button>
              <button
                className="btn btn-outline text-sm"
                data-testid={`print-kitchen-${order.order_number}`}
                onClick={() => { void printOrderManually(order.order_number, 'kitchen_ticket') }}
              >
                🍜 พิมพ์ใบสั่งครัว
              </button>

              {/* R185: พิมพ์สติกเกอร์เองต่อการ์ด — ทางออกเมื่อพิมพ์อัตโนมัติไม่ผ่าน (ป้ายค้างพิมพ์ด้านบนบอกชัด) */}
              <button
                className="btn btn-outline text-sm"
                data-testid={`print-sticker-${order.order_number}`}
                disabled={printingStickerFor === order.order_number}
                onClick={() => { void printStickerManually(order.order_number) }}
              >
                {printingStickerFor === order.order_number
                  ? '🖨 กำลังพิมพ์…'
                  : stkOutstanding
                    ? (stkStatus === 'failed' ? '🖨 พิมพ์สติกเกอร์ซ้ำ' : '🖨 พิมพ์สติกเกอร์')
                    : '🖨 พิมพ์สติกเกอร์ซ้ำ'}
              </button>

              {/* GAP-A2: canonical atomic cancel via cancel_order RPC (any non-terminal state) */}
              {isCancellable(order.status) && (
                <button onClick={() => handleCancelOrder(order.order_number)} className="btn btn-danger text-sm">✖ Cancel</button>
              )}

              {/* Phase C inspection: lifecycle history + audit trail (read-only, admin RLS) */}
              <button onClick={() => toggleInspect(order.order_number)} className="btn btn-outline text-sm" data-testid={`admin-order-inspect-${order.order_number}`}>
                🕘 History / Audit
              </button>

              {/* A2 (2026-10-22): หลักฐานการโอน + ปุ่มยืนยัน ย้ายไปที่ SlipReviewPanel
                  ด้านบน (แผงตรวจสลิปเดียว — action เดียวกันห้ามมีสองที่) */}
              {order.payment_method === 'credit_card' && (order.payment_status === 'paid' || order.payment_status === 'partially_refunded') && (
                    <button onClick={() => handleStripeRefund(order.order_number)} className="btn btn-outline text-sm">💸 Refund (Stripe)</button>
                  )}

              <button className="btn btn-outline text-sm ml-auto">📞 Call</button>
            </div>

            {expandedOrder === order.order_number && (
              <div className="mt-3 rounded-lg border border-brand-muted/30 p-3 text-xs" data-testid="admin-order-inspect-panel">
                {inspect.loading && <div className="text-brand-muted">Loading lifecycle…</div>}
                {!inspect.loading && (
                  <>
                    <div className="font-bold text-brand-accent mb-1">Status history (order_status_history)</div>
                    {inspect.history.length === 0 && <div className="text-brand-muted mb-2">No history rows (or not permitted).</div>}
                    <ul className="space-y-0.5 mb-3">
                      {inspect.history.map((h) => (
                        <li key={h.id}>
                          {h.from_status ? `${h.from_status} → ` : 'create → '}{h.to_status}
                          {' · '}{new Date(h.changed_at).toLocaleString()}
                          {' · '}{h.actor_type}{h.reason ? ` · “${h.reason}”` : ''}
                        </li>
                      ))}
                    </ul>
                    <div className="font-bold text-brand-accent mb-1">Audit trail (audit_logs · entity=order)</div>
                    {inspect.audit.length === 0 && <div className="text-brand-muted">No audit rows for this order.</div>}
                    <ul className="space-y-0.5">
                      {inspect.audit.map((a) => (
                        <li key={a.id}>
                          {a.action}{' · '}{new Date(a.created_at || a.timestamp).toLocaleString()}
                          {a.description ? ` · ${a.description}` : ''}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </div>
          </div>
          )
        })}
      </div>

      {filteredOrders.length === 0 && (
        <div className="text-center py-12">
          <div className="text-6xl mb-4">📋</div>
          <h3 className="text-xl font-bold text-brand-accent">
            {stickerOnlyPending && orders.length > 0 ? 'ไม่มีออเดอร์ค้างพิมพ์สติกเกอร์แล้ว 🎉' : 'No orders found'}
          </h3>
          {/* Owner 2026-11-07: default = วันนี้เท่านั้น — จอว่างต้องบอกทางไปแท็บเดือน ไม่ให้เข้าใจผิดว่าออเดอร์หาย */}
          <p className="text-sm text-brand-muted mt-2">
            {stickerOnlyPending && orders.length > 0
              ? 'ทุกออเดอร์ในหน้านี้พิมพ์สติกเกอร์ครบแล้ว — ปิดตัวกรอง “ค้างพิมพ์สติกเกอร์” ด้านบนเพื่อดูออเดอร์ทั้งหมด'
              : scope.kind === 'today'
                ? 'วันนี้ยังไม่มีออเดอร์ในสโคปนี้ — ดูออเดอร์อดีตได้จากแท็บเดือน (เช่น พ.ย. 2026) บนแถบด้านบน'
                : `ยังไม่มีออเดอร์ในเดือน ${monthChipLabel(scope.month)} (เมื่อรวมกับตัวกรองสถานะ/โหมดปัจจุบัน)`}
          </p>
        </div>
      )}

      {/* W4-A pagination */}
      <div className="flex items-center justify-between mt-4 text-sm">
        <button
          disabled={page === 0}
          onClick={() => changePage(Math.max(0, page - 1))}
          className="px-3 py-1 rounded-lg border disabled:opacity-40"
        >← ก่อนหน้า</button>
        <span className="text-xs text-brand-muted">
          หน้า {page + 1} · ทั้งหมด {total} ออเดอร์ · สโคป: {scope.kind === 'today' ? 'วันนี้' : monthChipLabel(scope.month)}
        </span>
        <button
          disabled={(page + 1) * PAGE_SIZE >= total}
          onClick={() => changePage(page + 1)}
          className="px-3 py-1 rounded-lg border disabled:opacity-40"
        >ถัดไป →</button>
      </div>
    </div>
  )
}
