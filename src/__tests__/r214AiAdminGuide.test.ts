// ============================================
// Bite Me Baby — R214 AI Admin/Tenant Usage Guide + rider floating guard
// ============================================
// Owner สั่ง (2026-12-19): บริบทสอนการใช้งานทุกส่วนของเว็บไซต์ — สอนเฉพาะ
// แอดมิน/ผู้เช่า (11 role · ครอบคลุมสาขาหลัก+ผู้เช่า ทุกฟีเจอร์) และพื้นที่
// แสดงผลของไรเดอร์ไม่มีโฟลตติ้ง Talk to Bite
// ============================================

import { describe, it, expect } from 'vitest'
import aiServiceSrc from '../lib/aiService.ts?raw'
import layoutSrc from '../components/layout/Layout.tsx?raw'
import {
  ADMIN_GUIDE_LINES,
  buildAdminGuideContext,
} from '../lib/aiAdminGuide'
import { ADMIN_NAV_ITEMS, ADMIN_CAPABLE_ROLES } from '../lib/adminUi'

const guide = ADMIN_GUIDE_LINES.join('\n')

describe('buildAdminGuideContext — สอนเฉพาะแอดมิน/ผู้เช่า (gating)', () => {
  it('ทีมงานทั้ง 11 role ได้บริบทเต็ม', () => {
    for (const role of ADMIN_CAPABLE_ROLES) {
      const ctx = buildAdminGuideContext(role)
      expect(ctx, role).toContain('AI GUIDE — โหมดสอนการใช้งาน')
      expect(ctx, role).toContain('สาขาหลัก vs ผู้เช่า')
    }
  })

  it('ลูกค้า/ไรเดอร์/ผู้เยี่ยมชม (null) ได้สตริงว่างเสมอ — ไม่รั่วข้อมูลภายใน', () => {
    expect(buildAdminGuideContext('rider')).toBe('')
    expect(buildAdminGuideContext('customer')).toBe('')
    expect(buildAdminGuideContext('superuser')).toBe('')
    expect(buildAdminGuideContext(null)).toBe('')
    expect(buildAdminGuideContext(undefined)).toBe('')
  })
})

describe('ADMIN_GUIDE_LINES — ครอบคลุมทุกส่วนของเว็บไซต์ (ZERO-FAKE: ตรงเมนู/เส้นทางจริง)', () => {
  it('ครอบครอบทุกหน้าแอดมินตาม ADMIN_NAV_ITEMS (เพิ่มหน้าใหม่ = ต้องเติมคู่มือด้วย)', () => {
    for (const item of ADMIN_NAV_ITEMS) {
      expect(guide, `ขาดหน้า ${item.to} (${item.label})`).toContain(item.to)
    }
  })

  it('ครอบคลุมหน้าลูกค้าหลักทั้งหมด', () => {
    for (const path of ['/menu', '/cart', '/checkout', '/track', '/orders', '/promotions', '/rewards', '/vote', '/random-menu', '/share', '/viral', '/reviews', '/profile', '/notifications']) {
      expect(guide, `ขาดหน้าลูกค้า ${path}`).toContain(path)
    }
  })

  it('ครอบคลุมรู้ทั้งสาขาหลักและผู้เช่า (tenant RLS แยกอัตโนมัติ · โปรเป็นชุดกลางตาม schema จริง)', () => {
    expect(guide).toContain('สาขาหลัก vs ผู้เช่า')
    expect(guide).toContain('ผู้เช่าเห็นเฉพาะ')
    expect(guide).toContain('/admin/tenants')
    expect(guide).toContain('/admin/onboarding')
    expect(guide).toContain('โปรโมชันปัจจุบันเป็นชุดกลางของแพลตฟอร์ม')
  })

  it('ครอบคลุมสิทธิ์ 11 role + rider/customer ไม่เข้าแอดมิน', () => {
    for (const role of ADMIN_CAPABLE_ROLES) {
      expect(guide).toContain(role)
    }
    expect(guide).toContain('ไรเดอร์ (rider) และลูกค้า (customer) ไม่เข้าแอดมิน')
  })

  it('กัน AI ทำแทน (AI-02) + กันมโนหน้าจอ', () => {
    expect(guide).toContain('ห้ามอ้างว่าแก้ข้อมูล/เปิด-ปิดระบบแทนได้')
    expect(guide).toContain('ห้ามมโนหน้าจอ/เมนูที่ไม่มีในระบบ')
  })

  it('บอกไบ๊ว่าหน้าไรเดอร์ไม่มีแชท AI ลอย (สอดคล้องการ์ด Layout R214)', () => {
    expect(guide).toContain('/rider รับ-ส่งงาน และหน้านั้นไม่มีแชท AI ลอย')
  })

  // R229 (2026-12-25): คู่มือตามระบบปัจจุบัน — POS ส่งที่บ้าน/หนังสือเบอร์/สติกเกอร์ 2 ขนาด
  it('R229: สอน POS ลบรายการด้วย ✕ + ส่งที่บ้านผูกศูนย์ขนส่ง (ชื่อปัจจุบัน ไม่ใช่ "สั่งกลับบ้าน" เป็นหลัก)', () => {
    expect(guide).toContain('POS ปัจจุบัน (R229): รายการขายกด ✕')
    expect(guide).toContain('POS ส่งที่บ้าน (หมวดบริการ "ส่งที่บ้าน"')
    expect(guide).toContain('ปักพิกัดปลายทางบนแผนที่')
    expect(guide).toContain('ค่าส่งจากศูนย์ขนส่ง')
    expect(guide).toContain('เงินสดปลายทาง (COD)')
    expect(guide).toContain('หนังสือที่จำด้วยเบอร์ (R229)')
    expect(guide).toContain('เบอร์เดียวกัน = คนเดียวกันทุกช่องทาง')
    expect(guide).toContain('สติกเกอร์ 2 ขนาด (R229)')
    expect(guide).toContain('[ DELIVERY FEE ]')
    expect(guide).toContain('PROMPT PAY · CASH')
    // R230: POS แอดออน · R239: ข้อความ "ไม่มี upsell เด็ดขาด" ถูก supersede โดยบรรทัดซิงก์ใหม่
    expect(guide).toContain('POS แอดออน (R230)')
    expect(guide).not.toContain('ไม่มี** upsell/เมนูแนะนำเด็ดขาด')
    expect(guide).toContain('POS หมวดหมู่/อัพเซลซิงก์หน้าร้าน (R239)')
    // R231: POS พิมพ์วงจรเดียวกับศูนย์ออเดอร์ + ส่งที่บ้านไม่รอพิกัด
    // R236 ทาง A: เส้นคู่มือส่งที่บ้านเปลี่ยนหัวข้อเป็นกฎใหม่ (ไม่ต้องกรอกที่อยู่ด้วย)
    // — สาระเดิม "ไม่ต้องปักหมุดตอนยืนยัน" คงอยู่ เปลี่ยนเฉพาะหัวข้อตามกฎปัจจุบัน
    expect(guide).toContain('POS พิมพ์+ยืนยันออเดอร์ (R231)')
    expect(guide).toContain('POS ส่งที่บ้านไม่ต้องปักหมุด/ไม่ต้องกรอกที่อยู่ตอนยืนยัน (R236')
  })
})

describe('R214 aiService — inject คู่มือเฉพาะแอดมิน/ผู้เช่า', () => {
  it('สายแชทสองเส้นคำนวณ guide จาก role และส่งเข้า buildSystemMessage', () => {
    expect(aiServiceSrc).toContain("import { buildAdminGuideContext } from './aiAdminGuide'")
    const count = (aiServiceSrc.match(/buildAdminGuideContext\(useAuthStore\.getState\(\)\.role\)/g) || []).length
    expect(count).toBe(2) // chatWithAIStream + chatWithAI
    expect(aiServiceSrc).toContain("import { useAuthStore } from '@/store/authStore'")
    expect(aiServiceSrc).toMatch(/if \(runtimeContext \|\| dbContext \|\| adminGuide \|\| options\?\.voiceMode\)/)
    expect(aiServiceSrc).toMatch(/buildSystemMessage\(base, runtimeContext, dbContext, options\?\.voiceMode \?\? false, adminGuide\)/)
  })

  it('buildSystemMessage แนบบล็อกคู่มือท้าย system message เมื่อมีค่า', () => {
    expect(aiServiceSrc).toMatch(/adminGuide = ''/)
    expect(aiServiceSrc).toContain('--- SITE USAGE GUIDE (teacher mode — the user is shop staff/tenant; teach, never act for them) ---')
  })

  it('ไม่แตะ timeout/fallback guard เดิม (Chat-hang guard คงเดิมทุกค่า)', () => {
    expect(aiServiceSrc).toContain('export const CHAT_ATTEMPT_TIMEOUT_MS = 30_000')
    expect(aiServiceSrc).toContain('export const CHAT_TOTAL_TIMEOUT_MS = 60_000')
    expect(aiServiceSrc).toContain('export const CHAT_STREAM_IDLE_TIMEOUT_MS = 20_000')
    expect(aiServiceSrc).toContain('export const CHAT_CONTEXT_TIMEOUT_MS = 8_000')
  })
})

describe('R214 Layout — บัญชีไรเดอร์ไม่เห็นโฟลตติ้ง Talk to Bite', () => {
  it('มาสคอตลอยถูกซ่อนด้วย isRiderRole (role === rider) นอกเหนือจาก /admin* + /rider*', () => {
    expect(layoutSrc).toContain("const isRiderRole = useAuthStore((s) => s.role) === 'rider'")
    // R252: เพิ่มเงา !isChatPage (หน้าแชท Talk to Bite ไม่มีมาสคอตลอยซ้อน) — เงื่อนไข role เดิมยังอยู่
    expect(layoutSrc).toContain('{!isLoginArea && !isOpsArea && !isRiderRole && !isChatPage && <BiteMascot activeSection={activeSection} />}')
    expect(layoutSrc).toContain("from '@/store/authStore'")
  })
})
