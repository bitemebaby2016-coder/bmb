// ============================================
// Bite Me Baby — Checkout (Phase 3B · ONE canonical order path)
// ============================================
// SAME_DAY and PRE_ORDER both create the order through RPC
// `create_order_with_items_i` (migration 025 v3 + 124 — p_order_mode/
// p_scheduled_date + p_client_submit_key double-submit protection).
// Server authority kept intact: round status/cutoff/capacity, product mode
// gate, prices, promotion, delivery fee/tier. Client-side numbers are
// DISPLAY ONLY. Round ids come from the DB (`round-YYYYMMDD-<key>`, 024) —
// the hardcoded morning/round-1 mapping is gone.
// ============================================

import { useState, useEffect, useRef, type ReactNode } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useCartStore, deriveCartMode } from '@/store/cartStore'
import { useAuthStore } from '@/store/authStore'
import { useNotificationStore } from '@/store/notificationStore'
import { showToast } from '@/components/ui/ToastContainer'
import { createOrderDetailed, orderInputFingerprint, type OrderInput, type OrderResult } from '@/lib/bmbAdminApi_orders'
import { SubmitKeyRing, describeOrderSubmitError } from '@/lib/orderSubmitKey'
import { reverseGeocode } from '@/lib/googleMaps'
import { uploadAddressPhoto, attachAddressPhoto } from '@/lib/addressPhoto'
import { createPaymentIntent, getPaymentIntents } from '@/lib/paymentGateway'
import { isOmiseConfigured } from '@/lib/omise'
import { writeAuditLog } from '@/lib/auditLog'
import { useLocationStore, isTrustedSource, deliveryPointStatus } from '@/store/locationStore'
// R243: ผูกหนังสือเบอร์ (262) — ดึงที่จำด้วยเบอร์/ชื่อเป็นหลัก + บันทึกทุกออเดอร์ส่งบ้าน (รวม POD เป็นหลัก via trigger)
import { lookupDeliveryPlacesByPhone, recordDeliveryPlace, type DeliveryPlaceRow } from '@/lib/deliveryPlaceBook'
import { SavedPlacesDropdown, toSavedPlaceOptions, type SavedPlaceOption } from '@/components/delivery/SavedPlacesDropdown'
import { loadSavedPlaces } from '@/store/locationBook'
// P2 (Owner OD-2 option A) — Guest Checkout: ยืนยันเบอร์ด้วย OTP แล้วออก session
import { sendGuestCheckoutOtp, createGuestCheckoutSession, describeGuestOtpError } from '@/lib/guestCheckout'
import { resolveAddOnLines, addOnLineTotalFor } from '@/lib/addonDisplay'
import { DistanceChecker } from '@/components/delivery/DistanceChecker'
import { listRoundsForDate, getRoundsForDateAdmin, type DeliveryRoundRow } from '@/lib/bmbAdminApi_rounds'
import { haversineDistanceKm } from '@/lib/deliveryRouter'
import { getKitchenPoint } from '@/config/kitchenPoint'
import { getPublishedScheduleForDate, mirrorPreOrderScheduleGate, checkModeEligibility, type MenuScheduleRow } from '@/lib/bmbMenuSchedule'
import { getProductScheduleMap, resolveMenuBoundDate, type ProductScheduleMap } from '@/lib/productSchedule'
import { r81Capture } from '@/lib/r81DebugCapture'
import { fetchServerDeliveryFee, feeUiState, summaryFeeState } from '@/lib/deliveryFeeApi'
import { bangkokMsOfDay } from '@/lib/bangkokTime'
import { hoursToMs, withinShopHours } from '@/lib/shopHoursLogic'
import { getBusinessSettings } from '@/lib/bmbAdminApi_settings'
import { isCodEnabled } from '@/lib/codToggle'
import { resolvePublicBranch } from '@/lib/brandResolver'
import { getProducts } from '@/lib/bmbAdminApi_products'
import { revalidateWithCatalog, reportToToastMessage } from '@/lib/cartPersistence'
import { roundBookability, roundStatusLabel, roundCutoffLabel } from '@/lib/deliveryRoundStatus'
import { normalizePromoCode } from '@/lib/promotionClient'
// R21 Phase 2 (Owner 2026-10-29): เพดานส่วนลดรวม คูปอง+แต้ม+referral ≤ 15% ของยอดสินค้า
import { evaluateDiscountGuardrail, evaluateDiscountStacking } from '@/lib/discountGuardrail'
// R49 — Add-on Margin Rules: policy (แอดมินตั้ง) + Margin Protection Guard
// (resolveAddOnLines + getBusinessSettings = import ของเดิมบรรทัด 28/38 — ห้ามซ้ำ)
import { normalizeAddonMarginPolicy, evaluateAddonDiscountGuard, DEFAULT_ADDON_MARGIN_POLICY } from '@/lib/addonMarginGuard'
import { CouponBox, revalidateCouponForSubmit } from '@/components/CouponBox'
import { ReferralBox, revalidateReferralForSubmit } from '@/components/ReferralBox'
import { claimReferralCode, describeReferralClaim } from '@/lib/referralClient'
import { claimAffiliate, takeAffiliateClaimCode, describeAffiliateClaim } from '@/lib/engagementClient'
import { getTrustedGpsLocation } from '@/lib/locationLogin'
import { DeliveryMapPicker } from '@/components/delivery/DeliveryMapPicker'
// N-8 (Owner 2026-11-05): เส้นทาง "รับที่ร้าน" — ตำแหน่งร้าน/รูปหน้าร้านแทนที่อยู่จัดส่ง
import { getStoreFront, getStoreLocation, storeDirectionsUrl, type StoreFrontInfo, type StoreLocation } from '@/lib/storeFront'
import type { OrderMode } from '@/config/platformConfig'
import { usePlatformConfig } from '@/config/platformConfig'
// R208: ไทร์ระยะจัดส่ง (ไรเดอร์ร้าน ≤รัศมี / ร้านเรียกไรเดอร์นอก ≤เพดาน / เกินเพดานรับที่ร้าน)
import { classifyDeliveryTier, deliveryMethodForTier, EXTERNAL_DELIVERY_METHOD } from '@/lib/deliveryTiers'

function todayStr(): string {
  return new Date().toISOString().slice(0, 10)
}

// ✅ WAVE 5A (124) — B5/B10: NEVER a second payment intent for the same order.
// A REPLAYED submit (double-click / retry after timeout) returns the ORIGINAL
// order; the intent is only created when no intent exists yet (timeout gap).
// A read failure falls through to create — a missing intent blocks the
// customer's payment, an extra pending intent is reconcilable by the admin.
// A7(ก.) (2026-10-22): ทุกออเดอร์ต้องมี payment_intents ≥1 เสมอ — ถ้า RPC ตอบ
// failure ชัดเจน ให้ retry อีกหนึ่งครั้งก่อนยอมแพ้ (ห้ามแตะ logic เงินเอง —
// เรียก create_payment_intent_record ทาง createPaymentIntent เดิมเท่านั้น)
async function ensureReplaySafeIntent(
  orderNumber: string,
  amount: number,
  paymentMethod: Parameters<typeof createPaymentIntent>[2],
  replay: boolean,
  metadata: Record<string, any>,
): Promise<Awaited<ReturnType<typeof createPaymentIntent>> | null> {
  if (replay) {
    try {
      const existing = await getPaymentIntents({ orderNumber })
      if (existing.length > 0) return null // original attempt already recorded it
    } catch (e) {
      console.warn('[Checkout] replay intent check failed (creating to avoid unpaid gap):', e)
    }
  }
  const first = await createPaymentIntent(orderNumber, amount, paymentMethod, metadata)
  if (first && first.success === false) {
    console.warn('[Checkout] payment intent create reported failure — retrying once (A7 ก.):', first.error)
    return (await createPaymentIntent(orderNumber, amount, paymentMethod, metadata)) ?? first
  }
  return first
}

// UXSWEEP P2-3 (R210): แถบยืนยันสั่งซื้อมือถือ — ปุ่มยืนยันหลักอยู่ท้ายฟอร์มยาวมาก
//   ลูกค้าบนมือถือต้องเลื่อนสุดจึงกดได้ · แถบนี้ (จอ <lg) โชว์ยอดรวม + ปุ่ม handler/
//   disabled/label ชุดเดียวกับปุ่มหลักเป๊ะ (ส่ง label จาก parent คำนวณครั้งเดียว) และ
//   publish ความสูงเข้า --bmb-sticky-h แบบ StickyCartBar เพื่อให้ Footer clearance
//   หลบแถบนี้อัตโนมัติ · pr-24 กันมาสคอตลอย (Layout, z-95 มุมขวาล่าง) ทับปลายปุ่ม
function CheckoutStickyBar({ total, disabled, label, onPlaceOrder }: { total: number; disabled: boolean; label: ReactNode; onPlaceOrder: () => void }) {
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = barRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const publish = () => document.documentElement.style.setProperty('--bmb-sticky-h', `${el.offsetHeight}px`)
    publish()
    const ro = new ResizeObserver(publish)
    ro.observe(el)
    return () => {
      ro.disconnect()
      document.documentElement.style.removeProperty('--bmb-sticky-h')
    }
  }, [])

  return (
    <div ref={barRef} className="lg:hidden fixed inset-x-0 z-40 border-t border-brand-border bg-brand-surface/95 backdrop-blur" style={{ bottom: 'var(--bmb-bottom-nav-h, 0px)' }} data-testid="checkout-sticky-bar">
      <div className="flex items-center gap-3 px-4 py-3 pr-24 max-w-7xl mx-auto">
        <div className="min-w-0 shrink-0">
          <p className="text-xs text-brand-muted leading-tight">รวมทั้งหมด</p>
          <p className="font-bold text-brand-primary truncate" data-testid="checkout-sticky-total">฿{total.toFixed(2)}</p>
        </div>
        <button type="button" onClick={onPlaceOrder} data-testid="checkout-sticky-place-order" disabled={disabled} className="btn btn-primary flex-1 min-h-[48px] disabled:opacity-50 disabled:cursor-not-allowed">
          {label}
        </button>
      </div>
    </div>
  )
}

export function CheckoutPage() {
  const navigate = useNavigate()
  const { items, subtotal, discount, total, clearCart, isHydrated, couponCode, pointsRedemption } = useCartStore()
  // R49 — เพดานส่วนลด/กฎแอดออน = business_settings.addon_margin_policy (แอดมินตั้ง · default 15 = ไม่ hardcode)
  const [ampPolicy, setAmpPolicy] = useState(DEFAULT_ADDON_MARGIN_POLICY)
  useEffect(() => {
    void getBusinessSettings()
      .then((s) => setAmpPolicy(normalizeAddonMarginPolicy(s?.addon_margin_policy)))
      .catch(() => undefined)
  }, [])
  // R21 Phase 2 — cart guardrail: คูปอง (ปัจจุบัน) + แต้ม + referral (เมื่อมีในรอบถัดไป)
  // ห้ามรวมกันเกิน ampPolicy.maxDiscountPct% ของ "ยอดรวมสินค้า" — pure check ต่อ render (ตัวเลขจิ๋ว ไม่ต้อง memo)
  const discountGuard = evaluateDiscountGuardrail(subtotal, { coupon: discount }, ampPolicy.maxDiscountPct)
  // R49 — Margin Protection Guard: ส่วนลด pro-rata ที่แตะยอดแอดออน ห้ามเกินเพดานที่แอดมินตั้ง
  // (กันคูปองท้ายบิลกัดกำไรแอดออนจนติดลบ — cost=0 ใช้เพดาน % · กรอก cost ที่ AddonsEditor = floor คุมซ้ำ)
  // R151: ยอดแอดออน = ราคาบรรทัดจริง (คูณจำนวน) + ต้นทุนจริงจาก addon.cost × จำนวนที่เลือก × qty
  const addonSubtotal = items.reduce((sum, i) => sum + addOnLineTotalFor(i), 0)
  const addonCostTotal = items.reduce((sum, i) => {
    const defs = Array.isArray(i.product.addons) ? i.product.addons : []
    const qty = Math.max(1, Number(i.quantity) || 1)
    return sum + resolveAddOnLines(i.product, i.customizations, qty).reduce((a, line) => {
      const def = defs.find((d) => String(d.id) === line.addonId)
      const unitCost = Number(def?.cost) || 0
      return a + unitCost * line.units * qty
    }, 0)
  }, 0)
  const addonGuard = evaluateAddonDiscountGuard(addonSubtotal, addonCostTotal, subtotal, discountGuard.totalDiscount, ampPolicy)
  // [Task 1 · Owner 2026-10-29] กฎห้ามซ้อน: โค้ดคูปองส่วนลดหลัก ✗ การแลกแต้มลดเงินสด
  // ในบิลเดียวกัน (Wallet Credit = payment-side ไม่เข้ากฎนี้) — pointsRedemption ยังเป็น 0
  // จนกว่าจะมีฟีเจอร์แลกเป็นเงิน กฎนี้ให้ผลทันทีที่ค่า > 0 โดยไม่ต้องแก้ไฟล์นี้อีก
  const stackGuard = evaluateDiscountStacking({ coupon: discount, points: pointsRedemption })
  const customer = useAuthStore((s) => s.customer)
  const justPlaced = useRef(false)

  // ✅ R5c (Owner 2026-10-23): โหมดออเดอร์ = ผลจากเนื้อตะกร้า (ไม่มีปุ่มสลับโหมด/ป๊อปอัปล้างตะกร้า)
  // - มีเมนูจากปฏิทินแอดมิน (เพิ่มแบบ "จองล่วงหน้า") ≥ 1 ชิ้น → ทั้งตะกร้า = PRE_ORDER
  //   (สินค้าทั่วไปติดไปกับรอบพรีออเดอร์ในออเดอร์เดียว รับพร้อมกันที่รอบนั้น)
  // - ไม่มีเมนูปฏิทินในตะกร้า = สั่งวันนี้เท่านั้น (ไม่มีพรีออเดอร์วันอิสระ — deep link ?mode= ไม่เปลี่ยนโหมด)
  const orderMode: OrderMode = deriveCartMode(items) ?? 'SAME_DAY'
  const today = todayStr()

  // ✅ R5 (Owner 2026-10-23): วันจัดส่งของเมนูรอบพิเศษ "ถูกกำหนดโดยปฏิทินแอดมิน"
  // (ป้ายมุมเมนู = ProductScheduleMap) — ล็อกวันอัตโนมัติ ลูกค้าเลือกเฉพาะรอบจัดส่ง
  const [scheduleMap, setScheduleMap] = useState<ProductScheduleMap>({})
  useEffect(() => {
    let alive = true
    void getProductScheduleMap().then((m) => { if (alive) setScheduleMap(m) })
    return () => { alive = false }
  }, [])
  const menuBound = resolveMenuBoundDate(items.map((i) => ({ product_id: i.product.id })), scheduleMap)
  // R5c: วันจัดส่ง = วันเมนูจากป้ายปฏิทินเท่านั้น (ไม่มีช่องเลือกวันอิสระ)
  const scheduledDate = orderMode === 'PRE_ORDER' ? (menuBound.date ?? '') : today
  const [rounds, setRounds] = useState<DeliveryRoundRow[]>([])
  const [selectedRoundId, setSelectedRoundId] = useState('')
  const [resolvedBranchId, setResolvedBranchId] = useState<string | null>(null) // TEN-07: resolve from round
  const [serverFee, setServerFee] = useState<number | null>(null)
  const [feeSource, setFeeSource] = useState<'server' | 'local-mirror' | 'error' | null>(null)
  const [cutoffHours, setCutoffHours] = useState(2) // order_policy.cutoff_hours — ปิดรอบพรีออเดอร์ (ชม. ก่อนส่ง)
  // SYNC (Owner 2026-10-26): business_settings.hours + operating_hours — เซมเดย์นอกเวลา/ปิดโหมด = สั่งไม่ได้
  const [shopHours, setShopHours] = useState<{ open: string; close: string } | null>(null)
  const [operatingHours, setOperatingHours] = useState<Record<string, boolean> | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<'promptpay_qr' | 'cash_on_delivery' | 'credit_card'>('promptpay_qr')
  // R86 (Owner 2026-11-08: "ระบบจ่ายเงิน ซ่อนแบบ COD ไว้") — default = ซ่อน
  // (false ตั้งแต่ first paint · เปิดแสดงเมื่อ business_settings.cod_enabled.enabled = true)
  const [codEnabled, setCodEnabled] = useState(false)
  // ✅ 127 pickup fulfillment: 'delivery' (เดิม) | 'pickup' (รับที่ร้าน, ค่าส่ง 0)
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery')
  // R208: ค่ากลางจากแอดมิน (delivery_policy ผ่าน platformConfig) — ห้าม hardcode 3.5/10 ในหน้านี้
  const platformConfig = usePlatformConfig()
  const biteRadiusKm = platformConfig.delivery.biteDriveMaxDistanceKm
  const maxServiceKm = platformConfig.delivery.maxServiceKm ?? 10
  // R208: ลูกค้าเลือก "ให้ร้านเรียกไรเดอร์ให้" ในป๊อบอัพแล้ว (จำเป็นก่อนยืนยันสั่งไทร์ external)
  const [externalDeliveryAck, setExternalDeliveryAck] = useState(false)
  // R208: ป๊อบอัพโผล่ครั้งเดียวต่อ "แถบระยะ+พิกัด" — ปิดแล้วไม่เด้งซ้ำจนกว่าจะย้ายหมุดข้ามแถบ
  const [tierPopupDismissedKey, setTierPopupDismissedKey] = useState('')
  // R65 (Owner 2026-11-03): นอกเวลาเปิดร้าน + pickup = กรณีพิเศษที่ "ลูกค้าแจ้งเป็น notice"
  // ตอนสั่ง → ติ๊กยืนยันก่อนส่ง + แนบเข้า special_instructions (พิมพ์ช่อง Notice สติกเกอร์)
  const [pickupOutsideAck, setPickupOutsideAck] = useState(false)
  // บังคับโชว์ช่องยืนยันเมื่อ submit แล้วเจอว่านอกเวลาแต่ UI ยังไม่ทัน re-render
  const [pickupOutsideUi, setPickupOutsideUi] = useState(false)
  // N-8: ข้อมูลหน้าร้านสำหรับโหมด "รับที่ร้าน" (โหลดเฉพาะตอนเลือก pickup · READ-ONLY)
  const [storeFront, setStoreFront] = useState<StoreFrontInfo>({ description: '', photos: [] })
  const [storeLoc, setStoreLoc] = useState<StoreLocation | null>(null)
  useEffect(() => {
    if (fulfillment !== 'pickup') return
    let alive = true
    void Promise.all([getStoreFront(), getStoreLocation()]).then(([f, l]) => {
      if (!alive) return
      setStoreFront(f)
      setStoreLoc(l)
    })
    return () => {
      alive = false
    }
  }, [fulfillment])
  // CR-2 P0: delivery point = candidate until the customer confirms it.
  // Trusted prefill ONLY (saved provenance gps/manual); kitchen/IP never pre-fill.
  const [deliveryAddress, setDeliveryAddress] = useState<{
    latitude: number | null
    longitude: number | null
    detail: string
    source: '' | 'gps' | 'manual' | 'saved'
    provenance: '' | 'gps' | 'manual'
    confirmed: boolean
  }>(() => {
    const saved = useLocationStore.getState().location
    const savedProvenance = saved?.provenance ?? saved?.source
    const trusted = isTrustedSource(savedProvenance) && saved?.latitude !== 0 && saved?.longitude !== 0
    return {
      latitude: trusted ? saved.latitude : null,
      longitude: trusted ? saved.longitude : null,
      detail: saved?.addressDetail ?? '',
      source: trusted ? ('saved' as const) : ('' as const),
      // CR-2 correction: keep the ORIGINAL provenance of a saved point
      // (gps/manual) — it stays 'saved' for display and is never relabeled 'gps'.
      provenance: trusted && (savedProvenance === 'gps' || savedProvenance === 'manual') ? savedProvenance : '',
      confirmed: false, // saved point still needs an explicit confirmation
    }
  })
  // R208: ไทร์ระยะจากหมุดที่ลูกค้ายืนยัน (haversine จากจุดครัว — ตัวเลขฝั่ง client เป็น display/gate
  // เท่านั้น เซิร์ฟเวอร์ตัดสินไทร์+ค่าส่งซ้ำตอนสร้างออเดอร์เสมอ)
  // R251: พิกัดร้าน = platformConfig.kitchen (hydrate business_settings.kitchen_location)
  // — แหล่งเดียวกับที่เซิร์ฟเวอร์คิดค่าส่ง (เดิมใช้ค่าคงที่ตอน build → แอดมินแก้แล้วเว็บไม่เปลี่ยน)
  const deliveryDistanceKm =
    deliveryAddress.latitude != null && deliveryAddress.longitude != null
      ? haversineDistanceKm(platformConfig.kitchen.latitude, platformConfig.kitchen.longitude, deliveryAddress.latitude, deliveryAddress.longitude)
      : null
  const deliveryTier = deliveryDistanceKm != null ? classifyDeliveryTier(deliveryDistanceKm, biteRadiusKm, maxServiceKm) : 'own'
  const tierBandKey =
    deliveryDistanceKm != null
      ? `${deliveryTier}:${deliveryDistanceKm.toFixed(1)}:${deliveryAddress.latitude},${deliveryAddress.longitude}`
      : ''
  // ย้ายหมุดออกจากไทร์ external = ล้างคำยืนยันเดิม (ต้องเลือกใหม่ถ้ากลับเข้าไทร์ไกลอีกครั้ง)
  useEffect(() => {
    if (deliveryTier !== 'external') setExternalDeliveryAck(false)
  }, [deliveryTier])
  const [locating, setLocating] = useState(false)
  // R243: ที่จำไว้หลายที่ใต้เบอร์เดียว (POD ขึ้นก่อน) — ดึงด้วยเบอร์บัญชี (customer.phone) เป็นหลัก ชื่อเป็นสำรอง
  const [savedPlaceRows, setSavedPlaceRows] = useState<DeliveryPlaceRow[]>([])
  const [savedPlacePick, setSavedPlacePick] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [daySchedule, setDaySchedule] = useState<MenuScheduleRow[]>([]) // CAT-02: published schedule mirror for the selected date

  // ---- P2 (Owner OD-2 option A) — Guest Checkout ----
  // ลูกค้าใหม่สั่งได้โดย "ไม่ต้องสมัครสมาชิกเต็มรูปแบบ": ยืนยันเบอร์ด้วย OTP
  // แล้วระบบออก session ให้เรียก create_order_with_items (authenticated) ได้ตามเดิม
  // **ไม่แก้** RPC / Payment Authority / Order State Machine ใด ๆ
  const [gOtpSent, setGOtpSent] = useState(false)
  const [gOtpCode, setGOtpCode] = useState('')
  const [gPhone, setGPhone] = useState('')
  const [gName, setGName] = useState('')
  const [gSending, setGSending] = useState(false)
  const [gSubmitting, setGSubmitting] = useState(false)
  const [gError, setGError] = useState('')

  async function handleGuestSendOtp(e: React.FormEvent) {
    e.preventDefault()
    if (gSending) return
    setGError('')
    setGSending(true)
    const res = await sendGuestCheckoutOtp(gPhone)
    setGSending(false)
    if (!res.ok) {
      setGError(describeGuestOtpError(res.error))
      return
    }
    setGOtpSent(true)
    showToast('ส่งรหัสยืนยันทาง SMS แล้ว', 'success')
  }

  async function handleGuestVerify(e: React.FormEvent) {
    e.preventDefault()
    if (gSubmitting) return
    setGError('')
    setGSubmitting(true)
    const res = await createGuestCheckoutSession({
      phone: gPhone,
      otpCode: gOtpCode,
      name: gName,
      addressDetail: useLocationStore.getState().location?.addressDetail ?? '',
    })
    setGSubmitting(false)
    if (!res.ok) {
      setGError(describeGuestOtpError(res.error))
      return
    }
    showToast('ยืนยันตัวตนสำเร็จ — ดำเนินการสั่งซื้อต่อได้เลย', 'success')
    // หลัง setSession ใน createGuestCheckoutSession ตัว `customer` จะถูก
    // เติมโดย authStore.checkAuth -> component re-render เข้าสู่ฟอร์มสั่งซื้อปกติ
    void useAuthStore.getState().checkAuth()
  }

  // ✅ Canonical rounds for the selected date (deterministic ids, DB authority).
  // Owner 2026-10-17 "รอบส่งมั่ว": auto-select the FIRST still-bookable round —
  // rows past cutoff/delivery window show as disabled (display mirror only; the
  // create RPC remains the authority and re-checks everything at order time).
  // R63c (2026-11-23): PRE_ORDER ใช้ getRoundsForDateAdmin แสดงทุกรอบ (รวม status='closed')
  // เพื่อให้ลูกค้าเห็นรอบที่ปิดแล้วเป็น disabled/เทา — SAME_DAY คงเดิม (auto-select)
  useEffect(() => {
    if (!customer) return // guests are redirected above — skip fetch (no 401 noise)
    let active = true
    void (async () => {
      // D-P1B-01 (สอบสวนแล้ว): รอบของ "วันที่ผ่านไปแล้ว" ห้ามดึง/เลือก —
      // roundBookability ไม่รู้จักวันที่ (isToday=false = open เสมอ) → เกทที่นี่
      // (server enforce_pre_order_window: ERR_PRE_ORDER_DATE_INVALID เป็นด่านจริง)
      if (orderMode === 'PRE_ORDER' && scheduledDate && scheduledDate < todayStr()) {
        setRounds([])
        setSelectedRoundId('')
        return
      }
      // PRE_ORDER: ใช้ all rounds (รวม closed) เพื่อแสดงสถานะครบ · SAME_DAY: active-only เหมือนเดิม
      const list = orderMode === 'PRE_ORDER'
        ? await getRoundsForDateAdmin(scheduledDate)
        : await listRoundsForDate(scheduledDate)
      if (!active) return
      setRounds(list)
      setSelectedRoundId((prev) => {
        const isToday = scheduledDate === todayStr()
        const opts = { isToday, mode: orderMode, preOrderCutoffHours: cutoffHours, shopHoursMs: hoursToMs(shopHours), operatingHours }
        // R65 (Owner 2026-11-03): pickup SAME_DAY = ไม่ผูกกับรอบ — เลือกตาม
        // "เวลาปัจจุบัน" (ดีฟอลต์รอบสำหรับพิมพ์สติกเกอร์) · เกทเดียวที่ยังกัน =
        // ความจุ (server engine คง gates ครบ) · ไม่สน shop-hours/round-key
        // (server 184 ข้ามให้เฉพาะธุรกรรม pickup) · PRE_ORDER ยังใช้ rules เดิม
        if (fulfillment === 'pickup' && orderMode !== 'PRE_ORDER') {
          const notFull = (r: DeliveryRoundRow) =>
            !(Number(r.max_capacity) > 0 && Number(r.current_count) >= Number(r.max_capacity))
          const prevPickup = list.find((r) => r.id === prev)
          if (prevPickup && notFull(prevPickup)) return prevPickup.id
          const nowPickup = new Date()
          const nowMinPickup = nowPickup.getHours() * 60 + nowPickup.getMinutes()
          const inWindow = list.find((r) => {
            if (!notFull(r)) return false
            const [sh, sm] = String(r.delivery_start).slice(0, 5).split(':').map(Number)
            const [eh, em] = String(r.delivery_end).slice(0, 5).split(':').map(Number)
            return nowMinPickup >= sh * 60 + sm && nowMinPickup <= eh * 60 + em
          })
          if (inWindow) return inWindow.id
          return list.find(notFull)?.id ?? ''
        }
        const prevRow = list.find((r) => r.id === prev)
        if (prevRow && roundBookability(prevRow, opts) === 'open') return prev
        // Owner 2026-10-19: same-day "จัดส่งทันที" — เลือกรอบที่เวลาปัจจุบันอยู่ใน
        // หน้าต่างจัดส่งก่อน (ส่งเลย) ถ้าไม่มีค่อยใช้รอบเปิดถัดไป (อัตโนมัติเสมอ)
        const now = new Date()
        const nowMin = now.getHours() * 60 + now.getMinutes()
        const inWindow = list.find((r) => {
          if (roundBookability(r, opts) !== 'open') return false
          const [sh, sm] = String(r.delivery_start).slice(0, 5).split(':').map(Number)
          const [eh, em] = String(r.delivery_end).slice(0, 5).split(':').map(Number)
          return nowMin >= sh * 60 + sm && nowMin <= eh * 60 + em
        })
        if (inWindow) return inWindow.id
        return list.find((r) => roundBookability(r, opts) === 'open')?.id ?? ''
      })
    })()
    return () => { active = false }
    // R65: fulfillment เป็น deps — สลับ delivery↔pickup ต้องเลือกใหม่ตาม rules ของฝั่งนั้น
  }, [scheduledDate, customer, orderMode, cutoffHours, shopHours, operatingHours, fulfillment])

  // ✅ CAT-02: canonical published menu schedule for the selected PRE_ORDER date.
  // DISPLAY MIRROR ONLY — server (trg_menu_gate, migration 039) re-decides at order time.
  useEffect(() => {
    if (!customer) { setDaySchedule([]); return } // guest redirect above — no fetch
    if (orderMode !== 'PRE_ORDER') { setDaySchedule([]); return }
    let active = true
    void (async () => {
      const rows = await getPublishedScheduleForDate(scheduledDate)
      if (!active) return
      setDaySchedule(rows)
    })()
    return () => { active = false }
  }, [orderMode, scheduledDate, customer])

  // ✅ Server-authoritative delivery fee display (DEL-01 / migration 020 RPC).
  // CR-2 P2: no silent zero fee — error quotes render as an explicit error state;
  // debounced + keyed on the item COUNT (not the items array identity) so
  // unrelated cart re-renders cannot spam the RPC.
  const itemCount = Math.max(1, items.reduce((s, i) => s + i.quantity, 0))
  const [feeRetry, setFeeRetry] = useState(0)
  const feeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!customer) return // guest redirect above — skip fee RPC (no 401 noise)
    if (fulfillment === 'pickup') {
      // ✅ 127 PICKUP POLICY: delivery_fee = 0 — no fee RPC, no address needed.
      setServerFee(0)
      setFeeSource('server')
      useCartStore.getState().setDeliveryFee(0)
      return
    }
    if (deliveryAddress.latitude == null || deliveryAddress.longitude == null) {
      // no candidate point yet — do NOT call the RPC (would only error)
      setServerFee(null)
      setFeeSource(null)
      return
    }
    // R208: เกินเพดานพื้นที่ให้บริการ = ส่งไม่ได้ตั้งแต่ต้น — ไม่ต้องถามค่าส่ง (กัน error state หลอกตา)
    if (deliveryTier === 'pickup_only') {
      setServerFee(null)
      setFeeSource(null)
      return
    }
    let active = true
    if (feeTimerRef.current) clearTimeout(feeTimerRef.current)
    feeTimerRef.current = setTimeout(() => {
      void (async () => {
        // Owner 2026-10-20 "ค่าส่งต้องซิงค์กับที่แอดมินตั้ง": ส่งระยะที่ลูกค้าเห็น
        // (haversine จากจุดครัวเดียวกับที่แสดงบนแผนที่) เข้า RPC ด้วย — server จะใช้
        // เลขนี้เลือก zone ตรงกับ delivery_zones ที่แอดมินตั้ง ไม่หล่นสูตร legacy
        const q = await fetchServerDeliveryFee({
          dropoffLatitude: deliveryAddress.latitude,
          dropoffLongitude: deliveryAddress.longitude,
          // R208: ไทร์ไกลถามราคาด้วย method ของไรเดอร์นอก — server คืนราคาโซนที่แอดมินตั้งเป๊ะ ๆ
          deliveryMethod: deliveryTier === 'external' ? EXTERNAL_DELIVERY_METHOD : 'self_delivery',
          itemsCount: itemCount,
          // R199: ส่งยอดรวมสินค้าไปด้วย — ครบเกณฑ์ส่งฟรีที่แอดมินตั้ง (enforced) server คืน 0 ให้ตรงกับตอนสร้างออเดอร์ถาวร
          subtotal,
          distanceKm: haversineDistanceKm(
            getKitchenPoint().latitude, getKitchenPoint().longitude,
            deliveryAddress.latitude as number, deliveryAddress.longitude as number,
          ),
        })
        if (!active) return
        setServerFee(q.delivery_fee)
        setFeeSource(q.source)
        // DISPLAY ONLY — the server re-derives the fee again inside the create RPC.
        if (q.delivery_fee != null) useCartStore.getState().setDeliveryFee(q.delivery_fee)
      })()
    }, 500)
    return () => {
      active = false
      if (feeTimerRef.current) clearTimeout(feeTimerRef.current)
    }
  }, [deliveryAddress.latitude, deliveryAddress.longitude, itemCount, subtotal, customer, feeRetry, fulfillment, deliveryTier])

  // order_policy display values (cutoff_hours = ปิดรอบพรีออเดอร์ ก่อนส่ง — โชว์/mirror ฝั่ง client).
  useEffect(() => {
    void (async () => {
      const s = await getBusinessSettings()
      const policy = (s?.order_policy ?? {}) as Record<string, any>
      const raw = Number(policy.cutoff_hours)
      if (Number.isFinite(raw) && raw >= 0) setCutoffHours(raw)
      // SYNC (Owner 2026-10-26): ดึงเวลาเปิด/ปิด + ปุ่มเปิด/ปิด จาก business_settings ชุดเดียวกัน
      const sh = (s?.hours ?? null) as { open?: string; close?: string } | null
      if (sh && typeof sh.open === 'string' && typeof sh.close === 'string') setShopHours({ open: sh.open, close: sh.close })
      setOperatingHours((s?.operating_hours ?? null) as Record<string, boolean> | null)
      setCodEnabled(isCodEnabled(s))
    })()
  }, [])

  // R243: เปิดหน้า Checkout (ส่งบ้าน) = ดึงที่จำด้วยเบอร์บัญชีมาเติมอัตโนมัติ + ให้เลือกผ่านดรอปดาวน์
  // เบอร์ว่าง/หนังสือยังไม่ apply/RLS ไม่เห็น = [] เงียบ ๆ ไม่บล็อกการสั่ง (พิกัดในเครื่องจาก locationStore ยังใช้ distance/fee ตามเดิม)
  useEffect(() => {
    const phone = customer?.phone ?? ''
    if (!phone || fulfillment !== 'delivery') return
    let alive = true
    void lookupDeliveryPlacesByPhone(phone).then((rows) => {
      if (!alive) return
      setSavedPlaceRows(rows)
      const latest = rows[0]
      if (latest && latest.latitude != null && latest.longitude != null) {
        setDeliveryAddress((a) => {
          const hasCurrent = a.latitude != null && a.longitude != null
          if (hasCurrent) return a // ไม่ทับพิกัดที่ลูกค้ายืนยัน/ปักเองในรอบนี้
          return { ...a, latitude: Number(latest.latitude), longitude: Number(latest.longitude), detail: a.detail.trim() ? a.detail : (latest.address_text ?? a.detail), source: 'saved', provenance: 'manual', confirmed: false }
        })
        setSavedPlacePick(`srv:${latest.id}`)
      }
    })
    return () => { alive = false }
  }, [customer?.phone, fulfillment])

  function handleSelectSavedPlace(opt: SavedPlaceOption) {
    setSavedPlacePick(opt.id)
    if (opt.latitude != null && opt.longitude != null) {
      setDeliveryAddress((a) => ({ ...a, latitude: opt.latitude, longitude: opt.longitude, detail: opt.addressText || opt.label || a.detail, source: 'saved', provenance: 'manual', confirmed: false }))
    } else if (opt.addressText) {
      setDeliveryAddress((a) => ({ ...a, detail: opt.addressText }))
    }
  }
  // CR-2 P0: TRUSTED GPS ONLY — no IP-geo, no kitchen fallback, honest toast.
  async function handleUseGps() {
    setLocating(true)
    r81Capture('gps_tap', 'normal_browser')
    try {
      const loc = await getTrustedGpsLocation()
      if (!loc) {
        showToast('📍 ไม่สามารถระบุตำแหน่งจาก GPS ได้ — กรุณาปักหมุดบนแผนที่หรือกรอกพิกัดเอง', 'error')
        document.getElementById('checkout-map-picker')?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
        return
      }
      setDeliveryAddress((a) => ({ ...a, latitude: loc.latitude, longitude: loc.longitude, source: 'gps', provenance: 'gps', confirmed: true }))
      // R48 (Owner: "ลูกค้ากด use location แล้ว ให้เติมที่อยู่จัดส่งอัตโนมัติด้วย"):
      // ดึงที่อยู่จากพิกัดทันที (Google fail → Nominatim fallback ภายใน reverseGeocode)
      // เติมเฉพาะช่อง detail ยังว่าง — ที่อยู่ที่ลูกค้าพิมพ์เองไม่ถูกเขียนทับ
      const hadDetail = deliveryAddress.detail.trim().length > 0
      void (async () => {
        const geo = await reverseGeocode(loc.latitude, loc.longitude)
        if (!hadDetail && geo?.formattedAddress) {
          setDeliveryAddress((a) => (a.detail.trim() ? a : { ...a, detail: geo.formattedAddress }))
          showToast('📍 ตำแหน่งจาก GPS + เติมที่อยู่อัตโนมัติให้แล้ว — ตรวจ/แก้ไขกดสั่งซื้อได้เลย', 'success')
        }
      })()
      showToast('📍 ตำแหน่งจาก GPS — ปรับหมุดบนแผนที่ได้ หรือกดสั่งซื้อได้เลย', 'success')
    } finally {
      setLocating(false)
    }
  }

  // CR-2 P1: candidate pin from the map / manual fallback — requires confirmation.
  function handleMapPick(lat: number, lng: number) {
    setDeliveryAddress((a) => ({ ...a, latitude: lat, longitude: lng, source: 'manual', provenance: 'manual', confirmed: false }))
  }

  // R10 (Owner 2026-10-27): ปุ่มถ่าย/แนบรูป "ที่อยู่ลูกค้า" — ถ่ายรูปหน้าบ้าน/จุดส่งให้
  // ไรเดอร์เห็น · upload ทันทีที่เลือก (path ใต้โฟลเดอร์ตัวเอง) · ผูกเข้าออเดอร์ตอนสั่งสำเร็จ
  const photoCamRef = useRef<HTMLInputElement>(null)
  const photoGalRef = useRef<HTMLInputElement>(null)
  const [addressPhoto, setAddressPhoto] = useState<{ path: string; preview: string } | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)

  async function handlePickAddressPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // เลือกไฟล์เดิมซ้ำได้
    if (!file) return
    if (!file.type.startsWith('image/')) { showToast('ไฟล์ต้องเป็นรูปภาพ', 'error'); return }
    setPhotoBusy(true)
    try {
      const { supabase } = await import('@/lib/supabase')
      const uid = (await supabase.auth.getSession()).data.session?.user?.id ?? 'guest'
      const up = await uploadAddressPhoto(file, uid)
      if (!up.ok || !up.path) {
        showToast(`อัปโหลดรูปที่อยู่ไม่สำเร็จ: ${up.error || 'ไม่ทราบสาเหตุ'} — ลองใหม่ได้`, 'error')
        return
      }
      setAddressPhoto({ path: up.path, preview: URL.createObjectURL(file) })
      showToast('📷 แนบรูปที่อยู่แล้ว — รูปนี้จะส่งไปกับออเดอร์ให้ไรเดอร์เห็น', 'success')
    } catch (err) {
      showToast(`อัปโหลดรูปที่อยู่ไม่สำเร็จ (${String((err as Error)?.message || err).slice(0, 60)})`, 'error')
    } finally {
      setPhotoBusy(false)
    }
  }

  function handleConfirmLocation() {
    // CR-2 correction: trust/confirmation is decided by deliveryPointStatus —
    // a saved point keeps its provenance ('saved' + gps/manual origin) and is
    // confirmed as-is; nothing is ever relabeled as 'gps' here.
    const st = deliveryPointStatus(deliveryAddress)
    if (!st.confirmable) {
      // R44 T10 (Owner: "ยืนยันตำแหน่งกดแล้วเงียบ") — ห้าม return เงียบ: บอกเหตุผลจริง
      showToast(
        !st.hasPoint
          ? 'ยังไม่มีพิกัดจัดส่ง — กรอกช่องละติจูด/ลองจิจูดแล้วกด "ใช้พิกัดนี้" หรือกดปุ่ม GPS ก่อน'
          : 'พิกัดนี้ยังยืนยันไม่ได้ — รอระบบตรวจสอบสักครู่แล้วกดยืนยันใหม่',
        'error',
      )
      return
    }
    setDeliveryAddress((a) => ({ ...a, confirmed: true }))
    showToast('✅ ยืนยันตำแหน่งจัดส่งแล้ว — ค่าจัดส่งคำนวณด้านล่าง', 'success')
    // Owner 2026-10-27: พรีออเดอร์ต้องมีที่อยู่ไม่ว่าง (server trigger
    // validate_pre_order_delivery = ERR_PRE_ORDER_REQUIRES_ADDRESS) — ถ้าลูกค้า
    // ยังไม่พิมพ์รายละเอียดที่อยู่ ให้เติมจากที่อยู่ของหมุดแผนที่ให้อัตโนมัติ
    if (!deliveryAddress.detail.trim() && deliveryAddress.latitude != null && deliveryAddress.longitude != null) {
      const lat = deliveryAddress.latitude
      const lng = deliveryAddress.longitude
      void (async () => {
        const geo = await reverseGeocode(lat, lng)
        if (geo?.formattedAddress) {
          setDeliveryAddress((a) => (a.detail.trim() ? a : { ...a, detail: geo.formattedAddress }))
        }
      })()
    }
  }

  // TEN-07: Resolve branch_id from selected delivery_round for multi-branch routing
  useEffect(() => {
    if (!selectedRoundId || !customer) { setResolvedBranchId(null); return }
    const resolve = async () => {
      const branch = await resolvePublicBranch({ urlParams: { roundId: selectedRoundId } })
      // CI fix (2026-10-24 handoff task 1): resolver MAY return null (tests mock
      // it as null; production falls back to an object) — never dereference raw.
      setResolvedBranchId(branch?.branch_id ?? null)
    }
    resolve()
  }, [selectedRoundId, customer])

  // D01: revalidate the (possibly persisted) cart against the CURRENT trusted
  // catalog before checkout — removed/unavailable items are dropped with an
  // explicit notice; canonical store pricing recalculates; the server stays
  // the final authority at order creation.
  const revalidatedRef = useRef(false)
  useEffect(() => {
    if (!customer || revalidatedRef.current) return
    if (useCartStore.getState().items.length === 0) return
    revalidatedRef.current = true
    void (async () => {
      try {
        const products = await getProducts()
        const report = revalidateWithCatalog(products)
        const msg = reportToToastMessage(report, 'checkout')
        if (msg) showToast(msg, 'warning')
      } catch (e) {
        console.warn('[Checkout] cart revalidation skipped (catalog unavailable):', e)
      }
    })()
  }, [customer])

  // P2-9: empty-cart redirect runs in an EFFECT — calling navigate() inside
  // the render body (previous code) triggered React's "Cannot update a
  // component (BrowserRouter) while rendering a different component
  // (CheckoutPage)". isHydrated (D01) waits for async cart restore first.
  useEffect(() => {
    if (customer && items.length === 0 && isHydrated && !justPlaced.current) navigate('/cart')
  }, [customer, items.length, isHydrated, navigate])

  // ✅ WAVE 5A (migration 124): per-payload submit key ring — a retry of the
  // SAME payload reuses its key (server replays the original order), an edited
  // payload gets a fresh one. Survives reload (sessionStorage) so refresh +
  // resubmit cannot create a duplicate order. This is the DATABASE guarantee.
  const submitKeysRef = useRef(new SubmitKeyRing())

  async function handlePlaceOrder() {
    if (!customer) {
      showToast('กรุณาเข้าสู่ระบบก่อนสั่งซื้อ', 'info')
      navigate('/login')
      return
    }
    if (items.length === 0) return
    // CR-2 P0: a confirmed, trusted delivery coordinate is REQUIRED before ordering.
    // (deliveryPointStatus keeps source/provenance separate from trust status.)
    // ✅ 127: pickup orders collect at the store — no delivery point required.
    if (fulfillment === 'delivery' && !deliveryPointStatus(deliveryAddress).orderable) {
      showToast('กรุณาระบุและยืนยันตำแหน่งจัดส่งบนแผนที่ก่อนสั่งซื้อ', 'error')
      return
    }
    // R208 gates (เซิร์ฟเวอร์ตัดสินซ้ำตอนสร้างออเดอร์ — นี่คือกันลูกค้าเสียรอบก่อนยิง RPC):
    // เกินเพดานสูงสุด = ส่งไม่ได้เลย ต้องรับที่ร้าน · ไทร์ไกลต้องเลือก "ร้านเรียกไรเดอร์ให้" ในป๊อบอัพก่อน
    if (fulfillment === 'delivery' && deliveryTier === 'pickup_only') {
      showToast(`จุดนี้ห่างเกิน ${maxServiceKm} กม. — อยู่นอกพื้นที่จัดส่ง กรุณาเลือก "รับที่ร้าน" (ฟรี) แทน`, 'error')
      return
    }
    if (fulfillment === 'delivery' && deliveryTier === 'external' && !externalDeliveryAck) {
      showToast(`ระยะ ${deliveryDistanceKm?.toFixed(1) ?? ''} กม. เกินรัศมีไรเดอร์ร้าน (${biteRadiusKm} กม.) — กรุณาเลือกในป๊อบอัพว่าจะให้ร้านเรียกไรเดอร์ให้ หรือรับที่ร้านฟรี`, 'error')
      setTierPopupDismissedKey('')
      return
    }
    // Owner 2026-10-27: server trigger validate_pre_order_delivery ปฏิเสธพรีออเดอร์ที่
    // dropoff_detail ว่าง (ERR_PRE_ORDER_REQUIRES_ADDRESS — อาการ "สั่งพรีออเดอร์ล้มเหลว")
    // → ไม่บล็อก แต่เติมที่อยู่จากหมุดที่ลูกค้ายืนยันแล้วอัตโนมัติ (ดู orderInput ด้านล่าง)
    if (!selectedRoundId) {
      showToast(fulfillment === 'pickup' ? 'กรุณาเลือกช่วงเวลารับอาหาร' : 'กรุณาเลือกรอบการจัดส่ง', 'error')
      return
    }

    // SYNC (Owner 2026-10-26 "ปิด 20:00 แต่ 22:55 ยังสั่งเซมเดย์ได้"): เซมเดย์นอก
    // เวลาเปิดร้าน (business_settings.hours) หรือปิดโหมดใน operating_hours = สั่งไม่ได้
    // (mirror ของ server trg_shop_hours ใหม่ — server ยังตัดสินซ้ำตอน INSERT)
    // R65: ตรวจ "นอกเวลาเปิดร้าน" ครั้งเดียวต่อ submit — ใช้ทั้ง gate และ notice
    const hmSubmit = hoursToMs(shopHours)
    const nowSubmit = bangkokMsOfDay(Date.now())
    const outsideShopHours = hmSubmit !== null && nowSubmit !== null && !withinShopHours(nowSubmit, hmSubmit)
    if (orderMode === 'SAME_DAY') {
      // R65 (Owner 2026-11-03): delivery นอกเวลายังบล็อกเหมือนเดิม · pickup ผ่านได้
      // เป็นกรณีพิเศษเมื่อลูกค้าติ๊กยืนยัน notice ("รับนอกเวลาเปิดร้าน")
      if (outsideShopHours && fulfillment !== 'pickup') {
        showToast(`ร้านปิดแล้วตามเวลาที่แอดมินตั้ง (เปิด ${shopHours?.open}–${shopHours?.close}) — เปิดใหม่ตามเวลา หรือสั่งจองล่วงหน้า`, 'error')
        setIsProcessing(false)
        return
      }
      if (outsideShopHours && fulfillment === 'pickup' && !pickupOutsideAck) {
        showToast('อยู่นอกเวลาเปิดร้าน — รับได้เป็นกรณีพิเศษ กรุณาติ๊กยืนยัน "รับนอกเวลาเปิดร้าน" ก่อนสั่งซื้อ', 'error')
        setPickupOutsideUi(true) // บังคับโชว์ช่องยืนยัน (กัน UI ค้างไม่ re-render)
        setIsProcessing(false)
        return
      }
      if (operatingHours && operatingHours.same_day_open === false) {
        showToast('ร้านปิดรับการสั่ง "ส่งวันนี้" ชั่วคราวในการตั้งค่าแอดมิน', 'error')
        setIsProcessing(false)
        return
      }
    }

    // ✅ SERVER-AUTHORITATIVE AVAILABILITY CHECK (P0 #6 + 143: cutoff enforcement)
    // Client-side gate — the RPC enforces the same rules again server-side.
    // 143 (Owner Q1): ปิดรอบพรีออเดอร์ = cutoff_hours ชม. ก่อน delivery_start (strict `>`) ·
    // 148 (Owner 2026-10-24): SAME_DAY = ไม่มีปิดรอบใด ๆ → bookability 'cutoff_passed'
    // เกิดขึ้นได้เฉพาะ PRE_ORDER เท่านั้น (บล็อกด้านล่างจึงเหลือผลเฉพาะโหมดจองล่วงหน้า)
    const selectedRound = rounds.find(r => r.id === selectedRoundId)
    // R65: pickup SAME_DAY ไม่ผูกกับรอบ → ข้าม bookability gate (cutoff/window/shop_closed)
    const pickupRoundFree = fulfillment === 'pickup' && orderMode !== 'PRE_ORDER'
    if (selectedRound && !pickupRoundFree) {
      const bookability = roundBookability(selectedRound, {
        isToday: scheduledDate === today,
        mode: orderMode,
        preOrderCutoffHours: cutoffHours,
        shopHoursMs: hoursToMs(shopHours),
        operatingHours,
      })
      if (bookability === 'cutoff_passed' || bookability === 'window_passed') {
        showToast(
          bookability === 'window_passed'
            ? 'เลยหน้าต่างจัดส่งของรอบนี้แล้ว — เลือกรอบ/วันอื่น'
            : orderMode === 'PRE_ORDER'
              ? `เลยปิดรอบจองล่วงหน้าแล้ว (ปิดรับ ${roundCutoffLabel(selectedRound, 'PRE_ORDER', cutoffHours)} น.) — เลือกรอบอื่น`
              : 'รอบจัดส่งนี้ปิดรับออเดอร์แล้ว — เลือกรอบอื่น',
          'error',
        )
        setIsProcessing(false)
        return
      }
    }
    // Quota check — ทั้ง delivery และ pickup (server engine กันซ้ำอยู่แล้ว)
    if (selectedRound && selectedRound.current_count >= selectedRound.max_capacity) {
      showToast('รอบจัดส่งนี้เต็มแล้ว กรุณาเลือกรอบอื่น', 'error')
      setIsProcessing(false)
      return
    }

    // ✅ WAVE 2B: stale-cart guard — product disabled/mode-restricted AFTER it
    // entered the (persisted) cart must not reach the RPC. Server re-validates.
    {
      const elig = checkModeEligibility(
        items.map((i) => ({
          product_id: i.product.id,
          name: i.product.name,
          is_available: i.product.is_available === true,
          preorder_ok: (i.product.available_preorder ?? (i.product as any).is_preorder ?? false) === true,
          same_day_ok: (i.product.available_same_day ?? true) === true,
        })),
        orderMode,
      )
      if (!elig.ok) {
        showToast(`สินค้าที่ยังไม่พร้อมสำหรับ${orderMode === 'PRE_ORDER' ? 'รอบพรีออเดอร์' : 'สั่งวันนี้'}: ${elig.rejected.join(', ')} — นำออกจากตะกร้าหรือเลือกรอบใหม่`, 'error')
        setIsProcessing(false)
        return
      }
    }

    // ✅ R5: เมนูรอบพิเศษหลายวันในตะกร้าเดียว = แยกสั่งคนละรอบ (ไม่เดา/ไม่ merge)
    if (menuBound.conflict.length > 1) {
      showToast(`สินค้าเมนูรอบพิเศษถูกกำหนดวันจัดส่งต่างกันตามปฏิทินเมนู (${menuBound.conflict.join(', ')}) — แยกสั่งคนละรอบ`, 'error')
      setIsProcessing(false)
      return
    }

    // D-P1B-01: พรีออเดอร์ของวันที่ผ่านไปแล้วต้องสั่งไม่ได้ — mirror ของ
    // enforce_pre_order_window (ERR_PRE_ORDER_DATE_INVALID) · server = ด่านจริง
    if (orderMode === 'PRE_ORDER' && scheduledDate && scheduledDate < today) {
      showToast(`วันที่เมนู ${scheduledDate} ผ่านไปแล้ว — พรีออเดอร์ใช้ได้เฉพาะวันที่ยังมาถึง (เอาสินค้าออกจากตะกร้าแล้วเลือกเมนูรอบถัดไปจากปฏิทินแอดมิน)`, 'error')
      setIsProcessing(false)
      return
    }

    // ✅ R5c (Owner 2026-10-23 · mirror ของ server ERR_PRE_ORDER_REQUIRES_MENU):
    // พรีออเดอร์ต้องมี ≥1 เมนูจากปฏิทินของวันนั้น — ไม่มีพรีออเดอร์วันอิสระ
    if (orderMode === 'PRE_ORDER' && !menuBound.date) {
      showToast('พรีออเดอร์ต้องมีเมนูจากปฏิทินรอบพิเศษของแอดมิน (ป้ายมุมเมนู) อย่างน้อย 1 รายการในตะกร้า — ไม่มีพรีออเดอร์วันอิสระ', 'error')
      setIsProcessing(false)
      return
    }

    // ✅ 143 (Owner Q1 2026-10-24): ปิดรอบพรีออเดอร์ = cutoff_hours ชม. ก่อนส่ง
    // (mirror ของ ERR_CUTOFF_PASSED — ตรวจอีกครั้งตอนกดสั่งด้านบนแล้ว · server authority)
    // พรีออเดอร์วันนี้ได้จนถึงปิดรอบ — ไม่มีการบังคับ lead days อีกต่อไป

    // ✅ CAT-02: canonical menu schedule mirror (migration 039 trg_menu_gate).
    // Blocks submit BEFORE the RPC so the customer never hits a schedule reject;
    // the server re-validates and remains the only authority.
    if (orderMode === 'PRE_ORDER') {
      const selectedRound = rounds.find((r) => r.id === selectedRoundId)
      const gate = mirrorPreOrderScheduleGate(
        items.map((i) => ({ product_id: i.product.id, quantity: i.quantity })),
        scheduledDate, daySchedule,
        selectedRound?.round_key ?? null, selectedRound?.display_name ?? null,
        scheduleMap,
      )
      if (!gate.allowed) {
        const off = (gate.rejected || []).map((r) => items.find((i) => i.product.id === r.product_id)?.product.name || r.product_id).join(', ')
        showToast(`เมนูรอบพิเศษถูกผูกวัน/รอบตามปฏิทินแอดมิน: ${off} — ย้ายไปวันที่เมนูกำหนด หรือเอาออกจากตะกร้า`, 'error')
        setIsProcessing(false)
        return
      }
    }

    // Coupon gate (M2: validation logic ย้ายเข้า CouponBox module — ที่เดียว):
    // migration 114 silently IGNORES a non-qualifying code (no discount, no
    // error) — so re-validate here and refuse to submit rather than let the
    // customer pay full price believing a discount applied. The server still
    // re-derives the authoritative amount inside the RPC.
    const couponCheck = await revalidateCouponForSubmit(subtotal)
    if (!couponCheck.ok) {
      showToast(couponCheck.message, 'error')
      setIsProcessing(false)
      return
    }
    const expectedDiscount = couponCheck.discountAmount

    // [G&R 154] Referral gate (mirror coupon gate): โค้ดที่ค้างอยู่ต้องยังผ่านกฎก่อนสั่ง
    // — ไม่ผ่าน = ถูกเอาออก + แจ้งเหตุ (server ยังตัดสินซ้ำตอน referral_claim)
    const referralCheck = await revalidateReferralForSubmit()
    if (!referralCheck.ok) {
      showToast(referralCheck.message, 'error')
      setIsProcessing(false)
      return
    }

    setIsProcessing(true)
    // ✅ ONE canonical creation RPC for BOTH modes (migration 025 v3).
    // The payload carries NO price/fee/total — the server derives everything.
    const orderInput: OrderInput = {
      items: items.map((item) => {
        // R51: Notice รายเมนู (ช่องในกล่องโต้ตอบใส่ตะกร้า) → special_request ของบรรทัดนั้น
        // = ปริ้นลงช่อง Menu "(...)" บนสติกเกอร์ + 📝 ในคิวครัว · ดึงออกจาก options กันซ้ำแสดง
        const { notice: lineNotice, ...restOptions } = (item.customizations ?? {}) as Record<string, unknown>
        const trimmedNotice = typeof lineNotice === 'string' ? lineNotice.trim() : ''
        return {
          product_id: item.product.id,
          quantity: item.quantity,
          options: restOptions,
          ...(trimmedNotice ? { special_request: trimmedNotice } : {}),
        }
      }),
      delivery_round_id: selectedRoundId,
      // R51: ช้อนส้อม — ดีฟault ไม่รับ · ลูกค้าติ๊กในกล่องโต้ตอบใส่ตะกร้า
      // → แจ้งลงช่อง Notice ของสติกเกอร์ (special_instructions ช่องเดิมของระบบ)
      // R65: pickup นอกเวลาเปิดร้าน = ลูกค้าติ๊กยืนยันเป็น notice → แนบเข้า
      // special_instructions ชุดเดียวกัน (พิมพ์ช่อง Notice สติกเกอร์ + คิวครัวเห็น)
      special_instructions: [
        useCartStore.getState().cutlery ? 'รับช้อนส้อม' : '',
        fulfillment === 'pickup' && orderMode === 'SAME_DAY' && pickupOutsideAck && outsideShopHours ? 'รับนอกเวลาเปิดร้าน' : '',
      ].filter(Boolean).join(' · '),
      // ✅ 127: pickup => dedicated canonical path (create_pickup_order_i, fee=0)
      // R208: ไทร์ไกล = third_party_rider (ร้านเรียกไรเดอร์นอกให้, ค่าส่งราคาโซนเป๊ะ ๆ ฝั่ง server)
      delivery_method: fulfillment === 'pickup' ? 'pickup' : (deliveryMethodForTier(deliveryTier) ?? 'self_delivery'),
      // Owner 2026-10-27: พรีออเดอร์ต้องมีที่อยู่ไม่ว่าง (server
      // validate_pre_order_delivery) — ถ้ายังไม่พิมพ์รายละเอียด ใช้ "หมุดปัก" ที่
      // ลูกค้ายืนยันบนแผนที่แล้ว (ไม่บล็อกการสั่ง — อาการเดิมคือ "สร้างออเดอร์ล้มเหลว")
      delivery_address:
        fulfillment === 'pickup'
          ? 'รับที่ร้าน (Pickup)'
          : deliveryAddress.detail.trim() ||
            `หมุดปัก (${deliveryAddress.latitude}, ${deliveryAddress.longitude})`,
      // guarded above: confirmed + trusted coords are non-null at this point
      // (pickup path ignores coords — server derives the pickup point)
      dropoff_latitude: deliveryAddress.latitude as number,
      dropoff_longitude: deliveryAddress.longitude as number,
      customer_name: customer?.name || 'Guest',
      customer_phone: customer?.phone || '',
      payment_method: paymentMethod,
      promotion_code: couponCode.trim() || undefined,
      order_mode: orderMode,
      scheduled_date: orderMode === 'PRE_ORDER' ? scheduledDate : undefined,
      // TEN-07: resolve branch from selected delivery_round (round has branch_id column)
      branch_id: resolvedBranchId ?? undefined,
    }

    // ✅ R5c (Owner 2026-10-23): ยกเลิกการแยกเป็น 2 ออเดอร์ (Same-day + Pre-order) —
    // ตะกร้าเดียว = ออเดอร์เดียวเสมอ สินค้าทั่วไป + เมนูรอบพิเศษไปรอบเดียวกัน (ทุกวิธีชำระเงิน)


    // Server-authoritative: mode gate / cutoff / capacity / pricing inside the RPC.
    // WAVE 5A (migration 124): submit key = double-submit protection. A retry of
    // the SAME payload reuses its key → the server replays the original order
    // (order_submissions) instead of creating a second one; an edited payload
    // gets a fresh key (R1 fingerprint / R2 key policy / R3 replay).
    const submitFp = orderInputFingerprint(orderInput)
    let order: OrderResult | null = null
    try {
      const outcome = await createOrderDetailed({ ...orderInput, client_submit_key: submitKeysRef.current.keyFor(submitFp) })
      order = outcome.result
      if (!order) {
        // Owner 2026-10-27: บอก "สาเหตุจริง" จาก server (ERR_*) แทน "ล้มเหลว กรุณาลองใหม่"
        // (ทุกเคสเดิมกลายเป็นข้อความเดียว — ลูกค้าไม่รู้ว่าต้องแก้อะไร)
        if (outcome.errorCode === 'ERR_STORE_CLOSED') {
          showToast('ร้านปิดตามเวลาที่แอดมินตั้งแล้ว — เปิดใหม่ตามเวลาเปิดร้าน หรือสั่งจองล่วงหน้า', 'error')
        } else {
          showToast(describeOrderSubmitError(outcome.errorCode ?? undefined), 'error')
        }
        setIsProcessing(false)
        return
      }
    } catch (e) {
      const code = (e as { code?: string })?.code
      // CONFLICT/KEY_INVALID can never succeed with THIS key → drop it so the
      // next attempt of the same payload starts clean (BAD_RESULT keeps it).
      if (code === 'ERR_STORE_CLOSED') {
        showToast('ร้านปิดตามเวลาที่แอดมินตั้งแล้ว — เปิดใหม่ตามเวลาเปิดร้าน หรือสั่งจองล่วงหน้า', 'error')
        setIsProcessing(false)
        return
      }
      if (code === 'ERR_IDEMPOTENCY_CONFLICT' || code === 'ERR_IDEMPOTENCY_KEY_INVALID') submitKeysRef.current.release(submitFp)
      showToast(describeOrderSubmitError(code), 'error')
      setIsProcessing(false)
      return
    }
    submitKeysRef.current.release(submitFp) // created/replayed — payload settled
    // R243: บันทึกที่ลงหนังสือเบอร์ทุกออเดอร์ส่งบ้าน (เบอร์/ชื่อเป็นหลัก · best-effort ไม่บล็อกชำระเงิน)
    // พิกัด POD จากไรเดอร์จะขึ้นเป็นหลักในการดึงครั้งหน้าโดย trigger 262 ฝั่งเซิร์ฟเวอร์ (2B)
    if (fulfillment === 'delivery' && customer?.phone) {
      void recordDeliveryPlace({
        phone: customer.phone,
        customerName: customer.name ?? null,
        addressText: deliveryAddress.detail.trim() || null,
        latitude: deliveryAddress.latitude,
        longitude: deliveryAddress.longitude,
        source: 'customer_checkout',
        orderNumber: order.order_number,
      })
    }
    // R10: แนบรูปที่อยู่เข้าออเดอร์ (best-effort — ห้ามบล็อกการสั่งซื้อ)
    if (addressPhoto) void attachAddressPhoto(order.order_number, addressPhoto.path)

    // [G&R 154] ผูกโค้ดแนะนำเพื่อนทันทีหลังออเดอร์สร้างสำเร็จ — ทุกกฎ (self/เบอร์ซ้ำ/
    // เพื่อนใหม่/หน้าต่างเวลา) validate ฝั่งเซิร์ฟเวอร์ใน referral_claim · ล้มเหลว = แจ้ง
    // ให้ลองใหม่ ไม่แสร้งว่าได้สิทธิ์ · ไม่ขวางขั้นตอนชำระเงิน
    if (referralCheck.code) {
      try {
        const claim = await claimReferralCode(order.order_number, referralCheck.code)
        if (claim) {
          const d = describeReferralClaim(claim)
          showToast(d.message, d.tone)
        } else {
          showToast('บันทึกโค้ดแนะนำเพื่อนไม่สำเร็จในครั้งนี้ — ติดต่อร้านเพื่อรับสิทธิ์ได้เลย', 'warning')
        }
      } catch {
        showToast('บันทึกโค้ดแนะนำเพื่อนไม่สำเร็จในครั้งนี้ — ติดต่อร้านเพื่อรับสิทธิ์ได้เลย', 'warning')
      }
    }

    // [G&R 156] ผูกออเดอร์เข้าโค้ดครีเอเตอร์ (มาจากลิงก์ ?aff=) — validate ฝั่งเซิร์ฟเวอร์
    // ใน affiliate_claim (self/ซ้ำ/ออเดอร์ตาย = ถูกบล็อก) · เงียบเมื่อไม่มีโค้ด · ไม่ขวางชำระเงิน
    const affCode = takeAffiliateClaimCode()
    if (affCode) {
      try {
        const affClaim = await claimAffiliate(order.order_number, affCode)
        if (affClaim) {
          const d = describeAffiliateClaim(affClaim)
          showToast(d.message, d.tone)
        }
      } catch { /* ล้มเหลว = ข้าม — ไม่แสร้งว่าสำเร็จ ไม่ขวางขั้นตอนสั่งซื้อ */ }
    }

    // Payment intent created at checkout (server amount; validated again by 008).
    let cardClientSecret: string | undefined
    try {
      const intent = await ensureReplaySafeIntent(order.order_number, order.total_amount, paymentMethod, !!order.replay, {
        providerId: 'self_delivery',
        providerName: 'Bite Me Baby (self delivery)',
      })
      // A7(ก.): failure ต้องเห็นชัด (หน้า /payment จะ self-heal intent ให้อัตโนมัติ)
      if (intent && intent.success === false) {
        showToast('⚠ ยังบันทึกช่องทางชำระเงินไม่สำเร็จ — ระบบจะลองอัตโนมัติในหน้าชำระเงิน (ถ้ายังพลาด แอดมินจะเห็น "ไม่พบ payment intent")', 'warning')
      }
      // Card flow (P0-5 completion): PaymentConfirmationPage needs the
      // client_secret to run Stripe.js confirmCardPayment. It is returned only
      // by the create-checkout EF (server-derived amount) and handed through
      // navigation state — never stored anywhere durable.
      cardClientSecret = intent?.payment_intent?.client_secret
      if (paymentMethod === 'credit_card' && intent !== null && !cardClientSecret) {
        showToast('ระบบบัตรยังไม่พร้อม — เลือกช่องทางอื่นหรือลองใหม่', 'error')
      }
    } catch (e) {
      console.warn('[Checkout] Payment intent creation failed:', e)
      showToast('⚠ ยังบันทึกช่องทางชำระเงินไม่สำเร็จ — ระบบจะลองอัตโนมัติในหน้าชำระเงิน (ถ้ายังพลาด แอดมินจะเห็น "ไม่พบ payment intent")', 'warning')
    }

    writeAuditLog({
      action: 'order_create',
      entity_type: 'order',
      entity_id: order.order_number,
      description: order.replay
        ? `ส่งซ้ำ (replay 124) — ใช้ออเดอร์เดิม #${order.order_number} ไม่มีการสร้างออเดอร์ใหม่ (${orderMode})`
        : `ออเดอร์ใหม่ #${order.order_number} โดย ${customer?.name || customer?.email || 'Guest'} รวม ${order.total_amount.toFixed(2)} บาท (${orderMode})`,
      metadata: {
        itemCount: items.length,
        totalAmount: order.total_amount,
        paymentMethod: paymentMethod,
        orderMode,
        scheduledDate: orderMode === 'PRE_ORDER' ? scheduledDate : today,
        deliveryRoundId: selectedRoundId,
        replay: !!order.replay,
      },
    })

    if (order.replay) {
      // 124 R3 evidence: double-submit/retry returns the ORIGINAL order — the
      // customer sees the same number and NO second order exists anywhere.
      showToast(`ตรวจพบการส่งซ้ำ — ใช้ออเดอร์เดิม #${order.order_number} (ไม่มีการสร้างออเดอร์ใหม่)`, 'success')
    } else {
      showToast(`สั่งซื้อสำเร็จ! เลขที่ ${order.order_number}`, 'success')
    }
    // Server-truth coupon outcome (114 silently ignores non-qualifying codes) —
    // report the amount ACTUALLY applied so the receipt never contradicts the UI.
    if (couponCode.trim()) {
      const serverDiscount = Number(order.discount_amount) || 0
      if (serverDiscount > 0) {
        showToast(`ระบบหักส่วนลดจากโค้ด ${normalizePromoCode(couponCode)} แล้ว ${serverDiscount.toFixed(2)} บาท`, 'success')
      } else if (expectedDiscount > 0) {
        showToast('ระบบไม่ได้หักส่วนลด (โค้ดไม่เข้าเงื่อนไข ณ เวลายืนยัน) — ยอดที่ชำระเป็นราคาเต็ม ตรวจสอบรายละเอียดได้ในออเดอร์', 'warning')
      }
    }
    useNotificationStore.getState().triggerEvent('order_placed', {
      orderNumber: order.order_number,
      userId: customer?.id || '',
      totalAmount: order.total_amount,
      itemCount: items.length,
    })

    navigate(`/payment/${order.order_number}`, {
      // D-06 (R1.5): replay flag ไปกับ state ให้หน้า /payment แสดง banner ถาวร
      // "ออเดอร์เดิม/ใหม่" — ไม่เงียบเหมือน toast ที่หายไป
      state: {
        ...(paymentMethod === 'credit_card' && cardClientSecret ? { clientSecret: cardClientSecret } : {}),
        replay: !!order.replay,
      },
    })
    justPlaced.current = true
    clearCart()
    setIsProcessing(false)
  }

  if (items.length === 0) return null

  // ---- P2 gate: ลูกค้าที่ยังไม่มี session -> แสดงช่องยืนยันเบอร์แทนการ redirect ----
  // (Owner OD-2 option A: สั่งได้โดยไม่ต้องสมัครสมาชิกเต็มรูปแบบ)
  // หมายเหตุ: การยืนยันนี้ "ไม่ใช่" หลักฐานการชำระเงิน และไม่ให้สิทธิ์เข้าบัญชีอื่น
  if (!customer && !justPlaced.current) {
    return (
      <div className="max-w-md mx-auto px-4 py-10">
        <div className="card bg-brand-surface">
          <h2 className="text-2xl font-bold text-brand-accent mb-2">ยืนยันเบอร์โทรศัพท์</h2>
          <p className="text-sm text-brand-muted mb-5">
            ไม่ต้องสมัครสมาชิก — ยืนยันว่าคุณเป็นเจ้าของเบอร์นี้ แล้วสั่งซื้อได้ทันที
          </p>

          {gError && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4 text-sm">
              {gError}
            </div>
          )}

          <form onSubmit={handleGuestSendOtp} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-brand-accent mb-2">ชื่อ-นามสกุล</label>
              <input
                value={gName}
                onChange={(e) => setGName(e.target.value)}
                className="input"
                placeholder="ชื่อของคุณ"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-brand-accent mb-2">เบอร์โทรศัพท์</label>
              <input
                type="tel"
                value={gPhone}
                onChange={(e) => setGPhone(e.target.value)}
                className="input"
                placeholder="เช่น 0812345678"
                required
              />
            </div>
            <button
              type="submit"
              disabled={gSending || gPhone.trim().length < 9}
              className={`btn btn-outline w-full ${gSending ? 'btn-disabled' : ''}`}
            >
              {gSending ? 'กำลังส่ง…' : gOtpSent ? 'ส่งรหัสใหม่' : 'ส่งรหัสยืนยัน'}
            </button>
          </form>

          {gOtpSent && (
            <form onSubmit={handleGuestVerify} className="space-y-3 mt-4 pt-4 border-t border-brand-border">
              <div>
                <label className="block text-sm font-medium text-brand-accent mb-2">รหัส 6 หลักจาก SMS</label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={gOtpCode}
                  onChange={(e) => setGOtpCode(e.target.value.replace(/\D/g, ''))}
                  className="input tracking-[0.4em]"
                  placeholder="รหัสยืนยัน"
                />
              </div>
              <button
                type="submit"
                disabled={gSubmitting || gOtpCode.length !== 6}
                className={`btn btn-primary w-full ${gSubmitting ? 'btn-disabled' : ''}`}
              >
                {gSubmitting ? 'กำลังยืนยัน…' : 'ยืนยันและสั่งซื้อต่อ'}
              </button>
            </form>
          )}

          <div className="text-center mt-5">
            <button
              type="button"
              onClick={() => navigate('/login', { state: { from: '/checkout' } })}
              className="text-sm text-brand-primary hover:underline"
            >
              มีบัญชีอยู่แล้ว? เข้าสู่ระบบ
            </button>
          </div>

          <div className="flex gap-2 mt-4">
            <Link to="/cart" className="btn btn-outline flex-1">← กลับตะกร้า</Link>
            <Link to="/menu" className="btn btn-outline flex-1" data-testid="checkout-add-more">＋ เพิ่มเมนูอื่น</Link>
          </div>
        </div>
      </div>
    )
  }

  const selectedRound = rounds.find((r) => r.id === selectedRoundId) ?? null

  // R65: "อยู่นอกเวลาเปิดร้าน" สำหรับ pickup SAME_DAY — ใช้ตอน render (banner/ช่อง
  // ยืนยัน) · submit gate คำนวณใหม่จาก Date.now() ทุกครั้ง (กัน UI ค้าง) ·
  // ไม่มีข้อมูล hours / parse ไม่ได้ = ถือว่าเปิด (ZERO-FAKE ตรง withinShopHours)
  const shopHoursMsNow = hoursToMs(shopHours)
  const pickupOutsideNow =
    fulfillment === 'pickup' &&
    orderMode === 'SAME_DAY' &&
    shopHoursMsNow !== null &&
    !withinShopHours(bangkokMsOfDay(Date.now()), shopHoursMsNow)

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold text-brand-accent">🛒 Checkout</h1>
        <div className="flex gap-2">
          <Link to="/cart" className="btn btn-outline">← กลับตะกร้า</Link>
          <Link to="/menu" className="btn btn-outline" data-testid="checkout-add-more">＋ เพิ่มเมนูอื่น</Link>
        </div>
      </div>

      {/* Mode banner — ONE canonical checkout, mode decides date/round UX */}
      <div className={`mb-6 border-2 p-4 rounded-xl ${orderMode === 'PRE_ORDER' ? 'bg-blue-50 border-blue-200' : 'bg-orange-50 border-orange-200'}`}>
        {/* พื้น banner เป็นสีอ่อน → หัวข้อต้องสีเข้มเสมอ (dark mode เห็นชัด) */}
        <h3 className="font-bold text-slate-900 mb-1">
          {orderMode === 'PRE_ORDER' ? '📅 สั่งซื้อแบบจองล่วงหน้า (Pre-order)' : '🔥 สั่งซื้อวันนี้ (Same-day)'}
        </h3>
        {orderMode === 'PRE_ORDER' ? (
          <p className="text-sm text-blue-700">วันจัดส่งถูกกำหนดโดยเมนูรอบพิเศษของแอดมิน (ป้ายมุมเมนู) — เลือกเฉพาะรอบจัดส่งด้านล่าง (ไม่มีพรีออเดอร์วันอิสระ) ระบบเซิร์ฟเวอร์ตรวจปิดรอบก่อนส่ง ({cutoffHours} ชม.) และความจุรอบให้อีกครั้ง</p>
        ) : (
          <p className="text-sm text-orange-700">🛵 สั่งวันนี้ = จัดส่งทันที ระบบเลือกไรเดอร์ให้อัตโนมัติ</p>
        )}
      </div>

      {/* ✅ R5c: PRE_ORDER — วันจัดส่ง "ล็อก" โดยเมนูปฏิทินแอดมิน (ไม่มีช่องเลือกวันอิสระ) */}
      {orderMode === 'PRE_ORDER' && (
        <div className="card mb-6">
          <h3 className="font-bold text-brand-accent mb-4">📅 วันจัดส่ง (กำหนดโดยเมนูรอบพิเศษ)</h3>
          {menuBound.date ? (
            <>
              <div
                data-testid="preorder-date"
                className="mb-2 px-3 py-2 rounded-lg border-2 border-brand-primary bg-orange-50 font-bold text-slate-900"
              >
                📅 {menuBound.date}
              </div>
              <p className="text-xs text-blue-700" data-testid="menu-date-lock">
                วันจัดส่งถูกกำหนดโดยเมนูรอบพิเศษของแอดมิน (ปฏิทินเมนู): <b>{menuBound.date}</b> — เลือกเฉพาะรอบจัดส่งด้านล่าง
              </p>
            </>
          ) : (
            <p className="text-xs text-amber-700" data-testid="preorder-requires-menu">
              พรีออเดอร์ต้องมีเมนูจากปฏิทินรอบพิเศษของแอดมิน (การ์ดที่มี "ป้ายปฏิทิน") อย่างน้อย 1 รายการในตะกร้า —
              ไม่มีพรีออเดอร์วันอิสระ (ถ้าต้องการสั่งสินค้าทั่วไปวันนี้ ใช้โหมด "สั่งวันนี้")
            </p>
          )}
          {menuBound.conflict.length > 1 && (
            <p className="text-xs text-red-600 mt-1" data-testid="menu-date-conflict">
              สินค้าเมนูรอบพิเศษถูกกำหนดวันจัดส่งต่างกันตามปฏิทินเมนู ({menuBound.conflict.join(', ')}) — แยกสั่งคนละรอบ
            </p>
          )}
          {daySchedule.length > 0 ? (
            <div data-testid="schedule-banner" className="mt-2 p-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-700">
              📅 วันที่ {scheduledDate} มีเมนูรอบพิเศษ ({daySchedule.length} รายการ)
            </div>
          ) : (
            <div data-testid="schedule-banner" className="mt-2 p-2 rounded-lg bg-gray-50 border border-gray-200 text-xs text-slate-600">
              ไม่มีเมนูรอบพิเศษของวันที่ {scheduledDate} ในตาราง — พรีออเดอร์ใช้ได้เฉพาะวันที่มีเมนูจากปฏิทินแอดมิน
            </div>
          )}
        </div>
      )}

      {/* ✅ Round selection — Owner 2026-10-19: SAME_DAY = "จัดส่งทันที" อัตโนมัติ
          (ระบบเลือกรอบเปิดรับให้เอง ไม่ให้ลูกค้าเลือก) · PRE_ORDER = เลือกรอบตามวันที่จอง
          (server create RPC ยังตรวจ cutoff/ความจุ/วันที่ของรอบที่เลือกเหมือนเดิม) */}
      {/* D-P1B-01: วันที่เมนูผ่านรอบส่งไปแล้ว = บล็อกพรีออเดอร์ของวันนั้นชัดเจน */}
      {orderMode === 'PRE_ORDER' && menuBound.date && menuBound.date < today && (
        <div className="card mb-6 border-2 border-red-300 bg-red-50 text-sm text-red-700" data-testid="menu-date-expired">
          ⛔ วันที่เมนู {menuBound.date} ผ่านรอบจัดส่งไปแล้ว — พรีออเดอร์ของวันนี้ปิดรับแล้ว
          นำสินค้าออกจากตะกร้า แล้วเลือกเมนูรอบถัดไปจากปฏิทินแอดมิน
        </div>
      )}

      <div className="card mb-6">
        <h3 className="font-bold text-brand-accent mb-4">
          {orderMode === 'PRE_ORDER' ? '🚚 รอบการจัดส่ง' : fulfillment === 'pickup' ? '🛍️ รับที่ร้าน' : '🛵 จัดส่งทันที'}
        </h3>
        {orderMode !== 'PRE_ORDER' ? (
          fulfillment === 'pickup' ? (
            // R65 (Owner 2026-11-03): pickup ไม่ผูกกับรอบ — ผูกกับเวลาเปิดร้าน +
            // ระบบกำหนดรอบตามเวลาปัจจุบันอัตโนมัติ (ดีฟอลต์รอบสำหรับพิมพ์สติกเกอร์)
            selectedRound ? (
              <div data-testid="pickup-hours-card" className="p-3 rounded-lg border-2 border-brand-primary bg-orange-50">
                <div className="font-medium text-slate-900">รับได้ตลอดเวลาเปิดร้าน{shopHours ? ` ${shopHours.open}–${shopHours.close}` : ''} — ไม่ต้องเลือกรอบ</div>
                <div className="text-xs text-slate-600 mt-1">
                  ระบบกำหนดช่วงเวลารับอัตโนมัติตามเวลาปัจจุบัน · ออก <b>รหัสรับอาหาร</b> ตอนรับ (ค่าจัดส่ง 0 บาท)
                </div>
                {pickupOutsideNow && (
                  <div className="text-xs text-amber-800 mt-1" data-testid="pickup-outside-banner">
                    ⏳ อยู่นอกเวลาเปิดร้าน — สั่งได้เป็นกรณีพิเศษ กรุณายืนยันด้านล่างก่อนสั่งซื้อ
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-brand-muted" data-testid="no-rounds">
                ยังไม่มีรอบเปิดรับวันนี้ — แอดมินปิดรอบไว้ทุกรอบ ไม่สามารถสั่งได้
              </p>
            )
          ) : selectedRound ? (
            <div data-testid="same-day-auto-round" className="p-3 rounded-lg border-2 border-brand-primary bg-orange-50">
              <div className="font-medium text-slate-900">จัดส่งทันที — ระบบเลือกรอบจัดส่งให้อัตโนมัติ</div>
              <div className="text-xs text-slate-600 mt-1">
                รอบที่ระบบเลือก: จัดส่งทันที
              </div>
            </div>
          ) : (
            <p className="text-sm text-brand-muted" data-testid="no-rounds">
              ยังไม่มีรอบที่เปิดรับสำหรับวันนี้ — ลองใหม่ภายหลัง หรือสั่งแบบจองล่วงหน้า
            </p>
          )
        ) : rounds.length === 0 ? (
          <p className="text-sm text-brand-muted" data-testid="no-rounds">
            ยังไม่มีรอบที่เปิดรับสำหรับวันที่เลือก — ลองเลือกวันอื่น
          </p>
        ) : (
          <div className="space-y-3">
            {rounds.map((r) => {
              const remaining = Math.max(0, Number(r.max_capacity) - Number(r.current_count))
              const status = roundBookability(r, { isToday: scheduledDate === today, mode: orderMode, preOrderCutoffHours: cutoffHours, shopHoursMs: hoursToMs(shopHours), operatingHours })
              // R63c: closed rounds (status='closed' จากแอดมิน) ต้องแสดงแต่ disabled/เทา — รวมกับ bookability gates
              const isRoundClosed = r.status === 'closed'
              const closed = isRoundClosed || status !== 'open'
              const selected = selectedRoundId === r.id
              return (
                <label
                  key={r.id}
                  data-testid={`round-row-${r.id}`}
                  className={`flex items-start gap-3 p-3 rounded-lg border-2 transition-colors ${selected ? 'border-brand-primary bg-orange-50' : 'border-brand-border hover:border-brand-primary/50'} ${closed ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <input
                    type="radio"
                    name="round"
                    value={r.id}
                    checked={selected}
                    disabled={closed}
                    onChange={() => setSelectedRoundId(r.id)}
                    className="w-5 h-5 mt-1"
                  />
                  <div className="min-w-0 flex-1">
                    {/* พื้นปุ่มเลือกเป็นสีครีม (bg-orange-50) → ตัวอักษรต้องเข้มเสมอ ห้ามใช้สีธีม */}
                    <div className={`font-medium ${selected ? 'text-slate-900' : ''}`}>{r.display_name || r.round_key || r.id}</div>
                    <div className={`text-xs ${selected ? 'text-slate-600' : 'text-brand-muted'}`}>
                      ส่ง {String(r.delivery_start).slice(0, 5)}–{String(r.delivery_end).slice(0, 5)} · {orderMode === 'PRE_ORDER' ? `ปิดรับพรีออเดอร์ ${roundCutoffLabel(r, 'PRE_ORDER', cutoffHours)} น.` : `เปิดรับถึงปิดร้าน · ${roundCutoffLabel(r, 'SAME_DAY', cutoffHours)}`} · {closed ? (isRoundClosed ? 'ปิดรับแล้ว (แอดมิน)' : roundStatusLabel(status)) : `เหลือ ${remaining} ที่`}
                    </div>
                  </div>
                  {closed && (
                    <span className="text-[10px] font-semibold px-2 py-1 rounded-full bg-slate-200 text-slate-700 whitespace-nowrap">
                      {isRoundClosed ? 'ปิดรับ' : roundStatusLabel(status)}
                    </span>
                  )}
                </label>
              )
            })}
          </div>
        )}
      </div>

      {/* R208: ป๊อบอัพไทร์ไกล — เกินรัศมีไรเดอร์ร้านแต่ยังอยู่ในเพดานให้บริการ (ครั้งแรกต่อแถบระยะ/พิกัด) */}
      {fulfillment === 'delivery' && deliveryTier === 'external' && tierBandKey !== '' && tierPopupDismissedKey !== tierBandKey && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" data-testid="tier-external-popup">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl">
            <h3 className="font-bold text-brand-accent mb-2">🛵 จุดจัดส่งอยู่ไกลกว่ารัศมีไรเดอร์ร้าน</h3>
            <p className="text-sm text-slate-700 mb-1">
              จุดที่คุณปักอยู่ห่างจากร้านประมาณ <b>{deliveryDistanceKm?.toFixed(1)} กม.</b> — เกินรัศมีส่งของร้านเรา ({biteRadiusKm} กม.)
              แต่ยังอยู่ในพื้นที่ให้บริการ (ไม่เกิน {maxServiceKm} กม.)
            </p>
            <p className="text-sm text-slate-700 mb-4">
              เลือกได้ 2 วิธี: <b>ให้ร้านเรียกไรเดอร์นอกส่งให้</b> (ค่าส่งตามโซนที่ร้านตั้ง จ่ายรวมตอนสั่งครั้งเดียว)
              หรือ <b>รับที่ร้านฟรี</b>
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                className="btn btn-primary w-full"
                data-testid="tier-choose-external"
                onClick={() => { setExternalDeliveryAck(true); setTierPopupDismissedKey(tierBandKey) }}
              >
                ให้ร้านเรียกไรเดอร์ให้ — จ่ายค่าส่งตามโซนตอนสั่ง
              </button>
              <button
                type="button"
                className="btn btn-outline w-full"
                data-testid="tier-choose-pickup"
                onClick={() => { setFulfillment('pickup'); setTierPopupDismissedKey(tierBandKey) }}
              >
                รับที่ร้าน — ฟรี
              </button>
            </div>
          </div>
        </div>
      )}

      {/* R208: ไทร์ไกลที่ยืนยันแล้ว — โชว์สถานะไว้บนฟอร์ม (กันลูกค้าลืมว่าเลือกอะไรไป) */}
      {fulfillment === 'delivery' && deliveryTier === 'external' && externalDeliveryAck && tierPopupDismissedKey === tierBandKey && (
        <div className="card mb-6 text-sm text-slate-700 bg-blue-50 border-blue-200" data-testid="tier-external-note">
          🛵 ระยะ {deliveryDistanceKm?.toFixed(1)} กม. — <b>ร้านเรียกไรเดอร์นอกให้</b> ค่าส่งคิดตามโซนที่ร้านตั้ง (ชำระรวมตอนสั่ง)
          {' '}<button type="button" className="underline text-brand-primary" data-testid="tier-change-to-pickup" onClick={() => setFulfillment('pickup')}>เปลี่ยนเป็นรับที่ร้านฟรี</button>
        </div>
      )}

      {/* R208: เกินเพดานสูงสุด — ส่งไม่ได้ บังคับรับที่ร้าน */}
      {fulfillment === 'delivery' && deliveryTier === 'pickup_only' && deliveryDistanceKm != null && (
        <div className="card mb-6 text-sm text-red-800 bg-red-50 border-red-200" data-testid="tier-pickup-only-note">
          ⚠️ จุดนี้ห่างจากร้านประมาณ <b>{deliveryDistanceKm.toFixed(1)} กม.</b> — เกินพื้นที่ให้บริการจัดส่ง ({maxServiceKm} กม.)
          จึงเลือก “จัดส่งถึงที่” ให้ไม่ได้ กรุณารับที่ร้าน (ฟรี)
          {' '}<button type="button" className="underline font-bold" data-testid="tier-pickup-only-switch" onClick={() => setFulfillment('pickup')}>เปลี่ยนเป็นรับที่ร้าน</button>
        </div>
      )}

      {/* ✅ 127: Fulfillment mode — Delivery vs Customer Pickup */}
      <div className="card mb-6">
        <h3 className="font-bold text-brand-accent mb-4">🛵 วิธีรับสินค้า</h3>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            data-testid="fulfillment-delivery"
            onClick={() => setFulfillment('delivery')}
            className={`p-3 rounded-lg border-2 text-left transition-colors ${fulfillment === 'delivery' ? 'border-brand-primary bg-orange-50' : 'border-brand-border hover:border-brand-primary/50'}`}
          >
            <div className="font-medium text-slate-900">จัดส่งถึงที่</div>
            <div className="text-xs text-slate-600">
              {deliveryTier === 'external'
                ? `ร้านเรียกไรเดอร์ให้ • ค่าส่งตามโซน จ่ายตอนสั่ง`
                : deliveryTier === 'pickup_only'
                  ? `อยู่นอกพื้นที่จัดส่ง (เกิน ${maxServiceKm} กม.) — ต้องรับที่ร้าน`
                  : `ไรเดอร์ร้านของเรา (ในรัศมี ${biteRadiusKm} กม.)${platformConfig.delivery.freeShippingEnforced ? ' • ส่งฟรีเมื่อสั่งครบยอด' : ''}`}
            </div>
          </button>
          <button
            type="button"
            data-testid="fulfillment-pickup"
            onClick={() => setFulfillment('pickup')}
            className={`p-3 rounded-lg border-2 text-left transition-colors ${fulfillment === 'pickup' ? 'border-brand-primary bg-orange-50' : 'border-brand-border hover:border-brand-primary/50'}`}
          >
            <div className="font-medium text-slate-900">รับที่ร้าน</div>
            <div className="text-xs text-slate-600">ค่าจัดส่งฟรี · รับตามช่วงเวลาที่เลือก</div>
          </button>
        </div>
        {fulfillment === 'pickup' && (
          <div className="mt-3 text-sm text-slate-700 bg-orange-50 border border-orange-200 rounded-lg p-3" data-testid="pickup-hint">
            รับอาหารที่หน้าร้านได้ตลอดเวลาเปิดร้าน{shopHours ? ` ${shopHours.open}–${shopHours.close}` : ''} — ไม่ต้องเลือกรอบ ระบบจะออก <b>รหัสรับอาหาร</b> ให้แสดงตอนรับ (ค่าจัดส่ง 0 บาท)
            {(pickupOutsideNow || pickupOutsideUi) && (
              <label className="mt-2 flex items-start gap-2 cursor-pointer" data-testid="pickup-outside-ack-row">
                <input
                  type="checkbox"
                  className="mt-0.5 w-4 h-4"
                  checked={pickupOutsideAck}
                  onChange={(e) => setPickupOutsideAck(e.target.checked)}
                />
                <span>
                  นอกเวลาเปิดร้าน — ขอรับอาหารเป็นกรณีพิเศษ (ระบบจะแจ้งร้านในหมายเหตุออเดอร์)
                </span>
              </label>
            )}
          </div>
        )}
      </div>

      {/* N-8 (Owner 2026-11-05): รับที่ร้าน = "ตำแหน่งร้าน" (ค่าที่แอดมินตั้ง) + รูปหน้าร้าน/รายละเอียด
          + ปุ่มแผนที่นำทางมาร้าน — ซ่อนที่อยู่จัดส่ง/แผนที่ปักหมุด/ตรวจสอบจุดจัดส่ง (ศัพท์ "จัดส่ง" ห้ามโผล่) */}
      {fulfillment === 'pickup' ? (() => {
        const dirUrl = storeLoc ? storeDirectionsUrl(storeLoc) : null
        return (
          <div className="card mb-6" data-testid="pickup-store-card">
            <h3 className="font-bold text-brand-accent mb-4">📍 ตำแหน่งร้าน</h3>
            {storeFront.photos.length > 0 && (
              <div className="flex gap-2 overflow-x-auto mb-3" data-testid="pickup-store-photos">
                {storeFront.photos.map((u) => (
                  <img key={u} src={u} alt="หน้าร้าน" className="w-28 h-20 object-cover rounded-lg border shrink-0" />
                ))}
              </div>
            )}
            {storeFront.description && (
              <p className="text-sm text-slate-700 mb-2" data-testid="pickup-store-desc">{storeFront.description}</p>
            )}
            <div className="text-sm text-slate-700 mb-3" data-testid="pickup-store-address">
              🏪 {storeLoc?.address || 'รับอาหารที่หน้าร้าน (เคาน์เตอร์ส่งมอบ)'}
            </div>
            {dirUrl ? (
              <a href={dirUrl} target="_blank" rel="noopener" className="btn btn-primary btn-sm" data-testid="pickup-store-directions">
                🗺️ แผนที่นำทางมาร้าน
              </a>
            ) : (
              <p className="text-xs text-brand-muted">แอดมินยังไม่ได้ตั้งพิกัดร้าน — เปิดแอปแผนที่แล้วค้นหาชื่อร้านได้เลย</p>
            )}
          </div>
        )
      })() : (
        <>
      {/* Delivery Address */}
      <div className="card mb-6">
        <h3 className="font-bold text-brand-accent mb-4">📍 ที่อยู่จัดส่ง</h3>
        <SavedPlacesDropdown
          options={toSavedPlaceOptions(savedPlaceRows)}
          value={savedPlacePick}
          onSelect={handleSelectSavedPlace}
          testId="checkout-saved-places"
          labelTestId="checkout-saved-places-label"
        />
        <input
          type="text"
          data-testid="checkout-address"
          placeholder="ใส่ที่อยู่จัดส่ง (ถนน, เลขที่บ้าน, หมู่ที่)"
          value={deliveryAddress.detail}
          onChange={(e) => setDeliveryAddress({ ...deliveryAddress, detail: e.target.value })}
          className="input mb-3"
        />
        <div className="flex items-center gap-2 flex-wrap mb-2">
            <button type="button" disabled={locating} onClick={handleUseGps} className="btn btn-outline text-sm">
              {locating ? 'Locating...' : '📍 Use my location (GPS)'}
            </button>
            <span className="text-xs text-brand-muted" data-testid="location-status">
              {deliveryAddress.latitude != null && deliveryAddress.longitude != null
                ? `ตำแหน่ง: (${deliveryAddress.latitude.toFixed(4)}, ${deliveryAddress.longitude.toFixed(4)}) · แหล่งที่มา: ${
                    deliveryAddress.source === 'gps' ? 'GPS' : deliveryAddress.source === 'manual' ? 'ปักหมุดเอง' : 'ที่บันทึกไว้'
                  }${deliveryAddress.confirmed ? ' · ✅ ยืนยันแล้ว' : ' · ⏳ ยังไม่ยืนยัน'}`
                : 'ยังไม่มีตำแหน่งจัดส่ง — กด GPS หรือปักหมุดบนแผนที่ด้านล่าง'}
            </span>
        </div>

        {/* CR-2 P1: visible map + draggable/clickable marker + manual fallback */}
        {/* R77: id สำหรับ GPS ล้ม = เลื่อนลงมาปักหมุดเองได้ทันที */}
        <div id="checkout-map-picker" className="scroll-mt-24">
          <DeliveryMapPicker
            latitude={deliveryAddress.latitude}
            longitude={deliveryAddress.longitude}
            onPick={handleMapPick}
          />
        </div>
        {/* R10 (Owner 2026-10-27): ปุ่มถ่ายรูป/แนบรูป "ที่อยู่ลูกค้า" — อยู่หลังปุ่มใช้พิกัด
            ก่อนปุ่มยืนยันตำแหน่งจัดส่ง · รูปนี้จะติดไปกับออเดอร์ให้ไรเดอร์เห็นหน้าบ้าน */}
        <div className="mt-3 rounded-xl border border-dashed border-brand-primary/30 p-3">
          <p className="text-sm font-semibold text-brand-accent mb-2">📸 รูปที่อยู่/หน้าบ้าน (ช่วยให้ไรเดอร์หาเจอ — ไม่บังคับ)</p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => photoCamRef.current?.click()}
              disabled={photoBusy}
              className="btn btn-outline text-sm"
              data-testid="address-photo-camera"
            >
              📷 ถ่ายรูป
            </button>
            <button
              type="button"
              onClick={() => photoGalRef.current?.click()}
              disabled={photoBusy}
              className="btn btn-outline text-sm"
              data-testid="address-photo-gallery"
            >
              🖼️ แนบรูปจากเครื่อง
            </button>
            {photoBusy && <span className="text-xs text-brand-muted">กำลังอัปโหลดรูป…</span>}
            {addressPhoto && (
              <div className="flex items-center gap-2">
                <img src={addressPhoto.preview} alt="รูปที่อยู่จัดส่ง" className="w-14 h-14 rounded-lg object-cover border" data-testid="address-photo-preview" />
                <button
                  type="button"
                  onClick={() => setAddressPhoto(null)}
                  className="text-xs text-brand-danger hover:underline"
                  data-testid="address-photo-remove"
                >
                  ลบรูป
                </button>
              </div>
            )}
          </div>
          <input ref={photoCamRef} type="file" accept="image/*" capture="environment" onChange={(e) => void handlePickAddressPhoto(e)} className="hidden" data-testid="address-photo-cam-input" />
          <input ref={photoGalRef} type="file" accept="image/*" onChange={(e) => void handlePickAddressPhoto(e)} className="hidden" data-testid="address-photo-gal-input" />
        </div>
        <div className="flex items-center gap-3 flex-wrap mt-3">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            data-testid="confirm-location"
            disabled={!deliveryPointStatus(deliveryAddress).confirmable}
            onClick={handleConfirmLocation}
          >
            ✅ ยืนยันตำแหน่งจัดส่งนี้
          </button>
          {/* R44 T10: บอกสถานะเสมอ (ปุ่ม disabled = กดไม่เข้า → ต้องเห็นเหตุผลครบทุกกรณี) */}
          {deliveryPointStatus(deliveryAddress).confirmable && !deliveryAddress.confirmed && (
            <span className="text-xs text-amber-600">กรุณายืนยันตำแหน่งก่อนสั่งซื้อ</span>
          )}
          {!deliveryPointStatus(deliveryAddress).hasPoint && (
            <span className="text-xs text-amber-600" data-testid="confirm-location-hint">
              ยังไม่มีพิกัด — กรอกช่องพิกัดด้านบนแล้วกด “ใช้พิกัดนี้” หรือกด 📍 GPS
            </span>
          )}
          {deliveryAddress.confirmed && deliveryPointStatus(deliveryAddress).orderable && (
            <span className="text-xs text-emerald-600" data-testid="confirm-location-done">ตำแหน่งพร้อมจัดส่ง ✓</span>
          )}
        </div>
      </div>

      {/* Two-Tier routing estimation (debounced) — display-only informational panel */}
      <div className="mb-6">
        <DistanceChecker
          destination={
            deliveryAddress.latitude != null && deliveryAddress.longitude != null
              ? { latitude: deliveryAddress.latitude, longitude: deliveryAddress.longitude }
              : null
          }
        />
      </div>
        </>
      )}

      {/* Delivery method — server decides tier/fee; client shows the quote (N-8: รับที่ร้าน = โชว์ "รับที่ร้าน") */}
      <div className="card mb-6">
        <h3 className="font-bold text-brand-accent mb-4">{fulfillment === 'pickup' ? '🛍️ รับที่ร้าน' : '🛵 ช่องทางจัดส่ง'}</h3>
        <div className="flex items-start gap-3 p-3 rounded-lg border-2 border-brand-primary bg-orange-50">
          <div className="flex-1">
            {/* พื้นครีม → ตัวอักษรเข้มเสมอ (เดิมใช้สีธีม ทำให้ขาวบนขาวใน dark mode) */}
            {fulfillment === 'pickup' ? (
              <>
                <div className="font-medium text-slate-900">รับที่ร้าน (ไม่เรียกไรเดอร์)</div>
                <div className="text-xs text-slate-600">
                  รับอาหารที่หน้าร้านตามเวลาเปิดร้าน — แสดงรหัสรับอาหารตอนรับ (ค่าจัดส่ง 0 บาท)
                </div>
              </>
            ) : (
              <>
                <div className="font-medium text-slate-900">Bite Me Baby Delivery (ระบบเลือกช่องทางให้)</div>
                <div className="text-xs text-slate-600">
                  เซิร์ฟเวอร์คำนวณระยะทาง ช่องทาง และค่าส่งจริงตอนสร้างออเดอร์
                </div>
              </>
            )}
          </div>
          <div className="text-right">
            {(() => {
              const ui = feeUiState({ delivery_fee: serverFee, source: feeSource ?? 'error' })
              return (
                <>
                  <div
                    className={`font-bold ${ui.tone === 'error' ? 'text-amber-600' : 'text-brand-primary'}`}
                    data-testid="server-fee"
                  >
                    {ui.label}
                  </div>
                  <div className="text-[10px] text-slate-600">{ui.detail}</div>
                  {ui.tone === 'error' && (
                    <button type="button" className="btn btn-ghost btn-xs mt-1" onClick={() => setFeeRetry((n) => n + 1)}>
                      ลองคำนวณใหม่
                    </button>
                  )}
                </>
              )
            })()}
          </div>
        </div>
      </div>

      {/* ชำระเงิน */}
      <div className="card mb-6">
        <h3 className="font-bold text-brand-accent mb-4">💳 ชำระเงิน</h3>
        <div className="space-y-3">
          <label className="flex items-center gap-3 p-3 rounded-lg border-2 border-brand-border cursor-pointer hover:border-brand-primary transition-colors">
            <input type="radio" name="payment" value="promptpay_qr" checked={paymentMethod === 'promptpay_qr'} onChange={(e) => setPaymentMethod(e.target.value as any)} className="w-5 h-5" />
            <div>
              <div className="font-medium">PromptPay (สแกน QR ของร้าน)</div>
              <div className="text-sm text-brand-muted">โอนแล้วใส่เลขธุรกรรม — แอดมินตรวจสอบและยืนยันการชำระเงิน</div>
            </div>
          </label>
          {isOmiseConfigured() && (
            <label className="flex items-center gap-3 p-3 rounded-lg border-2 border-brand-border cursor-pointer hover:border-brand-primary transition-colors">
              <input type="radio" name="payment" value="credit_card" checked={paymentMethod === 'credit_card'} onChange={(e) => setPaymentMethod(e.target.value as any)} className="w-5 h-5" />
              <div>
                <div className="font-medium">บัตรเครดิต/เดบิต</div>
                <div className="text-sm text-brand-muted">ปลอดภัยผ่าน 3D Secure — ตัดเงินหลังจากยืนยันสั่งซื้อ</div>
              </div>
            </label>
          )}
          {codEnabled && (
            <label className="flex items-center gap-3 p-3 rounded-lg border-2 border-brand-border cursor-pointer hover:border-brand-primary transition-colors" data-testid="pay-cod">
              <input type="radio" name="payment" value="cash_on_delivery" checked={paymentMethod === 'cash_on_delivery'} onChange={(e) => setPaymentMethod(e.target.value as any)} className="w-5 h-5" />
              <div>
                <div className="font-medium">เงินสดปลายทางตอนรับของ</div>
                <div className="text-sm text-brand-muted">จ่ายตอนรับของ</div>
              </div>
            </label>
          )}
        </div>
      </div>

      {/* M2: coupon UI รวมเป็น CouponBox component เดียว — ใช้ร่วมกับ CartPage */}
      <CouponBox />

      {/* G&R 154: โค้ดแนะนำเพื่อน — ผูกสิทธิ์ตอนสร้างออเดอร์ (server ตัดสินใน referral_claim) */}
      <ReferralBox />

      {/* Order Summary — client estimate is DISPLAY ONLY */}
      <div className="card mb-6">
        <h3 className="font-bold text-brand-accent mb-4">สรุปออเดอร์</h3>
        <div className="space-y-2 mb-4">
          {items.map((item) => (
            <div key={item.product.id} className="flex justify-between text-sm">
              <div className="min-w-0 flex-1">
                <span>{item.product.name} × {item.quantity}</span>
                {resolveAddOnLines(item.product, item.customizations, item.quantity).length > 0 && (
                  <ul className="mt-0.5 text-xs text-brand-muted" data-testid="co-addons">
                    {resolveAddOnLines(item.product, item.customizations, item.quantity).map((line) => (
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
              <span>{item.subtotal.toFixed(2)} ฿</span>
            </div>
          ))}
        </div>
        <div className="border-t border-brand-border pt-4 space-y-2">
          <div className="flex justify-between"><span>สินค้า</span><span>{subtotal.toFixed(2)} บาท</span></div>
          {discount > 0 && (<div className="flex justify-between text-green-600"><span>ส่วนลด (ประมาณการ{couponCode.trim() ? ` · โค้ด ${normalizePromoCode(couponCode)}` : ''})</span><span>-{discount.toFixed(2)} บาท</span></div>)}
          {/* Guardrail/เพดานส่วนลด/กำไรแอดออน = กฎฝั่งร้าน — ซ่อนจากหน้าลูกค้า
              (เซิร์ฟเวอร์ re-price + validate เองตอนสร้างออเดอร์ · revalidateCouponForSubmit กัน stack ที่ submit) */}
          {/* A3 (2026-10-22): ค่าส่งโซน = ค่าที่แอดมินตั้ง (ไม่ต้องเบลอเป็น "ประมาณการ");
              ถ้า quote พัง/ยังไม่มี ต้องไม่โชว์ค่าเก่าเหมือนคำนวณแล้ว — ระบุ "รอระบบคำนวณ"
              + ติดป้ายยอดโดยประมาณ (server re-derive ตอนสร้างออเดอร์เสมอ) */}
          {(() => {
            const s = summaryFeeState({ delivery_fee: serverFee, source: feeSource }, { pickup: fulfillment === 'pickup' })
            return (
              <>
                <div className="flex justify-between"><span>{s.feeLabel}</span><span data-testid="summary-fee-value">{s.feeValue}</span></div>
                <div className="flex justify-between text-xl font-bold pt-2 border-t border-brand-border"><span>รวมทั้งหมด</span><span className="text-brand-primary" data-testid="summary-total">{total.toFixed(2)} {s.totalSuffix}</span></div>
              </>
            )
          })()}
          <p className="text-xs text-brand-muted">ยอดสุทธิคำนวณใหม่จากระบบตอนยืนยัน (ราคา/ส่วนลด/ค่าส่งเป็นสิทธิ์ของเซิร์ฟเวอร์)</p>
        </div>
      </div>

      <button
        onClick={handlePlaceOrder}
        data-testid="place-order"
        disabled={isProcessing || !selectedRoundId}
        className="btn btn-primary w-full text-lg py-4 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isProcessing ? '⏳ กำลังยืนยัน...' : !selectedRoundId ? (fulfillment === 'pickup' ? (rounds.length > 0 ? '⚠️ รอบวันนี้เต็มทุกรอบ' : '⚠️ แอดมินปิดรับออเดอร์วันนี้แล้ว') : (rounds.length > 0 ? '⚠️ ยังไม่มีรอบที่เปิดรับสำหรับวันนี้' : '⚠️ เลือกรอบจัดส่งก่อน')) : `✅ ยืนยันสั่งซื้อ${orderMode === 'PRE_ORDER' ? ' (จองล่วงหน้า)' : ''}`}
      </button>

      {/* UXSWEEP P2-3: แถบยืนยันมือถือ (จอ <lg) — handler/disabled/label ชุดเดียวกับปุ่มหลักด้านบน */}
      <CheckoutStickyBar
        total={total}
        disabled={isProcessing || !selectedRoundId}
        label={isProcessing ? '⏳ กำลังยืนยัน...' : !selectedRoundId ? (fulfillment === 'pickup' ? (rounds.length > 0 ? '⚠️ รอบวันนี้เต็มทุกรอบ' : '⚠️ แอดมินปิดรับออเดอร์วันนี้แล้ว') : (rounds.length > 0 ? '⚠️ ยังไม่มีรอบที่เปิดรับสำหรับวันนี้' : '⚠️ เลือกรอบจัดส่งก่อน')) : `✅ ยืนยันสั่งซื้อ${orderMode === 'PRE_ORDER' ? ' (จองล่วงหน้า)' : ''}`}
        onPlaceOrder={() => void handlePlaceOrder()}
      />
    </div>
  )
}
