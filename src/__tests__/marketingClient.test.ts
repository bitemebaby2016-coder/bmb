// ============================================
// Bite Me Baby — Marketing Part C client guarantees (2026-10-22)
// ============================================
// ทุกแท็บของ AdminMarketing ต่อของจริง — พฤติกรรม server พิสูจน์ใน SQL contract 137
// (G1-G3: คนอนุมัติก่อนตั้งเวลา) แล้ว; ชุดนี้คุม client ไม่ให้เล็ดลอดของปลอม
// NOTE: ไฟล์นี้ต้องเป็น `.ts` — vitest include pattern รับเฉพาะ .js/.ts (ไม่รับ .tsx)
// Tab layout: overview → marketing_promotion → approval_schedule → report_settings (4 tab)
import { describe, it, expect } from 'vitest'
import adminMarketingSrc from '../lib/adminMarketing.ts?raw'
import adminMarketingPageSrc from '../pages/admin/AdminMarketing.tsx?raw'
import contentApprovalSrc from '../lib/contentApproval.ts?raw'
import imageGenSrc from '../../supabase/functions/image-gen/index.ts?raw'
import workerSrc from '../../supabase/functions/automation-worker/index.ts?raw'
import enqueueSrc from '../../supabase/functions/queue-enqueue/index.ts?raw'
import dispatcherSrc from '../../supabase/functions/queue-dispatcher/index.ts?raw'
import schedulerSrc from '../../.github/workflows/automation-scheduler.yml?raw'
import contractSrc from '../../e2e/contracts_137_marketing_posts.sql?raw'

describe('Part C · วงจรโพสต์ = ของจริงทุกชั้น', () => {
  it('adminMarketing ผูก content_approvals + marketing_posts + RPC จริง', () => {
    expect(adminMarketingSrc).toContain('submitContentForApproval')
    expect(adminMarketingSrc).toContain("rpc('marketing_schedule_post'")
    expect(adminMarketingSrc).toContain("rpc('marketing_save_rules'")
    expect(adminMarketingSrc).toContain('order_items') // best-seller จริง
  })

  it('contract 137 ครอบ G1-G3 (คนอนุมัติก่อนตั้งเวลา — พิสูจน์บน PG แล้ว)', () => {
    for (const g of ['PASS G1', 'PASS G2', 'PASS G3']) expect(contractSrc).toContain(g)
    expect(contractSrc).toContain('ERR_APPROVAL_REQUIRED')
  })

  it('หน้า 4 แท็บอ่าน/เขียนผ่านตารางจริง — ไม่มีข้อมูลจำลอง/ของปลอม', () => {
    // testid สร้างจาก template `mk-tab-${t.id}` — ตรวจว่าครบทุก tab id
    expect(adminMarketingPageSrc).toContain('mk-tab-')
    for (const id of ["id: 'overview'", "id: 'marketing_promotion'", "id: 'approval_schedule'", "id: 'floating_ad'", "id: 'report_settings'"]) {
      expect(adminMarketingPageSrc).toContain(id)
    }
    // Tab เก่าถูกยุบรวม (R205 เฟส F: floating_ad แยกกลับเป็นแท็บเฉพาะของตัวเองตามมติ Owner)
    expect(adminMarketingPageSrc).not.toContain("id: 'foundation'")
    expect(adminMarketingPageSrc).not.toContain("id: 'growth'")
    expect(adminMarketingPageSrc).not.toContain("id: 'planner'")
    expect(adminMarketingPageSrc).not.toContain("id: 'studio'")
    expect(adminMarketingPageSrc).not.toContain("id: 'approval'")
    expect(adminMarketingPageSrc).not.toContain("id: 'schedule'")
    expect(adminMarketingPageSrc).not.toContain("id: 'rules'")
    expect(adminMarketingPageSrc).not.toContain("id: 'analytics'")
    // R205 เฟส F (Owner อนุมัติ): floating_ad แยกเป็นแท็บที่ 5 ของตัวเอง (เดิมยุบในรายงาน&ตั้งค่า)
    expect(adminMarketingPageSrc).toContain("id: 'floating_ad'")
    expect(adminMarketingPageSrc).not.toContain("id: 'ai'")
    expect(adminMarketingPageSrc).not.toContain("AdminAiStudio")
    expect(adminMarketingPageSrc).not.toContain("'calendar'")
    // MkTab testids ใช้ template literal — เช็ค presence ของ template และ label
    expect(adminMarketingPageSrc).toContain('mk-tab-${t.id}')
    // ตรวจสอบ TABS array มี labels ไทย
    expect(adminMarketingPageSrc).toContain('ภาพรวม')
    expect(adminMarketingPageSrc).toContain('การตลาด & โปรโมชั่น')
    expect(adminMarketingPageSrc).toContain('อนุมัติ & ตั้งเวลา')
    expect(adminMarketingPageSrc).toContain('รายงาน & ตั้งค่า')
    // Inner tabs ภายในแท็บการตลาด & โปรโมชั่น
    expect(adminMarketingPageSrc).toContain('mk-marketing-inner-tabs')
    expect(adminMarketingPageSrc).toContain('mk-inner-tab-${t.id}')
    for (const label of ['สินค้าขายดี', 'เมนูทั้งหมด', 'แผนการตลาด', 'โต & วัดผล', 'สร้างภาพ']) {
      expect(adminMarketingPageSrc).toContain(label)
    }
    expect(adminMarketingPageSrc).toContain('marketing_posts')
    expect(adminMarketingPageSrc).not.toContain('mock')
    expect(adminMarketingPageSrc).not.toContain('FAKE_')
  })

  it('อนุมัติ != ตั้งเวลา != เผยแพร่ — แยกปุ่ม/สถานะชัดเจน', () => {
    expect(adminMarketingPageSrc).toContain('handleApprove')
    expect(adminMarketingPageSrc).toContain('handleSchedule')
    expect(adminMarketingPageSrc).toContain('handleReject')
  })
})

describe('Part C · E5/E6 image-gen (คีย์ server-side + 3 สไตล์)', () => {
  it('EF ใช้ preset จริง + 3 สไตล์ + เช็ค admin + อัปโหลด site_assets', () => {
    expect(imageGenSrc).toContain('KIND_PRESETS')
    expect(imageGenSrc).toContain('STYLE_MODIFIERS')
    for (const s of ['realistic', 'illustration', 'poster']) expect(imageGenSrc).toContain(s)
    expect(imageGenSrc).toContain('isAdmin')
    expect(imageGenSrc).toContain('site-assets')
  })

  it('คีย์ OpenRouter อยู่ฝั่ง server เท่านั้น (ไม่มีในโค้ด client)', () => {
    expect(imageGenSrc).toContain('OPENROUTER_API_KEY')
    expect(adminMarketingPageSrc).not.toContain('sk-or-')
  })
})

describe('Part C · marketing_publish job = allowlist + dispatcher + worker + scheduler ครบ', () => {
  it('ทุกจุดที่ต้องแตะตามกติกา queue (allowlist+payload+idempotency)', () => {
    expect(enqueueSrc).toContain('marketing_publish')
    expect(dispatcherSrc).toContain('marketing_publish')
    expect(workerSrc).toContain('runMarketingPublish')
    expect(workerSrc).toContain('marketing_publish')
  })

  it('worker ก่อนยิงโพสต์ต้องเช็ค approval ซ้ำเสมอ (ห้ามโพสต์ก่อนคนอนุมัติ)', () => {
    expect(workerSrc).toContain("apStatus !== 'approved'")
    expect(workerSrc).toContain('social-publish-worker')
  })

  it('scheduler มี job รายชั่วโมงของ marketing_publish (ไม่สร้างไฟล์ใหม่)', () => {
    expect(schedulerSrc).toContain('hourly-marketing')
    expect(schedulerSrc).toContain('marketing_publish_enqueue')
    expect(schedulerSrc).toContain('marketing_publish_dispatch')
  })
})

describe('R93 (Owner 2026-11-12) · คิวอนุมัติต้องไม่ว่างเงียบ + โพสต์รออนุมัติแก้ไข/ลบได้', () => {
  it('contentApproval select คอลัมน์จริง reviewed_by (ของเดิม reviewer_id = คอลัมน์ไม่มีจริง → 400 เงียบ → คิวว่างหลอก)', () => {
    // พิสูจน์ DB จริง: information_schema ไม่มี reviewer_id — มี reviewed_by (e2e/_r93_probe2.cjs)
    expect(contentApprovalSrc).toContain('reviewed_by')
    expect(contentApprovalSrc).not.toContain('reviewer_id')
    // ห้ามกลืน error เงียบแบบเดิม (if (error) return [] แบบไม่ log)
    expect(contentApprovalSrc).toMatch(/console\.warn\('\[contentApprovals\] list/)
  })

  it('adminMarketing มี ลบ (ลบคู่คิว) + บันทึกแก้ไข (โพสต์ + คิวอนุมัติ)', () => {
    expect(adminMarketingSrc).toContain('export async function deleteMarketingPost')
    expect(adminMarketingSrc).toContain("from('content_approvals').delete()")
    expect(adminMarketingSrc).toContain('export async function updateMarketingPostDraft')
    expect(adminMarketingSrc).toContain('export async function updateContentApprovalDraft')
  })

  it('หน้ามีปุ่ม ✏️ แก้ไข + 🗑 ลบ ทั้งคิวอนุมัติและแท็บตั้งเวลา — บันทึกแก้ไขยังรออนุมัติ', () => {
    // คิวอนุมัติ: แก้ไข/ลบได้สำหรับทุกโพสต์ที่ไม่ใช่ published (ไม่ใช่แค่ pending_approval)
    expect(adminMarketingPageSrc).toContain("linked && (")
    // แท็บตั้งเวลา: แก้ไข/ลบได้สำหรับทุกโพสต์ที่ไม่ใช่ published (approved + scheduled + pending_approval + draft)
    expect(adminMarketingPageSrc).toContain("p.status !== 'published'")
    // ปุ่ม + flow แก้ไข (โหลดกลับฟอร์ม → บันทึกแก้ไข → ยังรออนุมัติ)
    expect(adminMarketingPageSrc).toContain('data-testid={`mk-edit-${p.id}`}')
    expect(adminMarketingPageSrc).toContain('data-testid={`mk-delete-${p.id}`}')
    expect(adminMarketingPageSrc).toContain('function startEditPost')
    expect(adminMarketingPageSrc).toContain('async function handleSaveEditPost')
    expect(adminMarketingPageSrc).toContain('ยังรออนุมัติเหมือนเดิม')
    expect(adminMarketingPageSrc).toContain("editingPostId ? handleSaveEditPost() : handleCreatePost()")
    expect(adminMarketingPageSrc).toContain('บันทึกแก้ไข (ยังรออนุมัติ)')
    // ลบต้องผ่าน confirm (กันกดพลาด) + เคลียร์ editing ถ้าลบอันที่กำลังแก้
    expect(adminMarketingPageSrc).toContain('window.confirm(`ลบโพสต์')
    expect(adminMarketingPageSrc).toContain('if (editingPostId === p.id) cancelEditPost()')
  })

  it('R93 extension (2026-11-12): Approval queue มี filter tabs (วันนี้/สัปดาห์/เดือน/ทั้งหมด)', () => {
    // Approval filter tabs - testid ใช้ template literal `mk-approval-filter-${f}`
    expect(adminMarketingPageSrc).toContain('mk-approval-filter-${f}')
    // Filter labels
    expect(adminMarketingPageSrc).toContain('📅 วันนี้')
    expect(adminMarketingPageSrc).toContain('สัปดาห์นี้')
    expect(adminMarketingPageSrc).toContain('เดือนนี้')
    expect(adminMarketingPageSrc).toContain('📋 ทั้งหมด')
    // Filter logic: shouldShowApproval function
    expect(adminMarketingPageSrc).toContain('shouldShowApproval')
    expect(adminMarketingPageSrc).toContain('getApprovalFilterRange')
    // Approval filter state
    expect(adminMarketingPageSrc).toContain('ApprovalFilter')
    expect(adminMarketingPageSrc).toContain("approvalFilter === 'today'")
  })
})