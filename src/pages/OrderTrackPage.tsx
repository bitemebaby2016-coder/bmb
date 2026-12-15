// ============================================
// Bite Me Baby — Order Tracking (Phase 3B · canonical, read-only)
// ============================================
// READS canonical order state (orders + order_items + payment_intents) and
// renders it. The UI may poll/refresh — it MUST NOT mutate the lifecycle:
// no hardcoded progression, no timers that change status, no literal order
// data. Migration 023/025 order domain is the only authority.
// ============================================

import { useParams, Link, useNavigate } from 'react-router-dom'
import { useState, useEffect, useCallback } from 'react'
import { getOrder, hydrateOrderItems, cancelOrder, type OrderForm } from '@/lib/bmbAdminApi_orders'
import { getServerStatusLabel } from '@/lib/orderVocabulary'
// R151: ลูกค้าเห็นแอดออนที่เลือกในหน้าติดตาม (อ่านจาก snapshot — ไม่ต้องพึ่งแคตตาล็อก)
import { addOnLinesFromChoices } from '@/lib/addonDisplay'
import { getPaymentIntents } from '@/lib/paymentGateway'
import { trackOrderByPhone, getSavedTrackPhone } from '@/lib/trackingApi'
import { showToast } from '@/components/ui/ToastContainer'
import { MascotBadge } from '@/components/MascotBadge'
import { OrderTimeline } from '@/components/customer/OrderTimeline'
// R21f (Owner): หน้าลูกค้าเห็นตำแหน่งไรเดอร์ระหว่างส่ง — RPC m174 + แผนที่เดิมของไรเดอร์
import { getOrderRiderPosition, type RiderPosition } from '@/lib/riderPositionApi'
import { positionAgeInfo } from '@/lib/positionFreshness'
import { RiderMiniMap } from '@/components/rider/RiderMiniMap'
// N-4/N-8 (Owner 2026-11-05): หน้าติดตามเส้นทาง "รับที่ร้าน" — ตำแหน่งร้าน/รูปหน้าร้าน
import { getStoreFront, getStoreLocation, storeDirectionsUrl, type StoreFrontInfo, type StoreLocation } from '@/lib/storeFront'
// R70 (Owner 2026-11-05 "ลูกค้า … ไม่มีกล่องข้อความโต้ตอบ"): แชตออเดอร์บนหน้าติดตาม
// (หน้าที่ลูกค้าเปิดจากแจ้งเตือน/ใช้จริงระหว่างรอลูกค้า — thread เดียวกับ Orders/POS/ไรเดอร์)
import { OrderChatPanel } from '@/components/messages/OrderChatPanel'
import { useAuthStore } from '@/store/authStore'

// R21f: ระหว่างสถานะเหล่านี้ = คนส่งกำลังออกมา → ดึงพิกัดทุก 12 วิ (READ-ONLY)
const RIDER_VISIBLE_STATUSES = new Set(['dispatched', 'in_transit', 'arrived'])
const RIDER_POLL_MS = 12000

// Phase 3.1: dynamic polling - 5s when rider is active, 20s otherwise
const REFRESH_MS_ACTIVE = 5000
const REFRESH_MS_IDLE = 20000

export function OrderTrackPage() {
  const { orderNumber } = useParams()
  const navigate = useNavigate()
  // R70: แชตหน้าติดตามแสดงเฉพาะผู้ล็อกอิน (RLS แชต = เจ้าของ/ไรเดอร์/แอดมิน)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const [numInput, setNumInput] = useState('')
  const [order, setOrder] = useState<OrderForm | null>(null)
  const [intents, setIntents] = useState<Array<Record<string, any>>>([])
  const [missing, setMissing] = useState(false)
  // UXSWEEP P2-5: โหลดออเดอร์พัง (เครือข่าย/RPC) — เดิมแช่ข้อความ "กำลังโหลด…" ตลอดกาลเพราะ
  // loaded=true แต่ !order ตกเงื่อนไข loading ไม่มีทางออกให้ผู้ใช้
  const [loadError, setLoadError] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  // W5-H1: anon direct reads on `orders` are closed (migration 050).
  // Guests must verify with order_number + phone via the secure RPC.
  const [phoneGate, setPhoneGate] = useState(false)
  const [phoneInput, setPhoneInput] = useState('')
  const [viaRpc, setViaRpc] = useState(false)
  // R21f: ตำแหน่งไรเดอร์ (null = ยังไม่มี/ไม่ใช่ของฉัน — หน้าไม่พัง)
  const [riderPos, setRiderPos] = useState<RiderPosition | null>(null)
  // N-4/N-8: ออเดอร์รับที่ร้าน = โชว์ตำแหน่งร้าน/หน้าร้าน (คนละหน้าติดตามกับ "จัดส่ง")
  const [storeFront, setStoreFront] = useState<StoreFrontInfo>({ description: '', photos: [] })
  const [storeLoc, setStoreLoc] = useState<StoreLocation | null>(null)
  const isPickup = order?.delivery_method === 'pickup'
  useEffect(() => {
    if (!isPickup) return
    let alive = true
    void Promise.all([getStoreFront(), getStoreLocation()]).then(([f, l]) => {
      if (!alive) return
      setStoreFront(f)
      setStoreLoc(l)
    })
    return () => {
      alive = false
    }
  }, [isPickup])

  const statusNow = order ? String(order.status) : ''
  const riderVisible = Boolean(orderNumber) && RIDER_VISIBLE_STATUSES.has(statusNow)
  useEffect(() => {
    if (!orderNumber || !riderVisible) { setRiderPos(null); return }
    let alive = true
    const tick = () => {
      void getOrderRiderPosition(orderNumber).then((p) => { if (alive) setRiderPos(p) })
    }
    tick()
    const t = setInterval(tick, RIDER_POLL_MS)
    return () => { alive = false; clearInterval(t) }
  }, [orderNumber, riderVisible])

  // GET/READ → server state → render. Polling refetches; it never writes.
  const load = useCallback(async () => {
    if (!orderNumber) return
    try {
      // 1) owner path — RLS `orders_own_read` (customer_ref = auth.uid())
      let o = await getOrder(orderNumber)
      if (o) {
        o = (await hydrateOrderItems([o]))[0] ?? o
        setViaRpc(false)
      } else {
        // 2) guest path — secure RPC (order_number + phone), tracking fields only
        const saved = getSavedTrackPhone()
        if (saved) o = await trackOrderByPhone(orderNumber, saved)
        setViaRpc(!!o)
      }
      if (!o) {
        // not the owner + no verified phone yet → ask for phone (do NOT reveal
        // whether the order exists until the pair matches)
        setPhoneGate(true)
        setMissing(false)
        setLoadError(false)
        return
      }
      setPhoneGate(false)
      setLoadError(false)
      setOrder(o)
      // RPC path already carries receipt_url; payment_intents stay anon-denied
      // R3 (D-08): read ผ่าน RPC แล้ว — error ต้อง log ไม่เงียบ (หน้า track ยังแสดง
      // สถานะออเดอร์ต่อได้จาก order เดิม)
      if (!viaRpc) {
        try {
          setIntents((await getPaymentIntents({ orderNumber })) as Array<Record<string, any>>)
        } catch (e) {
          console.error('[OrderTrack] intents read failed:', e)
        }
      }
      setMissing(false)
    } catch (e) {
      // UXSWEEP P2-5: เดิมไม่มี catch — โหลดพัง = unhandled rejection แล้วหน้าแช่ "กำลังโหลด…"
      // เก็บ error ให้กดลองใหม่ได้ (poll เบื้องหลังยังทำงานต่อ · ถ้ามีออเดอร์แสดงอยู่แล้ว
      // การ render จะยังโชว์ออเดอร์เดิม ไม่ซ่อนเพราะ error รอบ poll)
      console.error('[OrderTrack] load failed:', e)
      setLoadError(true)
    } finally {
      setLoaded(true)
    }
  }, [orderNumber, viaRpc])

  // Phase 3.1: dynamic polling interval based on rider visibility
  const refreshMs = riderVisible ? REFRESH_MS_ACTIVE : REFRESH_MS_IDLE

  useEffect(() => {
    void load()
    const t = setInterval(() => void load(), refreshMs)
    return () => clearInterval(t)
  }, [load, refreshMs])

  async function handleCancel() {
    if (!orderNumber || cancelling) return
    setCancelling(true)
    const res = await cancelOrder(orderNumber, 'customer cancel (PWA)')
    if (res.success) {
      showToast(res.idempotent ? 'ออเดอร์ถูกยกเลิกอยู่แล้ว' : 'ยกเลิกออเดอร์สำเร็จ', 'success')
      await load()
    } else {
      showToast(res.error || 'ยกเลิกไม่สำเร็จ', 'error')
    }
    setCancelling(false)
  }

  // W5-H1 guest gate: verify order_number + phone via secure RPC (migration 050)
  async function handlePhoneSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!orderNumber || !phoneInput.trim()) return
    setLoaded(false)
    try {
      const o = await trackOrderByPhone(orderNumber, phoneInput.trim())
      if (!o) {
        showToast('ไม่พบออเดอร์ที่ตรงกับเลขที่และเบอร์โทรนี้', 'error')
        setLoaded(true)
        return
      }
      setPhoneGate(false)
      setViaRpc(true)
      setOrder(o)
      setMissing(false)
    } finally {
      setLoaded(true)
    }
  }

  // ไม่มีเลขใน URL (ลิงก์ /track จากฟุตเตอร์) → ให้กรอกเลขที่ออเดอร์ก่อน
  if (!orderNumber) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="card max-w-md mx-auto">
          <div className="text-5xl mb-3 text-center">🛵</div>
          <h1 className="text-xl font-bold text-brand-accent mb-2 text-center">ติดตามออเดอร์</h1>
          <p className="text-sm text-brand-muted mb-4 text-center">
            กรอกเลขที่ออเดอร์เพื่อดูสถานะ
            (หรือ <Link to="/orders" className="text-brand-primary hover:underline">เข้าสู่ระบบ</Link> เพื่อดูออเดอร์ของคุณ)
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const n = numInput.trim()
              if (n) navigate('/track/' + encodeURIComponent(n))
            }}
            className="space-y-3"
          >
            <input
              data-testid="track-order-input"
              type="text"
              className="input w-full"
              placeholder="เลขที่ออเดอร์ เช่น BMB-20261017-001"
              value={numInput}
              onChange={(e) => setNumInput(e.target.value)}
              autoFocus
            />
            <button data-testid="track-order-submit" type="submit" className="btn btn-primary w-full" disabled={!numInput.trim()}>
              ติดตามออเดอร์
            </button>
          </form>
        </div>
      </div>
    )
  }

  if (phoneGate && !order) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="card max-w-md mx-auto">
          <div className="text-5xl mb-3 text-center">🔐</div>
          <h1 className="text-xl font-bold text-brand-accent mb-2 text-center">ยืนยันตัวตนเพื่อติดตามออเดอร์</h1>
          <p className="text-sm text-brand-muted mb-4 text-center">
            กรุณากรอกเบอร์โทรที่ใช้สั่งออเดอร์ <b>#{orderNumber}</b> เพื่อดูสถานะ
            (หรือ <Link to="/orders" className="text-brand-primary hover:underline">เข้าสู่ระบบ</Link> เพื่อดูออเดอร์ของคุณ)
          </p>
          <form onSubmit={handlePhoneSubmit} className="space-y-3">
            <input
              data-testid="track-phone-input"
              type="tel"
              inputMode="tel"
              className="input w-full"
              placeholder="เบอร์โทรที่ใช้สั่ง เช่น 0812345678"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              autoFocus
            />
            <button data-testid="track-phone-submit" type="submit" className="btn btn-primary w-full" disabled={!phoneInput.trim()}>
              ติดตามออเดอร์
            </button>
          </form>
        </div>
      </div>
    )
  }

  if (missing) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center">
        <div className="text-6xl mb-4">🔍</div>
        <h1 className="text-2xl font-bold text-brand-accent mb-2">ไม่พบออเดอร์</h1>
        <p className="text-brand-muted mb-6">เลขที่ #{orderNumber} ไม่มีในระบบ หรือไม่ใช่ของคุณ</p>
        <Link to="/orders" className="btn btn-primary">ดูออเดอร์ของฉัน</Link>
      </div>
    )
  }

  // UXSWEEP P2-5: โหลดครั้งแรกพังและยังไม่มีออเดอร์ให้โชว์ → บอกเหตุ + ปุ่มลองใหม่
  // (เดิมตกเงื่อนไข !loaded||!order ด้านล่างแล้วแช่ "กำลังโหลด…" ไม่รู้จบ)
  if (loadError && !order) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center" data-testid="track-load-error">
        <div className="text-6xl mb-4">📡</div>
        <h1 className="text-2xl font-bold text-brand-accent mb-2">โหลดสถานะออเดอร์ไม่สำเร็จ</h1>
        <p className="text-brand-muted mb-6">การเชื่อมต่ออาจขัดข้องชั่วคราว — ออเดอร์ #{orderNumber} ยังไม่ได้หายไปไหน ลองโหลดใหม่อีกครั้งได้เลย</p>
        <button
          type="button"
          className="btn btn-primary"
          data-testid="track-retry"
          onClick={() => { setLoadError(false); setLoaded(false); void load() }}
        >
          🔄 ลองโหลดใหม่
        </button>
      </div>
    )
  }

  if (!loaded || !order) {
    return <div className="max-w-4xl mx-auto px-4 py-6 text-center text-brand-muted">กำลังโหลดสถานะจากระบบ…</div>
  }

  const status = String(order.status)
  const mode = ((order as any).order_mode ?? 'SAME_DAY') as 'SAME_DAY' | 'PRE_ORDER'
  const intent = intents.find((i) => i.status === 'pending' || i.status === 'processing') ?? intents[0]
  const canCancel = status === 'pending'
  const paidCancelled = status === 'cancelled' && order.payment_status === 'paid'

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      <Link to="/orders" className="text-brand-primary mb-4 inline-block hover:underline">← กลับหน้าออเดอร์</Link>

      <div className="card mb-6">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold text-brand-accent">📍 ติดตามออเดอร์</h1>
          <span data-testid="track-order-number" className="badge badge-primary">#{order.order_number}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-4 text-sm">
          <span className="badge badge-info">{mode === 'PRE_ORDER' ? '📅 จองล่วงหน้า' : '🔥 วันนี้'}</span>
          {order.scheduled_date ? <span className="badge">{isPickup ? 'วันที่รับ' : 'วันที่จัดส่ง'}: {order.scheduled_date}</span> : null}
          <span className="badge">รอบ: {String(order.delivery_round_id)}</span>
          <span className="badge">ชำระเงิน: {order.payment_status === 'void' ? 'void — ยกเลิก (ไม่เก็บเงิน)' : order.payment_status}</span>
          {order.delivery_method === 'pickup' ? <span className="badge badge-warning">🛍️ รับที่ร้าน</span> : null}
        </div>

        {/* M1+A5: canonical progress steps — one component, one vocabulary
            (Owner 2026-10-27: ป้ายสถานะบอกทั้ง sameday/preorder — ส่ง mode เข้าไปด้วย ·
             N-4 2026-11-05: แยกเส้นทาง จัดส่ง vs รับที่ร้าน ด้วย fulfillment) */}
        <OrderTimeline status={status} mode={mode} fulfillment={isPickup ? 'pickup' : 'delivery'} />

        {/* Current status — strictly what the server says */}
        <div className="bg-brand-bg p-4 rounded-xl mb-4" data-testid="track-status">
          <h3 className="font-bold text-brand-accent">{getServerStatusLabel(status, mode, isPickup ? 'pickup' : 'delivery')}</h3>
          {status === 'pending' && <p className="text-sm text-brand-muted">{mode === 'PRE_ORDER' ? 'จองแล้ว — รอร้านยืนยันรอบจัดส่ง' : 'กำลังรอยืนยันคำสั่งซื้อจากร้าน'}</p>}
          {status === 'preparing' && <p className="text-sm text-brand-muted">{mode === 'PRE_ORDER' ? 'จัดทำรอบพรีออเดอร์' : (isPickup ? 'กำลังจัดเตรียมอาหารของคุณที่หน้าร้าน' : 'กำลังจัดเตรียมอาหารของคุณ')}</p>}
          {status === 'ready_for_dispatch' && (
            <p className="text-sm text-brand-muted">
              {isPickup
                ? 'อาหารพร้อมแล้ว — มารับที่หน้าร้าน (แสดงรหัสรับอาหาร)'
                : 'อาหารพร้อมส่ง รอคนส่งรับ'}
            </p>
          )}
          {(status === 'dispatched' || status === 'in_transit' || status === 'arrived') && (
            <p className="text-sm text-brand-muted">{isPickup ? 'รอรับอาหารที่หน้าร้าน' : (mode === 'PRE_ORDER' ? 'คนส่งกำลังนำส่งรอบพรีออเดอร์' : 'คนส่งกำลังเดินทาง')}</p>
          )}
          {status === 'delivered' && <p className="text-sm text-brand-muted">{isPickup ? 'รับสินค้าแล้ว! ขอบคุณที่ใช้บริการ' : 'ส่งสำเร็จ! ขอบคุณที่ใช้บริการ'}</p>}
          {status === 'cancelled' && <p className="text-sm text-brand-muted">ออเดอร์นี้ถูกยกเลิกแล้ว</p>}
          {status === 'failed' && <p className="text-sm text-brand-muted">{isPickup ? 'ส่งมอบไม่สำเร็จ — ติดต่อร้านได้เลย' : 'ออเดอร์นี้ไม่สำเร็จ — ติดต่อร้านได้เลย'}</p>}
        </div>

        {/* N-4/N-8: ออเดอร์รับที่ร้าน = หน้าติดตามคนละชุดกับ "จัดส่ง" — รหัสรับอาหาร +
            ตำแหน่งร้าน (ที่แอดมินตั้ง) + รูปหน้าร้าน/รายละเอียด + ปุ่มแผนที่นำทางมาร้าน */}
        {isPickup && (() => {
          const dirUrl = storeLoc ? storeDirectionsUrl(storeLoc) : null
          const code = String((order as unknown as { pickup_code?: string }).pickup_code || '')
          return (
            <div className="bg-brand-bg p-4 rounded-xl mb-4" data-testid="track-pickup-store">
              <h3 className="font-bold text-brand-accent mb-2">🛍️ รับที่ร้าน</h3>
              {code && (
                <div className="mb-2">
                  <div className="text-xs text-brand-muted">รหัสรับอาหาร (แสดงที่หน้าร้าน)</div>
                  <div className="text-3xl font-bold tracking-[0.3em] text-slate-900" data-testid="track-pickup-code">{code}</div>
                </div>
              )}
              {storeFront.photos.length > 0 && (
                <div className="flex gap-2 overflow-x-auto mb-2" data-testid="track-store-photos">
                  {storeFront.photos.map((u) => (
                    <img key={u} src={u} alt="หน้าร้าน" className="w-24 h-16 object-cover rounded-lg border shrink-0" />
                  ))}
                </div>
              )}
              {storeFront.description && (
                <p className="text-sm text-slate-700 mb-1" data-testid="track-store-desc">{storeFront.description}</p>
              )}
              <div className="text-sm text-slate-700 mb-2" data-testid="track-store-address">
                🏪 {storeLoc?.address || 'รับอาหารที่หน้าร้าน (เคาน์เตอร์ส่งมอบ)'}
              </div>
              {dirUrl && (
                <a href={dirUrl} target="_blank" rel="noopener" className="btn btn-primary btn-sm" data-testid="track-store-directions">
                  🗺️ แผนที่นำทางมาร้าน
                </a>
              )}
            </div>
          )
        })()}

        {/* paid-cancelled ≠ refunded: refund is a separate admin operation */}
        {paidCancelled && (
          <div className="bg-yellow-50 border border-yellow-200 p-3 rounded-xl mb-4 text-sm text-yellow-800">
            ออเดอร์นี้ชำระเงินแล้วและถูกยกเลิก — <b>รอดำเนินการคืนเงินโดยร้าน</b> (ยังไม่ได้คืนเงิน)
          </div>
        )}

        {/* R21f (Owner): แผนที่ตำแหน่งไรเดอร์ระหว่างส่ง (m174 RPC · poll 12 วิ) */}
        {riderVisible && (
          <div className="mb-4" data-testid="track-rider-map">
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-bold text-brand-accent">🛵 ตำแหน่งไรเดอร์</h4>
              {riderPos?.updated_at ? (
                <span
                  className={'text-xs ' + (positionAgeInfo(riderPos.updated_at).stale ? 'text-amber-700 font-medium' : 'text-brand-muted')}
                  data-testid="track-rider-pos-age"
                >
                  {positionAgeInfo(riderPos.updated_at).label}
                  {positionAgeInfo(riderPos.updated_at).stale ? ' — รอไรเดอร์เปิดหน้าส่งพิกัดใหม่' : ''}
                </span>
              ) : null}
            </div>
            {riderPos ? (
              <RiderMiniMap
                dropOff={
                  order.dropoff_latitude != null && order.dropoff_longitude != null
                    ? { latitude: Number(order.dropoff_latitude), longitude: Number(order.dropoff_longitude) }
                    : { latitude: riderPos.latitude, longitude: riderPos.longitude }
                }
                rider={{ latitude: riderPos.latitude, longitude: riderPos.longitude }}
              />
            ) : (
              <p className="text-sm text-brand-muted">
                ยังไม่มีพิกัดไรเดอร์ — จะแสดงทันทีที่คนส่งรับงานและส่งตำแหน่งเข้ามา
              </p>
            )}
          </div>
        )}
        {order.payment_status === 'refund' && (
          <div className="bg-blue-50 border border-blue-200 p-3 rounded-xl mb-4 text-sm text-blue-800">คืนเงินสำเร็จแล้ว</div>
        )}

        {/* Phase 3.1: POD photo + timestamp when delivered */}
        {status === 'delivered' && (order as any).proof_of_delivery_path && (
          <div className="bg-green-50 border border-green-200 p-4 rounded-xl mb-4" data-testid="track-pod">
            <h4 className="font-bold text-brand-accent mb-3">📸 หลักฐานการส่งมอบ (POD)</h4>
            <div className="space-y-3">
              <div>
                <img
                  src={(order as any).proof_of_delivery_path}
                  alt="หลักฐานการส่งมอบ"
                  className="w-full max-w-xs h-auto object-cover rounded-xl border border-green-200 shadow-md"
                />
              </div>
              {(order as any).pod_captured_at && (
                <div className="text-sm text-slate-700">
                  <span className="font-semibold text-brand-accent">🕐 เวลาที่ส่งมอบ: </span>
                  {new Date((order as any).pod_captured_at).toLocaleString('th-TH', {
                    dateStyle: 'full',
                    timeStyle: 'short',
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {canCancel && (
          <button onClick={handleCancel} disabled={cancelling} data-testid="track-cancel" className="btn btn-outline w-full text-red-600 mb-2 disabled:opacity-50">
            {cancelling ? 'กำลังยกเลิก…' : 'ยกเลิกออเดอร์นี้'}
          </button>
        )}
      </div>

      {/* Order details — canonical fields from the DB */}
      <div className="card">
        <h3 className="font-bold text-brand-accent mb-4">รายละเอียดออเดอร์</h3>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-brand-muted">วันที่สั่ง</span>
            <span>{new Date(order.created_at).toLocaleDateString('th-TH')}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-brand-muted">{isPickup ? 'วันที่รับ' : 'วันที่จัดส่ง'}</span>
            <span>{order.scheduled_date || new Date(order.created_at).toLocaleDateString('th-TH')}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-brand-muted">{isPickup ? 'รอบอ้างอิง' : 'รอบจัดส่ง'}</span>
            <span>{String(order.delivery_round_id)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-brand-muted">{isPickup ? 'วิธีรับ' : 'วิธีจัดส่ง'}</span>
            {/* N-8: ช่องทางที่ระบบเลือก = แสดง "รับที่ร้าน" ไม่โชว์ค่า raw delivery_method */}
            <span>{isPickup ? 'รับที่ร้าน' : (order.delivery_method || 'self_delivery')}</span>
          </div>
          {(order.items || []).map((item, i) => {
            const addonLines = addOnLinesFromChoices(undefined, item.customizations?.addOns, item.quantity)
            return (
              <div key={item.product_id + '-' + i} className="flex justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-brand-muted">{item.product_name} × {item.quantity}</span>
                  {addonLines.length > 0 && (
                    <ul className="text-xs text-brand-muted" data-testid="track-addons">
                      {addonLines.map((line) => (
                        <li key={line.groupName}>
                          ➕ {line.groupName}
                          {line.selections.length > 0 && <span>: {line.selections.join(', ')}</span>}
                          {line.note && <span> · "{line.note.trim()}"</span>}
                          {line.lineTotal > 0 && <span className="text-brand-primary">  +฿{line.lineTotal}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <span className="whitespace-nowrap">{((item.unit_price || 0) * item.quantity).toFixed(2)} ฿</span>
              </div>
            )
          })}
          <div className="flex justify-between font-bold border-t border-brand-border pt-2">
            <span>รวม (จากระบบ)</span>
            <span className="text-brand-primary">{Number(order.total_amount).toFixed(2)} บาท</span>
          </div>
          {intent?.receipt_url || (order as any).receipt_url ? (
            <div className="text-center pt-2">
              <a href={String(intent?.receipt_url || (order as any).receipt_url)} target="_blank" rel="noopener" className="text-brand-primary hover:underline">ดูใบเสร็จ</a>
            </div>
          ) : null}
        </div>
      </div>

      {/* R70 (Owner "ลูกค้า … ไม่มีกล่องข้อความโต้ตอบ"): แชตออเดอร์บนหน้าติดตาม —
          thread เดียวกับ OrdersPage/POS/ไรเดอร์ (m183 แจ้งเตือนครบทุกฝั่ง) ·
          แสดงเฉพาะผู้ล็อกอิน (ผู้เยี่ยมชมยืนยันด้วยเบอร์ = ยังไม่มีตัวตนฝั่ง RLS แชต) */}
      {isAuthenticated && (
        <div className="card mt-6" data-testid="track-order-chat">
          <h3 className="font-bold text-brand-accent mb-2">💬 แชตกับร้าน/ไรเดอร์</h3>
          <p className="text-xs text-brand-muted mb-2">ถาม-ตอบรายละเอียดออเดอร์นี้ได้เลย — ร้าน/ไรเดอร์ตอบกลับในแชตนี้</p>
          <OrderChatPanel orderNumber={order.order_number} role="customer" />
        </div>
      )}

      {/* Rating prompt — only when the SERVER says delivered */}
      {status === 'delivered' && (
        <div className="card mt-6 bg-gradient-to-r from-yellow-50 to-orange-50 text-center">
          <MascotBadge pose="bye" size="lg" alt="Bite the mascot waving goodbye - thank you" className="mx-auto mb-2" loading="eager" />
          <h3 className="font-bold text-brand-accent mb-2">รีวิวประสบการณ์ของคุณ</h3>
          {/* R88/D6d: ลิงก์ไปหน้ารีวิวของ "เมนูในออเดอร์นี้" จริง (ฟอร์มผูกออเดอร์ delivered นี้) —
              ไม่ใช่ /reviews หน้าเปล่า · ไม่มีรายการ = ไปหน้ารวม (โหลดฟีดทั้งหน้าแล้ว) */}
          {(order.items || []).length > 0 ? (
            <div className="flex flex-wrap justify-center gap-2">
              {(order.items || []).map((item, i) => (
                <Link
                  key={item.product_id + '-review-' + i}
                  to={`/reviews/${item.product_id}`}
                  className="btn btn-primary btn-sm"
                  data-testid={`track-review-link-${item.product_id}`}
                >
                  ✍️ รีวิว {item.product_name}
                </Link>
              ))}
            </div>
          ) : (
            <Link to="/reviews" className="btn btn-primary">ไปเขียนรีวิว</Link>
          )}
        </div>
      )}
    </div>
  )
}
