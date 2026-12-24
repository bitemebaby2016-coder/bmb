// ============================================
// R225 — เจนภาพการตลาด: ล็อกเมนู + ลายน้ำ/มาสคอต ไม่ทับเนื้อหา
//   ต้นเหตุ (วิเคราะห์โค้ดจริง 2026-12-24): promo/festival ไม่มีกฎ "1 ชิ้น/เฉพาะเมนูที่ระบุ"
//   + วัตถุดิบที่สกัดถูกตัดทิ้งนอก studio/menu + with-ref ตก text-only เงียบ
//   + pill ลายน้ำ 0.13×ด้านสั้น (~60%) ทับ CTA · มาสคอตผูกขนาด pill
// ============================================
import { describe, expect, it } from 'vitest'
import { shouldAutoExtract } from '@/lib/imageIngredients'
import studioSrc from '@/lib/aiImageStudio.ts?raw'
import unifiedSrc from '@/lib/unifiedImageGeneration.ts?raw'
import panelSrc from '../components/admin/ImageStudioPanel.tsx?raw'

describe('R225 — ล็อกเมนู promo/festival', () => {
  it('system rules ทุก kind (ยกเว้น studio) มี SYSTEM_MENU_LOCK_RULE', () => {
    expect(unifiedSrc).toContain('SYSTEM_MENU_LOCK_RULE')
    // R226: กฎเปลี่ยนเป็นบัญชีที่อนุญาต (หลายเมนูได้เฉพาะในบัญชี)
    expect(unifiedSrc).toContain('only dishes from the allowed menu list specified in the prompt, no invented food')
  })

  it('prompt promo/festival ที่มีรูปอ้างอิง: ห้ามเพิ่มจานอื่น + ใช้วัตถุดิบที่สกัด', () => {
    expect(unifiedSrc).toContain('ห้ามเพิ่มจานหรืออาหารอื่นในภาพ')
    expect(unifiedSrc).toContain('วัตถุดิบจากรูปต้นแบบ:')
  })

  it('shouldAutoExtract: promo/festival มีรูป = true · style/ไม่มีรูป = false', () => {
    expect(shouldAutoExtract('promo', 'auto', 'https://x/a.jpg')).toBe(true)
    expect(shouldAutoExtract('festival', 'auto', 'https://x/a.jpg')).toBe(true)
    expect(shouldAutoExtract('promo', 'style', 'https://x/a.jpg')).toBe(false)
    expect(shouldAutoExtract('promo', 'auto', undefined)).toBe(false)
  })
})

describe('R225 — ลายน้ำเล็กลง + มาสคอตขนาดอิสระ + เว้นโซน CTA', () => {
  it('pill 0.085 (เดิม 0.13) + โปร่งใส 0.72 (เดิม 0.88)', () => {
    expect(studioSrc).toContain('minSide * 0.085')
    expect(studioSrc).not.toContain('minSide * 0.13')
    expect(studioSrc).toContain('globalAlpha = 0.72')
  })

  it('มาสคอตคิดจากขนาดภาพจริง + สวิตช์ขนาด + clamp ในกรอบ', () => {
    expect(studioSrc).toContain("options.mascotSize === 'small'")
    expect(studioSrc).toContain('minSide * sizeRatio')
    expect(studioSrc).toContain('w * 0.35')
    expect(studioSrc).toContain('WM_MASCOT_SIZES')
  })

  it('เว้นโซน CTA ล่างเมื่อมีปุ่ม/overlay', () => {
    expect(studioSrc).toContain('avoidBottomCtaZone')
    expect(studioSrc).toContain('h * 0.14')
    expect(unifiedSrc).toContain('avoidBottomCtaZone: !!(request.promoCTA')
  })
})

describe('R225 — UI: ขนาดมาสคอต + เตือนรูปอ้างอิงไม่ถูกใช้แบบ block', () => {
  it('มีช่องเลือกขนาดมาสคอตลายน้ำ (จำ localStorage)', () => {
    expect(panelSrc).toContain('data-testid="mk-wm-mascot-size"')
    expect(panelSrc).toContain("localStorage.getItem('bmb:wm-mascot-size')")
    expect(panelSrc).toContain('wmMascotSize,')
  })

  it('warning block mk-gen-ref-ignored เมื่อ referenceIgnored', () => {
    expect(panelSrc).toContain('data-testid="mk-gen-ref-ignored"')
    expect(panelSrc).toContain('genStatus.referenceIgnored')
    expect(panelSrc).toContain('referenceIgnored: result.referenceIgnored')
  })

  it('กล่องวัตถุดิบเปิดทุก kind (ไม่ผูก studio/menu เท่านั้น)', () => {
    expect(panelSrc).toContain("{genRefMode !== 'style' && (")
    expect(panelSrc).not.toContain("{(effectiveKind === 'studio' || effectiveKind === 'menu') && genRefMode !== 'style' && (")
  })
})
