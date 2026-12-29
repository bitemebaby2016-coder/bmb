import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { showToast } from '@/components/ui/ToastContainer'
import { getProducts } from '@/lib/bmbAdminApi_products'
import { uploadMediaAsset } from '@/lib/bmbAdminApi_media'
import {
  createComposeJob, createVideoTemplate, deleteVideoTemplate, listComposeJobs,
  listVideoTemplates, updateVideoTemplate, type ComposeJobRow,
} from '@/lib/bmbAdminApi_videoTemplate'
import {
  emptyImageSlotWarnings, normalizeScenes, parseComposeDraft, storyboardDuration, validateIngredients,
  DEFAULT_SCENE_EFFECT, SCENE_EFFECTS,
  type ComposeIngredients, type SceneEffect, type StoryboardScene, type VideoComposeDraft, type VideoTemplate,
} from '@/lib/videoStoryboard'
import { defaultVideoPromoBrand, type VideoPromoBrand } from '@/lib/videoPromo'
import { getWorkerStatus, startWorker, stopWorker } from '@/lib/workerBridge'
import type { Product } from '@/types'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

interface PickedFile {
  url: string
  name: string
  size: number
}

export function VideoTemplatePanel() {
  const [templates, setTemplates] = useState<VideoTemplate[]>([])
  const [jobs, setJobs] = useState<ComposeJobRow[]>([])
  const [catalog, setCatalog] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  // Template authoring
  const [newName, setNewName] = useState('')
  const [newVideo, setNewVideo] = useState<PickedFile | null>(null)
  const [uploadingNew, setUploadingNew] = useState(false)
  const newVideoRef = useRef<HTMLInputElement | null>(null)
  // Separate background asset (image OR video), decoupled from the reference video.
  const [newBgType, setNewBgType] = useState<'video' | 'image'>('video')
  const [newBg, setNewBg] = useState<PickedFile | null>(null)
  const [uploadingNewBg, setUploadingNewBg] = useState(false)
  const newBgRef = useRef<HTMLInputElement | null>(null)
  // Replace background on an existing (selected) template.
  const [editBgType, setEditBgType] = useState<'video' | 'image'>('video')
  const [uploadingEditBg, setUploadingEditBg] = useState(false)
  const editBgRef = useRef<HTMLInputElement | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [sceneDraft, setSceneDraft] = useState<StoryboardScene[]>([])

  // Compose ingredients
  const [brand, setBrand] = useState<VideoPromoBrand>(() => defaultVideoPromoBrand())
  const [slotProduct, setSlotProduct] = useState<Record<number, string>>({})
  const [galleryScene, setGalleryScene] = useState(0)
  const skipDraftSaveRef = useRef(true)
  const saveTimerRef = useRef<number | null>(null)
  const [audioMode, setAudioMode] = useState<'replace' | 'mix' | 'keep'>('keep')
  const [audioFile, setAudioFile] = useState<PickedFile | null>(null)
  const [logoFile, setLogoFile] = useState<PickedFile | null>(null)
  const [uploadingAudio, setUploadingAudio] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const audioRef = useRef<HTMLInputElement | null>(null)
  const logoRef = useRef<HTMLInputElement | null>(null)
  // Motion effect (global default + per-scene override)
  const [effect, setEffect] = useState<SceneEffect>(DEFAULT_SCENE_EFFECT)
  const [sceneEffects, setSceneEffects] = useState<Record<number, SceneEffect>>({})

  // Worker (ffmpeg host) toggle
  const [workerRunning, setWorkerRunning] = useState(false)
  const [bridgeOnline, setBridgeOnline] = useState(true)
  const [workerBusy, setWorkerBusy] = useState(false)

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true)
    try {
      const [t, j, prods] = await Promise.all([listVideoTemplates(), listComposeJobs(), getProducts()])
      setTemplates(t)
      setJobs(j)
      setCatalog((prods ?? []).filter((p) => !p.archived))
      setSelectedId((prev) => (prev && t.some((x) => x.id === prev) ? prev : t[0]?.id ?? ''))
    } catch (err) {
      showToast('โหลดเทมเพลตไม่สำเร็จ: ' + String((err as Error)?.message || err).slice(0, 140), 'error')
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load])

  // Poll the local worker bridge for status.
  useEffect(() => {
    let alive = true
    const tick = async () => {
      const s = await getWorkerStatus()
      if (!alive) return
      setBridgeOnline(s !== null)
      setWorkerRunning(s?.running ?? false)
    }
    void tick()
    const id = setInterval(tick, 5000)
    return () => { alive = false; clearInterval(id) }
  }, [])

  async function toggleWorker() {
    setWorkerBusy(true)
    try {
      const s = workerRunning ? await stopWorker() : await startWorker()
      setWorkerRunning(s.running)
      setBridgeOnline(true)
      showToast(s.running ? 'เปิด worker แล้ว' : 'ปิด worker แล้ว', 'success')
    } catch {
      setBridgeOnline(false)
      showToast('สั่ง worker ไม่สำเร็จ — bridge อาจออฟไลน์', 'error')
    } finally { setWorkerBusy(false) }
  }

  const selected = useMemo(() => templates.find((t) => t.id === selectedId) || null, [templates, selectedId])
  const published = useMemo(() => templates.filter((t) => t.status === 'published'), [templates])

  useEffect(() => {
    skipDraftSaveRef.current = true
    const saved = selected ? parseComposeDraft(selected.storyboard) : null
    setSceneDraft(selected ? normalizeScenes(selected.storyboard?.scenes as StoryboardScene[] | undefined) : [])
    setBrand(saved?.brand ? { ...defaultVideoPromoBrand(), ...saved.brand } : defaultVideoPromoBrand())
    setSlotProduct(saved?.slotProduct
      ? Object.fromEntries(Object.entries(saved.slotProduct).map(([k, v]) => [Number(k), String(v)]))
      : {})
    setAudioMode(saved?.audioMode ?? 'keep')
    setAudioFile(saved?.replacementAudioUrl ? { url: saved.replacementAudioUrl, name: saved.replacementAudioName ?? 'audio', size: 0 } : null)
    setLogoFile(saved?.logoUrl ? { url: saved.logoUrl, name: saved.logoName ?? 'logo', size: 0 } : null)
    setEffect(saved?.effect ?? DEFAULT_SCENE_EFFECT)
    setSceneEffects(saved?.sceneEffects
      ? Object.fromEntries(Object.entries(saved.sceneEffects).map(([k, v]) => [Number(k), v as SceneEffect]))
      : {})
    window.setTimeout(() => { skipDraftSaveRef.current = false }, 120)
  }, [selectedId])

  // Auto-save the compose draft (menu picks, brand text, audio/logo, effects) onto the template.
  useEffect(() => {
    if (skipDraftSaveRef.current || !selected) return
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
    const id = selected.id
    saveTimerRef.current = window.setTimeout(() => {
      void updateVideoTemplate(id, { scenes: sceneDraft, composeDraft: buildComposeDraft() })
        .then(() => load({ silent: true }))
        .catch((err) => showToast('บันทึกอัตโนมัติไม่สำเร็จ: ' + String((err as Error)?.message || err).slice(0, 120), 'error'))
    }, 900)
    return () => { if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current) }
    // eslint-safe: selected.id is stable per template; state deps above drive re-runs
  }, [brand, slotProduct, audioMode, audioFile, logoFile, effect, sceneEffects, sceneDraft, selectedId])

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true)
    try { await fn(); showToast(ok, 'success'); await load() }
    catch (err) { showToast(String((err as Error)?.message || err).slice(0, 180), 'error') }
    finally { setBusy(false) }
  }

  function buildComposeDraft(): VideoComposeDraft {
    return {
      brand,
      slotProduct: Object.fromEntries(Object.entries(slotProduct)),
      audioMode,
      replacementAudioUrl: audioFile?.url ?? null,
      replacementAudioName: audioFile?.name ?? null,
      logoUrl: logoFile?.url ?? null,
      logoName: logoFile?.name ?? null,
      effect,
      sceneEffects: Object.fromEntries(Object.entries(sceneEffects)),
    }
  }

  async function handleNewVideo(file: File | undefined) {
    if (!file) return
    setUploadingNew(true)
    try {
      const asset = await uploadMediaAsset(file, 'video', 'wp4 template reference video')
      if (!asset) { showToast('อัปโหลดวิดีโอไม่สำเร็จ', 'error'); return }
      setNewVideo({ url: asset.url, name: file.name, size: file.size })
      showToast('อัปโหลดวิดีโอเทมเพลตแล้ว', 'success')
    } catch (err) {
      showToast('อัปโหลดวิดีโอผิดพลาด: ' + String((err as Error)?.message || err).slice(0, 160), 'error')
    } finally {
      setUploadingNew(false)
      if (newVideoRef.current) newVideoRef.current.value = ''
    }
  }

  async function handleNewBackground(file: File | undefined) {
    if (!file) return
    setUploadingNewBg(true)
    try {
      const asset = await uploadMediaAsset(file, newBgType, 'wp4 template background')
      if (!asset) { showToast('อัปโหลดพื้นหลังไม่สำเร็จ', 'error'); return }
      setNewBg({ url: asset.url, name: file.name, size: file.size })
      showToast('อัปโหลดพื้นหลังแล้ว', 'success')
    } catch (err) {
      showToast('อัปโหลดพื้นหลังผิดพลาด: ' + String((err as Error)?.message || err).slice(0, 160), 'error')
    } finally {
      setUploadingNewBg(false)
      if (newBgRef.current) newBgRef.current.value = ''
    }
  }

  async function handleEditBackground(file: File | undefined) {
    if (!file || !selected) return
    setUploadingEditBg(true)
    try {
      const asset = await uploadMediaAsset(file, editBgType, 'wp4 template background')
      if (!asset) { showToast('อัปโหลดพื้นหลังไม่สำเร็จ', 'error'); return }
      await run(() => updateVideoTemplate(selected.id, { background_url: asset.url, background_type: editBgType }), `แทนที่พื้นหลังของ "${selected.name}" แล้ว (ไม่ได้สร้างเทมเพลตใหม่)`)
    } catch (err) {
      showToast('อัปโหลดพื้นหลังผิดพลาด: ' + String((err as Error)?.message || err).slice(0, 160), 'error')
    } finally {
      setUploadingEditBg(false)
      if (editBgRef.current) editBgRef.current.value = ''
    }
  }

  async function handleCreateTemplate() {
    if (!newName.trim()) { showToast('กรอกชื่อเทมเพลต', 'error'); return }
    await run(() => createVideoTemplate({
      name: newName,
      source_video_url: newVideo?.url ?? null,
      background_url: newBg?.url ?? null,
      background_type: newBgType,
      scenes: [],
    }), 'สร้างเทมเพลตแล้ว')
    setNewName(''); setNewVideo(null); setNewBg(null)
  }

  function updateScene(index: number, patch: Partial<StoryboardScene>) {
    setSceneDraft((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)))
  }
  async function setSlotAndSave(index: number, type: string) {
    const next = sceneDraft.map((s, i) => (i === index ? { ...s, imageSlotType: type || null } : s))
    setSceneDraft(next)
    if (selected) await run(() => updateVideoTemplate(selected.id, { scenes: next }), 'บันทึกช่องภาพแล้ว')
  }
  function addScene() {
    setSceneDraft((prev) => {
      const last = prev[prev.length - 1]
      const start = last ? last.endTime : 0
      return [...prev, { sceneIndex: prev.length, startTime: start, endTime: start + 3, imageSlotType: 'menu', textZone: { x: 0.1, y: 0.12, w: 0.8, h: 0.2 } }]
    })
  }
  function removeScene(index: number) {
    setSceneDraft((prev) => prev.filter((_, i) => i !== index).map((s, i) => ({ ...s, sceneIndex: i })))
  }

  const menuImages = useMemo(
    () => Object.entries(slotProduct)
      .map(([idx, pid]) => {
        const p = catalog.find((x) => x.id === pid)
        return p ? { sceneIndex: Number(idx), image_url: p.image_url, name: p.name } : null
      })
      .filter((x): x is { sceneIndex: number; image_url: string; name: string } => !!x),
    [slotProduct, catalog],
  )

  const ingredients: ComposeIngredients = useMemo(() => ({
    brand, menuImages, replacementAudioUrl: audioFile?.url ?? null,
    logoUrl: logoFile?.url ?? null, audioMode, effect,
    sceneEffects: Object.fromEntries(Object.entries(sceneEffects)),
  }), [brand, menuImages, audioFile, logoFile, audioMode, effect, sceneEffects])

  const warnings = useMemo(
    () => (selected ? emptyImageSlotWarnings(selected.storyboard?.scenes as StoryboardScene[] | undefined, ingredients) : []),
    [selected, ingredients],
  )

  async function handleUploadAudio(file: File | undefined) {
    if (!file) return
    setUploadingAudio(true)
    try {
      const asset = await uploadMediaAsset(file, 'audio', 'wp4 replacement audio')
      if (!asset) { showToast('อัปโหลดออดิโอไม่สำเร็จ', 'error'); return }
      setAudioFile({ url: asset.url, name: file.name, size: file.size })
    } catch (err) { showToast('อัปโหลดออดิโอผิดพลาด: ' + String((err as Error)?.message || err).slice(0, 160), 'error') }
    finally { setUploadingAudio(false); if (audioRef.current) audioRef.current.value = '' }
  }
  async function handleUploadLogo(file: File | undefined) {
    if (!file) return
    setUploadingLogo(true)
    try {
      const asset = await uploadMediaAsset(file, 'image', 'wp4 logo')
      if (!asset) { showToast('อัปโหลดโลโก้ไม่สำเร็จ', 'error'); return }
      setLogoFile({ url: asset.url, name: file.name, size: file.size })
    } catch (err) { showToast('อัปโหลดโลโก้ผิดพลาด: ' + String((err as Error)?.message || err).slice(0, 160), 'error') }
    finally { setUploadingLogo(false); if (logoRef.current) logoRef.current.value = '' }
  }

  async function handleSubmitCompose() {
    if (!selected) { showToast('เลือกเทมเพลตก่อน', 'error'); return }
    const v = validateIngredients(ingredients)
    if (!v.ok) { showToast(v.errors[0], 'error'); return }
    await run(async () => {
      await updateVideoTemplate(selected.id, { scenes: sceneDraft, composeDraft: buildComposeDraft() })
      await createComposeJob({ template_id: selected.id, ingredients })
    }, 'บันทึก storyboard + ติดคิว compose แล้ว')
  }

  useEffect(() => {
    const ss = sceneDraft.filter((s) => s.imageSlotType)
    if (ss.length > 0 && !ss.some((s) => s.sceneIndex === galleryScene)) setGalleryScene(ss[0].sceneIndex)
  }, [sceneDraft, galleryScene])

  // Auto-refresh compose job list while a job is in flight
  useEffect(() => {
    if (!jobs.some((j) => j.status === 'pending' || j.status === 'running')) return
    const t = setInterval(() => {
      listComposeJobs().then((j) => setJobs(j)).catch(() => {})
    }, 5000)
    return () => clearInterval(t)
  }, [jobs])

  if (loading) return <div className="card p-4 text-sm text-brand-muted">กำลังโหลดเทมเพลต…</div>

  const slotScenes = sceneDraft.filter((s) => s.imageSlotType)

  return (
    <div className="space-y-6">
      <section className="card p-4" data-testid="wp4-template-section">
        <h2 className="text-lg font-bold text-brand-accent mb-2">🎞️ WP4 — เทมเพลตวิดีโอ (Storyboard + ffmpeg)</h2>
        <div className="mb-3 text-xs bg-base-200 rounded p-2 leading-relaxed" data-testid="wp4-mode-banner">
          <div className="font-semibold text-brand-fg">🆓 โหมดนี้ = ไม่เสียเงิน (ประกอบจากเทมเพลต)</div>
          <div className="text-brand-muted">ใช้ ffmpeg ประกอบวิดีโอจากเทมเพลต + ภาพเมนูของคุณเอง ไม่พึ่งโมเดลวิดีโอ — ต้องมี worker (ffmpeg host) ทำงานบนเครื่องที่รัน <code>scripts/worker-bridge.mjs</code></div>
          {!bridgeOnline && (
            <div className="mt-2 rounded border border-error/50 bg-error/10 p-2 text-error" data-testid="wp4-worker-offline-warn">
              ⚠️ ยังไม่ได้เชื่อม worker บนเครื่องนี้ — งาน compose จะค้าง pending จนกว่าจะเปิด bridge/worker · ถ้าไม่มีเครื่อง ffmpeg ให้ใช้โหมด “วิดีโอจากโมเดล” แทน
            </div>
          )}
        </div>

        {/* Create template */}
        <div className="mb-4" data-testid="wp4-template-create">
          <div className="text-sm font-semibold mb-1">สร้างเทมเพลตใหม่</div>
          <div className="flex flex-col gap-2">
            <div className="flex flex-col md:flex-row gap-2 items-start">
              <input className="input input-bordered input-sm md:w-64" placeholder="ชื่อเทมเพลต" value={newName} onChange={(e) => setNewName(e.target.value)} data-testid="wp4-template-name" />
              <button type="button" className="btn btn-primary btn-sm" disabled={busy || uploadingNew || uploadingNewBg || !newName.trim()} onClick={() => void handleCreateTemplate()} data-testid="wp4-template-create-btn">สร้างเทมเพลต</button>
            </div>
            {/* ต้นแบบ = คลิปหลักที่เล่น (base) + หาฉากอัตโนมัติ */}
            <div className="flex flex-col md:flex-row gap-2 items-start">
              <span className="text-xs font-semibold w-40 shrink-0">ต้นแบบ (คลิปหลัก)</span>
              <input ref={newVideoRef} type="file" accept="video/*" className="file-input file-input-bordered file-input-sm" disabled={uploadingNew} onChange={(e) => void handleNewVideo(e.target.files?.[0])} data-testid="wp4-template-file" />
              {newVideo && <span className="text-xs text-brand-muted">{newVideo.name} · {formatBytes(newVideo.size)}</span>}
            </div>
            {/* พื้นหลัง = แผ่นรองด้านหลัง (ภาพ/วิดีโอสั้น) — ไม่บังคับ */}
            <div className="flex flex-col md:flex-row gap-2 items-start">
              <span className="text-xs font-semibold w-40 shrink-0">พื้นหลัง (แผ่นรอง)</span>
              <select className="select select-bordered select-xs w-24" value={newBgType} onChange={(e) => { setNewBgType(e.target.value as 'video' | 'image'); setNewBg(null) }} data-testid="wp4-bg-type">
                <option value="video">วิดีโอ</option>
                <option value="image">ภาพ</option>
              </select>
              <input ref={newBgRef} type="file" accept={newBgType === 'video' ? 'video/*' : 'image/*'} className="file-input file-input-bordered file-input-sm" disabled={uploadingNewBg} onChange={(e) => void handleNewBackground(e.target.files?.[0])} data-testid="wp4-bg-file" />
              {newBg && <span className="text-xs text-brand-muted">{newBg.name} · {formatBytes(newBg.size)}</span>}
            </div>
            <div className="text-[10px] text-brand-muted leading-relaxed">ต้นแบบ = คลิปหลักที่เล่น (ฐานภาพ) + ใช้หาฉากอัตโนมัติ · พื้นหลัง = แผ่นรองด้านหลังต้นแบบ (ถ้าไม่มีต้นแบบ จะใช้พื้นหลังเป็นฐานแทน)</div>
            {uploadingNew && <div className="text-xs text-brand-muted">กำลังอัปโหลดวิดีโออ้างอิง…</div>}
            {uploadingNewBg && <div className="text-xs text-brand-muted">กำลังอัปโหลดพื้นหลัง…</div>}
          </div>
        </div>

        {/* Template list */}
        <div className="mb-4">
          <div className="text-sm font-semibold mb-1">เทมเพลตทั้งหมด ({templates.length})</div>
          {templates.length === 0 && <div className="text-xs text-brand-muted">ยังไม่มีเทมเพลต</div>}
          <div className="flex flex-wrap gap-2">
            {templates.map((t) => (
              <button key={t.id} type="button" className={`btn btn-xs ${t.id === selectedId ? 'btn-primary' : 'btn-outline'}`} onClick={() => setSelectedId(t.id)} data-testid={`wp4-template-pick-${t.id}`}>
                {t.name} · {t.status}
              </button>
            ))}
          </div>
        </div>

        {/* Storyboard editor */}
        {selected && (
          <div className="mb-4" data-testid="wp4-storyboard-editor">
            <div className="flex items-center gap-2 mb-2">
              <div className="text-sm font-semibold">Storyboard: {selected.name}</div>
              <button type="button" className="btn btn-xs btn-outline" onClick={() => void run(() => updateVideoTemplate(selected.id, { scenes: sceneDraft }), 'บันทึก storyboard แล้ว')} data-testid="wp4-scenes-save">บันทึก</button>
              <button type="button" className="btn btn-xs btn-outline" onClick={() => void run(() => updateVideoTemplate(selected.id, { status: selected.status === 'published' ? 'draft' : 'published' }), 'อัปเดตสถานะเทมเพลตแล้ว')} data-testid="wp4-template-toggle">
                {selected.status === 'published' ? 'ยกเลิกเผยแพร่' : 'เผยแพร่'}
              </button>
              <button type="button" className="btn btn-xs btn-error btn-outline" onClick={() => void run(() => deleteVideoTemplate(selected.id), 'ลบเทมเพลตแล้ว')} data-testid="wp4-template-delete">ลบ</button>
            </div>
            {/* Background (image/video) of this template — replace in place, no re-create needed */}
            <div className="border border-base-300 rounded p-2 mb-2 bg-base-200/40" data-testid="wp4-edit-bg">
              <div className="text-xs font-semibold">
                พื้นหลังของเทมเพลตนี้: {selected.background_type === 'image' ? 'ภาพ' : selected.background_type === 'video' ? 'วิดีโอ' : 'ยังไม่ได้ตั้ง (ใช้วิดีโออ้างอิงแทน)'}
                {selected.background_url && (
                  <> · <a className="link" href={selected.background_url} target="_blank" rel="noreferrer">เปิดดูไฟล์ปัจจุบัน</a></>
                )}
              </div>
              <div className="text-[11px] text-brand-muted mt-0.5">แทนที่ได้เลย — เลือกประเภท + เลือกไฟล์ ระบบบันทึกทับเทมเพลตนี้ทันที (ไม่ต้องสร้างเทมเพลตใหม่)</div>
              <div className="flex flex-wrap gap-2 items-center mt-1">
                <select className="select select-bordered select-xs w-24" value={editBgType} onChange={(e) => setEditBgType(e.target.value as 'video' | 'image')} data-testid="wp4-edit-bg-type">
                  <option value="video">วิดีโอ</option>
                  <option value="image">ภาพ</option>
                </select>
                <input ref={editBgRef} type="file" accept={editBgType === 'video' ? 'video/*' : 'image/*'} className="file-input file-input-bordered file-input-sm" disabled={uploadingEditBg} onChange={(e) => void handleEditBackground(e.target.files?.[0])} data-testid="wp4-edit-bg-file" />
                {uploadingEditBg && <span className="text-xs text-brand-muted">กำลังอัปโหลด…</span>}
              </div>
            </div>
            <div className="space-y-2">
              {sceneDraft.map((s, i) => (
                <div key={i} className="flex flex-wrap items-end gap-2 border border-base-300 rounded p-2" data-testid={`wp4-scene-${i}`}>
                  <div className="text-xs font-semibold w-16">ฉาก {i + 1}</div>
                  <label className="text-xs">เริ่ม
                    <input type="number" step="0.1" className="input input-bordered input-xs w-20 ml-1" value={s.startTime} onChange={(e) => updateScene(i, { startTime: Number(e.target.value) })} />
                  </label>
                  <label className="text-xs">จบ
                    <input type="number" step="0.1" className="input input-bordered input-xs w-20 ml-1" value={s.endTime} onChange={(e) => updateScene(i, { endTime: Number(e.target.value) })} />
                  </label>
                  <label className="text-xs">ช่องภาพ
                    <select className="select select-bordered select-xs ml-1" value={s.imageSlotType ?? ''} onChange={(e) => updateScene(i, { imageSlotType: e.target.value || null })}>
                      <option value="">(ไม่มี)</option>
                      <option value="menu">menu</option>
                      <option value="logo">logo</option>
                    </select>
                  </label>
                  {s.imageSlotType && (() => {
                    const pid = slotProduct[i] ?? ''
                    const prod = pid ? catalog.find((x) => x.id === pid) : null
                    return (
                      <label className="text-xs">รูปเมนู
                        <select className="select select-bordered select-xs ml-1 max-w-[12rem]" value={pid} onChange={(e) => setSlotProduct((prev) => ({ ...prev, [i]: e.target.value }))} data-testid={`wp4-scene-img-${i}`}>
                          <option value="">(ยังไม่เลือก)</option>
                          {catalog.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        {prod?.image_url ? <img src={prod.image_url} alt={prod.name} className="inline-block w-8 h-8 object-cover rounded border ml-1 align-middle" /> : <span className="text-[10px] text-brand-muted ml-1">ไม่มีรูป</span>}
                      </label>
                    )
                  })()}
                  <button type="button" className="btn btn-xs btn-error btn-outline" onClick={() => removeScene(i)}>ลบฉาก</button>
                </div>
              ))}
              <button type="button" className="btn btn-xs btn-outline" onClick={addScene} data-testid="wp4-scene-add">+ เพิ่มฉาก</button>
            </div>
            {sceneDraft.length > 0 && <div className="text-xs text-brand-muted mt-1">ความยาวรวม: {storyboardDuration(sceneDraft).toFixed(1)} วินาที</div>}
          </div>
        )}
      </section>

      {/* Worker (ffmpeg host) toggle */}
      <section className="card p-4" data-testid="wp4-worker-section">
        <h2 className="text-lg font-bold text-brand-accent mb-2">⚙️ Worker (ffmpeg host)</h2>
        <div className="flex items-center gap-3">
          <input type="checkbox" className="toggle toggle-primary" checked={workerRunning} disabled={workerBusy || !bridgeOnline} onChange={() => void toggleWorker()} data-testid="wp4-worker-toggle" />
          <div className="text-sm">
            {!bridgeOnline ? (
              <span className="text-error">Bridge ออฟไลน์ — รัน <code>node scripts/worker-bridge.mjs</code> บนเครื่อง ffmpeg ก่อน</span>
            ) : workerRunning ? (
              <span className="text-success">Worker กำลังทำงาน — รับงาน pending ได้ (ปิดได้เมื่อเสร็จ ไม่ต้องรัน 24/7)</span>
            ) : (
              <span className="text-brand-muted">Worker ปิดอยู่ — เปิดก่อนกด compose แล้วปิดหลังเสร็จ</span>
            )}
          </div>
        </div>
      </section>

      {/* Compose */}
      <section className="card p-4" data-testid="wp4-compose-section">
        <h2 className="text-lg font-bold text-brand-accent mb-2">🧩 ประกอบวิดีโอโปรโมท (จาก ffmpeg)</h2>
        {published.length === 0 ? (
          <div className="text-sm text-brand-muted">ยังไม่มีเทมเพลตที่เผยแพร่ — สร้างและเผยแพร่เทมเพลตก่อน</div>
        ) : (
          <>
            <div className="mb-3">
              <select className="select select-bordered select-sm w-full md:w-96" value={selectedId} onChange={(e) => setSelectedId(e.target.value)} data-testid="wp4-compose-template">
                {published.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>

            {/* Brand text */}
            <div className="mb-3">
              <div className="text-sm font-semibold mb-1">ขั้นที่ 1 · ข้อความแบรนด์</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <input className="input input-bordered input-sm" placeholder="ชื่อแบรนด์" value={brand.brandName} onChange={(e) => setBrand({ ...brand, brandName: e.target.value })} data-testid="wp4-c-brand" />
                <input className="input input-bordered input-sm" placeholder="ข้อความหลัก" value={brand.headline} onChange={(e) => setBrand({ ...brand, headline: e.target.value })} data-testid="wp4-c-headline" />
                <input className="input input-bordered input-sm" placeholder="เวลาเปิด-ปิด" value={brand.hours} onChange={(e) => setBrand({ ...brand, hours: e.target.value })} data-testid="wp4-c-hours" />
                <input className="input input-bordered input-sm" placeholder="ช่องทางติดต่อ" value={brand.contact} onChange={(e) => setBrand({ ...brand, contact: e.target.value })} data-testid="wp4-c-contact" />
              </div>
            </div>

            {/* Menu image per slot */}
            {sceneDraft.length > 0 && (
              <div className="mb-3">
                <div className="text-sm font-semibold mb-1">ขั้นที่ 2 · วัตถุดิบ (ภาพเมนูต่อฉาก)</div>
                <div className="text-[11px] text-brand-muted mb-1">เลือกเมนูของคุณใส่แทนแต่ละฉาก — นี่คือการเปลี่ยนวัตถุดิบ (ไม่ต้องใช้ prompt ของส่วนเสียเงิน)</div>
                {slotScenes.length === 0 && (
                  <div className="border border-warning/50 bg-warning/10 rounded p-2 mb-2" data-testid="wp4-no-slot-hint">
                    <div className="text-xs mb-1">เทมเพลตนี้ยังไม่มีฉากที่ตั้ง "ช่องภาพ" — ตั้งด้านล่างนี้เลย (ฉากไหนที่จะใส่รูปเมนู ให้เลือก menu)</div>
                    {sceneDraft.map((s, i) => (
                      <div key={i} className="flex items-center gap-2 mb-1">
                        <span className="text-xs w-16">ฉาก {i + 1}</span>
                        <select className="select select-bordered select-xs" value={s.imageSlotType ?? ''} onChange={(e) => void setSlotAndSave(i, e.target.value)} data-testid={`wp4-inline-slot-${i}`}>
                          <option value="">(ไม่มี)</option>
                          <option value="menu">menu</option>
                          <option value="logo">logo</option>
                        </select>
                      </div>
                    ))}
                  </div>
                )}

                {slotScenes.length > 0 && (
                  <div className="border border-base-300 rounded p-2 mb-2 bg-base-200/40" data-testid="wp4-menu-gallery">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-xs font-semibold">คลังเมนูของคุณ ({catalog.length})</span>
                    <label className="text-xs">ใส่รูปนี้ในฉาก
                      <select className="select select-bordered select-xs ml-1" value={galleryScene} onChange={(e) => setGalleryScene(Number(e.target.value))} data-testid="wp4-gallery-scene">
                        {slotScenes.map((s) => <option key={s.sceneIndex} value={s.sceneIndex}>ฉาก {s.sceneIndex + 1}</option>)}
                      </select>
                    </label>
                  </div>
                  {catalog.length === 0 ? (
                    <div className="text-xs text-error">ยังไม่มีเมนูใน admin — เพิ่มสินค้า/เมนูก่อน แล้วค่อยกลับมาเลือก</div>
                  ) : (
                    <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                      {catalog.map((p) => (
                        <button key={p.id} type="button" className={`border rounded p-1 text-left ${slotProduct[galleryScene] === p.id ? 'border-primary bg-primary/10' : 'border-base-300'}`} onClick={() => setSlotProduct((prev) => ({ ...prev, [galleryScene]: p.id }))} data-testid={`wp4-gallery-pick-${p.id}`}>
                          {p.image_url ? <img src={p.image_url} alt={p.name} className="w-full h-16 object-cover rounded" /> : <div className="w-full h-16 bg-base-300 rounded flex items-center justify-center text-[10px]">ไม่มีรูป</div>}
                          <div className="text-[10px] truncate mt-0.5">{p.name}</div>
                        </button>
                      ))}
                    </div>
                  )}
                  </div>
                )}

                {slotScenes.map((s) => {
                  const pid = slotProduct[s.sceneIndex] ?? ''
                  const prod = pid ? catalog.find((x) => x.id === pid) : null
                  return (
                    <div key={s.sceneIndex} className="flex items-center gap-2 mb-1" data-testid={`wp4-slot-${s.sceneIndex}`}>
                      <span className="text-xs w-20">ฉาก {s.sceneIndex + 1}</span>
                      {prod?.image_url ? (
                        <a href={prod.image_url} target="_blank" rel="noreferrer" className="shrink-0" data-testid={`wp4-slot-thumb-${s.sceneIndex}`}>
                          <img src={prod.image_url} alt={prod.name} className="w-12 h-12 object-cover rounded border" />
                        </a>
                      ) : (
                        <div className="w-12 h-12 bg-base-300 rounded shrink-0 flex items-center justify-center text-[10px]" data-testid={`wp4-slot-thumb-${s.sceneIndex}`}>ไม่มีรูป</div>
                      )}
                      <select className="select select-bordered select-sm flex-1" value={pid} onChange={(e) => setSlotProduct((prev) => ({ ...prev, [s.sceneIndex]: e.target.value }))}>
                        <option value="">(ยังไม่เลือก — โชว์ placeholder)</option>
                        {catalog.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                      <select className="select select-bordered select-sm w-24" value={sceneEffects[s.sceneIndex] ?? effect} onChange={(e) => setSceneEffects((prev) => ({ ...prev, [s.sceneIndex]: e.target.value as SceneEffect }))} data-testid={`wp4-scene-effect-${s.sceneIndex}`}>
                        {SCENE_EFFECTS.map((ef) => <option key={ef} value={ef}>{ef}</option>)}
                      </select>
                    </div>
                  )
                })}
                <div className="text-[11px] text-brand-muted mt-1">รูปที่ซ้อนในวิดีโอคือ image_url ของเมนูที่เลือก · เลือกครั้งเดียว ระบบบันทึกลงเทมเพลตให้เอง (สลับเทมเพลต/ปิดหน้าแล้วค่ายังอยู่) · ถ้าอยากได้เมนูใหม่ให้เพิ่มสินค้าใน admin ก่อน</div>
              </div>
            )}

            {/* Motion effect (global default) */}
            <div className="mb-3">
              <div className="text-sm font-semibold mb-1">เอฟเฟคการเคลื่อนไหว (ค่าเริ่มต้นทุกฉาก)</div>
              <select className="select select-bordered select-sm w-full md:w-64" value={effect} onChange={(e) => setEffect(e.target.value as SceneEffect)} data-testid="wp4-effect-global">
                {SCENE_EFFECTS.map((ef) => <option key={ef} value={ef}>{ef}</option>)}
              </select>
              <div className="text-[10px] text-brand-muted mt-1">none=นิ่ง · fade=เฟดเข้า/ออก · zoom=ซูมช้า ๆ (Ken Burns) · rotate=หมุนเบา ๆ · slide=เลื่อนเข้าจากซ้าย — ปรับเฉพาะฉากได้ที่แถวด้านบน</div>
            </div>

            {/* Audio + logo */}
            <div className="mb-3 grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <div className="text-sm font-semibold mb-1">ออดิโอ</div>
                <select className="select select-bordered select-sm w-full mb-1" value={audioMode} onChange={(e) => setAudioMode(e.target.value as 'replace' | 'mix' | 'keep')} data-testid="wp4-audio-mode">
                  <option value="keep">keep (ของต้นฉบับ)</option>
                  <option value="replace">replace (แทน)</option>
                  <option value="mix">mix (ผสม)</option>
                </select>
                {audioMode !== 'keep' && (
                  <>
                    <input ref={audioRef} type="file" accept="audio/*" className="file-input file-input-bordered file-input-sm w-full" disabled={uploadingAudio} onChange={(e) => void handleUploadAudio(e.target.files?.[0])} data-testid="wp4-audio-file" />
                    {uploadingAudio && <div className="text-xs text-brand-muted">กำลังอัปโหลด…</div>}
                    {audioFile && <div className="text-xs text-brand-muted">{audioFile.name} · {formatBytes(audioFile.size)}</div>}
                  </>
                )}
              </div>
              <div>
                <div className="text-sm font-semibold mb-1">โลโก้ (ไม่บังคับ)</div>
                <input ref={logoRef} type="file" accept="image/*" className="file-input file-input-bordered file-input-sm w-full" disabled={uploadingLogo} onChange={(e) => void handleUploadLogo(e.target.files?.[0])} data-testid="wp4-logo-file" />
                {uploadingLogo && <div className="text-xs text-brand-muted">กำลังอัปโหลด…</div>}
                {logoFile && <div className="text-xs text-brand-muted">{logoFile.name} · {formatBytes(logoFile.size)}</div>}
              </div>
            </div>

            {/* Preview + submit */}
            <div className="flex gap-3 items-start mb-3">
              <div className="relative w-64 h-[560px] border-2 border-brand-accent rounded overflow-hidden bg-base-100 flex flex-col" data-testid="wp4-compose-preview">
                <div className="p-1 bg-brand-accent text-white text-center text-[10px] font-bold leading-tight">
                  <div>{brand.headline || '(ไม่มีข้อความหลัก)'}</div>
                  <div className="text-[8px] font-normal">{brand.brandName}</div>
                </div>
                <div className="flex-1 overflow-y-auto p-1 grid grid-cols-3 gap-1 content-start">
                  {menuImages.length === 0 && <div className="col-span-3 text-[9px] text-brand-muted text-center mt-4">ยังไม่มีภาพเมนู</div>}
                  {menuImages.map((m, i) => (
                    <div key={`${m.sceneIndex}-${i}`} className="border border-base-300 rounded overflow-hidden">
                      <img src={m.image_url} alt={m.name} className="w-full h-12 object-cover" />
                      <div className="text-[8px] truncate px-0.5">{m.name}</div>
                    </div>
                  ))}
                </div>
                <div className="p-1 bg-base-200 text-[8px] text-center leading-tight">
                  <div>{brand.hours || '—'}</div>
                  <div className="truncate">{brand.contact || '—'}</div>
                </div>
              </div>
              <div className="text-xs text-brand-muted max-w-xs">
                <div className="font-semibold text-brand-fg mb-1">ขั้นที่ 3 · พรีวิวและติดคิว</div>
                {warnings.length > 0
                  ? <div className="text-warning">ช่องภาพที่ยังไม่มีภาพ: ฉาก {warnings.map((w) => w + 1).join(', ')} — จะโชว์ placeholder</div>
                  : <div>พรีวิว 9:16 ฝั่ง client (ร่างกายจริง เรนเดอร์ด้วย ffmpeg บนโฮสต์)</div>}
                <button type="button" className={`btn btn-sm mt-2 ${busy ? 'btn-warning' : 'btn-primary'}`} disabled={busy || !bridgeOnline || !workerRunning} onClick={() => void handleSubmitCompose()} data-testid="wp4-compose-submit">{busy ? 'กำลังติดคิว…' : (!bridgeOnline ? 'ปิดไว้ — worker ไม่พร้อม' : (!workerRunning ? 'ปิดไว้ — เปิด worker ก่อน' : 'ติดคิว compose'))}</button>
                {(!bridgeOnline || !workerRunning) && (
                  <div className="text-[11px] text-brand-muted mt-1" data-testid="wp4-compose-blocked-hint">
                    ต้องเปิด worker (ffmpeg host) ที่ส่วน ⚙️ Worker ด้านล่างก่อน จึงจะติดคิว compose ได้ — กันงานค้าง pending
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </section>

      {/* Jobs status */}
      <section className="card p-4" data-testid="wp4-jobs-section">
        <h2 className="text-lg font-bold text-brand-accent mb-2">📋 สถานะงาน compose (10 รายการล่าสุด)</h2>
        <div className="overflow-x-auto">
          <table className="table table-sm"><thead><tr><th>Job</th><th>Template</th><th>สถานะ</th><th>Output</th></tr></thead><tbody>
            {jobs.slice(0, 10).map((j) => (
              <tr key={j.id}>
                <td className="max-w-xs truncate">{j.id}</td>
                <td className="max-w-xs truncate">{j.template_id}</td>
                <td>
                  <span className={`badge ${j.status === 'completed' ? 'badge-success' : j.status === 'failed' ? 'badge-error' : j.status === 'running' ? 'badge-warning' : 'badge-ghost'}`}>{j.status}</span>
                  {j.error && <div className="text-[10px] text-error truncate max-w-xs" title={j.error}>{j.error}</div>}
                </td>
                <td>{j.output_url ? <a className="link" href={j.output_url} target="_blank" rel="noreferrer">เปิด</a> : '-'}</td>
              </tr>
            ))}
            {jobs.length === 0 && <tr><td colSpan={4} className="text-brand-muted">ยังไม่มีงาน</td></tr>}
          </tbody></table>
        </div>
      </section>
    </div>
  )
}