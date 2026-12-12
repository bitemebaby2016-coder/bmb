// ============================================
// Bite Me Baby — R204 Floating ที่อนุมัติแล้วไม่ขึ้น + แจ้งเตือน PWA ไม่ขึ้น
//   พิสูจน์จากโค้ด:
//   (1) Floating gate เดิมเทียบ URL รูป (approvedImages) กับ banner_image — approval ที่สร้าง
//       ก่อน R203 ไม่เคยแนบ image_url เข้าคิว → อนุมัติแล้วก็ไม่ผ่าน gate ตลอดกาล
//       แก้: gate ด้วย approval_id (approvedApprovalIds) เป็นหลัก, fallback รูปเดิมเมื่อไม่ส่ง ids
//       + HomePage โหลด id ของคิว approved banner ส่งเข้า resolver
//   (2) แจ้งเตือน PWA: คีย์สาธารณะ VAPID ไม่มีหน้าแอดมินให้ตั้งเลย (seed ใน migration 115
//       เป็นคีย์ว่าง) → enablePush คืน ERR_NO_VAPID_KEY เสมอถ้ายังไม่เคยเซ็ตใน DB
//       แก้: แผงการตั้งค่า push_config ใน AdminSettings (เฉพาะคีย์สาธารณะ — ส่วนตัวอยู่ EF secret)
//   (3) คำอธิบายแผงสร้างโค้ดบอกสองขั้นให้ตรง: อนุมัติ + เพิ่มการ์ดใน Floating Ad แล้วบันทึก
// ============================================
import { describe, it, expect } from 'vitest'
import resolverSrc from '../lib/floatingAdResolver.ts?raw'
import homeSrc from '../pages/HomePage.tsx?raw'
import settingsSrc from '../pages/admin/AdminSettings.tsx?raw'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'

describe('R204 — Floating gate ผูก approval_id (อนุมัติแล้วต้องขึ้น)', () => {
  it('resolver: approvedApprovalIds มี precedence เหนือ approvedImages', () => {
    expect(resolverSrc).toContain('approvedApprovalIds?: ReadonlySet<string>')
    expect(resolverSrc).toContain('if (!approvedApprovalIds.has(p.approval_id)) continue')
    expect(resolverSrc).toContain("else if (p.banner_image && approvedImages && !approvedImages.has(p.banner_image)) continue")
  })

  it('HomePage โหลด id+รูปของคิว banner ที่อนุมัติแล้ว และส่ง approvedApprovalIds เข้า resolver', () => {
    expect(homeSrc).toContain("select('id,image_url')")
    expect(homeSrc).toContain('setApprovedFloatAdApprovalIds(approvedIds)')
    expect(homeSrc).toContain('approvedApprovalIds: approvedFloatAdApprovalIds')
  })

  it('คำอธิบายแผงสร้างโค้ดบอกครบสองขั้น: อนุมัติ + เพิ่มการ์ด Floating Ad + บันทึก', () => {
    expect(marketingSrc).toContain('หลังอนุมัติแล้ว ต้องเพิ่มการ์ดโปรนี้ใน <b>Floating Ad</b> ด้านล่างของแท็บนี้')
    expect(marketingSrc).toContain('รายการว่าง → + เพิ่ม → 💾 บันทึก')
  })
})

describe('R204 — PWA Push ตั้งค่าได้จากหน้าแอดมิน (ไม่มี UI = เปิดแจ้งเตือนไม่ได้)', () => {
  it('AdminSettings มีการ์ด push_config (typed) พร้อมช่องคีย์สาธารณะ VAPID + สวิตช์เปิดระบบ', () => {
    expect(settingsSrc).toContain("'push_config',")
    expect(settingsSrc).toContain('data-testid="push-config-panel"')
    expect(settingsSrc).toContain('data-testid="push-config-vapid-public-key"')
    expect(settingsSrc).toContain('testId="push-config-toggle"')
    expect(settingsSrc).toContain('data-testid="save-push-config"')
    expect(settingsSrc).toContain("setBusinessSetting(PUSH_CONFIG_KEY, next)")
  })

  it('เตือนชัดเมื่อยังไม่มีคีย์สาธารณะ และห้ามให้วางคีย์ส่วนตัวในหน้านี้', () => {
    expect(settingsSrc).toContain('data-testid="push-config-key-warning"')
    expect(settingsSrc).toContain('ERR_NO_VAPID_KEY')
    expect(settingsSrc).toContain('คีย์ส่วนตัวห้ามวางที่นี่')
  })
})
