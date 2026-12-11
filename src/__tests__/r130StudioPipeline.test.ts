// ============================================
// Bite Me Baby — IMG Studio Pipeline (2026-11-28)
//   · buildStudioPayload จับคู่หมวด/คอนเทนเนอร์/texture ตามชื่อเมนู
//   · applyBrandWatermark: mascot='none' = ไม่มีลายน้ำเลย (คืนภาพเดิม)
//   · EF image-gen: system rules (Geometry Lock/#FFFFFF/macro) + BEN2 + ห้ามตีความเป็นร้านขนมหวาน
//   · UI: กล่องพรอมป์เสริมเฉพาะ studio + สถานะลบพื้นหลัง
// ============================================
import { describe, it, expect } from 'vitest'
import { buildStudioPayload, applyBrandWatermark, STUDIO_PAD_SIZE, ALPHA_WEBP_QUALITY } from '@/lib/aiImageStudio'
import imageGenSrc from '../../supabase/functions/image-gen/index.ts?raw'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'
import contentTabSrc from '../components/admin/ContentTab.tsx?raw'
import panelSrc from '../components/admin/ImageStudioPanel.tsx?raw'
import unifiedSrc from '../lib/unifiedImageGeneration.ts?raw'

describe('IMG — buildStudioPayload จับคู่หมวดอาหารอัตโนมัติ', () => {
  it('ของทอด → crispy/golden + จานกระเบื้อง', () => {
    const p = buildStudioPayload('ไก่ทอดกรอบ', '')
    expect(p.menu_name).toBe('ไก่ทอดกรอบ')
    expect(p.category).toBe('ของทอด')
    expect(p.container_type).toContain('ตะกร้า')
    expect(p.texture_keywords.join(' ')).toMatch(/crispy/i)
  })
  it('เครื่องดื่มเย็น → frosty/condensation + แก้วใส', () => {
    const p = buildStudioPayload('ชาไทยเย็น', '')
    expect(p.category).toBe('เครื่องดื่มเย็น')
    expect(p.container_type).toContain('แก้ว')
    expect(p.texture_keywords.join(' ')).toMatch(/frosty|condensation/i)
  })
  it('เบเกอรี่ → flaky/buttery', () => {
    const p = buildStudioPayload('ครัวซองต์เนย', '')
    expect(p.category).toBe('เบเกอรี่')
    expect(p.texture_keywords.join(' ')).toMatch(/flaky|buttery/i)
  })
  it('สลัด → fresh/crisp + ชาม', () => {
    const p = buildStudioPayload('สลัดผักใหม่', '')
    expect(p.category).toBe('สลัด')
    expect(p.texture_keywords.join(' ')).toMatch(/fresh|crisp/i)
  })
  it('ข้าวหน้า → fluffy rice + จานร้อน', () => {
    const p = buildStudioPayload('ข้าวผัดกะปิ', '')
    expect(p.category).toBe('ข้าวหน้าต่างๆ')
    expect(p.texture_keywords.join(' ')).toMatch(/rice/i)
  })
  it('ไม่รู้จัก → ทั่วไป + จานเดี่ยว (ไม่ตีความเป็นร้านขนมหวาน)', () => {
    const p = buildStudioPayload('เมนูพิเศษ', '')
    expect(p.category).toBe('ทั่วไป')
    expect(p.container_type).toContain('จาน')
    expect(p.texture_keywords.length).toBeGreaterThan(0)
  })
  it('R143: แกงคั่วชะอมไข่เป็ด → แกง/จานร้อน + curry/omelet', () => {
    const p = buildStudioPayload('แกงคั่วชะอมไข่เป็ด', '')
    expect(p.category).toBe('แกง/จานร้อน')
    expect(p.container_type).toContain('ชาม')
    expect(p.texture_keywords.join(' ')).toMatch(/curry|omelet/i)
    expect(p.reference_mode).toBe('auto')
  })
  it('IMG (Owner 2026-11-28): กำหนดแพกเกจ + ขนาดที่บรรจุเองได้', () => {
    const p = buildStudioPayload('ปีกไก่ทอด', '', 'กล่อง 6 ชิ้น', '500 กรัม')
    expect(p.package).toBe('กล่อง 6 ชิ้น')
    expect(p.size).toBe('500 กรัม')
    // เว้นว่าง = ไม่ระบุ (ยังจับคู่หมวด/คอนเทนเนอร์อัตโนมัติเหมือนเดิม)
    const q = buildStudioPayload('ปีกไก่ทอด', '')
    expect(q.package).toBe('')
    expect(q.size).toBe('')
    expect(q.category).toBe('ของทอด')
  })
})

describe('IMG — applyBrandWatermark: mascot=none = ไม่มีลายน้ำ', () => {
  it('คืนภาพเดิมเมื่อ mascotChoice=none (ไม่วาดโลโก้/ข้อความ)', async () => {
    const src = 'https://x.supabase.co/storage/v1/object/public/bmb-images/ai-generated/studio/a.webp'
    const out = await applyBrandWatermark(src, 'studio', 'none')
    expect(out).toBe(src)
  })
})

describe('IMG — EF image-gen system rules + BEN2 + ห้ามร้านขนมหวาน', () => {
  it('มี กฎเหล็ก Geometry Lock / #FFFFFF / 100mm macro / ห้ามตีความเป็นร้านขนมหวาน', () => {
    expect(imageGenSrc).toContain('100mm macro look, tack-sharp focus')
    expect(imageGenSrc).toContain('#FFFFFF')
    expect(imageGenSrc).toContain('Geometry Lock')
    expect(imageGenSrc).toContain('ห้ามตีความว่า Bite Me Baby เป็นร้านขนมหวาน')
    expect(imageGenSrc).toContain('ห้ามเจน/วาด/ติดโลโก้')
    expect(imageGenSrc).toContain("role: 'system'")
  })
  it('มี BEN2 removeBackground + fallback manual + bg_removed', () => {
    expect(imageGenSrc).toContain('BEN2_ENDPOINT')
    expect(imageGenSrc).toContain('removeBackgroundBEN2')
    expect(imageGenSrc).toContain("fallback = 'manual'")
    expect(imageGenSrc).toContain('bg_removed')
  })
  it('ไม่คงคำว่า "ร้านของหวาน" ใน presets แล้ว', () => {
    expect(imageGenSrc).not.toContain('ร้านของหวาน')
  })
  it('รับ JSON payload fields (menu_name/category/container_type/texture_keywords)', () => {
    expect(imageGenSrc).toContain('menu_name')
    expect(imageGenSrc).toContain('container_type')
    expect(imageGenSrc).toContain('texture_keywords')
  })
  it('IMG (Owner 2026-11-28): EF รับ package + size และใส่ใน payloadBits', () => {
    expect(imageGenSrc).toContain('package?: string; size?: string')
    expect(imageGenSrc).toContain('แพกเกจ: ${packageName}')
    expect(imageGenSrc).toContain('ขนาดที่บรรจุ: ${size}')
  })
  it('IMG (Owner 2026-11-29): studio — package แทน container + กฎหนึ่งสินค้า/หนึ่งชุด + reference=สไตล์', () => {
    // A: package ไปแทน container (เหลือคำสั่งเดียว)
    expect(imageGenSrc).toContain('isStudio && packageName')
    expect(imageGenSrc).toContain('แพกเกจ/ภาชนะ: ${packageName}')
    // B: กฎหนึ่งสินค้า/หนึ่งชุด
    expect(imageGenSrc).toContain('singleProductRule')
    expect(imageGenSrc).toContain('single serving, no duplicate, no second package')
    // C: ภาพต้นแบบ = สไตล์เท่านั้น ไม่คงสินค้าเดิม
    expect(imageGenSrc).toContain('ไม่ต้องคงสินค้าเดิม')
  })
  it('R143: ห้ามโทนพาสเทลใน studio + มี reference_mode/ingredients', () => {
    expect(imageGenSrc).not.toContain('โทนพาสเทล')
    expect(imageGenSrc).not.toContain('pastel')
    expect(imageGenSrc).toContain('reference_mode')
    expect(imageGenSrc).toContain('effectiveReferenceMode')
    expect(imageGenSrc).toContain('ingredients')
    expect(imageGenSrc).toContain('ห้ามคงภาชนะ/พื้นหลังจากภาพอ้างอิง')
  })
})

describe('IMG — UI กล่องพรอมป์เสริมเฉพาะ studio + สถานะ', () => {
  it('R200: ImageStudioPanel มีกล่อง studio-only + ใช้ unified service (ทั้ง 2 หน้า render panel ตัวเดียวกัน)', () => {
    expect(marketingSrc).toContain('<ImageStudioPanel')
    expect(contentTabSrc).toContain('<ImageStudioPanel')
    expect(panelSrc).toContain('mk-studio-extra-prompt')
    expect(panelSrc).toContain("effectiveKind === 'studio'")
    expect(panelSrc).toContain('invokeImageGeneration')
    expect(panelSrc).toContain('generatePromptPreview')
    // R182: post-processing canonical อยู่ที่ unifiedImageGeneration.ts เดียว
    expect(unifiedSrc).toContain('buildStudioPayload')
    expect(unifiedSrc).toContain('finalizeStudioImage')
  })
  it('IMG (Owner 2026-11-28): UI มีช่องแพกเกจ + ขนาดที่บรรจุ (studio-only) ใน ImageStudioPanel', () => {
    expect(panelSrc).toContain('mk-studio-package-size')
    expect(panelSrc).toContain('mk-studio-package-input')
    expect(panelSrc).toContain('mk-studio-size-input')
  })
  it('คงค่ามาตรฐาน 1024 + webp 0.85', () => {
    expect(STUDIO_PAD_SIZE).toBe(1024)
    expect(ALPHA_WEBP_QUALITY).toBe(0.85)
  })
})