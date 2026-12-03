import { useCallback, useEffect, useState } from 'react'
import { showToast } from '@/components/ui/ToastContainer'
import { listCampaigns, type CampaignRow } from '@/lib/bmbAdminApi_marketingFoundation'
import {
  createAdDraft, createUtmLink, createVideoJob, listAdDrafts, listMarketingEvents,
  listUtmLinks, listVideoJobs, type AdDraftRow, type MarketingEventRow,
  type UtmLinkRow, type VideoJobRow,
} from '@/lib/bmbAdminApi_marketingGrowth'

export function MarketingGrowthPanel() {
  const [links, setLinks] = useState<UtmLinkRow[]>([])
  const [events, setEvents] = useState<MarketingEventRow[]>([])
  const [videos, setVideos] = useState<VideoJobRow[]>([])
  const [ads, setAds] = useState<AdDraftRow[]>([])
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [utm, setUtm] = useState({ source: 'facebook', medium: 'paid', campaign: '', content: '', term: '', pixel: '' })
  const [prompt, setPrompt] = useState('')
  const [ad, setAd] = useState({ campaign_id: '', account_id: '', budget: '' })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [l, e, v, a, c] = await Promise.all([listUtmLinks(), listMarketingEvents(), listVideoJobs(), listAdDrafts(), listCampaigns()])
      setLinks(l); setEvents(e); setVideos(v); setAds(a); setCampaigns(c)
    } catch (err) {
      showToast('โหลดข้อมูลโตไม่สำเร็จ: ' + String((err as Error)?.message || err).slice(0, 140), 'error')
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load])

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true)
    try { await fn(); showToast(ok, 'success'); await load() }
    catch (err) { showToast(String((err as Error)?.message || err).slice(0, 180), 'error') }
    finally { setBusy(false) }
  }

  if (loading) return <div className="card p-4 text-sm text-brand-muted">กำลังโหลดข้อมูลโต…</div>

  return (
    <div className="space-y-6">
      <section className="card p-4">
        <h2 className="text-lg font-bold text-brand-accent mb-2">🚀 WP3 — UTM / Pixel / CAPI / Analytics</h2>
        <div className="grid grid-cols-1 md:grid-cols-7 gap-2 mb-3">
          <input className="input input-bordered input-sm" placeholder="source" value={utm.source} onChange={(e) => setUtm({ ...utm, source: e.target.value })} />
          <input className="input input-bordered input-sm" placeholder="medium" value={utm.medium} onChange={(e) => setUtm({ ...utm, medium: e.target.value })} />
          <input className="input input-bordered input-sm" placeholder="campaign" value={utm.campaign} onChange={(e) => setUtm({ ...utm, campaign: e.target.value })} />
          <input className="input input-bordered input-sm" placeholder="content" value={utm.content} onChange={(e) => setUtm({ ...utm, content: e.target.value })} />
          <input className="input input-bordered input-sm" placeholder="term" value={utm.term} onChange={(e) => setUtm({ ...utm, term: e.target.value })} />
          <input className="input input-bordered input-sm" placeholder="pixel id" value={utm.pixel} onChange={(e) => setUtm({ ...utm, pixel: e.target.value })} />
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void run(() => createUtmLink({ utm_source: utm.source, utm_medium: utm.medium, utm_campaign: utm.campaign, utm_content: utm.content, utm_term: utm.term, pixel_id: utm.pixel || null, capi_enabled: !!utm.pixel }), 'สร้าง UTM link แล้ว')}>บันทึก UTM</button>
        </div>
        <div className="overflow-x-auto">
          <table className="table table-sm"><thead><tr><th>UTM</th><th>Pixel</th><th>CAPI</th></tr></thead><tbody>
            {links.map((l) => <tr key={l.id}><td>{l.utm_source}/{l.utm_medium}/{l.utm_campaign}</td><td>{l.pixel_id || '-'}</td><td>{l.capi_enabled ? 'on' : 'off'}</td></tr>)}
          </tbody></table>
        </div>
        <div className="mt-3 text-xs text-brand-muted">อีเวนต์ล่าสุด: {events.length} · {events.slice(0, 5).map((e) => `${e.event_name}:${e.capi_status}`).join(' · ') || 'ยังไม่มี'}</div>
      </section>

      <section className="card p-4">
        <h2 className="text-lg font-bold text-brand-accent mb-2">🎬 WP4 — Video bytedance/seedance-2.5-flash → minimax/hailuo-3</h2>
        <div className="flex gap-2 mb-3">
          <input className="input input-bordered input-sm flex-1" placeholder="prompt วิดีโอ" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
          <button className="btn btn-primary btn-sm" disabled={busy || !prompt.trim()} onClick={() => void run(() => createVideoJob({ prompt }), 'ติดคิววิดีโอแล้ว')}>สร้างคิววิดีโอ</button>
        </div>
        <div className="overflow-x-auto">
          <table className="table table-sm"><thead><tr><th>Prompt</th><th>Model</th><th>Status</th><th>Output</th></tr></thead><tbody>
            {videos.map((v) => <tr key={v.id}><td className="max-w-xs truncate">{v.prompt}</td><td>{v.model}</td><td>{v.status}</td><td>{v.output_url ? <a className="link" href={v.output_url} target="_blank" rel="noreferrer">เปิด</a> : v.error || '-'}</td></tr>)}
          </tbody></table>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="text-lg font-bold text-brand-accent mb-2">💰 WP5 — Meta Ads / Budget governance</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
          <select className="select select-bordered select-sm" value={ad.campaign_id} onChange={(e) => setAd({ ...ad, campaign_id: e.target.value })}>
            <option value="">เลือก campaign</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.status})</option>)}
          </select>
          <input className="input input-bordered input-sm" placeholder="account id" value={ad.account_id} onChange={(e) => setAd({ ...ad, account_id: e.target.value })} />
          <input className="input input-bordered input-sm" type="number" placeholder="งบที่ขอ" value={ad.budget} onChange={(e) => setAd({ ...ad, budget: e.target.value })} />
          <button className="btn btn-primary btn-sm" disabled={busy || !ad.campaign_id || !ad.budget} onClick={() => void run(() => createAdDraft({ campaign_id: ad.campaign_id, account_id: ad.account_id || null, requested_budget: Number(ad.budget) }), 'สร้าง ad draft รออนุมัติแล้ว')}>สร้าง ad draft</button>
        </div>
        <div className="text-xs text-brand-muted mb-2">ระบบห้าม publish/ใช้เงินอัตโนมัติ · ต้องผ่าน owner approval เท่านั้น</div>
        <div className="overflow-x-auto">
          <table className="table table-sm"><thead><tr><th>Campaign</th><th>Budget</th><th>Status</th><th>Approval</th></tr></thead><tbody>
            {ads.map((a) => <tr key={a.id}><td>{a.campaign_id}</td><td>{a.requested_budget}</td><td>{a.status}</td><td>{a.owner_approval_id || '-'}</td></tr>)}
          </tbody></table>
        </div>
      </section>
    </div>
  )
}