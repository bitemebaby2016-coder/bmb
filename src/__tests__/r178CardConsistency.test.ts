// ============================================
// R178 — Food-card อยู่ทรงเท่ากัน (แก้อาการ "แสดงไม่เท่ากัน")
// ล็อกคอมโพเนนต์การ์ดอาหารให้มีสัดส่วนรูปเดียวกัน (4/3) และ CTA ชิดล่าง
// โดยไม่ต้องแก้ markup — ตรวจผ่าน CSS contract (index.css?raw)
// ดู: HomeProductCard (.home-card) · ShowcaseCard (.drink-card/.snack-card)
//     FoodMenuCard (.fmc-card) · TheaterCards (.theater-hero/.theater-rec-card)
// ============================================
import { describe, expect, it } from 'vitest'
import cssSrc from '../index.css?raw'

/** ดึงบล็อกกฎ CSS แรกที่ตรงกับ selector (รองรับ selector หลายตัวคั่นด้วย ,) */
function ruleFor(selector: string): string | null {
  // หา "selector {" แล้วแคปถึงวงเล็บปิดถัดไป (ง่าย ๆ กันความซับซ้อน)
  const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{[^}]*\\}')
  const m = cssSrc.match(re)
  return m ? m[0] : null
}

describe('R178 · การ์ดอาหารทุกใบใช้สัดส่วนรูป 4/3 เดียวกัน', () => {
  it('การ์ดแนะนำ (.theater-rec-media) เปลี่ยนจาก 16/9 → 4/3 แล้ว', () => {
    const rule = ruleFor('.theater-rec-media')
    expect(rule).not.toBeNull()
    expect(rule).toMatch(/aspect-ratio:\s*4\s*\/\s*3/)
    expect(rule).not.toMatch(/aspect-ratio:\s*16\s*\/\s*9/)
  })

  it('การ์ดหน้าแรก/หน้าเมนู/เธียเตอร์ ใช้ 4/3 ทั้งหมด', () => {
    // แต่ละอันอาจอยู่ในกฎร่วมกัน (เช่น .drink-card-media, .snack-card-media { … })
    // จึงตรวจว่า selector ปรากฏในบล็อกที่มี aspect-ratio 4/3
    const expect43 = (selector: string) => {
      const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\s\\S]{0,400}?aspect-ratio:\\s*4\\s*\\/\\s*3')
      expect(cssSrc).toMatch(re)
    }
    expect43('.home-card-media')
    expect43('.drink-card-media')
    expect43('.snack-card-media')
    expect43('.fmc-img-wrap')
    expect43('.theater-hero-media')
    expect43('.theater-rec-media')
  })

  it('ไม่มีการ์ดอาหารใดเหลือ aspect-ratio 16/9 (เหลือเฉพาะ .lazy-video ที่ตั้งใจเป็น 16/9)', () => {
    const cardMedia16x9 = cssSrc.match(/\.(home-card-media|drink-card-media|snack-card-media|fmc-img-wrap|theater-hero-media|theater-rec-media)[^{]*\{[^}]*aspect-ratio:\s*16\s*\/\s*9/)
    expect(cardMedia16x9).toBeNull()
  })
})

describe('R178 · CTA ชิดล่าง + การ์ดสูงเท่ากันในแถว (ไม่ขึ้นกับความยาวเนื้อหา)', () => {
  it('/menu grid: .fmc-card สูงเต็มแถว + ปุ่มชิดล่าง', () => {
    expect(ruleFor('.fmc-card')).toMatch(/height:\s*100%/)
    const bottom = cssSrc.match(/\.fmc-card\s*>\s*div:last-child\s*\{[^}]*margin-top:\s*auto/)
    expect(bottom).not.toBeNull()
  })

  it('ShowcaseCard: CTA wrapper ชิดล่าง (drink/snack — กฎร่วมกัน)', () => {
    // CSS รวมสองตัวเดียวกัน: `.drink-card-body > div:last-child, .snack-card-body > div:last-child { … }`
    const combined = cssSrc.match(/\.drink-card-body\s*>\s*div:last-child\s*,\s*\.snack-card-body\s*>\s*div:last-child\s*\{[^}]*margin-top:\s*auto/)
    expect(combined).not.toBeNull()
  })

  it('สงวนช่องคำอธิบาย 1 บรรทัดในการ์ดหน้าแรก (กันความสูงขยับเมื่อเนื้อหาสั้น/ยาว)', () => {
    expect(ruleFor('.home-card-body > p')).toMatch(/min-height:\s*1\.4em/)
  })
})