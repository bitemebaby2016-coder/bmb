// ============================================
// R250 — สัญญาอินพุตต่อประเภทการเจนภาพ (Owner live 2026-12-31 20:25 — "เจนโปรเสือกออกมาเป็นเมนู")
//   ต้นเหตุที่พิสูจน์: (A2) ข้อความอิสระถูกส่งเป็น "ชื่อเมนู" (A3) สไตล์ default realistic ทุกประเภท
//   (A4) MENU_LOCK ติด system rules งานการตลาดตลอด (A5) โจทย์หลักไม่บอกว่านี่คือโปสเตอร์
//   (A7) URL ปลายทางหลุดเข้าพรอมป์ (A1) จิ้มเมนูงานการตลาด = พ่นชื่อเมนูทับโจทย์หลัก
//   แก้: กฎโปสเตอร์ใหม่ (mirror EF) · subjectLine ต่อแคมเปญ · default style ต่อประเภท
//   · menuName = ชื่อเมนูจริงเท่านั้น · MENU_LOCK เฉพาะเมื่อมีบัญชี · ถอด URL · หัวข้อขั้น ② ต่อประเภท
// ============================================
import { describe, expect, it } from 'vitest'
import {
  assemblePrompt,
  assembleUserPrompt,
  resolveStyle,
  PURPOSE_DEFAULT_STYLE,
  systemRulesForKind,
  SYSTEM_LOGO_RULE,
  SYSTEM_MENU_LOCK_RULE,
  SYSTEM_MARKETING_POSTER_RULE,
  SYSTEM_MARKETING_TEXT_RULE,
  type GenerationRequest,
} from '@/lib/unifiedImageGeneration'
import panelSrc from '../components/admin/ImageStudioPanel.tsx?raw'
import efSrc from '../../supabase/functions/image-gen/index.ts?raw'

function req(over: Partial<GenerationRequest> = {}): GenerationRequest {
  return {
    purpose: 'promotion_campaign',
    subject: 'โปรส่งฟรี',
    promoCondition: 'ส่งฟรี',
    generateCount: 1,
    ...over,
  }
}

describe('R250 — กฎโปสเตอร์ของงานการตลาด (mirror EF ทุกตัวอักษร)', () => {
  it('client mirror กฎใหม่ใน EF', () => {
    expect(efSrc).toContain(SYSTEM_MARKETING_POSTER_RULE)
    expect(efSrc).toContain('${LOGO_RULE} · ${MARKETING_POSTER_RULE} · ${MARKETING_TEXT_RULE}${allowedMenuNames.length ?')
  })

  it('systemRules งานการตลาด: ไม่มีบัญชี = ไม่มี MENU_LOCK (เลิกกฎลอยดันไปวาดอาหาร)', () => {
    const noAccount = systemRulesForKind('promo')
    expect(noAccount).toBe(`${SYSTEM_LOGO_RULE} · ${SYSTEM_MARKETING_POSTER_RULE} · ${SYSTEM_MARKETING_TEXT_RULE}`)
    expect(noAccount).not.toContain(SYSTEM_MENU_LOCK_RULE)
    for (const kind of ['festival', 'web'] as const) {
      const r = systemRulesForKind(kind)
      expect(r).toContain(SYSTEM_MARKETING_POSTER_RULE)
      expect(r).not.toContain(SYSTEM_MENU_LOCK_RULE)
    }
  })

  it('systemRules งานการตลาด: มีบัญชีเมนู = MENU_LOCK ต่อท้าย (ลำดับเดียวกับ EF)', () => {
    const withAccount = systemRulesForKind('promo', undefined, true)
    expect(withAccount).toBe(`${SYSTEM_LOGO_RULE} · ${SYSTEM_MARKETING_POSTER_RULE} · ${SYSTEM_MARKETING_TEXT_RULE} · ${SYSTEM_MENU_LOCK_RULE}`)
    // EF คำนวณเองจาก allowed_menu_names — รายชื่อจริง → กฎล็อกเมนูทำงานเหมือนเดิม
    expect(efSrc).toContain("allowedMenuNames.length ? ' · ' + MENU_LOCK_RULE : ''")
  })

  it('พรีวิว (assemblePrompt) ส่งสถานะบัญชีตรงกัน — เทียบกับ systemRulesForKind ตรงเป๊ะ', () => {
    const noAccount = assemblePrompt(req())
    expect(noAccount.systemRules).toBe(systemRulesForKind('promo', undefined, false))
    const withNames = assemblePrompt(req({ allowedMenuNames: ['ยำหมูยอ'] }))
    expect(withNames.systemRules).toBe(systemRulesForKind('promo', undefined, true))
    const withRefs = assemblePrompt(req({ referenceImageUrl: 'https://x/r.png' }))
    expect(withRefs.systemRules).toBe(systemRulesForKind('promo', undefined, true))
    // งานอาหารไม่เปลี่ยน (กฎเดิม R249)
    const food = assemblePrompt(req({ purpose: 'food_photo', subject: 'บิงซูมะม่วง' }))
    expect(food.systemRules).toBe(systemRulesForKind('menu'))
  })
})

describe('R250 — โจทย์หลัก + สไตล์เริ่มต้นต่อประเภท', () => {
  it('subjectLine บอกประเภทงานชัด (โปสเตอร์/ป้าย/การ์ด — ไม่ใช่ภาพอาหาร)', () => {
    expect(assembleUserPrompt(req())).toContain('โปสเตอร์โฆษณาโปรโมชั่น "โปรส่งฟรี"')
    expect(assembleUserPrompt(req({ purpose: 'festival_event' }))).toContain('ป้ายเทศกาล/กิจกรรม "โปรส่งฟรี"')
    expect(assembleUserPrompt(req({ purpose: 'web_floating_creative' }))).toContain('การ์ดโฆษณาบนเว็บ "โปรส่งฟรี"')
    // งานอาหารคงเดิม
    expect(assembleUserPrompt(req({ purpose: 'food_photo', subject: 'บิงซูมะม่วง' }))).toContain('ภาพอาหาร "บิงซูมะม่วง"')
  })

  it('default style: งานการตลาด = โปสเตอร์กราฟิก · งานอาหาร = ภาพถ่ายสมจริง · ที่เลือกเองชนะ', () => {
    expect(PURPOSE_DEFAULT_STYLE.promotion_campaign).toBe('poster')
    expect(PURPOSE_DEFAULT_STYLE.festival_event).toBe('poster')
    expect(PURPOSE_DEFAULT_STYLE.web_floating_creative).toBe('poster')
    expect(PURPOSE_DEFAULT_STYLE.food_photo).toBe('realistic')
    expect(resolveStyle(req())).toBe('poster')
    expect(resolveStyle(req({ purpose: 'food_photo' }))).toBe('realistic')
    expect(resolveStyle(req({ style: 'illustration' }))).toBe('illustration')
    // พรอมป์จริง: งานโปรไม่มี "สไตล์: ภาพถ่ายสมจริง" อีก (สวนป้ายโฆษณา) — มีบรรทัดโปสเตอร์แทน
    const p = assembleUserPrompt(req())
    expect(p).toContain('สไตล์: กราฟิกป้ายโฆษณา คอนทราสต์สูง ทันสมัย')
    expect(p).not.toContain('สไตล์: ภาพถ่ายสมจริง')
  })

  it('URL ปลายทางไม่เข้าพรอมป์อีก (ไม่ใช่ข้อมูลภาพ) — CTA/placement ยังอยู่', () => {
    const p = assembleUserPrompt(req({ purpose: 'web_floating_creative', floatingCTA: 'สั่งเลย', floatingDestUrl: '/menu?promo=x' }))
    expect(p).toContain('การ์ดโฆษณาบนเว็บ')
    expect(p).toContain('ข้อความปุ่ม CTA: "สั่งเลย"')
    expect(p).not.toContain('ลิงก์ปลายทาง')
    expect(p).not.toContain('/menu?promo=x')
  })
})

describe('R250 — panel: menuName = ชื่อเมนูจริงเท่านั้น + จิ้มเมนูงานการตลาดไม่แตะโจทย์หลัก + สไตล์ต่อประเภท', () => {
  it('menuName ส่งเฉพาะงานอาหาร (เลิกส่งข้อความอิสระเป็น "ชื่อเมนู")', () => {
    expect(panelSrc).toContain('menuName: genType.kind ? (genSubject.trim() || titleFallback.trim()) : undefined')
  })

  it('จิ้มเมนู: งานอาหารเติมชื่อเมนูเป็นโจทย์ · งานการตลาดห้ามแตะโจทย์หลัก', () => {
    expect(panelSrc).toContain('if (genType.kind) setGenSubject(p.name)')
    expect(panelSrc).toContain('งานการตลาด = รูปเมนูเป็น "ภาพประกอบป้าย" ห้ามแตะโจทย์หลักที่แอดมินกรอกไว้')
  })

  it('สไตล์เริ่มต้นตามประเภท (การตลาด = poster อัตโนมัติ)', () => {
    expect(panelSrc).toContain("setGenStyle(target.isMarketing ? 'poster' : 'realistic')")
  })

  it('หัวข้อขั้น ② แยกบทบาทรูปเมนูตามประเภท (ต้นแบบ vs ภาพประกอบป้าย)', () => {
    expect(panelSrc).toContain('ใช้รูปเมนูจริง (PNG) จากเว็บเป็นตัวอย่าง (แนะนำ)')
    expect(panelSrc).toContain('เลือกเมนูจริงที่จะโชว์บนป้าย (ถ้ามี)')
    expect(panelSrc).toContain('โมเดลจะวาดเมนูตามรูปจริงวางบนป้าย')
  })
})
