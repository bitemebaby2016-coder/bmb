// ============================================
// R182 — Unified Image Generation (Marketing Creative Unification)
// §4.1 5 creative purposes → kind mapping · §5 prompt governance (7 components)
// §7 default 1 image · promo discount guard (ห้าม AI เรียกส่วนลดเอง)
// ============================================
import { describe, expect, it } from 'vitest'
import {
  assemblePrompt,
  buildUserPrompt,
  generatePromptPreview,
  invokeImageGeneration,
  PURPOSE_TO_KIND,
  PURPOSE_LABELS,
  PURPOSE_DESCRIPTIONS,
  type CreativePurpose,
  type GenerationRequest,
} from '@/lib/unifiedImageGeneration'
import { AI_ALBUM_KINDS } from '@/lib/aiImageStudio'

const ALL_PURPOSES: CreativePurpose[] = [
  'menu_product_studio',
  'food_marketing_creative',
  'promotion_campaign',
  'festival_event',
  'web_floating_creative',
]

function req(over: Partial<GenerationRequest> = {}): GenerationRequest {
  return {
    purpose: 'menu_product_studio',
    subject: 'บิงซูมะม่วง',
    menuName: 'บิงซูมะม่วง',
    generateCount: 1,
    ...over,
  }
}

describe('R182 · 5 creative purposes map to existing kinds (§4.1 — no new engines)', () => {
  it('maps every approved purpose onto the existing kind registry', () => {
    expect(Object.keys(PURPOSE_TO_KIND).sort()).toEqual([...ALL_PURPOSES].sort())
    for (const p of ALL_PURPOSES) {
      expect(AI_ALBUM_KINDS).toContain(PURPOSE_TO_KIND[p])
    }
    expect(PURPOSE_TO_KIND.menu_product_studio).toBe('menu')
    expect(PURPOSE_TO_KIND.food_marketing_creative).toBe('studio')
    expect(PURPOSE_TO_KIND.promotion_campaign).toBe('promo')
    expect(PURPOSE_TO_KIND.festival_event).toBe('festival')
    expect(PURPOSE_TO_KIND.web_floating_creative).toBe('promo')
  })

  it('has Thai labels + descriptions for every purpose (no missing entry)', () => {
    for (const p of ALL_PURPOSES) {
      expect(PURPOSE_LABELS[p].length).toBeGreaterThan(0)
      expect(PURPOSE_DESCRIPTIONS[p].length).toBeGreaterThan(0)
    }
  })
})

describe('R182 · prompt assembly parity with image-gen server builders (§5)', () => {
  it('menu_product_studio = menu kind prompt (45°, 4:3, full-frame)', () => {
    const p = buildUserPrompt(req())
    expect(p).toContain('45 องศา')
    expect(p).toContain('4:3')
    expect(p).toContain('สไตล์ภาพถ่ายสมจริง')
  })

  it('food_marketing_creative = studio prompt (white #FFFFFF + single-product lock)', () => {
    const p = buildUserPrompt(req({ purpose: 'food_marketing_creative' }))
    expect(p).toContain('#FFFFFF')
    expect(p).toContain('ห้ามสินค้าซ้ำ')
  })

  it('promo without discount note → forbid discount text (never invent offers)', () => {
    const p = buildUserPrompt(req({ purpose: 'promotion_campaign', customNote: 'โทนส้มสดใส' }))
    expect(p).toContain('ห้ามเขียนข้อความลดราคา')
  })

  it('promo with discount note → exact discount text demanded', () => {
    const p = buildUserPrompt(req({ purpose: 'promotion_campaign', customNote: 'ลด 20% โค้ด BMB20' }))
    expect(p).toContain('ตรงกับรายละเอียดส่วนลดนี้เป๊ะ')
  })

  it('festival_event = festival prompt', () => {
    const p = buildUserPrompt(req({ purpose: 'festival_event' }))
    expect(p).toContain('เทศกาล')
  })

  it('web_floating_creative = promo banner prompt', () => {
    const p = buildUserPrompt(req({ purpose: 'web_floating_creative' }))
    expect(p).toContain('ป้ายโปรโมต')
  })

  it('reference ingredients/appearance reach the prompt (§6 grounding)', () => {
    const p = buildUserPrompt(req({ ingredients: ['ไข่เป็ด', 'ชะอม'], appearance: 'ไข่เจียวสีเหลือง' }))
    expect(p).toContain('วัตถุดิบจากรูปต้นแบบ: ไข่เป็ด, ชะอม')
    expect(p).toContain('ลักษณะ: ไข่เจียวสีเหลือง')
  })
})

describe('R182 · prompt preview shows all 7 components (§5.4)', () => {
  it('assemblePrompt returns 7 non-empty components', () => {
    const c = assemblePrompt(req({ referenceImageUrl: 'https://example.com/ref.png', packageName: 'กล่อง PP' }))
    const parts = [
      c.coreRules,
      c.categoryTemplate,
      c.businessContext,
      c.referenceInterpretation,
      c.customInstructions,
      c.negativeInstructions,
      c.outputConstraints,
    ]
    expect(parts).toHaveLength(7)
    for (const part of parts) expect(part.trim().length).toBeGreaterThan(0)
  })

  it('core rules are protected + logo ban is a negative instruction', () => {
    const c = assemblePrompt(req())
    expect(c.coreRules).toContain('Protected')
    expect(c.negativeInstructions).toContain('ห้ามเจน/วาด/ติดโลโก้')
  })

  it('reference mode: auto resolves by package (no package = style, with package = ingredients)', () => {
    const styleMode = assemblePrompt(req({ referenceImageUrl: 'https://x/r.png' }))
    expect(styleMode.referenceInterpretation).toContain('Mode: STYLE')
    const ingMode = assemblePrompt(req({ referenceImageUrl: 'https://x/r.png', packageName: 'กล่อง PP', ingredients: ['ไข่เป็ด'] }))
    expect(ingMode.referenceInterpretation).toContain('Mode: INGREDIENTS')
    expect(ingMode.referenceInterpretation).toContain('Extracted Ingredients')
    // §6: ไม่มี ingredients ที่สกัด = ห้ามแต่งข้อความวัตถุดิบใน prompt
    expect(styleMode.referenceInterpretation).not.toContain('Extracted Ingredients')
  })

  it('generatePromptPreview metadata defaults to ONE image per request (§7)', () => {
    const preview = generatePromptPreview(req())
    expect(preview.metadata.generateCount).toBe(1)
    expect(preview.metadata.kind).toBe('menu')
    expect(preview.metadata.hasReference).toBe(false)
    expect(preview.fullPrompt.length).toBeGreaterThan(0)
  })
})

describe('R182 · service-level promo discount guard (fail-closed, no network)', () => {
  it('rejects promo without owner-provided discount detail before invoking', async () => {
    const result = await invokeImageGeneration(req({
      purpose: 'promotion_campaign',
      customNote: 'สวย ๆ โทนส้ม',
    }))
    expect(result.ok).toBe(false)
    expect(result.error).toBe('ERR_PROMO_DISCOUNT_REQUIRED')
  })

  it('allows promo when discount detail exists (proceeds to network — asserted via error path only)', async () => {
    // ไม่ mock network — ตรวจเฉพาะว่า guard ไม่บล็อก (ถ้าบล็อก = ERR_PROMO_DISCOUNT_REQUIRED)
    const result = await invokeImageGeneration(req({
      purpose: 'promotion_campaign',
      customNote: 'ลด 20% โค้ด BMB20',
    }))
    expect(result.error).not.toBe('ERR_PROMO_DISCOUNT_REQUIRED')
  })
})
