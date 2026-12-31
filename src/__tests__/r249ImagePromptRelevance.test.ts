// ============================================
// R249 — "ภาพเจนไม่ตรงคำสั่ง/รายละเอียด" (Owner 2026-12-31 อนุมัติเต็มแผน)
//   ต้นเหตุ: (1) พรอมป์ 2 ระบบซ้อนกัน — EF presets/STUDIO_SYSTEM_RULES/STYLE_MODIFIERS
//   ตายทั้งหมดเพราะ client ส่ง custom_prompt ทุกครั้ง (2) บัญชีเมนูทั้งแคตตาล็อกถูกยัดเข้าพรอมป์
//   (3) slice(0,4000) ตัดคำสั่งท้ายพรอมป์ (4) ฟิลด์/ประเภทซ้ำ 5 ประเภท ทั้งที่เว็บใช้จริง 3 งาน
//   แก้: ยุบ 5 → 3 ประเภท (marketing มี 3 แคมเปญ) · EF ใช้กฎ kind เสมอ + ฉีดข้อมูลอาหาร
//   · จัดบล็อกคำสั่งตามความสำคัญ + งบความยาว · บัญชีเมนู = เฉพาะที่จิ้ม
// ============================================
import { describe, expect, it } from 'vitest'
import {
  MARKETING_IMAGE_TYPES,
  CAMPAIGN_KINDS,
  marketingTypeByKey,
  marketingTypeKeyOf,
  campaignKindOfPurpose,
  parseStoredMarketingType,
  parseStoredCampaignKind,
  resolveMarketingTarget,
  requiresPromoDetailFor,
} from '@/lib/marketingCreativeTypes'
import {
  assembleUserPrompt,
  allowedMenuLine,
  systemRulesForKind,
  PROMPT_BLOCK,
  MAIN_COMMAND_MAX_CHARS,
  USER_PROMPT_MAX_CHARS,
  SYSTEM_LOGO_RULE,
  SYSTEM_MENU_LOCK_RULE,
  SYSTEM_STUDIO_GEOMETRY_RULE,
  SYSTEM_FOOD_PHOTO_RULE,
  SYSTEM_MARKETING_TEXT_RULE,
  SYSTEM_MARKETING_POSTER_RULE,
  SYSTEM_FOOD_SINGLE_STYLE,
  type GenerationRequest,
} from '@/lib/unifiedImageGeneration'
import { AI_ALBUM_KINDS } from '@/lib/aiImageStudio'
import panelSrc from '../components/admin/ImageStudioPanel.tsx?raw'
import efSrc from '../../supabase/functions/image-gen/index.ts?raw'

const req = (over: Partial<GenerationRequest> = {}): GenerationRequest => ({
  purpose: 'promotion_campaign',
  subject: 'โปรส่งฟรี',
  promoCondition: 'ส่งฟรี',
  generateCount: 1,
  ...over,
})

describe('R249 — EF ใช้กฎของ kind เสมอ (ไม่ผูกกับ custom_prompt) + ฉีดข้อมูลอาหาร', () => {
  it('client mirror กฎของ EF ทุกตัวอักษร (พรีวิว = ของจริง)', () => {
    expect(efSrc).toContain(SYSTEM_LOGO_RULE)
    expect(efSrc).toContain(SYSTEM_MENU_LOCK_RULE)
    expect(efSrc).toContain(SYSTEM_STUDIO_GEOMETRY_RULE)
    expect(efSrc).toContain(SYSTEM_FOOD_PHOTO_RULE)
    expect(efSrc).toContain(SYSTEM_MARKETING_TEXT_RULE)
  })

  it('systemRules เลือกตาม kind เท่านั้น + ลำดับเดียวกับ client', () => {
    expect(efSrc).not.toContain('const systemRules = customPrompt')
    expect(efSrc).toContain('${STUDIO_SYSTEM_RULES} · ${singleProductRule} · ${MENU_LOCK_RULE}')
    expect(efSrc).toContain('${LOGO_RULE} · ${FOOD_PHOTO_RULE} · ${MENU_LOCK_RULE}')
    // R250: งานการตลาด = LOGO · POSTER · TEXT (+ MENU_LOCK เฉพาะเมื่อมีบัญชี — ตรวจละเอียดใน r250PerTypeInputContract)
    expect(efSrc).toContain('${LOGO_RULE} · ${MARKETING_POSTER_RULE} · ${MARKETING_TEXT_RULE}')
    expect(systemRulesForKind('studio', 'style')).toBe(
      `${SYSTEM_STUDIO_GEOMETRY_RULE} · ${SYSTEM_LOGO_RULE} · ${SYSTEM_FOOD_SINGLE_STYLE} · ${SYSTEM_MENU_LOCK_RULE}`,
    )
    expect(systemRulesForKind('menu')).toBe(`${SYSTEM_LOGO_RULE} · ${SYSTEM_FOOD_PHOTO_RULE} · ${SYSTEM_MENU_LOCK_RULE}`)
    // R250 (supersede เดิม "LOGO · MENU_LOCK · TEXT"): งานการตลาดได้กฎโปสเตอร์ + MENU_LOCK เฉพาะเมื่อมีบัญชี
    expect(systemRulesForKind('promo')).toBe(`${SYSTEM_LOGO_RULE} · ${SYSTEM_MARKETING_POSTER_RULE} · ${SYSTEM_MARKETING_TEXT_RULE}`)
    expect(systemRulesForKind('promo', undefined, true)).toContain(SYSTEM_MENU_LOCK_RULE)
    expect(systemRulesForKind('festival')).toContain(SYSTEM_MARKETING_TEXT_RULE)
    expect(systemRulesForKind('web')).toContain(SYSTEM_MARKETING_TEXT_RULE)
    // กฎ Geometry Lock ของ R130/R143 กลับมาถึงโมเดลจริง
    expect(systemRulesForKind('studio', 'ingredients')).toContain('100mm macro look, tack-sharp focus')
  })

  it('ฉีดข้อมูลอาหารที่ระบบจับคู่ให้ (autoBits) เข้าพรอมป์จริง + เพดาน 8000 ตัดที่ขอบบรรทัด', () => {
    expect(efSrc).toContain('const autoBits: string[] = []')
    expect(efSrc).toContain('ภาชนะมาตรฐาน: ${autoContainer}')
    expect(efSrc).toContain('ข้อมูลอาหารจากระบบ (ใช้เป็นแนวทาง)')
    expect(efSrc).toContain('const userPrompt = basePrompt + autoLine')
    expect(efSrc).toContain('capPrompt(customPrompt, 8000)')
    expect(efSrc).not.toContain('customPrompt.slice(0, 4000)')
  })
})

describe('R249 — พรอมป์: บล็อกคำสั่งตามความสำคัญ + งบความยาว + เลิก flooding บัญชีเมนู', () => {
  it('บล็อกคำสั่งเรียงตามความสำคัญ (คำสั่งแอดมินมาก่อนฉาก/ข้อห้าม)', () => {
    const p = assembleUserPrompt(req({ customNote: 'เน้นสีส้ม โทนอบอุ่น', textOnImage: 'ส่งฟรี! สั่งครบ 199.-' }))
    expect(p.startsWith(PROMPT_BLOCK.main)).toBe(true)
    expect(p).toContain(PROMPT_BLOCK.text)
    expect(p).toContain(PROMPT_BLOCK.type)
    expect(p).toContain(PROMPT_BLOCK.scene)
    expect(p).toContain(PROMPT_BLOCK.rule)
    const iMain = p.indexOf(PROMPT_BLOCK.main)
    const iText = p.indexOf(PROMPT_BLOCK.text)
    const iType = p.indexOf(PROMPT_BLOCK.type)
    const iScene = p.indexOf(PROMPT_BLOCK.scene)
    const iRule = p.indexOf(PROMPT_BLOCK.rule)
    expect(iMain).toBeLessThan(iText)
    expect(iText).toBeLessThan(iType)
    expect(iType).toBeLessThan(iScene)
    expect(iScene).toBeLessThan(iRule)
    // รายละเอียดที่แอดมินพิมพ์อยู่ในบล็อกคำสั่งหลัก (ไม่ใช่ท้ายพรอมป์)
    expect(p.indexOf('รายละเอียดเพิ่มเติม: เน้นสีส้ม โทนอบอุ่น')).toBeLessThan(iText)
  })

  it('งบคำสั่งหลัก 1500 ตัวอักษร (ตัดท้ายพร้อมย่อ ไม่ตัดหัวข้อ) + งบรวมไม่เกิน 6000', () => {
    const longNote = 'ก'.repeat(3000)
    const p = assembleUserPrompt(req({ customNote: longNote }))
    // บรรทัดรายละเอียดถูกย่อไม่เกินงบคำสั่งหลัก และหัวข้อไม่ถูกตัด
    const noteLine = p.split('\n').find((l) => l.startsWith('รายละเอียดเพิ่มเติม: ')) || ''
    expect(noteLine.length).toBeLessThanOrEqual(MAIN_COMMAND_MAX_CHARS)
    expect(noteLine.endsWith('…')).toBe(true)
    expect(p).toContain('โปสเตอร์โฆษณาโปรโมชั่น "โปรส่งฟรี"')
    expect(p).not.toContain('ก'.repeat(2000))
    // รายละเอียดเมนู (ข้อมูลเสริม) ถูกตัดก่อนเมื่อพรอมป์จะเกินงบรวม
    const withDesc = assembleUserPrompt(req({ menuDescription: 'ข'.repeat(USER_PROMPT_MAX_CHARS) }))
    expect(withDesc.length).toBeLessThanOrEqual(USER_PROMPT_MAX_CHARS)
    expect(withDesc).not.toContain('รายละเอียดเมนู:')
    expect(withDesc).toContain(PROMPT_BLOCK.rule)
  })

  it('บัญชีเมนู: ไม่ระบุ = ไม่มีบรรทัดบัญชีในพรอมป์ (เลิก flooding ทั้งแคตตาล็อก)', () => {
    const p = assembleUserPrompt(req())
    expect(p).not.toContain('บัญชีเมนูที่อนุญาต')
    expect(allowedMenuLine(req(), 'promo')).toBe('')
    expect(allowedMenuLine(req({ allowedMenuNames: ['ยำหมูยอ', 'ข้าวผัด'] }), 'promo')).toContain('ยำหมูยอ, ข้าวผัด')
    // กันส่งชื่อยาว ๆ เข้ามาเอง (cap 12 ชื่อ)
    const many = Array.from({ length: 20 }, (_, i) => `เมนูที่ ${i + 1}`)
    const line = allowedMenuLine(req({ allowedMenuNames: many }), 'promo')
    expect(line).toContain('เมนูที่ 12')
    expect(line).not.toContain('เมนูที่ 13')
  })

  it('panel: การ์ด 3 ประเภท + แถบแคมเปญ + บัญชีเมนูเฉพาะที่จิ้ม + avoidText ตามประเภท', () => {
    expect(panelSrc).toContain('const PURPOSE_CARDS = MARKETING_IMAGE_TYPES')
    expect(panelSrc).toContain('resolveMarketingTarget(genTypeKey, campaignKey)')
    expect(panelSrc).toContain('data-testid="mk-campaign-select"')
    expect(panelSrc).toContain('data-testid={`mk-campaign-${c.key}`}')
    expect(panelSrc).toContain('CAMPAIGN_KINDS.map')
    expect(panelSrc).toContain('target.isMarketing')
    expect(panelSrc).toContain('return pickedRefs.map((r) => r.name)')
    expect(panelSrc).not.toContain('ใช้แคตตาล็อกสด')
    expect(panelSrc).not.toContain('mk-menu-account-cap-warn')
    expect(panelSrc).toContain('mk-menu-account-empty-hint')
    expect(panelSrc).toContain('setAvoidText(key === \'marketing\' ? MARKETING_AVOID_DEFAULT : FOOD_AVOID_DEFAULT)')
    expect(panelSrc).toContain("const FOOD_AVOID_DEFAULT = 'คน, ตัวละคร, มาสคอต, ข้อความอื่นที่ไม่ได้ระบุ'")
    expect(panelSrc).toContain("const MARKETING_AVOID_DEFAULT = ''")
  })
})

describe('R249 — ประเภทภาพ 3 แบบ + 3 ลักษณะแคมเปญ (ยุบจาก 5)', () => {
  it('registry = 3 ประเภท (food_photo / food_cutout / marketing) + kind อาหารตรงโฟลเดอร์จริง', () => {
    expect(MARKETING_IMAGE_TYPES.map((t) => t.key)).toEqual(['food_photo', 'food_cutout', 'marketing'])
    expect(MARKETING_IMAGE_TYPES.map((t) => t.aspect)).toEqual(['1:1', '1:1', '4:5'])
    expect(marketingTypeByKey('food_photo').kind).toBe('menu')
    expect(marketingTypeByKey('food_cutout').kind).toBe('studio')
    expect(marketingTypeByKey('marketing').kind).toBeNull()
    for (const t of MARKETING_IMAGE_TYPES) if (t.kind) expect(AI_ALBUM_KINDS).toContain(t.kind)
  })

  it('3 แคมเปญ → purpose/kind/guard ถูกต้อง (guard ผูกแคมเปญ ไม่ใช่ประเภทภาพ)', () => {
    expect(CAMPAIGN_KINDS.map((c) => c.key)).toEqual(['promotion', 'festival', 'web'])
    for (const c of CAMPAIGN_KINDS) expect(AI_ALBUM_KINDS).toContain(c.kind)
    const promo = resolveMarketingTarget('marketing', 'promotion')
    expect(promo.purpose).toBe('promotion_campaign')
    expect(promo.kind).toBe('promo')
    expect(promo.requiresPromoDetail).toBe(true)
    const fest = resolveMarketingTarget('marketing', 'festival')
    expect(fest.purpose).toBe('festival_event')
    expect(fest.kind).toBe('festival')
    expect(fest.requiresPromoDetail).toBe(false)
    const web = resolveMarketingTarget('marketing', 'web')
    expect(web.purpose).toBe('web_floating_creative')
    expect(web.kind).toBe('web')
    expect(web.requiresPromoDetail).toBe(false)
    // อาหาร 2 แบบไม่ขึ้นกับแคมเปญที่ค้างอยู่
    expect(resolveMarketingTarget('food_photo', 'web').kind).toBe('menu')
    expect(resolveMarketingTarget('food_cutout', 'promotion').kind).toBe('studio')
    expect(resolveMarketingTarget('food_cutout', 'promotion').requiresPromoDetail).toBe(false)
    // กฎ R146/R246 เดิมไม่เปลี่ยน
    expect(requiresPromoDetailFor('promotion_campaign')).toBe(true)
    expect(requiresPromoDetailFor('web_floating_creative')).toBe(false)
  })

  it('migrate คีย์รุ่นก่อน (R246) → ประเภท/แคมเปญใหม่อัตโนมัติ (ไม่หลุดเป็นภาพโปร)', () => {
    expect(marketingTypeKeyOf('food_photo', 'cutout')).toBe('food_cutout')
    expect(marketingTypeKeyOf('food_photo')).toBe('food_photo')
    expect(marketingTypeKeyOf('menu_product_studio')).toBe('food_photo')
    expect(marketingTypeKeyOf('food_marketing_creative')).toBe('food_cutout')
    expect(marketingTypeKeyOf('promotion_campaign')).toBe('marketing')
    expect(campaignKindOfPurpose('festival_event')).toBe('festival')
    expect(campaignKindOfPurpose('web_floating_creative')).toBe('web')
    expect(parseStoredMarketingType('food_photo:cutout', null)).toBe('food_cutout')
    expect(parseStoredMarketingType('food_photo:photo', null)).toBe('food_photo')
    expect(parseStoredMarketingType('festival_event', null)).toBe('marketing')
    expect(parseStoredMarketingType(null, 'food_photo')).toBe('food_photo')
    expect(parseStoredMarketingType(null, null)).toBe('marketing')
    expect(parseStoredCampaignKind('web', null, null)).toBe('web')
    expect(parseStoredCampaignKind(null, 'web_floating_creative', null)).toBe('web')
    expect(parseStoredCampaignKind(null, 'festival_event', null)).toBe('festival')
    expect(parseStoredCampaignKind(null, 'food_cutout', null)).toBe('promotion')
  })
})
