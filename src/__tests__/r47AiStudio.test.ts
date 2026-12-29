// ============================================
// Bite Me Baby — R47 AI Studio (Owner 2026-11-01)
//   ① ยกเลิกกฎห้ามเจนภาพอาหาร · รูปเมนูตัวอย่าง = ต้นแบบไดคัท
//   ② ข้อความโปรโมตบนภาพ = ตรงรายละเอียดเนื้อหาโพสต์
//   ③ ยุบสองเซคชั่นสตูดิโอเป็นใบเดียว
//   ④ เจนซ้อนหลายภาพ + ปุ่มลบจริง (ลบไฟล์จากคลัง)
//   ⑤ ลายน้ำ = โลโก้แบรนด์จริง + มาสคอตอัตโนมัติ + จำค่าไว้ใช้ทุกภาพ
// ============================================
import { describe, it, expect } from 'vitest'
import { autoMascotForKind } from '@/pages/admin/AdminMarketing'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'
import panelSrc from '../components/admin/ImageStudioPanel.tsx?raw'
import unifiedSrc from '../lib/unifiedImageGeneration.ts?raw'
import studioSrc from '../lib/aiImageStudio.ts?raw'
// R246: คีย์ประเภทภาพ (food_photo:photo / :cutout) ย้ายไป registry เดียว
import typesSrc from '../lib/marketingCreativeTypes.ts?raw'
import imageGenSrc from '../../supabase/functions/image-gen/index.ts?raw'

describe('R47 — ยกเลิกกฎห้ามเจนภาพอาหาร + ข้อความโปรโมตตรงเนื้อหาโพสต์', () => {
  it('UI เสนอภาพเมนู/อาหาร + ไม่บล็อก return + EF prompt ใช้รูปต้นแบบ/ข้อความตามรายละเอียด', () => {
    // R182: 4 kinds → 5 creative purposes (menu/studio/promo/festival ยังครบผ่าน PURPOSE_TO_KIND)
    // R200: UI เลือกประเภทเป็นการ์ดขั้น ① ใน ImageStudioPanel (แทน select เดิม)
    // testid การ์ดมาจาก template `mk-purpose-${key}` — ตรวจ template + คีย์การ์ดอาหารทั้งสองโหมด
    expect(panelSrc).toContain("data-testid={`mk-purpose-${c.key.replace(':', '-')}`}")
    // R246: คีย์การ์ดอาหาร 2 โหมดอยู่ใน registry เดียว (panel อ่านจาก MARKETING_IMAGE_TYPES)
    expect(typesSrc).toContain("key: 'food_photo:photo'")
    expect(typesSrc).toContain("key: 'food_photo:cutout'")
    expect(panelSrc).toContain('const PURPOSE_CARDS = MARKETING_IMAGE_TYPES')
    expect(panelSrc).toContain('data-testid="mk-step-1-purpose"')
    expect(panelSrc).toContain("(effectiveKind === 'studio' || effectiveKind === 'menu')")
    // R226: panel ใช้บัญชีเมนูประกอบ (เดิม "เป็นเมนูต้นแบบ")
    expect(panelSrc).toContain('บัญชีเมนูประกอบ')
    // EF presets: เมนูใช้ภาพต้นแบบ · promo/festival เขียนอักษรตาม note ที่ให้มา (ไม่ใช่ "ไม่มีตัวอักษร")
    expect(imageGenSrc).toContain('ภาพเมนูตัวอย่างแนบมาให้ใช้เป็นต้นแบบไดคัท')
    expect(imageGenSrc).toContain('ข้อความโปรโมตบนภาพต้องตรงกับรายละเอียดส่วนลดนี้เป๊ะ')
    expect(imageGenSrc).toContain('ห้ามเขียนข้อความลดราคา/เปอร์เซ็นต์/คูปอง/โค้ดส่วนลด ใด ๆ บนภาพ')
    expect(imageGenSrc).not.toContain('ไม่มีตัวอักษรยาว')
    expect(imageGenSrc).not.toContain('พื้นที่ว่างสำหรับข้อความ')
  })
})

describe('R47 — ยุบสองเซคชั่นเป็นใบเดียว + เจนซ้อน + ลบจริง', () => {
  it('PostForm ยุบเข้าใบเดียวกับเครื่องมือภาพ (mk-studio-merged) + strip มีปุ่ม ✕ ลบไฟล์จริง', () => {
    expect(marketingSrc).toContain('data-testid="mk-studio-merged"')
    expect(marketingSrc).toContain('สองเซคชั่นของหน้าเอไอสตูดิโอ ยุบรวมกัน')
    // R55 (Owner): ห้ามเลือกภาพเจนใช้แทนอัตโนมัติ — ไม่ append เข้าชุด (ต้องกด "ใช้ เองจากอัลบั้ม)
    expect(marketingSrc).not.toContain('setImages((prev) => [...prev, wmUrl])')
    // R182: QA gate ย้ายไป unified service (ยังบังคับทุกภาพก่อนโชว์)
    expect(unifiedSrc).toContain('checkGenQuality(wmUrl, kind)')
    expect(panelSrc).toContain('data-testid={`mk-img-del-${i}`}')
    expect(panelSrc).toContain(".from('bmb-images').remove([path])")
    expect(panelSrc).toContain('ลบรูปออกจากชุดภาพ + ลบไฟล์จริงจากคลังภาพแล้ว')
    // ลบต้นฉบับหลังอัปรูปลายน้ำ (เหลือเฉพาะรูปที่มีลายน้ำในอัลบั้ม) — ผ่าน helper removeGeneratedByUrl
    expect(unifiedSrc).toContain('removeGeneratedByUrl(base')
  })
})

describe('R47 — ลายน้ำโลโก้จริง + มาสคอตอัตโนมัติ + จำค่า', () => {
  it('applyBrandWatermark ใช้ Logo_Sticker_Circle + mascot จาก Admin Override + เลือกตาม kind + จำ localStorage', () => {
    // applyBrandWatermark ย้ายไปแหล่งเดียว src/lib/aiImageStudio.ts
    expect(studioSrc).toContain("fetchBitmap('/Logo_Sticker_Circle.webp')")
    expect(studioSrc).toContain('getOverrideUrl(mascotKey)')
    expect(studioSrc).toContain('compressGeneratedToWeb')
    expect(studioSrc).toContain("'Bite Me Baby'")
    expect(studioSrc).toContain("mascotChoice === 'none'")
    expect(studioSrc).toContain("key: 'none'")
    // UI เรียก applyBrandWatermark + จำค่าใน localStorage
    // R182: watermark call ย้ายไป unified service (ลายน้ำยังบังคับทุกภาพ)
    expect(unifiedSrc).toContain('applyBrandWatermark(baseUrl, kind, wmMascot, request.wmPosition, {')
    // R200: ตัวเลือกมาสคอตลายน้ำ + การจำค่า ย้ายไป ImageStudioPanel
    expect(panelSrc).toContain("localStorage.getItem('bmb:wm-mascot') || 'auto'")
    expect(panelSrc).toContain("localStorage.setItem('bmb:wm-mascot', v)")
    expect(panelSrc).toContain('data-testid="mk-wm-mascot"')
    // ป้ายมาสคอตตัด (R47 — ทุกภาพเจน) ออกแล้ว
    expect(panelSrc).not.toContain('มาสคอตลายน้ำ (R47 — ทุกภาพเจน)')
  })

  it('autoMascotForKind: menu/studio→menu · festival→award · อื่น ๆ →recommend', () => {
    expect(autoMascotForKind('menu')).toBe('menu')
    expect(autoMascotForKind('studio')).toBe('menu')
    expect(autoMascotForKind('festival')).toBe('award')
    expect(autoMascotForKind('promo')).toBe('recommend')
  })
})