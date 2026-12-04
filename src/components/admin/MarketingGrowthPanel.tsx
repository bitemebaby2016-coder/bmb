import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { showToast } from '@/components/ui/ToastContainer'
import { listCampaigns, type CampaignRow } from '@/lib/bmbAdminApi_marketingFoundation'
import {
  createAdDraft, createUtmLink, createVideoJob, listAdDrafts, listMarketingEvents,
  listUtmLinks, listVideoJobs, type AdDraftRow, type MarketingEventRow,
  type UtmLinkRow, type VideoJobRow,
} from '@/lib/bmbAdminApi_marketingGrowth'
import { getProducts } from '@/lib/bmbAdminApi_products'
import { uploadMediaAsset } from '@/lib/bmbAdminApi_media'
import type { Product } from '@/types'
import { VideoTemplatePanel } from '@/components/admin/VideoTemplatePanel'
import {
  buildOverlaySpec, buildVideoPrompt, defaultVideoPromoBrand, describeOverlay,
  MAX_OVERLAY_MENUS, type OverlaySpec, type VideoPromoBrand, type VideoPromoMode,
} from '@/lib/videoPromo'

interface PickedVideoFile {
  url: string
  name: string
  size: number
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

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

  // WP4 state (video promo) — isolated from WP3/WP5 above.
  const [catalog, setCatalog] = useState<Product[]>([])
  const [mainMenuId, setMainMenuId] = useState('')
  const [extraMenuIds, setExtraMenuIds] = useState<string[]>([])
  const [brand, setBrand] = useState<VideoPromoBrand>(() => defaultVideoPromoBrand())
  const [mode, setMode] = useState<VideoPromoMode>('model')
  const [videoFile, setVideoFile] = useState<PickedVideoFile | null>(null)
  const [uploadingVideo, setUploadingVideo] = useState(false)
  const [overlayPreview, setOverlayPreview] = useState<OverlaySpec | null>(null)
  const videoInputRef = useRef<HTMLInputElement | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [l, e, v, a, c, prods] = await Promise.all([
        listUtmLinks(), listMarketingEvents(), listVideoJobs(), listAdDrafts(), listCampaigns(), getProducts(),
      ])
      setLinks(l); setEvents(e); setVideos(v); setAds(a); setCampaigns(c)
      setCatalog((prods ?? []).filter((p) => !p.archived))
    } catch (err) {
      showToast('โหลดข้อมูลโตไม่สำเร็จ: ' + String((err as Error)?.message || err).slice(0, 140), 'error')
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load])

  // Auto-refresh the video job list while any job is pending/running, so the
  // user sees progress without manually reloading (the invoke runs server-side).
  useEffect(() => {
    const active = videos.some((v) => v.status === 'pending' || v.status === 'running')
    if (!active) return
    const t = setInterval(() => { void listVideoJobs().then(setVideos).catch(() => {}) }, 5000)
    return () => clearInterval(t)
  }, [videos])

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true)
    try { await fn(); showToast(ok, 'success'); await load() }
    catch (err) { showToast(String((err as Error)?.message || err).slice(0, 180), 'error') }
    finally { setBusy(false) }
  }

  const mainMenu = useMemo(() => catalog.find((p) => p.id === mainMenuId) || null, [catalog, mainMenuId])
  const extraMenus = useMemo(
    () => extraMenuIds.map((id) => catalog.find((p) => p.id === id)).filter((p): p is Product => !!p),
    [catalog, extraMenuIds],
  )
  const selectedMenus = useMemo(
    () => [mainMenu, ...extraMenus].filter((p): p is Product => !!p),
    [mainMenu, extraMenus],
  )
  const menuRefs = useMemo(
    () => selectedMenus.map((p) => ({ id: p.id, name: p.name, image_url: p.image_url, price: p.price })),
    [selectedMenus],
  )

  function toggleExtraMenu(id: string) {
    setExtraMenuIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= MAX_OVERLAY_MENUS - 1) {
        showToast(`เลือกเมนูเสริมได้สูงสุด ${MAX_OVERLAY_MENUS - 1} เมนู`, 'error')
        return prev
      }
      return [...prev, id]
    })
  }

  function handleAutoPrompt() {
    const composed = buildVideoPrompt({
      brand,
      menuNames: selectedMenus.map((p) => p.name),
      extraPrompt: prompt,
    })
    setPrompt(composed)
    showToast('สร้าง/ปรับ prompt จากข้อมูลเมนูและแบรนด์แล้ว', 'success')
  }

  async function handleVideoUpload(file: File | undefined) {
    if (!file) return
    setUploadingVideo(true)
    try {
      const asset = await uploadMediaAsset(file, 'video', 'wp4 background/example video')
      if (!asset) { showToast('อัปโหลดวิดีโอไม่สำเร็จ', 'error'); return }
      setVideoFile({ url: asset.url, name: file.name, size: file.size })
      showToast('อัปโหลดวิดีโออ้างอิงแล้ว', 'success')
    } catch (err) {
      showToast('อัปโหลดวิดีโอผิดพลาด: ' + String((err as Error)?.message || err).slice(0, 160), 'error')
    } finally {
      setUploadingVideo(false)
      if (videoInputRef.current) videoInputRef.current.value = ''
    }
  }

  function handleBuildOverlayPreview() {
    const spec = buildOverlaySpec({ brand, menus: menuRefs })
    setOverlayPreview(spec)
    if (!spec) showToast('ยังไม่มีข้อความหรือเมนูให้สร้างพรีวิว', 'error')
  }

  async function handleCreateVideo() {
    if (!prompt.trim()) { showToast('กรอก prompt วิดีโอก่อน', 'error'); return }
    const overlay = mode === 'overlay' ? buildOverlaySpec({ brand, menus: menuRefs }) : null
    await run(
      () => createVideoJob({
        prompt,
        mode,
        reference_image_urls: menuRefs.map((m) => m.image_url).filter(Boolean),
        background_video_url: videoFile?.url ?? null,
        overlay,
      }),
      mode === 'overlay' ? 'สร้างพรีวิว/คิววิดีโอ overlay แล้ว' : 'ติดคิววิดีโอแล้ว',
    )
    setOverlayPreview(null)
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

      <section className="card p-4" data-testid="wp4-video-section">
        <h2 className="text-lg font-bold text-brand-accent mb-2">🎬 WP4 — Video bytedance/seedance-2.5-flash → minimax/hailuo-3</h2>

        {/* Output mode */}
        <div className="mb-3" data-testid="wp4-mode">
          <span className="text-sm font-semibold mr-2">โหมดการสร้างผลลัพธ์:</span>
          <label className="inline-flex items-center gap-1 mr-4 text-sm">
            <input type="radio" className="radio radio-primary radio-xs" name="wp4-mode" checked={mode === 'model'} onChange={() => setMode('model')} />
            (a) ส่ง prompt + รูป/วิดีโออ้างอิง → โมเดลวิดีโอ (OpenRouter)
          </label>
          <label className="inline-flex items-center gap-1 text-sm">
            <input type="radio" className="radio radio-primary radio-xs" name="wp4-mode" checked={mode === 'overlay'} onChange={() => setMode('overlay')} />
            (b) สร้างพรีวิว/วิดีโอ overlay 9:16 (ข้อความไทย + กรอบรูปเมนู)
          </label>
        </div>

        {/* Brand text + overlay template */}
        <div className="mb-3" data-testid="wp4-brand">
          <div className="text-sm font-semibold mb-1">ข้อความแบรนด์ / เทมเพลต Overlay (9:16)</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <input className="input input-bordered input-sm" placeholder="ชื่อแบรนด์ (ค่าเริ่มต้น Bite Me Baby)" value={brand.brandName} onChange={(e) => setBrand({ ...brand, brandName: e.target.value })} data-testid="wp4-brand-name" />
            <input className="input input-bordered input-sm" placeholder="ข้อความหลัก (เช่น WE ARE OPEN / โปรโมชัน)" value={brand.headline} onChange={(e) => setBrand({ ...brand, headline: e.target.value })} data-testid="wp4-headline" />
            <input className="input input-bordered input-sm" placeholder="เวลาเปิด-ปิด (เช่น 10:00–20:00)" value={brand.hours} onChange={(e) => setBrand({ ...brand, hours: e.target.value })} data-testid="wp4-hours" />
            <input className="input input-bordered input-sm" placeholder="ช่องทางสั่งซื้อ/ติดต่อ (เช่น ทักแชท / biteme-baby.com/shop)" value={brand.contact} onChange={(e) => setBrand({ ...brand, contact: e.target.value })} data-testid="wp4-contact" />
          </div>
        </div>

        {/* Menu reference picker */}
        <div className="mb-3" data-testid="wp4-menus">
          <div className="text-sm font-semibold mb-1">เมนูอ้างอิง (เลือกเมนูหลัก + เมนูเสริม {MAX_OVERLAY_MENUS - 1} เมนู)</div>
          <select className="select select-bordered select-sm w-full mb-2" value={mainMenuId} onChange={(e) => setMainMenuId(e.target.value)} data-testid="wp4-main-menu">
            <option value="">เลือกเมนูหลัก</option>
            {catalog.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {catalog.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {catalog.map((p) => {
                const picked = extraMenuIds.includes(p.id)
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`btn btn-xs ${picked ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => toggleExtraMenu(p.id)}
                    data-testid={`wp4-extra-menu-${p.id}`}
                  >
                    {p.name}
                  </button>
                )
              })}
            </div>
          )}
          {selectedMenus.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {selectedMenus.map((p) => (
                <div key={p.id} className="border border-base-300 rounded p-1 w-24" title={p.name}>
                  <img src={p.image_url} alt={p.name} className="w-full h-16 object-cover rounded" />
                  <div className="text-[10px] truncate mt-1">{p.name}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Background / example video upload */}
        <div className="mb-3" data-testid="wp4-video-upload">
          <div className="text-sm font-semibold mb-1">วิดีโอตัวอย่าง/พื้นหลัง (อ้างอิง)</div>
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            className="file-input file-input-bordered file-input-sm w-full max-w-xs"
            disabled={uploadingVideo}
            onChange={(e) => void handleVideoUpload(e.target.files?.[0])}
            data-testid="wp4-video-file"
          />
          {uploadingVideo && <div className="text-xs text-brand-muted mt-1">กำลังอัปโหลดวิดีโอ…</div>}
          {videoFile && (
            <div className="mt-2 flex items-start gap-3" data-testid="wp4-video-preview">
              <video src={videoFile.url} controls className="w-32 h-20 rounded bg-black" />
              <div className="text-xs">
                <div className="font-semibold max-w-[200px] truncate" title={videoFile.name}>{videoFile.name}</div>
                <div className="text-brand-muted">{formatBytes(videoFile.size)}</div>
                <button type="button" className="btn btn-xs btn-outline mt-1" onClick={() => setVideoFile(null)}>ลบไฟล์</button>
              </div>
            </div>
          )}
        </div>

        {/* Prompt (preserved) + auto-generate */}
        <div className="mb-3">
          <div className="text-sm font-semibold mb-1">prompt วิดีโอ</div>
          <textarea className="textarea textarea-bordered textarea-sm w-full min-h-64 leading-relaxed" rows={10} placeholder="prompt วิดีโอ (กรอกเอง หรือกดสร้างอัตโนมัติจากข้อมูลเมนู/แบรนด์)" value={prompt} onChange={(e) => setPrompt(e.target.value)} data-testid="wp4-prompt" />
          <div className="flex gap-2 mt-2">
            <button type="button" className="btn btn-sm btn-outline" onClick={handleAutoPrompt} data-testid="wp4-auto-prompt">✨ สร้าง/ปรับ prompt อัตโนมัติ</button>
            {mode === 'overlay' && (
              <button type="button" className="btn btn-sm btn-outline" onClick={handleBuildOverlayPreview} data-testid="wp4-build-overlay">สร้างพรีวิว Overlay</button>
            )}
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || !prompt.trim()} onClick={() => void handleCreateVideo()} data-testid="wp4-create">
              {mode === 'overlay' ? 'สร้างพรีวิว/คิว overlay' : 'สร้างคิววิดีโอ'}
            </button>
          </div>
        </div>

        {/* Overlay preview (mode b) with safe fallback */}
        {mode === 'overlay' && overlayPreview && (
          <div className="mb-3" data-testid="wp4-overlay-preview">
            <div className="text-sm font-semibold mb-1">พรีวิว Overlay 9:16</div>
            <div className="flex gap-3 items-start">
              <div className="relative w-32 h-[284px] border-2 border-brand-accent rounded overflow-hidden bg-base-100 flex flex-col">
                <div className="p-1 bg-brand-accent text-white text-center text-[10px] font-bold leading-tight">
                  <div>{overlayPreview.brand.headline || '(ไม่มีข้อความหลัก)'}</div>
                  <div className="text-[8px] font-normal">{overlayPreview.brand.brandName}</div>
                </div>
                <div className="flex-1 overflow-y-auto p-1 grid grid-cols-2 gap-1 content-start">
                  {overlayPreview.menuFrames.length === 0 && (
                    <div className="col-span-2 text-[9px] text-brand-muted text-center mt-4">ยังไม่มีเมนูอ้างอิง</div>
                  )}
                  {overlayPreview.menuFrames.map((f, i) => (
                    <div key={`${f.name}-${i}`} className="border border-base-300 rounded overflow-hidden">
                      <img src={f.image_url} alt={f.name} className="w-full h-10 object-cover" />
                      <div className="text-[8px] truncate px-0.5">{f.name}</div>
                    </div>
                  ))}
                </div>
                <div className="p-1 bg-base-200 text-[8px] text-center leading-tight">
                  <div>{overlayPreview.brand.hours || '—'}</div>
                  <div className="truncate">{overlayPreview.brand.contact || '—'}</div>
                </div>
              </div>
              <div className="text-xs text-brand-muted max-w-xs">
                <div className="font-semibold text-brand-fg">สรุป: {describeOverlay(overlayPreview)}</div>
                <div className="mt-1">โหมดนี้สร้างพรีวิว/คิว overlay ฝั่ง client (ข้อความไทยชัดเจน) — ไม่ยิงโมเดลวิดีโอ</div>
              </div>
            </div>
          </div>
        )}

        <div className="text-xs text-brand-muted mb-1">แสดง 3 รายการล่าสุด (รายการเก่ายังอยู่ในระบบ)</div>
        <div className="overflow-x-auto">
          <table className="table table-sm"><thead><tr><th>Prompt</th><th>Model</th><th>Status</th><th>Output</th></tr></thead><tbody>
            {videos.slice(0, 3).map((v) => <tr key={v.id}><td className="max-w-xs truncate">{v.prompt}</td><td>{v.model}</td><td>{v.status}</td><td>{v.output_url ? <a className="link" href={v.output_url} target="_blank" rel="noreferrer">เปิด</a> : v.error || '-'}</td></tr>)}
          </tbody></table>
        </div>
      </section>

      {/* WP4 — Template-based promo (storyboard + ffmpeg composition) */}
      <VideoTemplatePanel />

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