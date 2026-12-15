import { useEffect, useState } from 'react'
import { showToast } from '@/components/ui/ToastContainer'
// [G&R 156] Spin & Win — เดิมสุ่มแต้มฝั่งเครื่อง (ของปลอม) → หมุนรับแต้มจริงผ่าน
// spin_reward (เพดานรายวันจาก policy แอดมิน · ZERO-FAKE: ปิด = ไม่สัญญา)
import {
  fetchSpinStatus,
  trySpinReward,
  describeSpinIssue,
  type SpinStatus,
} from '@/lib/engagementClient'

// กิจกรรม/ badges = แผนตัวอย่าง (พรีวิวฝั่งเครื่อง — ยังไม่เปิดรับแต้มจริง · §1.3)
const activities = [
  { id: '1', name: 'Daily Login', description: 'เข้าแอปทุกวัน', points: 2, icon: '📅', progress: 3, target: 7 },
  { id: '2', name: 'Write Review', description: 'รีวิว 5 รายการ', points: 50, icon: '⭐', progress: 2, target: 5 },
  { id: '3', name: 'Invite Friends', description: 'เชิญ 3 เพื่อน', points: 150, icon: '👥', progress: 1, target: 3 },
  { id: '4', name: 'Vote Menu', description: 'โหวต 10 ครั้ง', points: 50, icon: '🗳️', progress: 7, target: 10 },
]

const badges = [
  { id: '1', name: 'First Order', icon: '🎉', description: 'สั่งครั้งแรก', earned: true },
  { id: '2', name: 'Review Master', icon: '⭐', description: 'รีวิว 10 รายการ', earned: false },
  { id: '3', name: 'Social Butterfly', icon: '🦋', description: 'เชิญ 5 เพื่อน', earned: false },
  { id: '4', name: 'Loyal Customer', icon: '💎', description: 'สั่ง 20 ครั้ง', earned: true },
]

export function ViralPage() {
  const [spinning, setSpinning] = useState(false)
  const [spinStatus, setSpinStatus] = useState<SpinStatus | null>(null)
  const [spinLoaded, setSpinLoaded] = useState(false)
  // UXSWEEP P2-5: โหลดสถานะล้อสุ่มไม่สำเร็จ (null) เดิมมีแค่ข้อความ + ปุ่มหมุนปิดตายตลอดกาล
  // → retryKey ให้กดลองโหลดใหม่ได้เหมือน RandomMenuPage (fetchSpinStatus ไม่เคย throw คืน null)
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    let active = true
    void fetchSpinStatus().then((s) => {
      if (!active) return
      setSpinStatus(s)
      setSpinLoaded(true)
    })
    return () => { active = false }
  }, [retryKey])

  async function handleSpinWheel() {
    if (spinning) return
    setSpinning(true)
    const attempt = await trySpinReward()
    if (attempt.ok) {
      setSpinStatus((prev) => (prev ? { ...prev, ...attempt.result } : prev))
      showToast(`ได้ ${attempt.result.points} แต้ม! (คงเหลือ ${attempt.result.remaining_today} ครั้งวันนี้)`, 'success')
    } else {
      showToast(describeSpinIssue(attempt.reason), 'warning')
      if (attempt.reason === 'disabled' || attempt.reason === 'signed_out') {
        setSpinStatus((prev) => (prev ? { ...prev, enabled: false } : prev))
      }
    }
    setSpinning(false)
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      <h1 className="text-3xl font-bold text-brand-accent mb-6">🏅 กิจกรรมและ badges</h1>

      <div className="card mb-6">
        <h3 className="font-bold text-brand-accent mb-1">กิจกรรมประจำวัน</h3>
        <p className="text-xs text-brand-muted mb-3">แผนกิจกรรม (พรีวิว — ยังไม่เปิดรับแต้มจริง นอกเหนือจากล้อสุ่มด้านล่าง)</p>
        <div className="space-y-3">
          {activities.map((activity) => {
            const progressPercent = (activity.progress / activity.target) * 100
            return (
              <div key={activity.id} className="flex items-center gap-4 p-3 bg-brand-bg rounded-xl">
                <div className="text-3xl">{activity.icon}</div>
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <h4 className="font-bold text-brand-accent">{activity.name}</h4>
                    <span className="text-sm text-brand-primary font-bold">+{activity.points} แต้ม</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-brand-border rounded-full overflow-hidden">
                      <div className="h-full bg-brand-primary rounded-full" style={{ width: `${progressPercent}%` }}></div>
                    </div>
                    <span className="text-xs text-brand-muted">{activity.progress}/{activity.target}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="card mb-6 bg-gradient-to-r from-purple-50 to-pink-50 text-center">
        <h3 className="font-bold text-brand-accent mb-4">ล้อสุ่มแต้ม</h3>
        <div className="py-8">
          {spinning ? <div className="text-6xl animate-spin mb-4">🎡</div> : <div className="text-6xl mb-4">🎡</div>}
          {/* [G&R 156] สถานะจากเซิร์ฟเวอร์จริง — ไม่สัญญาจำนวนครั้ง/แต้มล่วงหน้า (ZERO-FAKE) */}
          {!spinLoaded ? (
            <p className="text-brand-muted mb-4">⏳ กำลังโหลดสถานะรางวัล…</p>
          ) : spinStatus === null ? (
            <div className="mb-4" data-testid="viral-spin-load-error">
              <p className="text-brand-muted mb-2">โหลดสถานะรางวัลไม่สำเร็จ — ยังไม่สัญญาแต้มค่ะ</p>
              <button type="button" className="btn btn-outline btn-sm" data-testid="viral-spin-retry" onClick={() => { setSpinLoaded(false); setRetryKey((k) => k + 1) }}>🔄 ลองโหลดใหม่</button>
            </div>
          ) : !spinStatus.enabled ? (
            <p className="text-brand-muted mb-4">รางวัลล้อสุ่มยังไม่เปิดใช้งานค่ะ</p>
          ) : (
            <p className="text-brand-muted mb-4" data-testid="viral-spin-status">
              รับ {spinStatus.points_per_spin} แต้ม/ครั้ง · เหลือ {spinStatus.remaining_today} ครั้งวันนี้ ·
              สะสมแล้ว {spinStatus.balance} แต้ม
            </p>
          )}
          <button onClick={handleSpinWheel} disabled={spinning || !spinStatus?.enabled} className="btn btn-primary text-lg disabled:opacity-50">
            {spinning ? '⏳ กำลังหมุน...' : '🎰 หมุนเลย!'}
          </button>
        </div>
      </div>

      <div className="card">
        <h3 className="font-bold text-brand-accent mb-4">badges ที่ได้รับ</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {badges.map((badge) => (
            <div key={badge.id} className={`text-center p-4 rounded-xl ${badge.earned ? 'bg-yellow-50 border-2 border-yellow-200' : 'bg-gray-50 border-2 border-gray-200 opacity-50'}`}>
              <div className="text-4xl mb-2">{badge.icon}</div>
              <div className="font-bold text-sm text-brand-accent">{badge.name}</div>
              <div className="text-xs text-brand-muted">{badge.description}</div>
              {badge.earned && <div className="text-xs text-green-600 mt-1">✅ ได้รับแล้ว</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}