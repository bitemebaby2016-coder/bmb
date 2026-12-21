// ============================================
// Bite Me Baby — R219 tests: พิน Google Maps / พิกัดล้วน → ค่าส่งจริงทุกช่องทาง
// (Owner 2026-12-21 "ส่งพินแล้วบอตตอบว่ารอทีมงานวัดระยะ + แต่งโปรเอง + ต่อเนื่องไม่ได้")
// กติกา ZERO-FAKE: parse/ขยายลิงก์ล้ม = null (ห้ามเดาพิกัด) · ค่าส่ง = server RPC เท่านั้น
// ============================================
import { describe, it, expect } from 'vitest'
import {
  extractMapUrls,
  parseMapCoordsFromUrl,
  parseBareCoordsFromText,
  resolveMapPointFromText,
  expandShortMapLink,
  buildDeliveryCheckLines,
} from '../../supabase/functions/_shared/geocodePlace'
import workerSrc from '../../supabase/functions/social-ai-worker/index.ts?raw'
import webhookSrc from '../../supabase/functions/channel-webhook/index.ts?raw'
import ttbSrc from '../components/ai/TalkToBite.tsx?raw'

describe('R219 · parseMapCoordsFromUrl (pure — ไม่ยิงเน็ต)', () => {
  it('/@lat,lng (dropped pin หลังขยายลิงก์ย่อ)', () => {
    expect(parseMapCoordsFromUrl('https://www.google.com/maps/@12.610000,102.100000,15z')).toEqual({ latitude: 12.61, longitude: 102.1 })
  })
  it('?q=lat,lng (ทศนิยม 2 ตำแหน่งที่ Google แชร์บ่อย)', () => {
    expect(parseMapCoordsFromUrl('https://maps.google.com/?q=12.55,102.25')).toEqual({ latitude: 12.55, longitude: 102.25 })
  })
  it('comma เข้ารหัส %2C', () => {
    expect(parseMapCoordsFromUrl('https://www.google.com/maps/place/Foo/@12.5%2C102.1,17z')).toEqual({ latitude: 12.5, longitude: 102.1 })
  })
  it('รูปแบบ !3dlat!4dlng', () => {
    expect(parseMapCoordsFromUrl('https://www.google.com/maps/place/Foo/!3d12.61!4d102.10')).toEqual({ latitude: 12.61, longitude: 102.1 })
  })
  it('ไม่มีพิกัด / 0,0 / ค่าว่าง = null (ห้ามเดา)', () => {
    expect(parseMapCoordsFromUrl('https://www.google.com/maps/place/Bangkok')).toBeNull()
    expect(parseMapCoordsFromUrl('https://www.google.com/maps/@0,0,3z')).toBeNull()
    expect(parseMapCoordsFromUrl('')).toBeNull()
  })
})

describe('R219 · extractMapUrls + parseBareCoordsFromText (pure)', () => {
  it('ดึง URL ทุกตัว + ตัดวรรคตอนท้าย', () => {
    expect(extractMapUrls('ดูนี่ครับ https://maps.app.goo.gl/abcXYZ, แล้วโน่น https://goo.gl/maps/x.')).toEqual([
      'https://maps.app.goo.gl/abcXYZ',
      'https://goo.gl/maps/x',
    ])
  })
  it('พิกัดจาก Messenger location attachment (marker ของ channel-webhook)', () => {
    expect(parseBareCoordsFromText('(พิกัดจาก Messenger: 12.6100,102.1000)')).toEqual({ latitude: 12.61, longitude: 102.1 })
    expect(parseBareCoordsFromText('สั่งข้าวผัดกะเพรา 2 ที่')).toBeNull()
  })
})

describe('R219 · resolveMapPointFromText', () => {
  const noNet = (async () => { throw new Error('network must not be used') }) as unknown as typeof fetch
  it('ลิงก์เต็ม → พิกัดตรง (ไม่ยิงเน็ต)', async () => {
    const p = await resolveMapPointFromText('เช็คค่าส่ง https://www.google.com/maps/@12.610000,102.100000,15z', noNet)
    expect(p?.latitude).toBe(12.61)
    expect(p?.label).toContain('หมุด Google Maps')
  })
  it('ลิงก์ย่อ → ขยายผ่าน fetchFn ที่ฉีดให้ แล้ว parse URL ปลายทาง', async () => {
    let calls = 0
    const fake = (async (u: unknown) => {
      calls++
      expect(String(u)).toBe('https://maps.app.goo.gl/abcXYZ')
      return { url: 'https://www.google.com/maps/@12.610000,102.100000,15z' } as unknown as Response
    }) as unknown as typeof fetch
    const p = await resolveMapPointFromText('พิน https://maps.app.goo.gl/abcXYZ', fake)
    expect(calls).toBe(1)
    expect(p?.longitude).toBe(102.1)
  })
  it('ขยายลิงก์ล้ม = null (ZERO-FAKE — ห้ามเดาพิกัด)', async () => {
    const fail = (async () => { throw new Error('offline') }) as unknown as typeof fetch
    expect(await resolveMapPointFromText('พิน https://maps.app.goo.gl/dead', fail)).toBeNull()
  })
  it('marker พิกัดจาก Messenger attachment → ใช้ได้ทันที', async () => {
    const p = await resolveMapPointFromText('(พิกัดจาก Messenger: 12.6100,102.1000)', noNet)
    expect(p?.latitude).toBe(12.61)
  })
})

describe('R219 · buildDeliveryCheckLines — ค่าส่งจาก server เท่านั้น (ไม่มีไทร์ hardcode)', () => {
  it('พิกัดจากพิน + fee จาก server → บล็อกอ้างค่า server', () => {
    const lines = buildDeliveryCheckLines({
      placeText: null,
      point: { latitude: 12.61, longitude: 102.1, formattedAddress: 'หมุด Google Maps (12.61000, 102.10000)' },
      distanceKm: 2.1,
      deliveryFee: 150,
      feeSource: 'server',
      freeShipping: null,
    })
    const joined = lines.join('\n')
    expect(joined).toContain('พิกัดลูกค้า: หมุด Google Maps')
    expect(joined).toContain('150฿')
    expect(joined).toContain('server คำนวณ')
  })
})

describe('R219 · สัญญาซอร์สโค้ด (worker / webhook / เว็บ)', () => {
  it('worker: ลิงก์แผนที่/พิกัดล้วน → resolveMapPointFromText + ย้อนแชทล่าสุด + กฎห้ามตอบเลี่ยม', () => {
    expect(workerSrc).toContain('resolveMapPointFromText')
    expect(workerSrc).toContain('findRecentThreadMapPoint')
    expect(workerSrc).toContain('ห้ามแต่งเรื่องโปร/เวลาเปิด/รอบส่งเอง')
    expect(workerSrc).toContain('ห้ามบอกว่า "รอทีมงานวัดระยะ"')
  })
  it('webhook: location attachment → ต่อท้าย content เป็นพิกัด (ต่อเนื่องข้ามช่องทาง)', () => {
    expect(webhookSrc).toContain('(พิกัดจาก Messenger: ')
  })
  it('เว็บ: ลิงก์ Maps parse ได้ + ลิงก์ย่อชี้ทางถูก + ยืมพิกัดจาก timeline ข้ามช่องทาง', () => {
    expect(ttbSrc).toContain('parseMapCoordsFromUrl')
    expect(ttbSrc).toContain('parseBareCoordsFromText')
    expect(ttbSrc).toContain('maybeRestorePinFromTimeline')
    expect(ttbSrc).toContain('แบบย่ออ่านพิกัดตรง ๆ จากเบราว์เซอร์ไม่ได้')
  })
  it('expandShortMapLink เป็นฟังก์ชัน server-side (timeout ภายใน)', () => {
    expect(typeof expandShortMapLink).toBe('function')
  })
})
