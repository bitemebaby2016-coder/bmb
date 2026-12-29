// ============================================
// Bite Me Baby — Admin Marketing & Promotions (Merged)
// ============================================
import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { showToast } from '@/components/ui/ToastContainer'
import { getPromotionsAdmin, upsertPromotion, deletePromotion, togglePromotion, attachPromotionScope, type PromotionRow } from '@/lib/bmbAdminApi_promotions'
import { listMarketingPosts, type MarketingPostRow } from '@/lib/adminMarketing'
import { getBusinessSettings, setBusinessSetting } from '@/lib/bmbAdminApi_settings'
import { PromotionsTab as PromotionsTabComponent } from '@/components/admin/PromotionsTab'
import { MarketingOverviewTab } from '@/components/admin/MarketingOverviewTab'
import { PlannerTab } from '@/components/admin/PlannerTab'
import { SocialTab } from '@/components/admin/SocialTab'
import { SettingsTab } from '@/components/admin/SettingsTab'
import { ApprovalHistoryTab } from '@/components/admin/ApprovalHistoryTab'

// R246 (Owner 1A): "สร้างเนื้อหา/เจนภาพ/วิดีโอ" มีศูนย์เดียวที่ /admin/marketing
// — แท็บ 📝 สร้างเนื้อหาเดิมซ้ำกับหน้านั้นทั้งฟอร์มโพสต์/คิวอนุมัติ/ตั้งเวลา จึงถูกยุบออก
// ลิงก์/bookmark เดิม ?tab=content → เด้งไปแท็บ 🎨 สร้างภาพ ของศูนย์กลาง
type Tab = 'overview' | 'promotions' | 'planner' | 'social' | 'settings' | 'approvals'

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'overview', label: '📈 ภาพรวม' },
  { id: 'promotions', label: '🎁 โปรโมชั่น/ส่วนลด' },
  { id: 'planner', label: '🗓️ Planner' },
  { id: 'social', label: '📱 โซเชียล/ตารางโพสต์' },
  { id: 'approvals', label: '🛡️ อนุมัติ/ประวัติ' },
  { id: 'settings', label: '⚙️ กติกา/ตั้งค่า' },
]

const CONTENT_CENTER_LINK = '/admin/marketing?tab=marketing_promotion&inner=image'

export function AdminMarketingPromotions() {
  const [tab, setTab] = useState<Tab>(() => {
    const t = new URLSearchParams(window.location.search).get('tab')
    return TABS.some((x) => x.id === t) ? (t as Tab) : 'overview'
  })
  // bookmarked ?tab=content (แท็บที่ยุบแล้ว) → ไปศูนย์สร้างเนื้อหา/ภาพ/วิดีโอจริง
  const wantsLegacyContent = new URLSearchParams(window.location.search).get('tab') === 'content'
  const [promotions, setPromotions] = useState<PromotionRow[]>([])
  const [posts, setPosts] = useState<MarketingPostRow[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [promos, marketingPosts] = await Promise.all([
        attachPromotionScope(await getPromotionsAdmin()),
        listMarketingPosts(),
      ])
      setPromotions(promos)
      setPosts(marketingPosts)
    } catch (e) {
      showToast('โหลดข้อมูลไม่สำเร็จ: ' + String((e as Error)?.message || e).slice(0, 120), 'error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  // Deep-link focus handling
  const [searchParams] = useState(() => new URLSearchParams(window.location.search))
  useEffect(() => {
    const focus = searchParams.get('focus')
    if (focus) {
      setTab('promotions')
      setTimeout(() => {
        const el = document.querySelector(`[data-promo-id="${focus}"]`)
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 200)
    }
  }, [searchParams])

  // ?tab=content เดิม (แท็บยุบแล้ว) → ศูนย์กลาง
  if (wantsLegacyContent) return <Navigate to={CONTENT_CENTER_LINK} replace />

  if (loading) return <p className="text-brand-muted text-sm p-4">กำลังโหลดข้อมูลจริง…</p>

  return (
    <div className="max-w-7xl mx-auto p-4 space-y-4">
      <h1 className="text-2xl font-bold text-brand-accent">📈 การตลาดและโปรโมชั่น</h1>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="หมวดการตลาดและโปรโมชั่น">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            data-testid={`mkpromo-tab-${t.id}`}
            className={`btn text-sm ${tab === t.id ? 'btn-primary' : 'btn-outline'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && <MarketingOverviewTab onTabChange={(t: string) => setTab(t as Tab)} />}

      {tab === 'promotions' && (
        <PromotionsTabComponent
          promotions={promotions}
          setPromotions={setPromotions}
        />
      )}

      {tab === 'planner' && (
        <PlannerTab
          onTabChange={(t: string) => setTab(t as Tab)}
        />
      )}

      {tab === 'social' && (
        <SocialTab
          posts={posts}
          setPosts={setPosts}
          load={load}
        />
      )}

      {tab === 'settings' && <SettingsTab />}

      {tab === 'approvals' && <ApprovalHistoryTab load={load} />}
    </div>
  )
}