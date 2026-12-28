// ============================================
// Bite Me Baby — R243 tests (Owner 2026-12-28)
// "ไรเดอร์ถ่ายรูป+พิกัดส่งงานได้ · พิกัด POD เป็นที่จำหลัก (2B) · ทุกผู้ใช้รวมเป็นข้อมูลลูกค้าเดียวด้วยเบอร์/ชื่อ
//  · หลายตำแหน่งต่อคนเดียว = ดรอปดาวน์ · ครั้งหน้าจำมาเติมอัตโนมัติทั้ง POS/เว็บ/แชท"
// ============================================
import { describe, it, expect } from 'vitest'
import { toSavedPlaceOptions, sourceBadge } from '@/components/delivery/SavedPlacesDropdown'
import type { DeliveryPlaceRow } from '@/lib/deliveryPlaceBook'

const row = (over: Partial<DeliveryPlaceRow>): DeliveryPlaceRow => ({
  id: 'x', phone_normalized: '0812345678', customer_name: 'สมหญิง', address_text: 'บ้าน 1',
  latitude: 12.6, longitude: 102.1, source: 'rider_pod', last_order_number: 'BMB-1',
  use_count: 1, last_seen_at: '2026-12-28T00:00:00Z', ...over,
})

describe('R243 · ดรอปดาวน์ที่จำ (POD ขึ้นก่อน · หลายที่ใต้เบอร์เดียว)', () => {
  it('toSavedPlaceOptions: rider_pod ได้ป้ายหลัก + id ไม่ชนข้ามแหล่ง', () => {
    const opts = toSavedPlaceOptions([
      row({ id: 'pod1', source: 'rider_pod', address_text: 'บ้านลูกค้า (POD)' }),
      row({ id: 'co1', source: 'customer_checkout', address_text: 'ที่ทำงาน' }),
    ])
    expect(opts[0].badge).toContain('ไรเดอร์ส่งถึง')
    expect(opts[0].id).toBe('srv:pod1')
    expect(opts[1].id).toBe('srv:co1')
    expect(sourceBadge('rider_pod')).toContain('ไรเดอร์')
    expect(sourceBadge('pos_home')).toBe('จาก POS')
  })
  it('ไม่มีที่อยู่ข้อความ = ป้ายพิกัด · ไม่มีพิกัด = ชื่อลูกค้า/ป้ายกลาง (ไม่แต่งที่อยู่)', () => {
    const a = toSavedPlaceOptions([row({ address_text: null })])[0]
    expect(a.label).toContain('12.6000')
    const b = toSavedPlaceOptions([row({ address_text: '  ', latitude: null, longitude: null, customer_name: null })])[0]
    expect(b.label).toContain('ที่จำไว้')
    expect(b.latitude).toBeNull()
  })
})

describe('R243 · วงจร POD → หนังสือเบอร์ → เติมอัตโนมัติ (source contracts)', () => {
  it('migration 262: trigger จำพิกัด POD อัตโนมัติเมื่อ delivered (2B เป็นหลัก)', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const mig = fs.readFileSync(path.resolve(__dirname, '../../supabase/migrations/262_delivery_place_book_r229.sql'), 'utf8')
    expect(mig).toContain('trg_delivery_place_capture')
    expect(mig).toContain("p_source := 'rider_pod'")
    expect(mig).toContain('pod_latitude')
    expect(mig).toContain('record_delivery_place')
  })
  it('POS + Checkout + TalkToBite ใช้ดรอปดาวน์ชุดเดียว + checkout บันทึก customer_checkout', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../..', rel), 'utf8')
    const pos = read('src/pages/admin/AdminPos.tsx')
    const co = read('src/pages/CheckoutPage.tsx')
    const ttb = read('src/components/ai/TalkToBite.tsx')
    const dd = read('src/components/delivery/SavedPlacesDropdown.tsx')
    expect(dd).toContain('rider_pod')
    expect(pos).toContain('SavedPlacesDropdown')
    expect(pos).toContain('toSavedPlaceOptions(savedPlaces)')
    expect(pos).toContain("testId=\"pos-saved-places\"")
    expect(co).toContain('lookupDeliveryPlacesByPhone(phone)')
    expect(co).toContain("source: 'customer_checkout'")
    expect(co).toContain('testId="checkout-saved-places"')
    expect(ttb).toContain('lookupDeliveryPlacesByPhone(phone)')
    expect(ttb).toContain('SavedPlacesDropdown')
    expect(ttb).toContain('data-testid="ttb-saved-places"')
  })
  it('Checkout เติมอัตโนมัติเฉพาะเมื่อยังไม่มีพิกัดในรอบนี้ (ไม่ทับหมุดที่ปักเอง)', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const co = fs.readFileSync(path.resolve(__dirname, '../pages/CheckoutPage.tsx'), 'utf8')
    expect(co).toContain('if (hasCurrent) return a')
    expect(co).toContain("setSavedPlacePick(`srv:${latest.id}`)")
  })
})
