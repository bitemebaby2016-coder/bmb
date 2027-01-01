// ============================================
// Bite Me Baby — Web POS (หน้าร้าน) — Task: BACKEND-CAPABILITY-CLOSURE-2026-10-19
//
// Owner requirement: ไม่ซื้อเครื่อง POS เฉพาะทาง — ใช้ระบบ BMB เอง
// * สั่งออเดอร์ผ่าน Order Hub เดิม (create_pickup_order_i / create_order_with_items_i)
// * idempotency: client_submit_key กันกดซ้ำ (124)
// * เงินสด: pos_closeout_order (129) = เดิน transition ที่อนุญาต + ยืนยันชำระเงิน
// * auto-print: print_jobs (128) — ใบเสร็จ/คิวครัว, ยืนยันพิมพ์จริงด้วยมือ
// * กะเงินสด: open_shift / close_shift (129)
// * pickup handover: ตรวจรหัส 6 หลัก + ปิดวงจร (127)
// * R229 (Owner D1–D4 ก): รายการขายลบด้วย ✕ ได้ทันที · "ส่งที่บ้าน" ผูกศูนย์ขนส่งจริง
//   (ค่าส่งจาก compute_delivery_fee/โซนร้าน · ไทร์ไรเดอร์ร้าน vs ร้านเรียกไรเดอร์ให้) ·
//   เงินสดหน้าเคาน์เตอร์โชว์เสมอ · ส่งบ้าน+เงินสด = COD ปลายทาง (ไม่ปิดการขายที่ POS) ·
//   จำลูกค้าด้วยเบอร์ (หนังสือที่จำฝั่ง server migration 262 — พิมพ์เบอร์แล้วเติมชื่อ/ที่ล่าสุดให้)
// * R230 (Owner live feedback จากภาพจริง): จัดแถวรายการขายใหม่ (ชื่อเต็ม 2 บรรทัด ไม่อัดปุ่มไว้แถวเดียว
//   จนแตกตัวอักษร) · POS ผูกแอดออนของเมนูได้แบบเว็บ (radio/checkbox/text + ราคาชุดเดียวกับเว็บ
//   promo_price/option_prices — server คิดเงินจริง)
// * R239 (Owner 2026-12-27 "แยกหมวดหมู่เหมือนกับที่มีให้ถูกต้อง + แอดออน/อัพเซลซิ้ง"): POS แยกหมวด
//   ตามโครงสร้างหน้าร้านตัวเดียวกับ /menu (buildHeadingGroups ผ่าน posCatalog — ลำดับหมวด/สินค้า
//   ตรงเว็บ · หมวดปิด/อาร์ไคฟ์สินค้ายังโชว์กลุ่มสำรอง "อื่นๆ" ไม่หายจากจอ) + ค้นหา/ชิปหมวด +
//   อัพเซลในกล่องแอดออนด้วย resolveUpsellProducts ชุดเดียวกับเว็บ (supersede กติกาเดิม R230
//   "ไม่มี upsell" ตามคำสั่ง Owner รอบนี้ — ปิดสวิตช์อัปเซลที่ตั้งค่าเครื่องพิมพ์/แอดออน = ไม่โชว์)
// * R231 (Owner live-test รอบ 2026-12-26 — "ปริ้นไม่ได้ ไม่มีรายการคิวพิมพ์"): POS เดินวงจรเดียวกับ
//   ศูนย์ออเดอร์ (AdminOrders) เป๊ะ — โหลดออเดอร์จริงจาก orders หลังสร้าง→ยืนยัน (pending→confirmed)
//   ก่อนพิมพ์→พิมพ์คิวครัว/สติกเกอร์แบบรู้สถานะ (begin/finish) แทน payload จำลองเดิม·
//   ส่งที่บ้านไม่บังคับพิกัด/ค่าส่งตอนยืนยัน (ปัก=ค่าส่งศูนย์ขนส่ง / ไม่ปัก=ตกลงหน้าร้าน ไรเดอร์ปักตอน POD)
//   · แก้บั๊กขนาดหน้า POS ใน printService (ส่งค่า มม. แทน px) · migration 263 แคบเฉพาะ POS ไม่มีพิกัด
// ============================================
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { showToast } from '@/components/ui/ToastContainer'
import { supabase } from '@/lib/supabase'
import { getProductsAdmin, getCategoriesAdmin } from '@/lib/bmbAdminApi_products'
import {
  createPosOrder, createPosOrderDetailed, setAgreedDeliveryFee, posCloseoutOrder, listPickupOrders,
  openShift, closeShift, getCurrentShift, PosOrderInput,
  // R51: หมวดบริการหน้าร้าน (ทานที่ร้าน/สั่งกลับบ้าน/รับที่ร้าน) เปิด-ปิดแยกหมวด
  POS_SERVICE_META, POS_SERVICE_TYPES_KEY, DEFAULT_POS_SERVICE_FLAGS,
  loadPosServiceFlags, savePosServiceFlags, posServiceInstruction,
  type PosServiceType, type PosServiceFlags,
} from '@/lib/posApi'
import { writeAuditLog } from '@/lib/auditLog'
import type { OrderForm } from '@/lib/bmbAdminApi_orders'
import {
  fetchPrintJobs, markPrintJob, loadPrinterSettings, runAutoPrint, enqueuePrintJob,
  printOrderTicket, resolveStickerTemplate, describeStickerTemplate,
  resolveStickerShift, buildPrintOrderData,
  // R231: วงจรพิมพ์รู้สถานะชุดเดียวกับ AdminOrders (begin→พิมพ์→finish) แทน mark ตรงแบบเดิม
  beginStickerPrintJob, finishStickerPrintJob,
  // R238: ปิดงานใบครัวที่เลื่อนไว้หลังสติกเกอร์พิมพ์จบ (กันออก 2 ดวง)
  settleDeferredKitchenJobs,
  PrintOrderData, PrintJobRow,
} from '@/lib/printService'
// R231: อ่านออเดอร์จริงจากศูนย์กลางหลังสร้าง + ยืนยันออเดอร์ด้วย RPC เดิม (transition_order_status ผ่าน updateOrderStatus)
import { getOrder, updateOrderStatus, orderInputFingerprint } from '@/lib/bmbAdminApi_orders'
// N-9 (Owner 2026-11-05): สติกเกอร์ Bluetooth อัตโนมัติหลังขาย POS (เส้นทางเดียวกับหน้าออเดอร์)
import { stickerRollForOrder, printStickerRoll, describeStickerRollError } from '@/lib/stickerQueue'
import { niimbotSupported, niimbotWarmConnection } from '@/lib/niimbotBt'
import { SubmitKeyRing, describeOrderSubmitError } from '@/lib/orderSubmitKey'
import { Link } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { ADMIN_NAV_ITEMS, navGroupsForRole } from '@/lib/adminUi'
import { ensureShopConfigLoaded, getShopConfig, getShopHours, subscribeShopConfig } from '@/lib/shopHours'
import { withinShopHours } from '@/lib/shopHoursLogic'
import { getShiftCashSummary, type ShiftCashSummary } from '@/lib/posApi'
import { getBusinessSettings } from '@/lib/bmbAdminApi_settings'
import { isCodEnabled } from '@/lib/codToggle'
// R229: ส่งที่บ้านผูกศูนย์ขนส่ง — ไทร์/ระยะจาก deliveryTiers · ค่าส่งจาก server (fetchServerDeliveryFee)
// หนังสือที่จำด้วยเบอร์ (migration 262: customer_delivery_places) — degrade สวยถ้ายังไม่ apply
import { DeliveryMapPicker } from '@/components/delivery/DeliveryMapPicker'
import { SavedPlacesDropdown, toSavedPlaceOptions } from '@/components/delivery/SavedPlacesDropdown' // R243
import { fetchServerDeliveryFee } from '@/lib/deliveryFeeApi'
import { classifyDeliveryTier, deliveryMethodForTier } from '@/lib/deliveryTiers'
import { haversineDistanceKm } from '@/lib/deliveryRouter'
import { usePlatformConfigStore } from '@/config/platformConfig'
import { normalizeReferralPhone } from '@/lib/referralClient'
import { lookupDeliveryPlacesByPhone, recordDeliveryPlace, type DeliveryPlaceRow } from '@/lib/deliveryPlaceBook'
// R230: แอดออน POS — โหลด addons มาด้วย (เดิมคัดทิ้ง) + ราคาชุดเดียวกับเว็บ (addonDisplay/addonMarginGuard)
// server ยัง re-derive ราคาจริงเสมอ (compute_addons_price) — ตัวเลขที่นี่คือพรีวิวตรงเว็บเท่านั้น
import type { Product, ProductAddon, ProductCategory } from '@/types'
import { addonOptionPrice, addonSelectionsPrice, addOnSummaryText } from '@/lib/addonDisplay'
import { effectiveAddonPrice } from '@/lib/addonMarginGuard'
// R237: POS คิดโหมดขายอัตโนมัติจากตะกร้า (Owner live-test 2026-12-27) — mirror
// engine จริง (142 เมนูปฏิทิน · 143/145 คัทออฟพรีออเดอร์ · 148 เซมเดย์ไม่มีคัทออฟ
// · 141 สินค้าทั่วไปขี่รอบพรีออเดอร์ได้) ใน src/lib/posOrderMode.ts
import { resolvePosCartModeWithPreference, type PosModeResolution, type PosRoundLike } from '@/lib/posOrderMode'
import { bangkokTodayISO, pickNextScheduleDates } from '@/lib/productSchedule'
import type { MenuScheduleRow } from '@/lib/bmbMenuSchedule'
// R239: POS แยกหมวดตามโครงสร้างหน้าร้าน + แอดออน/อัปเซลซิงก์ชุดเดียวกับเว็บ
// (Owner 2026-12-27) — helper pure อยู่ใน posCatalog (buildHeadingGroups +
// resolveUpsellProducts ตัวเดียวกับ /menu และ OrderBuilderModal ไม่ hardcode)
import {
  groupPosProductsByCategory, posCategoryChips, posActiveAddonGroups, resolvePosUpsell,
} from '@/lib/posCatalog'
import {
  UPSELL_CONFIG_KEY, DEFAULT_UPSELL_CONFIG, parseUpsellConfig, type UpsellConfig,
} from '@/lib/upsellConfig'

interface PosProduct {
  id: string; name: string; price: number; is_available?: boolean; addons?: ProductAddon[]
  // R239: ฟิลด์แค็ตตาล็อกสำหรับแยกหมวด/อัปเซล (select('*') มีอยู่แล้ว เดิม type ทิ้ง)
  category_id?: string | null
  is_featured?: boolean | null
  sort_order?: number | null
  // R237: ฟิลด์โหมด canonical (migration 023) — โหลดมาด้วย select('*') เดิม
  // อยู่แล้ว แต่เดิม type ทิ้งไป ทำให้ POS คิดโหมดจากตะกร้าไม่ได้เลย
  available_same_day?: boolean | null
  available_preorder?: boolean | null
  is_preorder?: boolean | null
  archived?: boolean | null
}
/** บรรทัดขาย 1 บรรทัด = เมนูเดียว + แอดออนที่เลือก (POS สั่งแอดออนแยกแถวได้ — ชื่อเดียวกันราคาปกติซ้ำได้) */
interface PosLine {
  product: PosProduct
  quantity: number
  /** R230: แอดออนที่เลือกบรรทัดนี้ [{addonId, addonName, selections, note?}] — ไม่มี = รายการเปล่าแบบเดิม */
  addOns?: Array<{ addonId: string; addonName: string; selections: string[]; note?: string }>
  /** R230: ราคาแอดออนต่อหน่วย (พรีวิวชุดเดียวกับเว็บ — server คิดจริงตอนสร้างออเดอร์) */
  addOnUnitPrice?: number
  /** R230: หมายเหตุรายเมนู (พิมพ์ลงสติกเกอร์ช่อง ORDER LIST + คิวครัว) */
  note?: string
}
interface PosAddonDraft {
  product: PosProduct
  quantity: number
  selected: Record<string, string[]>
  notes: Record<string, string>
  notice: string
  /** R239: ชุดอัปเซลหน้ากล่อง (resolver ชุดเดียวกับเว็บ — คำนวณจาก catalog+config ณ ตอนเปิดกล่อง) */
  upsell: PosProduct[]
  /** R239: id ของเมนูอัปเซลที่ติ๊ก "เพิ่ม" แล้ว (กดเพิ่ม = ลงบรรทัดรถเข็นทันทีทางปุ่มในกล่อง) */
  upsellPicked: string[]
}
interface PosRound {
  id: string; display_name: string; round_key?: string; cutoff_time: string; delivery_start: string; delivery_end: string
  // R237: ฟิลด์สำหรับตัดสินโหมดอัตโนมัติ (วันของรอบ + คัทออฟพรีออเดอร์ 145 + ความจุ)
  scheduled_date?: string
  pre_order_cutoff?: string | null
  max_capacity?: number | string | null
  current_count?: number | string | null
  status?: string
}

function money(n: number): string {
  return '฿' + Number(n ?? 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// R66-D: เวลา "จริง" ของร้าน (ปฏิทินกรุงเทพ) — ใช้เช็กว่าเลยเวลาเปิดปิดร้านหรือยัง
function bkkMsOfDay(d: Date): number {
  return (((d.getTime() + 7 * 3_600_000) % 86_400_000) + 86_400_000) % 86_400_000
}

// R66-D: ความยาวเปิดกะแบบ realtime (h:mm:ss) — นับจากเวลาเปิดกะจริงถึง "ตอนนี้"
function elapsedText(fromIso: string, nowMs: number): string {
  const diff = Math.max(0, nowMs - new Date(fromIso).getTime())
  const h = Math.floor(diff / 3_600_000)
  const m = Math.floor((diff % 3_600_000) / 60_000)
  const s = Math.floor((diff % 60_000) / 1000)
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function AdminPos() {
  const [products, setProducts] = useState<PosProduct[]>([])
  // R239: โครงสร้างแค็ตตาล็อกชุดเดียวกับหน้าร้าน — หมวดทั้งหมด (admin อ่านรวมหมวดปิดไว้จัดกลุ่มสำรอง) + ค่าอัพเซลล่าสุดจาก settings เดิมใน refresh
  const [categories, setCategories] = useState<ProductCategory[]>([])
  const [upsellCfg, setUpsellCfg] = useState<UpsellConfig>({ ...DEFAULT_UPSELL_CONFIG })
  const [posSearch, setPosSearch] = useState('')
  const [posCategoryId, setPosCategoryId] = useState('all')
  const [lines, setLines] = useState<PosLine[]>([])
  const [rounds, setRounds] = useState<PosRound[]>([])
  const [roundId, setRoundId] = useState('')
  // R234 (Owner 2026-12-26): รอบล่วงหน้า (พรุ่งนี้/รอบถัดไปที่ยังเปิด) — ใช้ตอนนอกเวลาทำการ
  // เพื่อ "พิมพ์สติกเกอร์ล่วงหน้าให้ลูกค้า" โดยไม่ต้องรอเวลาเปิดร้าน/รอรอบวันนี้
  // (Master ปิดร้านยังบล็อกทุกอย่างเหมือนเดิม — ดู handleSubmit)
  const [futureRounds, setFutureRounds] = useState<PosRound[]>([])
  const [futureRoundId, setFutureRoundId] = useState('')
  // R237: แถวเมนูปฏิทิน published (โหมดพรีออเดอร์ต้องมี >=1 ของวันนั้น — gate 142)
  // โหลดครั้งเดียวตอนเปิดหน้า ปฏิทินเปลี่ยนระหว่างวัน = รีเฟรชหน้า (เหมือนเว็บ)
  const [scheduleRows, setScheduleRows] = useState<MenuScheduleRow[]>([])
  // R234: เปิดโหมด "พิมพ์ล่วงหน้า" เอง (default ปิด = ขายวันนี้เดิมเป๊ะทุกอย่าง)
  // เปิดเมื่อนอกเวลา หรือเมื่อผู้ขายติ๊กเองเพื่อพิมพ์สติกเกอร์ล่วงหน้าให้ลูกค้า
  const [advancePrint, setAdvancePrint] = useState(false)
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'cash_on_delivery' | 'promptpay_qr' | 'credit_card'>('cash_on_delivery')
  // R229 D2(ก): เงินสดหน้าเคาน์เตอร์ (รับที่ร้าน/ทานที่ร้าน) โชว์เสมอ — สวิตช์ COD ของร้าน (R86)
  // ยังคุมเฉพาะ "เงินสดปลายทาง" ตอนส่งที่บ้าน (D3) · default หน้าเคาน์เตอร์ = เงินสดเหมือนเดิม
  const [codEnabled, setCodEnabled] = useState(false)
  const [notes, setNotes] = useState('')
  // R51: ชนิดบริการหน้าร้าน — default รับที่ร้าน (พฤติกรรมเดิม) · เปิด/ปิดแยกหมวดโดยแอดมิน
  const [serviceFlags, setServiceFlags] = useState<PosServiceFlags>(DEFAULT_POS_SERVICE_FLAGS)
  const [serviceType, setServiceType] = useState<PosServiceType>('pickup')
  const [seat, setSeat] = useState('')
  // R229: ส่งที่บ้าน — ที่อยู่+พิกัดปลายทาง + ค่าส่งจาก server (ศูนย์ขนส่ง) + หนังสือที่จำด้วยเบอร์
  const [homeAddress, setHomeAddress] = useState('')
  const [homeLat, setHomeLat] = useState<number | null>(null)
  const [homeLng, setHomeLng] = useState<number | null>(null)
  const [homeFee, setHomeFee] = useState<number | null>(null)
  const [homeFeeState, setHomeFeeState] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle')
  // R232: ค่าขนส่งตกลงหน้าร้าน (เฉพาะส่งที่บ้านแบบไม่ปักพิกัด) — ตัวเลขสดจากคนขาย
  // server บันทึกจริงผ่าน set_pos_agreed_delivery_fee (264) หลังออเดอร์ยืนยันแล้ว
  const [agreedFeeText, setAgreedFeeText] = useState('')
  const [savedPlaces, setSavedPlaces] = useState<DeliveryPlaceRow[]>([])
  const [savedPlacePick, setSavedPlacePick] = useState('') // R243: ดรอปดาวน์ที่จำ (POD ขึ้นก่อน) — ค่าที่เลือกจากดรอปดาวน์
  const [busy, setBusy] = useState(false)
  // R230: กล่องเลือกแอดออนของเมนูที่จิ้ม (เฉพาะเมนูที่มีแอดออนเปิดขาย) · R239: รวมแถบอัปเซลชุดเดียวกับเว็บในกล่องเดียวกัน
  const [addonDraft, setAddonDraft] = useState<PosAddonDraft | null>(null)
  const [lastResult, setLastResult] = useState<{ order_number: string; pickup_code?: string | null; total_amount: number } | null>(null)
  const [pickupOrders, setPickupOrders] = useState<OrderForm[]>([])
  const [shift, setShift] = useState<Awaited<ReturnType<typeof getCurrentShift>>>(null)
  const [openingCash, setUpdatingCash] = useState('')
  const [countedCash, setCountedCash] = useState('')
  const [printJobs, setPrintJobs] = useState<PrintJobRow[]>([])
  const submitKeys = useRef(new SubmitKeyRing())
  // R66-D: นาฬิกากะ/เวลาเปิดร้านแบบสด + ยอดเงินสดระหว่างกะ (ค่าจริงเท่านั้น)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [cashSummary, setCashSummary] = useState<ShiftCashSummary | null>(null)
  const role = useAuthStore((s) => s.role)
  // dynamic links = ทางลัดไปหน้าจริงของระบบ — ดูจาก nav ชุดเดิม (ไม่สร้างเมนูใหม่)
  // กรองด้วยสิทธิ์ role เดียวกับ AdminNav (pos เห็นเฉพาะของที่ตัวเองเข้าได้)
  const quickLinks = useMemo(() => {
    const wanted = ['/admin', '/admin/orders', '/admin/customers', '/admin/reports']
    const allowed = new Set(navGroupsForRole(role).flatMap((g) => g.items.map((i) => i.to)))
    return ADMIN_NAV_ITEMS.filter((i) => wanted.includes(i.to) && allowed.has(i.to))
  }, [role])

  // R230: ยอดสินค้า = (ราคาปกติ + แอดออนต่อหน่วย) × จำนวน ทุกบรรทัด (server คิดจริงเสมอ)
  const total = useMemo(
    () => lines.reduce((s, l) => s + (Number(l.product.price) + (l.addOnUnitPrice ?? 0)) * l.quantity, 0),
    [lines],
  )

  // R229: ไทร์ส่งที่บ้านจากระยะจริง (ค่าจากศูนย์ขนส่ง delivery_policy ผ่าน platformConfig — ไม่ hardcode)
  const deliveryCfg = usePlatformConfigStore((s) => s.config.delivery)
  // R251: พิกัดร้านแหล่งเดียว (business_settings.kitchen_location → platformConfig.kitchen)
  const kitchenCfg = usePlatformConfigStore((s) => s.config.kitchen)
  const isTakeaway = serviceType === 'takeaway'
  const homeDistanceKm = useMemo(
    () => (homeLat != null && homeLng != null
      ? haversineDistanceKm(kitchenCfg.latitude, kitchenCfg.longitude, homeLat, homeLng)
      : null),
    [homeLat, homeLng, kitchenCfg],
  )
  const homeTier = homeDistanceKm != null
    ? classifyDeliveryTier(homeDistanceKm, deliveryCfg.biteDriveMaxDistanceKm, deliveryCfg.maxServiceKm)
    : null
  // ค่าส่งแสดงผล = จาก server เท่านั้น (null/error = ห้ามเดา — ปุ่มขายบล็อกจนกว่าค่าส่งพร้อมเมื่อส่งบ้าน)
  // R232: ไม่ปักพิกัด = ตัวเลขที่ตกลงหน้าร้านจากช่องป้อนเอง (พรีวิวเท่านั้น — server บันทึกผ่าน 264)
  const agreedFee = (() => {
    const n = Number(agreedFeeText)
    return isTakeaway && !(homeLat != null && homeLng != null) && Number.isFinite(n) && n > 0 ? n : 0
  })()
  const shownFee = isTakeaway ? (homeFee ?? agreedFee) : 0
  const grandTotal = total + (shownFee ?? 0)

  // R229: พิกัดเปลี่ยน → ขอค่าส่งจาก compute_delivery_fee (โซนร้าน + waiver ส่งฟรี 2 ชั้น) ทันที
  useEffect(() => {
    if (!isTakeaway || homeLat == null || homeLng == null || homeDistanceKm == null) {
      setHomeFee(null); setHomeFeeState('idle'); return
    }
    if (homeTier === 'pickup_only') { setHomeFee(null); setHomeFeeState('error'); return }
    let alive = true
    setHomeFeeState('loading')
    void fetchServerDeliveryFee({
      dropoffLatitude: homeLat,
      dropoffLongitude: homeLng,
      deliveryMethod: deliveryMethodForTier(homeTier ?? 'own') ?? 'self_delivery',
      itemsCount: lines.reduce((s, l) => s + l.quantity, 0) || 1,
      distanceKm: homeDistanceKm,
      subtotal: total,
    }).then((q) => {
      if (!alive) return
      if (q.delivery_fee != null) { setHomeFee(q.delivery_fee); setHomeFeeState('ok') }
      else { setHomeFee(null); setHomeFeeState('error') }
    })
    return () => { alive = false }
    // lines/total เปลี่ยน = ขอใหม่ (waiver ส่งฟรีขึ้นกับยอดตะกร้า)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTakeaway, homeLat, homeLng, homeDistanceKm, homeTier, deliveryCfg.biteDriveMaxDistanceKm, deliveryCfg.maxServiceKm, total])

  // R229: พิมพ์เบอร์ครบ → เติมชื่อ/ที่จำล่าสุดอัตโนมัติ (เบอร์เดียวกัน = คนเดียวกัน ทุกช่องทาง)
  // หนังสือยังไม่ apply (262) = lookup คืน [] เงียบ ๆ ไม่บล็อกการขาย
  useEffect(() => {
    const phone = normalizeReferralPhone(customerPhone)
    if (phone.length < 9) { setSavedPlaces([]); return }
    let alive = true
    void lookupDeliveryPlacesByPhone(phone).then((rows) => {
      if (!alive) return
      setSavedPlaces(rows)
      const latest = rows[0]
      if (latest) {
        if (!customerName.trim() && latest.customer_name) setCustomerName(latest.customer_name)
        if (isTakeaway) {
          if (!homeAddress.trim() && latest.address_text) setHomeAddress(latest.address_text)
          if (latest.latitude != null && latest.longitude != null && homeLat == null) {
            setHomeLat(latest.latitude); setHomeLng(latest.longitude)
          }
        }
      }
    })
    return () => { alive = false }
    // เติมเฉพาะตอนเบอร์เปลี่ยน — ไม่ทับสิ่งที่แอดมินพิมพ์เองระหว่างขาย
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerPhone])

  const refresh = useCallback(async () => {
    const [prods, pickups, sh, svc, bset, cats] = await Promise.all([
      getProductsAdmin() as unknown as Promise<PosProduct[]>,
      listPickupOrders(),
      getCurrentShift(),
      loadPosServiceFlags(),
      getBusinessSettings(),
      // R239: หมวดทั้งหมดชุดเดียวกับแอดมินตั้ง (ปิด/อาร์ไคฟ์ยังอ่านมาเพื่อจัดกลุ่มสำรอง ไม่ให้สินค้าหายจากจอ POS)
      getCategoriesAdmin().catch(() => [] as ProductCategory[]),
    ])
    setCodEnabled(isCodEnabled(bset))
    // R239: อัพเซลอ่านจาก settings ชุดเดียวกับเว็บ — แอดมินแก้ upsell_config แล้ว POS เห็นรอบถัดไป (plain parse ไม่พัง = default)
    setUpsellCfg(parseUpsellConfig((bset as Record<string, unknown> | null)?.[UPSELL_CONFIG_KEY]))
    setCategories(cats ?? [])
    setProducts((prods ?? []).filter((p) => p.is_available !== false))
    setPickupOrders(pickups)
    setShift(sh)
    setServiceFlags(svc)
    // หมวดที่ถูกปิด = ห้ามเลือกค้างอยู่ (ดีดกลับไปหมวดแรกที่ยังเปิด)
    setServiceType((cur) => (svc[cur] ? cur : ((Object.keys(svc) as PosServiceType[]).find((k) => svc[k]) ?? 'pickup')))
  }, [])

  useEffect(() => {
    void refresh()
    void (async () => {
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
      const { data } = await supabase
        .from('delivery_rounds')
        .select('id, display_name, round_key, cutoff_time, delivery_start, delivery_end, scheduled_date, pre_order_cutoff, max_capacity, current_count, status')
        .eq('scheduled_date', today)
        .eq('status', 'active')
        .order('delivery_start')
      setRounds((data ?? []) as PosRound[])
      if ((data ?? []).length > 0) setRoundId((data as PosRound[])[0].id)
    })()
    // R234: โหลดรอบล่วงหน้า (active ตั้งแต่วันนี้ขึ้นไป จำกัด 14 วัน) — รอบวันนี้ใช้เหมือนเดิมก่อน
    // ถ้าวันนี้ไม่มีรอบ active (หมดวัน/ปิดรอบ) กล่องล่วงหน้าจะให้เลือกแทน ไม่ต้องแก้โค้ด/ตั้งรอบมือ
    void (async () => {
      try {
        const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
        const horizon = new Date(`${today}T00:00:00+07:00`)
        horizon.setDate(horizon.getDate() + 14)
        const horizonIso = horizon.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
        const { data } = await supabase
          .from('delivery_rounds')
          .select('id, display_name, round_key, cutoff_time, delivery_start, delivery_end, scheduled_date, pre_order_cutoff, max_capacity, current_count, status')
          .eq('status', 'active')
          .gte('scheduled_date', today)
          .lte('scheduled_date', horizonIso)
          .order('scheduled_date', { ascending: true })
          .order('delivery_start', { ascending: true })
          .limit(60)
        const rows = (data ?? []) as Array<PosRound & { scheduled_date?: string }>
        setFutureRounds(rows)
        // ค่าเริ่มต้น: รอบ "พรุ่งนี้" รอบแรก (skips วันนี้ที่หมดแล้ว) — ถ้าไม่มี ใช้รายการแรก
        const tomorrow = new Date(`${today}T00:00:00+07:00`)
        tomorrow.setDate(tomorrow.getDate() + 1)
        const tomorrowIso = tomorrow.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
        const pick = rows.find((r) => r.scheduled_date === tomorrowIso) ?? rows.find((r) => r.scheduled_date && r.scheduled_date > today) ?? rows[0]
        if (pick) setFutureRoundId(pick.id)
      } catch { /* โหลดรอบล่วงหน้าไม่ได้ = กล่องล่วงหน้าไม่ขึ้น (ขายวันนี้เดิมไม่กระทบ) */ }
    })()
    // R237: ปฏิทินเมนู published 85 วันข้างหน้า (หน้าต่างเซิร์ฟเวอร์ preorder_max_days
    // default 40 — เผื่อค่าตั้งร้านใหญ่กว่า) — ใช้ตัดสินโหมดอัตโนมัติ + ขี่ร่วมรอบ
    void (async () => {
      try {
        const today = bangkokTodayISO()
        const horizonDate = new Date(`${today}T00:00:00+07:00`)
        horizonDate.setDate(horizonDate.getDate() + 85)
        const horizonIso = horizonDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
        const { data, error } = await supabase
          .from('menu_schedule')
          .select('id, scheduled_date, product_id, delivery_round_key, is_published, note')
          .eq('is_published', true)
          .gte('scheduled_date', today)
          .lte('scheduled_date', horizonIso)
          .order('scheduled_date', { ascending: true })
          .limit(500)
        if (!error) setScheduleRows((data ?? []) as MenuScheduleRow[])
        else console.warn('[POS] โหลดปฏิทินเมนูไม่สำเร็จ — โหมดพรีออเดอร์จะบอกเหตุชัดแทนการส่งเดา:', error.message)
      } catch { /* โหลดไม่ได้ = resolver บล็อกพรีพร้อมเหตุ (ไม่เดา) */ }
    })()
  }, [refresh])

  // R66-D ①: นาฬิกากะเดินจริงทุก 1 วิ + โหลด/รีเฟรชค่าเปิดปิดร้านจริงจาก business_settings
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [])
  useEffect(() => {
    void ensureShopConfigLoaded()
    return subscribeShopConfig(() => setNowMs(Date.now()))
  }, [])

  // R66-D ②: ยอดเงินสดระหว่างกะ (เปิดกะใหม่ + ทุก 20 วิ) — ดึงไม่ได้ = บอกว่าดึงไม่ได้
  const reloadCashSummary = useCallback(async (openedAt?: string | null) => {
    if (!openedAt) { setCashSummary(null); return }
    setCashSummary(await getShiftCashSummary(openedAt))
  }, [])
  const openedAt = shift?.opened_at ?? null
  useEffect(() => {
    if (!openedAt) { setCashSummary(null); return }
    void reloadCashSummary(openedAt)
    const t = window.setInterval(() => { if (!document.hidden) void reloadCashSummary(openedAt) }, 20_000)
    return () => window.clearInterval(t)
  }, [openedAt, reloadCashSummary])

  // R66-D: เลยเวลาเปิดปิดร้านจริงหรือยัง (null = โหลดค่าไม่สำเร็จ → ห้ามเดา = ไม่เตือน)
  const shopCfg = getShopConfig()
  const hours = getShopHours()
  const pastHours = shopCfg?.shopHoursMs
    ? !withinShopHours(bkkMsOfDay(new Date(nowMs)), shopCfg.shopHoursMs)
    : false
  const masterClosed = shopCfg?.masterOpen === false
  const closeLabel = hours ? `${hours.open}–${hours.close}` : ''

  // R237: โหมดขายคิดอัตโนมัติจากตะกร้า (Owner live-test) — คำนวณสดทุกครั้งที่
  // ตะกร้า/รอบ/ปฏิทินเปลี่ยน ใช้ทั้งป้ายหน้าจอและ handleSubmit (แหล่งตัดสินเดียว)
  // cutoff_hours = order_policy.cutoff_hours ผ่าน platformConfig.delivery (canonical)
  const cutoffHours = usePlatformConfigStore((s) => s.config.delivery.cutoffHours)
  const allRounds = useMemo(
    () => [...rounds, ...futureRounds].filter((r, i, arr) => arr.findIndex((x) => x.id === r.id) === i) as PosRoundLike[],
    [rounds, futureRounds],
  )
  const cartMode: PosModeResolution = useMemo(() => resolvePosCartModeWithPreference({
    items: lines.map((l) => ({
      product_id: l.product.id,
      name: l.product.name,
      is_available: l.product.is_available !== false && l.product.archived !== true,
      available_same_day: l.product.available_same_day,
      available_preorder: l.product.available_preorder,
      is_preorder: l.product.is_preorder,
    })),
    scheduleRows,
    rounds: allRounds,
    cutoffHours,
    preferredRound: (advancePrint || pastHours)
      ? (allRounds.find((r) => r.id === futureRoundId) ?? null)
      : null,
    nowUtcMs: nowMs,
  }), [lines, scheduleRows, allRounds, cutoffHours, advancePrint, pastHours, futureRoundId, nowMs])

  // R239: scheduleMap จากปฏิทิน published ชุดเดียวกับเว็บ (product_id → วันถัดไป)
  // ใช้กรองอัปเซลโหมดพรีออเดอร์ — ปฏิทินยังไม่เผยแพร่ = เมนูพรีไม่โผล่ในแถบแนะนำ (ปลอดภัยกว่าโชว์ผิด)
  const posScheduleMap = useMemo(
    () => pickNextScheduleDates(scheduleRows, bangkokTodayISO()),
    [scheduleRows],
  )

  // R239: หมวดที่โชว์ + ชิปกรอง — ชุดเดียวกับหัวข้อจริง (buildHeadingGroups ผ่าน posCatalog)
  const posGroups = useMemo(
    () => groupPosProductsByCategory(products, categories),
    [products, categories],
  )
  const posChips = useMemo(
    () => posCategoryChips(products, categories),
    [products, categories],
  )
  const posVisibleGroups = useMemo(() => {
    const q = posSearch.trim().toLowerCase()
    return posGroups
      .filter((g) => posCategoryId === 'all' || (g.category?.id ?? '__pos_fallback__') === posCategoryId)
      .map((g) => ({
        ...g,
        products: g.products.filter((p) => !q || p.name.toLowerCase().includes(q)),
      }))
      .filter((g) => g.products.length > 0)
  }, [posGroups, posCategoryId, posSearch])

  // R239: รีเฟรชแค็ตตาล็อกเมื่อแท็บกลับมา visible (แอดมินแก้หมวด/แอดออน/อัปเซลในแท็บอื่นแล้ว POS เห็นทันที — แบบ MenuPage ฝั่งลูกค้า)
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  function openProduct(p: PosProduct) {
    // R230 เดิม: เมนูมีแอดออนเปิดขาย → เปิดกล่องเลือกแอดออนก่อน · ไม่มี → เพิ่มบรรทัดตรง ๆ
    // R239: กล่องเปิดเมื่อมีแอดออนเปิดขาย **หรือ** มีอัปเซลชุดเดียวกับเว็บ (resolvePosUpsell)
    // เมนูไม่มีทั้งคู่ = พฤติกรรมเดิมเป๊ะ (จิ้มซ้ำ = +1 ทันที ไม่เปิดกล่อง)
    const groups = posActiveAddonGroups(p)
    const upsell = resolvePosUpsell(p, products, upsellCfg, posScheduleMap)
    if (groups.length === 0 && upsell.length === 0) {
      addLine(p)
      return
    }
    setAddonDraft({ product: p, quantity: 1, selected: {}, notes: {}, notice: '', upsell, upsellPicked: [] })
  }

  /** R239: กด "เพิ่ม" ที่การ์ดอัปเซลในกล่อง = ลงบรรทัดรถเข็นทันที (เมนูมีแอดออนของมันเอง = เปิดกล่องแยกให้เลือกต่อ) */
  function pickPosUpsell(rec: PosProduct) {
    if (!addonDraft) return
    setAddonDraft((d) => (d ? { ...d, upsellPicked: d.upsellPicked.includes(rec.id) ? d.upsellPicked : [...d.upsellPicked, rec.id] } : d))
    if (posActiveAddonGroups(rec).length > 0) {
      const ownUpsell = resolvePosUpsell(rec, products, upsellCfg, posScheduleMap)
      setAddonDraft({ product: rec, quantity: 1, selected: {}, notes: {}, notice: '', upsell: ownUpsell, upsellPicked: [] })
      return
    }
    addLine(rec)
  }

  function addLine(p: PosProduct) {
    setLines((prev) => {
      const hit = prev.find((l) => l.product.id === p.id && !l.addOns?.length && !l.note)
      if (hit) return prev.map((l) => (l === hit ? { ...l, quantity: l.quantity + 1 } : l))
      return [...prev, { product: p, quantity: 1 }]
    })
  }

  // R230: กลุ่มแอดออนที่ขายได้ของเมนูในกล่อง (ปิดขาย = ไม่โชว์/ไม่คิดราคา — ชุดเดียวกับเว็บ OrderBuilderModal)
  // R239: ใช้ posActiveAddonGroups ตัวเดียวกับ openProduct/การ์ด (แหล่งเดียว ไม่คำนวณซ้ำ)
  function draftGroups(): ProductAddon[] {
    if (!addonDraft) return []
    return posActiveAddonGroups(addonDraft.product)
  }

  function draftAddonUnitPrice(): number {
    if (!addonDraft) return 0
    let sum = 0
    for (const a of draftGroups()) {
      const sel = addonDraft.selected[String(a.id)] ?? []
      if (a.type === 'text') {
        if (sel.length > 0 || (addonDraft.notes[String(a.id)] ?? '').trim() !== '') sum += effectiveAddonPrice(a)
      } else {
        sum += addonSelectionsPrice(a, sel)
      }
    }
    return sum
  }

  function draftToggle(a: ProductAddon, opt: string) {
    if (!addonDraft) return
    const key = String(a.id)
    const cur = addonDraft.selected[key] ?? []
    if (cur.includes(opt)) {
      setAddonDraft({ ...addonDraft, selected: { ...addonDraft.selected, [key]: cur.filter((o) => o !== opt) } })
      return
    }
    if (cur.length >= (a.max_selections || 1)) {
      showToast(`เลือกได้ไม่เกิน ${a.max_selections} อย่างสำหรับ "${a.name}"`, 'warning')
      return
    }
    setAddonDraft({ ...addonDraft, selected: { ...addonDraft.selected, [key]: [...cur, opt] } })
  }

  function draftRadio(a: ProductAddon, opt: string) {
    if (!addonDraft) return
    setAddonDraft({ ...addonDraft, selected: { ...addonDraft.selected, [String(a.id)]: [opt] } })
  }

  function confirmAddonDraft() {
    if (!addonDraft) return
    const chosen = draftGroups()
      .map((a) => {
        const sel = addonDraft.selected[String(a.id)] ?? []
        const note = (addonDraft.notes[String(a.id)] ?? '').trim()
        if (a.type === 'text') {
          if (sel.length === 0 && note === '') return null
          return { addonId: String(a.id), addonName: a.name, selections: sel, ...(note ? { note } : {}) }
        }
        if (sel.length === 0) return null
        return { addonId: String(a.id), addonName: a.name, selections: sel }
      })
      .filter(Boolean) as NonNullable<PosLine['addOns']>
    const unit = draftAddonUnitPrice()
    const notice = addonDraft.notice.trim()
    setLines((prev) => [...prev, {
      product: addonDraft.product,
      quantity: Math.max(1, addonDraft.quantity),
      ...(chosen.length > 0 ? { addOns: chosen, addOnUnitPrice: unit } : {}),
      ...(notice ? { note: notice } : {}),
    }])
    setAddonDraft(null)
  }

  // R230: แก้จำนวน/ลบ "ต่อบรรทัด" (index) — เมนูเดียวกันคนละแอดออน = คนละบรรทัด แก้ไม่ชนกัน
  function setQtyAt(index: number, qty: number) {
    setLines((prev) => (qty <= 0
      ? prev.filter((_, i) => i !== index)
      : prev.map((l, i) => (i === index ? { ...l, quantity: qty } : l))))
  }

  // R230 (Owner): กากบาทลบรายการนี้ออกทันที (ไม่ต้องพิมพ์ 0)
  function removeLineAt(index: number) {
    setLines((prev) => prev.filter((_, i) => i !== index))
  }
  function clearLines() {
    setLines([])
  }

  async function handleSubmit() {
    if (lines.length === 0) { showToast('ยังไม่มีสินค้าในรายการ', 'error'); return }
    // R237: โหมด+รอบตัดสินอัตโนมัติจากตะกร้า (Owner live-test) — R234 คงเป็นแค่
    // เจตนา "พิมพ์ล่วงหน้า" (preferredRound ใน cartMode) ไม่บังคับโหมดอีกต่อไป
    // ตะกร้าขายไม่ได้ตามกติกาเซิร์ฟเวอร์ = บอกเหตุผลไทยชัด ห้ามส่งไปตายที่ RPC
    const modeNow = resolvePosCartModeWithPreference({
      items: lines.map((l) => ({
        product_id: l.product.id,
        name: l.product.name,
        is_available: l.product.is_available !== false && l.product.archived !== true,
        available_same_day: l.product.available_same_day,
        available_preorder: l.product.available_preorder,
        is_preorder: l.product.is_preorder,
      })),
      scheduleRows,
      rounds: allRounds,
      cutoffHours,
      preferredRound: (advancePrint || pastHours)
        ? (allRounds.find((r) => r.id === futureRoundId) ?? null)
        : null,
      nowUtcMs: Date.now(),
    })
    if (!modeNow.ok || !modeNow.roundId || !modeNow.mode) {
      showToast(modeNow.message, 'error')
      return
    }
    const isAdvance = advancePrint || pastHours
    const effectiveRoundId = modeNow.roundId
    const effScheduledDate: string | undefined = modeNow.scheduledDate ?? undefined
    const isPreOrderSale = modeNow.mode === 'PRE_ORDER'
    if (!customerName.trim()) { showToast('กรุณากรอกชื่อลูกค้า', 'error'); return }
    // R229: ต้องเปิดกะเฉพาะขายเก็บเงินสดทันที — ส่งบ้านแบบ COD ปลายทาง (D3) ไม่ต้องเปิดกะก่อน
    // R234: ล่วงหน้า+เงินสดหน้าเคาน์เตอร์ = ยังไม่เก็บเงินตอนนี้ (พิมพ์ล่วงหน้า) → ไม่บังคับเปิดกะ
    // (เงินสดจริงเก็บตอนส่งมอบ/ปิดขายที่ศูนย์ออเดอร์ — ห้าม posCloseout ในโหมดล่วงหน้า ดูท้ายฟังก์ชัน)
    const isCounterCash = paymentMethod === 'cash_on_delivery' && !isTakeaway && !isPreOrderSale
    if (isCounterCash && !shift) { showToast('กรุณาเปิดกะก่อนขาย (เงินสด)', 'warning'); return }
    if (!serviceFlags[serviceType]) { showToast('หมวดบริการนี้ถูกปิดอยู่ — เปิดที่กล่อง "เปิด/ปิดหมวดบริการ" ก่อน', 'error'); return }
    // R231: ส่งที่บ้าน = ร้านกดแทนลูกค้า — "พิกัด/ค่าส่ง" เป็นทางเลือก: ปักพิกัด = ค่าส่งศูนย์ขนส่งเด๊ะ ๆ /
    // ไม่ปัก = ตกลงหน้าร้านกันเอง พิกัดจริงไรเดอร์ปักตอน POD
    // R236 (Owner 2026-12-27 "POS พริ้นท์สติกเกอร์ ไม่ต้องบังคับที่อยู่ไม่ใช่เหรอ" —
    // ทาง A ที่ Owner เลือกหลังอ่าน Master Rules: ไม่มี migration ใหม่):
    // ที่อยู่ช่องกรอก "ไม่บังคับ" ที่ POS แล้ว — ด่านกิ่งส่งที่บ้านเหลือแค่เบอร์ 9+ หลัก
    // (หนังสือเบอร์ใช้เบอร์จำลูกค้ารอบหน้า) + ปักแล้วเกินเพดานสูงสุดยัง ERR เหมือนเดิม
    // ส่วนโหมดล่วงหน้า (PRE_ORDER): trigger เดิม validate_pre_order_delivery (m037)
    // ยังบังคับ dropoff_detail ไม่ว่างทุกช่องทาง เราจึงไม่แตะฐานข้อมูลเลย — POS เติม
    // ที่อยู่สำรองจากชื่อ+เบอร์ให้ตอนส่งออเดอร์เท่านั้น (ดู effectiveHomeAddress ด้านล่าง)
    // เว็บลูกค้ายังบังคับที่อยู่พรีออเดอร์จากช่องกรอกของตัวเองเหมือนเดิมเป๊ะ
    if (isTakeaway) {
      if (normalizeReferralPhone(customerPhone).length < 9) { showToast('ส่งที่บ้านต้องกรอกเบอร์ลูกค้า (ใช้จำชื่อ/สถานที่ให้อัตโนมัติรอบหน้า)', 'error'); return }
      if (homeTier === 'pickup_only') { showToast(`อยู่นอกพื้นที่จัดส่ง (เกิน ${deliveryCfg.maxServiceKm} กม.) — เปลี่ยนเป็นรับที่ร้าน`, 'error'); return }
    }
    // R66-D: เตือนตามเวลาเปิดปิดร้าน "จริง" ก่อนขาย (server ยังเป็นคนตัดสิน INSERT — ที่นี่คือประตูหน้าร้าน)
    // R234: นอกเวลา + โหมดล่วงหน้า = ตั้งใจพิมพ์ล่วงหน้า ไม่ต้องถามซ้ำ (Master ปิดยังบล็อกด้านล่าง)
    if (pastHours && !isAdvance) {
      const okSell = window.confirm(
        `${closeLabel || 'เวลาเปิดร้าน'} ผ่านไปแล้ว — เวลาจริง ${new Date(nowMs).toLocaleTimeString('th-TH')} น. ` +
        'จะขายกรณีพิเศษต่อไหม? (ถ้าหมดวันแล้วให้กด "ปิดกะ + กระทบยอด")',
      )
      if (!okSell) return
    }

    setBusy(true)
    // R51: ป้ายชนิดบริการแนบหัว special_instructions (ครัว/สติกเกอร์ Notice เห็นทันที) — engine เดิม 127
    const serviceNote = posServiceInstruction(serviceType, seat)
    // R236 ทาง A: ที่อยู่ว่างที่ POS ไม่บล็อกการขาย — แต่ PRE_ORDER ถูก trigger เดิม (m037)
    // บังคับ dropoff_detail ไม่ว่าง เราจึงส่งที่อยู่สำรอง "ชื่อ + เบอร์" ให้เฉพาะตอนสร้างออเดอร์
    // (ผ่าน trigger เดิมเป๊ะ ไม่แตะ DB/RLS) — ค่านี้ไม่ใช่สถานที่จริง ห้ามบันทึกเป็นสถานที่จำ
    // ลงหนังสือเบอร์ (ดู recordDeliveryPlace ด้านล่างที่เช็ก homeAddress ดิบเท่านั้น)
    const typedHomeAddress = homeAddress.trim()
    const effectiveHomeAddress = typedHomeAddress || `${customerName.trim()} ${customerPhone.trim()}`.trim()
    const usedAddressFallback = isTakeaway && !typedHomeAddress
    const input = {
      // R230: แอดออนส่งเป็น options ชุดเดียวกับเว็บ (addOns+notice+addOnTotal พรีวิว) — server re-derive ราคาจริง
      items: lines.map((l) => ({
        product_id: l.product.id,
        quantity: l.quantity,
        options: (l.addOns?.length || l.note) ? {
          ...(l.addOns?.length ? { addOns: l.addOns } : {}),
          ...(l.note ? { notice: l.note } : {}),
          addOnTotal: Number(((l.addOnUnitPrice ?? 0) * l.quantity).toFixed(2)),
        } : undefined,
        special_request: l.note ?? '',
      })),
      delivery_round_id: effectiveRoundId,
      // R229: ส่งที่บ้าน = fulfillment delivery เข้า Order Hub เดิม (คิวจัดส่ง/ศูนย์ขนส่ง) — หน้าเคาน์เตอร์คง pickup เดิม
      fulfillment: (isTakeaway ? 'delivery' : 'pickup') as 'delivery' | 'pickup',
      customer_name: customerName.trim(),
      customer_phone: customerPhone.trim(),
      payment_method: paymentMethod,
      special_instructions: [serviceNote, notes.trim()].filter(Boolean).join(' · ') || undefined,
      // R237: โหมดจาก resolver อัตโนมัติ + วันที่ผูกของรอบนั้น (server ตรวจซ้ำเสมอ)
      order_mode: modeNow.mode as 'PRE_ORDER' | 'SAME_DAY',
      ...(isPreOrderSale && effScheduledDate ? { scheduled_date: effScheduledDate } : {}),
      ...(isTakeaway ? {
        // R236 ทาง A: ส่ง effectiveHomeAddress (พิมพ์เองหรือ fallback ชื่อ+เบอร์เมื่อเว้นว่าง)
        delivery_address: effectiveHomeAddress,
        delivery_method: deliveryMethodForTier(homeTier ?? 'own') ?? 'self_delivery',
        dropoff_latitude: homeLat ?? undefined,
        dropoff_longitude: homeLng ?? undefined,
        distance_km: homeDistanceKm ?? undefined,
      } : {}),
    }
    // POS = counter pickup (127); duplicate protection = 124 submit key ring
    // R231: fingerprint ต้องครอบทุกฟิลด์ที่ส่งเข้า RPC จริง (เดิมขาด dropoff/address/dist/options บางส่วน
    // → payload เดิมแต่ timestamp/fee เปลี่ยนเล็กน้อยชน ERR_IDEMPOTENCY_CONFLICT ฝั่ง server (124 R1)
    // แล้ว release ทิ้ง = กดขายครั้งที่ 2 พังทั้งที่ควรเป็นบิลใหม่) — ใช้ helper เดียวกับ Checkout
    // (orderInputFingerprint) + ซีลด้วยรายการบรรทัดดิบของ POS กันแอดออน/โน้ตเพี้ยนไม่ตรงกัน
    const fp = orderInputFingerprint({
      items: input.items.map((it) => ({ product_id: it.product_id, quantity: it.quantity, options: (it as any).options ?? {}, special_request: it.special_request ?? '' })),
      delivery_round_id: input.delivery_round_id,
      delivery_method: input.delivery_method ?? (isTakeaway ? 'self_delivery' : 'pickup'),
      delivery_address: input.delivery_address ?? '',
      dropoff_latitude: input.dropoff_latitude,
      dropoff_longitude: input.dropoff_longitude,
      customer_name: input.customer_name,
      customer_phone: input.customer_phone ?? '',
      payment_method: input.payment_method,
      special_instructions: input.special_instructions ?? '',
      distance_km: input.distance_km,
      order_mode: input.order_mode ?? 'SAME_DAY',
      source_channel: 'POS',
    }) + '|' + JSON.stringify(lines.map((l) => ({ id: l.product.id, q: l.quantity, a: l.addOns ?? null, n: l.note ?? '' })))
    const submitKey = submitKeys.current.keyFor(fp)
    // R187: วอร์มการเชื่อมต่อเครื่องพิมพ์ตั้งแต่จังหวะกดขาย — หน้าต่างเลือก B1 Pro เด้งตอน gesture สด
    // (เดิมเชื่อมเอาทีหลังผ่าน await หลายชั้น = gesture หมดอายุ พิมพ์อัตโนมัติพังทุกครั้งแบบหน้า Orders)
    void niimbotWarmConnection()
    const outcome = await createPosOrderDetailed({ ...input, client_submit_key: submitKey } as PosOrderInput)
    const result = outcome.result
    if (!result) {
      submitKeys.current.release(fp)
      // R232: โชว์เหตุจริงจาก server (ERR_* → ข้อความไทยที่บอกวิธีแก้) แทน “ลองใหม่” ลอย ๆ
      showToast(`สร้างออเดอร์ไม่สำเร็จ (ไม่มีออเดอร์ซ้ำ): ${describeOrderSubmitError(outcome.errorCode ?? undefined)}`, 'error')
      setBusy(false)
      return
    }
    submitKeys.current.release(fp)
    setLastResult({ order_number: result.order_number, pickup_code: (result as any).pickup_code, total_amount: result.total_amount })
    showToast(`สร้างออเดอร์ #${result.order_number} สำเร็จ`, 'success')

    // auto-print receipt + kitchen ticket (print failure NEVER affects the order)
    // R231: วงจรเดียวกับศูนย์ออเดอร์ (AdminOrders.acceptOrderCore) เป๊ะ — โหลดออเดอร์จริงจาก orders
    // (getOrder เดิม) → ยืนยันออเดอร์ (pending→confirmed ผ่าน updateOrderStatus เดิม = trigger สร้างงาน
    // kitchen_ticket ให้ก่อนพิมพ์) → พิมพ์คิวครัว/สติกเกอร์จากแถวจริงแบบรู้สถานะ (begin/finish เดิม)
    // เดิม POS ส่ง payload จำลองให้ runAutoPrintPair ซึ่งกรองเฉพาะงานที่ยังไม่พิมพ์ — ออเดอร์ใหม่ยัง pending
    // = ไม่มีงาน kitchen อยู่เลย พิมพ์เงียบหายทุกครั้ง และสติกเกอร์ mark ตรงข้าม state machine จนงานค้าง
    try {
      const settings = await loadPrinterSettings()
      const full = await getOrder(result.order_number)
      if (!full) {
        showToast('สร้างออเดอร์แล้วแต่โหลดข้อมูลออเดอร์จริงไม่สำเร็จ — กดพิมพ์เองที่ศูนย์ออเดอร์ได้', 'warning')
      } else {
        // ยืนยันออเดอร์ก่อนพิมพ์เสมอ (เหมือนปุ่ม "รับออเดอร์" ที่ศูนย์ออเดอร์) — replay ของคีย์เดิมที่ยืนยันแล้ว = ข้าม
        if (full.status === 'pending') {
          const confirmed = await updateOrderStatus(result.order_number, 'confirmed')
          if (!confirmed) {
            showToast('ยืนยันออเดอร์ไม่สำเร็จ (state machine rule) — ออเดอร์ยังอยู่รอยืนยันที่ศูนย์ออเดอร์', 'warning')
          } else {
            showToast(`ยืนยันออเดอร์ #${result.order_number} แล้ว (pending → confirmed)`, 'success')
          }
        }
        const confirmedRow = (await getOrder(result.order_number)) ?? full
        // R232 (Owner live-test): อย่าพึ่ง trigger สร้างงานใบครัวอย่างเดียว — เปิดงาน
        // kitchen_ticket เองผ่าน enqueuePrintJob เดิม (idempotent) หลังยืนยันสำเร็จ
        // ก่อนพิมพ์เสมอ ถ้า trigger ไม่ทำงาน งานจะขาดและ runAutoPrint กรองเจอ 0 ทันที
        if (settings.autoPrintKitchen) {
          const kitchenJobId = await enqueuePrintJob(result.order_number, 'kitchen_ticket')
          if (!kitchenJobId) {
            showToast(`เปิดงานพิมพ์ใบสั่งครัวของ #${result.order_number} ไม่สำเร็จ — กดพิมพ์คิวครัวซ้ำที่กล่องงานพิมพ์ล่าสุดด้านล่าง หรือพิมพ์เองที่ศูนย์ออเดอร์`, 'warning')
          }
        }
        // R232: ค่าขนส่งตกลงหน้าร้าน (ส่งที่บ้านแบบไม่ปักพิกัดเท่านั้น — 264)
        // server บันทึกจริงและคำนวณยอดรวมใหม่ให้; ไม่ apply = ค่าส่งคง 0 ตาม R231
        // (degrade อย่างซื่อสัตย์ พร้อมเตือนชัด ไม่เงียบ)
        // R236: บันทึกก่อนพิมพ์เสมอ + โหลดแถวใหม่หลังบันทึก — เดิมพิมพ์จาก confirmedRow ที่โหลดก่อน
        // บันทึกค่าตกลง (ค่าส่งยัง 0) ทำให้สติกเกอร์โชว์ค่าส่งผิดแม้บิลจริงถูกต้องแล้ว:
        // "พิมพ์ใส่คือมีค่าส่ง ไม่พิมพ์คือโปรระบบ" ต้องตรงกันทั้งบิลและสติกเกอร์
        let printRow = confirmedRow
        if (isTakeaway && agreedFee > 0) {
          const feeRes = await setAgreedDeliveryFee(result.order_number, agreedFee)
          if (!feeRes.ok) {
            showToast(`บันทึกค่าขนส่งที่ตกลง ฿${agreedFee} ไม่สำเร็จ: ${feeRes.error} — ค่าส่งในบิลยังเป็น 0 ให้แก้ที่ศูนย์ออเดอร์`, 'warning')
          } else {
            showToast(`บันทึกค่าขนส่งที่ตกลงหน้าร้าน ฿${agreedFee} ลงบิลแล้ว`, 'success')
            printRow = (await getOrder(result.order_number)) ?? printRow
          }
        }
        const shift = await resolveStickerShift(printRow.delivery_round_id)
        const printData = buildPrintOrderData({ ...printRow, delivery_shift: shift })
        // R238 (Owner live 2026-12-27 "ออกมาสองดวง"): ใบครัวกับสติกเกอร์คือกระดาษ
        // ใบเดียวกัน (R27) — หลังขาย POS เหลือทางพิมพ์กระดาษเดียว = รอบสติกเกอร์
        // Bluetooth (autoPrintStickers) · ใบครัวเปิดงาน/ยืนยันสถานะตามเดิม แต่ไม่ยิง
        // กระดาษซ้ำ (defer: sent รอไว้ แล้วปิด printed หลังสติกเกอร์สำเร็จจริง)
        // สวิตช์สติกเกอร์ปิด/เบราว์เซอร์ไม่มี Bluetooth = ใบครัวพิมพ์เองตามเดิมเป๊ะ
        const stickerWillPrint = settings.autoPrintStickers === true && niimbotSupported()
        const kitchenResults = await runAutoPrint(printData, 'kitchen_ticket', settings, { deferKitchenToSticker: stickerWillPrint })
        const deferredKitchenJobIds = stickerWillPrint ? kitchenResults.map((r) => r.jobId) : []
        if (kitchenResults.length === 0 && settings.autoPrintKitchen) {
          showToast('ข้ามพิมพ์ใบสั่งครัวอัตโนมัติ: ไม่มีงานคิวครัวค้างอยู่ (อาจพิมพ์ไปแล้ว) — กดพิมพ์เองที่ศูนย์ออเดอร์ได้', 'info')
        } else if (!stickerWillPrint && kitchenResults.some((r) => r.status === 'failed')) {
          showToast('พิมพ์ใบสั่งครัวไม่สำเร็จ — ตรวจเครื่องพิมพ์แล้วกดพิมพ์ใหม่ที่ศูนย์ออเดอร์', 'warning')
        }
        setPrintJobs(await fetchPrintJobs(result.order_number))
        // N-9 (Owner 2026-11-05): สติกเกอร์ 1 ดวง/ชิ้น ผ่าน Bluetooth ตรง อัตโนมัติหลังขาย
        // (เส้นทางเดียวกับปุ่ม "รับออเดอร์" ที่หน้าออเดอร์ · สวิตช์ autoPrintStickers ปิด = ข้ามพร้อมบอกสาเหตุ)
        // R231: เปิดรอบพิมพ์แบบรู้ state machine (beginStickerPrintJob เดิม) แทน enqueue+mark('sent') ตรงที่พังเงียบ
        if (settings.autoPrintStickers) {
          if (niimbotSupported()) {
            const roll = stickerRollForOrder(printData)
            const begun = await beginStickerPrintJob(result.order_number)
            if (begun.alreadyPrinted) {
              showToast('ออเดอร์นี้พิมพ์สติกเกอร์ไปแล้ว — ข้ามพิมพ์อัตโนมัติ (พิมพ์ซ้ำได้จากปุ่มที่ศูนย์ออเดอร์)', 'info')
              // R238: สติกเกอร์เคยพิมพ์แล้ว = กระดาษออกแล้วจริง งานครัวที่เลื่อนไว้ปิด printed ให้จบวงจร
              await settleDeferredKitchenJobs(deferredKitchenJobIds, true)
            } else {
              showToast(`กำลังพิมพ์สติกเกอร์ ${roll.length} ใบ (Bluetooth ต่อคิว)…`, 'info')
              try {
                await printStickerRoll(roll, {
                  offsetY: settings.stickerOffsetYPx ?? 0,
                  faceH: settings.stickerFaceHPx ?? 709,
                  density: settings.stickerDensity ?? 3,
                  // R234: ส่ง settings ทั้งก้อน — หลังขายเคารพเทมเพลตค้างค่า (auto/bmb/pos) ชุดเดียวกับศูนย์ออเดอร์
                  printerSettings: settings,
                })
                await finishStickerPrintJob(begun.jobId, true)
                // R238: สติกเกอร์สำเร็จ = ใบครัวใบเดียวกันสำเร็จ — ปิดงานครัวที่เลื่อนไว้เป็น printed
                await settleDeferredKitchenJobs(deferredKitchenJobIds, true)
                showToast(`✅ สติกเกอร์ ${roll.length} ใบ (Bluetooth) — เครื่องยืนยันครบแล้ว`, 'success')
              } catch (e) {
                await finishStickerPrintJob(begun.jobId, false, describeStickerRollError(e))
                // R238: สติกเกอร์ล้ม = งานครัวที่เลื่อนไว้ต้องไม่ค้าง printed ปลอม — mark failed ด้วยเหตุเดียวกัน (พิมพ์ซ้ำได้จากปุ่ม)
                await settleDeferredKitchenJobs(deferredKitchenJobIds, false, describeStickerRollError(e))
                showToast('พิมพ์สติกเกอร์อัตโนมัติไม่สำเร็จ: ' + describeStickerRollError(e), 'warning')
              }
            }
            setPrintJobs(await fetchPrintJobs(result.order_number))
          } else {
            showToast('ข้ามพิมพ์สติกเกอร์อัตโนมัติ: เบราว์เซอร์นี้ไม่รองรับ Web Bluetooth — เปิดด้วย Chrome/Edge (https)', 'warning')
          }
        } else {
          showToast('ข้ามพิมพ์สติกเกอร์อัตโนมัติ: สวิตช์ Auto-Print สติกเกอร์ปิดอยู่ — เปิดได้ที่ ตั้งค่า → เครื่องพิมพ์ หรือกดพิมพ์ที่ศูนย์ออเดอร์', 'warning')
        }
      }
    } catch (e) {
      // R232: ห้ามเงียบ — ข้อผิดพลาดหลังขายทุกขั้นต้องเด้งบอกคนขายพร้อมเลขออเดอร์
      // (เดิมบันทึกแค่ console แล้วจอดนิ่ง: ออเดอร์สร้างแล้วแต่ไม่ยืนยัน/ไม่พิมพ์/ไม่เคลียร์)
      console.warn('[POS] auto-print failed (order unaffected):', e)
      showToast(`ออเดอร์ #${result.order_number} สร้างแล้ว แต่ขั้นตอนยืนยัน/พิมพ์อัตโนมัติสะดุด: ${String((e as { message?: unknown })?.message ?? e).slice(0, 160)} — ดูงานพิมพ์ล่าสุดด้านล่างแล้วพิมพ์ซ้ำได้ทันที หรือเปิดศูนย์ออเดอร์`, 'warning')
    }

    // R229 D3(ก): ส่งบ้าน+เงินสด = COD ปลายทาง — ห้ามปิดการขายที่ POS (รอไรเดอร์ส่งสำเร็จ/แอดมินยืนยันรับชำระ)
    // cash counter sale: close out immediately (legal transitions + paid) — เฉพาะหน้าเคาน์เตอร์เท่านั้น
    // R234: โหมดล่วงหน้า (PRE_ORDER) ห้ามปิดการขายเงินสดที่ POS — เงินยังไม่เก็บตอนพิมพ์ล่วงหน้า
    // (เก็บตอนส่งมอบ/ยืนยันชำระที่ศูนย์ออเดอร์เหมือน COD ปลายทาง) · ขายวันนี้เดิมปิดทันทีเหมือนเดิม
    if (paymentMethod === 'cash_on_delivery' && !isTakeaway && !isPreOrderSale) {
      const close = await posCloseoutOrder(result.order_number, true)
      if (close.ok) {
        showToast(`ปิดการขาย #${result.order_number} — รับชำระแล้ว`, 'success')
        void reloadCashSummary(shift?.opened_at)
      } else showToast(`ออเดอร์สร้างแล้ว แต่ปิดการขายไม่สำเร็จ: ${close.error}`, 'warning')
    }

    // R229: จำสถานที่ลงหนังสือด้วยเบอร์ (เบอร์เดียวกัน = คนเดียวกันทุกช่องทาง) — พังเงียบ ไม่บล็อกการขาย
    // R236 ทาง A: ใช้ที่อยู่ "ดิบที่พิมพ์เอง" เท่านั้น — ค่า fallback ชื่อ+เบอร์ไม่ใช่สถานที่จริง
    // ห้ามบันทึกเป็นสถานที่จำ (กันสถานที่ปลอมปนหนังสือเบอร์จนรอบหน้าดึงมาใช้ผิด)
    if (isTakeaway && !usedAddressFallback && normalizeReferralPhone(customerPhone).length >= 9) {
      void recordDeliveryPlace({
        phone: customerPhone,
        customerName: customerName.trim(),
        addressText: homeAddress.trim(),
        latitude: homeLat,
        longitude: homeLng,
        source: 'pos_home',
        orderNumber: result.order_number,
      })
    }
    setLines([]); setCustomerName(''); setCustomerPhone(''); setNotes(''); setSeat('')
    setHomeAddress(''); setHomeLat(null); setHomeLng(null); setSavedPlaces([]); setSavedPlacePick(''); setAgreedFeeText('') // R243: ล้างดรอปดาวน์ที่จำหลังขาย
    await refresh()
    setBusy(false)
  }

  // R51: เปิด/ปิดหมวดบริการแยกกัน (business_settings.pos_service_types — key เดียวของระบบ settings)
  const enabledTypes = (Object.keys(POS_SERVICE_META) as PosServiceType[]).filter((k) => serviceFlags[k])
  async function handleSaveServiceFlags(next: PosServiceFlags) {
    setServiceFlags(next)
    const r = await savePosServiceFlags(next)
    if (r.ok) {
      showToast('บันทึกหมวดบริการแล้ว', 'success')
      void writeAuditLog({ action: 'settings_change', entity_type: 'business_settings', entity_id: POS_SERVICE_TYPES_KEY, description: 'POS service categories updated', metadata: { [POS_SERVICE_TYPES_KEY]: next } })
    } else {
      showToast(`บันทึกหมวดบริการไม่สำเร็จ: ${r.error ?? 'unknown'}`, 'error')
      setServiceFlags(await loadPosServiceFlags())
    }
  }

  // ---------- shift / cash ----------
  async function handleOpenShift() {
    const r = await openShift(Number(openingCash || 0))
    if (r.ok) { showToast('เปิดกะแล้ว', 'success'); setUpdatingCash(''); await refresh() }
    else showToast(`เปิดกะไม่สำเร็จ: ${r.error}`, 'error')
  }

  async function handleCloseShift() {
    if (!shift) return
    const r = await closeShift(shift.id, Number(countedCash || 0))
    if (r.ok) {
      showToast(`ปิดกะแล้ว — ยอดคาดหวัง ${money(r.expected ?? 0)} · ผลต่าง ${money(r.difference ?? 0)}`, 'success')
      setCountedCash('')
      await refresh()
    } else showToast(`ปิดกะไม่สำเร็จ: ${r.error}`, 'error')
  }

  // ---------- pickup handover ----------
  async function handleHandover(o: OrderForm) {
    const code = window.prompt(`ยืนยันรหัสรับอาหารของออเดอร์ #${o.order_number} (6 หลัก):`, '')
    if (code == null) return
    if (code.trim() !== String(o.pickup_code ?? '')) {
      showToast('รหัสรับอาหารไม่ถูกต้อง — ยกเลิกการส่งมอบ', 'error')
      return
    }
    const r = await posCloseoutOrder(o.order_number, true)
    if (r.ok) { showToast(`ส่งมอบออเดอร์ #${o.order_number} เรียบร้อย`, 'success'); await refresh(); void reloadCashSummary(shift?.opened_at) }
    else showToast(`ส่งมอบไม่สำเร็จ: ${r.error}`, 'error')
  }

  // ---------- manual print (honest states) ----------
  // R231: พิมพ์เองจาก POS ต้องอ่านแถวจริงจากศูนย์ออเดอร์ก่อน (source_channel จริง = POS เทมเพลต 2 + ค่าส่งจริง)
  // เดิมประกอบ payload จาก state ปัจจุบัน (lines ว่างหลังเคลียร์/totals เดา) → พิมพ์ผิด/ว่าง ทั้งที่ออเดอร์มีจริง
  // R234: ปุ่มพิมพ์เองใช้เส้นทางเดียวกับศูนย์ออเดอร์ —
  //   ใบเสร็จ/ใบครัว = printOrderTicket (เคารพเทมเพลตค้างค่า + transport เดิม)
  //   สติกเกอร์ = begin/finish + printStickerRoll ผ่านบลูทูธจริง (ไม่ใช่หน้าต่างพิมพ์ HTML)
  //   Master ปิดร้านยังบล็อกใหม่เสมอ (พิมพ์ซ้ำออเดอร์เดิมก็บล็อก — lib/storeMaster + server gate)
  async function manualPrint(orderNumber: string, type: 'receipt' | 'kitchen_ticket') {
    const full = await getOrder(orderNumber)
    if (!full) { showToast('โหลดข้อมูลออเดอร์จริงไม่สำเร็จ — เปิดศูนย์ออเดอร์แล้วพิมพ์จากรายการออเดอร์', 'error'); return }
    const shift = await resolveStickerShift(full.delivery_round_id)
    const data = buildPrintOrderData({ ...full, delivery_shift: shift })
    const st = await loadPrinterSettings()
    const outcome = await printOrderTicket(full, type, st)
    showToast(outcome === 'sent'
      ? `ส่งงาน${type === 'receipt' ? 'ใบเสร็จ' : 'ใบสั่งครัว'}แล้ว (${describeStickerTemplate(resolveStickerTemplate(data, st))}) — กรุณากด “ยืนยันพิมพ์จริง” เมื่อกระดาษออก`
      : 'ส่งงานพิมพ์ไม่สำเร็จ — ออเดอร์ไม่ได้รับผลกระทบ', outcome === 'sent' ? 'info' : 'warning')
    setPrintJobs(await fetchPrintJobs(orderNumber))
  }

  // R234: พิมพ์สติกเกอร์เองจาก POS (ปุ่ม “พิมพ์สติกเกอร์ซ้ำ” ที่กล่องงานพิมพ์ล่าสุด)
  // ข้ามสวิตช์ Auto-Print เสมอ (กดเอง = เจตนาชัด) · เคารพเทมเพลตค้างค่า + state machine เดิม
  async function manualPrintSticker(orderNumber: string) {
    const st = await loadPrinterSettings()
    if (!niimbotSupported()) {
      showToast('ข้ามพิมพ์สติกเกอร์: เบราว์เซอร์นี้ไม่รองรับ Web Bluetooth — เปิดด้วย Chrome/Edge (https) แล้วลองใหม่', 'warning')
      return
    }
    const full = await getOrder(orderNumber)
    if (!full) { showToast('โหลดข้อมูลออเดอร์จริงไม่สำเร็จ — เปิดศูนย์ออเดอร์แล้วพิมพ์จากรายการออเดอร์', 'error'); return }
    const shift = await resolveStickerShift(full.delivery_round_id)
    const data = buildPrintOrderData({ ...full, delivery_shift: shift })
    const roll = stickerRollForOrder(data)
    const begun = await beginStickerPrintJob(orderNumber)
    let stickerJobId: string | null = begun.alreadyPrinted ? null : begun.jobId
    try {
      showToast(begun.alreadyPrinted ? `กำลังพิมพ์สติกเกอร์ซ้ำ (${describeStickerTemplate(resolveStickerTemplate(data, st))})…` : `กำลังพิมพ์สติกเกอร์ (${describeStickerTemplate(resolveStickerTemplate(data, st))})…`, 'info')
      await printStickerRoll(roll, {
        offsetY: st.stickerOffsetYPx ?? 0,
        faceH: st.stickerFaceHPx ?? 709,
        density: st.stickerDensity ?? 3,
        printerSettings: st,
      })
      await finishStickerPrintJob(stickerJobId, true)
      showToast(begun.alreadyPrinted ? '✅ พิมพ์สติกเกอร์ซ้ำแล้ว' : '✅ สติกเกอร์พิมพ์แล้ว — เครื่องยืนยันครบ', 'success')
    } catch (e) {
      await finishStickerPrintJob(stickerJobId, false, describeStickerRollError(e))
      showToast('พิมพ์สติกเกอร์ไม่สำเร็จ: ' + describeStickerRollError(e), 'warning')
    }
    setPrintJobs(await fetchPrintJobs(orderNumber))
  }
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-brand-accent">🧾 Web POS — ขายหน้าร้าน</h1>

      {/* R66-D: dynamic links — ทางลัดไปหน้าจริงของระบบ (ได้จาก nav ชุดเดิม · role-filter) */}
      <div className="flex flex-wrap gap-2" data-testid="pos-quick-links">
        {quickLinks.map((l) => (
          <Link key={l.to} to={l.to} className="btn btn-outline btn-sm" data-testid={`pos-link-${l.to}`}>
            {l.icon} {l.label}
          </Link>
        ))}
      </div>

      {/* R66-D: เตือนตามเวลาเปิดปิดร้านจริง / สวิตช์ Master — พร้อมบอกให้ปิดกะให้ตรงเวลา
          R234: นอกเวลา (ไม่ใช่ Master) จะมีป้ายล่วงหน้าแทนการบล็อก — Master ยังบล็อกทุกอย่างเหมือนเดิม */}
      {(pastHours || masterClosed) && (
        <div className="card border-2 border-red-300 bg-red-50" data-testid="pos-after-hours-banner">
          <b className="text-red-700">
            ⏰ {masterClosed ? 'ร้านถูกปิดจากสวิตช์ Master ของแอดมิน (พิมพ์ล่วงหน้าก็ทำไม่ได้ — รอเปิด Master ก่อน)' : `เลยเวลาเปิดร้าน ${closeLabel} แล้ว`} — เวลาจริง{' '}
            <span data-testid="pos-banner-clock">{new Date(nowMs).toLocaleTimeString('th-TH')}</span> น.
          </b>
          {!masterClosed && (
            <p className="text-sm text-slate-700 mt-1" data-testid="pos-advance-hint">
              นอกเวลาแบบนี้ยัง <b>พิมพ์สติกเกอร์ล่วงหน้า</b> ให้ลูกค้าได้: ติ๊ก “พิมพ์ล่วงหน้า” ที่กล่องรายการขาย แล้วเลือกรอบวันถัดไป — ระบบจะจองล่วงหน้า (PRE_ORDER) ให้และพิมพ์ใบครัว+สติกเกอร์ทันที (ไม่เก็บเงินสดตอนนี้)
            </p>
          )}
          <p className="text-sm text-slate-700 mt-1">
            {shift
              ? 'ยังเปิดกะอยู่ → กด "ปิดกะ + กระทบยอด" เพื่อปิดกะของวันนี้ให้ตรงเวลาจริง'
              : 'ไม่มีกะเปิดค้างอยู่ — ขายวันนี้แบบเงินสดต้องเปิดกะก่อน (พิมพ์ล่วงหน้าไม่ต้องเปิดกะ)'}
          </p>
        </div>
      )}

      {/* Shift bar */}
      <div className="card">
        <h3 className="font-bold text-brand-accent mb-3">💵 กะเงินสด</h3>
        {shift ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="badge badge-success" data-testid="pos-shift-open">เปิดกะอยู่</span>
            <span className="text-sm text-slate-700">🕐 เวลาจริง <b data-testid="pos-live-clock">{new Date(nowMs).toLocaleTimeString('th-TH')}</b></span>
            <span className="text-sm text-slate-700">⏱️ เปิดกะมา <b data-testid="pos-shift-elapsed">{elapsedText(shift.opened_at, nowMs)}</b></span>
            <span className="text-sm text-slate-700">เงินต้น {money(shift.opening_cash)} · เปิด {new Date(shift.opened_at).toLocaleString('th-TH')}</span>
            <span className="text-sm text-slate-700" data-testid="pos-shift-cash">
              {cashSummary === null
                ? '💵 ยอดเงินสดระหว่างกะ: กำลังโหลด…'
                : cashSummary.ok
                  ? `💵 เงินสดระหว่างกะ ${money(cashSummary.cashTotal)} (${cashSummary.orderCount} ออเดอร์) · คาดปิดกะ ${money(shift.opening_cash + cashSummary.cashTotal)}`
                  : '💵 ดึงยอดเงินสดไม่ได้ — ยอดจริง server คำนวณตอนปิดกะ'}
            </span>
            <input type="number" min="0" step="0.01" placeholder="เงินสดที่นับได้" value={countedCash} onChange={(e) => setCountedCash(e.target.value)} className="input w-40" />
            <button className={`btn ${pastHours ? 'btn-danger' : 'btn-outline'}`} onClick={() => void handleCloseShift()} data-testid="pos-close-shift">ปิดกะ + กระทบยอด</button>
            <Link to="/admin/reports" className="btn btn-outline btn-sm" data-testid="pos-link-close-day">📊 รายงาน/ปิดวัน</Link>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <input type="number" min="0" step="0.01" placeholder="เงินสดตั้งต้น" value={openingCash} onChange={(e) => setUpdatingCash(e.target.value)} className="input w-40" />
            <button className="btn btn-primary" onClick={() => void handleOpenShift()}>เปิดกะ</button>
            <span className="text-xs text-brand-muted">ต้องเปิดกะก่อนขายเงินสด — ระบบกระทบยอดอัตโนมัติตอนปิดกะ</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* R239: Product grid แยกหมวดตามโครงสร้างหน้าร้าน (buildHeadingGroups ชุดเดียวกับ /menu)
            + ค้นหา/ชิปหมวด — แอดมินเพิ่มแก้หมวดหรือเมนูแล้ว POS เห็นทันทีรอบ refresh ถัดไป */}
        <div className="lg:col-span-2 card">
          <h3 className="font-bold text-brand-accent mb-3">🍽️ เมนู</h3>
          <div className="space-y-2 mb-3">
            <input
              className="input w-full"
              placeholder="ค้นเมนู…"
              value={posSearch}
              onChange={(e) => setPosSearch(e.target.value)}
              data-testid="pos-search"
            />
            <div className="flex gap-1.5 overflow-x-auto pb-1" data-testid="pos-category-chips">
              <button
                type="button"
                data-testid="pos-cat-all"
                onClick={() => setPosCategoryId('all')}
                className={`btn btn-sm shrink-0 ${posCategoryId === 'all' ? 'btn-primary' : 'btn-outline'}`}
              >
                🍽️ ทั้งหมด
              </button>
              {posChips.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  data-testid={`pos-cat-${c.id}`}
                  onClick={() => setPosCategoryId(c.id)}
                  className={`btn btn-sm shrink-0 ${posCategoryId === c.id ? 'btn-primary' : 'btn-outline'}`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          {posVisibleGroups.map((g) => (
            <section key={g.category?.id ?? '__pos_fallback__'} className="mb-5" data-testid={`pos-category-section-${g.category?.id ?? 'fallback'}`}>
              <h4 className="font-semibold text-brand-accent mb-2 text-sm">{g.label}</h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {g.products.map((p) => (
                  <button key={p.id} onClick={() => openProduct(p)} className="p-3 rounded-lg border-2 border-brand-border hover:border-brand-primary text-left" data-testid={`pos-product-${p.id}`}>
                    <div className="font-medium text-slate-900 text-sm">{p.name}</div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-brand-primary font-bold">{money(p.price)}</span>
                      {posActiveAddonGroups(p).length > 0 && (
                        <span className="text-xs text-brand-muted" data-testid={`pos-product-addons-${p.id}`}>มีแอดออน</span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}
          {products.length === 0 && <p className="text-sm text-brand-muted">ไม่มีเมนูพร้อมขาย</p>}
          {products.length > 0 && posVisibleGroups.length === 0 && (
            <p className="text-sm text-brand-muted" data-testid="pos-no-results">ไม่พบเมนูที่ตรงกับการค้นหา/หมวดที่เลือก</p>
          )}
        </div>

        {/* Cart */}
        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-brand-accent">🛒 รายการขาย</h3>
            {lines.length > 0 && (
              <button type="button" className="btn btn-outline btn-sm" onClick={clearLines} data-testid="pos-clear-lines">
                ล้างรายการทั้งหมด
              </button>
            )}
          </div>
          {/* R230: แถวรายการจัด 2 บรรทัด — บรรทัด 1 ชื่อเต็ม+✕ · บรรทัด 2 − จำนวน + ราคา/หน่วย (เลิกอัดทุกอย่างไว้แถวเดียวจนชื่อแตกตัวอักษรตามภาพสด) */}
          {lines.map((l, idx) => {
            const unit = Number(l.product.price) + (l.addOnUnitPrice ?? 0)
            const addonText = addOnSummaryText({
              product: l.product as unknown as Product,
              customizations: l.addOns?.length ? { addOns: l.addOns } : {},
            })
            return (
              <div key={`${l.product.id}-${idx}`} className="py-2 border-b border-brand-border" data-testid={`pos-line-${idx}`}>
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium leading-snug" style={{ overflowWrap: 'anywhere' }}>{l.product.name}</div>
                    {addonText && <div className="text-xs text-brand-muted leading-snug mt-0.5" data-testid={`pos-line-addons-${idx}`}>{addonText}</div>}
                    {l.note && <div className="text-xs text-brand-muted leading-snug mt-0.5">📝 {l.note}</div>}
                  </div>
                  <button type="button" className="btn btn-danger btn-sm shrink-0" onClick={() => removeLineAt(idx)} aria-label={`ลบ ${l.product.name} ออกจากรายการ`} data-testid={`pos-remove-${idx}`}>✕</button>
                </div>
                <div className="flex items-center gap-2 mt-1.5">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setQtyAt(idx, l.quantity - 1)} aria-label={`ลดจำนวน ${l.product.name}`} data-testid={`pos-dec-${idx}`}>−</button>
                  <input type="number" min="0" value={l.quantity} onChange={(e) => setQtyAt(idx, Number(e.target.value))} className="input w-16 text-center" aria-label={`จำนวน ${l.product.name}`} data-testid={`pos-qty-${idx}`} />
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setQtyAt(idx, l.quantity + 1)} aria-label={`เพิ่มจำนวน ${l.product.name}`} data-testid={`pos-inc-${idx}`}>+</button>
                  <div className="flex-1 text-right">
                    <span className="font-bold">{money(unit * l.quantity)}</span>
                    {l.quantity > 1 && <span className="text-xs text-brand-muted ml-1">({money(unit)} × {l.quantity})</span>}
                  </div>
                </div>
              </div>
            )
          })}
          {lines.length === 0 && <p className="text-sm text-brand-muted py-1">ยังไม่มีสินค้า — จิ้มเมนูด้านซ้ายเพื่อเพิ่ม</p>}
          <div className="flex justify-between font-bold text-lg mt-3"><span>รวมค่าสินค้า</span><span className="text-brand-primary">{money(total)}</span></div>
          {isTakeaway && (
            <>
              <div className="flex justify-between text-sm mt-1" data-testid="pos-home-fee-row">
                <span>ค่าจัดส่ง (ศูนย์ขนส่ง)</span>
                <span>
                  {homeFeeState === 'loading' && 'กำลังคำนวณ…'}
                  {homeFeeState === 'error' && <span className="text-red-500">คำนวณค่าส่งไม่ได้ — ปักพิกัด/ลองใหม่ (หรือขายแบบตกลงหน้าร้าน)</span>}
                  {homeFeeState === 'ok' && homeFee != null && (homeFee === 0 ? 'FREE (เข้าโปรส่งฟรี)' : money(homeFee))}
                  {/* R231: ไม่ปักพิกัด = ไม่คิดค่าส่งตอนยืนยัน (ตกลงหน้าร้าน/ไรเดอร์ปักตอน POD) — ปุ่มขายไม่บล็อก */}
                  {homeFeeState === 'idle' && `— ตกลงหน้าร้าน (ไม่ปักพิกัด)${agreedFee > 0 ? ` ${money(agreedFee)}` : ''} —`}
                </span>
              </div>
              {homeDistanceKm != null && homeTier && (
                <p className="text-xs text-brand-muted mt-1" data-testid="pos-home-tier">
                  ระยะ ~{homeDistanceKm.toFixed(2)} กม. · {homeTier === 'own' ? 'ไรเดอร์ร้านส่งให้' : homeTier === 'external' ? 'ร้านเรียกไรเดอร์ให้ (ค่าส่งโซน)' : 'นอกพื้นที่จัดส่ง — รับที่ร้านเท่านั้น'}
                </p>
              )}
              <div className="flex justify-between font-bold text-lg mt-2"><span>รวมที่ต้องเก็บ</span><span className="text-brand-primary">{money(grandTotal)}</span></div>
            </>
          )}

          <div className="space-y-2 mt-4">
            {/* R51: ชนิดบริการหน้าร้าน — เฉพาะหมวดที่แอดมินเปิดไว้ */}
            <div className="flex gap-2 flex-wrap" data-testid="pos-service-types">
              {(Object.keys(POS_SERVICE_META) as PosServiceType[]).filter((k) => serviceFlags[k]).map((k) => (
                <button
                  key={k}
                  type="button"
                  data-testid={`pos-service-${k}`}
                  onClick={() => setServiceType(k)}
                  className={`btn btn-sm ${serviceType === k ? 'btn-primary' : 'btn-outline'}`}
                >
                  {POS_SERVICE_META[k].emoji} {POS_SERVICE_META[k].label}
                </button>
              ))}
              {enabledTypes.length === 0 && <span className="text-xs text-red-500">ปิดหมวดบริการไว้ทุกหมวด — เปิดอย่างน้อย 1 หมวดก่อนขาย</span>}
            </div>
            {serviceType === 'dine_in' && (
              <input className="input" placeholder="โต๊ะ/ที่นั่ง (ไม่บังคับ)" value={seat} onChange={(e) => setSeat(e.target.value)} data-testid="pos-seat" />
            )}
            <input className="input" placeholder="ชื่อลูกค้า *" value={customerName} onChange={(e) => setCustomerName(e.target.value)} data-testid="pos-customer-name" />
            <input className="input" placeholder="เบอร์โทร *" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} data-testid="pos-customer-phone" />
            {isTakeaway && (
              <div className="space-y-2 rounded-lg border border-brand-border p-2" data-testid="pos-home-delivery">
                <p className="text-sm font-bold">🛵 ส่งที่บ้าน — ผูกศูนย์ขนส่ง</p>
                {/* R243 (Owner 2026-12-28): ที่จำไว้เป็นดรอปดาวน์ (หลายที่ใต้เบอร์เดียว) — พิกัด POD จากไรเดอร์ขึ้นเป็นหลักก่อน (2B) */}
                <SavedPlacesDropdown
                  options={toSavedPlaceOptions(savedPlaces)}
                  value={savedPlacePick}
                  testId="pos-saved-places"
                  labelTestId="pos-saved-places-label"
                  onSelect={(opt) => {
                    setSavedPlacePick(opt.id)
                    setHomeAddress(opt.addressText || opt.label || '')
                    if (opt.latitude != null && opt.longitude != null) { setHomeLat(opt.latitude); setHomeLng(opt.longitude) }
                  }}
                />
                <input className="input" placeholder="ที่อยู่สำหรับจัดส่ง (ไม่บังคับที่ POS — ปักพิกัดหรือพิมพ์เท่าที่รู้)" value={homeAddress} onChange={(e) => setHomeAddress(e.target.value)} data-testid="pos-home-address" />
                <DeliveryMapPicker
                  latitude={homeLat}
                  longitude={homeLng}
                  onPick={(lat, lng) => { setHomeLat(lat); setHomeLng(lng) }}
                />
                {/* R232: ค่าขนส่งที่ตกลงหน้าร้าน — แสดงเฉพาะยังไม่ปักพิกัดเท่านั้น
                    (ปักแล้วระบบคิดตามโซนศูนย์ขนส่งให้เป๊ะ ช่องนี้หายเอง กันเลขสองชุดชนกัน)
                    ตัวเลขนี้พรีวิวที่หน้าจอ — server บันทึกจริงผ่าน migration 264 */}
                {!(homeLat != null && homeLng != null) && (
                  <div data-testid="pos-agreed-fee-box">
                    <label className="text-xs text-brand-muted" htmlFor="pos-agreed-fee">ค่าขนส่งที่ตกลงกับลูกค้า (บาท) — เว้นว่าง = 0 / ส่งฟรีที่ตกลงกัน</label>
                    <input
                      id="pos-agreed-fee"
                      className="input mt-1"
                      type="number" min="0" step="0.01" inputMode="decimal"
                      placeholder="เช่น 30 (ตกลงหน้าร้าน ไม่ปักพิกัด)"
                      value={agreedFeeText}
                      onChange={(e) => setAgreedFeeText(e.target.value)}
                      data-testid="pos-agreed-fee"
                    />
                  </div>
                )}
                <p className="text-xs text-brand-muted">ปักพิกัดปลายทาง → ระยะ/ไทร์/ค่าส่งคำนวณจากโซนที่ตั้งในศูนย์ขนส่งทันที · ไรเดอร์ส่งสำเร็จระบบจำที่นี้ให้เบอร์นี้อัตโนมัติ</p>
              </div>
            )}
            <select className="input" value={roundId} onChange={(e) => setRoundId(e.target.value)}>
              <option value="">— เลือกช่วงเวลารับ —</option>
              {rounds.map((r) => <option key={r.id} value={r.id}>{r.display_name || r.round_key} ({String(r.delivery_start).slice(0, 5)}–{String(r.delivery_end).slice(0, 5)})</option>)}
            </select>
            {/* R234: พิมพ์ล่วงหน้านอกเวลา — ติ๊กแล้วเลือกรอบวันถัดไป (PRE_ORDER) พิมพ์สติกเกอร์ให้ลูกค้าได้เลย */}
            <label className="flex items-center gap-2 text-sm" data-testid="pos-advance-box">
              <input
                type="checkbox"
                checked={advancePrint}
                onChange={(e) => setAdvancePrint(e.target.checked)}
                data-testid="pos-advance-print"
              />
              <span>🖨️ พิมพ์ล่วงหน้า (ใช้เมื่อนอกเวลาขาย / พิมพ์สติกเกอร์ให้ลูกค้าก่อน)</span>
            </label>
                {(advancePrint || pastHours) && (
              <div className="space-y-1" data-testid="pos-future-round-box">
                <label className="text-xs text-brand-muted" htmlFor="pos-future-round">รอบล่วงหน้าที่จะพิมพ์ให้ (วันถัดไป)</label>
                <select
                  id="pos-future-round"
                  className="input"
                  value={futureRoundId || roundId}
                  onChange={(e) => setFutureRoundId(e.target.value)}
                  data-testid="pos-future-round"
                >
                  <option value="">— เลือกรอบล่วงหน้า —</option>
                  {[...rounds, ...futureRounds].filter((r, i, arr) => arr.findIndex((x) => x.id === r.id) === i).map((r) => {
                    const sd = (r as PosRound & { scheduled_date?: string }).scheduled_date
                    return <option key={r.id} value={r.id}>{sd ? `${sd} · ` : ''}{r.display_name || r.round_key} ({String(r.delivery_start).slice(0, 5)}–{String(r.delivery_end).slice(0, 5)})</option>
                  })}
                </select>
                <p className="text-xs text-brand-muted">
                  {futureRounds.length === 0
                    ? 'ยังไม่มีรอบล่วงหน้าที่เปิดอยู่ — เปิดรอบพรุ่งนี้ที่หน้า “รอบจัดส่ง” ก่อน (โหมดนี้จะไม่ขายเงินสดทันที)'
                    : 'ขายแบบจองล่วงหน้า: ระบบยืนยัน+พิมพ์ใบครัว/สติกเกอร์ทันที แต่จะไม่ปิดขายเงินสดที่ POS (เก็บเงินตอนส่งมอบ)'}
                </p>
              </div>
            )}
            <select className="input" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)} data-testid="pos-payment">
              {/* R229 D2(ก): เงินสดหน้าเคาน์เตอร์โชว์เสมอ · ส่งบ้านโชว์เฉพาะเมื่อสวิตช์ COD ของร้านเปิด */}
              {(!isTakeaway || codEnabled) && (
                <option value="cash_on_delivery">
                  {isTakeaway ? 'เงินสดปลายทาง (COD — เก็บตอนส่งสำเร็จ)' : 'เงินสด (CASH — ปิดการขายทันที)'}
                </option>
              )}
              <option value="promptpay_qr">PROMPT PAY</option>
              <option value="credit_card">บัตรเครดิต</option>
            </select>
            <input className="input" placeholder="หมายเหตุ" value={notes} onChange={(e) => setNotes(e.target.value)} />
            {/* R237: โหมดที่ระบบคิดให้จากตะกร้า — เห็นชัดก่อนกดขาย · ขายไม่ได้ = เหตุผลไทยตรงนี้เลย */}
            {lines.length > 0 && (
              <div
                data-testid="pos-cart-mode"
                data-mode={cartMode.ok ? cartMode.mode : 'blocked'}
                className={`text-xs rounded-lg border px-3 py-2 ${cartMode.ok ? 'border-brand-border text-brand-muted' : 'border-brand-danger text-brand-danger'}`}
              >
                {cartMode.ok
                  ? `🧭 โหมดอัตโนมัติ: ${cartMode.message}`
                  : `⛔ ขายรายการนี้ไม่ได้ตอนนี้ — ${cartMode.message}`}
              </div>
            )}
            <button className="btn btn-primary w-full" disabled={busy || enabledTypes.length === 0 || (isTakeaway && homeTier === 'pickup_only') || masterClosed || (lines.length > 0 && !cartMode.ok)} onClick={() => void handleSubmit()} data-testid="pos-submit">
              {busy ? '⏳ กำลังส่ง...' : (advancePrint || pastHours) && cartMode.mode === 'PRE_ORDER'
                ? `🖨️ พิมพ์ล่วงหน้า (${POS_SERVICE_META[serviceType].label})`
                : isTakeaway ? `✅ ขาย (ส่งที่บ้าน${homeFee != null ? ` — รวม ${money(grandTotal)}` : ''})` : `✅ ขาย (${POS_SERVICE_META[serviceType].label})`}
            </button>
            <p className="text-xs text-brand-muted">
              {isTakeaway
                ? 'ส่งที่บ้านผ่าน Order Hub ชุดเดียวกับเว็บ · ค่าส่ง/ไทร์ตามศูนย์ขนส่ง · เงินสดปลายทางยังไม่ปิดการขายจนส่งสำเร็จ · กันสั่งซ้ำด้วย idempotency key'
                : 'ขายผ่าน Order Hub เดิม · กันสั่งซ้ำด้วย idempotency key · ป้ายชนิดบริการแจ้งลง Notice ของใบสั่งครัว'}
            </p>
          </div>
        </div>
      </div>

      {/* R230: กล่องเลือกแอดออนเฉพาะเมนูที่จิ้ม (ราคาชุดเดียวกับเว็บ · server คิดจริง)
          R239: ชุดอัปเซลในกล่องเดียวกัน — resolver เดียวกับเว็บ (resolveUpsellProducts ผ่าน posCatalog)
          หัวข้อตามที่แอดมินตั้ง (upsellCfg.title) · ปิดสวิตช์อัปเซลที่ตั้งค่า = ไม่โชว์ */}
      {addonDraft && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3" data-testid="pos-addon-dialog" onClick={() => setAddonDraft(null)}>
          <div className="card w-full max-w-lg max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`เลือกแอดออน ${addonDraft.product.name}`}>
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="min-w-0">
                <h3 className="font-bold text-brand-accent leading-snug" style={{ overflowWrap: 'anywhere' }}>{addonDraft.product.name}</h3>
                <div className="text-sm text-brand-muted">{money(addonDraft.product.price)} · เลือกแอดออนของเมนูนี้{addonDraft.upsell.length > 0 ? ' + เมนูแนะนำด้านล่าง' : ''}</div>
              </div>
              <button type="button" className="btn btn-outline btn-sm shrink-0" onClick={() => setAddonDraft(null)} aria-label="ปิด">✕</button>
            </div>
            <div className="space-y-4">
              {draftGroups().map((a) => (
                <div key={String(a.id)} data-testid={`pos-addon-group-${a.id}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-sm">{a.name}</span>
                    <span className="text-xs text-brand-muted">+{money(effectiveAddonPrice(a))}</span>
                  </div>
                  {a.type === 'radio' && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {(a.options ?? []).map((opt) => {
                        const on = (addonDraft.selected[String(a.id)] ?? []).includes(opt)
                        return (
                          <button key={opt} type="button" aria-pressed={on} onClick={() => draftRadio(a, opt)} data-testid={`pos-addon-radio-${a.id}-${opt}`} className={`btn btn-sm ${on ? 'btn-primary' : 'btn-outline'}`}>
                            {opt} <span className="text-xs opacity-80">+{money(addonOptionPrice(a, opt))}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                  {a.type === 'checkbox' && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {(a.options ?? []).map((opt) => {
                        const on = (addonDraft.selected[String(a.id)] ?? []).includes(opt)
                        return (
                          <button key={opt} type="button" aria-pressed={on} onClick={() => draftToggle(a, opt)} data-testid={`pos-addon-check-${a.id}-${opt}`} className={`btn btn-sm ${on ? 'btn-primary' : 'btn-outline'}`}>
                            {on ? '✓ ' : ''}{opt} <span className="text-xs opacity-80">+{money(addonOptionPrice(a, opt))}</span>
                          </button>
                        )
                      })}
                      <div className="w-full text-xs text-brand-muted">เลือกแล้ว {(addonDraft.selected[String(a.id)] ?? []).length}/{a.max_selections || 1} อย่าง</div>
                    </div>
                  )}
                  {a.type === 'text' && (
                    <input
                      className="input mt-1.5"
                      placeholder="ระบุรายละเอียดเพิ่มเติม"
                      maxLength={a.max_len ? Number(a.max_len) : undefined}
                      value={addonDraft.notes[String(a.id)] ?? ''}
                      onChange={(e) => setAddonDraft({ ...addonDraft, notes: { ...addonDraft.notes, [String(a.id)]: e.target.value } })}
                      data-testid={`pos-addon-text-${a.id}`}
                    />
                  )}
                </div>
              ))}
              {/* R239: อัพเซลชุดเดียวกับเว็บ — การ์ดกด "เพิ่ม" ลงบรรทัดทันที (มีแอดออนของตัวเอง = เปิดกล่องต่อ) */}
              {addonDraft.upsell.length > 0 && (
                <section data-testid="pos-upsell-section">
                  <h4 className="font-medium text-sm mb-1.5">✨ {upsellCfg.title}</h4>
                  <div className="space-y-1.5" data-testid="pos-upsell-list">
                    {addonDraft.upsell.map((rec) => {
                      const picked = addonDraft.upsellPicked.includes(rec.id)
                      return (
                        <div key={rec.id} className="flex items-center justify-between gap-2 rounded-lg border border-brand-border px-2.5 py-1.5" data-testid={`pos-upsell-${rec.id}`}>
                          <div className="min-w-0">
                            <div className="font-medium text-sm leading-snug" style={{ overflowWrap: 'anywhere' }}>{rec.name}</div>
                            <div className="text-xs text-brand-muted">{money(rec.price)}{posActiveAddonGroups(rec).length > 0 ? ' · มีแอดออน' : ''}</div>
                          </div>
                          <button
                            type="button"
                            aria-pressed={picked}
                            onClick={() => pickPosUpsell(rec)}
                            data-testid={`pos-upsell-add-${rec.id}`}
                            className={`btn btn-sm shrink-0 ${picked ? 'btn-primary' : 'btn-outline'}`}
                          >
                            {picked ? '✓ เพิ่มแล้ว' : '+ เพิ่ม'}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}
              <div>
                <label className="text-sm font-medium" htmlFor="pos-addon-notice">หมายเหตุถึงร้าน (ไม่บังคับ)</label>
                <textarea
                  id="pos-addon-notice"
                  className="input mt-1"
                  rows={2}
                  placeholder="เช่น ไม่ใส่ถุง ขอซอสเพิ่ม"
                  value={addonDraft.notice}
                  onChange={(e) => setAddonDraft({ ...addonDraft, notice: e.target.value })}
                  data-testid="pos-addon-notice"
                />
              </div>
            </div>
            <div className="flex items-center gap-2 mt-4">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setAddonDraft({ ...addonDraft, quantity: Math.max(1, addonDraft.quantity - 1) })} aria-label="ลดจำนวน">−</button>
              <span className="font-bold w-8 text-center" data-testid="pos-addon-qty">{addonDraft.quantity}</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setAddonDraft({ ...addonDraft, quantity: Math.min(99, addonDraft.quantity + 1) })} aria-label="เพิ่มจำนวน">+</button>
              <div className="flex-1 text-right text-sm text-brand-muted" data-testid="pos-addon-total">
                {(Number(addonDraft.product.price) + draftAddonUnitPrice())} × {addonDraft.quantity} = <b className="text-brand-primary">{money((Number(addonDraft.product.price) + draftAddonUnitPrice()) * addonDraft.quantity)}</b>
              </div>
            </div>
            <button type="button" className="btn btn-primary w-full mt-3" onClick={confirmAddonDraft} data-testid="pos-addon-confirm">
              เพิ่มลงรายการขาย · {money((Number(addonDraft.product.price) + draftAddonUnitPrice()) * addonDraft.quantity)}
            </button>
          </div>
        </div>
      )}

      {/* Last sale + print jobs */}
      {lastResult && (
        <div className="card">
          <h3 className="font-bold text-brand-accent mb-3">🖨️ งานพิมพ์ของออเดอร์ล่าสุด #{lastResult.order_number}</h3>
          {lastResult.pickup_code && (
            <div className="mb-3 text-center rounded-lg border-2 border-brand-primary bg-orange-50 p-3">
              <div className="text-sm text-slate-700">รหัสรับอาหาร</div>
              <div className="text-3xl font-bold tracking-[0.3em]">{lastResult.pickup_code}</div>
            </div>
          )}
          <div className="flex gap-2 mb-3">
            <button className="btn btn-outline" onClick={() => void manualPrint(lastResult.order_number, 'receipt')}>พิมพ์ใบเสร็จซ้ำ</button>
            <button className="btn btn-outline" onClick={() => void manualPrint(lastResult.order_number, 'kitchen_ticket')}>พิมพ์คิวครัวซ้ำ</button>
            <button className="btn btn-outline" onClick={() => void manualPrintSticker(lastResult.order_number)} data-testid="pos-reprint-sticker">พิมพ์สติกเกอร์ซ้ำ</button>
            <Link to={`/admin/orders?q=${encodeURIComponent(lastResult.order_number)}`} className="btn btn-outline" data-testid="pos-link-last-order">📦 เปิดหน้าออเดอร์ (รายการนี้)</Link>
          </div>
          <div className="space-y-1">
            {printJobs.map((j) => (
              <div key={j.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="badge">{j.job_type}</span>
                <span className={`badge ${j.status === 'printed' ? 'badge-success' : j.status === 'failed' ? 'badge-danger' : 'badge-warning'}`}>{j.status}</span>
                <button className="btn btn-outline btn-sm" onClick={() => void markPrintJob(j.id, 'printed').then(() => fetchPrintJobs(lastResult.order_number).then(setPrintJobs))}>ยืนยันพิมพ์จริง</button>
                <button className="btn btn-outline btn-sm" onClick={() => void markPrintJob(j.id, 'failed', 'operator marked failed').then(() => fetchPrintJobs(lastResult.order_number).then(setPrintJobs))}>ทำเครื่องหมายล้มเหลว</button>
                <span className="text-xs text-brand-muted">attempts: {j.attempts}</span>
              </div>
            ))}
            {printJobs.length === 0 && <p className="text-sm text-brand-muted">ยังไม่มีงานพิมพ์</p>}
          </div>
        </div>
      )}

      {/* R51: เปิด/ปิดหมวดบริการแยกกัน */}
      <div className="card" data-testid="pos-service-settings">
        <h3 className="font-bold text-brand-accent mb-3">🗂️ เปิด/ปิดหมวดบริการ (แยกแต่ละหมวด)</h3>
        <div className="flex gap-3 flex-wrap">
          {(Object.keys(POS_SERVICE_META) as PosServiceType[]).map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm cursor-pointer select-none" data-testid={`pos-flag-${k}`}>
              <input
                type="checkbox"
                checked={serviceFlags[k]}
                onChange={(e) => void handleSaveServiceFlags({ ...serviceFlags, [k]: e.target.checked })}
              />
              <span>{POS_SERVICE_META[k].emoji} {POS_SERVICE_META[k].label}</span>
            </label>
          ))}
        </div>
        <p className="text-xs text-brand-muted mt-2">หมวดที่ปิด = ไม่โชว์ในแผงขายด้านบน · ทุกชนิดยังผ่าน Order Hub เดิม (รับที่ร้าน + รหัส 6 หลัก)</p>
      </div>

      {/* Pickup handover queue */}
      <div className="card">
        <h3 className="font-bold text-brand-accent mb-3">🥤 คิวรับที่ร้าน/ส่งมอบหน้าเคาน์เตอร์ (ยืนยันรหัส 6 หลัก)</h3>
        {pickupOrders.map((o) => (
          <div key={o.order_number} className="flex flex-wrap items-center gap-3 py-2 border-b border-brand-border">
            <span className="font-bold">#{o.order_number}</span>
            <span className="text-sm">{o.customer_name}</span>
            <span className="badge badge-warning">{o.status}</span>
            <span className="text-sm text-brand-muted">{money(o.total_amount)} · {o.payment_method}</span>
            <Link to={`/admin/orders?status=${encodeURIComponent(o.status)}`} className="btn btn-outline btn-sm" data-testid={`pos-link-order-${o.order_number}`}>ดูในหน้าออเดอร์</Link>
            <button className="btn btn-primary btn-sm" onClick={() => void handleHandover(o)}>ส่งมอบ (ตรวจรหัส)</button>
          </div>
        ))}
        {pickupOrders.length === 0 && <p className="text-sm text-brand-muted">ไม่มีออเดอร์รอรับที่ร้าน</p>}
      </div>
    </div>
  )
}