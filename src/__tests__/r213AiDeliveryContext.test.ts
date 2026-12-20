// ============================================
// Bite Me Baby — R213 AI customer context contracts + unit tests
// ============================================
// แผน .kilo/plans/1797482232327 — Task 7.3/7.4:
//   - server shopContext: บล็อก DELIVERY SERVICE ใน server context (brand-scoped
//     delivery_zones) + โปรผ่าน filterPromotionsForContext (R203 fail-closed)
//   - aiService: SYSTEM_PROMPT มีกฎระยะ/ค่าส่ง/โปร + ส่ง distanceKm ผ่าน opts
//     โดยไม่แตะ timeout guard (Chat-hang guard คงเดิมทุกอย่าง)
//   - social-ai-worker: ORDER_EXTRACT_SYSTEM มีข้อความ "ค่าส่งเป็นการประมาณตามโซน"
//   - filterPromotionsForContext: unit จริงของประตูโปร (pure)
// ============================================

import { describe, it, expect } from 'vitest'
import shopCtxSrc from '../../supabase/functions/_shared/shopContext.ts?raw'
import workerSrc from '../../supabase/functions/social-ai-worker/index.ts?raw'
import intakeSrc from '../../supabase/functions/_shared/socialOrderIntake.ts?raw'
import aiServiceSrc from '../lib/aiService.ts?raw'
import aiDbContextSrc from '../lib/aiDbContext.ts?raw'
import {
  filterPromotionsForContext,
  type PromoContextRow,
} from '../../supabase/functions/_shared/promoContextFilter.ts'

const TODAY = '2026-12-19'

const promo = (over: Partial<PromoContextRow> = {}): PromoContextRow => ({
  name: 'โปรทดสอบ',
  start_date: null,
  end_date: '2026-12-31',
  is_active: true,
  is_banner: false,
  approval_id: null,
  ...over,
})

describe('filterPromotionsForContext (R203 gate — pure)', () => {
  it('โปรปกติ (is_active + อยู่ในช่วงวัน) ผ่าน', () => {
    const out = filterPromotionsForContext([promo()], new Map(), TODAY)
    expect(out).toHaveLength(1)
  })

  it('is_active=false → ตัด', () => {
    const out = filterPromotionsForContext([promo({ is_active: false })], new Map(), TODAY)
    expect(out).toHaveLength(0)
  })

  it('หมดอายุ (end_date < วันนี้ BKK) → ตัด', () => {
    const out = filterPromotionsForContext([promo({ end_date: '2026-12-18' })], new Map(), TODAY)
    expect(out).toHaveLength(0)
  })

  it('ยังไม่เริ่ม (start_date > วันนี้ BKK) → ตัด', () => {
    const out = filterPromotionsForContext([promo({ start_date: '2026-12-20' })], new Map(), TODAY)
    expect(out).toHaveLength(0)
  })

  it('end_date/start_date เป็นวันนี้พอดี → ผ่าน (เทียบแบบ BKK date key)', () => {
    const out = filterPromotionsForContext(
      [promo({ start_date: TODAY, end_date: TODAY })],
      new Map(),
      TODAY,
    )
    expect(out).toHaveLength(1)
  })

  it('แถวไม่มี end_date (ไม่จำกัดวัน) → ผ่าน', () => {
    const out = filterPromotionsForContext([promo({ end_date: null })], new Map(), TODAY)
    expect(out).toHaveLength(1)
  })

  it('โปรแบนเนอร์รออนุมัติ (pending) → ตัด (R203 ห้ามหลุดเข้า context)', () => {
    const out = filterPromotionsForContext(
      [promo({ is_banner: true, approval_id: 'cap-1' })],
      new Map([['cap-1', 'pending']]),
      TODAY,
    )
    expect(out).toHaveLength(0)
  })

  it('โปรแบนเนอร์อนุมัติแล้ว (approved) → ผ่าน', () => {
    const out = filterPromotionsForContext(
      [promo({ is_banner: true, approval_id: 'cap-1' })],
      new Map([['cap-1', 'approved']]),
      TODAY,
    )
    expect(out).toHaveLength(1)
  })

  it('โปรแบนเนอร์ปัดตก (rejected) → ตัด', () => {
    const out = filterPromotionsForContext(
      [promo({ is_banner: true, approval_id: 'cap-1' })],
      new Map([['cap-1', 'rejected']]),
      TODAY,
    )
    expect(out).toHaveLength(0)
  })

  it('โปรแบนเนอร์ยังไม่ส่งตรวจ (ไม่มี approval_id) → ตัด', () => {
    const out = filterPromotionsForContext(
      [promo({ is_banner: true, approval_id: null })],
      new Map([['cap-1', 'approved']]),
      TODAY,
    )
    expect(out).toHaveLength(0)
  })

  it('อ่านสถานะอนุมัติไม่ได้ (map = null) → โปรแบนเนอร์ถูกตัดทั้งหมด (fail-closed ZERO-FAKE)', () => {
    const out = filterPromotionsForContext(
      [promo({ is_banner: true, approval_id: 'cap-1' }), promo({ name: 'โปรธรรมดา' })],
      null,
      TODAY,
    )
    expect(out.map((p) => p.name)).toEqual(['โปรธรรมดา'])
  })

  it('rows = null → [] (ไม่พัง)', () => {
    expect(filterPromotionsForContext(null, new Map(), TODAY)).toEqual([])
  })
})

describe('R213 server shopContext — บล็อกค่าส่ง + โปรผ่านประตูเดียวกัน', () => {
  it('getShopContext ดึง delivery_zones (is_active) และฉีด buildDeliveryZonesLines', () => {
    expect(shopCtxSrc).toContain("'/rest/v1/delivery_zones?select=name,min_distance_km,max_distance_km,fee,is_active&is_active=eq.true&order=min_distance_km.asc&limit=20'")
    expect(shopCtxSrc).toContain('buildDeliveryZonesLines(zones, null)')
    // ต่อท้ายบล็อก STORE SETTINGS (ลำดับเดียวกับฝั่ง web aiDbContext)
    const settingsIdx = shopCtxSrc.indexOf("'STORE SETTINGS:'")
    const deliveryIdx = shopCtxSrc.indexOf('buildDeliveryZonesLines(zones, null)')
    expect(settingsIdx).toBeGreaterThan(0)
    expect(deliveryIdx).toBeGreaterThan(settingsIdx)
  })

  it('delivery_zones scope ตาม tenant ของ brand (brandId → tenant_id) — NULL tenant = shared', () => {
    expect(shopCtxSrc).toMatch(/brands\?select=tenant_id&id=eq\.\$\{brandId\}/)
    expect(shopCtxSrc).toContain("z.tenant_id == null || z.tenant_id === tenantId")
  })

  it('ดึงคิวอนุมัติที่ผ่านแล้ว (content_approvals status=approved) และใช้ filterPromotionsForContext', () => {
    expect(shopCtxSrc).toContain("'/rest/v1/content_approvals?select=id,status&status=eq.approved&limit=200'")
    expect(shopCtxSrc).toContain('filterPromotionsForContext(')
    expect(shopCtxSrc).toContain('is_active=eq.true&or=(end_date.gte.${bkkToday},end_date.is.null)')
  })

  it('promotions select ครบ is_banner/approval_id/start_date (ต่อยอดจาก end_date เดิม)', () => {
    expect(shopCtxSrc).toContain('select=name,description,discount_type,discount_value,min_order_amount,start_date,end_date,is_active,is_banner,approval_id')
  })

  it('approve-map เป็น null เมื่อดึงคิวอนุมัติไม่ได้ → fail-closed (ผ่าน helper เดียวกัน)', () => {
    expect(shopCtxSrc).toMatch(/approvedApprovals\s*\?\s*new Map/)
  })
})

describe('R213 social-ai-worker / intake — กันสัญญาค่าส่งผิด', () => {
  it('ORDER_EXTRACT_SYSTEM เตือนว่าค่าส่งเป็นการประมาณตามโซน (ยอดจริงคิดตอนสร้างออเดอร์)', () => {
    expect(intakeSrc).toContain('ค่าส่งเป็นการประมาณตามโซน — ยอดสุดท้ายระบบคำนวณตอนสร้างออเดอร์')
  })

  it('worker ยังใช้ getShopContext (ได้บล็อกค่าส่งโดยอัตโนมัติ — ไม่แก้ worker)', () => {
    expect(workerSrc).toMatch(/getShopContext\(\{ sbUrl: SB_URL, serviceKey: SERVICE \}, \{ brandId:/)
  })

  it('socialOrderIntake ไม่เปลี่ยนสัญญา create-only (ยังเขียนผ่าน RPC เดิมที่เดียว)', () => {
    expect(intakeSrc).toContain("fetch(sbUrl + '/rest/v1/rpc/create_order_with_items'")
  })
})

describe('R213 aiService — SYSTEM_PROMPT กฎระยะ/ค่าส่ง/โปร + wiring ระยะ', () => {
  it('SYSTEM_PROMPT มีบล็อก DELIVERY & PROMO ANSWERING RULES ครบทุกกฎตามแผน', () => {
    expect(aiServiceSrc).toContain('DELIVERY & PROMO ANSWERING RULES (กฎตอบระยะ/ค่าส่ง/โปร):')
    expect(aiServiceSrc).toContain('ตอบค่าส่ง/ระยะจากบล็อก "DELIVERY SERVICE" และ "DELIVERY QUOTE" ใน context เท่านั้น ห้ามคิดเลขเอง')
    // R216 (Owner 2026-12-20): ขอพิกัดในแชทได้เลย — ปุ่มแชร์ตำแหน่ง GPS + พิมพ์ชื่อสถานที่
    // (เดิมชี้ไป /checkout — Owner สั่งเลิก "ต้องไปถึง /checkout ก่อนถึงเช็คระยะได้")
    expect(aiServiceSrc).toContain('บอกให้กดปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ในหน้าแชท')
    expect(aiServiceSrc).toContain('ระยะเกินโซนสุดท้าย → บอกตามจริงว่าอยู่นอกพื้นที่บริการ แนะนำรับที่ร้าน (ห้ามเสนอค่าส่งเอง)')
    expect(aiServiceSrc).toContain('โปรโมชัน: ตอบจาก PROMOTIONS (active) เท่านั้น โปรที่รออนุมัติห้ามบอกลูกค้า (จะแสดงเมื่ออนุมัติ)')
    expect(aiServiceSrc).toContain('การใช้โปรจริงเกิดที่ตะกร้า/checkout — AI แค่บอกข้อมูลโปร ไม่อ้างว่าใช้แทนลูกค้าได้')
    expect(aiServiceSrc).toContain('ตอบจาก context ที่ระบบดึงจาก DB ทุกครั้ง')
  })

  it('สาย chat ส่งระยะจากพิกัดลูกค้าเข้า getDbContextPrompt(opts.distanceKm) ทั้ง stream + blocking', () => {
    expect(aiServiceSrc).toContain('function currentDropoffDistanceKm()')
    expect(aiServiceSrc).toContain('getDbContextPrompt(false, { distanceKm: currentDropoffDistanceKm() })')
    const count = (aiServiceSrc.match(/getDbContextPrompt\(false, \{ distanceKm: currentDropoffDistanceKm\(\) \}\)/g) || []).length
    expect(count).toBe(2) // chatWithAIStream + chatWithAI
    expect(aiServiceSrc).toContain("from '@/store/locationStore'")
    expect(aiServiceSrc).toContain("from '@/config/kitchenLocation'")
    expect(aiServiceSrc).toContain("from './deliveryRouter'")
  })

  it('พิกัดไม่น่าเชื่อถือ → ไม่ส่งระยะ (isTrustedSource gate ตามนโยบาย CR-2 P0)', () => {
    expect(aiServiceSrc).toContain('isTrustedSource(loc.provenance ?? loc.source)')
    expect(aiServiceSrc).toContain('if (!(loc.latitude !== 0 && loc.longitude !== 0)) return null')
  })

  it('ไม่แตะ timeout/fallback guard เดิม (Chat-hang guard คงเดิมทุกค่า)', () => {
    expect(aiServiceSrc).toContain('export const CHAT_ATTEMPT_TIMEOUT_MS = 30_000')
    expect(aiServiceSrc).toContain('export const CHAT_TOTAL_TIMEOUT_MS = 60_000')
    expect(aiServiceSrc).toContain('export const CHAT_STREAM_IDLE_TIMEOUT_MS = 20_000')
    expect(aiServiceSrc).toContain('export const CHAT_CONTEXT_TIMEOUT_MS = 8_000')
    expect(aiServiceSrc).toContain('CHAT_FALLBACK_THAI')
  })
})

describe('R213 aiDbContext — สาย context รับ distanceKm + suffix กันมโน', () => {
  it('getDbContextPrompt รับ opts.distanceKm (แยกนอก cache — D2)', () => {
    expect(aiDbContextSrc).toMatch(/export async function getDbContextPrompt\(\s*forceRefresh = false,\s*opts\?: \{ distanceKm\?: number \| null \}/)
    expect(aiDbContextSrc).toContain('buildDeliveryZonesLines(entry.zones, validDistance ? (d as number) : null)')
  })

  it('suffix กันมโนครอบค่าส่ง/โปรรออนุมัติ', () => {
    expect(aiDbContextSrc).toContain('ตอบเรื่องระยะ/ค่าส่งจาก DELIVERY SERVICE/DELIVERY QUOTE เท่านั้น ห้ามเดาค่าส่งเอง')
    expect(aiDbContextSrc).toContain('โปรที่รออนุมัติห้ามบอกลูกค้า')
  })

  it('โซนค่าส่ง scope ตาม tenant ที่ resolve + โปรผ่าน filterPromotionsForContext', () => {
    expect(aiDbContextSrc).toContain('resolveActiveBrandId, resolveActiveTenantId')
    expect(aiDbContextSrc).toContain('filterPromotionsForContext(promotions, approvalStatusById, bkkToday())')
    expect(aiDbContextSrc).toContain(".or(`end_date.gte.${bkkToday()},end_date.is.null`)")
  })
})
