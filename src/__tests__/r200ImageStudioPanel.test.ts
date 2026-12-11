// ============================================
// Bite Me Baby — R200 ImageStudioPanel (รวม UI เจนภาพ 2 สำเนาเป็นตัวเดียว เรียงขั้น ①-⑤)
//   เดิม AdminMarketing + ContentTab มีฟอร์มเจนภาพซ้ำกัน และฟิลด์ Studio extra โผล่ 2 จุดต่อหน้า
//   ใหม่: คอมโพเน็นต์เดียว ImageStudioPanel — engine/payload ไม่เปลี่ยน (unifiedImageGeneration เดิม)
// ============================================
import { describe, it, expect } from 'vitest'
import panelSrc from '../components/admin/ImageStudioPanel.tsx?raw'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'
import contentTabSrc from '../components/admin/ContentTab.tsx?raw'

const count = (src: string, needle: string) => src.split(needle).length - 1

describe('R200 — ImageStudioPanel เป็นแหล่ง UI เจนภาพเดียวทั้ง 2 หน้า', () => {
  it('ทั้ง AdminMarketing และ ContentTab render <ImageStudioPanel (ไม่มีฟอร์มเจนภาพซ้ำในหน้าแล้ว)', () => {
    expect(marketingSrc).toContain('<ImageStudioPanel')
    expect(contentTabSrc).toContain('<ImageStudioPanel')
    expect(marketingSrc).not.toContain('data-testid="mk-generate-image"')
    expect(contentTabSrc).not.toContain('data-testid="mk-generate-image"')
    expect(panelSrc).toContain('data-testid="mk-generate-image"')
  })

  it('(ก) ฟิลด์ Studio extra prompt โผล่ครั้งเดียวใน panel (แก้บั๊กซ้ำ 2 จุดของเดิม)', () => {
    expect(count(panelSrc, 'data-testid="mk-studio-extra-prompt"')).toBe(1)
    expect(count(panelSrc, 'data-testid="mk-studio-extra-input"')).toBe(1)
    expect(marketingSrc).not.toContain('mk-studio-extra-prompt')
    expect(contentTabSrc).not.toContain('mk-studio-extra-prompt')
  })

  it('(ข) ลำดับขั้น ①→⑤ ใน DOM: ประเภท → ต้นแบบ → รายละเอียด → ฉาก/ขนาด → พรอมป์', () => {
    const i1 = panelSrc.indexOf('data-testid="mk-step-1-purpose"')
    const i2 = panelSrc.indexOf('data-testid="mk-step-2-reference"')
    const i3 = panelSrc.indexOf('data-testid="mk-step-3-details"')
    const i4 = panelSrc.indexOf('data-testid="mk-step-4-scene"')
    const i5 = panelSrc.indexOf('data-testid="mk-step-5-prompt"')
    expect(i1).toBeGreaterThan(-1)
    expect(i1).toBeLessThan(i2)
    expect(i2).toBeLessThan(i3)
    expect(i3).toBeLessThan(i4)
    expect(i4).toBeLessThan(i5)
    // ปุ่มเจนอยู่หลังพรีวิวพรอมป์ในขั้น ⑤
    expect(panelSrc.indexOf('data-testid="mk-generate-image"')).toBeGreaterThan(i5)
  })

  it('(ค) "ตำแหน่งวาง" บอกชัดว่าเป็นแค่คำบอก AI + ที่เปิดใช้จริง (Floating Ad / ป๊อปอัปโปร) และมีปุ่มลัด', () => {
    expect(panelSrc).toContain('จะใช้ภาพนี้ที่ไหน (บอก AI ให้จัดภาพ — ยังไม่เปิดใช้ตำแหน่งนี้)')
    expect(panelSrc).toContain('data-testid="mk-floating-placement-help"')
    expect(panelSrc).toContain('เปิดใช้จริงที่แท็บรายงาน&ตั้งค่า > โฆษณาลอย (Floating Ad)')
    expect(panelSrc).toContain('data-testid="mk-go-floating-ad"')
    // menu_banner: บอกตรง ๆ ว่าเว็บยังไม่มีตำแหน่งนี้แยก
    expect(panelSrc).toContain('เว็บยังไม่มีตำแหน่งแบนเนอร์เมนูแยก')
    expect(panelSrc).toContain('data-testid="mk-floating-placement"')
  })

  it('(ง) โหมดตัดพื้นหลังโชว์โน้ตขนาดจริง 1024×1024 โปร่งใสเสมอ + สัดส่วนโชว์ px จริงทุกตัวเลือก', () => {
    expect(panelSrc).toContain('data-testid="mk-studio-size-note"')
    expect(panelSrc).toContain('1024×1024 พื้นโปร่งใสเสมอ')
    expect(panelSrc).toContain("ASPECT_SIZE_PX['1:1']")
    expect(panelSrc).toContain("ASPECT_SIZE_PX['4:5']")
    expect(panelSrc).toContain("ASPECT_SIZE_PX['9:16']")
  })

  it('วิดีโอไม่รวมในฟอร์มภาพ แต่ขั้น ① มีการ์ดทางลัดไป panel วิดีโอเดิม (ทั้ง 2 หน้า)', () => {
    expect(panelSrc).toContain('data-testid="mk-go-video"')
    expect(marketingSrc).toContain('onGoVideo=')
    expect(contentTabSrc).toContain('onGoVideo=')
    expect(contentTabSrc).toContain('inner=measurement')
  })

  it('กันลบไฟล์ต้นทางแคตตาล็อก: ลบรูปออกจากชุดต้องเช็ก catalog ก่อนลบไฟล์จริง (พฤติกรรมปลอดภัยจาก ContentTab เดิม)', () => {
    expect(panelSrc).toContain('catalog.some((p) => p.image_url === url)')
    expect(panelSrc).toContain('รูปเมนูจะยังคงอยู่ในฐานข้อมูล — ไม่ลบไฟล์ต้นทาง')
  })

  it('โหมดเลือกภาพจากอัลบั้มต่างกันตามหน้าเดิม: AdminMarketing=toggle (ค่าเริ่มต้น) · ContentTab=replace + เตือน gen-only', () => {
    expect(panelSrc).toContain("albumPickMode ?? 'toggle'")
    expect(contentTabSrc).toContain('albumPickMode="replace"')
    expect(contentTabSrc).toContain('showGenOnlyWarning')
    expect(marketingSrc).not.toContain('albumPickMode="replace"')
  })
})
