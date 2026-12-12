// ============================================
// Bite Me Baby — R205 (เฟส 2) Push UI ที่ขาด (ไม่แตะ backend ตามมติ Owner)
//   ตรวจของเดิมแล้ว: NotificationCenterPage มีสวิตช์ Web Push + สถานะอยู่แล้ว (ไม่ใช่ไม่มี)
//   ที่ขาดจริง: (1) error copy สองชุดคนละความละเอียด (prompt ละเอียด / ศูนย์แจ้งเตือนรวม ERR_VAPID
//   ปน ERR_DISABLED) → รวมเป็น pushErrorCopyThai แหล่งเดียวใน pushService
//   (2) ผู้ใช้เห็นสถานะเฉพาะเครื่องนี้ ไม่เห็นอุปกรณ์อื่นของบัญชีเดียวกัน → แสดง listMyPushSubscriptions
//   (3) แอดมินตั้งคีย์ได้แล้ว (R204) แต่ไม่มีเช็กลิสต์บอกว่าต้องครบอะไรบ้างแจ้งเตือนถึงจะขึ้น
// ============================================
import { describe, it, expect } from 'vitest'
import pushServiceSrc from '../lib/pushService.ts?raw'
import promptSrc from '../components/notification/PushPermissionPrompt.tsx?raw'
import centerSrc from '../pages/NotificationCenterPage.tsx?raw'
import settingsSrc from '../pages/admin/AdminSettings.tsx?raw'

describe('R205 เฟส 2 — ข้อความ Push error แหล่งเดียว', () => {
  it('pushService เป็นเจ้าของ pushErrorCopyThai ครบทุกเคสที่บอกทางแก้', () => {
    expect(pushServiceSrc).toContain('export function pushErrorCopyThai(error: string): string')
    for (const code of ['ERR_PERMISSION_DENIED', 'ERR_PUSH_DISABLED', 'ERR_NO_VAPID_KEY', 'ERR_NO_SERVICE_WORKER']) {
      expect(pushServiceSrc).toContain(`error === '${code}'`)
    }
  })

  it('prompt และศูนย์แจ้งเตือนใช้ copy กลางตัวเดียวกัน (ไม่มีสำเนาเฉพาะหน้า)', () => {
    expect(promptSrc).toContain('pushErrorCopyThai')
    expect(promptSrc).not.toContain('function pushErrorCopy(error: string)')
    expect(centerSrc).toContain('setPushMessage(pushErrorCopyThai(r.error))')
  })
})

describe('R205 เฟส 2 — ผู้ใช้เห็นอุปกรณ์ของตัวเอง + แอดมินเห็นเช็กลิสต์', () => {
  it('NotificationCenter แสดงรายการอุปกรณ์ที่ลงทะเบียนกับบัญชี (listMyPushSubscriptions)', () => {
    expect(centerSrc).toContain('listMyPushSubscriptions()')
    expect(centerSrc).toContain('data-testid="push-devices"')
    expect(centerSrc).toContain('อุปกรณ์ที่รับแจ้งเตือนกับบัญชีนี้')
    expect(centerSrc).toContain('ยังไม่เคยส่งสำเร็จ')
  })

  it('AdminSettings การ์ด Push มีเช็กลิสต์เงื่อนไขครบแบบมีเงื่อนไขตามค่าจริง', () => {
    expect(settingsSrc).toContain('data-testid="push-config-checklist"')
    expect(settingsSrc).toContain('ศูนย์แจ้งเตือน')
    expect(settingsSrc).toContain('VAPID_PRIVATE_KEY')
    expect(settingsSrc).toContain('503')
  })
})
