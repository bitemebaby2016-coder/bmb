// ============================================
// Bite Me Baby — AdminMarketing (Part C · 2026-10-22) — Control Center ของทีมการตลาด
// ============================================
// แท็บเรียงตามลำดับการทำงานจริง:
//   Overview — ตัวเลขจริงจาก marketing_posts · การตลาด & โปรโมชั่น — แผน/แคมเปญ/AI Manager/UTM/CAPI/วิดีโอ/Meta Ads draft + สินค้าขายดี/เมนู/เจนภาพ/สร้างโพสต์
//   ตรวจ & อนุมัติ — คนอนุมัติเท่านั้น · ตั้งเวลาเผยแพร่ — marketing_schedule_post (server บังคับ approval)
//   ตั้งค่ากติกา — marketing_rules · รายงาน — ผลเผยแพร่จริง (provider post id, error, attempts)
// อนุมัติ != ตั้งเวลา != เผยแพร่ — แยกกันชัดเจนทุกชั้น
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { showToast } from '@/components/ui/ToastContainer'
import { ToggleSwitch } from '@/components/admin/ToggleSwitch'
import {
  listMarketingPosts, createMarketingPost, scheduleMarketingPost,
  deleteMarketingPost, updateMarketingPostDraft, updateContentApprovalDraft,
  getMarketingRules, saveMarketingRules, bestSellerProducts,
  type MarketingPostRow, type MarketingRules,
} from '@/lib/adminMarketing'
import { listContentApprovals, reviewContent, type ContentApprovalRow } from '@/lib/contentApproval'
import { autoScheduleApprovedPosts } from '@/lib/marketingAutoSchedule'
import { flashTo } from '@/lib/uiFlash'
import { getBusinessSettings, setBusinessSetting, getFloatingAdConfig, setFloatingAdConfig } from '@/lib/bmbAdminApi_settings'
import { FloatingAdTab } from '@/components/admin/FloatingAdTab'
import { MarketingFoundationPanel } from '@/components/admin/MarketingFoundationPanel'
import { MarketingGrowthPanel } from '@/components/admin/MarketingGrowthPanel'
import { compressToWebLimits, PRODUCT_IMAGE_MAX_SIDE, POST_IMAGE_MAX_SIDE, POST_IMAGE_MAX_BYTES } from '@/lib/bmbAdminApi_media'
import { loadMascotOverrides, getOverrideUrl } from '@/lib/mascotService'
import { shouldAutoExtract } from '@/lib/imageIngredients'
import { useReferenceIngredients } from '@/hooks/useReferenceIngredients'
import { WM_MASCOTS, AI_ALBUM_KINDS, type GenQa } from '@/lib/aiImageStudio'
import {
  invokeImageGeneration,
  generatePromptPreview,
  resolveKind,
  type GenerationRequest,
  type CreativePurpose,
  type PromptComponents,
  type AspectRatio,
  type WatermarkPosition,
  type FoodMode,
  PURPOSE_DESCRIPTIONS,
} from '@/lib/unifiedImageGeneration'
import { getProducts, getCategories } from '@/lib/bmbAdminApi_products'
import { buildHeadingGroups } from '@/lib/catalogStructure'
import { generateMarketingPostText, buildMenuContextFromCatalog } from '@/lib/marketingPostText'
import type { Product, ProductCategory } from '@/types'

type Tab = 'overview' | 'marketing_promotion' | 'approval_schedule' | 'report_settings'
type MarketingInnerTab = 'sellers' | 'catalog' | 'pillars' | 'measurement' | 'image'
const MARKETING_INNER_TABS: Array<{ id: MarketingInnerTab; label: string }> = [
  { id: 'sellers', label: '🏆 สินค้าขายดี' },
  { id: 'catalog', label: '🍽️ เมนูทั้งหมด' },
  { id: 'pillars', label: '🧭 แผนการตลาด' },
  { id: 'measurement', label: '🚀 โต & วัดผล' },
  { id: 'image', label: '🎨 สร้างภาพ' },
]
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'overview', label: '📊 ภาพรวม' },
  { id: 'marketing_promotion', label: '📣 การตลาด & โปรโมชั่น' },
  { id: 'approval_schedule', label: '☑️ อนุมัติ & ตั้งเวลา' },
  { id: 'report_settings', label: '📈 รายงาน & ตั้งค่า' },
]

const LEGACY_TAB: Record<string, Tab> = {
  foundation: 'marketing_promotion',
  growth: 'marketing_promotion',
  planner: 'marketing_promotion',
  studio: 'marketing_promotion',
  marketing_ai: 'marketing_promotion',
  planning_creation: 'marketing_promotion',
  approval: 'approval_schedule',
  schedule: 'approval_schedule',
  rules: 'report_settings',
  analytics: 'report_settings',
  floating_ad: 'report_settings',
}

const STATUS_CLS: Record<string, string> = {
  draft: 'badge', pending_approval: 'badge badge-warning', approved: 'badge badge-info',
  scheduled: 'badge badge-primary', published: 'badge badge-success', failed: 'badge badge-danger',
}

// R44 (Owner 2026-11-01): URL ภาพที่ AI สร้าง (bmb-images/ai-generated/) —
// กติกา "มีภาพเจน = ใช้ภาพเจนรูปเดียว ห้ามแนบรูปต้นแบบ+ภาพเจนคู่กันตอนสร้างโพสต์"
const isGenImage = (u: string) => u.includes('/ai-generated/')

// R47/R55 + IMG: ฟังก์ชันเจนภาพ/ลายน้ำ/บีบขนาดอยู่ที่แหล่งเดียว src/lib/aiImageStudio.ts
// re-export เพื่อความเข้ากัน-friendly กับผู้ใช้เดิม (เช่น test ที่ import autoMascotForKind จากหน้านี้)
export { autoMascotForKind } from '@/lib/aiImageStudio'
export type { GenQa } from '@/lib/aiImageStudio'

// ==== Multi-image selection (max 5) ====
export const MAX_POST_IMAGES = 5

export function AdminMarketing() {
  const [tab, setTab] = useState<Tab>(() => {
    // C5/Q3: deep-link ?tab= จาก redirect ของหน้าเดิม (bookmark ไม่ตาย)
    const t = new URLSearchParams(window.location.search).get('tab')
    if (TABS.some((x) => x.id === t)) return t as Tab
    return (t && LEGACY_TAB[t]) || 'overview'
  })
  const [innerTab, setInnerTab] = useState<MarketingInnerTab>('catalog')
  const [posts, setPosts] = useState<MarketingPostRow[]>([])
  const [approvals, setApprovals] = useState<ContentApprovalRow[]>([])
  const [rules, setRules] = useState<MarketingRules | null>(null)
  const [sellers, setSellers] = useState<Array<{ product_id: string; product_name: string; units: number }>>([])
  // R32 (Owner): Picker เมนู "ทั้งหมด" ใน Planner — แอดมินจิ้มเลือกได้ทั้งพรีออเดอร์และเซมเดย์
  // R79 (เจ้าของ 2026-11-20): Product เต็ม (getProducts) + หัวข้อเมนู (getCategories) — จัดแท็บตามหัวข้อจริง
  const [catalog, setCatalog] = useState<Product[]>([])
  const [menuCategories, setMenuCategories] = useState<ProductCategory[]>([])
  // R79: แท็บหัวข้อที่เปิดอยู่ใน Studio menu picker (id ของหมวด — '' = หัวข้อแรก)
  const [pickerTab, setPickerTab] = useState<string>('')
  const [loading, setLoading] = useState(true)

  const [title, setTitle] = useState('')
  const [bodyText, setBodyText] = useState('')
  const [contentType, setContentType] = useState<'post' | 'promotion' | 'banner' | 'announcement'>('post')
  const [images, setImages] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  // R141: สถานะ AI เจนข้อความโพสต์ (Studio/Planner) — ปุ่ม "✨ เอไอเจนข้อความโพสต์"
  const [aiPostBusy, setAiPostBusy] = useState(false)
  // R38 (Owner 2026-10-31): "AI Studio ให้มีปุ่ม browse ไฟล์รูปเมนู ที่จะใช้สร้างโพสได้ด้วย
  // — เอาเมนูที่ browse มาทำร่วมกับการเจนภาพมาร์เกตติ้งต่างๆ" (แนบเข้าชุด images เดียวกัน)
  const [browseBusy, setBrowseBusy] = useState(false)
  const browseRef = useRef<HTMLInputElement | null>(null)

  const [genStyle, setGenStyle] = useState<'realistic' | 'illustration' | 'poster'>('realistic')
  const [genSubject, setGenSubject] = useState('')
  const [genNote, setGenNote] = useState('')
  const [genExtra, setGenExtra] = useState('')
  // IMG (Owner 2026-11-28): แพกเกจ + ขนาดที่บรรจุ (ผู้ใช้กำหนดเอง — เฉพาะภาพเมนู Studio)
  const [genPackage, setGenPackage] = useState('')
  const [genSize, setGenSize] = useState('')
  // R143: บทบาทรูปต้นแบบ (auto = ingredients เมื่อมี package, มิฉะนั้น style)
  const [genRefMode, setGenRefMode] = useState<'auto' | 'ingredients' | 'style'>('auto')
  // Creative Purpose (R184: ยุบภาพอาหารเป็น purpose เดียว + โหมดพื้นหลัง, จำข้ามหน้า/ข้ามรอบโหลด)
  const [genPurpose, setGenPurpose] = useState<CreativePurpose>(() => {
    try {
      const saved = localStorage.getItem('bmb:gen-purpose') as CreativePurpose | null
      const valid: CreativePurpose[] = ['food_photo', 'promotion_campaign', 'festival_event', 'web_floating_creative', 'menu_product_studio', 'food_marketing_creative']
      return saved && valid.includes(saved) ? saved : 'promotion_campaign'
    } catch { return 'promotion_campaign' }
  })
  function changeGenPurpose(v: CreativePurpose) {
    setGenPurpose(v)
    try { localStorage.setItem('bmb:gen-purpose', v) } catch { /* quota */ }
  }
  const [foodMode, setFoodMode] = useState<FoodMode>('photo')
  const [genAspect, setGenAspect] = useState<AspectRatio | 'auto'>('auto')
  const [sceneBackground, setSceneBackground] = useState('auto')
  const [cameraAngle, setCameraAngle] = useState('auto')
  const [lightingSel, setLightingSel] = useState('auto')
  const [avoidText, setAvoidText] = useState('คน, ตัวละคร, มาสคอต, ข้อความอื่นที่ไม่ได้ระบุ')
  const [textOnImage, setTextOnImage] = useState('')
  const [overlayText, setOverlayText] = useState(false)
  const [wmPosition, setWmPosition] = useState<WatermarkPosition>('bottom-right')
  const [promptEditorOpen, setPromptEditorOpen] = useState(false)
  const [promptDraft, setPromptDraft] = useState('')
  const [catalogRefUrl, setCatalogRefUrl] = useState('')
  const [catalogDesc, setCatalogDesc] = useState('')
  const [promoCTA, setPromoCTA] = useState('')
  // Purpose-specific fields
  const [promoHeadline, setPromoHeadline] = useState('')
  const [promoCondition, setPromoCondition] = useState('')
  const [promoCode, setPromoCode] = useState('')
  const [promoStartDate, setPromoStartDate] = useState('')
  const [promoEndDate, setPromoEndDate] = useState('')
  const [festivalName, setFestivalName] = useState('')
  const [festivalDate, setFestivalDate] = useState('')
  const [festivalTheme, setFestivalTheme] = useState('')
  const [floatingPlacement, setFloatingPlacement] = useState('home_banner')
  const [floatingCTA, setFloatingCTA] = useState('')
  const [floatingDestUrl, setFloatingDestUrl] = useState('')
  // R145: auto-extract วัตถุดิบ/ลักษณะอาหาร (shared hook)
  // เปิดใช้งาน studio/menu + refMode ≠ style + มีรูปอ้างอิง (shouldAutoExtract)
  const refImageUrl = images.length > 0 ? images[images.length - 1] : undefined
  const effectiveKind = resolveKind(genPurpose, foodMode)
  const refIng = useReferenceIngredients({
    imageUrl: refImageUrl,
    menuName: genSubject.trim() || title.trim() || 'เมนูแนะนำ',
    enabled: shouldAutoExtract(effectiveKind, genRefMode, refImageUrl),
  })
  // R47 (Owner): มาสคอตสำหรับลายน้ำทุกภาพเจน — เลือกอัตโนมัติตามประเภทภาพ (auto)
  // หรือเลือกเองแล้ว "จำไว้ใช้ทุกครั้ง" (localStorage bmb:wm-mascot)
  const [wmMascot, setWmMascot] = useState<string>(() => {
    try { return localStorage.getItem('bmb:wm-mascot') || 'auto' } catch { return 'auto' }
  })
  function changeWmMascot(v: string) {
    setWmMascot(v)
    try { localStorage.setItem('bmb:wm-mascot', v) } catch { /* quota */ }
    showToast('จำมาสคอตลายน้ำไว้ใช้กับทุกรูปที่เจนจากนี้แล้ว', 'success')
  }

  // ==== Multi-image selection (max 5) ====
  function addImages(newUrls: string[]) {
    setImages((prev) => {
      const merged = [...prev]
      for (const u of newUrls) {
        if (merged.length >= MAX_POST_IMAGES) break
        if (!merged.includes(u)) merged.push(u)
      }
      if (merged.length !== prev.length + newUrls.filter(u => !prev.includes(u)).length) {
        const added = merged.length - prev.length
        if (added < newUrls.length) showToast(`เลือกได้สูงสุด ${MAX_POST_IMAGES} รูป (เพิ่ม ${added} รูป)`, 'warning')
      }
      return merged
    })
  }

  const [genBusy, setGenBusy] = useState(false)
  // R40 (Owner: "ให้มีตัวแสดงสถานะ + พรีวิวรูปที่สร้าง + รู้ว่าสร้างเสร็จหรือยัง ไปอยู่อัลบั้มเดียวกันแยกโฟลเดอร์")
  // R55: + qa (ตรวจขนาด/สัดส่วน — "เบี้ยว/ขนาดไม่ตรง" ต้องเห็นก่อนกดใช้ · ห้ามใช้แทนอัตโนมัติ)
  const [genStatus, setGenStatus] = useState<{ phase: 'idle' | 'running' | 'ok' | 'fail'; step?: string; detail?: string; url?: string; model?: string; qa?: GenQa; bgRemoved?: boolean; fallback?: string; prompt?: string; promptComponents?: PromptComponents }>({ phase: 'idle' })
  const [promptPreview, setPromptPreview] = useState<{ fullPrompt: string; components: PromptComponents } | null>(null)
  // R55 (Owner: "แยกภาพที่เจนออกมาเป็นคนละอัลบั้มตามหมวดหมู่ที่ให้เจน")
  // = โฟลเดอร์ ai-generated/<kind>/ · ปิดใช้งาน = ย้ายไป ai-generated/_disabled/<kind>/ (ย้ายกลับได้)
  type AiAlbumItem = { name: string; url: string; path: string; kind: string; disabled: boolean }
  const [aiAlbum, setAiAlbum] = useState<AiAlbumItem[]>([])
  const [aiAlbumTab, setAiAlbumTab] = useState<'all' | 'menu' | 'studio' | 'promo' | 'festival' | 'disabled' | 'legacy'>('all')
  const loadAiAlbum = useCallback(async () => {
    try {
      const s = supabase.storage.from('bmb-images')
      const out: AiAlbumItem[] = []
      for (const kind of AI_ALBUM_KINDS) {
        for (const [dir, disabled] of [
          [`ai-generated/${kind}`, false],
          [`ai-generated/_disabled/${kind}`, true],
        ] as Array<[string, boolean]>) {
          const { data, error } = await s.list(dir, { limit: 60, sortBy: { column: 'created_at', order: 'desc' } })
          if (error || !data) continue
          for (const f of data) {
            if (!f.name || f.name.startsWith('.')) continue
            const p = `${dir}/${f.name}`
            out.push({ name: f.name, path: p, kind, disabled, url: s.getPublicUrl(p).data.publicUrl })
          }
        }
      }
      // ไฟล์เดิม (R40-R54 เจนไว้ที่ root ai-generated/) — ยังโชว์ได้ในแท็บ "รุ่นก่อน"
      const { data: root } = await s.list('ai-generated', { limit: 60, sortBy: { column: 'created_at', order: 'desc' } })
      for (const f of root || []) {
        if (!f.name || f.name.startsWith('.') || f.id == null) continue // id=null = โฟลเดอร์ (ข้าม)
        const p = `ai-generated/${f.name}`
        out.push({ name: f.name, path: p, kind: 'legacy', disabled: false, url: s.getPublicUrl(p).data.publicUrl })
      }
      setAiAlbum(out)
    } catch { /* เงียบ — list ไม่ได้ = โชว์ข้อความว่ายังไม่มีภาพย */ }
  }, [])
  useEffect(() => { void loadAiAlbum() }, [loadAiAlbum])
  const visibleAiAlbum = aiAlbum.filter((a) => (aiAlbumTab === 'all' ? !a.disabled : aiAlbumTab === 'disabled' ? a.disabled : aiAlbumTab === 'legacy' ? a.kind === 'legacy' : a.kind === aiAlbumTab))
  // R55 (Owner: "ภาพที่เกี่ยวกับโปรโมชั่น/กิจกรรม → ไปแทนมาสคอตในโฟลตติ้งโฆษณา (เอามาสคอตไปประกอบรูป)
  //   มีบราวซ์ให้เลือกได้") = เลือกรูปจากอัลบั้ม → บันทึก business_settings.floating_ad_image
  const [floatingAdImage, setFloatingAdImage] = useState('')
  useEffect(() => {
    void (async () => {
      try {
        const { data } = await supabase.from('business_settings').select('value').eq('key', 'floating_ad_image').maybeSingle()
        const v = (data as { value?: unknown } | null)?.value
        if (typeof v === 'string') setFloatingAdImage(v)
      } catch { /* เงียบ — ยังไม่ได้ตั้งค่า */ }
    })()
  }, [])
  async function toggleFloatingAd(url: string) {
    try {
      const next = floatingAdImage === url ? '' : url
      const ok = await setBusinessSetting('floating_ad_image', next)
      if (!ok) throw new Error('save failed')
      setFloatingAdImage(next)
      showToast(
        next
          ? 'ตั้งภาพนี้เป็นโฆษณาลอย (Floating Ad) แล้ว — จะโชว์พร้อมน้อง Bite ประกอบบนรูปที่หน้าแรก'
          : 'เลิกใช้ภาพนี้เป็นโฆษณาลอยแล้ว (กลับเป็นมาสคอตตามเดิม)',
        'success',
      )
      flashTo('mk-ai-album')
    } catch (err) {
      showToast('บันทึกโฆษณาลอยไม่สำเร็จ: ' + String((err as Error)?.message || err).slice(0, 100), 'error')
    }
  }

  const [ruleFreq, setRuleFreq] = useState(3)
  const [ruleStart, setRuleStart] = useState('10:00')
  const [ruleEnd, setRuleEnd] = useState('19:00')
  const [ruleCooldown, setRuleCooldown] = useState(6)
  const [whenByPost, setWhenByPost] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    const [p, a, r, s, cat, cats] = await Promise.all([
      listMarketingPosts(), listContentApprovals(), getMarketingRules(), bestSellerProducts(),
      // R32/R79: เมนูทั้งหมดของร้าน (Product เต็ม — พรีออเดอร์ + เซมเดย์ + หัวข้อจริงจาก category_id)
      getProducts(),
      // R79: หัวข้อเมนู (หมวดหมู่) — ตัวจัดกลุ่มเดียวกับ /shop และ /menu (buildHeadingGroups)
      getCategories(),
    ])
    setPosts(p); setApprovals(a); setSellers(s)
    setCatalog(cat)
    setMenuCategories(cats)
    if (r) {
      setRules(r)
      setRuleFreq(r.frequency_per_week)
      setRuleStart(r.publishing_window?.start ?? '10:00')
      setRuleEnd(r.publishing_window?.end ?? '19:00')
      setRuleCooldown(r.cooldown_hours)
    }
    setLoading(false)
  }, [])
  useEffect(() => { void load() }, [load])

  // R79 (เจ้าของ 2026-11-20): แท็บหัวข้อเมนูใน Studio picker — จัดกลุ่มด้วย buildHeadingGroups
  // ตัวเดียวกับ /shop และ /menu (เชื่อเป็นแบบเดียวกัน) · เมนูใหม่ที่แอดมินเพิ่มอนาคต = เข้าอัตโนมัติ
  const headingGroups = useMemo(() => buildHeadingGroups(catalog, menuCategories), [catalog, menuCategories])
  // แท็บที่เปิดอยู่ — id หายไป (หมวดถูกปิด/จัดเก็บ) = กลับไปหัวข้อแรกเสมอ
  const activeGroupId = headingGroups.some((g) => g.category.id === pickerTab) ? pickerTab : (headingGroups[0]?.category.id ?? '')
  const activeGroup = headingGroups.find((g) => g.category.id === activeGroupId)
  // Planner picker ยังโชว์เฉพาะเมนูที่เปิดขาย (พฤติกรรมเดิม R32 — เดิมกรองที่ query)
  const sellableCatalog = useMemo(() => catalog.filter((p) => p.is_available && !p.archived), [catalog])

  async function handleCreatePost() {
    if (!title.trim()) { showToast('ใส่หัวข้อโพสต์ก่อน', 'error'); return }
    setSaving(true)
    // ใช้ภาพที่เลือกทั้งหมด (สูงสุด 5 รูป) — ยกเลิก R44 ตามสั่งเจ้าของ 2026-11-20
    const postImages = images.slice(0, MAX_POST_IMAGES)
    const r = await createMarketingPost({ title: title.trim(), body: bodyText, content_type: contentType, image_urls: postImages })
    setSaving(false)
    if (r.ok) {
      showToast('สร้างโพสต์แล้ว — ส่งเข้าคิวตรวจเนื้อหา (รอคนอนุมัติ)', 'success')
      setTitle(''); setBodyText(''); setImages([])
      await load()
      setTab('approval_schedule') // เด้งไปจุดที่เพิ่งทำงาน (คิวอนุมัติ)
      flashTo('mk-approval-list')
    } else {
      showToast('สร้างโพสต์ไม่สำเร็จ: ' + (r.error || 'ERR_SUBMIT_FAILED'), 'error')
    }
  }

  // R141: AI เจนข้อความโพสต์ — อ่านรูปในชุด + ชื่อเมนู/รายละเอียด + ข้อมูลเมนูจริง → เติมหัวข้อ/เนื้อหา (แก้ต่อได้)
  // fail-closed: error/timeout → toast + คงค่าเดิม (ผู้ใช้พิมพ์เองได้) · ห้ามแตกครึ่งทาง
  async function handleAiPostText() {
    const subject = genSubject.trim() || title.trim()
    const note = [genNote.trim(), genExtra.trim()].filter(Boolean).join(' · ')
    const menuContext = buildMenuContextFromCatalog(
      catalog.map((p) => ({ name: p.name, price: p.price, is_available: p.is_available })),
    )
    setAiPostBusy(true)
    try {
      const r = await generateMarketingPostText({ images, subject, note, menuContext })
      if (r.ok) {
        if (r.title) setTitle(r.title)
        if (r.body) setBodyText(r.body)
        const tagNote = r.tags && r.tags.length > 0 ? ` · แฮชแท็ก ${r.tags.length} ตัว` : ''
        showToast(`เอไอเจนข้อความโพสต์แล้ว${tagNote} — แก้ต่อได้ก่อนกด "สร้างโพสต์"`, 'success')
        flashTo('mk-studio-merged')
      } else {
        showToast('เอไอเจนข้อความไม่สำเร็จ — ลองใหม่ หรือพิมพ์เองได้ (ค่าเดิมยังอยู่ครบ)', 'error')
      }
    } catch {
      showToast('เอไอเจนข้อความไม่สำเร็จ — ลองใหม่ หรือพิมพ์เองได้ (ค่าเดิมยังอยู่ครบ)', 'error')
    } finally {
      setAiPostBusy(false)
    }
  }

  async function handleApprove(id: string) {
    const ok = await reviewContent(id, 'approved')
    if (ok) {
      await supabase.from('marketing_posts').update({ status: 'approved' }).eq('approval_id', id)
      showToast('อนุมัติแล้ว — พร้อมตั้งเวลาเผยแพร่', 'success')
      await load()
      flashTo(`mk-aprow-${id}`)
    } else showToast('อนุมัติไม่สำเร็จ', 'error')
  }

  // R93 (Owner 2026-11-12 "โพสที่สร้างมาแล้วรออนุมัติ ให้มีปุ่ม ลบ และกลับไปแก้ไขด้วย"):
  // กลับไปแก้ไข = โหลดเนื้อหาจริงกลับเข้าฟอร์มสร้างโพสต์ (แท็บ studio) — บันทึกแล้ว
  // ยังรออนุมัติเหมือนเดิม (ห้ามเลี่ยงคิว) · ลบ = ลบโพสต์ + แถวคิวอนุมัติคู่กัน
  const [editingPostId, setEditingPostId] = useState<string | null>(null)

  // R93 (Owner 2026-11-12): Approval queue = แสดงเฉพาะวันนี้ + tabs (วันนี้/สัปดาห์/เดือน/ทั้งหมด)
  type ApprovalFilter = 'today' | 'week' | 'month' | 'all'
  const [approvalFilter, setApprovalFilter] = useState<ApprovalFilter>('today')

  function getApprovalFilterRange(filter: ApprovalFilter): { start: Date; end: Date } | null {
    const now = new Date()
    const start = new Date(now)
    const end = new Date(now)
    end.setHours(23, 59, 59, 999)
    switch (filter) {
      case 'today':
        start.setHours(0, 0, 0, 0)
        return { start, end }
      case 'week': {
        const dayOfWeek = start.getDay() || 7
        start.setDate(start.getDate() - dayOfWeek + 1)
        start.setHours(0, 0, 0, 0)
        return { start, end }
      }
      case 'month': {
        start.setDate(1)
        start.setHours(0, 0, 0, 0)
        return { start, end }
      }
      case 'all':
      default:
        return null
    }
  }

  function shouldShowApproval(approval: ContentApprovalRow): boolean {
    const range = getApprovalFilterRange(approvalFilter)
    if (!range) return true
    const created = new Date(approval.created_at)
    return created >= range.start && created <= range.end
  }

  function startEditPost(p: MarketingPostRow) {
    setEditingPostId(p.id)
    setTitle(p.title)
    setBodyText(p.body)
    setImages(p.image_urls ?? [])
    if (p.content_type) setContentType(p.content_type)
    setTab('marketing_promotion')
    setInnerTab('image')
    flashTo('mk-studio-merged')
  }

  function cancelEditPost() {
    setEditingPostId(null)
    setTitle(''); setBodyText(''); setImages([])
  }

  async function handleSaveEditPost() {
    if (!editingPostId) return
    if (!title.trim()) { showToast('ใส่หัวข้อโพสต์ก่อน', 'error'); return }
    setSaving(true)
    // ใช้ภาพที่เลือกทั้งหมด (สูงสุด 5 รูป) — ยกเลิก R44 ตามสั่งเจ้าของ 2026-11-20
    const postImages = images.slice(0, MAX_POST_IMAGES)
    const post = posts.find((x) => x.id === editingPostId)
    const r = await updateMarketingPostDraft(editingPostId, { title: title.trim(), body: bodyText, image_urls: postImages })
    // คิวอนุมัติที่ผูกอยู่ต้องโชว์เนื้อหาใหม่ด้วย (กันคิวโชว์ของเก่า → อนุมัติของผิด)
    if (r.ok && post?.approval_id) {
      const r2 = await updateContentApprovalDraft(post.approval_id, { title: title.trim(), body: bodyText, imageUrl: postImages[0] })
      if (!r2.ok) showToast('บันทึกโพสต์แล้ว แต่อัปเดตคิวอนุมัติไม่สำเร็จ: ' + (r2.error || ''), 'warning')
    }
    setSaving(false)
    if (r.ok) {
      showToast('บันทึกแก้ไขแล้ว — ยังรออนุมัติเหมือนเดิม', 'success')
      cancelEditPost()
      await load()
      setTab('approval_schedule')
      flashTo('mk-approval-list')
    } else {
      showToast('บันทึกแก้ไขไม่สำเร็จ: ' + (r.error || ''), 'error')
    }
  }

  async function handleDeletePost(p: MarketingPostRow) {
    if (!window.confirm(`ลบโพสต์ "${p.title || '(ไม่มีชื่อ)'}" ถาวร? — จะลบออกจากคิวอนุมัติด้วย (ใช้กับโพสต์ที่ยังไม่เผยแพร่เท่านั้น)`)) return
    const r = await deleteMarketingPost(p.id, p.approval_id)
    if (r.ok) {
      if (editingPostId === p.id) cancelEditPost()
      showToast('ลบโพสต์แล้ว', 'success')
      await load()
    } else {
      showToast('ลบไม่สำเร็จ: ' + (r.error || ''), 'error')
    }
  }

  async function handleReject(id: string) {
    const note = window.prompt('เหตุผลที่ปฏิเสธ (บันทึกลง audit):', '') ?? ''
    const ok = await reviewContent(id, 'rejected', note)
    if (ok) {
      await supabase.from('marketing_posts').update({ status: 'draft' }).eq('approval_id', id)
      showToast('ปฏิเสธแล้ว — โพสต์กลับเป็นฉบับร่าง', 'success')
      await load()
      flashTo(`mk-aprow-${id}`)
    } else showToast('บันทึกการตัดสินใจไม่สำเร็จ', 'error')
  }

  // R43 B1 (Owner 2026-10-31): ปุ่มตั้งเวลา = เฉพาะแถวที่คนอนุมัติแล้ว — RPC
  // marketing_schedule_post (m137/147) RAISE 'ERR_APPROVAL_REQUIRED' กับ draft/pending_approval
  // → กดจากรอตรวจ = toast รหัสดิบ (ภาพ 1) · gate ที่ UI ก่อนกด + ข้อความไทยไม่โชว์รหัส
  const schedulable = (status: string) =>
    status === 'approved' || status === 'scheduled' || status === 'failed'

  async function handleSchedule(id: string) {
    const post = posts.find((p) => p.id === id)
    if (!post || !schedulable(post.status)) {
      showToast('โพสต์นี้ยังไม่ผ่านการอนุมัติ — อนุมัติก่อนตั้งเวลา', 'error')
      return
    }
    const when = whenByPost[id]
    if (!when) { showToast('เลือกเวลาเผยแพร่ก่อน', 'error'); return }
    const r = await scheduleMarketingPost(id, new Date(when).toISOString())
    if (r.ok) {
      showToast('ตั้งเวลาเผยแพร่แล้ว (ระบบจะโพสต์อัตโนมัติเมื่อถึงเวลา)', 'success')
      await load()
      flashTo(`mk-row-${id}`)
    } else {
      const err = r.error || 'ERR_SCHEDULE_FAILED'
      showToast(
        err.includes('ERR_APPROVAL_REQUIRED')
          ? 'ตั้งเวลาไม่สำเร็จ: โพสต์นี้ยังไม่ผ่านการอนุมัติ — อนุมัติก่อนตั้งเวลา'
          : 'ตั้งเวลาไม่สำเร็จ: ' + err,
        'error',
      )
    }
  }

  // CAP-22 (Owner 2026-10-26): "ให้ AI เลือกเวลา/โพสอัตโนมัติเต็มรูปแบบ"
  //  เลือกเวลาจาก marketing_rules จริง (หน้าต่างเผยแพร่/cooldown/เพดานต่อสัปดาห์)
  //  → เรียก RPC marketing_schedule_post ตัวเดิม (server บังคับ approval='approved' ซ้ำ)
  //  → การโพสต์จริงยังเป็น marketing_publish worker รายชั่วโมงตัวเดิม (ไม่มีทาง publish ที่สอง)
  //  หมายเหตุ: การ "อนุมัติ" ยังเป็นหน้าที่คนเสมอ — ปุ่มนี้ตั้งเวลาได้เฉพาะโพสต์ที่อนุมัติแล้ว
  const [autoBusy, setAutoBusy] = useState(false)
  async function handleAutoSchedule() {
    setAutoBusy(true)
    try {
      const res = await autoScheduleApprovedPosts()
      if (res.scheduled > 0) {
        const preview = res.plan.slice(0, 3)
          .map((p) => `${p.title}: ${new Date(p.iso).toLocaleString('th-TH')}`)
          .join(' · ')
        showToast(
          `AI เลือกเวลาให้ ${res.scheduled} โพสต์ (ข้าม ${res.skipped})${res.failed ? ` · ล้มเหลว ${res.failed}` : ''} — ${preview}`,
          'success',
        )
        await load()
        if (res.plan.length > 0) flashTo(`mk-row-${res.plan[0].id}`)
      } else {
        showToast(`ยังไม่มีโพสต์ที่ตั้งเวลาให้ได้ (ข้าม ${res.skipped}) — ต้องมีโพสต์ที่อนุมัติแล้วและยังไม่มีเวลา`, 'info')
      }
      if (res.failed > 0) {
        showToast('ตั้งเวลาไม่สำเร็จบางรายการ: ' + res.errors.map((e) => e.error).join(', '), 'error')
      }
    } finally {
      setAutoBusy(false)
    }
  }

  /** R38: browse ไฟล์รูปจากเครื่อง (หลายไฟล์พร้อมกัน) → ย่อ 1080px/≤500KB → อัปโหลดขึ้น bmb-images/uploads/ → แนบเข้าชุด images */
  async function handleBrowseImage(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = '' // เปลี่ยนไฟล์เดิมซ้ำได้
    if (files.length === 0) return
    const validFiles = files.filter((f) => {
      if (!f.type.startsWith('image/')) { showToast(`ข้าม ${f.name}: เลือกไฟล์รูปภาพเท่านั้น (jpg/png/webp)`, 'error'); return false }
      if (f.size > 10 * 1024 * 1024) { showToast(`ข้าม ${f.name}: ไฟล์ต้องไม่เกิน 10MB`, 'error'); return false }
      return true
    })
    if (validFiles.length === 0) return
    setBrowseBusy(true)
    try {
      let uploaded = 0
      for (const file of validFiles) {
        if (images.length >= MAX_POST_IMAGES) {
          showToast(`เลือกได้สูงสุด ${MAX_POST_IMAGES} รูป (ข้ามไฟล์ที่เหลือ)`, 'warning')
          break
        }
        // ย่อ 1080px / ≤500KB สำหรับโพสต์การตลาด (เจ้าของสั่ง 2026-11-20)
        const sized = await compressToWebLimits(file, POST_IMAGE_MAX_SIDE, POST_IMAGE_MAX_BYTES)
        const safe = (sized.name || 'image.png').replace(/[^\w.-]+/g, '_').slice(-60)
        const path = `uploads/mk-${Date.now()}-${safe}`
        const { error } = await supabase.storage.from('bmb-images').upload(path, sized, { contentType: sized.type, upsert: false })
        if (error) throw error
        const { data } = supabase.storage.from('bmb-images').getPublicUrl(path)
        const url = data?.publicUrl
        if (!url) throw new Error('no public url')
        addImages([url])
        uploaded++
      }
      if (uploaded > 0) {
        showToast(
          `อัปโหลด ${uploaded} ไฟล์ + ย่ออัตโนมัติ (ยาวสุด ${POST_IMAGE_MAX_SIDE}px / ≤${POST_IMAGE_MAX_BYTES / 1024}KB) เข้าชุดภาพของโพสต์แล้ว`,
          'success',
        )
        flashTo('mk-images-strip')
      }
    } catch (err) {
      showToast('อัปโหลดรูปไม่สำเร็จ: ' + String((err as Error)?.message || err).slice(0, 120), 'error')
    } finally {
      setBrowseBusy(false)
    }
  }

  function buildGenRequest(): GenerationRequest {
    return {
      purpose: genPurpose,
      foodMode,
      subject: genSubject.trim() || title.trim(),
      customNote: genNote.trim(),
      customExtra: genExtra.trim(),
      referenceImageUrl: catalogRefUrl || (images.length > 0 ? images[images.length - 1] : undefined),
      referenceMode: genRefMode,
      packageName: genPackage.trim() || undefined,
      size: genSize.trim() || undefined,
      style: genStyle,
      wmMascot,
      wmPosition,
      ingredients: refIng.ingredients.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12),
      appearance: refIng.appearance.trim(),
      menuName: genSubject.trim() || title.trim(),
      aspect: genAspect,
      sceneBackground,
      cameraAngle,
      lighting: lightingSel,
      avoidText: avoidText.trim(),
      textOnImage: textOnImage.trim(),
      overlayText,
      promoHeadline: promoHeadline.trim(),
      promoCondition: promoCondition.trim(),
      promoCode: promoCode.trim(),
      promoCTA: promoCTA.trim() || undefined,
      menuDescription: catalogDesc || undefined,
      promoStartDate,
      promoEndDate,
      festivalName: festivalName.trim() || undefined,
      festivalDate: festivalDate || undefined,
      festivalTheme: festivalTheme.trim() || undefined,
      floatingPlacement,
      floatingCTA: floatingCTA.trim(),
      floatingDestUrl: floatingDestUrl.trim(),
      generateCount: 1,
    }
  }

  async function handleGenerateImage() {
    const subject = genSubject.trim() || title.trim()
    if (!subject) { showToast('ใส่โจทย์/หัวข้อ (ช่องภาพ หรือหัวข้อโพสต์) ก่อนสร้างภาพ', 'error'); return }

    const reference = images.length > 0 ? images[images.length - 1] : undefined

    // Check reference requirement for food categories
    if ((effectiveKind === 'menu' || effectiveKind === 'studio') && !reference) {
      showToast('ยังไม่มีรูปเมนูตัวอย่างในชุดภาพ — จิ้มเมนูใน Planner หรือ browse ไฟล์เพื่อใช้เป็นต้นแบบไดคัท (ไม่แนบก็เจนจากโจทย์ข้อความได้)', 'info')
    }


    const request: GenerationRequest = { ...buildGenRequest(), customPrompt: promptEditorOpen && promptDraft.trim() ? promptDraft : undefined }

    setGenBusy(true)
    setGenStatus({ phase: 'running' })
    flashTo('mk-gen-status')

    try {
      const result = await invokeImageGeneration(request)

      if (!result.ok) {
        setGenStatus({ phase: 'fail', detail: result.error })
        flashTo('mk-gen-status')
        showToast('สร้างภาพไม่สำเร็จ: ' + (result.error || 'ERR_IMAGE_GEN_FAILED'), 'error')
      } else {
        const qa = result.qa!
        const bgNote = result.bgRemoved ? ' · ลบพื้นหลัง+จัดกรอบ 1024 เรียบร้อย' : (result.fallback === 'manual' ? ' · ยังไม่ลบพื้นหลัง (BEN2 ไม่พร้อม) — ตัดเองได้จากอัลบั้ม' : '')
        setGenStatus({
          phase: 'ok',
          url: result.url,
          model: result.model,
          qa,
          bgRemoved: result.bgRemoved,
          fallback: result.fallback,
          prompt: result.prompt,
          promptComponents: result.promptComponents,
        })
        if (result.prompt && result.promptComponents) setPromptPreview({ fullPrompt: result.prompt, components: result.promptComponents })
        await loadAiAlbum()
        flashTo('mk-gen-status')
        showToast(
          qa.ok
            ? `✅ สร้างภาพสำเร็จ${result.watermarked ? ' + ประกบลายน้ำแล้ว' : ''}${bgNote}${result.referenceIgnored ? ' · ⚠️ โมเดลไม่ได้ใช้รูปอ้างอิงที่แนบ (เจนจากข้อความแทนรูปจริง)' : ''} — อยู่ในอัลบั้มตามหมวด (ไม่แนบเข้าชุดอัตโนมัติ · กด "ใช้" เองเมื่อต้องการ)`
            : `⚠️ สร้างภาพสำเร็จ แต่ ${qa.warn} — ระบบไม่เลือกใช้แทนให้อัตโนมัติ (ตรวจดูก่อน แล้วกด "ใช้" เองถ้า OK)`,
          qa.ok ? 'success' : 'warning',
        )
      }
    } catch (e) {
      const msg = String(e).slice(0, 160)
      setGenStatus({ phase: 'fail', detail: msg })
      flashTo('mk-gen-status')
      showToast('สร้างภาพไม่สำเร็จ: ' + msg, 'error')
    } finally {
      setGenBusy(false)
    }
  }

  /** จิ้มภาพในอัลบั้ม ai-generated = toggle เลือก/เลิกเลือกเข้าไปในชุด (สูงสุด 5 รูป) */
  function pickAiImage(url: string) {
    setImages((prev) => {
      if (prev.includes(url)) {
        return prev.filter((u) => u !== url)
      }
      if (prev.length >= MAX_POST_IMAGES) {
        showToast(`เลือกได้สูงสุด ${MAX_POST_IMAGES} รูป`, 'warning')
        return prev
      }
      return [...prev, url]
    })
    flashTo('mk-images-strip')
    showToast('เพิ่ม/ลบรูปในชุดแล้ว', 'success')
  }

  /** R47 (Owner: "มีปุ่มให้ลบภาพที่เจนแล้วลบจริงด้วย") — เอาออกจากชุดภาพ + ลบไฟล์จริงบนคลัง bmb-images
   *  (ไฟล์นอกคลังเรา = แค่เอาออกจากชุด · ไฟล์ ai-generated ที่ลบ = refresh อัลบั้มให้ด้วย) */
  async function handleRemoveImage(url: string) {
    setImages((prev) => prev.filter((x) => x !== url))
    const marker = '/object/public/bmb-images/'
    if (!url.includes(marker)) {
      showToast('ลบรูปออกจากชุดภาพแล้ว (ไฟล์นี้ไม่ได้อยู่บนคลังภาพของเรา — ไม่มีไฟล์ต้องลบ)', 'info')
      return
    }
    try {
      const path = decodeURIComponent(url.slice(url.indexOf(marker) + marker.length).split('?')[0])
      const { error } = await supabase.storage.from('bmb-images').remove([path])
      if (error) throw error
      if (path.startsWith('ai-generated/')) await loadAiAlbum()
      showToast('ลบรูปออกจากชุดภาพ + ลบไฟล์จริงจากคลังภาพแล้ว', 'success')
    } catch (err) {
      showToast('เอาออกจากชุดภาพแล้ว แต่ลบไฟล์ไม่สำเร็จ: ' + String((err as Error)?.message || err).slice(0, 100), 'warning')
    }
  }

  /** R55 (Owner: "เจนออกมาแล้วให้มีปุ่มกดปิดหรือเอามาใช้หรือลบภาพนั้นๆ ได้เอง")
   *  ปิด/เปิด = ย้ายไฟล์จริงระหว่าง ai-generated/<kind>/ ↔ ai-generated/_disabled/<kind>/ (ข้ามเครื่องก็ยังอยู่) */
  async function toggleAiImage(item: AiAlbumItem) {
    try {
      const s = supabase.storage.from('bmb-images')
      const to = item.disabled
        ? `ai-generated/${item.kind}/${item.name}`
        : `ai-generated/_disabled/${item.kind}/${item.name}`
      const { error } = await s.move(item.path, to)
      if (error) throw error
      await loadAiAlbum()
      showToast(
        item.disabled ? 'เปิดใช้งานภาพนี้กลับแล้ว' : 'ปิดภาพนี้แล้ว — ไม่ถูกนำไปใช้กับงานใด ๆ (กด "เปิด" ได้ทุกเมื่อ)',
        'success',
      )
    } catch (err) {
      showToast('สลับสถานะภาพไม่สำเร็จ: ' + String((err as Error)?.message || err).slice(0, 100), 'error')
    }
  }

  /** R55: ปุ่มลบที่อัลบั้ม — ลบไฟล์จริง + เอาออกจากชุดภาพถ้ามี */
  async function deleteAiImage(item: AiAlbumItem) {
    try {
      const { error } = await supabase.storage.from('bmb-images').remove([item.path])
      if (error) throw error
      setImages((prev) => prev.filter((x) => x !== item.url))
      await loadAiAlbum()
      showToast('ลบรูปออกจากอัลบั้ม + ลบไฟล์จริงจากคลังภาพแล้ว', 'success')
    } catch (err) {
      showToast('ลบรูปไม่สำเร็จ: ' + String((err as Error)?.message || err).slice(0, 100), 'error')
    }
  }

  // ================= R47 ลายน้ำแบรนด์ + IMG บีบ 1024/300KB =================
  // ฟังก์ชัน/ค่าคงที่อยู่ที่แหล่งเดียว src/lib/aiImageStudio.ts (applyBrandWatermark, WM_MASCOTS, compressGeneratedToWeb)

  async function handleSaveRules() {
    const r = await saveMarketingRules({
      frequency_per_week: ruleFreq,
      publishing_window: { start: ruleStart, end: ruleEnd },
      cooldown_hours: ruleCooldown,
    })
    if (r.ok) { showToast('บันทึกกติกาแล้ว (คุมด้วยตารางจริง ไม่ใช่ค่าฝังโค้ด)', 'success'); await load() }
    else showToast('บันทึกกติกาไม่สำเร็จ: ' + (r.error || 'ERR_SAVE_FAILED'), 'error')
  }

  const stats = {
    pending: posts.filter((p) => p.status === 'pending_approval').length,
    scheduled: posts.filter((p) => p.status === 'scheduled').length,
    published: posts.filter((p) => p.status === 'published').length,
    failed: posts.filter((p) => p.status === 'failed').length,
  }

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-4">
      <h1 className="text-2xl font-bold text-brand-accent">📣 AdminMarketing — Control Center</h1>
      {/* C5/Q3: กล่องอนุมัติ = marketing แท็บ approval (หน้า /admin/content-approvals redirect มาที่นี่) */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`btn text-sm ${tab === t.id ? 'btn-primary' : 'btn-outline'}`} data-testid={`mk-tab-${t.id}`}>
            {t.label}
          </button>
        ))}
      </div>

      {loading && <p className="text-brand-muted text-sm">กำลังโหลดข้อมูลจริง…</p>}

      {tab === 'overview' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="card text-center"><p className="text-2xl font-bold">{stats.pending}</p><p className="text-sm text-brand-muted">รอคนอนุมัติ</p></div>
          <div className="card text-center"><p className="text-2xl font-bold">{stats.scheduled}</p><p className="text-sm text-brand-muted">ตั้งเวลาแล้ว</p></div>
          <div className="card text-center"><p className="text-2xl font-bold">{stats.published}</p><p className="text-sm text-brand-muted">เผยแพร่แล้ว</p></div>
          <div className="card text-center"><p className="text-2xl font-bold text-red-500">{stats.failed}</p><p className="text-sm text-brand-muted">ล้มเหลว (รอ retry)</p></div>
          <div className="card md:col-span-4 text-sm text-brand-muted">
            กติกาปัจจุบัน: {rules ? `${rules.frequency_per_week} โพสต์/สัปดาห์ · หน้าต่างเวลา ${rules.publishing_window?.start}-${rules.publishing_window?.end} · เว้น ${rules.cooldown_hours} ชม.` : 'ยังไม่มีการตั้งค่า'}
            {' · '}โพสต์ทั้งหมด {posts.length} รายการ (ข้อมูลจริงจาก marketing_posts)
          </div>
        </div>
      )}

      {tab === 'marketing_promotion' && (
        <div className="flex flex-wrap gap-2" data-testid="mk-marketing-inner-tabs">
          {MARKETING_INNER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setInnerTab(t.id)}
              className={`btn text-sm ${innerTab === t.id ? 'btn-primary' : 'btn-outline'}`}
              data-testid={`mk-inner-tab-${t.id}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'marketing_promotion' && innerTab === 'pillars' && <MarketingFoundationPanel />}

      {tab === 'marketing_promotion' && innerTab === 'measurement' && <MarketingGrowthPanel />}

      {tab === 'marketing_promotion' && innerTab === 'sellers' && (
        <div className="space-y-3">
          <div className="card">
            <h2 className="font-bold text-brand-accent mb-2">🏆 สินค้าขายดีจริง (จาก order_items)</h2>
            {sellers.length === 0 ? (
              <p className="text-sm text-brand-muted">ยังไม่มีข้อมูลการขาย — รายการจะโผล่เมื่อมีออเดอร์จริง</p>
            ) : (
              <ul className="space-y-1">
                {sellers.map((s) => (
                  <li key={s.product_id} className="flex items-center justify-between text-sm">
                    <span>{s.product_name}</span>
                    <span className="flex items-center gap-2">
                      <span className="badge badge-info">{s.units} ชิ้น</span>
                      <button
                        className="btn btn-outline text-xs"
                        onClick={() => { setTitle('แนะนำ ' + s.product_name); setBodyText('วันนี้ขอแนะนำ ' + s.product_name + ' เมนูขายดีของเรา'); setGenSubject(s.product_name); setTab('marketing_promotion'); setInnerTab('catalog') }}
                      >
                        ใช้ทำโพสต์
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {tab === 'marketing_promotion' && innerTab === 'catalog' && (
        <div className="space-y-3">
          {/* R32 (Owner): จิ้มเลือกจากเมนูทั้งหมด (พรีออเดอร์ + เซมเดย์) — ไม่ใช่แค่สินค้าขายดี */}
          <div className="card" data-testid="mk-product-picker">
            <h2 className="font-bold text-brand-accent mb-2">🍽️ เลือกจากเมนูทั้งหมด (พรีออเดอร์ + เซมเดย์)</h2>
            {sellableCatalog.length === 0 ? (
              <p className="text-sm text-brand-muted">ยังไม่มีสินค้าที่เปิดขาย — เพิ่มในหน้าสินค้าก่อน</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {sellableCatalog.map((p) => {
                  const preorder = p.is_preorder && !(p.available_same_day ?? false)
                  return (
                    <button
                      key={p.id}
                      className="btn btn-outline text-xs"
                      data-testid={`mk-pick-${p.id}`}
                      onClick={() => {
                        setTitle(`แนะนำ ${p.name}`)
                        setBodyText(`วันนี้ขอแนะนำ ${p.name}${p.price != null ? ` ฿${Number(p.price).toFixed(0)}` : ''}`)
                        setGenSubject(p.name)
                        // รูปเมนูจริง = ต้นแบบไดคัทสำหรับเจนภาพเมนู/โปรโมต + แนบเข้าชุดภาพโพสต์ (เพิ่มเข้าไป ไม่ทับ)
                        if (p.image_url) {
                          addImages([p.image_url])
                          showToast('แนบรูปเมนูจริงเป็นต้นแบบ + เพิ่มเข้าชุดภาพโพสต์แล้ว', 'success')
                        }
                        setTab('marketing_promotion')
                        setInnerTab('catalog')
                      }}
                    >
                      {preorder ? '⏳ ' : '⚡ '}{p.name}{p.price != null ? ` ฿${Number(p.price).toFixed(0)}` : ''} <span className="text-brand-muted">{preorder ? '(พรีออเดอร์)' : '(เซมเดย์)'}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          <PostForm title={title} setTitle={setTitle} bodyText={bodyText} setBodyText={setBodyText} contentType={contentType} setContentType={setContentType} images={images} setImages={setImages} saving={saving} onAiGenerate={() => void handleAiPostText()} aiBusy={aiPostBusy} onSubmit={() => void handleCreatePost()} />
        </div>
      )}

      {tab === 'marketing_promotion' && innerTab === 'image' && (
        <div className="space-y-3">
          <div className="card">
            <h2 className="font-bold text-brand-accent mb-2">🎨 สร้างภาพ</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="text-sm">วัตถุประสงค์การสร้าง (Creative Purpose)
                <select className="input w-full" value={genPurpose} onChange={(e) => changeGenPurpose(e.target.value as typeof genPurpose)}>
                  <option value="food_photo">🍽️ ภาพอาหาร/เมนู (Food Photo) — ต้นฉบับ 1:1 หรือตัดพื้นหลังโปร่งใส</option>
                  <option value="promotion_campaign">🎁 โปรโมชั่น/แคมเปญ (Promotion & Campaign) — โปรโมชั่นจริง</option>
                  <option value="festival_event">🎪 เทศกาล/กิจกรรม (Festival & Event) — งานเทศกาล/โอกาส</option>
                  <option value="web_floating_creative">🌐 เว็บ/โฆษณาลอย (Web & Floating Creative) — แบนเนอร์/โฆษณาลอย</option>
                </select>
                <span className="block text-xs text-brand-muted mt-1">
                  {PURPOSE_DESCRIPTIONS[genPurpose]}
                </span>
              </label>
              <label className="text-sm">สไตล์ภาพ
                <select className="input w-full" value={genStyle} onChange={(e) => setGenStyle(e.target.value as typeof genStyle)}>
                  <option value="realistic">ถ่ายสมจริง</option>
                  <option value="illustration">ภาพประกอบ</option>
                  <option value="poster">กราฟิกป้าย</option>
                </select>
              </label>
              <label className="text-sm">ชื่อสินค้า/หัวข้อ
                <input className="input w-full" value={genSubject} onChange={(e) => setGenSubject(e.target.value)} placeholder="เช่น บิงซูมะม่วง" />
              </label>
              <label className="text-sm">เพิ่มเติม (ไม่บังคับ)
                <input className="input w-full" value={genNote} onChange={(e) => setGenNote(e.target.value)} placeholder="เช่น โทนเหลืองทอง" />
              </label>
              <label className="text-sm">มาสคอตลายน้ำ
                <select className="input w-full" value={wmMascot} onChange={(e) => changeWmMascot(e.target.value)} data-testid="mk-wm-mascot">
                  {WM_MASCOTS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                </select>
              </label>
            </div>
            {/* Purpose-specific fields */}
            {(() => {
              const effectiveKind = resolveKind(genPurpose, foodMode)
              return (
                <>
                  {genPurpose === 'promotion_campaign' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3" data-testid="mk-promo-fields">
                      <label className="text-sm block">
                        หัวข้อโปรโมชั่นบนภาพ
                        <input className="input w-full mt-1" value={promoHeadline} onChange={(e) => setPromoHeadline(e.target.value)} placeholder="เช่น โปรส่งฟรีประจำเดือน (ว่าง = ใช้ชื่อสินค้า/หัวข้อ)" data-testid="mk-promo-headline" />
                      </label>
                      <label className="text-sm block">
                        เงื่อนไขโปรโมชั่น (ถ้ามี)
                        <input className="input w-full mt-1" value={promoCondition} onChange={(e) => setPromoCondition(e.target.value)} placeholder="เช่น สั่งครบ 199.- ส่งฟรี (ระยะ 3.5 กม.)" data-testid="mk-promo-condition" />
                      </label>
                      <label className="text-sm block">
                        โค้ดโปรโมชั่น
                        <input
                          className="input w-full mt-1"
                          value={promoCode}
                          onChange={(e) => setPromoCode(e.target.value)}
                          placeholder="เช่น BMB20"
                          data-testid="mk-promo-code"
                        />
                      </label>
                      <label className="text-sm block">
                        ข้อความปุ่ม CTA (ถ้ามี)
                        <input className="input w-full mt-1" value={promoCTA} onChange={(e) => setPromoCTA(e.target.value)} placeholder="เช่น สั่งเลย" data-testid="mk-promo-cta" />
                      </label>
                      <label className="text-sm block">
                        เริ่มต้น (วันที่)
                        <input
                          className="input w-full mt-1"
                          type="date"
                          value={promoStartDate}
                          onChange={(e) => setPromoStartDate(e.target.value)}
                          data-testid="mk-promo-start"
                        />
                      </label>
                      <label className="text-sm block">
                        สิ้นสุด (วันที่)
                        <input
                          className="input w-full mt-1"
                          type="date"
                          value={promoEndDate}
                          onChange={(e) => setPromoEndDate(e.target.value)}
                          data-testid="mk-promo-end"
                        />
                      </label>
                    </div>
                  )}
                  {genPurpose === 'festival_event' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3" data-testid="mk-festival-fields">
                      <label className="text-sm block">
                        ชื่อเทศกาล/กิจกรรม
                        <input
                          className="input w-full mt-1"
                          value={festivalName}
                          onChange={(e) => setFestivalName(e.target.value)}
                          placeholder="เช่น สงกรานต์ 2569"
                          data-testid="mk-festival-name"
                        />
                      </label>
                      <label className="text-sm block">
                        วันที่จัด
                        <input
                          className="input w-full mt-1"
                          type="date"
                          value={festivalDate}
                          onChange={(e) => setFestivalDate(e.target.value)}
                          data-testid="mk-festival-date"
                        />
                      </label>
                      <label className="text-sm block sm:col-span-2">
                        ธีม/บรรยากาศ
                        <input
                          className="input w-full mt-1"
                          value={festivalTheme}
                          onChange={(e) => setFestivalTheme(e.target.value)}
                          placeholder="เช่น สนุก สดใส น้ำพุ"
                          data-testid="mk-festival-theme"
                        />
                      </label>
                    </div>
                  )}
                  {genPurpose === 'web_floating_creative' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3" data-testid="mk-floating-fields">
                      <label className="text-sm block">
                        ตำแหน่งวาง
                        <select
                          className="input w-full mt-1"
                          value={floatingPlacement}
                          onChange={(e) => setFloatingPlacement(e.target.value)}
                          data-testid="mk-floating-placement"
                        >
                          <option value="home_banner">🏠 แบนเนอร์หน้าแรก</option>
                          <option value="floating_ad">🎈 โฆษณาลอย</option>
                          <option value="popup">🪟 ป๊อปอัป</option>
                          <option value="menu_banner">🍽️ แบนเนอร์เมนู</option>
                        </select>
                      </label>
                      <label className="text-sm block">
                        ข้อความ CTA
                        <input
                          className="input w-full mt-1"
                          value={floatingCTA}
                          onChange={(e) => setFloatingCTA(e.target.value)}
                          placeholder="เช่น ดูเมนูเลย"
                          data-testid="mk-floating-cta"
                        />
                      </label>
                      <label className="text-sm block sm:col-span-2">
                        URL ปลายทาง
                        <input
                          className="input w-full mt-1"
                          value={floatingDestUrl}
                          onChange={(e) => setFloatingDestUrl(e.target.value)}
                          placeholder="เช่น /menu?promo=songkran"
                          data-testid="mk-floating-dest"
                        />
                      </label>
                    </div>
                  )}
                  {effectiveKind === 'studio' && (
                    <label className="text-sm block mt-3" data-testid="mk-studio-extra-prompt">
                      รายละเอียดเพิ่มเติมสำหรับสร้างภาพ (Studio — เฉพาะภาพเมนู)
                      <textarea
                        className="input w-full mt-1"
                        rows={3}
                        value={genExtra}
                        onChange={(e) => setGenExtra(e.target.value)}
                        placeholder="เช่น วางบนพื้นหินอ่อน ให้เห็นไอร้อน เพิ่มผักสลัดแต่งจาน (ระบบล็อกมุมกล้อง/พื้นขาว #FFFFFF ให้อัตโนมัติ)"
                        data-testid="mk-studio-extra-input"
                      />
                      <span className="block text-xs text-brand-muted mt-1">พรอมป์นี้บังคับเฉพาะภาพเมนูอาหาร (Studio) · ระบบจับคู่หมวด/คอนเทนเนอร์/เท็กซ์เจอร์ให้อัตโนมัติจากชื่อเมนู</span>
                    </label>
                  )}
                </>
              )
            })()}
            {/* R187: รูปเมนูจริงจากแคตตาล็อกเป็นภาพอ้างอิง (ธีม/อาหารจริงของแบรนด์) */}
            {catalog.some((p2) => p2.image_url) && (
              <label className="text-sm block mt-3" data-testid="mk-catalog-ref">
                เมนูจากแคตตาล็อก (รูปจริงเป็นภาพอ้างอิง — ใช้ได้ทุกประเภทภาพ)
                <select className="input w-full mt-1" value={catalogRefUrl} onChange={(e) => { const u = e.target.value; setCatalogRefUrl(u); const prod = catalog.find((x) => x.image_url === u); if (prod) { setGenSubject(prod.name); setCatalogDesc(prod.description || '') } else setCatalogDesc('') }} data-testid="mk-catalog-ref-input">
                  <option value="">— ไม่ใช้รูปแคตตาล็อก —</option>
                  {catalog.filter((p2) => p2.image_url).map((p2) => <option key={p2.id} value={p2.image_url}>{p2.name}</option>)}
                </select>
                {catalogRefUrl && <img src={catalogRefUrl} alt="รูปเมนูจากแคตตาล็อก" className="mt-1 h-16 rounded object-cover" />}
              </label>
            )}
            {/* R184: โหมดภาพอาหาร + ฉาก/สัดส่วน/ข้อความ/แก้พรอมป์เอง (ว่าง = ไม่สั่งส่วนนั้น) */}
            {genPurpose === 'food_photo' && (
              <label className="text-sm block mt-3" data-testid="mk-food-mode">
                โหมดภาพอาหาร
                <select className="input w-full mt-1" value={foodMode} onChange={(e) => setFoodMode(e.target.value as typeof foodMode)} data-testid="mk-food-mode-input">
                  <option value="photo">📸 ภาพถ่ายเมนู (สแควร์ 1:1 — แคตตาล็อก/Facebook)</option>
                  <option value="cutout">✂️ สตูดิโอตัดพื้นหลังโปร่งใส (พื้นขาว + ไดคัท)</option>
                </select>
              </label>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3" data-testid="mk-scene-fields">
              <label className="text-sm block">พื้นหลัง
                <select className="input w-full mt-1" value={sceneBackground} onChange={(e) => setSceneBackground(e.target.value)} data-testid="mk-scene-background">
                  <option value="auto">อัตโนมัติ (ไม่สั่ง)</option>
                  <option value="white">ขาวล้วน #FFFFFF</option>
                  <option value="restaurant">ในร้านอาหาร</option>
                  <option value="table">โต๊ะไม้ธรรมชาติ</option>
                  <option value="minimal">เรียบง่าย สะอาด</option>
                </select>
              </label>
              <label className="text-sm block">มุมกล้อง
                <select className="input w-full mt-1" value={cameraAngle} onChange={(e) => setCameraAngle(e.target.value)} data-testid="mk-camera-angle">
                  <option value="auto">อัตโนมัติ (ไม่สั่ง)</option>
                  <option value="45">45 องศา</option>
                  <option value="top">มุมสูงจากด้านบน</option>
                  <option value="close">ระยะใกล้</option>
                </select>
              </label>
              <label className="text-sm block">แสง
                <select className="input w-full mt-1" value={lightingSel} onChange={(e) => setLightingSel(e.target.value)} data-testid="mk-lighting">
                  <option value="auto">อัตโนมัติ (ไม่สั่ง)</option>
                  <option value="studio">แสงสตูดิโอนุ่ม</option>
                  <option value="daylight">แสงธรรมชาติ</option>
                  <option value="warm">แสงอบอุ่น</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3" data-testid="mk-output-fields">
              <label className="text-sm block">สัดส่วนภาพ
                <select className="input w-full mt-1" value={genAspect} onChange={(e) => setGenAspect(e.target.value as typeof genAspect)} data-testid="mk-aspect">
                  <option value="auto">อัตโนมัติตามประเภท</option>
                  <option value="1:1">1:1 สแควร์</option>
                  <option value="4:5">4:5 (Facebook feed)</option>
                  <option value="4:3">4:3</option>
                  <option value="9:16">9:16 (สตอรี่/แนวตั้ง)</option>
                </select>
              </label>
              <label className="text-sm block">มุมลายน้ำ
                <select className="input w-full mt-1" value={wmPosition} onChange={(e) => setWmPosition(e.target.value as typeof wmPosition)} data-testid="mk-wm-position">
                  <option value="bottom-right">ล่างขวา (ค่าเริ่มต้น)</option>
                  <option value="bottom-left">ล่างซ้าย</option>
                  <option value="top-left">บนซ้าย</option>
                  <option value="top-right">บนขวา</option>
                </select>
              </label>
              <label className="text-sm block">ห้ามมีในภาพ
                <input className="input w-full mt-1" value={avoidText} onChange={(e) => setAvoidText(e.target.value)} placeholder="เว้นว่าง = ไม่สั่ง" data-testid="mk-avoid-text" />
              </label>
            </div>
            {(genPurpose === 'promotion_campaign' || genPurpose === 'festival_event' || genPurpose === 'web_floating_creative') && (
              <div className="mt-3 space-y-2" data-testid="mk-text-fields">
                <label className="text-sm block">ข้อความบนภาพที่ต้องเป๊ะ (ถ้าไม่ใช้ overlay)
                  <input className="input w-full mt-1" value={textOnImage} onChange={(e) => setTextOnImage(e.target.value)} placeholder="เช่น ส่งฟรี! สั่งครบ 199.-" data-testid="mk-text-on-image" />
                </label>
                <label className="text-sm block" data-testid="mk-overlay-wrap">
                  <input type="checkbox" className="mr-1" checked={overlayText} onChange={(e) => setOverlayText(e.target.checked)} data-testid="mk-overlay-toggle" />
                  โปรแกรมประกบข้อความเอง (overlay เป๊ะ ไม่ผ่าน AI — แนะนำโปรโมชั่น/ราคา)
                </label>
              </div>
            )}
            <div className="mt-3" data-testid="mk-prompt-editor">
              <label className="text-sm block">
                <input type="checkbox" className="mr-1" checked={promptEditorOpen} onChange={(e) => { const open = e.target.checked; setPromptEditorOpen(open); if (open) setPromptDraft(generatePromptPreview(buildGenRequest()).fullPrompt) }} data-testid="mk-prompt-edit-toggle" />
                แก้พรอมป์เอง (ขั้นสูง — ข้อความที่แก้จะถูกส่งตรง พรีวิวด้านล่างตรงตามนี้)
              </label>
              {promptEditorOpen && (
                <>
                  <textarea className="input w-full mt-1" rows={6} value={promptDraft} onChange={(e) => setPromptDraft(e.target.value)} data-testid="mk-prompt-edit-input" />
                  <button type="button" className="btn btn-secondary btn-sm mt-1" onClick={() => setPromptDraft(generatePromptPreview(buildGenRequest()).fullPrompt)}>คืนค่าเริ่มต้น</button>
                </>
              )}
            </div>
            {/* Prompt Preview Button */}
            <div className="mt-3">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {

                  const request: GenerationRequest = { ...buildGenRequest(), customPrompt: promptEditorOpen && promptDraft.trim() ? promptDraft : undefined }
                  setPromptPreview(generatePromptPreview(request))
                  showToast('แสดงพรีวิวพรอมป์แล้ว — เปิด "พรีวิวพรอมป์ (องค์ประกอบ 7 ส่วน)" ด้านล่าง', 'info')
                }}
                data-testid="mk-prompt-preview"
              >
                👁️ พรีวิวพรอมป์ที่จะส่ง
              </button>
            </div>

            {promptPreview && (
              <details open className="mt-3 text-sm" data-testid="mk-prompt-preview-details">
                <summary className="cursor-pointer text-brand-accent">👁️ พรีวิวพรอมป์ (องค์ประกอบ 7 ส่วน — ตรงกับที่ส่งจริง)</summary>
                <div className="mt-1 space-y-1 bg-brand-bg rounded p-2 text-brand-muted">
                  <p className="font-semibold">① System rules (ฝั่งเซิร์ฟเวอร์ ส่งจริง)</p>
                  <pre className="whitespace-pre-wrap break-words">{promptPreview.components.systemRules}</pre>
                  <p className="font-semibold">② Category template</p>
                  <pre className="whitespace-pre-wrap break-words">{promptPreview.components.categoryTemplate}</pre>
                  <p className="font-semibold">③ Business context</p>
                  <pre className="whitespace-pre-wrap break-words">{promptPreview.components.businessContext}</pre>
                  <p className="font-semibold">④ Reference interpretation</p>
                  <pre className="whitespace-pre-wrap break-words">{promptPreview.components.referenceInterpretation}</pre>
                  <p className="font-semibold">⑤ Custom instructions</p>
                  <pre className="whitespace-pre-wrap break-words">{promptPreview.components.customInstructions}</pre>
                  <p className="font-semibold">⑥ Negative instructions</p>
                  <pre className="whitespace-pre-wrap break-words">{promptPreview.components.negativeInstructions}</pre>
                  <p className="font-semibold">⑦ Output constraints</p>
                  <pre className="whitespace-pre-wrap break-words">{promptPreview.components.outputConstraints}</pre>
                  <p className="font-semibold mt-1">สรุป user prompt ที่โมเดลได้รับ (system rules แยกฝั่ง server)</p>
                  <pre className="whitespace-pre-wrap break-words">{promptPreview.fullPrompt}</pre>
                </div>
              </details>
            )}            {(() => {
              const effectiveKind = resolveKind(genPurpose, foodMode)
              return (
                <>
                  {effectiveKind === 'studio' && (
                    <label className="text-sm block mt-3" data-testid="mk-studio-extra-prompt">
                      รายละเอียดเพิ่มเติมสำหรับสร้างภาพ (Studio — เฉพาะภาพเมนู)
                      <textarea
                        className="input w-full mt-1"
                        rows={3}
                        value={genExtra}
                        onChange={(e) => setGenExtra(e.target.value)}
                        placeholder="เช่น วางบนพื้นหินอ่อน ให้เห็นไอร้อน เพิ่มผักสลัดแต่งจาน (ระบบล็อกมุมกล้อง/พื้นขาว #FFFFFF ให้อัตโนมัติ)"
                        data-testid="mk-studio-extra-input"
                      />
                      <span className="block text-xs text-brand-muted mt-1">พรอมป์นี้บังคับเฉพาะภาพเมนูอาหาร (Studio) · ระบบจับคู่หมวด/คอนเทนเนอร์/เท็กซ์เจอร์ให้อัตโนมัติจากชื่อเมนู</span>
                    </label>
                  )}
                  {effectiveKind === 'studio' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3" data-testid="mk-studio-package-size">
                      <label className="text-sm block">
                        แพกเกจ/ภาชนะ (กำหนดเอง)
                        <input
                          className="input w-full mt-1"
                          value={genPackage}
                          onChange={(e) => setGenPackage(e.target.value)}
                          placeholder="เช่น กล่องพลาสติก PP ฝาปิดสีดำ / ถุงซิป / ถาด"
                          data-testid="mk-studio-package-input"
                        />
                      </label>
                      <label className="text-sm block">
                        ขนาดที่บรรจุ (กำหนดเอง)
                        <input
                          className="input w-full mt-1"
                          value={genSize}
                          onChange={(e) => setGenSize(e.target.value)}
                          placeholder="เช่น 500 กรัม / 6 ชิ้น / 1 ที่"
                          data-testid="mk-studio-size-input"
                        />
                      </label>
                      <span className="block text-xs text-brand-muted sm:col-span-2">แพกเกจ = ภาชนะบรรจุ (กำหนดเอง) · ลักษณะอาหารบนจาน = สกัดจากรูปอัตโนมัติ (แก้ได้) — ระบบจะใส่ "แพกเกจ" และ "ขนาดที่บรรจุ" ที่คุณกำหนดเข้าไปในพรอมป์ภาพเมนูโดยตรง (เว้นว่าง = ไม่ระบุ)</span>
                    </div>
                  )}
                  {(effectiveKind === 'studio' || effectiveKind === 'menu') && (
                    <label className="text-sm block mt-3" data-testid="mk-studio-refmode">
                      บทบาทรูปต้นแบบ (Reference)
                      <select className="input w-full mt-1" value={genRefMode} onChange={(e) => setGenRefMode(e.target.value as typeof genRefMode)} data-testid="mk-studio-refmode-input">
                        <option value="auto">อัตโนมัติ (มีแพกเกจ = ใช้วัตถุดิบจากรูปต้นแบบ · ไม่มี = สไตล์/มุมกล้อง)</option>
                        <option value="ingredients">ใช้วัตถุดิบจากรูปต้นแบบ (คงวัตถุดิบ เปลี่ยนแพกเกจ)</option>
                        <option value="style">ต้นแบบสไตล์/มุมกล้องเท่านั้น (ไม่คงสินค้าเดิม)</option>
                      </select>
                      <span className="block text-xs text-brand-muted mt-1">ingredients = เอาวัตถุดิบ/หัวข้ออาหารจากรูปต้นแบบ มาใส่แพกเกจที่ระบุ · style = ใช้รูปต้นแบบเป็นสไตล์/มุมกล้องเท่านั้น</span>
                    </label>
                  )}
                </>
              )
            })(            )}
            {(() => {
              const effectiveKind = resolveKind(genPurpose, foodMode)
              return (
                (effectiveKind === 'studio' || effectiveKind === 'menu') && genRefMode !== 'style' && (
                  <div className="mt-3 space-y-2" data-testid="mk-ref-ingredients">
                    <button type="button" className="btn btn-secondary" disabled={images.length === 0 || refIng.busy} onClick={() => refIng.reextract()} data-testid="mk-ref-ingredients-btn">
                      {refIng.busy ? '⏳ กำลังสกัด…' : '🔍 สกัดใหม่'}
                    </button>
                    {refIng.status === 'loading' && <p className="text-xs text-brand-muted" data-testid="mk-ref-ingredients-status">กำลังสกัด…</p>}
                    {refIng.status === 'ok' && <p className="text-xs text-green-600" data-testid="mk-ref-ingredients-status">สกัดแล้ว — แก้ไขได้</p>}
                    {refIng.status === 'error' && <p className="text-xs text-amber-600" data-testid="mk-ref-ingredients-status">สกัดไม่สำเร็จ ({refIng.reason || 'error'}) — ใส่เองได้</p>}
                    <label className="text-sm block">วัตถุดิบจากรูปต้นแบบ (แก้ไขได้)
                      <input className="input w-full mt-1" value={refIng.ingredients} onChange={(e) => refIng.setIngredients(e.target.value)} placeholder="ชะอม, ไข่เป็ด, กุ้ง" data-testid="mk-ref-ingredients-input" />
                    </label>
                    <label className="text-sm block">ลักษณะอาหารบนจาน (แก้ไขได้)
                      <input className="input w-full mt-1" value={refIng.appearance} onChange={(e) => refIng.setAppearance(e.target.value)} placeholder="ไข่เจียวสีเหลืองในน้ำแกงกะทิข้น โรยชะอม" data-testid="mk-ref-appearance-input" />
                    </label>
                  </div>
                )
              )
            })()}
            <div className="flex flex-wrap gap-2 mt-3">
              <button className="btn btn-primary" disabled={genBusy} onClick={() => void handleGenerateImage()} data-testid="mk-generate-image">
                {genBusy ? '⏳ กำลังสร้าง…' : '✨ สร้างภาพ'}
              </button>
              <button className="btn btn-outline" disabled={browseBusy} onClick={() => browseRef.current?.click()} data-testid="mk-browse-image">
                {browseBusy ? '⏳ กำลังอัปโหลด…' : '📁 เลือกไฟล์รูปเมนูจากเครื่อง'}
              </button>
              <input
                ref={browseRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                data-testid="mk-browse-input"
                onChange={(e) => void handleBrowseImage(e)}
              />
              </div>
              {/* R79 (เจ้าของ 2026-11-20): เลือกจากเมนูทั้งหมด — แท็บตามหัวข้อเมนูจริง (buildHeadingGroups
                  ตัวเดียวกับ /shop และ /menu) · ครบทุกเมนูในหัวข้อ ไม่มีเพดาน 20 · เมนูใหม่อนาคตเข้าอัตโนมัติ */}
              {headingGroups.length > 0 && images.length < MAX_POST_IMAGES && (
                <div className="card mt-3" data-testid="mk-studio-menu-picker">
                  <h3 className="font-bold text-brand-accent mb-2 text-sm">🍽️ เลือกจากเมนูทั้งหมด (แท็บตามหัวข้อ — append เข้าชุดภาพโพสต์)</h3>
                  <div className="flex flex-wrap gap-1 mb-2" data-testid="mk-studio-menu-tabs">
                    {headingGroups.map((g) => (
                      <button
                        key={g.category.id}
                        type="button"
                        className={`btn text-xs px-2 py-1 ${g.category.id === activeGroupId ? 'btn-primary' : 'btn-outline'}`}
                        onClick={() => setPickerTab(g.category.id)}
                        data-testid={`mk-studio-tab-${g.category.id}`}
                      >
                        {g.category.icon ? `${g.category.icon} ` : ''}{g.category.name} ({g.products.length})
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1" data-testid="mk-studio-menu-items">
                    {(activeGroup?.products ?? []).map((p) => {
                      const inSet = !!p.image_url && images.includes(p.image_url)
                      const noImage = !p.image_url
                      const full = !inSet && images.length >= MAX_POST_IMAGES
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={`btn text-xs px-2 py-1 ${inSet ? 'btn-primary' : 'btn-outline'}`}
                          onClick={() => { if (p.image_url) addImages([p.image_url!]) }}
                          disabled={noImage || inSet || full}
                          data-testid={`mk-studio-pick-${p.id}`}
                          title={noImage ? `"${p.name}" ยังไม่มีรูปในระบบ` : inSet ? `"${p.name}" อยู่ในชุดแล้ว` : `เพิ่มรูป "${p.name}" เข้าชุดภาพโพสต์`}
                        >
                          {p.image_url
                            ? <img src={p.image_url} alt={p.name} className="w-8 h-8 object-cover rounded mr-1 inline-block" />
                            : <span className="mr-1 opacity-50">🚫</span>}
                          {inSet ? '✓ ' : ''}{p.name.slice(0, 12)}
                        </button>
                      )
                    })}
                  </div>
                  <p className="text-xs text-brand-muted mt-1">กดเพื่อเพิ่มรูปเข้าชุดภาพโพสต์ (ไม่เปลี่ยนหัวข้อ/เนื้อหา) · 🚫 = เมนูยังไม่มีรูป · ✓ = อยู่ในชุดแล้ว · ครบ {MAX_POST_IMAGES} รูปจะไม่ให้เพิ่มต่อ</p>
                </div>
              )}
              <p className="text-xs text-brand-muted mt-2">รูปเมนู = ภาพจริงจากแคตตาลอก (จิ้มเมนูใน Planner) หรือ <b>ไฟล์จากเครื่อง (browse)</b> — แนบไว้แล้วใช้เป็น<b>ต้นแบบไดคัท</b>ตอนเจนภาพเมนูได้ · <b>เจนได้แม้ไม่มีภาพตัวอย่าง</b> (ระบบใช้รายละเอียดหัวข้อ/เนื้อหาโพสต์เป็นโจทย์) · ภาพที่เจน<b>ไม่ถูกแนบ/เลือกใช้อัตโนมัติ</b> — กด "ใช้" เองจากอัลบั้ม · ทุกภาพถูก<b>ประกบลายน้ำแบรนด์</b> (โลโก้จริง + มาสคอต) อัตโนมัติ</p>
            {/* R40: ตัวแสดงสถานะการเจน + พรีวิวผลลัพธ์ (Owner: "สร้างแล้วภาพไปไหน สร้างเสร็จหรือเปล่า") */}
            {genStatus.phase !== 'idle' && (
              <div
                className={`mt-3 rounded-xl border p-3 text-sm ${genStatus.phase === 'fail' ? 'border-red-400 bg-red-50 text-red-700' : genStatus.phase === 'ok' ? 'border-green-400 bg-green-50 text-green-700' : 'border-brand-border bg-brand-surface'}`}
                data-testid="mk-gen-status"
                role="status"
              >
                {genStatus.phase === 'running' && (
                  <span>⏳ <b>{genStatus.step ? 'กำลังประมวลผลภาพ…' : 'กำลังสร้างภาพ…'}</b>{genStatus.step ? ` — ${genStatus.step}` : ' (วนโมเดลตามลำดับ — อาจใช้ 10–40 วินาที)'} · โจทย์: {genSubject.trim() || title.trim() || '—'} · ภาพอ้างอิง: {images.length ? 'มี (ภาพล่าสุดในชุด)' : 'ไม่มี'}</span>
                )}
                {genStatus.phase === 'ok' && (
                  <span>✅ <b>สร้างสำเร็จ</b>{genStatus.model ? ` · โมเดล ${genStatus.model}` : ''} — บันทึกอัลบั้มตามหมวด + ไม่แนบเข้าชุดอัตโนมัติ{genStatus.qa && genStatus.qa.w ? ` · ขนาด ${genStatus.qa.w}×${genStatus.qa.h}px` : ''}{genStatus.bgRemoved ? ' · ลบพื้นหลัง+จัดกรอบ 1024 เรียบร้อย' : (genStatus.fallback === 'manual' ? ' · ยังไม่ลบพื้นหลัง (BEN2 ไม่พร้อม) — ตัดเองได้จากอัลบั้ม' : '')}</span>
                )}
                {genStatus.phase === 'ok' && genStatus.qa && !genStatus.qa.ok && (
                  <span className="block mt-1 text-amber-700" data-testid="mk-gen-qa-warn">⚠️ {genStatus.qa.warn} — <b>ระบบไม่เลือกใช้แทนให้อัตโนมัติ</b> ตรวจภาพก่อน แล้วกด "ใช้" เองถ้าผ่าน</span>
                )}
                {genStatus.phase === 'ok' && (
                  <label className="block mt-2 text-xs text-brand-muted" data-testid="mk-gen-confirm">
                    <input type="checkbox" className="mr-1" data-testid="mk-gen-confirm-input" />
                    ตรวจแล้ว: ภาพนี้ตรงกับเมนู/แพกเกจที่ระบุ (ไม่บังคับ — ใช้ปุ่ม "ใช้" ในอัลบั้มเพื่อเลือกเอง)
                  </label>
                )}
                {genStatus.phase === 'fail' && (<span>❌ <b>สร้างไม่สำเร็จ:</b> {genStatus.detail}</span>)}
              </div>
            )}
            {genStatus.phase === 'ok' && genStatus.url && (
              <div className="mt-3 flex items-start gap-3" data-testid="mk-gen-result">
                <img src={genStatus.url} alt="ภาพที่เพิ่งสร้าง" className="w-40 h-40 object-cover rounded-xl border border-brand-border" />
                <div className="text-xs text-brand-muted">
                  <b>พรีวิวผลลัพธ์ล่าสุด</b> — อยู่ในชุดภาพ (ด้านล่าง) + อัลบั้ม ai-generated แล้ว ใช้กับโพสต์ได้เลย<br />
                  <a href={genStatus.url} target="_blank" rel="noreferrer" className="underline">เปิดไฟล์เต็ม</a>
                </div>
              </div>
            )}
            {images.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3" data-testid="mk-images-strip">
                <p className="w-full text-xs text-brand-muted font-medium">แนบรูปแล้ว {images.length}/{MAX_POST_IMAGES} รูป</p>
                {images.map((u) => (
                  <span key={u} className="relative inline-block">
                    <img src={u} alt="generated" className="w-24 h-24 object-cover rounded-lg border border-brand-border" />
                    <button
                      type="button"
                      aria-label="ลบรูปนี้"
                      title="ลบรูปนี้ — ออกจากชุดภาพ + ลบไฟล์จริงจากคลัง (ถ้าเป็นไฟล์ของเรา)"
                      data-testid={`mk-img-del-${images.indexOf(u)}`}
                      onClick={() => void handleRemoveImage(u)}
                      className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-brand-primary text-white text-xs leading-none btn p-0"
                    >✕</button>
                  </span>
                ))}
              </div>
            )}
            {/* R40: อัลบั้มภาพ AI · R55: แยกตามหมวด (tabs) + ปุ่มต่อรูป = ใช้ / ปิด-เปิด / ลบ */}
            <div className="mt-3" data-testid="mk-ai-album">
              <p className="text-xs font-semibold text-brand-accent mb-1">🗂️ อัลบั้มภาพที่ AI สร้าง (<code>bmb-images/ai-generated/&lt;หมวด&gt;/</code>) — เลือกหมวด แล้วกดปุ่มบนรูปได้เอง</p>
              <div className="flex flex-wrap gap-1 mb-2" data-testid="mk-ai-album-tabs">
                {([
                  ['all', '🟢 ใช้งานได้'],
                  ['menu', '🍽️ เมนู'],
                  ['studio', '🍳 สตูดิโอ'],
                  ['promo', '📣 โปรโมต'],
                  ['festival', '🎉 เทศกาล'],
                  ['disabled', '⚪ ปิดใช้งาน'],
                  ['legacy', '📁 รุ่นก่อน'],
                ] as Array<['all' | 'menu' | 'studio' | 'promo' | 'festival' | 'disabled' | 'legacy', string]>).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setAiAlbumTab(k)}
                    className={`px-2 py-1 rounded-lg text-xs font-medium border ${aiAlbumTab === k ? 'bg-brand-primary text-white border-brand-primary' : 'bg-brand-surface border-brand-border text-brand-accent'}`}
                    data-testid={`mk-ai-tab-${k}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {visibleAiAlbum.length === 0 ? (
                <p className="text-xs text-brand-muted">ยังไม่มีภาพในหมวดนี้ — สร้างภาพสำเร็จจะขึ้นทันทีในหมวดที่เลือกเจน</p>
              ) : (
                <div className="flex flex-wrap gap-2" data-testid="mk-ai-album-grid">
                  {visibleAiAlbum.map((a) => {
                    const isSelected = images.includes(a.url)
                    return (
                      <div
                        key={a.path}
                        className={`relative w-24 rounded-lg border overflow-hidden ${a.disabled ? 'opacity-50 border-brand-border' : isSelected ? 'border-2 border-brand-primary' : 'border-brand-border'}`}
                        data-testid={`mk-ai-item-${a.name}`}
                      >
                        <div className="relative">
                          <img src={a.url} alt={a.name} className="w-full h-20 object-cover" />
                          {isSelected && (
                            <div className="absolute inset-0 bg-black/30 flex items-center justify-center pointer-events-none">
                              <span className="text-white text-xl font-bold">✓</span>
                            </div>
                          )}
                        </div>
                        <div className="flex text-[9px] leading-none">
                          <button
                            type="button"
                            className={`flex-1 py-1 ${isSelected ? 'bg-green-600' : 'bg-brand-primary'} text-white`}
                            onClick={() => pickAiImage(a.url)}
                            data-testid={`mk-ai-pick-${a.name}`}
                            title={isSelected ? 'เลิกเลือกรูปนี้' : 'เลือกรูปนี้เข้าชุดภาพโพสต์'}
                            disabled={a.disabled || (!isSelected && images.length >= MAX_POST_IMAGES)}
                          >
                            {isSelected ? 'เลิก' : 'ใช้'}
                          </button>
                          <button
                            type="button"
                            className="flex-1 bg-amber-500 text-white py-1"
                            onClick={() => void toggleAiImage(a)}
                            data-testid={`mk-ai-toggle-${a.name}`}
                            title={a.disabled ? 'เปิดใช้งานรูปนี้อีกครั้ง' : 'ปิดรูปนี้ — ไม่ให้ระบบนำไปใช้'}
                          >{a.disabled ? 'เปิด' : 'ปิด'}</button>
                          <button
                            type="button"
                            className="flex-1 bg-red-500 text-white py-1"
                            onClick={() => void deleteAiImage(a)}
                            data-testid={`mk-ai-del-${a.name}`}
                            title="ลบรูปนี้ออกจากอัลบั้ม (ลบไฟล์จริง)"
                          >ลบ</button>
                        </div>
                        {(a.kind === 'promo' || a.kind === 'festival') && !a.disabled && (
                          <button
                            type="button"
                            className={`w-full text-[9px] py-1 ${floatingAdImage === a.url ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-700'}`}
                            onClick={() => void toggleFloatingAd(a.url)}
                            data-testid={`mk-ai-floatad-${a.name}`}
                            title="ใช้รูปนี้เป็นโฆษณาลอย (แทนมาสคอต) — กดอีกครั้งเพื่อเลิกใช้"
                          >{floatingAdImage === a.url ? '✓ เป็นโฆษณาลอย' : '📌 ตั้งเป็นโฆษณาลอย'}</button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            {/* R47 (Owner: "สองเซคชั่นของหน้าเอไอสตูดิโอ ยุบรวมกัน") — PostForm ยุบเข้ามาในใบเดียวกับเครื่องมือภาพ
                ไม่แยกการ์ดฟอร์มออกอีกใบ: สร้างภาพ → เห็นในชุด → เขียนโพสต์ → ส่ง จบในที่เดียว */}
            <div className="mt-4 pt-3 border-t border-brand-border" data-testid="mk-studio-merged">
              {editingPostId && (
                <div className="mb-3 flex items-center justify-between gap-2 rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 text-sm" data-testid="mk-editing-bar">
                  <span>✏️ กำลังแก้ไขโพสต์ที่รออนุมัติ — บันทึกแล้วยังรออนุมัติเหมือนเดิม</span>
                  <button type="button" className="btn btn-outline text-xs" onClick={cancelEditPost}>ยกเลิกการแก้ไข</button>
                </div>
              )}
              <PostForm title={title} setTitle={setTitle} bodyText={bodyText} setBodyText={setBodyText} contentType={contentType} setContentType={setContentType} images={images} setImages={setImages} saving={saving} submitLabel={editingPostId ? '💾 บันทึกแก้ไข (ยังรออนุมัติ)' : undefined} onAiGenerate={() => void handleAiPostText()} aiBusy={aiPostBusy} onSubmit={() => void (editingPostId ? handleSaveEditPost() : handleCreatePost())} />
            </div>
          </div>
        </div>
      )}

      {tab === 'approval_schedule' && (
        <div className="space-y-3" data-testid="mk-approval-list">
          {/* Approval filter tabs */}
          <div className="flex gap-2 mb-3 flex-wrap">
            {([
              ['today', '📅 วันนี้'],
              ['week', ' สัปดาห์นี้'],
              ['month', '️ เดือนนี้'],
              ['all', '📋 ทั้งหมด'],
            ] as Array<[ApprovalFilter, string]>).map(([f, label]) => (
              <button
                key={f}
                onClick={() => setApprovalFilter(f)}
                className={`btn text-xs ${approvalFilter === f ? 'btn-primary' : 'btn-outline'}`}
                data-testid={`mk-approval-filter-${f}`}
              >{label}</button>
            ))}
          </div>
          
          {approvals.filter(shouldShowApproval).length === 0 && (
            <p className="text-sm text-brand-muted">
              {approvalFilter === 'all'
                ? 'ยังไม่มีเนื้อหาในคิว — สร้างโพสต์จาก Planner/Studio หรือสร้างโปรโมชั่นหน้าโปรโมชั่น'
                : `ยังไม่มีเนื้อหาในช่วง ${approvalFilter === 'today' ? 'วันนี้' : approvalFilter === 'week' ? 'สัปดาห์นี้' : approvalFilter === 'month' ? 'เดือนนี้' : 'ทั้งหมด'}`}
            </p>
          )}
          
          {approvals.filter(shouldShowApproval).map((a) => {
            const linked = posts.find((p) => p.approval_id === a.id)
            // Content type icon map — แสดงให้เห็นว่ารายการนี้มาจากส่วนไหนของระบบ
            const typeIcon = { post: '📝', promotion: '🎁', banner: '🖼️', announcement: '📢' }
            const typeLabel = { post: 'โพสต์ทั่วไป', promotion: 'โปรโมชั่น', banner: 'แบนเนอร์', announcement: 'ประกาศ' }
            return (
              <div key={a.id} className="card" data-testid={`mk-aprow-${a.id}`}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="min-w-0">
                    <span className={`badge mr-1 ${
                      a.content_type === 'promotion' ? 'badge-warning' :
                      a.content_type === 'banner' ? 'badge-info' :
                      a.content_type === 'announcement' ? 'badge-accent' : 'badge-default'
                    }`}>{typeIcon[a.content_type] ?? '📄'} {typeLabel[a.content_type] ?? 'เนื้อหา'}</span>
                    <p className="font-bold inline">{a.title || '(ไม่มีชื่อ)'}</p>
                    {a.body && <p className="text-sm text-brand-muted break-all">{a.body.slice(0, 300)}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={STATUS_CLS[a.status] || 'badge'}>{a.status === 'pending' ? 'รออนุมัติ' : a.status === 'approved' ? 'อนุมัติแล้ว' : 'ปฏิเสธแล้ว'}</span>
                    {linked && <span className="badge badge-primary text-xs">โพสต์: {linked.status}</span>}
                    {a.status === 'pending' && (
                      <>
                        <button className="btn btn-primary text-xs" onClick={() => void handleApprove(a.id)} data-testid={`mk-approve-${a.id}`}>✅ อนุมัติ</button>
                        <button className="btn btn-outline text-xs" onClick={() => void handleReject(a.id)}>✖ ปฏิเสธ</button>
                        {/* R93 (Owner): แก้ไข/ลบได้สำหรับทุกโพสต์ที่ไม่ใช่ published */}
                        {linked && (
                          <>
                            <button className="btn btn-outline text-xs" onClick={() => startEditPost(linked)} data-testid={`mk-edit-${linked.id}`}>✏️ แก้ไข</button>
                            <button className="btn btn-outline text-xs text-red-600" onClick={() => void handleDeletePost(linked)} data-testid={`mk-delete-${linked.id}`}>🗑 ลบ</button>
                          </>
                        )}
                      </>
                    )}
{/* หลังอนุมัติให้ตั้งเวลาได้ทันที ไม่ต้องสลับแท็บ */}
                      {linked?.status === 'approved' && !linked.scheduled_for && (
                        <button className="btn btn-success text-xs" onClick={() => { setTab('approval_schedule'); setWhenByPost(prev => ({ ...prev, [linked.id]: '' })); flashTo(`mk-row-${linked.id}`) }}>⏰ ตั้งเวลาเลย</button>
                      )}
                      {/* R80: Floating Ad flag สำหรับโพสต์ที่ published แล้ว */}
                      {linked?.status === 'published' && (
                        <ToggleSwitch
                          checked={linked.is_floating_ad ?? false}
                          onChange={async (v) => {
                            try {
                              const { supabase } = await import('@/lib/supabase')
                              const { error } = await supabase
                                .from('marketing_posts')
                                .update({ is_floating_ad: v })
                                .eq('id', linked.id)
                              if (error) throw error
                              showToast(v ? 'ตั้งค่า Floating Ad แล้ว' : 'ยกเลิก Floating Ad แล้ว', 'success')
                              await load()
                            } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
                          }}
                          label="📌 ใส่คลัง Floating Ad"
                          testId={`mk-floating-ad-${linked.id}`}
                        />
                      )}
                    </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {tab === 'approval_schedule' && (
        <div className="space-y-3">
          {/* AI เลือกเวลาอัตโนมัติ — เฉพาะโพสต์ที่อนุมัติแล้ว */}
          <div className="card flex items-center justify-between flex-wrap gap-2" data-testid="mk-auto-schedule-bar">
            <div className="text-sm text-brand-muted">
              🤖 AI เลือกเวลาจาก <b>กติกาจริงในแท็บ "⚙️ ตั้งค่ากติกา"</b> (หน้าต่างเผยแพร่ · cooldown · เพดาน/สัปดาห์)
              — เฉพาะโพสต์ที่อนุมัติแล้ว · การโพสต์จริงเป็นระบบอัตโนมัติรายชั่วโมงตัวเดิม
            </div>
            <button
              type="button"
              className="btn btn-primary text-sm"
              onClick={() => void handleAutoSchedule()}
              disabled={autoBusy}
              data-testid="mk-auto-schedule"
            >
              {autoBusy ? '⏳ กำลังเลือกเวลา…' : '🤖 ให้ AI เลือกเวลาทั้งหมด'}
            </button>
          </div>
          {posts.filter((p) => p.status !== 'published').length === 0 && <p className="text-sm text-brand-muted">ยังไม่มีโพสต์รอตั้งเวลา</p>}
          {posts.filter((p) => p.status !== 'published').map((p) => (
            <div key={p.id} className="card flex items-center justify-between flex-wrap gap-2" data-testid={`mk-row-${p.id}`}>
              <div>
                <p className="font-bold">{p.title}</p>
                <p className="text-xs text-brand-muted">
                  สถานะ: <span className={STATUS_CLS[p.status] || 'badge'}>{p.status}</span>
                  {p.scheduled_for ? ` · กำหนดเผยแพร่วันที่ ${new Date(p.scheduled_for).toLocaleString('th-TH')}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="datetime-local" className="input text-sm"
                  value={whenByPost[p.id] || ''}
                  onChange={(e) => setWhenByPost((m) => ({ ...m, [p.id]: e.target.value }))}
                  data-testid={`mk-when-${p.id}`}
                />
                <button
                  className="btn btn-primary text-xs"
                  onClick={() => void handleSchedule(p.id)}
                  disabled={!schedulable(p.status)}
                  title={schedulable(p.status) ? undefined : 'ยังไม่ผ่านการอนุมัติ — อนุมัติก่อนตั้งเวลา'}
                  data-testid={`mk-schedule-${p.id}`}
                >⏰ ตั้งเวลา</button>
                {!schedulable(p.status) && (
                  <span className="text-xs text-brand-muted" data-testid={`mk-schedule-hint-${p.id}`}>รออนุมัติ</span>
                )}
                {/* R93 (Owner): แก้ไข/ลบได้สำหรับทุกโพสต์ที่ไม่ใช่ published */}
                {p.status !== 'published' && (
                  <>
                    <button className="btn btn-outline text-xs" onClick={() => startEditPost(p)} data-testid={`mk-edit-${p.id}`}>✏️ แก้ไข</button>
                    <button className="btn btn-outline text-xs text-red-600" onClick={() => void handleDeletePost(p)} data-testid={`mk-delete-${p.id}`}>🗑 ลบ</button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'report_settings' && (
        <div className="space-y-4 max-w-xl">
          <PromotionBudgetPanel />
          <ReferralSettingsPanel />
          <LoyaltySettingsPanel />
          {/* [G&R 156 · Rollout ④⑤⑦] Engagement & Play — ยืนบนศูนย์กลางเดิมตาม §3 */}
          <SpinSettingsPanel />
          <AffiliateSettingsPanel />
          <RewardsCatalogPanel />
          <div className="card space-y-3">
            <p className="text-sm text-brand-muted">กติกาเหล่านี้เก็บในตาราง marketing_rules (แก้ได้จริง ไม่มีค่าฝังโค้ด)</p>
            <label className="text-sm">จำนวนโพสต์ต่อสัปดาห์
              <input type="number" min={1} max={21} className="input w-full" value={ruleFreq} onChange={(e) => setRuleFreq(Number(e.target.value))} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">หน้าต่างเวลาเริ่ม
                <input type="time" className="input w-full" value={ruleStart} onChange={(e) => setRuleStart(e.target.value)} />
              </label>
              <label className="text-sm">หน้าต่างเวลาสิ้นสุด
                <input type="time" className="input w-full" value={ruleEnd} onChange={(e) => setRuleEnd(e.target.value)} />
              </label>
            </div>
            <label className="text-sm">เว้นขั้นต่ำระหว่างโพสต์ (ชั่วโมง)
              <input type="number" min={0} max={168} className="input w-full" value={ruleCooldown} onChange={(e) => setRuleCooldown(Number(e.target.value))} />
            </label>
            <button className="btn btn-primary" onClick={() => void handleSaveRules()} data-testid="mk-save-rules">💾 บันทึกกติกา</button>
            {rules && <p className="text-xs text-brand-muted">ค่าปัจจุบันในระบบ: mix {JSON.stringify(rules.content_mix)} · menu rules {JSON.stringify(rules.menu_rules)}</p>}
          </div>
        </div>
      )}

      {tab === 'report_settings' && (
        <div className="space-y-2">
          {posts.length === 0 && <p className="text-sm text-brand-muted">ยังไม่มีข้อมูลเผยแพร่</p>}
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-brand-muted">
                <th className="p-2">โพสต์</th><th className="p-2">สถานะ</th><th className="p-2">เผยแพร่เมื่อ</th><th className="p-2">Provider ID</th><th className="p-2">ครั้งที่ยิง</th><th className="p-2">ข้อผิดพลาด</th>
              </tr></thead>
              <tbody>
                {posts.map((p) => (
                  <tr key={p.id} className="border-t border-brand-border">
                    <td className="p-2">{p.title}</td>
                    <td className="p-2"><span className={STATUS_CLS[p.status] || 'badge'}>{p.status}</span></td>
                    <td className="p-2">{p.published_at ? new Date(p.published_at).toLocaleString('th-TH') : '—'}</td>
                    <td className="p-2 font-mono text-xs">{p.provider_post_id || '—'}</td>
                    <td className="p-2">{p.publish_attempts}</td>
                    <td className="p-2 text-red-500 text-xs">{p.error || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'report_settings' && (
        <FloatingAdTab load={load} />
      )}
    </div>
  )
}

/** ฟอร์มโพสต์ร่วม (Planner/Studio) — สร้างโพสต์จริง + ส่งเข้ากล่องอนุมัติ */
function PostForm(props: {
  title: string; setTitle: (v: string) => void
  bodyText: string; setBodyText: (v: string) => void
  contentType: 'post' | 'promotion' | 'banner' | 'announcement'; setContentType: (v: 'post' | 'promotion' | 'banner' | 'announcement') => void
  images: string[]; setImages: (v: string[]) => void
  saving: boolean; onSubmit: () => void
  /** R93: ปุ่มโหมดแก้ไข (บันทึกแก้ไขโพสต์ที่รออนุมัติ) — ไม่ส่ง = ปุ่มสร้างใหม่ */
  submitLabel?: string
  /** R141: AI เจนข้อความโพสต์ — มี onAiGenerate = โชว์ปุ่ม "✨ เอไอเจนข้อความโพสต์" */
  onAiGenerate?: () => void
  aiBusy?: boolean
}) {
  return (
    <div className="card space-y-3">
      <h2 className="font-bold text-brand-accent">✍️ สร้างโพสต์ (ส่งเข้ากล่องอนุมัติ)</h2>
      <label className="text-sm">หัวข้อ
        <input className="input w-full" value={props.title} onChange={(e) => props.setTitle(e.target.value)} />
      </label>
      <label className="text-sm">เนื้อหา
        <textarea className="input w-full" rows={4} value={props.bodyText} onChange={(e) => props.setBodyText(e.target.value)} />
      </label>
      <label className="text-sm">ประเภท
        <select className="input w-full" value={props.contentType} onChange={(e) => props.setContentType(e.target.value as typeof props.contentType)}>
          <option value="post">โพสต์ทั่วไป</option>
          <option value="promotion">โปรโมชัน</option>
          <option value="banner">แบนเนอร์</option>
          <option value="announcement">ประกาศ</option>
        </select>
      </label>
      {props.images.length > 0 && <p className="text-xs text-brand-muted font-medium">แนบรูปแล้ว {props.images.length}/{MAX_POST_IMAGES} รูป</p>}
      {props.onAiGenerate && (
        <button className="btn btn-outline" type="button" disabled={props.aiBusy} onClick={props.onAiGenerate} data-testid="mk-ai-post-text">
          {props.aiBusy ? '⏳ เอไอกำลังเจน…' : '✨ เอไอเจนข้อความโพสต์'}
        </button>
      )}
      <button className="btn btn-primary" disabled={props.saving} onClick={props.onSubmit} data-testid="mk-create-post">
        {props.submitLabel ?? (props.saving ? '⏳…' : '📨 สร้างโพสต์ (รอคนอนุมัติ)')}
      </button>
    </div>
  )
}

/**
 * [G&R 153 · Rollout ①] แผงงบประมาณ & Kill Switch ของโปรโมชั่น
 * เก็บใน business_settings.promotion_policy (Owner ⑥: เริ่ม 15% ของยอดขาย · แอดมินปรับได้เอง)
 *  · kill switch = promotions_enabled (false → ทุกโค้ดถูกหัก 0 ทันทีที่เซิร์ฟเวอร์)
 *  · budget_percent = เพดานส่วนลด/เดือน (0–100 · null = ไม่จำกัด)
 *  · ตัวเลขจริงอ่านจาก RPC promotion_budget_status (gate is_admin — แอดมินเท่านั้น)
 *  เป็นส่วนหนึ่งของ AI Marketing Center (§3 GAP: หน้าจอบริหาร Growth ยืนบนศูนย์กลางเดิม)
 */
function PromotionBudgetPanel() {
  const [enabled, setEnabled] = useState(true)
  const [percent, setPercent] = useState<number | ''>(15)
  const [unlimited, setUnlimited] = useState(false)
  const [status, setStatus] = useState<Record<string, unknown> | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { void loadPolicy() }, [])

  async function loadPolicy() {
    const settings = await getBusinessSettings()
    const policy = settings['promotion_policy']
    if (policy && typeof policy === 'object') {
      if (typeof policy.promotions_enabled === 'boolean') setEnabled(policy.promotions_enabled)
      if (policy.budget_percent === null) {
        setUnlimited(true)
        setPercent('')
      } else if (policy.budget_percent !== undefined && Number.isFinite(Number(policy.budget_percent))) {
        setUnlimited(false)
        setPercent(Number(policy.budget_percent))
      }
    }
    const { data, error } = await supabase.rpc('promotion_budget_status')
    if (!error && data && typeof data === 'object') setStatus(data as Record<string, unknown>)
    else setStatus(null)
  }

  async function handleSave() {
    if (!unlimited) {
      const n = percent === '' ? NaN : Number(percent)
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        showToast('เพดานงบส่วนลดต้องเป็นตัวเลข 0–100 (หรือติ๊ก "ไม่จำกัด")', 'warning')
        return
      }
    }
    setBusy(true)
    const ok = await setBusinessSetting('promotion_policy', {
      promotions_enabled: enabled,
      budget_percent: unlimited ? null : Number(percent),
    })
    setBusy(false)
    showToast(
      ok ? 'บันทึกงบ/kill switch โปรโมชั่นแล้ว (มีผลกับทุกโค้ดทันที)' : 'บันทึกไม่สำเร็จ — ลองใหม่อีกครั้ง',
      ok ? 'success' : 'error',
    )
    if (ok) void loadPolicy()
  }

  const money = (v: unknown) => Number(v ?? 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  return (
    <div className="card space-y-3" data-testid="gr-budget-panel">
      <h3 className="font-bold text-brand-accent">💰 งบประมาณ & Kill Switch โปรโมชั่น</h3>
      <p className="text-sm text-brand-muted">
        เพดานส่วนลดต่อเดือน = เปอร์เซ็นต์ของยอดขายเดือนนั้น — ระบบตัดสินใจให้เองทุกโค้ด (server) ·
        เกินเพดาน/ปิดสวิตช์ = ส่วนลดเป็น 0 โดยไม่หักเงินลูกค้าลับ ๆ
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          data-testid="gr-kill-switch"
        />
        ✅ เปิดระบบโปรโมชั่น (ติ๊กออก = ปิดทุกโค้ดทันที — kill switch)
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={unlimited}
          onChange={(e) => { setUnlimited(e.target.checked); if (e.target.checked) setPercent('') }}
          data-testid="gr-budget-unlimited"
        />
        ไม่จำกัดงบ (ปิดเพดานชั่วคราว)
      </label>
      {!unlimited && (
        <label className="text-sm block">
          เพดานงบส่วนลด (% ของยอดขายเดือนนี้ · 0 = ไม่ให้ส่วนลดเลย)
          <input
            type="number"
            min={0}
            max={100}
            step={1}
            className="input w-full"
            value={percent}
            onChange={(e) => setPercent(e.target.value === '' ? '' : Number(e.target.value))}
            data-testid="gr-budget-percent"
          />
        </label>
      )}
      {status && (
        <div className="rounded-xl bg-brand-bg p-3 text-xs text-brand-muted space-y-1" data-testid="gr-budget-status">
          <div>เดือนนี้: ยอดขายรวม <b>{money(status.sales)}</b> บาท · ใช้ส่วนลดไป <b>{money(status.spent)}</b> บาท</div>
          <div>
            {status.percent === null
              ? 'เพดานงบ: ไม่จำกัด'
              : `เพดานงบ: ${money(status.budget)} บาท (เหลือ ${money(status.remaining)} บาท) จาก ${Number(status.percent)}% ของยอดขาย`}
          </div>
        </div>
      )}
      <button className="btn btn-primary" onClick={() => void handleSave()} disabled={busy} data-testid="gr-budget-save">
        {busy ? '⏳…' : '💾 บันทึกงบ/kill switch'}
      </button>
    </div>
  )
}

/**
 * [G&R 154 · Rollout ②] แผงควบคุม "แนะนำเพื่อน" — ตั้งใน business_settings.referral_policy
 *  (Owner: ทำสูตรไว้ แอดมินปรับเองได้ · kill switch · เพดาน/เดือน · หน้าต่าง claim)
 *  + สถิติ/รายการ attribution จริง + ปุ่มอนุมัติ/ปฏิเสธ รายการที่ถูก "พักรางวัล" (risk=review)
 *  ยืนบน AI Marketing Center (แท็บ Rules) ตาม §3 — ไม่สร้างศูนย์กลางใหม่
 */
function ReferralSettingsPanel() {
  const [enabled, setEnabled] = useState(true)
  const [referrerBaht, setReferrerBaht] = useState<number | ''>(30)
  const [friendBaht, setFriendBaht] = useState<number | ''>(30)
  const [qualifyStatus, setQualifyStatus] = useState('delivered')
  const [validityDays, setValidityDays] = useState<number | ''>(30)
  const [monthlyCap, setMonthlyCap] = useState<number | ''>(20)
  const [minOrder, setMinOrder] = useState<number | ''>(0)
  const [claimWindow, setClaimWindow] = useState<number | ''>(72)
  const [shareBase, setShareBase] = useState('')
  const [stats, setStats] = useState<Record<string, any> | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void load()
  }, [])

  async function load() {
    const settings = await getBusinessSettings()
    const policy = settings['referral_policy']
    if (policy && typeof policy === 'object') {
      if (typeof policy.enabled === 'boolean') setEnabled(policy.enabled)
      if (Number.isFinite(Number(policy.referrer_reward_baht))) setReferrerBaht(Number(policy.referrer_reward_baht))
      if (Number.isFinite(Number(policy.friend_reward_baht))) setFriendBaht(Number(policy.friend_reward_baht))
      if (typeof policy.qualify_status === 'string') setQualifyStatus(policy.qualify_status)
      if (Number.isFinite(Number(policy.coupon_validity_days))) setValidityDays(Number(policy.coupon_validity_days))
      if (policy.referrer_monthly_cap === null) setMonthlyCap('')
      else if (Number.isFinite(Number(policy.referrer_monthly_cap))) setMonthlyCap(Number(policy.referrer_monthly_cap))
      if (Number.isFinite(Number(policy.min_order_amount))) setMinOrder(Number(policy.min_order_amount))
      if (Number.isFinite(Number(policy.claim_window_hours))) setClaimWindow(Number(policy.claim_window_hours))
      if (typeof policy.share_base_url === 'string') setShareBase(policy.share_base_url)
    }
    const { data, error } = await supabase.rpc('referral_admin_stats')
    setStats(!error && data && typeof data === 'object' ? (data as Record<string, any>) : null)
  }

  async function handleSave() {
    const num = (v: number | '', min: number, label: string): number | null | false => {
      if (v === '') return null
      const n = Number(v)
      if (!Number.isFinite(n) || n < min) {
        showToast(`${label} ต้องเป็นตัวเลขไม่น้อยกว่า ${min}`, 'warning')
        return false
      }
      return n
    }
    const refN = num(referrerBaht, 0, 'รางวัลผู้แนะนำ')
    const frN = num(friendBaht, 0, 'รางวัลเพื่อนใหม่')
    const valN = num(validityDays, 1, 'อายุคูปอง')
    const capN = monthlyCap === '' ? null : num(monthlyCap, 0, 'เพดานต่อเดือน')
    const minN = num(minOrder, 0, 'ยอดขั้นต่ำ')
    const winN = num(claimWindow, 1, 'หน้าต่างเวลา claim')
    if (refN === false || frN === false || valN === false || capN === false || minN === false || winN === false) return

    setBusy(true)
    const ok = await setBusinessSetting('referral_policy', {
      enabled,
      referrer_reward_baht: refN ?? 0,
      friend_reward_baht: frN ?? 0,
      qualify_status: qualifyStatus,
      coupon_validity_days: valN ?? 30,
      referrer_monthly_cap: capN,
      min_order_amount: minN ?? 0,
      claim_window_hours: winN ?? 72,
      share_base_url: shareBase.trim(),
    })
    setBusy(false)
    showToast(
      ok ? 'บันทึกกติกาแนะนำเพื่อนแล้ว (มีผลกับการ claim ครั้งถัดไปทันที)' : 'บันทึกไม่สำเร็จ — ลองใหม่อีกครั้ง',
      ok ? 'success' : 'error',
    )
    if (ok) void load()
  }

  async function handleResolve(orderNumber: string, decision: 'approve' | 'reject') {
    const { data, error } = await supabase.rpc('referral_resolve_attribution', {
      p_order_number: orderNumber,
      p_decision: decision,
    })
    if (error || !data) {
      showToast('ดำเนินการไม่สำเร็จ — ลองใหม่อีกครั้ง', 'error')
      return
    }
    showToast(decision === 'approve' ? 'อนุมัติปลดล็อกรางวัลแล้ว' : 'ปฏิเสธรายการแนะนำแล้ว', 'success')
    void load()
  }

  const totals = (stats?.totals ?? null) as Record<string, unknown> | null
  const recent = Array.isArray(stats?.recent) ? (stats.recent as Array<Record<string, unknown>>) : []
  const money = (v: unknown) => Number(v ?? 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  return (
    <div className="card space-y-3" data-testid="gr-referral-panel">
      <h3 className="font-bold text-brand-accent">🤝 แนะนำเพื่อน (Referral &amp; Affiliate)</h3>
      <p className="text-sm text-brand-muted">
        รางวัล = คูปอง (ไม่ใช่เงินสด) · ออกเมื่อออเดอร์แรกของเพื่อนใหม่ผ่านสถานะที่กำหนด ·
        ระบบป้องกันแนะนำตัวเอง 3 ระดับ + พักรางวัลเมื่อผิดปกติให้ท่านตรวจที่นี่
      </p>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          data-testid="gr-ref-enabled"
        />
        ✅ เปิดระบบแนะนำเพื่อน (ติ๊กออก = ไม่รับโค้ดใหม่ทันที — kill switch · รางวัลที่ออกแล้วยังคงอยู่)
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">รางวัลผู้แนะนำ (฿)
          <input type="number" min={0} step={1} className="input w-full" value={referrerBaht}
            onChange={(e) => setReferrerBaht(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-ref-referrer-baht" />
        </label>
        <label className="text-sm">รางวัลเพื่อนใหม่ (฿)
          <input type="number" min={0} step={1} className="input w-full" value={friendBaht}
            onChange={(e) => setFriendBaht(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-ref-friend-baht" />
        </label>
      </div>

      <label className="text-sm block">ออเดอร์ผ่านสถานะไหนจึงได้รางวัล
        <select className="input w-full" value={qualifyStatus} onChange={(e) => setQualifyStatus(e.target.value)} data-testid="gr-ref-qualify">
          <option value="confirmed">confirmed — ยืนยันออเดอร์</option>
          <option value="preparing">preparing — กำลังเตรียม</option>
          <option value="ready_for_dispatch">ready_for_dispatch — พร้อมส่ง</option>
          <option value="dispatched">dispatched — ออกส่ง</option>
          <option value="in_transit">in_transit — ระหว่างส่ง</option>
          <option value="arrived">arrived — ถึงที่</option>
          <option value="delivered">delivered — ส่งสำเร็จ (ค่าเริ่มต้น)</option>
        </select>
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">อายุคูปอง (วัน)
          <input type="number" min={1} className="input w-full" value={validityDays}
            onChange={(e) => setValidityDays(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-ref-validity" />
        </label>
        <label className="text-sm">เพดานผู้แนะนำ/เดือน (ครั้ง · ว่าง = ไม่จำกัด)
          <input type="number" min={0} className="input w-full" value={monthlyCap}
            onChange={(e) => setMonthlyCap(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-ref-cap" />
        </label>
        <label className="text-sm">ยอดขั้นต่ำของคูปอง (฿)
          <input type="number" min={0} className="input w-full" value={minOrder}
            onChange={(e) => setMinOrder(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-ref-min-order" />
        </label>
        <label className="text-sm">หน้าต่างอายุสิทธิ์ (ชม. หลังสั่งซื้อ)
          <input type="number" min={1} className="input w-full" value={claimWindow}
            onChange={(e) => setClaimWindow(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-ref-window" />
        </label>
      </div>

      <label className="text-sm block">ลิงก์แชร์พื้นฐาน (ว่าง = ใช้โดเมนปัจจุบันของเว็บ)
        <input type="text" className="input w-full" placeholder="https://biteme-baby.com"
          value={shareBase} onChange={(e) => setShareBase(e.target.value)} data-testid="gr-ref-share-base" />
      </label>

      <button className="btn btn-primary" onClick={() => void handleSave()} disabled={busy} data-testid="gr-ref-save">
        {busy ? '⏳…' : '💾 บันทึกกติกาแนะนำเพื่อน'}
      </button>

      {totals && (
        <div className="rounded-xl bg-brand-bg p-3 text-xs text-brand-muted space-y-1" data-testid="gr-ref-totals">
          <div>
            รอตรวจพัก: <b>{Number(totals.review_pending ?? 0)}</b> · ค้างรางวัล:{' '}
            <b>{Math.max(0, Number(totals.held ?? 0) - Number(totals.review_pending ?? 0))}</b> ·
            สำเร็จ: <b>{Number(totals.qualified ?? 0)}</b> · ถูกกัน: <b>{Number(totals.blocked ?? 0)}</b> ·
            ปรับกลับ: <b>{Number(totals.reversed ?? 0)}</b>
          </div>
          <div>รางวัลที่ยังใช้ได้รวม {money(totals.rewards_issued)} บาท</div>
        </div>
      )}

      {recent.length > 0 && (
        <div className="space-y-2" data-testid="gr-ref-recent">
          <p className="text-sm font-bold">รายการแนะนำล่าสุด</p>
          {recent.slice(0, 12).map((r) => (
            <div
              key={String(r.order_number)}
              className="flex items-center justify-between gap-2 rounded-lg border border-brand-border p-2 text-xs"
            >
              <div className="min-w-0 text-left">
                <span className="font-mono font-bold">{String(r.order_number)}</span>
                <span className="text-brand-muted">
                  {' '}· {String(r.status)}{r.risk === 'review' ? ' · ⏸ พักรางวัล' : ''}
                </span>
                {r.reason ? <div className="text-brand-muted">{String(r.reason)}</div> : null}
              </div>
              {r.status === 'held' && (
                <div className="flex gap-1 shrink-0">
                  <button
                    className="btn btn-primary text-xs px-2 py-1"
                    data-testid={`gr-ref-approve-${String(r.order_number)}`}
                    onClick={() => void handleResolve(String(r.order_number), 'approve')}
                  >
                    อนุมัติ
                  </button>
                  <button
                    className="btn btn-outline text-xs px-2 py-1"
                    data-testid={`gr-ref-reject-${String(r.order_number)}`}
                    onClick={() => void handleResolve(String(r.order_number), 'reject')}
                  >
                    ปฏิเสธ
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * [G&R 155 · Rollout ③] แผงควบคุม "ระดับสมาชิก + แต้มสะสม" — เก็บใน business_settings.loyalty_policy
 *  (Owner §5.2: 4 ระดับ 1,500/4,000/8,000 rolling 12 เดือน · เกณฑ์ = ยอดสุทธิไม่รวมค่าส่ง)
 *  + อัตราแต้ม = แอดมินตั้งเอง (ค่าเริ่มต้น = ยังไม่เปิด — requirements ห้ามฝังอัตรา)
 *  ยืนบน AI Marketing Center (แท็บ Rules) ตาม §3 — ไม่สร้างศูนย์กลางใหม่
 */
function LoyaltySettingsPanel() {
  const [tiersEnabled, setTiersEnabled] = useState(true)
  const [windowMonths, setWindowMonths] = useState<number | ''>(12)
  const [silverMin, setSilverMin] = useState<number | ''>(1500)
  const [goldMin, setGoldMin] = useState<number | ''>(4000)
  const [platinumMin, setPlatinumMin] = useState<number | ''>(8000)
  const [pointsEnabled, setPointsEnabled] = useState(false)
  const [pointsPerBaht, setPointsPerBaht] = useState<number | ''>(0)
  const [stats, setStats] = useState<Record<string, any> | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void load()
  }, [])

  async function load() {
    const settings = await getBusinessSettings()
    const policy = settings['loyalty_policy']
    if (policy && typeof policy === 'object') {
      if (typeof policy.tiers_enabled === 'boolean') setTiersEnabled(policy.tiers_enabled)
      if (Number.isFinite(Number(policy.window_months))) setWindowMonths(Number(policy.window_months))
      if (Number.isFinite(Number(policy.tier_silver_min))) setSilverMin(Number(policy.tier_silver_min))
      if (Number.isFinite(Number(policy.tier_gold_min))) setGoldMin(Number(policy.tier_gold_min))
      if (Number.isFinite(Number(policy.tier_platinum_min))) setPlatinumMin(Number(policy.tier_platinum_min))
      if (typeof policy.points_enabled === 'boolean') setPointsEnabled(policy.points_enabled)
      if (Number.isFinite(Number(policy.points_per_baht))) setPointsPerBaht(Number(policy.points_per_baht))
    }
    const { data, error } = await supabase.rpc('loyalty_admin_stats')
    setStats(!error && data && typeof data === 'object' ? (data as Record<string, any>) : null)
  }

  async function handleSave() {
    const num = (v: number | '', min: number, label: string): number | null | false => {
      if (v === '') return null
      const n = Number(v)
      if (!Number.isFinite(n) || n < min) {
        showToast(`${label} ต้องเป็นตัวเลขไม่น้อยกว่า ${min}`, 'warning')
        return false
      }
      return n
    }
    const winN = num(windowMonths, 1, 'หน้าต่างเดือน')
    const silN = num(silverMin, 1, 'เกณฑ์ Silver')
    const golN = num(goldMin, 1, 'เกณฑ์ Gold')
    const plaN = num(platinumMin, 1, 'เกณฑ์ Platinum')
    const rateN = num(pointsPerBaht, 0, 'อัตราแต้ม')
    if (winN === false || silN === false || golN === false || plaN === false || rateN === false) return
    if (winN !== null && silN !== null && golN !== null && plaN !== null && !(silN < golN && golN < plaN)) {
      showToast('เกณฑ์ต้องเรียงตรง: Silver < Gold < Platinum', 'warning')
      return
    }
    if (pointsEnabled && (rateN === null || rateN <= 0)) {
      showToast('เปิดอัตราแต้มต้องตั้งอัตรา (฿) ให้มากกว่า 0 ก่อน', 'warning')
      return
    }

    setBusy(true)
    const ok = await setBusinessSetting('loyalty_policy', {
      tiers_enabled: tiersEnabled,
      window_months: winN ?? 12,
      tier_silver_min: silN ?? 1500,
      tier_gold_min: golN ?? 4000,
      tier_platinum_min: plaN ?? 8000,
      points_enabled: pointsEnabled,
      points_per_baht: rateN ?? 0,
      earn_qualify_status: 'delivered',
    })
    setBusy(false)
    showToast(
      ok ? 'บันทึกกติกา loyalty แล้ว (มีผลกับการตรวจครั้งถัดไปทันที)' : 'บันทึกไม่สำเร็จ — ลองใหม่อีกครั้ง',
      ok ? 'success' : 'error',
    )
    if (ok) void load()
  }

  const tiers = (stats?.tiers ?? null) as Record<string, unknown> | null
  const points = (stats?.points ?? null) as Record<string, unknown> | null

  return (
    <div className="card space-y-3" data-testid="gr-loyalty-panel">
      <h3 className="font-bold text-brand-accent">💎 ระดับสมาชิก &amp; แต้มสะสม (Loyalty)</h3>
      <p className="text-sm text-brand-muted">
        เกณฑ์ = ยอดสินค้าสุทธิ (หักส่วนลด/คืนเงิน · ไม่รวมค่าส่ง) แบบ rolling
        {typeof windowMonths === 'number' ? ` ${windowMonths}` : ''} เดือน · แคนเซิล/คืนเงินปรับกลับอัตโนมัติ ·
        แต้มออกเมื่อออเดอร์ผ่านสถานะที่กำหนด
      </p>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={tiersEnabled}
          onChange={(e) => setTiersEnabled(e.target.checked)} data-testid="gr-loy-tiers-enabled" />
        ✅ เปิดแสดงระดับสมาชิก 4 ระดับ (ปิด = ทุกบัญชีเป็น Member ชั่วคราว)
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">หน้าต่าง rolling (เดือน)
          <input type="number" min={1} max={36} className="input w-full" value={windowMonths}
            onChange={(e) => setWindowMonths(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-loy-window" />
        </label>
        <label className="text-sm">Silver ≥ (฿)
          <input type="number" min={1} className="input w-full" value={silverMin}
            onChange={(e) => setSilverMin(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-loy-silver" />
        </label>
        <label className="text-sm">Gold ≥ (฿)
          <input type="number" min={1} className="input w-full" value={goldMin}
            onChange={(e) => setGoldMin(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-loy-gold" />
        </label>
        <label className="text-sm">Platinum ≥ (฿)
          <input type="number" min={1} className="input w-full" value={platinumMin}
            onChange={(e) => setPlatinumMin(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-loy-platinum" />
        </label>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={pointsEnabled}
          onChange={(e) => setPointsEnabled(e.target.checked)} data-testid="gr-loy-points-enabled" />
        🪙 เปิดสะสมแต้มจากการสั่งซื้อ (ปิด = ยังไม่มีการให้แต้ม — ค่าเริ่มต้น)
      </label>
      <label className="text-sm">อัตราแต้ม ต่อ ฿1 ของยอดสินค้า (ภาระการเงิน — ตั้งเองเมื่อ unit economics พร้อม)
        <input type="number" min={0} step={0.1} className="input w-full" value={pointsPerBaht}
          onChange={(e) => setPointsPerBaht(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-loy-rate" />
      </label>

      <button className="btn btn-primary" onClick={() => void handleSave()} disabled={busy} data-testid="gr-loy-save">
        {busy ? '⏳…' : '💾 บันทึกกติกา Loyalty'}
      </button>

      {tiers && (
        <div className="rounded-xl bg-brand-bg p-3 text-xs text-brand-muted space-y-1" data-testid="gr-loy-tiers">
          <div>
            Member: <b>{Number(tiers.member ?? 0)}</b> · Silver: <b>{Number(tiers.silver ?? 0)}</b> ·
            {' '}Gold: <b>{Number(tiers.gold ?? 0)}</b> · Platinum: <b>{Number(tiers.platinum ?? 0)}</b>
          </div>
          {points && (
            <div>
              แต้มแจกสะสมรวม {Number(points.earned ?? 0)} · ปรับกลับ {Number(points.reversed ?? 0)} ·
              {' '}คงเหลือ {Number(points.balance ?? 0)} จาก {Number(points.entries ?? 0)} รายการในสมุดบันทึก
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * [G&R 156 · Rollout ④] แผงควบคุม Spin & Win — เก็บใน business_settings.spin_policy
 *  (Owner §2 ข้อ 4: "ต้องการรางวัล/แต้ม: ใช่") — อัตรา/เพดาน = แอดมินตั้งเอง (ค่าเริ่มต้น ปิด/0
 *  + จำกัด 1 ครั้ง/วัน · requirements §3.1 ห้ามฝังอัตรา) · ยืนบนแท็บ Rules ตาม §3
 */
function SpinSettingsPanel() {
  const [enabled, setEnabled] = useState(false)
  const [dailyLimit, setDailyLimit] = useState<number | ''>(1)
  const [pointsPerSpin, setPointsPerSpin] = useState<number | ''>(0)
  const [stats, setStats] = useState<Record<string, any> | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { void load() }, [])

  async function load() {
    const settings = await getBusinessSettings()
    const policy = settings['spin_policy']
    if (policy && typeof policy === 'object') {
      if (typeof policy.enabled === 'boolean') setEnabled(policy.enabled)
      if (Number.isFinite(Number(policy.daily_limit))) setDailyLimit(Number(policy.daily_limit))
      if (Number.isFinite(Number(policy.points_per_spin))) setPointsPerSpin(Number(policy.points_per_spin))
    }
    const { data, error } = await supabase.rpc('spin_admin_stats')
    setStats(!error && data && typeof data === 'object' ? (data as Record<string, any>) : null)
  }

  async function handleSave() {
    const limitN = dailyLimit === '' ? NaN : Number(dailyLimit)
    const rateN = pointsPerSpin === '' ? NaN : Number(pointsPerSpin)
    if (!Number.isFinite(limitN) || limitN < 1) { showToast('เพดานต่อวันต้องอย่างน้อย 1 ครั้ง', 'warning'); return }
    if (!Number.isFinite(rateN) || rateN < 0) { showToast('จำนวนแต้มต้องเป็นตัวเลขไม่น้อยกว่า 0', 'warning'); return }
    if (enabled && rateN <= 0) { showToast('เปิดรางวัลต้องตั้งจำนวนแต้มต่อหมุนให้มากกว่า 0 ก่อน', 'warning'); return }

    setBusy(true)
    const ok = await setBusinessSetting('spin_policy', {
      enabled,
      daily_limit: Math.floor(limitN),
      points_per_spin: Math.floor(rateN),
    })
    setBusy(false)
    showToast(ok ? 'บันทึกกติกาล้อสุ่มแล้ว' : 'บันทึกไม่สำเร็จ — ลองใหม่อีกครั้ง', ok ? 'success' : 'error')
    if (ok) void load()
  }

  return (
    <div className="card space-y-3" data-testid="gr-spin-panel">
      <h3 className="font-bold text-brand-accent">🎰 Spin &amp; Win (รางวัลล้อสุ่ม)</h3>
      <p className="text-sm text-brand-muted">
        ล้อสุ่มหน้า "คิดไม่ออก?" และ "กิจกรรม" จะได้แต้มจริงจากเซิร์ฟเวอร์เมื่อเปิดใช้งาน ·
        มีเพดานรายวันต่อลูกค้า · ปิด = หน้าล้อบอกตรง ๆ ว่ายังไม่เปิด (ไม่สัญญาแต้ม)
      </p>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)} data-testid="gr-spin-enabled" />
        ✅ เปิดรางวัลล้อสุ่ม (ค่าเริ่มต้น = ปิด — requirements ห้ามกำหนดอัตราล่วงหน้า)
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">จำนวนแต้มต่อการหมุน
          <input type="number" min={0} className="input w-full" value={pointsPerSpin}
            onChange={(e) => setPointsPerSpin(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-spin-rate" />
        </label>
        <label className="text-sm">เพดาน (ครั้ง/วัน/ลูกค้า)
          <input type="number" min={1} className="input w-full" value={dailyLimit}
            onChange={(e) => setDailyLimit(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-spin-limit" />
        </label>
      </div>

      <button className="btn btn-primary" onClick={() => void handleSave()} disabled={busy} data-testid="gr-spin-save">
        {busy ? '⏳…' : '💾 บันทึกกติกาล้อสุ่ม'}
      </button>

      {stats && (
        <div className="rounded-xl bg-brand-bg p-3 text-xs text-brand-muted space-y-1" data-testid="gr-spin-stats">
          <div>ปั่นวันนี้ {Number(stats.spins_today ?? 0)} ครั้ง · คนปั่น {Number(stats.spinners_today ?? 0)} คน</div>
          <div>แต้มออกเดือนนี้ {Number(stats.points_this_month ?? 0)} แต้ม</div>
        </div>
      )}
    </div>
  )
}

/**
 * [G&R 156 · Rollout ⑤] แผงควบคุม Creator Affiliate — business_settings.affiliate_policy
 *  (Owner §2 ข้อ 5: "ไม่มีเงินสด → แต้ม/คูปอง อย่างเดียว") — จ่ายเป็นแต้มเท่านั้น ·
 *  cap รายเดือน fail-closed (ไม่ตั้ง cap = ยังไม่จ่าย) · ยืนบนแท็บ Rules ตาม §3
 */
function AffiliateSettingsPanel() {
  const [enabled, setEnabled] = useState(false)
  const [pointsPerOrder, setPointsPerOrder] = useState<number | ''>(0)
  const [monthlyCap, setMonthlyCap] = useState<number | ''>(0)
  const [stats, setStats] = useState<Record<string, any> | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { void load() }, [])

  async function load() {
    const settings = await getBusinessSettings()
    const policy = settings['affiliate_policy']
    if (policy && typeof policy === 'object') {
      if (typeof policy.enabled === 'boolean') setEnabled(policy.enabled)
      if (Number.isFinite(Number(policy.points_per_qualified_order))) setPointsPerOrder(Number(policy.points_per_qualified_order))
      if (Number.isFinite(Number(policy.monthly_cap))) setMonthlyCap(Number(policy.monthly_cap))
    }
    const { data, error } = await supabase.rpc('affiliate_admin_stats')
    setStats(!error && data && typeof data === 'object' ? (data as Record<string, any>) : null)
  }

  async function handleSave() {
    const ptsN = pointsPerOrder === '' ? NaN : Number(pointsPerOrder)
    const capN = monthlyCap === '' ? NaN : Number(monthlyCap)
    if (!Number.isFinite(ptsN) || ptsN < 0) { showToast('แต้มต่อออเดอร์ต้องเป็นตัวเลขไม่น้อยกว่า 0', 'warning'); return }
    if (!Number.isFinite(capN) || capN < 0) { showToast('เพดานต่อเดือนต้องเป็นตัวเลขไม่น้อยกว่า 0', 'warning'); return }
    if (enabled && ptsN <= 0) { showToast('เปิดรางวัลต้องตั้งแต้มต่อออเดอร์ให้มากกว่า 0 ก่อน', 'warning'); return }
    if (enabled && capN <= 0) { showToast('เปิดรางวัลต้องตั้งเพดานแต้มต่อเดือนก่อน (ไม่ตั้งเพดาน = ระบบไม่จ่าย — กันจ่ายเพลิน)', 'warning'); return }

    setBusy(true)
    const ok = await setBusinessSetting('affiliate_policy', {
      enabled,
      points_per_qualified_order: Math.floor(ptsN),
      monthly_cap: Math.floor(capN),
      qualify_status: 'delivered',
    })
    setBusy(false)
    showToast(ok ? 'บันทึกกติกาครีเอเตอร์แล้ว' : 'บันทึกไม่สำเร็จ — ลองใหม่อีกครั้ง', ok ? 'success' : 'error')
    if (ok) void load()
  }

  const att = (stats?.attributions ?? null) as Record<string, unknown> | null

  return (
    <div className="card space-y-3" data-testid="gr-affiliate-panel">
      <h3 className="font-bold text-brand-accent">🤝 Creator Affiliate (ลิงก์ครีเอเตอร์)</h3>
      <p className="text-sm text-brand-muted">
        ครีเอเตอร์แชร์ลิงก์ <code>?aff=โค้ด</code> → ได้ <b>แต้มล้วน ไม่มีเงินสด</b> (§4.1 ข้อ 5) เมื่อออเดอร์ของผู้ซื้อ
        ผ่านสถานะที่กำหนด · ห้าม self-affiliate · เพดานแต้มต่อเดือนต่อครีเอเตอร์ (ไม่ตั้งเพดาน = ยังไม่จ่าย)
      </p>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)} data-testid="gr-aff-enabled" />
        ✅ เปิดรางวัลครีเอเตอร์ (ค่าเริ่มต้น = ปิด)
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">แต้มต่อออเดอร์ที่ผ่านเงื่อนไข
          <input type="number" min={0} className="input w-full" value={pointsPerOrder}
            onChange={(e) => setPointsPerOrder(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-aff-rate" />
        </label>
        <label className="text-sm">เพดาน (แต้ม/ครีเอเตอร์/เดือน)
          <input type="number" min={0} className="input w-full" value={monthlyCap}
            onChange={(e) => setMonthlyCap(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-aff-cap" />
        </label>
      </div>

      <button className="btn btn-primary" onClick={() => void handleSave()} disabled={busy} data-testid="gr-aff-save">
        {busy ? '⏳…' : '💾 บันทึกกติกาครีเอเตอร์'}
      </button>

      {stats && (
        <div className="rounded-xl bg-brand-bg p-3 text-xs text-brand-muted space-y-1" data-testid="gr-aff-stats">
          <div>โค้ดที่ใช้งาน {Number(stats.codes_active ?? 0)} รหัส</div>
          {att && (
            <div>
              attribution: รอตรวจสอบ {Number(att.pending ?? 0)} · ผ่านเงื่อนไข {Number(att.qualified ?? 0)} ·
              {' '}ปรับกลับ {Number(att.reversed ?? 0)}
            </div>
          )}
          <div>แต้มออกทั้งหมด {Number(stats.points_total ?? 0)} · เดือนนี้ {Number(stats.points_this_month ?? 0)}</div>
        </div>
      )}
    </div>
  )
}

interface CatalogAdminRow {
  id: string
  name: string
  description: string
  points_cost: number
  is_active: boolean
  sort_order: number
}

/**
 * [G&R 156 · Rollout ⑦] แคตตาล็อก Rewards — ย้าย hardcode ใน RewardsPage → ตาราง admin
 *  (Owner §2 ข้อ 7: "ย้าย hardcode → ตาราง admin ตั้งเอง") — CRUD ผ่าน RPC (gate is_admin + audit)
 */
function RewardsCatalogPanel() {
  const [items, setItems] = useState<CatalogAdminRow[] | null>(null)
  const [editId, setEditId] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [pointsCost, setPointsCost] = useState<number | ''>(100)
  const [isActive, setIsActive] = useState(true)
  const [sortOrder, setSortOrder] = useState<number | ''>(0)
  const [busy, setBusy] = useState(false)

  useEffect(() => { void load() }, [])

  async function load() {
    const { data, error } = await supabase.rpc('rewards_admin_list')
    setItems(!error && Array.isArray(data) ? (data as CatalogAdminRow[]) : null)
  }

  function resetForm() {
    setEditId(''); setName(''); setDescription(''); setPointsCost(100); setIsActive(true); setSortOrder(0)
  }

  function editRow(row: CatalogAdminRow) {
    setEditId(row.id); setName(row.name); setDescription(row.description)
    setPointsCost(row.points_cost); setIsActive(row.is_active); setSortOrder(row.sort_order)
  }

  async function handleSave() {
    const trimmed = name.trim()
    if (!trimmed) { showToast('ต้องมีชื่อรางวัล', 'warning'); return }
    const costN = pointsCost === '' ? NaN : Number(pointsCost)
    if (!Number.isFinite(costN) || costN <= 0) { showToast('แต้มต้องมากกว่า 0', 'warning'); return }
    const sortN = sortOrder === '' ? 0 : Number(sortOrder)
    if (!Number.isFinite(sortN)) { showToast('ลำดับต้องเป็นตัวเลข', 'warning'); return }

    setBusy(true)
    const { error } = await supabase.rpc('rewards_admin_save', {
      p_id: editId,
      p_name: trimmed,
      p_description: description,
      p_points_cost: Math.floor(costN),
      p_is_active: isActive,
      p_sort_order: Math.floor(sortN),
    })
    setBusy(false)
    if (error) {
      showToast(error.message?.includes('ERR_INVALID') ? 'ข้อมูลไม่ถูกต้อง — ตรวจชื่อ/จำนวนแต้ม' : 'บันทึกไม่สำเร็จ — ลองใหม่อีกครั้ง', 'error')
      return
    }
    showToast(editId ? 'อัปเดตรายการรางวัลแล้ว' : 'เพิ่มรายการรางวัลแล้ว', 'success')
    resetForm()
    void load()
  }

  async function handleRemove(rowId: string) {
    if (!window.confirm('ลบรายการรางวัลนี้ออกจากรายการแลกหรือไม่? (บันทึก audit ทุกครั้ง)')) return
    setBusy(true)
    const { error } = await supabase.rpc('rewards_admin_remove', { p_id: rowId })
    setBusy(false)
    if (error) { showToast('ลบไม่สำเร็จ — ลองใหม่อีกครั้ง', 'error'); return }
    showToast('ลบรายการรางวัลแล้ว', 'success')
    if (editId === rowId) resetForm()
    void load()
  }

  return (
    <div className="card space-y-3" data-testid="gr-catalog-panel">
      <h3 className="font-bold text-brand-accent">🎁 แคตตาล็อก Rewards (รายการแลกแต้ม)</h3>
      <p className="text-sm text-brand-muted">
        รายการนี้แทนที่ hardcode เดิมในหน้า "รางวัลและแต้ม" — แก้/เพิ่ม/ลบได้ที่นี่
        (ทุกครั้งบันทึก audit log · ปิดการใช้งาน = ซ่อนจากหน้าลูกค้า)
      </p>

      {items === null ? (
        <p className="text-sm text-brand-muted">โหลดรายการไม่สำเร็จ — ลองใหม่อีกครั้ง</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-brand-muted">ยังไม่มีรายการ — เพิ่มรายการแรกด้านล่างเลย</p>
      ) : (
        <ul className="space-y-2" data-testid="gr-catalog-list">
          {items.map((row) => (
            <li key={row.id} className="flex items-center gap-2 rounded-lg border border-brand-border px-3 py-2 text-sm">
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">
                  {row.name} <span className="text-brand-muted">· {row.points_cost} แต้ม</span>
                  {!row.is_active && <span className="ml-1 text-xs text-red-500">(ปิดอยู่)</span>}
                </div>
                <div className="text-xs text-brand-muted truncate">{row.description}</div>
              </div>
              <button className="btn btn-secondary text-xs" onClick={() => editRow(row)} data-testid={`gr-catalog-edit-${row.id}`}>แก้ไข</button>
              <button
                className={`btn text-xs ${row.is_active ? 'btn-secondary' : 'btn-primary'}`}
                onClick={() => { editRow({ ...row, is_active: !row.is_active }) }}
              >
                {row.is_active ? 'ปิด' : 'เปิด'}
              </button>
              <button className="btn btn-secondary text-xs text-red-600" onClick={() => void handleRemove(row.id)}>ลบ</button>
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-3 border-t border-brand-border pt-3">
        <label className="text-sm col-span-2">ชื่อรางวัล
          <input type="text" className="input w-full" value={name} placeholder="เช่น คูปองลด 10%"
            onChange={(e) => setName(e.target.value)} data-testid="gr-catalog-name" />
        </label>
        <label className="text-sm col-span-2">คำอธิบาย
          <input type="text" className="input w-full" value={description}
            onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="text-sm">จำนวนแต้ม
          <input type="number" min={1} className="input w-full" value={pointsCost}
            onChange={(e) => setPointsCost(e.target.value === '' ? '' : Number(e.target.value))} data-testid="gr-catalog-points" />
        </label>
        <label className="text-sm">ลำดับแสดง
          <input type="number" min={0} className="input w-full" value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value === '' ? '' : Number(e.target.value))} />
        </label>
        <label className="flex items-center gap-2 text-sm col-span-2">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          เปิดใช้งาน (ปิด = ซ่อนจากหน้าลูกค้า)
        </label>
      </div>

      <div className="flex gap-2">
        <button className="btn btn-primary" onClick={() => void handleSave()} disabled={busy} data-testid="gr-catalog-save">
          {busy ? '⏳…' : editId ? '💾 อัปเดตรายการ' : '➕ เพิ่มรายการ'}
        </button>
        {editId && (
          <button className="btn btn-secondary" onClick={resetForm} disabled={busy}>ยกเลิก</button>
        )}
      </div>
    </div>
  )
}