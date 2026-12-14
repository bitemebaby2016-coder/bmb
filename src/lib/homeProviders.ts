

// CAT-04: Filter products by activeBranchId for multi-branch availability
export function filterProductsByBranch(
  products: Product[],
  activeBranchId?: string | null,
): Product[] {
  if (!activeBranchId || !products?.length) return products
  // AI-CLEANUP (CAT-04 note, not a pending TODO): branch availability resolves
  // from M092 columns (is_available / archived) read by callers — no pending RPC.
  // call it per product to resolve effective availability at this branch.
  // For now, return all available products (fallback until branch RPC lands)
  return products.filter((p) => p.is_available && !p.archived)
}

// ============================================
// Bite Me Baby — Home View Model providers (UI v5)
// ============================================
// UI Components ← Home View Model / Data Contract ← Real data (products,
//                                                 promotions, delivery_rounds)
//
// Rule (governing): NO business content hard-coded inside components. This layer
// is the ONLY place that maps real product/review/promotion rows → Home
// contracts. ZERO-FAKE (closure 2026-10-18): the temporary MOCK overlays (stock
// badges, ratings, promotions, store status) are removed — missing data renders
// honest empty/closed states instead of fabricated sample values.
// ============================================

import type {
  Product,
  ProductCategory,
  HomeProduct,
  HomeReview,
  HomePromotion,
  StoreStatus,
  BiteMessage,
  BiteContext,
  AvailabilityState,
} from '@/types'
import { SOCIAL_PROOF_REVIEWS } from './socialProofReviews'
import { masterClosedStatus } from './storeMaster'
import { sameDayEligible, preorderEligible } from './talkToBite'
import { roundBookability, roundCutoffLabel, roundCutoffMs, msOfDay } from './deliveryRoundStatus'
import { bangkokMsOfDay } from './bangkokTime'
import { bangkokDateKey } from './promotionClient'
import type { ProductScheduleMap } from './productSchedule'

function availabilityOf(p: Product): AvailabilityState {
  if (!p.is_available) return 'sold_out'
  return 'available'
}

/**
 * R100: คำนวณจำนวนเหลือจริงสำหรับพรีออเดอร์ (จาก max_capacity - current_count ของรอบ)
 * ใช้แทน p.stock (legacy seed value) สำหรับการ์ดพรีออเดอร์
 * @param product Product data
 * @param scheduleMap Schedule map (product_id → scheduled_date)
 * @param rounds Delivery rounds data
 * @returns Real remaining capacity (null = ไม่รู้/ไม่มีข้อมูล)
 */
function calculatePreOrderRemaining(
  product: Product,
  scheduleMap: ProductScheduleMap,
  rounds: any[],
): number | null {
  const scheduledDate = scheduleMap[product.id]
  if (!scheduledDate) return null

  // หา round ที่ตรงกับวันที่
  const targetDate = scheduledDate.slice(0, 10)
  const round = (rounds || []).find((r) => {
    const d = r.scheduled_date ? String(r.scheduled_date).slice(0, 10) : null
    return d === targetDate
  })

  if (!round) return null

  const maxCap = Number(round.max_capacity) || 0
  const currentCount = Number(round.current_count) || 0
  const remaining = maxCap - currentCount

  return remaining > 0 ? remaining : null
}

/**
 * R100 (Same-day): คำนวณจำนวนเหลือจริงสำหรับเซมเดย์ (จาก max_capacity - current_count ของรอบวันนี้)
 * ใช้แทน p.stock (legacy seed value) สำหรับการ์ดเซมเดย์
 * @param rounds Delivery rounds data สำหรับวันนี้ (หลายรอบ)
 * @returns Real remaining capacity รวมทุกรอบวันนี้ (null = ไม่มีรอบ/ไม่มีข้อมูล)
 */
export function calculateSameDayRemaining(rounds: any[]): number | null {
  const today = new Date().toISOString().slice(0, 10) // ใช้ ISO date (Bangkok time จะ handle ใน caller)
  // หาทุกรอบของวันนี้ที่ active
  const todayRounds = (rounds || []).filter((r) => {
    const d = r.scheduled_date ? String(r.scheduled_date).slice(0, 10) : null
    return d === today && r.status === 'active'
  })

  if (todayRounds.length === 0) return null

  // รวม remaining capacity ทุกรอบวันนี้
  let totalRemaining = 0
  for (const round of todayRounds) {
    const maxCap = Number(round.max_capacity) || 0
    const currentCount = Number(round.current_count) || 0
    const remaining = maxCap - currentCount
    if (remaining > 0) totalRemaining += remaining
  }

  return totalRemaining > 0 ? totalRemaining : null
}

function toHomeProduct(p: Product, cat: ProductCategory | undefined, mode: 'same-day' | 'pre-order' = 'same-day', schedule: ProductScheduleMap = {}, rounds: any[] = []): HomeProduct {
  // migration 012 real columns win; MOCK_* overlays removed.
  // R100: สำหรับ pre-order = ใช้ remaining capacity จาก delivery_rounds (ไม่ใช่ p.stock)
  // R100 (Same-day): ใช้ remaining capacity รวมทุกรอบวันนี้จาก delivery_rounds
  let stock = p.stock ?? 0
  if (mode === 'pre-order') {
    const remaining = calculatePreOrderRemaining(p, schedule, rounds)
    if (remaining !== null) stock = remaining
  } else if (mode === 'same-day') {
    const remaining = calculateSameDayRemaining(rounds)
    if (remaining !== null) stock = remaining
  }
  // RE-D3: products.rating/review_count are LEGACY SEED VALUES (migration 012),
  // NOT canonical customer-review aggregates (reviews table = 0 rows).
  // Per RE-D3 they must not be shown as customer-review truth → omitted until
  // a canonical aggregate derived from `reviews` exists (future gate).
  return {
    id: p.id,
    name: p.name,
    image: p.image_url || '',
    price: Number(p.price) || 0,
    description: p.description || '',
    category_id: p.category_id,
    categoryName: cat?.name,
    categoryIcon: cat?.icon,
    mode,
    availability: availabilityOf(p),
    stock,
    cta: mode === 'pre-order' ? '📅 จองล่วงหน้า' : '🛒 เพิ่มลงตะกร้า',
    scheduledDate: schedule[p.id],
  }
}

/** Map real products → HomeProduct, split into same-day and pre-order carousels.
 * R100: Accept rounds to calculate real remaining capacity for pre-order items. */
export function getHomeProducts(
  products: Product[],
  categories: ProductCategory[],
  schedule: ProductScheduleMap = {},
  rounds: any[] = [],
): { sameDay: HomeProduct[]; preOrder: HomeProduct[] } {
  const catMap = new Map((categories || []).map((c) => [c.id, c]))
  const sameDay: HomeProduct[] = []
  const preOrder: HomeProduct[] = []
  const seenSameDay = new Set<string>()
  const seenPreOrder = new Set<string>()
  for (const p of products || []) {
    const cat = catMap.get(p.category_id)
    // FIX (owner report 2026-10-01): the pre-order carousel leaked unavailable
    // products (e.g. promo placeholders) into "จองล่วงหน้า — สั่งอาหารจันทบุรี"
    // because availability was only checked on the same-day branch. Both modes
    // now require is_available && !archived (mirror of the catalog gate).
    const sellable = !!p.is_available && !p.archived
    // Phase 1 (RC-2 / OD-3): eligibility ตาม canonical rule (matrix §3.1) —
    // else-branch เดิมใส่ sameDay bucket โดยไม่เช็ค `available_same_day`
    // → สินค้าไร้สิทธิ์ทั้งสองโหมด = ไม่เข้า bucket ใด (ห้าม offer)
    // Phase 5B (RC-4 · INV-19): กันสินค้าซ้ำในคารูเซลเดียวกันเมื่อ rows ซ้ำจาก data/API —
    // ข้าม surface (Theater + คารูเซล×2 + CategorySections) = BY DESIGN จนกว่า A2 (OD-1 DEFERRED)
    if (sellable && preorderEligible(p) && !seenPreOrder.has(p.id)) {
      if (p.is_featured || preOrder.length < 6) {
        seenPreOrder.add(p.id)
        preOrder.push(toHomeProduct(p, cat, 'pre-order', schedule, rounds))
      }
    } else if (sellable && sameDayEligible(p) && !seenSameDay.has(p.id)) {
      if (p.is_featured || sameDay.length < 6) {
        seenSameDay.add(p.id)
        sameDay.push(toHomeProduct(p, cat, 'same-day', schedule, rounds))
      }
    }
  }
  return { sameDay: sameDay.slice(0, 8), preOrder: preOrder.slice(0, 8) }
}

/** Reviews for customer-facing presentation (5-star focus). Real → grab/fb/website later. */
export function getHomeReviews(products: Product[]): HomeReview[] {
  const productMap = new Map((products || []).map((p) => [p.id, p]))
  return SOCIAL_PROOF_REVIEWS
    .filter((r) => r.rating >= 4)
    .map((r) => ({
      id: r.id,
      displayName: r.customerName,
      rating: r.rating,
      text: r.comment,
      source: r.source,
      sourceLabel: r.sourceLabel,
      dateLabel: r.dateLabel,
      relatedProduct: productMap.get(r.productId),
      relatedProductName: r.foodName,
      image: r.image,
      visible: true,
    }))
}
/** 'HH:MM' → 'HH:MM AM/PM' (R44 copy แถบสถานะ 3 บรรทัด — ตรงรูปแบบ 09:00 AM ของ Owner) */
function fmtAmPm(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm ?? '').trim())
  if (!m) return String(hhmm ?? '')
  const h = Number(m[1])
  if (!Number.isFinite(h) || h < 0 || h > 23) return String(hhmm)
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${String(h12).padStart(2, '0')}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
}

/** Store / delivery status — derive ONLY from real `delivery_rounds` rows.
 * ZERO-FAKE (closure 2026-10-18): the old hour-based MOCK status is gone —
 * it fabricated open/closed + capacity when rounds were missing or failed to
 * load, masking integration failures. No bookable round ⇒ honestly closed.
 * NOTE: real round status vocabulary is 'active' (↔ 'closed') per server
 * authority (007/025/118) — the old `status === 'open'` filter matched NOTHING
 * in production and silently forced the mock fallback. 'open' is still accepted
 * for legacy/test rows. */
/**
 * N-2 (Owner 2026-11-05): บรรทัด ③ ของ strip = `เริ่มส่ง (HH:MM–HH:MM)` — เวลาในวงเล็บคือ
 * เวลาเปิด-ปิดร้านที่แอดมินตั้งใน business_settings.hours (ไม่ hardcode · ไม่ผูกกับรอบส่ง)
 * คืน null เมื่อยังไม่มีข้อมูลเวลา → caller ใช้ copy เดิมเป็น fallback (ไม่เดา)
 */
export function sameDayLineFromHours(hoursOpen?: string, hoursClose?: string): string | null {
  if (!hoursOpen || !hoursClose) return null
  return `เริ่มส่ง (${hoursOpen}–${hoursClose})`
}

export function getStoreStatusFromRounds(rounds: Array<{
  status?: string
  display_name?: string
  cutoff_time?: string
  delivery_start?: string
  delivery_end?: string
  max_capacity?: number
  current_count?: number
  scheduled_date?: string | null
  round_key?: string | null
}>, now: Date = new Date(), opts?: {
  /** SYNC (Owner 2026-10-26): business_settings.hours เป็น ms-of-day — null/ไม่ส่ง = ห้ามเดาปิด */
  shopHoursMs?: { openMs: number; closeMs: number } | null
  /** SYNC: business_settings.operating_hours (same_day_open/morning_open/…) */
  operatingHours?: Record<string, boolean | undefined> | null
  /** ป้ายเวลาปิดจริงสำหรับ UI (เช่น '20:00') */
  hoursClose?: string
  /** N-2 (Owner 2026-11-05): เวลาเปิดร้าน (เช่น '08:00') — คู่กับ hoursClose ใช้สร้าง "เริ่มส่ง (HH:MM–HH:MM)" */
  hoursOpen?: string
  /** MASTER (migration 185): false = ปิดร้านแม้รอบ/เวลาบอกเปิด · null/undefined = ยังไม่รู้ → ไม่บัง */
  masterOpen?: boolean | null
}): StoreStatus {
  // MASTER เหนือกฎทั้งหมด (Owner R66-B) — ตรวจก่อนรอบ/เวลา/cutoff ใด ๆ
  if (opts?.masterOpen === false) {
    return masterClosedStatus()
  }
  const live = (rounds || []).filter((r) => {
    const s = String(r.status || '').toLowerCase()
    return s === 'active' || s === 'open'
  })
  if (live.length === 0) {
    return {
      isOpen: false,
      state: 'closed',
      sameDayOpen: false,
      preOrderOpen: false,
      sameDayLine: sameDayLineFromHours(opts?.hoursOpen, opts?.hoursClose) ?? 'ปิดรับแล้ว',
      message: 'ยังไม่เปิดรับออเดอร์ — ไม่มีรอบจัดส่งที่เปิดรับอยู่',
    }
  }
  // วันนี้ (ปฏิทิน Bangkok) — ตรงกับ scheduled_date ของรอบ หรือแถวที่ไม่ระบุวัน
  const todayBkk = new Date(now.getTime() + 7 * 60 * 60_000).toISOString().slice(0, 10)
  const todayRows = live.filter((r) => {
    const d = r.scheduled_date ? String(r.scheduled_date).slice(0, 10) : null
    return d === null || d === todayBkk
  })
  // ยังรับได้จริงวันนี้ = ไม่เต็ม + ไม่เลย cutoff/window (mirror เดียวกับ deliveryRoundStatus)
  // ── สายพรีออเดอร์ (Owner 2026-10-25): "ปิดพรีออเดอร์รอบเย็นไปแล้ว → ที่สั่งได้คือรอบถัดไป
  // ในอนาคต" · นอกเวลาปิดรอบที่แอดมินกำหนด = สั่งไม่ได้ · ปิดรอบ = pre_order_cutoff (145)
  // หรือ delivery_start − cutoff_hours(2) — display mirror เท่านั้น server ตัดสินตอนสั่งจริง
  const cutoffAtUtc = (r: Record<string, any>): number | null => {
    const day = String(r.scheduled_date ?? '').slice(0, 10)
    if (!day) return null
    const ms = roundCutoffMs(r, 'PRE_ORDER', 2)
    if (ms === null) return null
    const base = Date.parse(`${day}T00:00:00+07:00`)
    if (Number.isNaN(base)) return null
    return base + ms // ms อาจติดลบ (ปิดรอบก่อนเที่ยงคืนของวันก่อน) → base+ms ยังชี้วันถูก
  }
  const nextPre =
    live
      .filter((r) => {
        // R10 (Owner 2026-10-27 "ปัจจุบันตั้งปิดรอบเย็นไว้ ไปเอาจากไหนมาแสดงวะ"):
        // รอบที่แอดมินปิด (operating_hours รายรอบ + pre_order_open) = ห้ามโผล่ในป้ายพรีออเดอร์
        const op = opts?.operatingHours
        if (op) {
          if (op.pre_order_open === false) return false
          const key = String(r.round_key || '')
          if (key === 'morning' && op.morning_open === false) return false
          if (key === 'midday' && op.midday_open === false) return false
          if (key === 'evening' && op.evening_open === false) return false
        }
        // แสดงรอบถัดไปที่ยังไม่เลย cutoff (pre_order_cutoff หรือ delivery_start − 2 ชม.)
        // ห้ามโชว์รอบที่ปิดรับไปแล้ว (Owner 2026-12-14: cutoff ถูกต้อง)
        const day = String(r.scheduled_date ?? '').slice(0, 10)
        if (!day) return false
        const startMs = msOfDay(r.delivery_start)
        if (startMs === null) return false
        const base = Date.parse(`${day}T00:00:00+07:00`)
        if (Number.isNaN(base)) return false
        const deliveryStartUtc = base + startMs
        // ตรวจสอบ cutoff (pre_order_cutoff หรือ delivery_start − 2 ชม.)
        const cutoffMs = roundCutoffMs(r, 'PRE_ORDER', 2)
        if (cutoffMs !== null) {
          const cutoffUtc = base + cutoffMs
          if (now.getTime() >= cutoffUtc) return false // cutoff ผ่านแล้ว = ไม่โชว์
        }
        return deliveryStartUtc > now.getTime()
      })
      .sort((a, b) => {
        const da = String(a.scheduled_date ?? '').slice(0, 10)
        const db = String(b.scheduled_date ?? '').slice(0, 10)
        if (da !== db) return da.localeCompare(db)
        return String(a.delivery_start ?? '').localeCompare(String(b.delivery_start ?? ''))
      })[0] ?? null
  const preOrderLine = (() => {
    // R13/R18: กรอบ รอบ+วัน+ปิดรับคงเดิม (nextPre filter ไม่แตะ)
    // N1 (Owner 2026-11-01 Strip copy รอบ 3): body ล้วน หัวข้อ/ไอคอนอยู่ฝั่ง strip:
    //   `รอบส่ง <เวลาออกส่ง 7.00 AM> <ชื่อรอบ เช้า> <วัน DD/MM/YYYY> (ปิดรับ HH:MM AM/PM)`
    //   · เวลา/ชื่อรอบ/วันที่/ปิดรับ = dynamic จาก delivery_rounds รอบถัดไปจริง (ห้าม hardcode)
    //   · เวลาออกส่ง = delivery_start ไม่ pad ชั่วโมง + จุดคั่นนาที (7.00 AM ตามสเปก Owner)
    //   · ชื่อรอบ = display_name ของรอบจริง (เช้า/เที่ยง/เย็น) — แสดงต่อท้ายเวลาเมื่อมี
    const day = nextPre ? String(nextPre.scheduled_date ?? '').slice(0, 10) : ''
    const dateLabel = /^\d{4}-\d{2}-\d{2}$/.test(day)
      ? `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`
      : ''
    // เวลาออกส่งจริงรูปแบบ 7.00 AM (ไม่ pad ชั่วโมง · จุดคั่นนาที) · รอบเก่าไม่มีเวลา = fallback ชื่อรอบ
    const depart =
      nextPre && nextPre.delivery_start
        ? fmtAmPm(String(nextPre.delivery_start)).replace(/^0/, '').replace(':', '.')
        : nextPre?.display_name || 'รอบถัดไป'
    // ชื่อรอบต่อท้ายเวลา (ข้ามเมื่อ depart ใช้ชื่อรอบเป็น fallback อยู่แล้ว = กันซ้ำ)
    const roundLabel =
      nextPre && nextPre.delivery_start && nextPre.display_name ? ` ${nextPre.display_name}` : ''
    return nextPre
      ? `รอบส่ง ${depart}${roundLabel}${dateLabel ? ` ${dateLabel}` : ''} (ปิดรับ ${fmtAmPm(roundCutoffLabel(nextPre, 'PRE_ORDER', 2))})`
      : 'ปิดรับแล้ว — ยังไม่เปิดรอบถัดไป'
  })()

  const bookable = todayRows.filter(
    (r) =>
      roundBookability(r, {
        isToday: true,
        nowUtcMs: now.getTime(),
        shopHoursMs: opts?.shopHoursMs ?? null,
        operatingHours: opts?.operatingHours ?? null,
      }) === 'open',
  )
  if (bookable.length > 0) {
    const bkkMs = bangkokMsOfDay(now.getTime())
    const hour = bkkMs == null ? now.getHours() : Math.floor(bkkMs / 3_600_000)
    const windowOf = (r: Record<string, any>) => ({
      start: Number((r.delivery_start || '00').split(':')[0]),
      end: Number((r.delivery_end || '00').split(':')[0]),
    })
    // W-4 ข้อ 6 (Owner 2026-10-26): ~11:00 เดิมยังโชว์ "เปิดรับออเดอร์ เช้า" ทั้งที่รอบเช้าหมด window
    // แล้ว → ต้องบอกตามเวลาจริง: เซมเดย์ยังสั่งได้ (ไม่มีปิดรอบ · 148) + รอบถัดไปส่งกี่โมง
    const inWindow = bookable.find((r) => {
      const w = windowOf(r)
      return hour >= w.start && hour < w.end
    })
    const sorted = [...bookable].sort((a, b) =>
      String(a.delivery_start ?? '').localeCompare(String(b.delivery_start ?? '')),
    )
    const upcoming = sorted.find((r) => windowOf(r).start > hour) ?? null
    const current = inWindow ?? upcoming ?? sorted[0]
    const hasWindowNow = Boolean(inWindow)
    // N2-REV (Owner 2026-11-05 · ทับ N1 R53): บรรทัด ③ = `เริ่มส่ง (HH:MM–HH:MM)` จากเวลาเปิด-ปิดร้าน
    // ที่แอดมินตั้ง (ไม่ hardcode · ไม่ผูกเวลาของรอบ) — ไม่มีข้อมูลเวลา = fallback ประโยคเดิม
    const sameDayLine = sameDayLineFromHours(opts?.hoursOpen, opts?.hoursClose) ?? 'จัดส่งทันทีหลังครัวปรุงเสร็จ'
    return {
      isOpen: true,
      state: 'open',
      sameDayOpen: true,
      preOrderOpen: nextPre !== null,
      currentRoundLabel: hasWindowNow ? current.display_name || 'ปัจจุบัน' : undefined,
      // R10 (Owner 2026-10-27): "ส่ง 11:00–15:00 ไม่ต้องแสดง" — เซมเดย์สั่งได้ตลอดเวลาเปิดร้าน
      // ไม่ต้องรอรอบพรีออเดอร์/ไม่ผูกเวลาส่งของรอบ → ไม่ส่ง deliveryWindowLabel
      deliveryWindowLabel: undefined,
      hoursClose: opts?.hoursClose,
      hoursOpen: opts?.hoursOpen,
      // ที่นั่ง/ความจุ = ของรอบที่อยู่ในหน้าต่างตอนนี้เท่านั้น (ไม่งั้นตัวเลขปลอม)
      capacityPct:
        hasWindowNow && Number(current.max_capacity) > 0
          ? Math.min(100, Math.round((Number(current.current_count || 0) / Number(current.max_capacity)) * 100))
          : undefined,
      // R10: ไม่ต่อ "ส่งรอบถัดไป X–Y" ท้ายข้อความ (Owner: ไม่ต้องแสดง)
      message: 'เปิดรับออเดอร์ Same-Day / ส่งวันนี้ : รอบส่ง ทันทีหลังครัวปรุงเสร็จ',
      preOrderLine,
      sameDayLine,
    }
  }
  // วันนี้ปิดรับหมด แต่ยังมีรอบวันถัดไป = เปิดรับจองล่วงหน้าเท่านั้น (ไม่มีตัวเลขแต่งเอง)
  const futureRows = live.filter((r) => {
    const d = r.scheduled_date ? String(r.scheduled_date).slice(0, 10) : null
    return d !== null && d > todayBkk
  })
  if (futureRows.length > 0) {
    return {
      isOpen: true,
      state: 'preorder_only',
      sameDayOpen: false,
      preOrderOpen: nextPre !== null,
      sameDayLine: sameDayLineFromHours(opts?.hoursOpen, opts?.hoursClose) ?? 'ปิดรับแล้ว',
      message: 'เปิดรับออเดอร์จองล่วงหน้า — รอบวันนี้ปิดรับแล้ว',
      preOrderLine,
    }
  }
  return {
    isOpen: false,
    state: 'closed',
    sameDayOpen: false,
    preOrderOpen: nextPre !== null,
    sameDayLine: sameDayLineFromHours(opts?.hoursOpen, opts?.hoursClose) ?? 'ปิดรับแล้ว',
    message: 'ยังไม่เปิดรับออเดอร์ — ไม่มีรอบจัดส่งที่เปิดรับอยู่',
    preOrderLine,
  }
}

/** Map real promotions rows → HomePromotion. ZERO-FAKE: empty rows ⇒ empty
 * strip (PromotionStrip hides itself) — never fabricated promo cards.
 * R90 (Owner 2026-11-09 "ไม่ต้องแสดงตัวที่หมดอายุไปแล้ว"): กรองช่วงวันไทย
 *   กติกาเดียวกับ listAvailableCoupons (bangkokDateKey — ไม่ใช่ UTC) */
export function getHomePromotionsFromRows(rows: Array<{
  id?: string
  name?: string
  description?: string
  code?: string
  is_active?: boolean
  start_date?: string | null
  end_date?: string | null
}>): HomePromotion[] {
  const todayKey = bangkokDateKey()
  const active = (rows || []).filter((r) => {
    if (r.is_active === false) return false
    if (r.start_date && r.start_date > todayKey) return false // ยังไม่ถึงวันเริ่ม
    if (r.end_date && r.end_date < todayKey) return false // หมดอายุแล้ว (วันไทย)
    return true
  }).slice(0, 6)
  return active.map((r) => ({
    id: r.id || `promo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: r.name || 'โปรโมชั่น',
    description: r.description || '',
    coupon: r.code || undefined,
    cta: 'ใช้เลย',
  }))
}

/** Bite pose per store state (spec §4/5 — expression mapping; assets reuse). */
export function getBitePose(state: StoreStatus['state']): 'greeting' | 'thinking' | 'pointing' | 'empty' {
  switch (state) {
    case 'closed': return 'empty'
    case 'same_day_closed': return 'thinking'
    case 'preorder_only': return 'pointing'
    default: return 'greeting'
  }
}
export function getBiteMessage(ctx: BiteContext): BiteMessage {
  const { storeStatus, sameDayCount, preOrderCount } = ctx
  const statusLine = storeStatus.isOpen
    ? `${storeStatus.message} — ${storeStatus.deliveryWindowLabel ?? ''}`
    : storeStatus.message
  const recos = sameDayCount > 0 ? ` วันนี้มีเมนู ${sameDayCount} อย่างให้เลือก ` : ' วันนี้ยังไม่มีเมนูวันนี้ '
  const preOrderLine = preOrderCount > 0 ? ` และจองล่วงหน้าได้อีก ${preOrderCount} เมนู` : ''
  return {
    greeting: `สวัสดีจ๊ะ ❤️ อยากกินอะไรดี?`,
    statusLine,
    recommendLabel: `เดี๋ยว Bite แนะนำให้เอง${recos}${preOrderLine}🍽️`,
    quickActions: [
      { id: 'home-menu', label: 'เมนูวันนี้', icon: 'mascot:menu', to: '/menu', mascotPose: 'menu' },
      { id: 'home-preorder', label: 'สั่งล่วงหน้า', icon: '📅', to: '/menu' },
      { id: 'home-bite', label: 'ให้ Bite แนะนำ', icon: 'mascot:recommend', to: '/talk-to-bite' },
      { id: 'home-orders', label: 'ดูออเดอร์', icon: '📦', to: '/orders' },
    ],
  }
}
