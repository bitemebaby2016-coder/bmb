// ============================================
// Bite Me Baby — R143: image-gen prompt แยกตามประเภทภาพ + reference_mode + ห้ามโทนพาสเทล
//   · studio = สตูดิโอสมจริง (พื้นขาว #FFFFFF · 45° · 100mm macro) — ไม่มีพาสเทล
//   · menu/promo/festival/studio มี preset แยกกัน (KIND_PRESETS 4 ตัว)
//   · reference_mode auto/ingredients/style + package แทน container
//   · buildStudioPayload รองรับ reference_mode + หมวดแกง/จานร้อน
// ============================================
import { describe, it, expect } from 'vitest'
import { buildStudioPayload } from '@/lib/aiImageStudio'
import imageGenSrc from '../../supabase/functions/image-gen/index.ts?raw'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'
import contentTabSrc from '../components/admin/ContentTab.tsx?raw'
import panelSrc from '../components/admin/ImageStudioPanel.tsx?raw'
import unifiedSrc from '../lib/unifiedImageGeneration.ts?raw'

describe('R143 · prompt แยกตาม 4 ประเภทภาพ', () => {
  it('KIND_PRESETS ครบ 4 ตัว (menu/promo/festival/studio)', () => {
    expect(imageGenSrc).toContain('const KIND_PRESETS')
    expect(imageGenSrc).toContain('menu: menuPrompt')
    expect(imageGenSrc).toContain('promo: promoPrompt')
    expect(imageGenSrc).toContain('festival: festivalPrompt')
    expect(imageGenSrc).toContain('studio: studioPrompt')
  })

  it('studio = สตูดิโอสมจริง (ขาว #FFFFFF · 45° · 100mm macro) — ห้ามพาสเทล', () => {
    expect(imageGenSrc).toContain('พื้นหลังสีขาวล้วน #FFFFFF')
    expect(imageGenSrc).toContain('มุมกล้อง 45 องศา')
    expect(imageGenSrc).toContain('แสงสตูดิโอ 45 องศา')
    expect(imageGenSrc).toContain('100mm macro look, tack-sharp focus')
    expect(imageGenSrc).not.toContain('โทนพาสเทล')
    expect(imageGenSrc).not.toContain('pastel')
  })

  it('menu = 4:3 · promo = กันแต่งส่วนลด · festival = โทนอบอุ่น', () => {
    expect(imageGenSrc).toContain('อัตราส่วนภาพ 4:3 เต็มกรอบ')
    expect(imageGenSrc).toContain('ห้ามเขียนข้อความลดราคา')
    expect(imageGenSrc).toContain('โทนอบอุ่น สนุก ฉลอง')
  })
})

describe('R143 · reference_mode + package แทน container', () => {
  it('มี reference_mode auto/ingredients/style + effectiveReferenceMode', () => {
    expect(imageGenSrc).toContain("export type ReferenceMode = 'auto' | 'ingredients' | 'style'")
    expect(imageGenSrc).toContain('effectiveReferenceMode')
    expect(imageGenSrc).toContain('referenceMode === \'auto\'')
  })

  it('ingredients = คงวัตถุดิบ เปลี่ยนแพกเกจ + ห้ามคงภาชนะ/พื้นหลังเดิม', () => {
    expect(imageGenSrc).toContain('แหล่งวัตถุดิบ/หัวข้ออาหารเท่านั้น')
    expect(imageGenSrc).toContain('ห้ามคงภาชนะ/พื้นหลังจากภาพอ้างอิง')
  })

  it('package มี → ใช้แพกเกจ/ภาชนะเดียว (ไม่ซ้ำกับ container auto)', () => {
    expect(imageGenSrc).toContain('isStudio && packageName')
    expect(imageGenSrc).toContain('แพกเกจ/ภาชนะ: ${packageName}')
  })

  it('buildStudioPayload ส่ง reference_mode ผ่าน', () => {
    const p = buildStudioPayload('แกงคั่วชะอมไข่เป็ด', '', 'กล่อง PP ฝาดำ', '750 ml', 'ingredients')
    expect(p.reference_mode).toBe('ingredients')
    expect(p.package).toBe('กล่อง PP ฝาดำ')
    expect(p.size).toBe('750 ml')
    expect(p.category).toBe('แกง/จานร้อน')
  })
})

describe('R143 · UI ส่ง reference_mode + โชว์พรอมป์ที่ส่งไป', () => {
  it('R200: ImageStudioPanel มีตัวเลือก refmode + prompt details + confirm (ทั้ง 2 หน้าใช้ panel เดียวกัน)', () => {
    expect(marketingSrc).toContain('<ImageStudioPanel')
    expect(contentTabSrc).toContain('<ImageStudioPanel')
    expect(panelSrc).toContain('mk-studio-refmode')
    expect(panelSrc).toContain('mk-studio-refmode-input')
    expect(panelSrc).toContain('mk-prompt-preview-details')
    expect(panelSrc).toContain('mk-gen-confirm')
    expect(panelSrc).toContain('genRefMode')
    // R182: reference_mode + studio payload ย้ายไป unified service เดียว
    expect(unifiedSrc).toContain('reference_mode')
    expect(unifiedSrc).toContain('buildStudioPayload(')
  })
})