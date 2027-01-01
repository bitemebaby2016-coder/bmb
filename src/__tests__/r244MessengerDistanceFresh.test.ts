// ============================================
// Bite Me Baby — R244 tests (Owner 2026-12-28)
// "Messenger ไม่อัพเดท/พูดเลขเก่า 1.9 กม. · ไม่มีกติกาส่งฟรี 2 ไทร์ระยะแคบในคำตอบ
//  · ลิงก์เช็คระยะต้องมีป๊อบอัพของมันเอง (ปุ่มเดียว 3A) ห้ามใช้ป๊อบอัพตะกร้ามั่ว"
// ============================================
import { describe, it, expect } from 'vitest'
import { buildDeliveryCheckLines } from '../../supabase/functions/_shared/geocodePlace.ts'

const twoTier = { enforced: true, threshold: 199, thresholdNarrow: 150, radiusKmNarrow: 2.5, radiusKmWide: 3.5, shopRadiusKm: 3.5 }

describe('R244 · DATA ห้ามพูดเลขเก่า (พินเก่าในเธรด ≠ ปัจจุบัน)', () => {
  it('stale thread pin: ไม่มีบรรทัดระยะ/ค่าส่งเป็นปัจจุบัน + ห้ามพูดเลขเก่า', () => {
    const text = buildDeliveryCheckLines({
      placeText: null,
      point: { latitude: 12.598507, longitude: 102.098716, formattedAddress: 'พิกัดเดิมในแชท' },
      distanceKm: 1.9, deliveryFee: 16, feeSource: 'server',
      freeShipping: twoTier, pointAgeMs: 26 * 60000, pointIsStaleThreadPin: true,
    } as never).join('\n')
    expect(text).toContain('ไม่ใช่พิกัดปัจจุบัน')
    expect(text).toContain('ห้ามพูดเลขระยะ/ค่าส่งใด ๆ เป็นปัจจุบัน')
    expect(text).not.toContain('ระยะทางจากร้าน (โดยประมาณ): 1.9')
    expect(text).not.toContain('ค่าจัดส่งตามโซนที่แอดมินตั้ง')
  })
  it('ไม่มีพิกัดสดเลย: ห้ามพูดเลขเก่า 1.9 กม. + กติกาส่งฟรี 2 ไทร์ยังบอกชัด', () => {
    const text = buildDeliveryCheckLines({
      placeText: null, point: null, distanceKm: null, deliveryFee: null,
      feeSource: 'unavailable', freeShipping: twoTier,
    } as never).join('\n')
    expect(text).toContain('ห้ามพูดเลขระยะ/ค่าส่งใด ๆ จากบทสนทนาก่อนหน้า')
    // R251 (Owner 2026-12-31): เลิกฝังเลข "1.9 กม." เฉพาะเคสใน DATA — ใช้กฎทั่วไปแทน
    // + ห้ามโมเดลตอบลอย ๆ ว่า "ระบบยังไม่มีพิกัด"
    expect(text).not.toContain('1.9 กม.')
    expect(text).toContain('ระบบยังไม่มีพิกัด')
    expect(text).toContain('ยังไม่ได้ระบุจุดส่ง')
    expect(text).toContain('150')
    expect(text).toContain('2.5')
    expect(text).toContain('199')
  })
  it('พิกัดสดจากข้อความปัจจุบัน: ระยะ/ค่าส่ง/2 ไทร์ครบเหมือนเดิม', () => {
    const text = buildDeliveryCheckLines({
      placeText: 'หมู่บ้านทดสอบ',
      point: { latitude: 12.61, longitude: 102.1, formattedAddress: 'หมู่บ้านทดสอบ, จันทบุรี' },
      distanceKm: 2.0, deliveryFee: 25, feeSource: 'server', freeShipping: twoTier,
    } as never).join('\n')
    expect(text).toContain('ระยะทางจากร้าน (โดยประมาณ): 2.0 กม.')
    expect(text).toContain('25฿')
    expect(text).toContain('150')
    expect(text).not.toContain('ไม่ใช่พิกัดปัจจุบัน')
  })
})

describe('R244 · worker ไม่ใช้พินเก่าเป็นพิกัดตอบ + ป๊อบอัพเช็กระยะแยกขาด', () => {
  it('worker: staleThreadPin แยกจาก point สด + ส่งธงเข้าบล็อก DATA', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const worker = fs.readFileSync(path.resolve(__dirname, '../../supabase/functions/social-ai-worker/index.ts'), 'utf8')
    expect(worker).toContain('staleThreadPin')
    expect(worker).toContain('pointIsStaleThreadPin: !point && staleThreadPin != null')
    expect(worker).toContain('point: point ?? staleThreadPin')
  })
  it('ป๊อบอัพเช็กระยะ: ปุ่มเดียวไป Talk to Bite + ไม่ปิดถาวร (โชว์ทุกครั้งในแอพแชท)', async () => {
    // R251 (Owner 2026-12-31 "มันควรส่งไปหน้าแชท Talk to Bite เลย โดยขึ้นเตือนแค่ออกไปบราวเซอร์ภายนอก"):
    // ป๊อบอัพเต็มจอ R244 ถูกถอดออกแล้ว — คำเตือนออกแอพใช้แบนเนอร์กลาง (InAppBrowserBanner) ตัวเดียวทุกหน้า
    // และลิงก์จาก Messenger ชี้หน้าแชท /talk-to-bite (ดู r251DeliveryCheckArea.test.ts)
    const fs = await import('node:fs')
    const path = await import('node:path')
    const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../..', rel), 'utf8')
    const page = read('src/pages/CheckDeliveryPage.tsx')
    expect(page).not.toContain('CheckDeliveryExternalPopup')
    expect(page).not.toContain('externalPopupOpen')
    expect(fs.existsSync(path.resolve(__dirname, '../../src/components/delivery/CheckDeliveryExternalPopup.tsx'))).toBe(false)
  })
  it('ป๊อบอัพตะกร้าเดิมไม่ถูกแตะเนื้อหาเช็กระยะ (แยกขาด 2 ระบบ)', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const banner = fs.readFileSync(path.resolve(__dirname, '../components/InAppBrowserBanner.tsx'), 'utf8')
    expect(banner).not.toContain('check-delivery-external')
    expect(banner).toContain('inapp-copy-link')
  })
})
