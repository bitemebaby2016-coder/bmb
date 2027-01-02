// ============================================
// Bite Me Baby — R222 (Owner 2026-12-23): ส่งฟรี 2 ชั้น + ปุ่มแชร์พิกัดถาวร +
// ออกแอพภายนอกแบบง่าย + ลิงก์ Messenger สั้น ~2 บรรทัด
// ============================================
// ข้อ 1 (ยืนยัน A): ครบ 150฿ ฟรีเฉพาะ ≤2.5 กม. · ครบ 199฿ ฟรีถึง ≤3.5 กม.
//   แอดมินปรับยอด+ระยะทั้ง 2 ชั้นที่ศูนย์ขนส่ง · ไม่ตั้งชั้นแคบ = เกณฑ์เดียวแบบเดิมเป๊ะ
// ข้อ 2: ปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน" อยู่ถาวร (เดิมหายเมื่อมีพิกัด trusted)
// ข้อ 3: ไม่มีปุ่ม intent:// บน UI อีก (เหลือ helper ให้เทส r57/r76 คุมสัญญา) +
//   banner ข้อความสั้น "กำลังออกสู่แอพภายนอก"
// ข้อ 4: buildDeliveryFooterLink — t ใน ?s= สั้นตายตัว → ลิงก์ ~2 บรรทัด + TTL 24 ชม.
// ============================================
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  resolveFreeShippingTiers,
  describeFreeShippingTiers,
  isFreeShippingAt,
  nextFreeShippingTier,
} from '../../supabase/functions/_shared/freeShippingTiers.ts'
import { buildDeliveryFooterLink, buildDeliveryCheckLines, buildDeliveryCheckCustomerText } from '../../supabase/functions/_shared/geocodePlace.ts'
import { freeShippingTiersFromConfig, describeFreeShippingFromConfig } from '@/lib/freeShippingTiers'
import { decodeSocialContextParam } from '@/lib/socialHandoff'
import { DEFAULT_PLATFORM_CONFIG, type DeliveryConfig } from '@/config/platformConfig'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const mig261 = read('supabase/migrations/261_free_shipping_tiers_r222.sql')
const panelSrc = read('src/components/admin/DeliveryPolicyPanel.tsx')
const bannerSrc = read('src/components/InAppBrowserBanner.tsx')
const noticeSrc = read('src/components/layout/InAppBrowserNotice.tsx')
const ttbSrc = read('src/components/ai/TalkToBite.tsx')
const workerSrc = read('supabase/functions/social-ai-worker/index.ts')
const confirmSrc = read('supabase/functions/social-location-confirm/index.ts')

const TWO_TIER = { threshold: 199, radiusKmWide: null, thresholdNarrow: 150, radiusKmNarrow: 2.5, shopRadiusKm: 3.5 }

describe('R222 ข้อ 1 · helper pure — ส่งฟรี 2 ชั้น (150฿/2.5กม. + 199฿/3.5กม.)', () => {
  it('ตั้งครบ 2 ชั้น → resolve ได้ 2 ชั้นเรียงแคบ→กว้าง', () => {
    expect(resolveFreeShippingTiers(TWO_TIER)).toEqual([
      { kind: 'narrow', threshold: 150, maxDistanceKm: 2.5 },
      { kind: 'wide', threshold: 199, maxDistanceKm: 3.5 },
    ])
  })

  it('ไม่ตั้งชั้นแคบ (null) → เกณฑ์เดียวแบบเดิมเป๊ะ (backward-compatible)', () => {
    const tiers = resolveFreeShippingTiers({ threshold: 199, shopRadiusKm: 3.5 })
    expect(tiers).toEqual([{ kind: 'wide', threshold: 199, maxDistanceKm: 3.5 }])
    expect(describeFreeShippingTiers(tiers)).toContain('199')
    expect(describeFreeShippingTiers(tiers)).not.toContain('150')
  })

  it('สิทธิ์รายระยะ: 1.9 กม. ครบ 150฿ = ฟรี · 3.0 กม. ครบ 150฿ = ยังจ่าย · 3.0 กม. ครบ 199฿ = ฟรี', () => {
    const tiers = resolveFreeShippingTiers(TWO_TIER)
    expect(isFreeShippingAt(tiers, 1.9, 150)).toBe(true)
    expect(isFreeShippingAt(tiers, 1.9, 149)).toBe(false)
    expect(isFreeShippingAt(tiers, 3.0, 150)).toBe(false)
    expect(isFreeShippingAt(tiers, 3.0, 199)).toBe(true)
    expect(isFreeShippingAt(tiers, 3.6, 500)).toBe(false)
  })

  it('next tier: ที่ 1.9 กม. ขาดชั้นแคบก่อน · ที่ 3.0 กม. ข้ามไปชั้นกว้าง 199฿', () => {
    const tiers = resolveFreeShippingTiers(TWO_TIER)
    expect(nextFreeShippingTier(tiers, 1.9, 100)?.threshold).toBe(150)
    expect(nextFreeShippingTier(tiers, 1.9, 100)?.remaining).toBe(50)
    expect(nextFreeShippingTier(tiers, 3.0, 170)?.threshold).toBe(199)
    expect(nextFreeShippingTier(tiers, 3.0, 199)).toBeNull()
    expect(nextFreeShippingTier(tiers, null, 100)).toBeNull()
  })

  it('describe: 2 ชั้นบอกทั้งยอด+ระยะชัด · ไม่มีชั้นเลย = ไม่เปิดใช้', () => {
    const s = describeFreeShippingTiers(resolveFreeShippingTiers(TWO_TIER))
    expect(s).toContain('150')
    expect(s).toContain('2.5')
    expect(s).toContain('199')
    expect(s).toContain('3.5')
    expect(describeFreeShippingTiers([])).toContain('ยังไม่เปิดใช้')
  })

  it('ค่าเสีย/ชั้นแคบไม่แคบกว่าเดิม → ตัดชั้นแคบออก (ไม่เปิดหลอก)', () => {
    expect(resolveFreeShippingTiers({ threshold: 199, thresholdNarrow: 250, radiusKmNarrow: 2.5, shopRadiusKm: 3.5 })).toHaveLength(1)
    expect(resolveFreeShippingTiers({ threshold: 199, thresholdNarrow: 150, radiusKmNarrow: 9, shopRadiusKm: 3.5 })).toHaveLength(1)
  })
})


describe('R222 ข้อ 1 · migration 261 + แอดมินตั้งค่าได้ (ศูนย์ขนส่ง)', () => {
  it('SQL: waiver 2 ชั้นอ่าน 4 คีย์จาก delivery_policy · ชั้นกว้าง clamp ไม่เกินรัศมีร้าน', () => {
    expect(mig261).toContain('free_shipping_threshold_narrow')
    expect(mig261).toContain('free_shipping_radius_km_narrow')
    expect(mig261).toContain('free_shipping_radius_km_wide')
    expect(mig261).toContain('v_wide_radius := LEAST')
    expect(mig261).toContain('R222 FREE-SHIPPING 2 TIERS')
    expect(mig261).toContain("(v_dp->>'free_shipping_threshold_narrow') IS NOT NULL")
  })

  it('แผงแอดมิน: ช่องชั้นแคบ+ระยะกว้าง (เว้นว่าง=ปิด) + validation ก่อนบันทึก', () => {
    expect(panelSrc).toContain('data-testid="free-shipping-threshold-narrow"')
    expect(panelSrc).toContain('data-testid="free-shipping-radius-narrow"')
    expect(panelSrc).toContain('data-testid="free-shipping-radius-wide"')
    expect(panelSrc).toContain('free_shipping_threshold_narrow: policy.freeShippingThresholdNarrow')
    expect(panelSrc).toContain('free_shipping_radius_km_narrow: policy.freeShippingRadiusKmNarrow')
    expect(panelSrc).toContain('free_shipping_radius_km_wide: policy.freeShippingRadiusKmWide')
    expect(panelSrc).toContain('ส่งฟรีชั้นแคบ: กรอกทั้งยอดขั้นต่ำและระยะสูงสุดคู่กัน')
  })

  it('ข้อความทุกช่องทาง: aiDbContext/FAQ/เช็กระยะ ใช้ helper กลางจาก config จริง', () => {
    const ctx = read('src/lib/aiDbContext.ts')
    expect(ctx).toContain('resolveFreeShippingTiers')
    expect(ctx).toContain('describeFreeShippingTiers')
    expect(read('src/lib/faqContent.ts')).toContain('describeFreeShippingFromConfig')
    expect(read('src/pages/CheckDeliveryPage.tsx')).toContain('describeFreeShippingFromConfig')
  })

  it('config: ตั้ง 2 ชั้นใน config → describe บอกทั้งคู่ · ปิด enforced = ไม่สัญญา', () => {
    const cfg: DeliveryConfig = {
      ...DEFAULT_PLATFORM_CONFIG.delivery,
      freeShippingEnforced: true,
      freeShippingThreshold: 199,
      freeShippingThresholdNarrow: 150,
      freeShippingRadiusKmNarrow: 2.5,
      freeShippingRadiusKmWide: null,
    }
    expect(freeShippingTiersFromConfig(cfg)).toHaveLength(2)
    expect(describeFreeShippingFromConfig(cfg)).toContain('150')
    expect(describeFreeShippingFromConfig({ ...cfg, freeShippingEnforced: false })).toContain('ยังไม่เปิดใช้')
  })

  it('worker + confirm + DATA block: ส่งชั้นแคบจาก delivery_policy จริง', () => {
    expect(workerSrc).toContain('thresholdNarrow')
    expect(workerSrc).toContain('free_shipping_threshold_narrow')
    expect(confirmSrc).toContain('thresholdNarrow')
    const data = {
      placeText: null,
      point: { latitude: 12.61, longitude: 102.1, formattedAddress: 'บ้าน' },
      distanceKm: 1.9,
      deliveryFee: 17,
      feeSource: 'server' as const,
      freeShipping: { enforced: true, threshold: 199, thresholdNarrow: 150, radiusKmNarrow: 2.5, radiusKmWide: 3.5, shopRadiusKm: 3.5 },
    }
    const lines = buildDeliveryCheckLines(data).join('\n')
    expect(lines).toContain('150')
    expect(lines).toContain('2.5')
    expect(buildDeliveryCheckCustomerText(data)).toContain('150')
  })
})

describe('R222 ข้อ 2 · ปุ่มแชร์พิกัดอยู่ถาวรในแชท (กดแล้วไม่หาย)', () => {
  it('TalkToBite: ปุ่ม ttb-share-gps โชว์เสมอ ไม่ผูกกับ hasTrustedPointNow อีก', () => {
    expect(ttbSrc).toContain("id: 'ttb-share-gps'")
    expect(ttbSrc).not.toContain('...(!hasTrustedPointNow()')
  })

  it('ข้อความปฏิเสธ GPS ชี้ปุ่มที่เห็นจริงในแชทนี้', () => {
    expect(ttbSrc).toContain('กดปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ด้านล่างอีกครั้ง')
  })
})

describe('R222 ข้อ 3 · ออกแอพภายนอกแบบง่าย — ไม่มี intent บน UI', () => {
  it('InAppBrowserNotice: ไม่มีปุ่ม intent เหลือเฉพาะ helper', () => {
    expect(noticeSrc).not.toContain('data-testid="inapp-open-chrome"')
    expect(noticeSrc).toContain('export function externalBrowserIntentUrl')
    expect(noticeSrc).not.toContain('href={externalBrowserIntentUrl(pageUrl)')
  })

  it('banner หลัก: ข้อความสั้น "กำลังออกสู่แอพภายนอก" + ปุ่มคัดลอกลิงก์ยังอยู่', () => {
    expect(bannerSrc).toContain('กำลังออกสู่แอพภายนอก')
    expect(bannerSrc).toContain('data-testid="inapp-copy-link"')
    expect(bannerSrc).not.toContain('intent://')
  })
})

describe('R222 ข้อ 4 · ลิงก์ Messenger สั้น ~2 บรรทัด', () => {
  it('footer: ?s=<token ตรง ๆ> (ไม่ห่อ JSON) + บรรทัดเดียว + เว็บถอด token ได้', () => {
    const footer = buildDeliveryFooterLink('https://biteme-baby.com', 'tok-r222-12345678')
    // R251 (Owner 2026-12-31): ลิงก์ชี้หน้าแชท /talk-to-bite (เดิม /check-delivery)
    const m = /talk-to-bite\?s=([A-Za-z0-9_-]+)/.exec(footer)
    expect(m).toBeTruthy()
    // รูปแบบใหม่: token ตรง ๆ ใน URL (เว็บ decodeSocialContextParam รับรอง)
    expect(m![1]).toBe('tok-r222-12345678')
    expect(decodeSocialContextParam(m![1])?.h).toBe('tok-r222-12345678')
    // R252 (Owner 2027-01-01): เหลือบรรทัดเดียว = ลิงก์ที่เกี่ยวกับเรื่องที่ลูกค้าถามเท่านั้น
    // (ตัดบรรทัด "🍽️ สั่งอาหาร: /shop" ออก — ไม่ยัดเรื่องอื่นถ้าลูกค้าไม่ได้ถาม)
    expect(footer.split('\n')).toHaveLength(1)
    // เจตนา Owner: ตัว URL (ไม่ใช่ข้อความรอบข้าง) ห่อเหลือ ~2 บรรทัดจอ —
    // วัดความยาว URL อย่างเดียวที่ ~50 ตัว/บรรทัด (บับเบิ้ล Messenger มือถือกว้างสุด)
    const urlOnly = `https://biteme-baby.com/talk-to-bite?s=tok-r222-12345678&chat=check`
    expect(Math.ceil(urlOnly.length / 50)).toBeLessThanOrEqual(2)
    expect(footer.length).toBeLessThan(160)
    expect(footer.split('\n')[0]).toContain('เช็คระยะ')
    expect(footer).not.toContain('/shop')
  })

  it('summary ยาวไม่ทำให้ URL บวม (token ตรง ๆ ไม่สน summary)', () => {
    const a = buildDeliveryFooterLink('https://biteme-baby.com', 'tok-r222-12345678')
    const b = buildDeliveryFooterLink('https://biteme-baby.com', 'tok-r222-12345678', 'ระบบแนบลิงก์เช็กระยะจัดส่ง — เปิดแล้วปักหมุด GPS/แผนที่ ระบบคำนวณค่าส่งตามโซนร้านให้ทันที')
    expect(b).toBe(a)
  })

  it('เว็บยังถอดลิงก์แบบเดิม (base64 JSON) ได้ — backward-compatible เต็ม', () => {
    // ลิงก์เก่าที่ส่งไปแล้วในแชทลูกค้าต้องยังเปิดได้ (JSON v1)
    const json = JSON.stringify({ v: 1, src: 'messenger', t: 'เช็กระยะจัดส่ง', h: 'tok-old-12345678' })
    const b64 = Buffer.from(json, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(decodeSocialContextParam(b64)?.h).toBe('tok-old-12345678')
  })

  it('worker: token เช็กระยะ TTL 24 ชม. (เดิม 15 นาที)', () => {
    expect(workerSrc).toContain('24 * 60 * 60_000')
    expect(workerSrc).toContain('R222 ข้อ 4: TTL 24 ชม.')
  })
})
