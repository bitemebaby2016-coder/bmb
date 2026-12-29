// ============================================
// Bite Me Baby — R246: VideoStudioPanel (แท็บ "🎬 วิดีโอ" ของศูนย์การตลาด)
// ============================================
// เดิมวิดีโอ 2 ระบบถูกยัดไว้ท้ายแท็บ "🚀 โต & วัดผล" ปนกับ UTM/Pixel/CAPI/Meta Ads:
//   (a) โมเดลวิดีโอ (OpenRouter — เสียเงิน)   (b) เทมเพลต ffmpeg compose (ฟรี · ต้องมี worker เครื่อง)
// แอดมินมองไม่ออกว่าอันไหนเสียเงิน/อันไหนต้องเตรียมอะไร → R246 แยกแท็บ + แยก 2 โหมดชัดเจน
// (ไม่แตะ engine เดิม: createVideoJob → EF video-gen · createComposeJob → video-compose-worker)
// ============================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { showToast } from '@/components/ui/ToastContainer'
import { createVideoJob, listVideoJobs, type VideoJobRow } from '@/lib/bmbAdminApi_marketingGrowth'
import { getProducts } from '@/lib/bmbAdminApi_products'
import { uploadMediaAsset } from '@/lib/bmbAdminApi_media'
import type { Product } from '@/types'
import { VideoTemplatePanel } from '@/components/admin/VideoTemplatePanel'
import {
  buildOverlaySpec, buildVideoPrompt, defaultVideoPromoBrand, describeOverlay,
  MAX_OVERLAY_MENUS, type OverlaySpec, type VideoPromoBrand,
} from '@/lib/videoPromo'

type VideoStudioMode = 'model' | 'template'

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

export function VideoStudioPanel() {
  const [mode, setMode] = useState<VideoStudioMode>('model')

  // ---- โหมด (ก) โมเดลวิดีโอ (เสียเงิน) ----
  const [catalog, setCatalog] = useState<Product[]>([])
  const [mainMenuId, setMainMenuId] = useState('')
  const [extraMenuIds, setExtraMenuIds] = useState<string[]>([])
  const [brand, setBrand] = useState<VideoPromoBrand>(() => defaultVideoPromoBrand())
  const [overlayMode, setOverlayMode] = useState<'model' | 'overlay'>('model')
  const [videoFile, setVideoFile] = useState<PickedVideoFile | null>(null)
  const [uploadingVideo, setUploadingVideo] = useState(false)
  const [overlayPreview, setOverlayPreview] = useState<OverlaySpec | null>(null)
  const [prompt, setPrompt] = useState('')
  const [videos, setVideos] = useState<VideoJobRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const videoInputRef = useRef<HTMLInputElement | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [v, prods] = await Promise.all([listVideoJobs(), getProducts()])
      setVideos(v)
      setCatalog((prods ?? []).filter((p) => !p.archived))
    } catch (err) {
      showToast('โหลดข้อมูลวิดีโอไม่สำเร็จ: ' + String((err as Error)?.message || err).slice(0, 140), 'error')
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load])

  // อัปเดตสถานะงานเองระหว่างมีงาน pending/running (เหมือนเดิม — ไม่ต้องกดรีเฟรชเอง)
  useEffect(() => {
    const active = videos.some((v) => v.status === 'pending' || v.status === 'running')
    if (!active) return
    const t = setInterval(() => { void listVideoJobs().then(setVideos).catch(() => {}) }, 5000)
    return () => clearInterval(t)
  }, [videos])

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
    setPrompt(buildVideoPrompt({ brand, menuNames: selectedMenus.map((p) => p.name), extraPrompt: prompt }))
    showToast('สร้าง/ปรับ prompt จากข้อมูลเมนูและแบรนด์แล้ว', 'success')
  }

  async function handleVideoUpload(file: File | undefined) {
    if (!file) return
    setUploadingVideo(true)
    try {
      const asset = await uploadMediaAsset(file, 'video', 'video reference/background')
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
    const overlay = overlayMode === 'overlay' ? buildOverlaySpec({ brand, menus: menuRefs }) : null
    setBusy(true)
    try {
      await createVideoJob({
        prompt,
        mode: overlayMode,
        reference_image_urls: menuRefs.map((m) => m.image_url).filter(Boolean),
        background_video_url: videoFile?.url ?? null,
        overlay,
      })
      showToast(overlayMode === 'overlay' ? 'สร้างพรีวิว/คิววิดีโอ overlay แล้ว' : 'ติดคิววิดีโอแล้ว', 'success')
      setOverlayPreview(null)
      await load()
    } catch (err) {
      showToast(String((err as Error)?.message || err).slice(0, 180), 'error')
    } finally { setBusy(false) }
  }

  if (loading) return <div className="card p-4 text-sm text-brand-muted">กำลังโหลดข้อมูลวิดีโอ…</div>

  return (
    <div className="space-y-4" data-testid="video-studio-panel">
      <div className="card p-4">
        <h2 className="text-lg font-bold text-brand-accent mb-1">🎬 วิดีโอการตลาด</h2>
        <p className="text-xs text-brand-muted mb-3">เลือกโหมดก่อนทำงาน — สองโหมดใช้เครื่องมือคนละชุดและค่าใช้จ่ายต่างกัน</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2" role="radiogroup" aria-label="โหมดวิดีโอ">
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'model'}
            onClick={() => setMode('model')}
            data-testid="video-mode-model"
            className={`text-left rounded-xl border p-3 text-sm ${mode === 'model' ? 'border-brand-primary bg-brand-primary/10 font-semibold' : 'border-brand-border hover:border-brand-primary'}`}
          >
            <span className="block">🤖 โหมดที่ 1 · วิดีโอจากโมเดล (เสียเงิน)</span>
            <span className="block text-xs text-brand-muted mt-1 font-normal">ส่ง prompt + รูปเมนู/วิดีโออ้างอิงให้โมเดลวิดีโอ — ใช้เครดิตจริงต่อครั้ง</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'template'}
            onClick={() => setMode('template')}
            data-testid="video-mode-template"
            className={`text-left rounded-xl border p-3 text-sm ${mode === 'template' ? 'border-brand-primary bg-brand-primary/10 font-semibold' : 'border-brand-border hover:border-brand-primary'}`}
          >
            <span className="block">🎞️ โหมดที่ 2 · ประกอบจากเทมเพลต (ฟรี)</span>
            <span className="block text-xs text-brand-muted mt-1 font-normal">ใช้ ffmpeg ประกอบวิดีโอจากเทมเพลต + ภาพเมนูของคุณเอง · ต้องมี worker (ffmpeg host) เปิดอยู่</span>
          </button>
        </div>
      </div>

      {mode === 'template' && <VideoTemplatePanel />}

      {mode === 'model' && (
        <>
          <section className="card p-4" data-testid="wp4-video-section">
            <h2 className="text-lg font-bold text-brand-accent mb-2">🤖 วิดีโอจากโมเดล (seedance → hailuo)</h2>

            {/* Output mode */}
            <div className="mb-3" data-testid="wp4-mode">
              <span className="text-sm font-semibold mr-2">โหมดการสร้างผลลัพธ์:</span>
              <label className="inline-flex items-center gap-1 mr-4 text-sm">
                <input type="radio" className="radio radio-primary radio-xs" name="wp4-mode" checked={overlayMode === 'model'} onChange={() => setOverlayMode('model')} />
                (a) ส่ง prompt + รูป/วิดีโออ้างอิง → โมเดลวิดีโอ
              </label>
              <label className="inline-flex items-center gap-1 text-sm">
                <input type="radio" className="radio radio-primary radio-xs" name="wp4-mode" checked={overlayMode === 'overlay'} onChange={() => setOverlayMode('overlay')} />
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

            {/* Prompt + auto-generate */}
            <div className="mb-3">
              <div className="text-sm font-semibold mb-1">prompt วิดีโอ</div>
              <textarea className="textarea textarea-bordered textarea-sm w-full min-h-64 leading-relaxed" rows={10} placeholder="prompt วิดีโอ (กรอกเอง หรือกดสร้างอัตโนมัติจากข้อมูลเมนู/แบรนด์)" value={prompt} onChange={(e) => setPrompt(e.target.value)} data-testid="wp4-prompt" />
              <div className="flex gap-2 mt-2">
                <button type="button" className="btn btn-sm btn-outline" onClick={handleAutoPrompt} data-testid="wp4-auto-prompt">✨ สร้าง/ปรับ prompt อัตโนมัติ</button>
                {overlayMode === 'overlay' && (
                  <button type="button" className="btn btn-sm btn-outline" onClick={handleBuildOverlayPreview} data-testid="wp4-build-overlay">สร้างพรีวิว Overlay</button>
                )}
                <button type="button" className="btn btn-primary btn-sm" disabled={busy || !prompt.trim()} onClick={() => void handleCreateVideo()} data-testid="wp4-create">
                  {overlayMode === 'overlay' ? 'สร้างพรีวิว/คิว overlay' : 'สร้างคิววิดีโอ (ใช้เครดิต)'}
                </button>
              </div>
            </div>

            {/* Overlay preview (mode b) with safe fallback */}
            {overlayMode === 'overlay' && overlayPreview && (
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
          </section>

          <section className="card p-4" data-testid="video-jobs-section">
            <h2 className="text-lg font-bold text-brand-accent mb-2">📋 งานวิดีโอจากโมเดล (10 รายการล่าสุด)</h2>
            <div className="overflow-x-auto">
              <table className="table table-sm"><thead><tr><th>Prompt</th><th>Model</th><th>Status</th><th>Output</th></tr></thead><tbody>
                {videos.slice(0, 10).map((v) => <tr key={v.id}><td className="max-w-xs truncate">{v.prompt}</td><td>{v.model}</td><td>{v.status}</td><td>{v.output_url ? <a className="link" href={v.output_url} target="_blank" rel="noreferrer">เปิด</a> : v.error || '-'}</td></tr>)}
                {videos.length === 0 && <tr><td colSpan={4} className="text-brand-muted">ยังไม่มีงาน</td></tr>}
              </tbody></table>
            </div>
            <button type="button" className="btn btn-outline btn-sm mt-2" onClick={() => void load()} data-testid="video-jobs-refresh">รีเฟรชรายการ</button>
          </section>
        </>
      )}
    </div>
  )
}

