// R228: พิกัดสดใหม่ทุกครั้งที่ถาม/เปลี่ยนที่ ห้ามล็อกตาย — จำหลายที่เลือกใช้ได้ (Owner 2026-12-25)
import { describe, it, expect } from 'vitest'
import { upsertSavedPlace, isSavablePlace, MAX_SAVED_PLACES, type SavedPlace } from '@/store/locationBook'
import { buildDeliveryAnswerText } from '@/lib/locationQuote'
import { buildDeliveryCheckLines } from '../../supabase/functions/_shared/geocodePlace.ts'
import locStoreSrc from '../store/locationStore.ts?raw'
import ttbSrc from '../components/ai/TalkToBite.tsx?raw'
import aiDbCtxSrc from '../lib/aiDbContext.ts?raw'
import checkPageSrc from '../pages/CheckDeliveryPage.tsx?raw'
import workerSrc from '../../supabase/functions/social-ai-worker/index.ts?raw'
import confirmSrc from '../../supabase/functions/social-location-confirm/index.ts?raw'
import geocodeSrc from '../../supabase/functions/_shared/geocodePlace.ts?raw'

const base = { latitude: 12.61, longitude: 102.1 }

describe('R228 book', () => {
  it('บันทึกเฉพาะ trusted (gps/manual)', () => {
    expect(isSavablePlace({ ...base, provenance: 'gps' })).toBe(true)
    expect(isSavablePlace({ ...base, source: 'manual' })).toBe(true)
    expect(isSavablePlace({ ...base, provenance: 'ip' })).toBe(false)
    expect(isSavablePlace({ latitude: 0, longitude: 0, provenance: 'gps' })).toBe(false)
    expect(isSavablePlace(null)).toBe(false)
  })
  it('พิกัดเดียวกัน = อัปเดตแถวเดิม ไม่ลบที่อื่น', () => {
    let list: SavedPlace[] = []
    list = upsertSavedPlace(list, { ...base, addressDetail: 'บ้าน', source: 'manual' } as never, 1000)
    list = upsertSavedPlace(list, { latitude: 12.5985, longitude: 102.0987, addressDetail: 'ที่ทำงาน', source: 'gps' } as never, 1001)
    expect(list).toHaveLength(2)
    list = upsertSavedPlace(list, { ...base, addressDetail: 'บ้าน (ซอยเดิม)', source: 'saved', provenance: 'manual' } as never, 1002)
    expect(list).toHaveLength(2)
    expect(list.some((p) => p.addressDetail.includes('ซอยเดิม'))).toBe(true)
  })
  it('เกิน MAX ตัดท้ายสุด', () => {
    let list: SavedPlace[] = []
    for (let i = 0; i < MAX_SAVED_PLACES + 3; i++) {
      list = upsertSavedPlace(list, { latitude: 12 + i * 0.01, longitude: 102 + i * 0.01, addressDetail: 'จุด ' + i, source: 'gps' } as never, i)
    }
    expect(list.length).toBeLessThanOrEqual(MAX_SAVED_PLACES)
  })
})

describe('R228 answer', () => {
  it('ระยะ+ค่าส่ง server + บอกอายุพิกัด', () => {
    const now = Date.now()
    const fresh = buildDeliveryAnswerText({ point: { latitude: 12.598507, longitude: 102.098716 }, capturedAt: now, now, fee: 16, feeSource: 'server' })
    expect(fresh).toContain('1.9 กม.')
    expect(fresh).toContain('16฿')
    expect(fresh).toContain('พิกัดสดจากเครื่องคุณเมื่อครู่ครับ')
    const old = buildDeliveryAnswerText({ point: { latitude: 12.598507, longitude: 102.098716 }, capturedAt: now - 26 * 60000, now, fee: 16, feeSource: 'server' })
    expect(old).toContain('26 นาทีที่แล้ว')
  })

describe('R228 web', () => {
  it('GPS maximumAge 0 + enableHighAccuracy ทั้งสองหน้า', () => {
    expect(ttbSrc).toContain('maximumAge: 0')
    expect(checkPageSrc).toContain('maximumAge: 0')
    expect(checkPageSrc).toContain('enableHighAccuracy: true')
  })
  it('พิมพ์ที่ใหม่ทับพิกัดเดิม (ไม่มี early-return)', () => {
    expect(ttbSrc).not.toContain('if (hasTrustedPointNow()) return')
  })
  it('ได้พิกัด = ตอบสด + จำลงหนังสือ · ที่จำเลือกใช้/ลบรายจุดได้', () => {
    expect(ttbSrc).toContain('answerFreshPoint')
    expect(ttbSrc).toContain('rememberPlace(useLocationStore.getState().location)')
    expect(checkPageSrc).toContain('rememberPlace(useLocationStore.getState().location)')
    expect(ttbSrc).toContain('ttb-saved-places')
    // R243 supersedes: ตัววนใน dropdown เปลี่ยนชื่อเป็น pl (เดิม p) — ลบรายจุดยังอยู่ครบ
    expect(ttbSrc).toContain('removeSavedPlace(pl.id)')
    expect(ttbSrc).toContain('data-testid="ttb-saved-places"')
    expect(ttbSrc).toContain('SavedPlacesDropdown')
  })
  it('capturedAt persist + QUOTE อยู่หน้าสุด', () => {
    expect(locStoreSrc).toContain('CAPTURED_AT_KEY')
    expect(aiDbCtxSrc).toContain('let text = deliveryBlock')
  })
})

describe('R228 messenger', () => {
  it('worker เช็คอายุพิน 24 ชม. + ส่ง pointAgeMs', () => {
    expect(workerSrc).toContain('THREAD_PIN_MAX_AGE_MS')
    expect(workerSrc).toContain('ageMs > THREAD_PIN_MAX_AGE_MS')
    expect(workerSrc).toContain('pointAgeMs: threadPinAgeMs')
  })
  it('DATA ไม่มีพิกัดสด = ห้ามพูดเลขเก่า', () => {
    const text = buildDeliveryCheckLines({ placeText: null, point: null, distanceKm: null, deliveryFee: null, feeSource: 'unavailable', freeShipping: null }).join('\n')
    expect(text).toContain('ห้ามพูดเลขระยะ/ค่าส่งใด ๆ จากบทสนทนาก่อนหน้าเด็ดขาด')
    expect(geocodeSrc).toContain('pointAgeMs')
  })
  it('พินเก่าในเธรด = บอกอายุชัด', () => {
    const text = buildDeliveryCheckLines({
      placeText: null,
      point: { latitude: 12.598507, longitude: 102.098716, formattedAddress: 'หมุด Google Maps (12.59851, 102.09872)' },
      distanceKm: 1.9, deliveryFee: 16, feeSource: 'server',
      freeShipping: { enforced: true, threshold: 199, thresholdNarrow: 150, radiusKmNarrow: 2.5, radiusKmWide: 3.5, shopRadiusKm: 3.5 },
      pointAgeMs: 26 * 60000,
    } as never).join('\n')
    expect(text).toContain('26 นาทีที่แล้ว')
    expect(text).toContain('ไม่ใช่พิกัดปัจจุบัน')
  })
  it('confirm เขียนพิกัดกลับเธรดเป็นแถวปิดงาน', () => {
    expect(confirmSrc).toContain("status: 'SUCCEEDED'")
    expect(confirmSrc).toContain('พิกัดจาก Messenger:')
  })
})

  it('fee ไม่ได้จาก server = ไม่เสนอตัวเลข', () => {
    const t = buildDeliveryAnswerText({ point: { latitude: 12.6, longitude: 102.1 }, fee: null, feeSource: 'error' })
    expect(t).toContain('ยังคำนวณค่าส่งจากเซิร์ฟเวอร์ไม่ได้')
    expect(t).not.toMatch(/\d+฿/)
  })
})
