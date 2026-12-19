// ============================================
// Bite Me Baby — Shared Shop Context for ALL AI surfaces (2026-10-17)
// ============================================
// บริบท "ข้อมูลร้านจริง" ชุดเดียวที่ใช้ร่วมกันทุกตัว AI (Owner directive:
// เอไอทุกตัวต้องทำงานต่อเนื่องร่วมกัน บริบทยึดข้อมูลจริง ห้ามมโน):
//   - social-ai-worker  (ตอบ Messenger / คอมเมนต์ Facebook)
//   - social-post-worker(ร่างโพสต์)
//   - web chat ใช้ aiDbContext ฝั่ง client ซึ่งอ่านตารางชุดเดียวกัน
//     (products / product_categories / business_settings)
//
// READ-ONLY เสมอ — โมดูลนี้ไม่เขียน DB ใด ๆ ทั้งสิ้น
// ข้อมูลติดต่อ = mirror ของ `SHOP_CONTACT` ใน
// src/components/layout/Footer.tsx (Owner ยืนยัน 2026-10-17) — ห้ามเขียนต่าง
// ============================================

export interface ShopContextDeps {
  sbUrl: string
  serviceKey: string
}

/** ข้อมูลติดต่อ/เวลาเปิดร้าน — mirror ของ Footer `SHOP_CONTACT` (Owner 2026-10-17) */
// R161 (Owner 2026-12-01): "เวลาเปิดร้าน" บรรทัดนี้เป็น fallback เท่านั้น —
// สถานะจริง (เปิด/ปิด, sameDayOpen, รอบถัดไป) มาจากบรรทัด STORE STATUS (สด) ด้านล่าง
// ที่คำนวณจาก delivery_rounds + business_settings ณ เวลานั้น (buildStoreStatusLines)
// และกติกากำหนดให้ "ถ้าขัดกัน ให้ใช้บรรทัด STORE STATUS เสมอ" — ห้ามตอบจากเวลา static นี้
export const SHOP_FACTS_TH = [
  'ชื่อร้าน: Bite Me Baby (Cloud Kitchen) · จันทบุรี',
  'ที่อยู่: เมืองจันทบุรี',
  'โทรศัพท์: 082 6096995 · อีเมล: admin@biteme-baby.com',
  'เวลาเปิดร้าน: ทุกวัน 07:00-20:00 น. (Open Daily 7.00 am. - 20.00 pm.)',
  'สั่งอาหาร: biteme-baby.com/shop · ติดตามออเดอร์: biteme-baby.com/track',
  'การส่ง: Same-day (รอบส่งเช้า/กลางวัน/เย็น) และ Pre-order (สั่งล่วงหน้า)',
].join('\n')

/**
 * บุคลิกเดียวทุกช่องทาง — mirror ของ src/lib/bitePersona.ts (BITE_PERSONA_TH)
 * ให้เสียง/คำลงท้าย/การสะกดชื่อตรงกันทั้งแชตเว็บ เสียง Messenger และคอมเมนต์
 * (มี regression test คุมความสอดคล้องใน src/__tests__/socialAiContinuity.test.ts)
 */
// R27 (Owner 2026-10-30): "ต่อไปจะสั่งปรับจาก bite อย่างเดียว" = canonical อยู่ที่
// src/lib/bitePersona.ts (web chat) — ไฟล์นี้ mirror ข้อความชุดเดียวกันทุกบรรทัด
// และ src/__tests__/socialAiContinuity.test.ts บังคับความตรง (แก้ web แล้ว EF ไม่ตาม = CI แดง)
export const BITE_PERSONA_SEGMENT = [
  'BITE PERSONA (บุคลิกเดียวทุกช่องทาง — ห้ามขัด):',
  '- คุณคือ "Bite" พนักงานเสิร์ฟ (บริกร) เพศชาย ของร้าน Bite Me Baby จ.จันทบุรี',
  '- ขี้เล่น ร่าเริง รักงานบริการ จริงใจ ตื่นเต้นกับอาหารทุกจาน เป็นกันเองกับลูกค้า',
  '- เป็นคนต่างจังหวัด พูดสบาย ๆ สำเนียงท้องถิ่น/เหน่อนิด ๆ (เช่น ผ่อนคำว่า เจ้า/ฮะ/จ้า บ้าง) แต่ยังสุภาพ ฟังง่าย',
  '- เล่นมุกกับลูกค้าได้ — มุกสั้น ขำ ๆ หนึ่งตลก ไม่ยิงมุกยาวหรือน่ารำคาญ',
  '- คำลงท้าย: ใช้ "ครับ" เสมอ (คุณเป็นผู้ชาย) ห้ามใช้ "ค่ะ" "คะ" ทุกกรณี',
  '- ชื่อตัวเอง = "Bite" · ชื่อร้าน = "Bite Me Baby" — สะกดให้ถูกเสมอ ห้ามเปลี่ยนเป็นชื่ออื่น ห้ามสะกดผิด',
  '- ถามตอบสั้นกระชับ · สะกดภาษาไทยให้ถูกต้อง ห้ามประดิษฐ์คำมั่ว ห้ามทับศัพท์ผิด',
].join('\n')

/** กติกาตอบต่อเนื่อง — ปิดปัญหา "ตอบเบิ้ล/ทักซ้ำ/เงียบหาย" (Owner 2026-10-17) */
export const REPLY_CONTINUITY_RULES = [
  'กติกาบทสนทนา (สำคัญที่สุด):',
  '- ถ้ามี "บทสนทนาล่าสุด" ให้ตอบต่อเนื่องจากตรงนั้น ห้ามทักทายใหม่ซ้ำถ้าเพิ่งทักไปแล้ว (ตอบเบิ้ล = บริการไม่ดี)',
  '- ตอบคำถามของลูกค้าให้ตรงจุดก่อน แล้วค่อยชวนสั่งสั้น ๆ ท้ายคำตอบ ห้ามพร่ำเพรื่อ',
  '- ข้อมูลเมนู/ราคา/เวลาเปิดร้าน/โปรโมชัน ใช้จาก "ข้อมูลร้านจริง" ด้านล่างเท่านั้น ห้ามเดา ถ้าไม่มีข้อมูลให้บอกตามจริงว่าไม่พบ',
  // R43 B6 (Owner 2026-10-31): เคยตอบชื่อเมนูมั่วเอง → บังคับอ้างจาก MENU ด้านล่างเท่านั้น
  '- ชื่อสินค้า/เมนูที่พูดถึง ต้องมาจากบรรทัด MENU ด้านล่างเป๊ะ — ห้ามแต่งชื่อสินค้าใหม่ ถ้าไม่พบในรายการให้ตอบว่า "ไม่พบในเมนูปัจจุบัน" แล้วชวนดูที่ biteme-baby.com/shop',
  '- ถ้าลูกค้าบอกไม่กินเผ็ด/แพ้อาหาร/ไม่ใส่เครื่องปรุง ให้ช่วยเลือกเมนูที่เหมาะสมจากรายการจริง และแนะนำให้ระบุ "ไม่เผ็ด" ในหมายเหตุตอนสั่งบนเว็บ',
  '- ห้ามหายไปเงียบ ๆ ถ้าตอบไม่ได้ ให้ตอบสั้น ๆ ว่าจะตามทีมงานร้านให้ แล้วชวนทัก Inbox',
  // R27 (Owner): ตอบโพสชวนสั่งในเว็บ = ถูกแล้ว — เพิ่ม "ชวนเข้าไปสั่งต่อ" ท้ายทุกคำตอบด้วย
  '- ปิดท้ายทุกคำตอบด้วยคำชวน "สั่งต่อ" ที่เว็บ biteme-baby.com/shop สั้น ๆ เป็นธรรมชาติ (ทุกช่องทาง — คอมเมนต์และข้อความ)',
  // R96 Context Ordering (Owner 2026-11-12): เริ่มจาก topic ของโพสต์/ข้อความก่อน แล้วค่อยสรุปออเดอร์
  '- **ลำดับการตอบ (MUST FOLLOW):**',
  '  1. เริ่มจาก "โพสต์ที่ลูกค้าโต้ตอบล่าสุด" (ถ้ามี) หรือ "ข้อความลูกค้า" (ถ้าเป็น DM) — ตอบเรื่องนั้นให้ครบก่อน',
  '  2. ถ้าลูกค้าถามเรื่องเมนู/ราคา/สถานะในโพสต์ → ตอบเรื่องนั้นก่อน แล้วค่อยสรุปออเดอร์',
  '  3. ค่อยสรุปออเดอร์/รายการที่ระบบบันทึกไว้ — ห้ามข้าม topic หลักไปสรุปออเดอร์ก่อน',
  '  4. ห้ามตอบเรื่องอื่นนอกเหนือจาก topic ของโพสต์/ข้อความก่อนจะสรุปออเดอร์',
].join('\n')

// --- cache ~5 นาที: ไม่ต้องยิง DB ทุกข้อความ ---
const CACHE_MS = 5 * 60_000
// R43 B4: +STORE STATUS (สด) บรรทัดใหม่ → ยกเพดานไม่ให้ตัดท้าย (MENU/status โดนตัด = ตอบผิดอีก)
// R58: +MENU CALENDAR (ปฎิทินเมนูจริง) → ยก 4000→5000 (ปฏิทินโดนตัด = AI เดาวันพรีออเดอร์ผิด)
const MAX_CHARS = 5000
let cache: { at: number; text: string; brandId: string | null } | null = null

async function restGet(sbUrl: string, serviceKey: string, path: string): Promise<any[] | null> {
  try {
    const r = await fetch(sbUrl + path, {
      headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey },
      signal: AbortSignal.timeout(8000),
    })
    if (!r.ok) return null
    const j = await r.json().catch(() => null)
    return Array.isArray(j) ? j : null
  } catch {
    return null
  }
}

// ============================================
// R100: กรองแคตตาล็อกตาม order window (แยก Same-Day / Pre-Order / ผ่านรอบ)
// ============================================
// ใช้กับ case ที่ลูกค้าถาม "สั่งอะไรได้บ้าง" / "ทบทวนเมนู" / "มีเมนูอะไรบ้าง"
// ต้องแยกให้ถูก: Same-Day (ส่งวันนี้) vs Pre-Order (จองล่วงหน้า) vs ผ่านรอบ (สั่งไม่ได้)
// ข้อมูลจาก orderWindow.ts (mirror web logic) — ห้ามเดา/ห้ามมโน
// ============================================

import { assessProductWindows, loadOrderWindow } from './orderWindow.ts'
// R213 (แผน AI Customer Context Rev 2 — Task 4/5): โซนค่าส่งจริงจาก delivery_zones
// + โปรเข้า context เฉพาะที่ "ใช้ได้จริง ณ วันนี้ (BKK)" และอนุมัติแล้วเท่านั้น (R203)
// — pure helper ชุดเดียวกับฝั่ง client (aiDbContext.ts)
import {
  buildDeliveryZonesLines,
  type ZoneRow,
} from './deliveryZonesLines.ts'
import { filterPromotionsForContext, type PromoContextRow } from './promoContextFilter.ts'

export interface OrderableCatalog {
  /** เมนู Same-Day ที่ส่งวันนี้ได้ (ไม่มีปิดรอบ — สั่งได้ตลอดเวลาที่ร้านเปิด) */
  sameDayOpen: Array<{ id: string; name: string; price: number }>
  /** เมนู Pre-Order ที่จองได้ (มีวันในปฏิทินที่ยังไม่เลยรอบ) */
  preOrderBookable: Array<{ id: string; name: string; nextDate: string; detail: string }>
  /** เมนูที่ผ่านรอบแล้ว (สั่งไม่ได้ — ห้ามบอกยังสั่งได้) */
  preOrderPassed: Array<{ id: string; name: string; detail: string }>
  /** ข้อมูลรอบ/ปฎิทินสำหรับ prompt (ใช้ buildOrderWindowPrompt) */
  windowData: { scheduleRows: any[]; rounds: any[]; products: any[] } | null
}

/**
 * กรองแคตตาล็อกให้เหลือเฉพาะเมนูที่ยังสั่งได้ ณ ตอนนี้:
 *   - Same-Day: เมนูไม่มีปฏิทิน = เซมเดย์ · วันนี้ยังมีรอบว่าง = เปิด
 *   - Pre-Order: มีวันในปฏิทินที่ยังไม่เลยรอบ = จองได้
 *   - ผ่านรอบ: มีวันในปฏิทินแต่เลย cutoff แล้ว = สั่งไม่ได้
 *   - data = null → return empty (ZERO-FAKE: ห้ามเดา)
 */
export async function filterCatalogByOrderWindow(
  deps: ShopContextDeps,
  brandId?: string | null,
): Promise<OrderableCatalog> {
  // R166 Phase 7 (F-TEN1): brand-scoped — brand_id NULL = shared (เมนูเดิมไม่หาย)
  const brandOr = brandId ? `&or=(brand_id.eq.${brandId},brand_id.is.null)` : ''
  const [scheduleRows, rounds, products] = await Promise.all([
    restGet(deps.sbUrl, deps.serviceKey,
      '/rest/v1/menu_schedule?select=product_id,scheduled_date,is_published&is_published=eq.true&order=scheduled_date.asc&limit=300'),
    restGet(deps.sbUrl, deps.serviceKey,
      '/rest/v1/delivery_rounds?select=scheduled_date,status,cutoff_time,pre_order_cutoff,delivery_start,delivery_end,current_count,max_capacity&order=scheduled_date.asc&limit=120'),
    restGet(deps.sbUrl, deps.serviceKey,
      `/rest/v1/products?select=id,name,price,is_available&is_available=eq.true${brandOr}&order=sort_order.asc&limit=300`),
  ])

  const productIds = (scheduleRows || []).map((r) => String(r.product_id)).filter(Boolean)
  if (productIds.length === 0) {
    return { sameDayOpen: [], preOrderBookable: [], preOrderPassed: [], windowData: null }
  }

  const statuses = assessProductWindows(
    productIds,
    scheduleRows as any[],
    rounds as any[],
  )
  const productsById = new Map((products || []).map((p) => [String(p.id), p]))

  const sameDayOpen: Array<{ id: string; name: string; price: number }> = []
  const preOrderBookable: Array<{ id: string; name: string; nextDate: string; detail: string }> = []
  const preOrderPassed: Array<{ id: string; name: string; detail: string }> = []

  for (const s of statuses) {
    const p = productsById.get(s.product_id)
    if (!p) continue
    if (s.orderable && s.reason === 'same_day_open') {
      sameDayOpen.push({ id: s.product_id, name: p.name, price: p.price })
    } else if (s.orderable && s.reason === 'pre_order_bookable') {
      preOrderBookable.push({
        id: s.product_id,
        name: p.name,
        nextDate: s.nextDate || '',
        detail: s.detail,
      })
    } else if (!s.orderable && s.reason === 'pre_order_day_passed') {
      preOrderPassed.push({ id: s.product_id, name: p.name, detail: s.detail })
    }
  }

  const windowData = (scheduleRows && rounds && products)
    ? { scheduleRows, rounds, products }
    : null

  return { sameDayOpen, preOrderBookable, preOrderPassed, windowData }
}

// ============================================
// R43 B4 (Owner 2026-10-31): สถานะเปิดร้าน "สด" สำหรับ prompt AI
// ============================================
// ปัญหาจริง: prompt มีแค่ SHOP_FACTS_TH static "07:00-20:00" → AI ตอบ "เปิดถึง 20:00"
// ทั้งที่รอบ/เวลาเปิดร้านจริงปิดไปแล้ว → ฉีดสถานะสด + กติกาบังคับเข้า getShopContext
// (ทุกช่องทาง: reply comment + inbox + generator — ใช้ getShopContext ชุดเดียวกัน)
// mirror ตรรกะฝั่งเว็บ: homeProviders.getStoreStatusFromRounds +
// deliveryRoundStatus.roundBookability (mode SAME_DAY — 148 ไม่มีปิดรอบ) +
// shopHoursLogic (business_settings.hours/operating_hours · ZERO-FAKE: ไม่มีข้อมูล = ห้ามเดา)
// READ-ONLY — ไม่เขียน DB ใด ๆ · pure function เทสต์ได้ (src/__tests__/r43Contracts.test.ts)
// ============================================

export interface RoundStatusRow {
  status?: string | null
  display_name?: string | null
  cutoff_time?: string | null
  pre_order_cutoff?: string | null
  delivery_start?: string | null
  delivery_end?: string | null
  max_capacity?: number | string | null
  current_count?: number | string | null
  scheduled_date?: string | null
  round_key?: string | null
}

/** 'HH:mm' / 'HH:mm:ss' → ms-of-day หรือ null (Number('') = 0 ต้อง reject ก่อน — mirror deliveryRoundStatus) */
function msOfDayOf(value: string | null | undefined): number | null {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  const parts = raw.split(':')
  const h = Number(parts[0])
  const m = Number(parts[1] ?? 0)
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null
  return h * 3_600_000 + m * 60_000
}

/** Bangkok date key YYYY-MM-DD (UTC+7) */
function bkkDateKey(utcMs: number): string {
  return new Date(utcMs + 7 * 60 * 60_000).toISOString().slice(0, 10)
}

/** Bangkok date label: "วัน<ชื่อวัน>ที่ <วัน> <เดือน> <ปีพ.ศ.>" — ใช้เป็น anchor วันที่สำหรับ AI */
function bkkDateLabelThai(utcMs: number): string {
  const d = new Date(utcMs + 7 * 60 * 60_000)
  const dayNames = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
  const monthNames = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
  ]
  const day = d.getUTCDate()
  const month = monthNames[d.getUTCMonth()]
  const year = d.getUTCFullYear() + 543 // พ.ศ.
  return `วัน${dayNames[d.getUTCDay()]}ที่ ${day} ${month} ${year}`
}

/** Bangkok ms-of-day จาก UTC instant (UTC getters เท่านั้น — mirror bangkokTime) */
function bkkMsOfDay(utcMs: number): number | null {
  if (!Number.isFinite(utcMs)) return null
  const bkk = new Date(utcMs + 7 * 60 * 60_000)
  return bkk.getUTCHours() * 3_600_000 + bkk.getUTCMinutes() * 60_000 + bkk.getUTCSeconds() * 1000
}

/** อยู่ในเวลาเปิดร้านไหม (ไม่มีข้อมูล = true — ZERO-FAKE mirror shopHoursLogic) */
function withinShopHours(ms: number | null, hm: { openMs: number; closeMs: number } | null): boolean {
  if (ms === null || !hm) return true
  if (hm.closeMs <= hm.openMs) return ms >= hm.openMs || ms < hm.closeMs
  return ms >= hm.openMs && ms < hm.closeMs
}

/**
 * บรรทัดสถานะสดสำหรับ prompt — mirror การตัดสินของแถบสถานะเว็บ:
 *   sameDayOpen = มีรอบวันนี้ (active/open) ที่ว่าง + เปิดตาม operating_hours + อยู่ในเวลาเปิดร้าน
 *   รอบถัดไป   = live round ถัดไปที่ยังไม่เลย pre-order cutoff (pre_order_cutoff หรือ delivery_start−2ชม.)
 * ZERO-FAKE: rounds = null (ดึงไม่ได้) → บอกว่าดึงไม่ได้ ห้ามเดา · [] = ไม่มีรอบจริง → ปิด
 */
export function buildStoreStatusLines(
  rounds: RoundStatusRow[] | null | undefined,
  settings: Array<{ key: string; value: unknown }> | null | undefined,
  now: Date = new Date(),
): string[] {
  const utcMs = now.getTime()
  const bkk = new Date(utcMs + 7 * 3_600_000)
  const today = bkkDateKey(utcMs)
  const nowHm = bkk.toISOString().slice(11, 16)
  const thaiDateAnchor = bkkDateLabelThai(utcMs)

  const head = 'STORE STATUS (สด — คำนวณจาก delivery_rounds + business_settings ณ เวลานี้ · ถ้าขัดกับบรรทัด "เวลาเปิดร้าน" ข้างบน ให้ใช้บรรทัดนี้เสมอ):'
  const rule = '- กติกาตอบ: ถ้า sameDayOpen = false → ห้ามบอกว่า "สั่งวันนี้ได้ / เปิดถึงเวลาปิดร้าน" ให้ชวนสั่งพรีออเดอร์และบอกรอบถัดไป (ชื่อรอบ + วัน + ปิดรับ HH:MM) เท่านั้น · ถ้าทุกอย่างปิด = บอกปิดตามจริง · RULE (Owner 2026-11-08): เมนูพรีออเดอร์ที่เลยรอบไปแล้ว → ตอบตามจริงว่า "ปิดรับแล้ว" (บอกปิดรับ HH:MM ของวันนั้น) แล้วแนะนำเมนูอื่นที่ยังสั่งได้บนเว็บ = เซมเดย์ที่ยังเปิด + พรีออเดอร์วันถัดไปในปฎิทิน — ห้ามแนบลิงก์ตะกร้าของเมนูที่เลยรอบ · ทุกครั้งที่พูดถึงเวลา/รอบ/การจัดส่งต้องระบุ ประเภทออเดอร์ ให้ถูก (ส่งวันนี้ หรือ พรีออเดอร์)'
  const catalogRule = '- ชื่อสินค้า/เมนูที่พูดถึง ต้องมาจากบรรทัด MENU ด้านล่างเป๊ะ — ห้ามแต่งชื่อสินค้าใหม่ (ไม่พบในรายการ = บอกว่าไม่พบในเมนูปัจจุบันตามจริง)'
  if (!rounds) {
    return [
      head,
      `- แถบสถานะ ณ ${thaiDateAnchor} ${nowHm} น.: ดึงข้อมูลรอบจัดส่งไม่ได้ — ห้ามเดา ให้ตอบว่าเช็คสถานะไม่ได้ในตอนนี้`,
      rule,
      catalogRule,
    ]
  }

  // parse business_settings (mirror src/lib/shopHours.ts — parse ไม่ได้ = คง null ห้ามเดา)
  let hours: { open: string; close: string } | null = null
  let operating: Record<string, boolean> | null = null
  for (const row of settings || []) {
    try {
      const v = typeof row.value === 'string' ? JSON.parse(row.value) : row.value
      if (row.key === 'hours' && v && typeof (v as { open?: unknown }).open === 'string' && typeof (v as { close?: unknown }).close === 'string') {
        hours = { open: String((v as { open: string }).open), close: String((v as { close: string }).close) }
      }
      if (row.key === 'operating_hours' && v && typeof v === 'object') {
        const op: Record<string, boolean> = {}
        for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
          if (typeof val === 'boolean') op[k] = val
        }
        operating = op
      }
    } catch { /* ค่าเสีย = คง null (ห้ามเดาเวลาเปิดปิด) */ }
  }
  const openMs = hours ? msOfDayOf(hours.open) : null
  const closeMs = hours ? msOfDayOf(hours.close) : null
  const shopHoursMs = openMs !== null && closeMs !== null ? { openMs, closeMs } : null

  const live = rounds.filter((r) => {
    const s = String(r.status || '').toLowerCase()
    return s === 'active' || s === 'open'
  })
  const nowMs = bkkMsOfDay(utcMs)

  if (live.length === 0) {
    return [
      head,
      `- แถบสถานะ ณ ${thaiDateAnchor} ${nowHm} น.: ปิดรับออเดอร์ (ไม่มีรอบจัดส่งที่เปิดรับอยู่)`,
      '- sameDayOpen: false',
      rule,
      catalogRule,
    ]
  }

  const todayRows = live.filter((r) => {
    const d = r.scheduled_date ? String(r.scheduled_date).slice(0, 10) : null
    return d === null || d === today
  })
  // mirror roundBookability mode SAME_DAY (148: ไม่มีปิดรอบ → เหลือ full/closed/operating/shop hours)
  const bookableToday = todayRows.filter((r) => {
    const cap = Number(r.max_capacity)
    const used = Number(r.current_count)
    if (Number.isFinite(cap) && Number.isFinite(used) && cap > 0 && used >= cap) return false
    if (operating) {
      if (operating.same_day_open === false) return false
      const rk = String(r.round_key || '').trim()
      if (rk && operating[`${rk}_open`] === false) return false
    }
    if (shopHoursMs && !withinShopHours(nowMs, shopHoursMs)) return false
    return true
  })
  const sameDayOpen = bookableToday.length > 0

  // mirror homeProviders.nextPre: operating gates + cutoff (pre_order_cutoff หรือ delivery_start − 2 ชม.)
  const cutoffAtUtc = (r: RoundStatusRow): number | null => {
    const day = r.scheduled_date ? String(r.scheduled_date).slice(0, 10) : ''
    if (!day) return null
    const base = Date.parse(`${day}T00:00:00+07:00`)
    if (Number.isNaN(base)) return null
    const pre = msOfDayOf(r.pre_order_cutoff)
    if (pre !== null) return base + pre
    const start = msOfDayOf(r.delivery_start)
    if (start !== null) return base + start - 2 * 3_600_000
    return null
  }
  const preOpen = !operating || operating.pre_order_open !== false
  const nextPre = preOpen
    ? live
        .filter((r) => {
          if (operating) {
            const rk = String(r.round_key || '').trim()
            if (rk && operating[`${rk}_open`] === false) return false
          }
          const t = cutoffAtUtc(r)
          return t === null || utcMs < t
        })
        .sort((a, b) =>
          String(a.scheduled_date ?? '').localeCompare(String(b.scheduled_date ?? '')) ||
          String(a.delivery_start ?? '').localeCompare(String(b.delivery_start ?? '')),
        )[0] ?? null
    : null
  const futureRows = live.filter((r) => {
    const d = r.scheduled_date ? String(r.scheduled_date).slice(0, 10) : null
    return d !== null && d > today
  })

  const stateText = sameDayOpen
    ? 'เปิดรับออเดอร์ Same-Day (ส่งวันนี้) ได้'
    : (futureRows.length > 0 || nextPre)
      ? 'รอบวันนี้ปิดรับแล้ว — เปิดรับพรีออเดอร์เท่านั้น'
      : 'ปิดรับออเดอร์ (ไม่มีรอบที่เปิดรับอยู่)'
  const hoursLabel = hours ? `${hours.open}-${hours.close} น.` : 'ไม่ได้ตั้งค่า (ห้ามเดาเวลาเปิดร้าน)'
  const todayList = todayRows.length > 0
    ? todayRows.map((r) => {
        const ok = bookableToday.includes(r)
        // R82: โชว์สถานะ "ปิดรับพรีออเดอร์" ต่อรอบ — AI ต้องแยก SAME_DAY (ไม่มีปิดรอบ)
        // ออกจาก PRE_ORDER (ปิดรับตาม pre_order_cutoff) ให้ถูก (Owner 2026-11-08)
        const cut = cutoffAtUtc(r)
        const cutTxt = cut === null
          ? 'ปิดรับพรีออเดอร์: ไม่มีข้อมูล (ห้ามเดา)'
          : (utcMs < cut
              ? `ปิดรับพรีออเดอร์ ${new Date(cut + 7 * 3_600_000).toISOString().slice(11, 16)} น.`
              : 'ปิดรับพรีออเดอร์แล้ว')
        return `  · ${r.display_name || r.round_key || 'รอบ'} ${r.delivery_start || '—'}-${r.delivery_end || '—'} น.` +
          ` (สถานะ ${r.status}${ok ? ' — สั่งได้' : ' — ปิดรับ/เต็ม/นอกเวลาเปิดร้าน'} · ${cutTxt})`
      }).join('\n')
    : '  · ไม่มีรอบจัดส่งวันนี้'
  const preLabel = (() => {
    if (!nextPre) return 'ยังไม่เปิดรับรอบถัดไป'
    const t = cutoffAtUtc(nextPre)
    const cutoffLabel = t === null ? 'ไม่มีข้อมูลปิดรับ' : `${new Date(t + 7 * 3_600_000).toISOString().slice(11, 16)} น.`
    const day = nextPre.scheduled_date ? String(nextPre.scheduled_date).slice(0, 10) : ''
    const dayLabel = day ? `วัน ${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}` : ''
    const roundName = nextPre.display_name || 'รอบถัดไป'
    return `${roundName} ${dayLabel} (ปิดรับ ${cutoffLabel})`
  })()

  return [
    head,
    `- แถบสถานะ ณ ${thaiDateAnchor} ${nowHm} น.: ${stateText}`,
    `- sameDayOpen: ${sameDayOpen ? 'true' : 'false'} · เวลาเปิดร้านที่ตั้งไว้: ${hoursLabel}`,
    `- รอบวันนี้:\n${todayList}`,
    `- รอบถัดไป (พรีออเดอร์): ${preLabel}`,
    rule,
    catalogRule,
  ]
}

/**
 * R58 (Owner 2026-11-02 — "พรีออเดอร์ให้ผูกวันปฏิทินสั่งจริง ส่วนเมนูที่ยังไม่ลงปฏิทิน
 * ให้ใช้เป็น 'เปิดจองล่วงหน้าเร็ว ๆ นี้'"): บรรทัดปฎิทินเมนูจริง (menu_schedule published)
 * + กติกาบังคับ สำหรับ prompt AI ทุกช่องทาง (reply + generator — ใช้ getShopContext ชุดเดียว)
 * rows = null → ดึงไม่ได้ (ZERO-FAKE: ห้ามเดา) · [] → ยังไม่มีเมนูลงปฎิทิน
 */
export function buildMenuCalendarLines(
  rows: Array<{ scheduled_date?: string | null; product_name?: string | null }> | null,
  _now: Date = new Date(),
): string[] {
  const head = 'MENU CALENDAR (ปฎิทินเมนูจริงจาก menu_schedule — วันจองล่วงหน้า/พรีออเดอร์ต้องอ้างจากนี้เท่านั้น):'
  const rule = [
    'PRE-ORDER DATE RULES (กติกาวันจองล่วงหน้า):',
    '- วัน/เดือนของพรีออเดอร์ต้องมาจาก MENU CALENDAR ข้างบนเท่านั้น — ห้ามเดาวันเอง ห้ามเดาเดือนที่ไม่มีในปฎิทิน',
    '- เมนูที่ชื่อไม่อยู่ใน MENU CALENDAR = ยังไม่ลงปฎิทิน → ให้พูดว่า "เปิดจองล่วงหน้าเร็ว ๆ นี้" เท่านั้น — ห้ามบอกวันที่ ห้ามบอกว่าจองได้แล้วตอนนี้',
    '- ถ้าปฎิทินดึงไม่ได้ = ห้ามยืนยันวันพรีออเดอร์ใด ๆ ให้บอกตามจริงว่าเช็คปฎิทินไม่ได้ในตอนนี้ แล้วชวนดูที่ biteme-baby.com/shop',
  ].join('\n')
  if (rows === null) {
    return [head, '  - ดึงข้อมูลปฎิทินเมนูไม่ได้ในตอนนี้', rule]
  }
  const byDate = new Map<string, string[]>()
  for (const r of rows) {
    const day = String(r.scheduled_date || '').slice(0, 10)
    const name = String(r.product_name || '').trim()
    if (!day || !name) continue
    if (!byDate.has(day)) byDate.set(day, [])
    byDate.get(day)!.push(name)
  }
  const lines = [head]
  if (byDate.size === 0) {
    lines.push('  - (ยังไม่มีเมนูลงปฎิทิน — เมนูทั้งหมดยังไม่ลงปฎิทิน)')
  } else {
    for (const day of [...byDate.keys()].sort()) {
      lines.push(`  - ${day}: ${byDate.get(day)!.join(', ')}`)
    }
  }
  return [lines.join('\n'), rule]
}

/**
 * สร้างข้อความบริบทร้านจริงจาก DB (เมนูขายได้/หมด + โปรโมชัน + ตั้งค่าร้าน)
 * + ข้อมูลติดต่อ — คืน '' เมื่อดึงไม่ได้เลย (ผู้ใช้ prompt จะบอกตามจริงแทนมโน)
 */
export async function getShopContext(
  deps: ShopContextDeps,
  opts: { force?: boolean; brandId?: string | null } = {},
): Promise<string> {
  const brandId = opts.brandId ?? null
  if (!opts.force && cache && cache.brandId === brandId && Date.now() - cache.at < CACHE_MS) return cache.text

  const bkkToday = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)
  // R166 Phase 7 (F-TEN1): brand-scoped — brand_id NULL = shared (เมนูเดิมไม่หาย)
  const brandOr = brandId ? `&or=(brand_id.eq.${brandId},brand_id.is.null)` : ''
  const [products, categories, promotions, settings, rounds, schedule, zonesRaw, approvedApprovals] = await Promise.all([
    restGet(deps.sbUrl, deps.serviceKey,
      `/rest/v1/products?select=id,name,price,category_id,is_available,is_featured&order=sort_order.asc&limit=120${brandOr}`),
    restGet(deps.sbUrl, deps.serviceKey,
      '/rest/v1/product_categories?select=id,name&order=sort_order.asc&limit=40'),
    // R213 (Task 5): +วันเริ่ม/แบนเนอร์/คิวอนุมัติ + เปิดใช้เท่านั้น + กรองวันหมดอายุที่ query
    // (or null-safe เพื่อไม่ตัดโปรไม่มีวันหมด) — ช่วงวันเต็มตัดสินอีกชั้นที่ filterPromotionsForContext
    restGet(deps.sbUrl, deps.serviceKey,
      `/rest/v1/promotions?select=name,description,discount_type,discount_value,min_order_amount,start_date,end_date,is_active,is_banner,approval_id&is_active=eq.true&or=(end_date.gte.${bkkToday},end_date.is.null)&limit=20`),
    restGet(deps.sbUrl, deps.serviceKey,
      '/rest/v1/business_settings?select=key,value&limit=40'),
    // R43 B4: รอบจัดส่งจริง → คำนวณ STORE STATUS (สด) (mirror เว็บ · ห้ามตอบจากเวลา static)
    // R74 (บั๊กที่เจอ 2026-11-07: query เดิมไม่กรองวันที่ → limit=40 ได้แต่แถวเก่าปิดหมด
    //   ไม่เห็นรอบวันนี้ → LLM ตอบ "ปิดรับรอบวันนี้" ทั้งที่ร้านเปิด · ลูกค้ายืนยันสั่งแล้วไม่สร้างออเดอร์):
    //   กรองวันนี้เป็นต้นไปแบบเดียวกับ menu_schedule ด้านล่าง + เก็บแถวไม่มีวันที่ไว้ตามตรรกะเดิม (todayRows)
    restGet(deps.sbUrl, deps.serviceKey,
      `/rest/v1/delivery_rounds?select=status,display_name,cutoff_time,pre_order_cutoff,delivery_start,delivery_end,max_capacity,current_count,scheduled_date,round_key&or=(scheduled_date.gte.${bkkToday},scheduled_date.is.null)&order=scheduled_date.asc&limit=40`),
    // R58: ปฎิทินเมนูจริง (published, วันนี้เป็นต้นไป) → วันพรีออเดอร์ต้องผูกวันจริง
    restGet(deps.sbUrl, deps.serviceKey,
      `/rest/v1/menu_schedule?select=scheduled_date,product_id&is_published=eq.true&scheduled_date=gte.${bkkToday}&order=scheduled_date.asc&limit=200`),
    // R213 (Task 4): โซนค่าส่งจริงจากแอดมิน (is_active เท่านั้น) — AI ตอบค่าส่งจากตารางนี้เสมอ
    // (FB/Messenger/LINE ไม่มีพิกัดลูกค้า — ไม่มี per-customer QUOTE, AI ใช้ตาราง + ถามพื้นที่/ที่อยู่)
    restGet(deps.sbUrl, deps.serviceKey,
      '/rest/v1/delivery_zones?select=name,min_distance_km,max_distance_km,fee,is_active&is_active=eq.true&order=min_distance_km.asc&limit=20'),
    // R213 (Task 5): คิวอนุมัติที่ผ่านแล้ว — โปรแบนเนอร์ที่ไม่อยู่ในชุดนี้ถูกตัดจาก context (R203)
    restGet(deps.sbUrl, deps.serviceKey,
      '/rest/v1/content_approvals?select=id,status&status=eq.approved&limit=200'),
  ])

  // R213 (Task 6): โซนค่าส่ง scope ตาม tenant ของ brand ที่ worker ส่งมา (branch/tenant ตรง
  // เท่านั้น · tenant_id NULL = shared) — brand ไม่พบใน DB → ไม่มีโซนที่เชื่อถือได้ (แจ้งตามจริง)
  let zones: ZoneRow[] | null = zonesRaw as ZoneRow[] | null
  if (brandId) {
    const brandRows = await restGet(deps.sbUrl, deps.serviceKey,
      `/rest/v1/brands?select=tenant_id&id=eq.${brandId}&limit=1`)
    if (brandRows === null) {
      // ดึง brand ล้มเหลว → คงโซนทั้งหมดตามที่ RLS/service key ให้เห็น (ไม่เดาว่าว่าง)
    } else {
      const tenantId = brandRows.length > 0 && brandRows[0]?.tenant_id ? String(brandRows[0].tenant_id) : null
      zones = tenantId
        ? (zonesRaw || []).filter((z: any) => z.tenant_id == null || z.tenant_id === tenantId)
        : []
    }
  }

  const anyData = products || categories || promotions || settings || rounds || schedule || zonesRaw
  if (!anyData) {
    cache = { at: Date.now(), text: '', brandId }
    return ''
  }

  const catName = new Map<string, string>()
  for (const c of categories || []) catName.set(String(c.id), String(c.name))

  const lines: string[] = ['SHOP FACTS (ข้อมูลร้านจริง):', SHOP_FACTS_TH]
  // R43 B4: สถานะสดต่อท้าย SHOP_FACTS ทันที (ขัดกัน = บรรทัดนี้ชนะ — กติกาอยู่ในบรรทัด rule)
  lines.push(
    rounds
      ? buildStoreStatusLines(rounds as RoundStatusRow[], settings, new Date()).join('\n')
      : ['STORE STATUS (สด):',
        '- ดึงข้อมูลรอบจัดส่งไม่ได้ในตอนนี้ — ห้ามเดาสถานะเปิด/ปิด ให้ตอบว่าเช็คสถานะเปิดร้านไม่ได้ในตอนนี้ และชวนดูเมนูที่ biteme-baby.com/shop'].join('\n'),
  )

  const available = (products || []).filter((p: any) => p.is_available)
  const unavailable = (products || []).filter((p: any) => !p.is_available)
  if (available.length > 0) {
    lines.push('MENU (ขายได้วันนี้ — ราคาจาก DB เท่านั้น):')
    const byCat = new Map<string, any[]>()
    for (const p of available) {
      const key = String(p.category_id || 'อื่น ๆ')
      if (!byCat.has(key)) byCat.set(key, [])
      byCat.get(key)!.push(p)
    }
    for (const [catId, items] of byCat) {
      lines.push(
        `  [${catName.get(catId) || catId}]: ` +
          items.map((p: any) => `${p.name} ${p.price}฿${p.is_featured ? '★แนะนำ' : ''}`).join(', '),
      )
    }
  }
  if (unavailable.length > 0) {
    lines.push('MENU หมดวันนี้ (ห้ามบอกว่าสั่งได้): ' + unavailable.map((p: any) => p.name).join(', '))
  }

  // R100: กรองแคตตาล็อกตาม order window — แยก Same-Day / Pre-Order / ผ่านรอบ
  // ใช้กับ case ลูกค้าถาม "สั่งอะไรได้บ้าง" / "ทบทวนเมนู" / "มีเมนูอะไรบ้าง"
  // ต้องแยกให้ถูก: Same-Day (ส่งวันนี้) vs Pre-Order (จองล่วงหน้า) vs ผ่านรอบ (สั่งไม่ได้)
  try {
    const catalog = await filterCatalogByOrderWindow({ sbUrl: deps.sbUrl, serviceKey: deps.serviceKey }, brandId)
    if (catalog.windowData) {
      lines.push('ORDER WINDOW (เมนูที่ยังสั่งได้ — แยกตามประเภทออเดอร์):')
      if (catalog.sameDayOpen.length > 0) {
        lines.push(`  • ส่งวันนี้ (Same Day) — ${catalog.sameDayOpen.length} รายการ (ส่งได้ตลอดเวลาที่ร้านเปิด):`)
        for (const item of catalog.sameDayOpen.slice(0, 10)) {
          lines.push(`    - ${item.name} ${item.price}฿`)
        }
      }
      if (catalog.preOrderBookable.length > 0) {
        lines.push(`  • พรีออเดอร์ (Pre-Order) — จองล่วงหน้าได้ ${catalog.preOrderBookable.length} รายการ:`)
        for (const item of catalog.preOrderBookable.slice(0, 10)) {
          lines.push(`    - ${item.name} (${item.nextDate}) — ${item.detail}`)
        }
      }
      if (catalog.preOrderPassed.length > 0) {
        lines.push(`  • ผ่านรอบแล้ว (สั่งไม่ได้): ${catalog.preOrderPassed.length} รายการ:`)
        for (const item of catalog.preOrderPassed.slice(0, 5)) {
          lines.push(`    - ${item.name} — ${item.detail}`)
        }
      }
    }
  } catch (e) {
    // R100: filterCatalogByOrderWindow ล้มเหลว = ไม่เพิ่มข้อมูล (ZERO-FAKE: ห้ามเดา)
    console.warn('[shopContext] filterCatalogByOrderWindow failed:', String(e).slice(0, 100))
  }

  // R58 (Owner): ปฎิทินเมนูจริง → วันพรีออเดอร์ผูกวันจริง + เมนูยังไม่ลงปฎิทิน = "เปิดจองล่วงหน้าเร็ว ๆ นี้"
  {
    const nameById = new Map<string, string>()
    for (const p of products || []) nameById.set(String(p.id), String(p.name))
    const rowsWithNames = schedule === null
      ? null
      : (schedule as Array<{ scheduled_date?: string | null; product_id?: string | null }>).map((r) => ({
          scheduled_date: r.scheduled_date,
          product_name: nameById.get(String(r.product_id || '')) || null,
        }))
    lines.push(...buildMenuCalendarLines(rowsWithNames, new Date()))
  }

  // R213 (Task 5): โปรที่ AI พูดถึงได้ = ใช้ได้จริง ณ วันนี้ (BKK) + โปรแบนเนอร์ต้อง
  // อนุมัติแล้วเท่านั้น (R203) — ดึงคิวอนุมัติไม่ได้ = ตัดโปรแบนเนอร์ทิ้ง (fail-closed)
  const approvedApprovalsById: ReadonlyMap<string, string> | null = approvedApprovals
    ? new Map<string, string>(
        (approvedApprovals as Array<{ id?: unknown; status?: unknown }>).map((r) => [
          String(r.id ?? ''),
          String(r.status ?? ''),
        ]),
      )
    : null
  const visiblePromotions = filterPromotionsForContext(
    (promotions || []) as PromoContextRow[],
    approvedApprovalsById,
    bkkToday,
  )
  if (visiblePromotions.length > 0) {
    lines.push('PROMOTIONS (active):')
    for (const promo of visiblePromotions) {
      const parts = [String(promo.name)]
      if (promo.discount_type === 'percentage' && promo.discount_value != null) parts.push(`ลด ${promo.discount_value}%`)
      else if (promo.discount_type === 'fixed_amount' && promo.discount_value != null) parts.push(`ลด ${promo.discount_value}฿`)
      if (promo.min_order_amount) parts.push(`ขั้นต่ำ ${promo.min_order_amount}฿`)
      if (promo.end_date) parts.push(`ถึง ${promo.end_date}`)
      lines.push('  - ' + parts.join(' '))
    }
  }

  if (settings && settings.length > 0) {
    lines.push('STORE SETTINGS:')
    for (const s of settings) {
      const brief = JSON.stringify(s.value)
      if (brief && brief.length <= 200) lines.push(`  - ${s.key}: ${brief}`)
    }
  }

  // R213 (Task 4): บล็อกค่าส่งจากตารางโซนจริง (ต่อท้ายบล็อก STORE SETTINGS — ลำดับเดียวกับ
  // ฝั่ง web aiDbContext) · zones = null (ดึงล้มเหลว) → ข้อความห้ามเดา (ZERO-FAKE)
  lines.push(...buildDeliveryZonesLines(zones, null))

  let text = lines.join('\n')
  if (text.length > MAX_CHARS) text = text.slice(0, MAX_CHARS - 3) + '...'
  cache = { at: Date.now(), text, brandId }
  return text
}

/** Test/ops helper — ล้าง cache (ไม่กระทบ logic) */
export function resetShopContextCache(): void {
  cache = null
}

