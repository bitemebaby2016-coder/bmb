// ============================================
// Bite Me Baby — R202 ช่องลิงก์รูปแบนเนอร์ในฟอร์มสร้างโค้ดโปร วาง URL ได้
//   Owner (ไลฟ์จริง): ช่อง "ลิงก์รูปแบนเนอร์" ในฟอร์มโปร (แท็บตั้งค่า R201) วางลิงก์ไม่ได้
//   ต้นเหตุ: input มี readOnly ติดไว้ทั้งที่มี onChange — ปลดล็อกให้วาง URL/พิมพ์เองได้
//   + พรีวิวรูปจากลิงก์ที่วาง (promo-banner-preview) เช็คว่าลิงก์ใช้ได้ก่อนบันทึก
// ============================================
import { describe, it, expect } from 'vitest'
import promotionsTabSrc from '../components/admin/PromotionsTab.tsx?raw'

describe('R202 — ช่องลิงก์รูปแบนเนอร์วาง URL ได้ (ไม่มี readOnly)', () => {
  it('input promo-banner-image-url ไม่มี readOnly และ placeholder บอกให้วาง URL ได้เลย', () => {
    const at = promotionsTabSrc.indexOf('data-testid="promo-banner-image-url"')
    expect(at).toBeGreaterThan(-1)
    // ตัว <input> เองต้องไม่มี prop readOnly (คำว่า readOnly ในคอมเมนต์อธิบายไม่นับ)
    const inputTag = promotionsTabSrc.slice(promotionsTabSrc.lastIndexOf('<input', at), promotionsTabSrc.indexOf('/>', at))
    expect(inputTag).not.toContain('readOnly')
    expect(promotionsTabSrc).toContain('placeholder="ลิงก์รูปแบนเนอร์ (วาง URL รูปที่นี่ได้เลย)"')
    expect(promotionsTabSrc).toContain('onChange={(e) => setForm({ ...form, banner_image: e.target.value })}')
  })

  it('มีพรีวิวรูปแบนเนอร์จากลิงก์ที่วาง (เห็นทันทีว่าลิงก์ใช้ได้)', () => {
    expect(promotionsTabSrc).toContain('data-testid="promo-banner-preview"')
    expect(promotionsTabSrc).toContain('<img src={form.banner_image} alt="ตัวอย่างรูปแบนเนอร์"')
    expect(promotionsTabSrc).toContain('{form.banner_image && (')
  })

  it('ค่าที่วางถูกบันทึกจริงผ่าน validatePromotionForm + upsertPromotion ชุดเดิม', () => {
    expect(promotionsTabSrc).toContain('banner_image: v.banner_image || null')
    expect(promotionsTabSrc).toContain('const saved = await upsertPromotion(row)')
  })
})
