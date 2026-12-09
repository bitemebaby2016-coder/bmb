// ============================================
// R184 — Prompt ใหม่: สั้น เฉพาะส่วนที่กรอก, พรีวิว=ของจริง, ยุบ food purpose, aspect FB
// Owner: "ไม่ใส่ก็ไม่ต้องสร้างส่วนนั้น" · สแควร์ 1:1 เฉพาะเมนู ที่เหลือเหมาะ Facebook
// ============================================
import { describe, expect, it } from 'vitest'
import {
  assemblePrompt,
  assembleUserPrompt,
  buildUserPrompt,
  formatThaiPeriod,
  generatePromptPreview,
  invokeImageGeneration,
  overlayLinesFor,
  resolveAspect,
  resolveKind,
  systemRulesForKind,
  PURPOSE_TO_KIND,
  type CreativePurpose,
  type GenerationRequest,
} from '@/lib/unifiedImageGeneration'
import { AI_ALBUM_KINDS } from '@/lib/aiImageStudio'

function req(over: Partial<GenerationRequest> = {}): GenerationRequest {
  return {
    purpose: 'food_photo',
    subject: 'บิงซูมะม่วง',
    menuName: 'บิงซูมะม่วง',
    generateCount: 1,
    ...over,
  }
}

describe('R184 · food purpose ยุบ 01+02 (โหมดเลือก kind, โฟลเดอร์เดิมไม่เปลี่ยน)', () => {
  it('food_photo + photo → menu, + cutout → studio; legacy aliases คงเดิม', () => {
    expect(resolveKind('food_photo', 'photo')).toBe('menu')
    expect(resolveKind('food_photo', 'cutout')).toBe('studio')
    expect(resolveKind('food_photo')).toBe('menu')
    expect(PURPOSE_TO_KIND.menu_product_studio).toBe('menu')
    expect(PURPOSE_TO_KIND.food_marketing_creative).toBe('studio')
    for (const p of Object.values(PURPOSE_TO_KIND)) expect(AI_ALBUM_KINDS).toContain(p)
  })

  it('aspect: สแควร์เฉพาะอาหาร ที่เหลือ 4:5 (Facebook) — ค่าที่เลือกชนะเสมอ', () => {
    expect(resolveAspect(req())).toBe('1:1')
    expect(resolveAspect(req({ purpose: 'promotion_campaign' }))).toBe('4:5')
    expect(resolveAspect(req({ purpose: 'festival_event' }))).toBe('4:5')
    expect(resolveAspect(req({ aspect: '9:16' }))).toBe('9:16')
    expect(resolveAspect(req({ purpose: 'promotion_campaign', aspect: 'auto' }))).toBe('4:5')
  })
})

describe('R184 · ไม่กรอก = ไม่สร้างส่วนนั้น', () => {
  it('prompt พื้นฐานไม่ผูกพื้นหลัง/มุม/แสงเมื่อไม่เลือก', () => {
    const p = assembleUserPrompt(req())
    expect(p).toContain('ภาพอาหาร "บิงซูมะม่วง"')
    expect(p).not.toContain('#FFFFFF')
    expect(p).not.toContain('45 องศา')
    expect(p).toContain('สัดส่วนภาพ 1:1')
  })

  it('โหมด cutout (studio) = พื้นขาวโดยนิยามโหมด', () => {
    const p = assembleUserPrompt(req({ foodMode: 'cutout' }))
    expect(p).toContain('#FFFFFF')
  })

  it('scene ที่เลือกถูกใส่เฉพาะส่วนที่เลือก', () => {
    const p = assembleUserPrompt(req({ sceneBackground: 'table', cameraAngle: 'top' }))
    expect(p).toContain('โต๊ะไม้ธรรมชาติ')
    expect(p).toContain('มุมสูงจากด้านบน')
    expect(p).not.toContain('45 องศา')
  })

  it('avoid ที่กรอกถูกส่งใน prompt จริง', () => {
    const p = assembleUserPrompt(req({ avoidText: 'คน, ตัวละคร' }))
    expect(p).toContain('ห้าม: คน, ตัวละคร')
  })

  it('วัตถุดิบ/ลักษณะจากรูปต้นแบบเข้า prompt เมื่อมีค่าเท่านั้น', () => {
    const p = assembleUserPrompt(req({ ingredients: ['ไข่เป็ด'], appearance: 'ไข่เจียวสีเหลือง' }))
    expect(p).toContain('วัตถุดิบจากรูปต้นแบบ: ไข่เป็ด')
    expect(p).toContain('ลักษณะอาหาร: ไข่เจียวสีเหลือง')
  })
})

describe('R184 · promo fields ใหม่ (ข้อความเงื่อนไข ไม่ใช่ % บังคับ)', () => {
  it('formatThaiPeriod แปลงเป็นข้อความไทยสวย', () => {
    expect(formatThaiPeriod('2026-12-01', '2026-12-31')).toBe('1 ธ.ค. 2569 – 31 ธ.ค. 2569')
    expect(formatThaiPeriod('2026-12-01', '')).toBe('1 ธ.ค. 2569')
    expect(formatThaiPeriod('', '')).toBe('')
  })

  it('guard: ไม่มีเงื่อนไข/โค้ด/note โปร → ERR_PROMO_DISCOUNT_REQUIRED', async () => {
    const r = await invokeImageGeneration(req({ purpose: 'promotion_campaign', customNote: 'สวย ๆ โทนส้ม' }))
    expect(r.ok).toBe(false)
    expect(r.error).toBe('ERR_PROMO_DISCOUNT_REQUIRED')
  })

  it('guard: มีเงื่อนไขข้อความ (ส่งฟรีแบบไม่มี %) → ผ่าน guard', async () => {
    const r = await invokeImageGeneration(req({ purpose: 'promotion_campaign', promoCondition: 'สั่งครบ 199.- ส่งฟรี (ระยะ 3.5 กม.)' }))
    expect(r.error).not.toBe('ERR_PROMO_DISCOUNT_REQUIRED')
  })

  it('overlay lines มาจากฟิลด์โปรโดยตรง', () => {
    const lines = overlayLinesFor(req({
      purpose: 'promotion_campaign',
      promoHeadline: 'โปรส่งฟรีประจำเดือน',
      promoCondition: 'สั่งครบ 199.- ส่งฟรี',
      promoCode: 'BMBFREE',
      promoStartDate: '2026-12-01',
      promoEndDate: '2026-12-31',
    }))
    expect(lines).toEqual(['โปรส่งฟรีประจำเดือน', 'สั่งครบ 199.- ส่งฟรี', 'โค้ด BMBFREE', '1 ธ.ค. 2569 – 31 ธ.ค. 2569'])
  })
})

describe('R184 · พรีวิว = ของจริง (system rules verbatim + customPrompt ชนะ)', () => {
  it('systemRules ตรง mirror ที่ EF ใช้', () => {
    expect(systemRulesForKind('promo')).toContain('ห้ามเจน/วาด/ติดโลโก้')
    expect(systemRulesForKind('studio')).toContain('เพียง 1 ชิ้น/1 ชุด')
    const c = assemblePrompt(req({ purpose: 'promotion_campaign' }))
    expect(c.systemRules).toBe(systemRulesForKind('promo'))
  })

  it('customPrompt override ชนะการประกอบอัตโนมัติทั้ง preview และ buildUserPrompt', () => {
    const custom = 'ภาพพิเศษตามใจฉัน ไม่มีข้อความอื่น'
    const built = buildUserPrompt(req({ customPrompt: custom }))
    expect(built).toBe(custom)
    const preview = generatePromptPreview(req({ customPrompt: custom }))
    expect(preview.fullPrompt).toBe(custom)
  })

  it('preview metadata: kind/aspect ตรง resolve จริง, default 1 รูป', () => {
    const promo = generatePromptPreview(req({ purpose: 'promotion_campaign' }))
    expect(promo.metadata.kind).toBe('promo')
    expect(promo.metadata.aspect).toBe('4:5')
    expect(promo.metadata.generateCount).toBe(1)
    const food = generatePromptPreview(req({ foodMode: 'cutout' }))
    expect(food.metadata.kind).toBe('studio')
    expect(food.metadata.aspect).toBe('1:1')
  })

  it('purpose ใหม่ครบใน registry เดิม', () => {
    const purposes: CreativePurpose[] = ['food_photo', 'promotion_campaign', 'festival_event', 'web_floating_creative']
    for (const p of purposes) expect(PURPOSE_TO_KIND[p]).toBeTruthy()
  })
})
