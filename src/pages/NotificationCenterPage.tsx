// ============================================
// Bite Me Baby — Notification Center (NOT-01)
// Groups notifications by channel with per-channel on/off toggles.
// ============================================

import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GlassCard } from '@/components/ui/GlassCard'
import { useAuthStore } from '@/store/authStore'
import { resolveNotificationRoute } from '@/lib/notificationLinks'
import {
  getMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  setNotificationPref,
  NOTIFICATION_CHANNELS,
  DEFAULT_CHANNEL_STATE,
  type NotificationRow,
  type NotificationChannel,
} from '@/lib/notificationService'
import { useNotificationStore } from '@/store/notificationStore'
import {
  enablePush,
  disablePush,
  getPushStatus,
  requestPushPermission,
  reregisterPushedSubscription,
  listMyPushSubscriptions,
  pushErrorCopyThai,
  type PushSubscriptionLike,
  type PushSubscriptionSummary,
} from '@/lib/pushService'
import { MascotBadge } from '@/components/MascotBadge'
// R21 Phase 3: โหลดล้มเหลวต้องฟ้อง + ลองใหม่ได้ (เดิมถ้า throw = ค้าง "กำลังโหลด…" ตลอดกาล)
import { LoadErrorBanner } from '@/components/ui/LoadErrorBanner'

const CHANNEL_ICON: Record<NotificationChannel, string> = {
  Transactional: '🧾',
  Marketing: '📣',
  Bite: '🤖',
  Operational: '⚙️',
}

/** ช่อง Bite ใช้มาสคอตน้อง Bite แทนอีโมจิหุ่นยนต์ */
function ChannelIcon({ channel }: { channel: NotificationChannel }) {
  if (channel === 'Bite') {
    return <MascotBadge pose="recommend" size="sm" alt="น้อง Bite" className="inline-block align-middle" />
  }
  return <span aria-hidden="true">{CHANNEL_ICON[channel]}</span>
}

export function NotificationCenterPage() {
  const [rows, setRows] = useState<NotificationRow[]>([])
  const [prefs, setPrefs] = useState<Record<NotificationChannel, boolean>>(DEFAULT_CHANNEL_STATE)
  const [loading, setLoading] = useState(true)
  // R21 Phase 3: แยก "โหลดไม่สำเร็จ" ออกจาก "ยังไม่มีข้อความ" + key สำหรับกดลองใหม่
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const navigate = useNavigate()
  const role = useAuthStore((s) => s.role)

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    void (async () => {
      try {
        const list = await getMyNotifications()
        if (!active) return
        setRows(list)
      } catch (e) {
        // R21 Phase 3: เดิมไม่มี try/catch → ถ้าฟังก์ชัน throw = ค้าง "กำลังโหลด…" ไม่จบสักที
        console.error('[NotificationCenter] load failed:', e)
        if (active) setLoadError('โหลดการแจ้งเตือนไม่สำเร็จ — ตรวจสอบการเชื่อมต่ออินเทอร์เน็ตแล้วกด "ลองใหม่"')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [reloadKey])

  const grouped = useMemo(() => {
    const map = new Map<NotificationChannel, NotificationRow[]>()
    for (const c of NOTIFICATION_CHANNELS) map.set(c, [])
    // ซ่อนแจ้งสายงาน/ภายใน (แอดมิน/ครัว/ไรเดอร์) จากลูกค้า — defense-in-depth เหนือ RLS (role=null = ลูกค้า/แขก)
    const isCustomerView = !role || role === 'customer'
    const internalOnly = new Set(['LOW_STOCK_ALERT', 'DRIVER_ASSIGNED', 'DRIVER_ACCEPTED', 'DRIVER_PICKED_UP', 'ORDER_PICKED_UP'])
    for (const r of rows) {
      if (isCustomerView && internalOnly.has(String(r.notification_type || '').toUpperCase())) continue
      map.get(r.category)?.push(r)
    }
    return map
  }, [rows, role])

  // --- Web Push transport (separate from the category toggles above) ---
  const [pushBusy, setPushBusy] = useState(false)
  const [pushSubscribed, setPushSubscribed] = useState(false)
  const [pushSupported, setPushSupported] = useState(true)
  const [pushServerEnabled, setPushServerEnabled] = useState(false)
  const [pushPermission, setPushPermission] = useState<string>('default')
  const [pushMessage, setPushMessage] = useState('')
  // R205 เฟส 2: อุปกรณ์ของตัวเองที่ลงทะเบียน Push อยู่ (เดิมเห็นแค่เปิด/ปิดเครื่องนี้ ไม่รู้เครื่องอื่น)
  const [pushDevices, setPushDevices] = useState<PushSubscriptionSummary[]>([])

  useEffect(() => {
    let active = true
    void (async () => {
      const st = await getPushStatus()
      if (!active) return
      setPushSupported(st.supported)
      setPushSubscribed(st.subscribed)
      setPushServerEnabled(st.serverEnabled)
      setPushPermission(st.permission)
      const devs = await listMyPushSubscriptions()
      if (active) setPushDevices(devs)
    })()
    // The SW hands back a rotated subscription here; re-register it (it cannot
    // authenticate on its own — the page session does).
    const onMessage = (event: MessageEvent) => {
      const d = event.data as { type?: string; subscription?: PushSubscriptionLike | null } | null
      if (d?.type === 'bmb:pushsubscriptionchange') {
        void reregisterPushedSubscription(d.subscription ?? null)
      }
    }
    navigator.serviceWorker?.addEventListener('message', onMessage)
    return () => {
      active = false
      navigator.serviceWorker?.removeEventListener('message', onMessage)
    }
  }, [])

  async function togglePush(enabled: boolean) {
    setPushBusy(true)
    setPushMessage('')
    try {
      if (enabled) {
        const r = await enablePush()
        if (!r.ok) {
          // R205 เฟส 2: ใช้ copy กลางแหล่งเดียวกับป๊อปอัป (แยก ERR_NO_VAPID_KEY จาก ERR_PUSH_DISABLED)
          setPushMessage(pushErrorCopyThai(r.error))
          return
        }
        setPushSubscribed(true)
        setPushDevices(await listMyPushSubscriptions())
      } else {
        const r = await disablePush()
        if (!r.ok) {
          setPushMessage('ปิด Push ไม่สำเร็จ')
          return
        }
        setPushSubscribed(false)
        setPushDevices(await listMyPushSubscriptions())
      }
    } finally {
      setPushBusy(false)
    }
  }

  async function askPermissionOnly() {
    setPushBusy(true)
    try {
      const p = await requestPushPermission()
      setPushPermission(p)
      if (p === 'granted') setPushMessage('อนุญาตแล้ว — กดสวิตช์เพื่อเปิดใช้งาน')
    } finally {
      setPushBusy(false)
    }
  }

  async function toggle(channel: NotificationChannel, enabled: boolean) {
    const next = await setNotificationPref(channel, enabled)
    if (next) setPrefs((prev) => ({ ...prev, ...next }))
  }

  // R235: กดอ่านจากหน้านี้ต้องบันทึก "อ่านแล้ว" ลงเซิร์ฟเวอร์จริง (เดิมกดแล้วเด้งหน้า
  // อย่างเดียว ไม่บันทึก → กลับมาหน้านี้/กระดิ่งยังเห็น unread เดิม) ผ่าน RPC เดียวกับ
  // กระดิ่ง (migration 265) แล้วซิงก์ badge ในเครื่องด้วย
  async function handleReadOne(n: NotificationRow) {
    const target = resolveNotificationRoute(
      { notification_type: n.notification_type, title: n.title, message: n.message },
      role,
    )
    if (!n.is_read) {
      const ok = await markNotificationRead(n.id)
      if (ok) {
        setRows((prev) => prev.map((r) => (r.id === n.id ? { ...r, is_read: true } : r)))
        useNotificationStore.getState().markAsRead(n.id)
      }
    }
    if (target) navigate(target)
  }

  // R235: ปุ่มอ่านทั้งหมดในหน้านี้ — เคลียร์ทั้งรายการหน้านี้และ badge กระดิ่งพร้อมกัน
  async function handleMarkAllRead() {
    const res = await markAllNotificationsRead()
    if (!res.ok) return
    setRows((prev) => prev.map((r) => ({ ...r, is_read: true })))
    useNotificationStore.getState().markAllAsRead()
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">
      <h1 className="text-2xl font-bold text-brand-accent">🔔 Notification Center</h1>
      <p className="text-sm text-slate-500">แยกช่อง Transactional / Marketing / Bite / Operational — ปิดได้ต่อช่อง</p>

      <div className="grid grid-cols-2 gap-3">
        {NOTIFICATION_CHANNELS.map((c) => (
          <label key={c} className="flex items-center justify-between bg-white rounded-xl p-3 shadow-sm border border-slate-100">
            <span className="text-sm font-semibold text-slate-700"><ChannelIcon channel={c} /> {c}</span>
            <input
              type="checkbox"
              checked={prefs[c] ?? true}
              onChange={(e) => void toggle(c, e.target.checked)}
              data-testid={`notif-toggle-${c}`}
            />
          </label>
        ))}
      </div>

      {/* Web Push transport — how the notification REACHES the device. */}
      <section className="bg-white rounded-xl p-3 shadow-sm border border-slate-100" data-testid="push-transport">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-700">📲 แจ้งเตือนผ่าน Web Push</span>
          <input
            type="checkbox"
            disabled={pushBusy || !pushSupported || !pushServerEnabled}
            checked={pushSubscribed}
            onChange={(e) => void togglePush(e.target.checked)}
            data-testid="push-toggle"
          />
        </div>
        <p className="text-xs text-slate-400 mt-1">
          {!pushSupported
            ? 'เบราว์เซอร์นี้ไม่รองรับ Push'
            : !pushServerEnabled
              ? 'ยังไม่ได้เปิดใช้งาน Push โดยผู้ดูแลระบบ'
              : pushPermission === 'denied'
                ? 'เบราว์เซอร์บล็อกการแจ้งเตือน — ต้องไปตั้งค่าในเบราว์เซอร์'
                : pushSubscribed
                  ? 'เปิดอยู่บนเครื่องนี้'
                  : 'ปิดอยู่'}
        </p>
        {pushDevices.length > 0 && (
          <div className="mt-2 text-xs text-slate-500" data-testid="push-devices">
            <p className="font-medium text-slate-600">อุปกรณ์ที่รับแจ้งเตือนกับบัญชีนี้: {pushDevices.length} เครื่อง</p>
            <ul className="mt-1 space-y-1">
              {pushDevices.map((d) => (
                <li key={d.id} className="truncate">
                  📱 {d.user_agent || 'อุปกรณ์ไม่ระบุ'}
                  <span className="text-slate-400">
                    {' '}· ลงทะเบียน {new Date(d.created_at).toLocaleDateString('th-TH')}
                    {d.last_success_at ? ` · ส่งสำเร็จล่าสุด ${new Date(d.last_success_at).toLocaleString('th-TH')}` : ' · ยังไม่เคยส่งสำเร็จ'}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-slate-400">ปิดแจ้งเตือนเฉพาะเครื่องนี้ใช้สวิตช์ด้านบน · เครื่องอื่นปิดที่เครื่องนั้น ๆ</p>
          </div>
        )}
        {pushPermission === 'default' && pushSupported && pushServerEnabled && (
          <button
            onClick={() => void askPermissionOnly()}
            disabled={pushBusy}
            className="mt-2 text-xs px-3 py-1 rounded-lg border border-brand-border disabled:opacity-40"
            data-testid="push-ask-permission"
          >
            อนุญาตการแจ้งเตือน
          </button>
        )}
        {pushMessage && <p className="text-xs text-amber-600 mt-1">{pushMessage}</p>}
      </section>

      {loading && <p className="text-sm text-slate-400">กำลังโหลด…</p>}
      {rows.some((r) => !r.is_read) && (
        <button
          type="button"
          onClick={() => void handleMarkAllRead()}
          data-testid="notif-center-mark-all"
          className="text-sm text-brand-primary hover:underline px-1 py-1"
        >
          อ่านทั้งหมดแล้ว ✓
        </button>
      )}
      {!loading && loadError && (
        <LoadErrorBanner message={loadError} onRetry={() => setReloadKey((n) => n + 1)} testId="notif-load-error" />
      )}

      {NOTIFICATION_CHANNELS.map((c) => (
        <section key={c} data-testid={`notif-section-${c}`}>
          <h2 className="font-bold text-slate-700 mb-2 mt-4"><ChannelIcon channel={c} /> {c}</h2>
          {grouped.get(c)!.length === 0 ? (
            <p className="text-xs text-slate-400 ml-1">ไม่มีข้อความในช่องนี้</p>
          ) : (
            <div className="space-y-2">
              {grouped.get(c)!.map((n) => (
                <GlassCard key={n.id} className="p-3">
                  {/* R11: กดอ่าน = เด้งไปหน้าทำงานที่เกี่ยวข้องอัตโนมัติ (เช่นเดียวกับกระดิ่ง) */}
                  <button
                    type="button"
                    onClick={() => void handleReadOne(n)}
                    className="w-full text-left flex items-start justify-between gap-2 cursor-pointer"
                    data-testid="notif-center-item"
                  >
                    <div>
                      <p className="font-semibold text-slate-800 text-sm">{n.title}</p>
                      <p className="text-xs text-slate-500">{n.message}</p>
                    </div>
                    <span className="text-[10px] text-slate-400 shrink-0">{new Date(n.created_at).toLocaleString('th-TH')}</span>
                  </button>
                </GlassCard>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  )
}