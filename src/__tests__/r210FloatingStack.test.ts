// ============================================
// Bite Me Baby — UXSWEEP P1-2 (R210) ชั้นองค์ประกอบลอยด้านล่างต้องไม่เกยกัน
//   เดิม: 4 ชั้นแข่งพื้นที่ล่างจอคนละค่าตาย — วงกลม FloatingCart ทับปุ่มชำระเงินของ
//   StickyCartBar บนมือถือ · PushPermissionPrompt (bottom-24) ทับแถบตะกร้า ·
//   PwaInstallBanner ยกแค่พอ BottomNav ไม่พ้น StickyCartBar · BiteMascot ลอยทับ
//   พื้นที่ปฏิบัติการ admin/rider (z-95 > drawer z-50)
//   แก้: ใช้ตัวแปรวัดจริง --bmb-bottom-nav-h/--bmb-sticky-h ชุดเดียวกันทุกชั้น +
//   ซ่อนวงกลมตะกร้าบนจอแคบที่ StickyBar แทนที่ + ซ่อนมาสคอตในพื้นที่ปฏิบัติการ
// ============================================
import { describe, it, expect } from 'vitest'
import indexCssSrc from '../index.css?raw'
import pushPromptSrc from '../components/notification/PushPermissionPrompt.tsx?raw'
import pwaInstallSrc from '../components/PwaInstallBanner.tsx?raw'
import layoutSrc from '../components/layout/Layout.tsx?raw'

describe('R210 P1-2 — floating stack ใช้ตัวแปรวัดจริงชุดเดียว ไม่ใช้ค่าตายแข่งกัน', () => {
  it('PushPermissionPrompt ลอยเหนือ BottomNav+StickyCartBar ด้วยตัวแปรวัดจริง (ไม่มี bottom-24)', () => {
    expect(pushPromptSrc).toContain("bottom: 'calc(var(--bmb-bottom-nav-h, 0px) + var(--bmb-sticky-h, 0px) + 16px)'")
    expect(pushPromptSrc).not.toContain('bottom-24')
  })

  it('ปุ่มใน PushPrompt ใช้ btn-sm พื้น 44px จริง (ไม่มี !min-h-0 กดให้ต่ำกว่ามาตรฐานสัมผัส)', () => {
    expect(pushPromptSrc).not.toContain('!min-h-0')
    expect(pushPromptSrc).toContain('btn btn-primary btn-sm flex-1')
    expect(pushPromptSrc).toContain('btn btn-outline btn-sm')
  })

  it('PwaInstallBanner ยกเหนือทั้งสองแถบด้วยตัวแปรวัดจริง (เลิกค่าตาย 4.75rem)', () => {
    expect(pwaInstallSrc).toContain("paddingBottom: 'calc(var(--bmb-bottom-nav-h, 0px) + var(--bmb-sticky-h, 0px) + 16px)'")
    expect(pwaInstallSrc).not.toContain('4.75rem')
  })

  it('วงกลม FloatingCart: bottom ใช้ตัวแปรวัดจริง + ซ่อนบนจอแคบที่ StickyCartBar (md:hidden) แทนที่', () => {
    expect(indexCssSrc).toMatch(/\.floating-cart\s*\{[^}]*bottom:\s*calc\(var\(--bmb-bottom-nav-h, 64px\) \+ 16px\)/)
    expect(indexCssSrc).toMatch(/@media \(max-width: 767px\)\s*\{\s*\.floating-cart\s*\{\s*display:\s*none;/)
  })

  it('BiteMascot ไม่ลอยในพื้นที่ปฏิบัติการ /admin/* และ /rider*', () => {
    expect(layoutSrc).toContain("const isOpsArea = isAdminArea || location.pathname.startsWith('/rider')")
    // R214 (Owner): บัญชีไรเดอร์ (role='rider') ไม่เห็นโฟลตติ้ง Talk to Bite ทุกหน้า — เงื่อนไขเพิ่มจากเดิม
    // R252 (Owner 2027-01-01): เพิ่มเงา !isChatPage — หน้าแชท Talk to Bite ต้องไม่มีมาสคอตลอยซ้อน
    // (เหลือแค่แบนเนอร์เตือนออกแอพภายนอก) · เจตนาเดิม (ซ่อนตาม role/พื้นที่) ยังอยู่ครบ
    expect(layoutSrc).toContain('{!isLoginArea && !isOpsArea && !isRiderRole && !isChatPage && <BiteMascot activeSection={activeSection} />}')
  })
})
