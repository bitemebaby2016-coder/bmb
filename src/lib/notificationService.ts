// ============================================
// Bite Me Baby — Notification service (NOT-01, migration 021)
// Channels: Transactional / Marketing / Bite / Operational — each toggleable.
// ============================================

import { supabase } from './supabase'

export const NOTIFICATION_CHANNELS = ['Transactional', 'Marketing', 'Bite', 'Operational'] as const
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number]

export interface NotificationRow {
  id: string
  title: string
  message: string
  category: NotificationChannel
  is_read: boolean
  created_at: string
  notification_type?: string | null
}

export interface NotificationPrefs {
  channels: Record<NotificationChannel, boolean>
}

export const DEFAULT_CHANNEL_STATE: Record<NotificationChannel, boolean> = {
  Transactional: true,
  Marketing: true,
  Bite: true,
  Operational: true,
}

/** Publish a notification (server resolves the actor's customer row + channel pref). */
export async function createNotification(params: {
  title: string
  message: string
  category: NotificationChannel
  customerId?: string
}): Promise<{ id: string | null; suppressed: boolean } | null> {
  const { data, error } = await supabase.rpc('create_notification', {
    p_title: params.title,
    p_message: params.message,
    p_category: params.category,
    p_customer_id: params.customerId ?? null,
  })
  if (error) {
    console.warn('[Notification] create failed:', error.message)
    return null
  }
  return data as unknown as { id: string | null; suppressed: boolean }
}

/** Toggle a channel on/off. */
export async function setNotificationPref(channel: NotificationChannel, enabled: boolean): Promise<Record<NotificationChannel, boolean> | null> {
  const { data, error } = await supabase.rpc('set_notification_pref', { p_channel: channel, p_enabled: enabled })
  if (error) return null
  return (data as unknown as { channels: Record<NotificationChannel, boolean> }).channels ?? null
}

/** Read own notifications (RLS own/admin), grouped by channel. */
export async function getMyNotifications(): Promise<NotificationRow[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('id,title,message,category,is_read,created_at,notification_type')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return []
  return (data ?? []) as NotificationRow[]
}

/**
 * แถวที่ไม่มีอยู่ในเซิร์ฟเวอร์เลย (สร้างในเครื่องนี้เท่านั้น — triggerEvent/addNotification
 * ใน ปัจจุบัน id ขึ้นต้น `notif-` ซึ่งชนกับแถวจริงจาก m161 ได้) จึงต้องมีเครื่องหมายชัด:
 * store ติด `__local: true` ให้แถวเหล่านี้ ดังนั้น service จึงตัดสิน "local-only" จาก
 * เครื่องหมายนี้ ไม่ใช่ prefix ของ id (แถวจริง notif-* จากเซิร์ฟเวอร์ต้องบันทึกผ่าน RPC)
 */
export function isLocalOnlyNotificationId(id: string): boolean {
  return id.startsWith('__local:')
}

/**
 * Mark one own notification as read — server-authoritative persistence ผ่าน RPC
 * `mark_notifications_read` (migration 265): RLS เดิมบน notifications มีแค่ SELECT
 * ของตัวเอง → UPDATE ตรง ๆ โดนกรองเงียบ 0 แถวโดยไม่ error (ตัวเลขเด้งกลับทุกโพลล์).
 * RPC คืนจำนวนแถวที่แก้จริง — จริงต้อง > 0 เสมอสำหรับแถวที่มีอยู่และอยู่ในสิทธิ์
 * (แถวที่อ่านแล้วก่อนหน้า = 0 ก็ถือว่า "อ่านแล้ว" จริงแล้ว คืน true ได้).
 * แถวเฉพาะเครื่องไม่มีในเซิร์ฟเวอร์: คืน false ให้ store เคลียร์เฉพาะในเครื่องเอง.
 */
export async function markNotificationRead(id: string): Promise<boolean> {
  if (isLocalOnlyNotificationId(id)) return false
  const { data, error } = await supabase.rpc('mark_notifications_read', { p_ids: [id] })
  if (error) return false
  const updated = (data as unknown as { updated?: number } | null)?.updated
  return typeof updated === 'number' && updated >= 0
}

/**
 * Mark ALL own unread notifications as read — server-authoritative batch ผ่าน RPC
 * เดียวกัน (p_ids ว่าง = ทุกแถวที่อยู่ในสิทธิ์ของผู้เรียก).
 * คืนผล `{ ok, updated }` — store ต้องเคลียร์ badge เฉพาะเมื่อ ok จริงเท่านั้น
 * (false PASS แบบเดิม = เช็กแค่ error บน UPDATE ที่โดน RLS กรองเงียบ 0 แถว).
 */
export async function markAllNotificationsRead(): Promise<{ ok: boolean; updated: number }> {
  const { data, error } = await supabase.rpc('mark_notifications_read', { p_ids: null })
  if (error) return { ok: false, updated: 0 }
  const updated = (data as unknown as { updated?: number } | null)?.updated
  return typeof updated === 'number' ? { ok: true, updated } : { ok: false, updated: 0 }
}