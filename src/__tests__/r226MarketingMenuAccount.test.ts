// ============================================
// R226 — เจนภาพการตลาด: บัญชีเมนูประกอบ ≤5 (หรือแคตตาล็อกสด) + ปุ่ม ✕ อ่านออกทุกธีมสีภาพ
//   ต่อยอด R225: เลิก "1 เมนู/ภาพ" → ภาพประกอบหลายเมนูได้เฉพาะเมนูในบัญชีที่แอดมินจิ้มจากเว็บ
//   ไม่จิ้ม = เมนูจริงในเว็บปัจจุบันทั้งหมดเป็นบัญชี · studio/menu คงเดี่ยวตามเดิม
// ============================================
import { describe, expect, it } from 'vitest'
import {
  allReferenceUrls,
  allowedMenuLine,
  assembleUserPrompt,
  systemRulesForKind,
  SYSTEM_MENU_LOCK_RULE,
  type GenerationRequest,
} from '@/lib/unifiedImageGeneration'
import efSrc from '../../supabase/functions/image-gen/index.ts?raw'
import panelSrc from '../components/admin/ImageStudioPanel.tsx?raw'
import cssSrc from '../index.css?raw'

function req(over: Partial<GenerationRequest> = {}): GenerationRequest {
  return { purpose: 'promotion_campaign', subject: 'โปรส่งฟรี', promoCondition: 'ส่งฟรี', generateCount: 1, ...over }
}

describe('R226 — บัญชีเมนูที่อนุญาต (pure)', () => {
  it('allReferenceUrls: หลายใบก่อน + ใบหลัก กันซ้ำ ตัดว่าง จำกัด 5', () => {
    expect(allReferenceUrls(req({ referenceImageUrls: ['a', 'b', 'a', ''], referenceImageUrl: 'c' }))).toEqual(['a', 'b', 'c'])
    expect(allReferenceUrls(req({ referenceImageUrls: ['1', '2', '3', '4', '5', '6'] }))).toHaveLength(5)
    expect(allReferenceUrls(req())).toEqual([])
  })

  it('allowedMenuLine: promo/festival/เว็บ มีบรรทัดบัญชี · studio/menu ว่าง', () => {
    expect(allowedMenuLine(req({ allowedMenuNames: ['ยำหมูยอ', 'ข้าวผัด'] }), 'promo')).toContain('บัญชีเมนูที่อนุญาต')
    expect(allowedMenuLine(req({ allowedMenuNames: ['ยำหมูยอ'] }), 'festival')).toContain('ยำหมูยอ')
    expect(allowedMenuLine(req({ allowedMenuNames: ['ยำหมูยอ'] }), 'promo')).toContain('ภาพประกอบหลายเมนูได้เฉพาะจากบัญชีนี้')
    expect(allowedMenuLine(req({ allowedMenuNames: ['ยำหมูยอ'] }), 'studio')).toBe('')
    expect(allowedMenuLine(req({ allowedMenuNames: ['ยำหมูยอ'] }), 'menu')).toBe('')
    expect(allowedMenuLine(req(), 'promo')).toBe('')
    expect(allowedMenuLine(req({ referenceImageUrls: ['https://x/a.png'] }), 'promo')).toContain('เฉพาะเมนูจากรูปประกอบที่แนบ')
  })

  it('prompt: บัญชี + รูปประกอบหลายใบเข้า prompt จริง · system มีกฎบัญชี', () => {
    const p = assembleUserPrompt(req({
      allowedMenuNames: ['ยำหมูยอ', 'บิงซูมะม่วง'],
      referenceImageUrls: ['https://x/a.png', 'https://x/b.png'],
    }))
    expect(p).toContain('บัญชีเมนูที่อนุญาตให้ปรากฏในภาพ')
    expect(p).toContain('ยำหมูยอ, บิงซูมะม่วง')
    expect(p).toContain('ใช้รูปประกอบที่แนบ 2 รูปเป็นต้นแบบอาหาร')
    // R250 (supersede): MENU_LOCK ของงานการตลาด = เฉพาะเมื่อมีบัญชีเมนู (ไม่จิ้ม = ไม่มีกฎลอย)
    expect(systemRulesForKind('promo', undefined, true)).toContain(SYSTEM_MENU_LOCK_RULE)
    expect(systemRulesForKind('promo')).not.toContain(SYSTEM_MENU_LOCK_RULE)
    expect(SYSTEM_MENU_LOCK_RULE).toContain('only dishes from the allowed menu list')
    expect(SYSTEM_MENU_LOCK_RULE).toContain('ภาพประกอบหลายเมนูได้เฉพาะเมนูในบัญชีที่ระบุเท่านั้น')
  })

  it('prompt เดิมใบเดียวยังอยู่ (backward compat)', () => {
    const p = assembleUserPrompt(req({ referenceImageUrl: 'https://x/a.png' }))
    expect(p).toContain('ใช้รูปที่แนบเป็นรูปอาหารต้นแบบหลัก')
    expect(p).toContain('ห้ามเพิ่มจานหรืออาหารอื่นในภาพ')
  })
})

describe('R226 — EF image-gen: หลายรูป + บัญชี (mirror)', () => {
  it('mirror SYSTEM_MENU_LOCK_RULE ทุกตัวอักษร + รับ array + pass หลายรูปก่อนรูปเดียว', () => {
    expect(efSrc).toContain(SYSTEM_MENU_LOCK_RULE)
    expect(efSrc).toContain('reference_image_urls')
    expect(efSrc).toContain('allowed_menu_names')
    expect(efSrc).toContain("'with-refs', 'with-ref', 'text-only'")
    expect(efSrc).toContain("usedPass === 'with-refs'")
  })
})

describe('R226 — UI ขั้น ②: จิ้ม ≤5 toggle + ไม่จิ้ม = แคตตาล็อกสด', () => {
  it('pickedRefs toggle สูงสุด 5 + สรุปบัญชี + ส่งเข้า request', () => {
    expect(panelSrc).toContain('pickedRefs')
    expect(panelSrc).toContain('MAX_POST_IMAGES')
    expect(panelSrc).toContain('data-testid="mk-picked-refs-summary"')
    expect(panelSrc).toContain('referenceImageUrls: pickedRefs.length > 0')
    expect(panelSrc).toContain('allowedMenuNames: allowedMenuNamesNow()')
    // R249: ไม่จิ้ม = ไม่ระบุบัญชี (เลิกส่งรายชื่อเมนูทั้งแคตตาล็อกเข้าพรอมป์)
    expect(panelSrc).toContain('ยังไม่จิ้ม — ไม่ระบุบัญชีเมนู')
    expect(panelSrc).not.toContain('ใช้แคตตาล็อกสด')
    // กดซ้ำเอาออกได้ (ไม่ disabled เพราะอยู่ในชุดแล้ว)
    expect(panelSrc).not.toContain('disabled={noImage || inSet || full}')
  })
})

describe('R226 — ปุ่ม ✕ (.flad-close) อ่านออกบนทุกธีมสีภาพ', () => {
  it('พื้นทึบเข้ม + ขอบขาว + เงา ทุกธีม (ไม่พึ่งสีธีมเว็บ)', () => {
    const base = cssSrc.match(/\.flad-close\s*\{[^}]*\}/)?.[0] ?? ''
    expect(base).toContain('background: rgba(28, 25, 23, 0.82)')
    expect(base).toContain('border: 2px solid rgba(255, 255, 255, 0.95)')
    expect(base).toContain('color: #FFFFFF')
    expect(base).toContain('box-shadow:')
    expect(base).not.toContain('rgba(28, 25, 23, 0.10)')
  })

  it('dark/graphite ใช้พื้นทึบชุดเดียวกัน (ไม่กลับไปโปร่งจมภาพ)', () => {
    const dark = cssSrc.match(/html\[data-theme='dark'\] \.flad-close, html\[data-theme='graphite'\] \.flad-close \{[^}]*\}/)?.[0] ?? ''
    expect(dark).toContain('background: rgba(28, 25, 23, 0.82)')
    expect(dark).not.toContain('rgba(255, 255, 255, 0.16)')
  })
})
