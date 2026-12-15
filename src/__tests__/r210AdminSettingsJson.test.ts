// ============================================
// Bite Me Baby — UXSWEEP P0-3 (R210) ช่อง JSON เวลาเปิด-ปิดสาขาไม่กลืนคีย์สโตรกเงียบ
//   เดิม: textarea value=JSON.stringify(branchHours) + onChange try-parse catch {}
//   → พิมพ์ JSON ไม่สมบูรณ์กลางคัน = ข้อความเด้งกลับทันที ไม่มี feedback และอาจบันทึก
//   ค่าเก่าโดยเข้าใจว่าบันทึกค่าใหม่แล้ว
//   แก้: ข้อความดิบเป็น state ของตัวเอง (branchHoursText) + error โชว์ใต้ช่อง +
//   บันทึก parse จากข้อความจริงเท่านั้น ไม่สมบูรณ์ = toast error และไม่บันทึก
// ============================================
import { describe, it, expect } from 'vitest'
import adminSettingsSrc from '../pages/admin/AdminSettings.tsx?raw'

describe('R210 P0-3 — ช่อง JSON เวลาเปิด-ปิด: ข้อความดิบไม่หาย + error โชว์ + กันบันทึกค่าค้างเก่า', () => {
  it('textarea ผูกข้อความดิบ branchHoursText ไม่ใช่ JSON.stringify ของ state โดยตรง', () => {
    expect(adminSettingsSrc).toContain('const [branchHoursText, setBranchHoursText] = useState(\'\')')
    expect(adminSettingsSrc).toContain('value={branchHoursText}')
    expect(adminSettingsSrc).not.toContain('value={JSON.stringify(branchHours, null, 2)}')
    expect(adminSettingsSrc).toContain('data-testid="branch-hours-textarea"')
  })

  it('parse ไม่ผ่านต้องโชว์ error ใต้ช่อง (ไม่ใช่ catch {} เงียบ)', () => {
    expect(adminSettingsSrc).toContain('setBranchHoursError(\'JSON ยังไม่สมบูรณ์')
    expect(adminSettingsSrc).toContain('data-testid="branch-hours-error"')
    expect(adminSettingsSrc).not.toContain('catch {} }} placeholder')
  })

  it('ตอนบันทึก parse จากข้อความจริง — ไม่สมบูรณ์ = toast error และ return ไม่บันทึก', () => {
    expect(adminSettingsSrc).toContain('parsedHours = JSON.parse(branchHoursText)')
    expect(adminSettingsSrc).toContain("showToast('บันทึกไม่สำเร็จ: เวลาเปิด-ปิด (JSON) ยังไม่สมบูรณ์', 'error')")
    expect(adminSettingsSrc).toContain('operating_hours: parsedHours')
  })

  it('โหลดค่าเดิมเข้า branchHoursText ให้แก้ต่อได้', () => {
    expect(adminSettingsSrc).toContain('setBranchHoursText(JSON.stringify(defaultBranch.operating_hours || {}, null, 2))')
  })
})
