import { useCallback, useEffect, useState } from 'react'
import { showToast } from '@/components/ui/ToastContainer'
import { listMarketingPosts } from '@/lib/adminMarketing'
import { listContentApprovals } from '@/lib/contentApproval'
import {
  listContentPillars,
  listCampaigns,
  createContentPillar,
  updateContentPillar,
  createCampaign,
  updateCampaign,
  type ContentPillarRow,
  type CampaignRow,
} from '@/lib/bmbAdminApi_marketingFoundation'

const STATUS_LABEL: Record<CampaignRow['status'], string> = {
  draft: 'ร่าง',
  planned: 'วางแผนแล้ว',
  active: 'กำลังทำ',
  paused: 'หยุดชั่วคราว',
  completed: 'เสร็จแล้ว',
  cancelled: 'ยกเลิก',
}

export function MarketingFoundationPanel() {
  const [pillars, setPillars] = useState<ContentPillarRow[]>([])
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([])
  const [pendingApprovals, setPendingApprovals] = useState(0)
  const [scheduledPosts, setScheduledPosts] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const [pKey, setPKey] = useState('')
  const [pName, setPName] = useState('')
  const [pPct, setPPct] = useState('0')
  const [pSort, setPSort] = useState('99')

  const [cName, setCName] = useState('')
  const [cObjective, setCObjective] = useState('awareness')
  const [cStart, setCStart] = useState('')
  const [cEnd, setCEnd] = useState('')
  const [cBudget, setCBudget] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [p, c, a, posts] = await Promise.all([
        listContentPillars(),
        listCampaigns(),
        listContentApprovals().catch(() => []),
        listMarketingPosts().catch(() => []),
      ])
      setPillars(p)
      setCampaigns(c)
      setPendingApprovals(a.filter((x) => x.status === 'pending').length)
      setScheduledPosts(posts.filter((x) => x.status === 'approved').length)
    } catch (e) {
      showToast('โหลดข้อมูลการตลาดไม่สำเร็จ: ' + String((e as Error)?.message || e).slice(0, 120), 'error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function handleAddPillar() {
    if (!pKey.trim() || !pName.trim()) {
      showToast('ใส่คีย์และชื่อภาษาไทยก่อน', 'error')
      return
    }
    setBusy(true)
    try {
      await createContentPillar({
        key: pKey.trim(),
        name_th: pName.trim(),
        target_pct: Number(pPct || 0),
        sort_order: Number(pSort || 99),
      })
      setPKey(''); setPName(''); setPPct('0'); setPSort('99')
      showToast('เพิ่ม Content Pillar แล้ว', 'success')
      await load()
    } catch (e) {
      showToast('เพิ่มไม่สำเร็จ: ' + String((e as Error)?.message || e).slice(0, 160), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handlePillarPct(id: string, value: string) {
    setBusy(true)
    try {
      await updateContentPillar(id, { target_pct: Number(value || 0) })
      showToast('บันทึกสัดส่วนแล้ว', 'success')
      await load()
    } catch (e) {
      showToast('บันทึกไม่สำเร็จ: ' + String((e as Error)?.message || e).slice(0, 160), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleTogglePillar(id: string, active: boolean) {
    setBusy(true)
    try {
      await updateContentPillar(id, { is_active: active })
      showToast(active ? 'เปิดใช้งาน Pillar แล้ว' : 'ปิดใช้งาน Pillar แล้ว', 'success')
      await load()
    } catch (e) {
      showToast('อัปเดตไม่สำเร็จ: ' + String((e as Error)?.message || e).slice(0, 160), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleAddCampaign() {
    if (!cName.trim()) {
      showToast('ใส่ชื่อแคมเปญก่อน', 'error')
      return
    }
    setBusy(true)
    try {
      await createCampaign({
        name: cName.trim(),
        objective: cObjective.trim() || 'awareness',
        start_date: cStart || null,
        end_date: cEnd || null,
        budget_cap: cBudget ? Number(cBudget) : null,
      })
      setCName(''); setCObjective('awareness'); setCStart(''); setCEnd(''); setCBudget('')
      showToast('สร้างแคมเปญแล้ว', 'success')
      await load()
    } catch (e) {
      showToast('สร้างแคมเปญไม่สำเร็จ: ' + String((e as Error)?.message || e).slice(0, 160), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleCampaignStatus(id: string, status: CampaignRow['status']) {
    setBusy(true)
    try {
      await updateCampaign(id, { status })
      showToast('อัปเดตสถานะแคมเปญแล้ว', 'success')
      await load()
    } catch (e) {
      showToast('อัปเดตไม่สำเร็จ: ' + String((e as Error)?.message || e).slice(0, 160), 'error')
    } finally {
      setBusy(false)
    }
  }

  const total = pillars.reduce((sum, p) => sum + Number(p.target_pct || 0), 0)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="card p-3">
          <div className="text-xs text-brand-muted">รออนุมัติ</div>
          <div className="text-xl font-bold text-brand-accent" data-testid="manager-pending-approvals">{pendingApprovals}</div>
        </div>
        <div className="card p-3">
          <div className="text-xs text-brand-muted">พร้อมจองคิว (approved)</div>
          <div className="text-xl font-bold text-brand-accent" data-testid="manager-approved-posts">{scheduledPosts}</div>
        </div>
        <div className="card p-3">
          <div className="text-xs text-brand-muted">Content Pillars</div>
          <div className="text-xl font-bold text-brand-accent" data-testid="manager-pillar-count">{pillars.length}</div>
        </div>
      </div>

      <div className="card p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-bold text-brand-accent">🧭 Content Pillars</h2>
          <span className={`badge ${Math.abs(total - 100) < 0.01 ? 'badge-success' : 'badge-warning'}`}>
            รวม {total.toFixed(2)}%
          </span>
        </div>
        {loading ? (
          <p className="text-sm text-brand-muted">กำลังโหลด…</p>
        ) : pillars.length === 0 ? (
          <p className="text-sm text-brand-muted">ยังไม่มี Content Pillar</p>
        ) : (
          <div className="space-y-2">
            {pillars.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-2 border-b border-black/5 pb-2 last:border-0">
                <span className="font-medium">{p.name_th}</span>
                <span className="text-xs text-brand-muted">{p.key}</span>
                <input
                  className="input input-bordered input-xs w-20"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  defaultValue={p.target_pct}
                  onBlur={(e) => { if (Number(e.target.value) !== Number(p.target_pct)) void handlePillarPct(p.id, e.target.value) }}
                  data-testid={`pillar-pct-${p.id}`}
                />
                <button
                  className={`btn btn-xs ${p.is_active ? 'btn-outline' : 'btn-primary'}`}
                  disabled={busy}
                  onClick={() => void handleTogglePillar(p.id, !p.is_active)}
                  data-testid={`pillar-toggle-${p.id}`}
                >
                  {p.is_active ? 'ปิดใช้' : 'เปิดใช้'}
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mt-3">
          <input className="input input-bordered input-sm" placeholder="key เช่น review" value={pKey} onChange={(e) => setPKey(e.target.value)} />
          <input className="input input-bordered input-sm" placeholder="ชื่อภาษาไทย" value={pName} onChange={(e) => setPName(e.target.value)} />
          <input className="input input-bordered input-sm" type="number" min={0} max={100} step="0.01" placeholder="%" value={pPct} onChange={(e) => setPPct(e.target.value)} />
          <input className="input input-bordered input-sm" type="number" placeholder="ลำดับ" value={pSort} onChange={(e) => setPSort(e.target.value)} />
        </div>
        <button className="btn btn-primary btn-sm mt-2" disabled={busy} onClick={() => void handleAddPillar()} data-testid="pillar-add">
          เพิ่ม Pillar
        </button>
      </div>

      <div className="card p-4">
        <h2 className="font-bold text-brand-accent mb-3">📅 แผนการตลาด / แคมเปญ</h2>
        {loading ? (
          <p className="text-sm text-brand-muted">กำลังโหลด…</p>
        ) : campaigns.length === 0 ? (
          <p className="text-sm text-brand-muted">ยังไม่มีแคมเปญ</p>
        ) : (
          <div className="space-y-2">
            {campaigns.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center gap-2 border-b border-black/5 pb-2 last:border-0">
                <span className="font-medium">{c.name}</span>
                <span className="text-xs text-brand-muted">{c.objective}</span>
                <span className="text-xs text-brand-muted">{c.start_date || '-'} → {c.end_date || '-'}</span>
                <select
                  className="select select-bordered select-xs"
                  value={c.status}
                  disabled={busy}
                  onChange={(e) => void handleCampaignStatus(c.id, e.target.value as CampaignRow['status'])}
                  data-testid={`campaign-status-${c.id}`}
                >
                  {Object.entries(STATUS_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mt-3">
          <input className="input input-bordered input-sm md:col-span-2" placeholder="ชื่อแคมเปญ" value={cName} onChange={(e) => setCName(e.target.value)} />
          <input className="input input-bordered input-sm" placeholder="objective" value={cObjective} onChange={(e) => setCObjective(e.target.value)} />
          <input className="input input-bordered input-sm" type="date" value={cStart} onChange={(e) => setCStart(e.target.value)} />
          <input className="input input-bordered input-sm" type="date" value={cEnd} onChange={(e) => setCEnd(e.target.value)} />
          <input className="input input-bordered input-sm" type="number" min={0} step="0.01" placeholder="งบ cap" value={cBudget} onChange={(e) => setCBudget(e.target.value)} />
        </div>
        <button className="btn btn-primary btn-sm mt-2" disabled={busy} onClick={() => void handleAddCampaign()} data-testid="campaign-add">
          สร้างแคมเปญ
        </button>
      </div>
    </div>
  )
}