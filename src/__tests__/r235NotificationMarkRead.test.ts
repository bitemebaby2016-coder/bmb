// ============================================
// Bite Me Baby — R235 (Owner 2026-12-27 "ทำไมแจ้งเตือนมีปัญหา"):
// ตัวเลขบนกระดิ่งค้าง (ภาพสด = 7) ทั้งที่กดอ่านแล้ว — ต้นเหตุพิสูจน์จากโค้ด+RLS:
//   ① ตาราง notifications มี RLS แค่ SELECT ของตัวเอง (m021 notifications_own_read)
//      ส่วน UPDATE ผ่านได้เฉพาะ notifications_admin (is_admin = admin|owner — m146)
//      → ลูกค้า/ไรเดอร์/บทบาทเฉพาะทางกดอ่าน = UPDATE โดนกรองเงียบ 0 แถว ไม่ error
//   ② client เดิมเช็กแค่ error จึงตีว่า "สำเร็จ" (false PASS) → โพลล์ 20 วิ ดึง
//      is_read=false กลับมา ตัวเลขเด้งคืนตลอด
//   ③ แถวเฉพาะเครื่องจาก triggerEvent/addNotification ใช้ prefix `notif-` ชนกับแถว
//      จริงจาก m161 และถูกนับปนใน badge เดียวกับแถวเซิร์ฟเวอร์
//   ④ หน้าแจ้งเตือนกลาง (/notifications) กดรายการแล้วเด้งหน้าอย่างเดียว ไม่บันทึกอ่าน
// แก้: migration 265 RPC `mark_notifications_read` (ตรวจสิทธิ์ฝั่งเซิร์ฟเวอร์ คืน
//   จำนวนแถวที่แก้จริง) + service ใช้ RPC/เช็ก updated จริง + store แยกแถวเฉพาะเครื่อง
//   ด้วย `__local:` + หน้าแจ้งเตือนกลางบันทึกอ่านจริง + ปุ่มอ่านทั้งหมด
// ============================================

import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpcMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...a: unknown[]) => rpcMock(...a), from: vi.fn() },
  supabaseAdmin: null,
  default: null,
}))

import { useNotificationStore } from '@/store/notificationStore'
import {
  markNotificationRead,
  markAllNotificationsRead,
  isLocalOnlyNotificationId,
} from '@/lib/notificationService'
import mig265 from '../../supabase/migrations/265_notification_mark_read_r235.sql?raw'
import centerSrc from '@/pages/NotificationCenterPage.tsx?raw'

beforeEach(() => {
  rpcMock.mockReset()
  useNotificationStore.setState({ notifications: [], unreadCount: 0 })
})

describe('R235 — notificationService ผ่าน RPC mark_notifications_read (migration 265)', () => {
  it('markNotificationRead เรียก RPC ด้วย p_ids=[id] และคืน true เมื่อ updated เป็นตัวเลขจริง', async () => {
    rpcMock.mockResolvedValueOnce({ data: { ok: true, updated: 1 }, error: null })
    expect(await markNotificationRead('evt-a')).toBe(true)
    expect(rpcMock).toHaveBeenCalledWith('mark_notifications_read', { p_ids: ['evt-a'] })
  })

  it('markNotificationRead คืน false เมื่อ RPC error (ห้าม fake PASS แบบเดิม)', async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'boom' } })
    expect(await markNotificationRead('evt-a')).toBe(false)
  })

  it('markNotificationRead คืน false เมื่อ updated ไม่ใช่ตัวเลข (ตอบแปลก = ยังไม่บันทึกจริง)', async () => {
    rpcMock.mockResolvedValueOnce({ data: { ok: true }, error: null })
    expect(await markNotificationRead('evt-a')).toBe(false)
  })

  it('แถวเฉพาะเครื่อง (__local:) ไม่ยิงเซิร์ฟเวอร์เลย — คืน false ให้ store เคลียร์ในเครื่อง', async () => {
    expect(isLocalOnlyNotificationId('__local:notif-1')).toBe(true)
    // แถวจริงจาก m161 ก็ขึ้นต้น notif- แต่ไม่ใช่ local-only
    expect(isLocalOnlyNotificationId('notif-12345-abc')).toBe(false)
    expect(await markNotificationRead('__local:notif-1')).toBe(false)
    expect(rpcMock).not.toHaveBeenCalled()
  })

  it('markAllNotificationsRead ส่ง p_ids=null และคืน {ok, updated} ตามจำนวนจริง', async () => {
    rpcMock.mockResolvedValueOnce({ data: { ok: true, updated: 7 }, error: null })
    expect(await markAllNotificationsRead()).toEqual({ ok: true, updated: 7 })
    expect(rpcMock).toHaveBeenCalledWith('mark_notifications_read', { p_ids: null })
  })

  it('markAllNotificationsRead คืน {ok:false} เมื่อ RPC error หรือตอบไม่มี updated', async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'nope' } })
    expect(await markAllNotificationsRead()).toEqual({ ok: false, updated: 0 })
    rpcMock.mockResolvedValueOnce({ data: { ok: true }, error: null })
    expect(await markAllNotificationsRead()).toEqual({ ok: false, updated: 0 })
  })
})

describe('R235 — migration 265: RPC ตรวจสิทธิ์ฝั่งเซิร์ฟเวอร์ คืน updated จริง', () => {
  it('มี RPC mark_notifications_read แบบ SECURITY DEFINER + search_path ล็อก', () => {
    expect(mig265).toContain('CREATE OR REPLACE FUNCTION public.mark_notifications_read(p_ids text[] DEFAULT NULL)')
    expect(mig265).toContain('SECURITY DEFINER')
    expect(mig265).toContain('SET search_path = public')
  })

  it('ไม่ล็อกอิน = RAISE ERR_NOT_AUTHENTICATED', () => {
    expect(mig265).toContain("RAISE EXCEPTION 'ERR_NOT_AUTHENTICATED'")
  })

  it('แก้ได้เฉพาะแถวของตัวเอง (user_id/customer_id) — ห้ามแตะแถวคนอื่น', () => {
    expect(mig265).toContain('OR n.user_id = v_uid')
    expect(mig265).toContain('OR (v_customer_id IS NOT NULL AND n.customer_id = v_customer_id)')
    expect(mig265).toContain('WHERE user_id = v_uid')
  })

  it('ทีมงาน (11 บทบาท) แก้แถวงานภายในร่วมกัน (customer_id/user_id เป็น NULL) ได้', () => {
    expect(mig265).toContain("'owner', 'admin', 'staff', 'pos', 'kitchen', 'inventory', 'finance'")
    expect(mig265).toContain("'marketing', 'support', 'auditor', 'developer'")
    expect(mig265).toContain('OR (v_is_team AND n.customer_id IS NULL AND n.user_id IS NULL)')
  })

  it('is_admin() (= admin|owner — m146) แก้ได้ทุกแถวตาม policy เดิม notifications_admin', () => {
    expect(mig265).toContain('v_can_all := COALESCE(public.is_admin(), false)')
    expect(mig265).toContain('AND (v_can_all')
  })

  it('คืนจำนวนแถวที่แก้จริง (GET DIAGNOSTICS ROW_COUNT → updated) และแก้เฉพาะ is_read=false', () => {
    expect(mig265).toContain('GET DIAGNOSTICS v_count = ROW_COUNT')
    expect(mig265).toContain("jsonb_build_object('ok', true, 'updated', v_count")
    expect(mig265).toContain('WHERE n.is_read = false')
  })

  it('cap ids ที่ 200 กันส่งก้อนใหญ่ · REVOKE anon/PUBLIC + GRANT authenticated เท่านั้น', () => {
    expect(mig265).toContain('v_ids := v_ids[1:200]')
    expect(mig265).toContain('REVOKE ALL ON FUNCTION public.mark_notifications_read(text[]) FROM PUBLIC, anon')
    expect(mig265).toContain('GRANT EXECUTE ON FUNCTION public.mark_notifications_read(text[]) TO authenticated')
  })

  it('มี marker R235 + self-check ใน migration', () => {
    expect(mig265).toContain('R235 mark_notifications_read')
    expect(mig265).toContain('265 PASS: mark_notifications_read applied')
  })
})

describe('R235 — store: แถวเฉพาะเครื่องแยกชัด ไม่ปนแถวเซิร์ฟเวอร์', () => {
  it('triggerEvent สร้างแถว __local: และเคลียร์ในเครื่องได้โดยไม่ยิงเซิร์ฟเวอร์', async () => {
    useNotificationStore.getState().triggerEvent('order_confirmed', { orderNumber: 'BMB-1' })
    const created = useNotificationStore.getState().notifications[0]
    expect(created.id.startsWith('__local:')).toBe(true)
    expect(useNotificationStore.getState().unreadCount).toBe(1)
    rpcMock.mockReset()
    await useNotificationStore.getState().markServerAsRead(created.id)
    expect(useNotificationStore.getState().notifications[0].is_read).toBe(true)
    expect(useNotificationStore.getState().unreadCount).toBe(0)
    expect(rpcMock).not.toHaveBeenCalled()
  })

  it('addNotification ก็ใช้ __local: เช่นกัน', () => {
    useNotificationStore.getState().addNotification({ title: 't', body: 'b', type: 'system' } as never)
    expect(useNotificationStore.getState().notifications[0].id.startsWith('__local:')).toBe(true)
  })

  it('markAllAsReadServer: RPC สำเร็จ → badge 0 (รวมแถวเฉพาะเครื่อง) · ล้ม → badge คงเดิม', async () => {
    useNotificationStore.getState().hydrateServerNotifications([
      { id: 'evt-1', title: 't', message: 'm', is_read: false, created_at: '2026-12-27T00:00:00Z', notification_type: 'ORDER_CREATED' },
    ])
    useNotificationStore.getState().triggerEvent('order_placed', { orderNumber: 'BMB-2' })
    expect(useNotificationStore.getState().unreadCount).toBe(2)

    rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'down' } })
    expect(await useNotificationStore.getState().markAllAsReadServer()).toBe(false)
    expect(useNotificationStore.getState().unreadCount).toBe(2)

    rpcMock.mockResolvedValueOnce({ data: { ok: true, updated: 1 }, error: null })
    expect(await useNotificationStore.getState().markAllAsReadServer()).toBe(true)
    expect(useNotificationStore.getState().unreadCount).toBe(0)
    expect(useNotificationStore.getState().notifications.every((n) => n.is_read)).toBe(true)
  })
})

describe('R235 — NotificationCenterPage: กดอ่านบันทึกจริง + ปุ่มอ่านทั้งหมด', () => {
  it('กดรายการ = markNotificationRead ก่อนเด้งหน้า (เดิมเด้งอย่างเดียวไม่บันทึก)', () => {
    expect(centerSrc).toContain('const ok = await markNotificationRead(n.id)')
    expect(centerSrc).toContain('onClick={() => void handleReadOne(n)}')
  })

  it('มีปุ่มอ่านทั้งหมดที่เรียก markAllNotificationsRead + ซิงก์ badge กรณีสำเร็จเท่านั้น', () => {
    expect(centerSrc).toContain('data-testid="notif-center-mark-all"')
    expect(centerSrc).toContain('const res = await markAllNotificationsRead()')
    expect(centerSrc).toContain("if (!res.ok) return")
  })
})

