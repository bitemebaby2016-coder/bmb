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
  SYSTEM_LOGO_RULE,
  SYSTEM_FOOD_SINGLE_STYLE,
  SYSTEM_FOOD_SINGLE_INGREDIENTS,
  SYSTEM_MENU_LOCK_RULE,
  SYSTEM_STUDIO_GEOMETRY_RULE,
  SYSTEM_FOOD_PHOTO_RULE,
  SYSTEM_MARKETING_TEXT_RULE,
  SYSTEM_MARKETING_POSTER_RULE,
  PURPOSE_TO_KIND,
  type CreativePurpose,
  type GenerationRequest,
} from '@/lib/unifiedImageGeneration'
import efSrc from '../../supabase/functions/image-gen/index.ts?raw'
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

  it('R187/R249: mirror ตรง EF ทุกตัวอักษร (พรีวิว=ของจริง) — กฎตาม kind ครบ', () => {
    expect(efSrc).toContain(SYSTEM_LOGO_RULE)
    expect(efSrc).toContain(SYSTEM_FOOD_SINGLE_STYLE)
    expect(efSrc).toContain(SYSTEM_FOOD_SINGLE_INGREDIENTS)
    // R225: promo/festival/menu ต้องมีกฎล็อกเมนู (เดิมได้แค่ LOGO_RULE → โมเดลแต่งอาหารอื่น)
    // R249: เพิ่มกฎอาหาร (menu) และกฎข้อความบนภาพ (การตลาด) + Geometry Lock (studio) ให้ตรง EF
    // R250 (supersede): งานการตลาด = LOGO · POSTER · TEXT — MENU_LOCK ต่อท้ายเฉพาะเมื่อมีบัญชีเมนู
    expect(systemRulesForKind('promo')).toBe(`${SYSTEM_LOGO_RULE} · ${SYSTEM_MARKETING_POSTER_RULE} · ${SYSTEM_MARKETING_TEXT_RULE}`)
    expect(systemRulesForKind('menu')).toBe(`${SYSTEM_LOGO_RULE} · ${SYSTEM_FOOD_PHOTO_RULE} · ${SYSTEM_MENU_LOCK_RULE}`)
    expect(systemRulesForKind('festival')).toContain(SYSTEM_MARKETING_POSTER_RULE)
    expect(systemRulesForKind('studio', 'ingredients')).toContain(SYSTEM_FOOD_SINGLE_INGREDIENTS)
    expect(systemRulesForKind('studio', 'style')).toContain(SYSTEM_FOOD_SINGLE_STYLE)
    expect(systemRulesForKind('studio', 'style')).toContain(SYSTEM_STUDIO_GEOMETRY_RULE)
    expect(efSrc).toContain(SYSTEM_MENU_LOCK_RULE)
  })

  it('R187: ธีมแบรนด์เป็นค่าเริ่มต้นเมื่อไม่เลือกพื้นหลัง — เลือกฉากเองชนะ', () => {
    const def = assembleUserPrompt(req({ purpose: 'promotion_campaign', promoCondition: 'ส่งฟรี' }))
    expect(def).toContain('ธีมแบรนด์: ร้านอาหารไทย จันทบุรี โทนส้มอุ่น (#FF5E1E)')
    const custom = assembleUserPrompt(req({ purpose: 'promotion_campaign', sceneBackground: 'restaurant' }))
    expect(custom).not.toContain('ธีมแบรนด์')
    expect(custom).toContain('บรรยากาศในร้านอาหาร')
    const cutout = assembleUserPrompt(req({ foodMode: 'cutout' }))
    expect(cutout).not.toContain('ธีมแบรนด์')
  })

  it('R188: promo/festival/เว็บ + รูปอ้างอิง → prompt สั่งใช้รูปต้นแบบชัด ๆ (เดิมหายเฉพาะฝั่งอาหาร)', () => {
    const promo = assembleUserPrompt(req({
      purpose: 'promotion_campaign',
      promoCondition: 'ส่งฟรี',
      referenceImageUrl: 'https://cdn.example.com/menu-real.png',
    }))
    expect(promo).toContain('ใช้รูปที่แนบเป็นรูปอาหารต้นแบบหลัก')
    const fest = assembleUserPrompt(req({ purpose: 'festival_event', referenceImageUrl: 'https://x/r.png' }))
    expect(fest).toContain('ใช้รูปที่แนบเป็นรูปอาหารต้นแบบหลัก')
    const noRef = assembleUserPrompt(req({ purpose: 'promotion_campaign', promoCondition: 'ส่งฟรี' }))
    expect(noRef).not.toContain('รูปอาหารต้นแบบหลัก')
  })

  it('R188: EF คืน used_reference และ service แปลงเป็น referenceIgnored', () => {
    expect(efSrc).toContain('usedPass')
    // R226: used_reference นับ with-ref + with-refs (หลายรูป)
    expect(efSrc).toContain('used_reference: (usedPass === \'with-ref\' || usedPass === \'with-refs\')')
    // R225: promo มีกฎล็อกเมนู + prompt ห้ามเพิ่มจานอื่นเมื่อมีรูปอ้างอิง
    // R250: MENU_LOCK ของงานการตลาด = เฉพาะเมื่อมีบัญชี/รูปแนบ (hasMenuAccount)
    expect(systemRulesForKind('promo', undefined, true)).toContain(SYSTEM_MENU_LOCK_RULE)
    const promoRef = assembleUserPrompt(req({
      purpose: 'promotion_campaign',
      promoCondition: 'ส่งฟรี',
      referenceImageUrl: 'https://x/r.png',
    }))
    expect(promoRef).toContain('ห้ามเพิ่มจานหรืออาหารอื่นในภาพ')
  })

  it('R192: รายละเอียดเมนูจากแคตตาล็อกเข้า prompt ทุกประเภท (เฉพาะเมื่อมีค่า)', () => {
    const promo = assembleUserPrompt(req({
      purpose: 'promotion_campaign',
      promoCondition: 'ส่งฟรี',
      menuDescription: 'ข้าวผัดกุ้ง ใส่ไข่ ไก่ย่างหั่นชิ้น',
    }))
    expect(promo).toContain('รายละเอียดเมนู: ข้าวผัดกุ้ง ใส่ไข่ ไก่ย่างหั่นชิ้น')
    const fest = assembleUserPrompt(req({ purpose: 'festival_event', menuDescription: 'บิงซูมะม่วง' }))
    expect(fest).toContain('รายละเอียดเมนู: บิงซูมะม่วง')
    const none = assembleUserPrompt(req({ purpose: 'promotion_campaign', promoCondition: 'ส่งฟรี' }))
    expect(none).not.toContain('รายละเอียดเมนู:')
  })

  it('R225: วัตถุดิบที่สกัดเข้า prompt promo/festival ได้ (เดิมตัดทิ้ง → โมเดลแต่งอาหารเอง)', () => {
    const promo = assembleUserPrompt(req({
      purpose: 'promotion_campaign',
      promoCondition: 'ส่งฟรี',
      referenceImageUrl: 'https://x/r.png',
      ingredients: ['หมูยอ', 'พริก'],
      appearance: 'ยำหมูยอในจานแบน',
    }))
    expect(promo).toContain('วัตถุดิบจากรูปต้นแบบ: หมูยอ, พริก')
    expect(promo).toContain('ลักษณะอาหาร: ยำหมูยอในจานแบน')
    const fest = assembleUserPrompt(req({
      purpose: 'festival_event',
      referenceImageUrl: 'https://x/r.png',
      ingredients: ['มะม่วง'],
    }))
    expect(fest).toContain('วัตถุดิบจากรูปต้นแบบ: มะม่วง')
  })

  it('R192: promoCTA เข้า prompt เฉพาะเมื่อกรอก', () => {
    const withCta = assembleUserPrompt(req({ purpose: 'promotion_campaign', promoCondition: 'ส่งฟรี', promoCTA: 'สั่งเลย' }))
    expect(withCta).toContain('ข้อความปุ่ม CTA: "สั่งเลย"')
    const noCta = assembleUserPrompt(req({ purpose: 'promotion_campaign', promoCondition: 'ส่งฟรี' }))
    expect(noCta).not.toContain('ข้อความปุ่ม CTA')
  })
})
