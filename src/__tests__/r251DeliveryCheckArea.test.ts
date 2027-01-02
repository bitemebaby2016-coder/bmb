// ============================================
// Bite Me Baby — R251 tests (Owner 2026-12-31)
// "ในเว็บร้านค้าตั้งอยู่ที่ไหน ทำไมแก้แล้วแก้อีก ที่โลเกชั่นร้านอยู่ที่ไหนไม่รู้
//  ลูกค้าเช็คทีนึง ห่างไป สองสามร้อยโลล่าสุดหกร้อยกว่าโล"
// "ในเฟซ หลังจากแก้ 1.9 ที่จำค้างตอบตลอด หลังจากนั้นกลายเป็นระบบยังไม่มีพิกัด
//  กดตามลิ้งไปเช็คเองก็เน่า มันควรส่งไปหน้าแชท Talk to Bite เลย โดยขึ้นเตือนแค่ออกไปบราวเซอร์ภายนอก"
// 4 ข้อตัดสิน Owner: (1) ร้านอยู่จันทบุรี 12.615659,102.098063 ถูกแล้ว
//   (2) รัศมียอมรับผลค้นหาที่อยู่ = ครอบจันทบุรี / อย่างต่ำ 30 กม. รอบร้าน (default 60 · ตั้งได้ที่ศูนย์ขนส่ง)
//   (3) พินในเธรดเกิน 5 นาที = ตีเป็นเก่า (≤5 นาที = ใช้เป็นพิกัดปัจจุบันได้)
//   (4) kitchen_location = แหล่งเดียว (branch เป็นสาขา แยกกันอยู่แล้ว)
// ============================================
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  buildNominatimUrl,
  buildViewboxFromCenter as workerViewbox,
  geocodePlaceTh,
  isPointWithinAcceptRadius as workerWithin,
  buildDeliveryCheckLines,
  buildDeliveryFooterLink,
  GEOCODE_ACCEPT_KM_DEFAULT,
} from '../../supabase/functions/_shared/geocodePlace.ts'
import {
  buildViewboxFromCenter as webViewbox,
  buildBoundsParam,
  isWithinAcceptRadius as webWithin,
} from '../lib/geoBounds'

const SHOP = { latitude: 12.615659, longitude: 102.098063 }
const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8')

describe('R251 · geocode ต้องอยู่ในเขตร้าน (กันพิกัดข้ามจังหวัด 200–600 กม.)', () => {
  it('worker: buildNominatimUrl มีพิกัดร้าน → กรอบค้นหารอบร้าน + bounded=1', () => {
    const url = buildNominatimUrl('หมู่บ้านสวน', { shop: SHOP, acceptKm: 60 })
    expect(url).toContain('countrycodes=th')
    expect(url).toContain('bounded=1')
    expect(url).toContain('viewbox=' + workerViewbox(SHOP, 60))
    // ไม่มีพิกัดร้าน = พฤติกรรมเดิม (bounded=0) — backward compatible
    expect(buildNominatimUrl('หมู่บ้านสวน')).toContain('bounded=0')
  })

  it('ระยะจากร้านเกินรัศมียอมรับ = ไม่ใช้ (worker + เว็บ สูตรเดียวกัน)', () => {
    const lampang = { latitude: 18.2571, longitude: 99.4717 } // "หมู่บ้านสวน" → 687.5 กม. (วัดจริง)
    const chanthaburiSchool = { latitude: 12.6119, longitude: 102.1099 } // โรงเรียนอนุบาลจันทบุรี ~1.4 กม.
    expect(workerWithin(SHOP, lampang, 60)).toBe(false)
    expect(webWithin(SHOP, lampang, 60)).toBe(false)
    expect(workerWithin(SHOP, chanthaburiSchool, 60)).toBe(true)
    expect(webWithin(SHOP, chanthaburiSchool, 60)).toBe(true)
    // 30 กม. (ขั้นต่ำที่ Owner กำหนด) — ในเมืองผ่าน · ลำปางไม่ผ่าน
    expect(webWithin(SHOP, chanthaburiSchool, 30)).toBe(true)
  })

  it('geocodePlaceTh: ผลค้นหานอกเขตร้าน = null (ไม่คืนพิกัดให้ระบบคิดระยะ/ค่าส่ง)', async () => {
    const okFetch = (() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve([{ lat: '12.6119', lon: '102.1099', display_name: 'โรงเรียนอนุบาลจันทบุรี' }]),
    })) as unknown as typeof fetch
    const farFetch = (() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve([{ lat: '18.2571', lon: '99.4717', display_name: 'บ้านสวน ลำปาง' }]),
    })) as unknown as typeof fetch
    const near = await geocodePlaceTh('โรงเรียนอนุบาลจันทบุรี', okFetch, { shop: SHOP, acceptKm: 60 })
    expect(near?.latitude).toBeCloseTo(12.6119, 4)
    const far = await geocodePlaceTh('หมู่บ้านสวน', farFetch, { shop: SHOP, acceptKm: 60 })
    expect(far).toBeNull()
  })

  it('mirror: viewbox เว็บ = worker (สูตรเดียวกันทุกตัวอักษร)', () => {
    expect(webViewbox(SHOP, 60)).toBe(workerViewbox(SHOP, 60))
    expect(webViewbox(SHOP, 30)).toBe(workerViewbox(SHOP, 30))
    expect(GEOCODE_ACCEPT_KM_DEFAULT).toBe(60)
  })

  it('เว็บ: google geocode ใส่ bounds รอบร้าน + ตรวจขอบเขตก่อนคืนค่า', () => {
    const src = read('src/lib/googleMaps.ts')
    expect(src).toContain('buildBoundsParam(shop, acceptKm)')
    expect(src).toContain('isWithinAcceptRadius(shop, { latitude: hit.lat, longitude: hit.lng }, acceptKm)')
    expect(src).toContain('viewbox=${buildViewboxFromCenter(shop, acceptKm)}&bounded=1')
    expect(buildBoundsParam(SHOP, 60)).toMatch(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?\|-?\d+(\.\d+)?,-?\d+(\.\d+)?$/)
  })

  it('ทุกจุดที่ค้นหาชื่อสถานที่ส่งพิกัดร้าน + รัศมียอมรับจาก config', () => {
    const ttb = read('src/components/ai/TalkToBite.tsx')
    const picker = read('src/components/delivery/DeliveryMapPicker.tsx')
    const worker = read('supabase/functions/social-ai-worker/index.ts')
    expect(ttb).toContain('{ shop: cfg.kitchen, acceptKm: cfg.delivery.geocodeAcceptKm }')
    expect(picker).toContain('{ shop: cfg.kitchen, acceptKm: cfg.delivery.geocodeAcceptKm }')
    expect(worker).toContain('geocodePlaceTh(placeQuery, fetch, {')
    expect(worker).toContain('acceptKm: geocodeAcceptKm ?? GEOCODE_ACCEPT_KM_DEFAULT')
    expect(worker).toContain('geocode_accept_km')
  })
})

describe('R251 · พิกัดร้านแหล่งเดียว = business_settings.kitchen_location', () => {
  it('platformConfig มี kitchen + geocodeAcceptKm และ bootstrap hydrate จาก DB', () => {
    const cfg = read('src/config/platformConfig.ts')
    const boot = read('src/lib/platformConfigBootstrap.ts')
    expect(cfg).toContain('kitchen: { latitude: number; longitude: number }')
    expect(cfg).toContain('geocodeAcceptKm: number')
    expect(cfg).toContain('kitchen: { latitude: KITCHEN_LAT, longitude: KITCHEN_LNG }')
    expect(boot).toContain('settings?.kitchen_location')
    expect(boot).toContain('geocode_accept_km')
    expect(boot).toContain('identity.kitchen = overrides.kitchen')
  })

  it('การคิดระยะ/ค่าส่ง/แผนที่ ใช้ platformConfig.kitchen (ไม่ใช่ค่าคงที่ตอน build)', () => {
    expect(read('src/components/delivery/DistanceChecker.tsx')).toContain('const kitchen = config.kitchen')
    expect(read('src/pages/CheckoutPage.tsx')).toContain('platformConfig.kitchen.latitude')
    expect(read('src/lib/locationQuote.ts')).toContain('getKitchenPoint()')
    expect(read('src/lib/aiService.ts')).toContain('getKitchenPoint()')
    expect(read('src/components/ai/BiteMascot.tsx')).toContain('const { delivery, kitchen } = usePlatformConfig()')
    expect(read('src/components/home/FloatingCart.tsx')).toContain('const { delivery, kitchen } = usePlatformConfig()')
    expect(read('src/pages/admin/AdminPos.tsx')).toContain('kitchenCfg.latitude')
    expect(read('src/components/delivery/DeliveryMapPicker.tsx')).toContain('getKitchenPoint()')
    expect(read('src/config/kitchenPoint.ts')).toContain('usePlatformConfigStore.getState().config.kitchen')
  })

  it('แอดมินตั้งพิกัดร้าน + รัศมียอมรับได้จากหน้าจอ (ไม่ต้องแก้ JSON ดิบ)', () => {
    const panel = read('src/components/admin/ShopLocationPanel.tsx')
    expect(panel).toContain("setBusinessSetting('kitchen_location'")
    expect(panel).toContain('hydratePlatformConfigFromServer()')
    expect(panel).toContain('data-testid="shop-location-save"')
    expect(read('src/pages/admin/StoreFrontSettingsPage.tsx')).toContain('<ShopLocationPanel />')
    const dp = read('src/components/admin/DeliveryPolicyPanel.tsx')
    expect(dp).toContain('geocode_accept_km: policy.geocodeAcceptKm')
    expect(dp).toContain('data-testid="geocode-accept-km"')
  })
})

describe('R251 · Messenger: พินสด ≤5 นาทีใช้ได้ · เก่าเกิน 5 นาที = ห้ามพูดเลข · ลิงก์ไปหน้าแชท', () => {
  it('worker: พินในเธรด ≤ 5 นาที = พิกัดปัจจุบัน / เกิน = stale', () => {
    const worker = read('supabase/functions/social-ai-worker/index.ts')
    expect(worker).toContain('const THREAD_PIN_FRESH_MS = 5 * 60_000')
    expect(worker).toContain('if (found.ageMs <= THREAD_PIN_FRESH_MS) {')
    expect(worker).toContain('pointIsFreshThreadPin: freshThreadPin')
  })

  it('DATA: พินสด ≤5 นาที ใช้ตอบได้ · ไม่มีจุดส่ง = ห้ามตอบ "ระบบยังไม่มีพิกัด" ลอย ๆ', () => {
    const fresh = buildDeliveryCheckLines({
      placeText: null,
      point: { latitude: 12.61, longitude: 102.1, formattedAddress: 'หมุด Google Maps (12.61000, 102.10000)' },
      distanceKm: 1.2, deliveryFee: 16, feeSource: 'server', freeShipping: null,
      pointIsFreshThreadPin: true,
    } as never).join('\n')
    expect(fresh).toContain('ระยะทางจากร้าน (โดยประมาณ): 1.2 กม.')
    expect(fresh).toContain('ไม่เกิน 5 นาที')
    expect(fresh).not.toContain('ไม่ใช่พิกัดปัจจุบัน')

    const none = buildDeliveryCheckLines({
      placeText: null, point: null, distanceKm: null, deliveryFee: null,
      feeSource: 'unavailable', freeShipping: null,
    } as never).join('\n')
    expect(none).toContain('ยังไม่ได้ระบุจุดส่ง')
    expect(none).toContain('ห้ามตอบสั้น ๆ ว่า "ระบบยังไม่มีพิกัด"')
    expect(none).toContain('ลิงก์แชทท้ายข้อความ')
  })

  it('ลิงก์ท้ายข้อความ = /talk-to-bite?s=<token> (ไม่ใช่ /check-delivery) + popup เดิมถูกถอด', () => {
    const footer = buildDeliveryFooterLink('https://biteme-baby.com', 'tok-r251-12345678')
    expect(footer).toContain('https://biteme-baby.com/talk-to-bite?s=tok-r251-12345678')
    expect(footer).not.toContain('/check-delivery')
    // R252 (Owner 2027-01-01): เหลือบรรทัดเดียว (ตัดบรรทัดสั่งอาหารออก) + มี chat=check ให้เปิดเข้าแชททันที
    expect(footer.split('\n')).toHaveLength(1)
    expect(footer).toContain('&chat=check')
    expect(footer.length).toBeLessThan(160)
    const page = read('src/pages/CheckDeliveryPage.tsx')
    expect(page).not.toContain('CheckDeliveryExternalPopup')
    // คำเตือนออกแอพภายนอกยังเป็นแบนเนอร์กลางตัวเดิม (ไม่แตะเนื้อหา)
    const banner = read('src/components/InAppBrowserBanner.tsx')
    expect(banner).toContain('กำลังออกสู่แอพภายนอก')
    expect(banner).toContain('data-testid="inapp-copy-link"')
  })

  it('ไม่มีตัวเลขระยะ/ค่าส่งตายตัวในไฟล์ helper (ทุกค่าจาก config/ผู้เรียก)', () => {
    const src = read('supabase/functions/_shared/geocodePlace.ts')
    expect(src).not.toMatch(/\b(2\.5|3\.5|10)\s*กม\b/)
    expect(src).not.toMatch(/\b(25|45|199)\s*฿/)
  })
})
