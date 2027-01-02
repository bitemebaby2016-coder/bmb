// ============================================
// Bite Me Baby — R216 (Owner 2026-12-20): เช็กระยะ/ค่าส่ง/สิทธิ์โปรส่งฟรี ทุกช่องทาง
// (Multi-Tenant & Dynamic Admin Config — ตามคำสั่ง Owner)
// ============================================
// ปัญหาที่แก้: (1) ลูกค้ากดปุ่มแชร์โลเคชั่นในแชท Messenger ธุรกิจไม่ได้ (มีแค่ปุ่มกล้อง)
// (2) Talk to Bite บนเว็บยังขอพิกัด GPS ในหน้าแชทไม่ได้ — ต้องไปถึง /checkout ก่อน
// (3) บอตเคยตอบ "ต้องถามทีมงานก่อน" แทนที่จะยืนยันสิทธิ์จาก config จริง
//
// กฎเหล็ก (Owner): NO REWRITE (ต่อยอดของเดิม) · NO HARDCODING ตัวเลขระยะ/ค่าส่ง/โปร
// — ทุกค่าดึงจาก delivery_zones / delivery_policy / kitchen_location ที่แอดมินตั้ง
// ผ่าน compute_delivery_fee_rpc (single source of truth เดียวกับที่คิดเงินจริง)
// ============================================
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  extractPlaceQuery,
  buildNominatimUrl,
  parseNominatimResponse,
  geocodePlaceTh,
  haversineKmPure,
  buildDeliveryCheckLines,
  buildDeliveryCheckCustomerText,
  buildDeliveryFooterLink,
} from '../../supabase/functions/_shared/geocodePlace.ts'
import { decodeSocialContextParam } from '../lib/socialHandoff'
import workerSrc from '../../supabase/functions/social-ai-worker/index.ts?raw'
import confirmSrc from '../../supabase/functions/social-location-confirm/index.ts?raw'
import pageSrc from '../pages/CheckDeliveryPage.tsx?raw'
import appSrc from '../App.tsx?raw'
import aiServiceSrc from '../lib/aiService.ts?raw'
import aiDbContextSrc from '../lib/aiDbContext.ts?raw'
import ttbSrc from '../components/ai/TalkToBite.tsx?raw'
import layoutSrc from '../components/layout/Layout.tsx?raw'

describe('R216 · pure helpers (geocodePlace.ts) — ZERO-FAKE geocode + บล็อก DATA', () => {
  it('extractPlaceQuery: ตัดคำถามออกเหลือชื่อสถานที่ · ไม่เหลือพอ = ไม่ geocode', () => {
    expect(extractPlaceQuery('เช็คค่าส่งถึงหน้าโลตัส จันทบุรีครับ')).toContain('โลตัส')
    expect(extractPlaceQuery('ค่าส่งเท่าไหร่ครับ')).toBe('')
    expect(extractPlaceQuery('ส่งถึงหมู่บ้านสวนสุข ซอย 5 ได้ไหม')).toContain('หมู่บ้านสวนสุข')
  })

  it('buildNominatimUrl: OSM geocoding จำกัดประเทศไทย (ไม่ต้องมี key)', () => {
    const url = buildNominatimUrl('หน้าโลตัส จันทบุรี')
    expect(url).toContain('https://nominatim.openstreetmap.org/search')
    expect(url).toContain('countrycodes=th')
    expect(url).toContain('q=')
  })

  it('parseNominatimResponse: ผล valid → พิกัด · ว่าง/พิกัดเสีย → null (ห้ามเดา)', () => {
    const ok = parseNominatimResponse([{ lat: '12.615', lon: '102.098', display_name: 'จันทบุรี, ไทย' }])
    expect(ok?.latitude).toBeCloseTo(12.615)
    expect(ok?.formattedAddress).toContain('จันทบุรี')
    expect(parseNominatimResponse([])).toBeNull()
    expect(parseNominatimResponse([{ lat: 'x', lon: '102' }])).toBeNull()
    expect(parseNominatimResponse([{ lat: 0, lon: 0 }])).toBeNull()
  })

  it('geocodePlaceTh: ข้อความสั้น/เน็ตล้ม → null (ZERO-FAKE)', async () => {
    expect(await geocodePlaceTh('')).toBeNull()
    const failFetch = (() => Promise.reject(new Error('net down'))) as unknown as typeof fetch
    expect(await geocodePlaceTh('หน้าโลตัส จันทบุรี', failFetch)).toBeNull()
  })

  it('haversineKmPure: จุดเดียวกัน = 0 · จุดไกล = สมเหตุสมผล', () => {
    expect(haversineKmPure(12.615, 102.098, 12.615, 102.098)).toBeCloseTo(0, 5)
    expect(haversineKmPure(12.615, 102.098, 13.75, 100.5)).toBeGreaterThan(200)
  })

  it('buildDeliveryCheckLines: บล็อก DATA ครบ (ค่าส่งจาก server / ล้มเหลว = ห้ามเดา / ส่งฟรีตาม config)', () => {
    const ok = buildDeliveryCheckLines({
      placeText: 'หน้าโลตัส จันทบุรี',
      point: { latitude: 12.615, longitude: 102.098, formattedAddress: 'จันทบุรี, ไทย' },
      distanceKm: 4.2,
      deliveryFee: 45,
      feeSource: 'server',
      // R222: ผู้เรียกต้องส่งรัศมีร้าน (shopRadiusKm) เสมอ — สัญญาใหม่ของ helper กลาง
      freeShipping: { enforced: true, threshold: 199, shopRadiusKm: 3.5 },
    })
    const text = ok.join('\n')
    expect(text).toContain('DELIVERY CHECK')
    expect(text).toContain('หน้าโลตัส จันทบุรี')
    expect(text).toContain('4.2 กม.')
    expect(text).toContain('45฿')
    // R222: รูปแบบประโยคเปลี่ยนเป็น helper กลาง (บอกยอด+ระยะ) — เนื้อหาเดียวกัน ไม่ลดความเข้ม
    expect(text).toContain('199')
    expect(text).toContain('สั่งครบยอด 199฿ ขึ้นไป = ส่งฟรี')
    expect(text).toContain('ห้ามบอกว่าต้องถามทีมงานก่อน')

    const fail = buildDeliveryCheckLines({
      placeText: null,
      point: null,
      distanceKm: null,
      deliveryFee: null,
      feeSource: 'unavailable',
      freeShipping: { enforced: false, threshold: null },
    })
    const failText = fail.join('\n')
    expect(failText).toContain('ห้ามเดาค่าส่ง')
    expect(failText).toContain('ยังไม่เปิดใช้โปรส่งฟรี')
  })

  it('buildDeliveryCheckCustomerText: ข้อความลูกค้า (ไม่มีหัวข้อ DATA/กติกา AI)', () => {
    const t = buildDeliveryCheckCustomerText({
      placeText: null,
      point: { latitude: 12.6, longitude: 102.1, formattedAddress: 'บ้านลูกค้า' },
      distanceKm: 2.1,
      deliveryFee: 25,
      feeSource: 'server',
      freeShipping: { enforced: false, threshold: null },
    })
    expect(t).toContain('ผลการเช็กระยะจัดส่ง')
    expect(t).toContain('บ้านลูกค้า')
    expect(t).toContain('25 บาท')
    expect(t).not.toContain('DATA')
    expect(t).not.toContain('DELIVERY CHECK')
  })

  it('buildDeliveryFooterLink: ?s=<token ตรง ๆ> ตาม decodeSocialContextParam (F-B3 — ห้าม PSID ดิบ)', () => {
    const withToken = buildDeliveryFooterLink('https://biteme-baby.com', 'tok-e2e-12345678')
    // R251 (Owner 2026-12-31): ลิงก์ชี้หน้าแชท /talk-to-bite (เดิม /check-delivery ที่มีป๊อบอัพเด้งบัง)
    const m = /talk-to-bite\?s=([A-Za-z0-9_-]+)/.exec(withToken)
    expect(m).toBeTruthy()
    // R222 ข้อ 4: token ตรง ๆ ไม่ห่อ JSON (ลิงก์สั้น ~2 บรรทัด) — เว็บถอดด้วย decodeSocialContextParam
    expect(m![1]).toBe('tok-e2e-12345678')
    expect(decodeSocialContextParam(m![1])?.h).toBe('tok-e2e-12345678')
    // R252 (Owner 2027-01-01 "อย่ายัดทุกอย่างทุกลิงก์ลงไปในการตอบ ถ้าลูกค้าไม่ได้ถามเรื่องนั้น ๆ"):
    // footer ของ "เช็คระยะ" = มีแต่ลิงก์แชท ไม่มีบรรทัดสั่งอาหาร /shop อีก
    expect(withToken).not.toContain('/shop')
    expect(withToken).not.toMatch(/psid/i)
    // ไม่มี token = ลิงก์แชทเปล่า (ยังใช้หน้าเว็บได้)
    expect(buildDeliveryFooterLink('https://biteme-baby.com/', null)).toContain('https://biteme-baby.com/talk-to-bite')
    expect(buildDeliveryFooterLink('https://biteme-baby.com/', null)).not.toMatch(/talk-to-bite\?s=/)
  })

  it('NO-HARDCODE: ไฟล์ helper ห้ามมีตัวเลขระยะ/ค่าส่ง/เกณฑ์ตายตัว (ทุกค่าจากผู้เรียก)', () => {
    const src = readFileSync(join(process.cwd(), 'supabase/functions/_shared/geocodePlace.ts'), 'utf8')
    expect(src).not.toMatch(/\b(2\.5|3\.5|10)\s*กม\b/)
    expect(src).not.toMatch(/\b(25|45|199)\s*฿/)
    expect(src).not.toMatch(/\b(25|45|199)\s*บาท\b/)
  })
})

describe('R216 · Messenger Bot (social-ai-worker) — ตอบสิทธิ์จาก config จริง + ลิงก์เช็กระยะ', () => {
  it('worker: จับ intent ค่าส่ง/ระยะ → runDeliveryCheck (geocode + RPC fee + policy)', () => {
    expect(workerSrc).toContain('DELIVERY_INTENT_RE')
    expect(workerSrc).toContain('runDeliveryCheck')
    expect(workerSrc).toContain('geocodePlaceTh')
    expect(workerSrc).toContain('compute_delivery_fee_rpc')
    expect(workerSrc).toContain('delivery_policy')
    expect(workerSrc).toContain('buildDeliveryCheckLines')
  })

  it('worker: แทรก DATA block เข้า context + ลิงก์ /check-delivery?s= ติดท้ายข้อความระบบเขียนเอง', () => {
    expect(workerSrc).toContain('deliveryCheckBlock')
    expect(workerSrc).toMatch(/shopCtx \|\| 'ยังดึงข้อมูลร้านไม่ได้[\s\S]*\+\s*deliveryCheckBlock/)
    expect(workerSrc).toContain('buildDeliveryFooterLink')
    // R252: ตัวแปร footer ที่ต่อท้ายข้อความเปลี่ยนเป็น deliveryFooterText
    // (แชทส่วนตัว Messenger ส่งลิงก์เช็คระยะเป็น "ปุ่ม" แยกข้อความ ไม่ยัดในข้อความตอบ)
    expect(workerSrc).toMatch(/\[draftTextClean, intakeFooter, orderActionFooter, deliveryFooterText, defaultShopFooter\]/)
    // token = social_handoff_tokens (opaque — ห้าม PSID ดิบใน URL)
    expect(workerSrc).toContain('social_handoff_tokens')
    expect(workerSrc).not.toMatch(/check-delivery\?psid=/)
  })

  it('worker: พรอมป์ Messenger ห้ามตอบ "ต้องถามทีมงานก่อน" เมื่อมี DATA + เสนอ 2 ทางเลือก', () => {
    expect(workerSrc).toContain('ห้ามตอบว่า "ต้องถามทีมงานก่อน"')
    expect(workerSrc).toContain('พิมพ์ชื่อหมู่บ้าน/ซอย/จุดสังเกต')
    expect(workerSrc).toContain('ห้ามเขียนลิงก์เอง')
  })
})

describe('R216 · social-location-confirm (EF ยืนยันพิกัด → สรุปเข้าแชท Messenger)', () => {
  it('confirm: token → PSID → RPC ค่าส่งจริง → ยิง Graph API กลับแชท', () => {
    expect(confirmSrc).toContain('social_handoff_tokens')
    expect(confirmSrc).toContain('compute_delivery_fee_rpc')
    expect(confirmSrc).toContain('graph.facebook.com/v21.0/')
    expect(confirmSrc).toContain('META_PAGE_ACCESS_TOKEN')
    expect(confirmSrc).toContain('buildDeliveryCheckCustomerText')
    // ไม่ consume token — ลิงก์ตะกร้าเดิมยังใช้ได้ (อ่าน map เท่านั้น)
    expect(confirmSrc).not.toContain('consume_social_handoff_token')
    // ZERO-FAKE: fee ล้ม = บอกตามจริง (customer text จาก helper กันไว้แล้ว)
    expect(confirmSrc).toContain("deliveryFee: fee")
  })

  it('confirm: รับพิกัด → คืน summary + messenger_sent (ไม่ echo PSID)', () => {
    expect(confirmSrc).toMatch(/ok: true,\s*\n\s*delivery_fee: fee/)
    expect(confirmSrc).toContain('messenger_sent: messengerSent')
  })
})

describe('R216 · Talk to Bite (เว็บ) — ปุ่ม GPS ในแชท + พิมพ์ชื่อสถานที่ได้', () => {
  it('TalkToBite: ปุ่ม "แชร์ตำแหน่งปัจจุบันของฉัน" — R222 แก้เป็นอยู่ถาวร (Owner: กดแล้วปุ่มหาย)', () => {
    expect(ttbSrc).toContain("label: '📍 แชร์ตำแหน่งปัจจุบันของฉัน'")
    expect(ttbSrc).toContain('ttb-share-gps')
    // R222 ข้อ 2: ปุ่มต้องไม่หายเมื่อมีพิกัดแล้ว (กดซ้ำ = ขอพิกัดใหม่ทับ)
    expect(ttbSrc).not.toContain('...(!hasTrustedPointNow()')
  })

  it('TalkToBite: handleShareGps — getCurrentPosition → locationStore (gps) → ตอบระยะจากโค้ดทันที (R228 ไม่ฝาก LLM)', () => {
    expect(ttbSrc).toContain('getCurrentPosition')
    expect(ttbSrc).toMatch(/source: 'gps'/)
    // R228: เลิกส่งข้อความปลอมให้ LLM ตอบระยะ (ต้นเหตุวนลูป "ยังไม่เห็นพิกัด")
    expect(ttbSrc).not.toContain('เช็คค่าส่งจากพิกัดที่แชร์ไปให้หน่อยครับ')
    expect(ttbSrc).toContain('answerFreshPoint')
    expect(ttbSrc).toContain('answerDeliveryForPoint')
    // R228: GPS สดใหม่ทุกครั้ง + จำจุดลงรายการที่จำ
    expect(ttbSrc).toContain('maximumAge: 0')
    expect(ttbSrc).toContain('enableHighAccuracy: true')
    expect(ttbSrc).toContain('rememberPlace(useLocationStore.getState().location)')
  })

  it('TalkToBite: พิมพ์ชื่อสถานที่ → geocode ทับพิกัดเดิมเสมอ (R228 เลิก early-return ล็อกตาย)', () => {
    expect(ttbSrc).not.toContain('if (hasTrustedPointNow()) return')
    expect(ttbSrc).toContain('maybeGeocodeDeliveryPlace')
  })

  it('TalkToBite: พิมพ์ชื่อสถานที่ → geocode แปลงเป็นพิกัดก่อนส่ง AI (manual = trusted)', () => {
    expect(ttbSrc).toContain('maybeGeocodeDeliveryPlace')
    expect(ttbSrc).toContain('geocodeAddress')
    expect(ttbSrc).toContain('extractPlaceQuery')
    expect(ttbSrc).toMatch(/source: 'manual'/)
    expect(ttbSrc).toContain('DELIVERY_INTENT_RE')
  })

  it('aiService: กติกาปุ่มแชร์พิกัด + ห้ามตอบ "ถามทีมงานก่อน" + พิกัดติดไป checkout อัตโนมัติ', () => {
    expect(aiServiceSrc).toContain('📍 แชร์ตำแหน่งปัจจุบันของฉัน')
    expect(aiServiceSrc).toContain('ห้ามตอบว่า "ต้องถามทีมงานก่อน"')
    expect(aiServiceSrc).toContain('ไม่ต้องพาไปหน้า /checkout และไม่ต้องมีสินค้าในตะกร้าก่อน')
    expect(aiServiceSrc).toContain('จะติดไปหน้า /checkout ให้อัตโนมัติ (ไม่ต้องปักหมุดซ้ำ)')
  })

  it('aiDbContext: กติกาส่งฟรีจาก delivery_policy (ตามที่แอดมินตั้ง — ไม่เปิดใช้ = ห้ามสัญญา)', () => {
    expect(aiDbContextSrc).toContain('FREE SHIPPING (ตามที่แอดมินตั้ง — ใช้จริงที่ checkout)')
    expect(aiDbContextSrc).toContain("s.key === 'delivery_policy'")
    expect(aiDbContextSrc).toContain('ยังไม่เปิดใช้โปรส่งฟรี (ห้ามสัญญาส่งฟรีกับลูกค้า)')
  })
})

describe('R216 · หน้า /check-delivery — หน้าเดียวจบ (ไม่ต้องล็อกอิน/ตะกร้า)', () => {
  it('route ลงทะเบียนทั้ง SEO block + main Routes (lazy)', () => {
    expect(appSrc).toContain("path=\"/check-delivery\"")
    expect(appSrc).toContain('CheckDeliveryPage')
    expect(appSrc).toContain('getCheckDeliveryMeta')
  })

  it('หน้าเว็บ: GPS + แผนที่ปักหมุดเอง + ค่าส่งจาก server + ส่งฟรีตาม config + ยืนยัน + CTA เมนู', () => {
    expect(pageSrc).toContain('DeliveryMapPicker')
    expect(pageSrc).toContain('DistanceChecker')
    expect(pageSrc).toContain('getCurrentPosition')
    expect(pageSrc).toContain('usePlatformConfig')
    expect(pageSrc).toContain('config.delivery.freeShippingEnforced')
    expect(pageSrc).toContain('config.delivery.freeShippingThreshold')
    expect(pageSrc).toContain('setLocation')
    expect(pageSrc).toContain('social-location-confirm')
    expect(pageSrc).toContain("navigate('/menu')")
  })

  it('หน้าเว็บ: ลิงก์จากแชท (?s= token) → ยิง confirm ให้ระบบสรุปเข้า Messenger แล้วโชว์ผลบนหน้า', () => {
    expect(pageSrc).toContain('readSocialHandoff()?.h')
    expect(pageSrc).toContain('check-delivery-summary')
    expect(pageSrc).toContain('check-delivery-messenger-sent')
    // ไม่มี PSID ดิบ (F-B3) — ใช้ ?s= token เท่านั้น
    expect(pageSrc).not.toMatch(/psid/i)
  })

  it('Layout: จับ ?s= แบบไม่มี cart ลง handoff (saveSocialHandoffContext) + strip ?s= ทันที (R216fix)', () => {
    expect(layoutSrc).toContain('saveSocialHandoffContext')
    expect(layoutSrc).toMatch(/if \(socialCtx && !searchParams\.has\('cart'\)\)/)
    expect(layoutSrc).toMatch(/searchParams\.delete\('s'\)/)
  })
})
