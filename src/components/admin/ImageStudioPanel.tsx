// ============================================
// Bite Me Baby — ImageStudioPanel (R200: รวม UI เจนภาพ 2 สำเนาเป็นตัวเดียว)
// เดิม: AdminMarketing (แท็บ 🎨 สร้างภาพ) และ ContentTab มีฟอร์มเจนภาพซ้ำกันคนละชุด
// ใหม่: คอมโพเนนต์เดียวใช้ทั้ง 2 หน้า เรียงขั้น ①→⑤ ในหน้าเดียว:
//   ① ประเภทภาพ · ② ต้นแบบจากเมนู/ไฟล์เครื่อง · ③ รายละเอียดเฉพาะประเภท
//   ④ ฉาก/สัดส่วน/ข้อความ/ลายน้ำ · ⑤ พรีวิวพรอมป์ (ล็อกให้ตรวจ) + ปุ่มเจน
// engine ไม่เปลี่ยน: invokeImageGeneration/generatePromptPreview ใต้ unifiedImageGeneration เท่านั้น
// ============================================
import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { supabase } from '@/lib/supabase'
import { showToast } from '@/components/ui/ToastContainer'
import { flashTo } from '@/lib/uiFlash'
import { compressToWebLimits, POST_IMAGE_MAX_SIDE, POST_IMAGE_MAX_BYTES } from '@/lib/bmbAdminApi_media'
import { getFloatingAdConfig, setFloatingAdConfig } from '@/lib/bmbAdminApi_settings'
import { shouldAutoExtract } from '@/lib/imageIngredients'
import { useReferenceIngredients } from '@/hooks/useReferenceIngredients'
import { WM_MASCOTS, WM_MASCOT_SIZES, type GenQa, type WatermarkMascotSize } from '@/lib/aiImageStudio'
import {
  invokeImageGeneration,
  generatePromptPreview,
  hasPromoDetail,
  ASPECT_SIZE_PX,
  type GenerationRequest,
  type PromptComponents,
  type AspectRatio,
  type WatermarkPosition,
} from '@/lib/unifiedImageGeneration'
// R246: ประเภทภาพ + คลังภาพ มาจากแหล่งเดียว (registry / aiAlbum) — ไม่มีสำเนาในไฟล์นี้
import {
  MARKETING_IMAGE_TYPES,
  CAMPAIGN_KINDS,
  marketingTypeByKey,
  parseStoredMarketingType,
  parseStoredCampaignKind,
  resolveMarketingTarget,
  MARKETING_TYPE_STORAGE_KEY,
  CAMPAIGN_KIND_STORAGE_KEY,
  LEGACY_GEN_PURPOSE_STORAGE_KEY,
  type MarketingImageTypeKey,
  type CampaignKind,
} from '@/lib/marketingCreativeTypes'
import { AI_ALBUM_TABS, filterAiAlbumByTab, type AiAlbumItem, type AiAlbumTab } from '@/lib/aiAlbum'
import { useAiAlbum } from '@/hooks/useAiAlbum'
import { buildHeadingGroups } from '@/lib/catalogStructure'
import type { FloatingAdConfig, Product, ProductCategory } from '@/types'

/** ชุดภาพโพสต์สูงสุด (เดิม AdminMarketing MAX_POST_IMAGES — ย้ายมาแหล่งเดียวที่ panel นี้) */
export const MAX_POST_IMAGES = 5

type GenStatus = { phase: 'idle' | 'running' | 'ok' | 'fail'; step?: string; detail?: string; url?: string; model?: string; qa?: GenQa; bgRemoved?: boolean; fallback?: string; prompt?: string; promptComponents?: PromptComponents; referenceIgnored?: boolean; attempts?: string[]; refPrepared?: string[] }

export interface ImageStudioPanelProps {
  /** ชุดภาพที่แชร์กับฟอร์มโพสต์ของหน้าเจ้าของ */
  images: string[]
  setImages: Dispatch<SetStateAction<string[]>>
  /** โจทย์ภาพ (genSubject) — parent ถือไว้เพราะปุ่มเลือกเมนู/สินค้าขายดีนอก panel ใช้ร่วม + AI เจนข้อความโพสต์อ่าน note/extra */
  genSubject: string
  setGenSubject: (v: string) => void
  genNote: string
  setGenNote: (v: string) => void
  genExtra: string
  setGenExtra: (v: string) => void
  /** หัวข้อโพสต์ของหน้า ใช้เป็นโจทย์ภาพสำรองเมื่อช่องโจทย์ว่าง */
  titleFallback: string
  catalog: Product[]
  menuCategories: ProductCategory[]
  /** AdminMarketing = toggle เข้าชุดสูงสุด 5 รูป · ContentTab เดิม = แทนที่รูปเดียว (คงพฤติกรรมเดิมของหน้านั้น) */
  albumPickMode?: 'toggle' | 'replace'
  /** ContentTab เดิมเตือน gen-only ตอนสร้างโพสต์ (AdminMarketing ยกเลิกกติกาแล้ว) */
  showGenOnlyWarning?: boolean
  /** ContentTab: ปุ่ม "สร้างและส่งตรวจ" บนอัลบั้มที่ route ไปฟอร์ม promo/banner/post ของหน้านั้น */
  onCreateFromImage?: (url: string) => void
  /** ปุ่มลัดไป panel วิดีโอเดิม (วิดีโอแยก engine ไม่ย้าย) */
  onGoVideo?: () => void
  /** ปุ่มลัดไปตัวเปิดใช้โฆษณาลอยจริง (FloatingAdTab) */
  onGoFloatingAd?: () => void
}

const PURPOSE_CARDS = MARKETING_IMAGE_TYPES
/** R249: ค่าเริ่มต้น "ห้ามมีในภาพ" — ภาพอาหารห้ามคน/ตัวละคร · งานการตลาดต้องมีข้อความ (ไม่สั่งกลบข้อความ) */
const FOOD_AVOID_DEFAULT = 'คน, ตัวละคร, มาสคอต, ข้อความอื่นที่ไม่ได้ระบุ'
const MARKETING_AVOID_DEFAULT = ''

function isGenImage(u: string) { return u.includes('/ai-generated/') }

export function ImageStudioPanel(props: ImageStudioPanelProps) {
  const { images, setImages, genSubject, setGenSubject, genNote, setGenNote, genExtra, setGenExtra, titleFallback, catalog, menuCategories } = props
  const albumPickMode = props.albumPickMode ?? 'toggle'

  const [genStyle, setGenStyle] = useState<'realistic' | 'illustration' | 'poster'>('realistic')
  // IMG: แพกเกจ + ขนาดที่บรรจุ (ผู้ใช้กำหนดเอง — ใช้เต็มรูปแบบในโหมดสตูดิโอตัดพื้นหลัง)
  const [genPackage, setGenPackage] = useState('')
  const [genSize, setGenSize] = useState('')
  // R143: บทบาทรูปต้นแบบ (auto = ingredients เมื่อมี package, มิฉะนั้น style)
  const [genRefMode, setGenRefMode] = useState<'auto' | 'ingredients' | 'style'>('auto')
  // R246: ประเภทภาพ = คีย์เดียวจาก registry (เก็บ purpose+foodMode รวมกัน → F5 ไม่กลับเป็นประเภทอื่น)
  const [genTypeKey, setGenTypeKey] = useState<MarketingImageTypeKey>(() => {
    try {
      return parseStoredMarketingType(
        localStorage.getItem(MARKETING_TYPE_STORAGE_KEY),
        localStorage.getItem(LEGACY_GEN_PURPOSE_STORAGE_KEY),
      )
    } catch { return 'marketing' }
  })
  const genType = marketingTypeByKey(genTypeKey)
  // R249: ลักษณะแคมเปญ (ใช้เฉพาะประเภท marketing) — โฟลเดอร์/ฟิลด์/guard/ปลายทาง อ่านจาก registry
  const [campaignKey, setCampaignKey] = useState<CampaignKind>(() => {
    try {
      return parseStoredCampaignKind(
        localStorage.getItem(CAMPAIGN_KIND_STORAGE_KEY),
        localStorage.getItem(MARKETING_TYPE_STORAGE_KEY),
        localStorage.getItem(LEGACY_GEN_PURPOSE_STORAGE_KEY),
      )
    } catch { return 'promotion' }
  })
  // R249: เป้าหมายจริงของภาพนี้ = (ประเภท + แคมเปญ) — ที่เดียว ไม่คำนวณซ้ำ
  const target = resolveMarketingTarget(genTypeKey, campaignKey)
  const genPurpose = target.purpose
  function selectGenType(key: MarketingImageTypeKey) {
    setGenTypeKey(key)
    // R249: ค่าเริ่มต้น "ห้ามมีในภาพ" ต่างกันตามประเภท — งานการตลาดต้องมีข้อความบนภาพ
    setAvoidText(key === 'marketing' ? MARKETING_AVOID_DEFAULT : FOOD_AVOID_DEFAULT)
    try { localStorage.setItem(MARKETING_TYPE_STORAGE_KEY, key) } catch { /* quota */ }
  }
  function selectCampaign(key: CampaignKind) {
    setCampaignKey(key)
    try { localStorage.setItem(CAMPAIGN_KIND_STORAGE_KEY, key) } catch { /* quota */ }
  }
  const [genAspect, setGenAspect] = useState<AspectRatio | 'auto'>('auto')
  const [sceneBackground, setSceneBackground] = useState('auto')
  const [cameraAngle, setCameraAngle] = useState('auto')
  const [lightingSel, setLightingSel] = useState('auto')
  const [avoidText, setAvoidText] = useState(() => (genTypeKey === 'marketing' ? MARKETING_AVOID_DEFAULT : FOOD_AVOID_DEFAULT))
  const [textOnImage, setTextOnImage] = useState('')
  const [overlayText, setOverlayText] = useState(false)
  const [wmPosition, setWmPosition] = useState<WatermarkPosition>('bottom-right')
  const [promptEditorOpen, setPromptEditorOpen] = useState(false)
  const [promptDraft, setPromptDraft] = useState('')
  const [catalogDesc, setCatalogDesc] = useState('')
  // R226/R249: บัญชีเมนูประกอบที่จิ้มในขั้น ② (id + ชื่อ + url) — สูงสุด 5 รายการ · ว่าง = ไม่ระบุบัญชี
  const [pickedRefs, setPickedRefs] = useState<Array<{ id: string; name: string; url: string }>>([])
  // R246: ไฟล์ที่แอดมินอัปโหลดเอง = ต้นแบบที่ "เลือกเอง" (แยกจากชุดภาพโพสต์)
  const [fileRefs, setFileRefs] = useState<Array<{ name: string; url: string }>>([])
  // R246: ใช้ภาพใน "ชุดภาพโพสต์" เป็นต้นแบบหรือไม่ — ค่าเริ่มต้น = ไม่ใช้
  // (เดิมส่งภาพทั้งชุดรวมภาพเจนเก่าที่มีลายน้ำเป็นต้นแบบอัตโนมัติ → ภาพออกเพี้ยน/ไม่ตรงเมนู)
  const [usePostImagesAsRef, setUsePostImagesAsRef] = useState(false)
  const [promoCTA, setPromoCTA] = useState('')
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
  const [genBusy, setGenBusy] = useState(false)
  const [genStatus, setGenStatus] = useState<GenStatus>({ phase: 'idle' })
  const [promptPreview, setPromptPreview] = useState<{ fullPrompt: string; components: PromptComponents } | null>(null)
  const [browseBusy, setBrowseBusy] = useState(false)
  const browseRef = useRef<HTMLInputElement | null>(null)
  // R79: แท็บหัวข้อที่เปิดอยู่ใน picker เมนูต้นแบบ (id หมวด — '' = หัวข้อแรก)
  const [pickerTab, setPickerTab] = useState<string>('')

  // R249: kind (โฟลเดอร์/เอนจินหลังเจน) มาจาก (ประเภท + แคมเปญ) ไม่ใช่จาก type เดี่ยว
  const effectiveKind = target.kind
  // R250: สไตล์เริ่มต้นต่อประเภท — งานการตลาด = โปสเตอร์กราฟิก · งานอาหาร = ภาพถ่ายสมจริง
  // (เดิม default 'realistic' ทุกประเภท → พรอมป์งานโปรมี "สไตล์: ภาพถ่ายสมจริง" สวนทางกับป้ายโฆษณา)
  useEffect(() => {
    setGenStyle(target.isMarketing ? 'poster' : 'realistic')
  }, [target.isMarketing])
  // R246: ต้นแบบที่ใช้เจน = "ที่แอดมินเลือกเอง" เท่านั้น (เมนูที่จิ้มในขั้น ② / ไฟล์ที่อัปโหลดเอง /
  // หรือติ๊กยอมใช้ภาพในชุดภาพโพสต์) — ไม่ดึงภาพเจนเก่าในชุดภาพมาเป็นต้นแบบอัตโนมัติอีก
  const primaryRefUrl = pickedRefs.length > 0
    ? pickedRefs[pickedRefs.length - 1].url
    : fileRefs.length > 0
      ? fileRefs[fileRefs.length - 1].url
      : (usePostImagesAsRef && images.length > 0 ? images[images.length - 1] : undefined)
  const refIng = useReferenceIngredients({
    imageUrl: primaryRefUrl,
    menuName: genSubject.trim() || titleFallback.trim() || 'เมนูแนะนำ',
    enabled: shouldAutoExtract(effectiveKind, genRefMode, primaryRefUrl),
  })
  const [wmMascot, setWmMascot] = useState<string>(() => {
    try { return localStorage.getItem('bmb:wm-mascot') || 'auto' } catch { return 'auto' }
  })
  function changeWmMascot(v: string) {
    setWmMascot(v)
    try { localStorage.setItem('bmb:wm-mascot', v) } catch { /* quota */ }
    showToast('จำมาสคอตลายน้ำไว้ใช้กับทุกรูปที่เจนจากนี้แล้ว', 'success')
  }
  // R225: ขนาดมาสคอตลายน้ำ (อิสระจากขนาด pill โลโก้) — จำค่าเหมือนมาสคอต
  const [wmMascotSize, setWmMascotSize] = useState<WatermarkMascotSize>(() => {
    try {
      const v = localStorage.getItem('bmb:wm-mascot-size')
      return v === 'small' || v === 'large' ? v : 'medium'
    } catch { return 'medium' }
  })
  function changeWmMascotSize(v: WatermarkMascotSize) {
    setWmMascotSize(v)
    try { localStorage.setItem('bmb:wm-mascot-size', v) } catch { /* quota */ }
    showToast('จำขนาดมาสคอตลายน้ำไว้ใช้กับทุกรูปที่เจนจากนี้แล้ว', 'success')
  }

  // ==== อัลบั้มภาพ AI — R246 ใช้ hook กลาง (แหล่งเดียวของคลังภาพ + โหลดเพิ่มได้) ====
  const album = useAiAlbum()
  const aiAlbum = album.items
  const albumLoading = album.loading
  const loadAiAlbum = album.reload
  const [aiAlbumTab, setAiAlbumTab] = useState<AiAlbumTab>('all')
  const visibleAiAlbum = filterAiAlbumByTab(aiAlbum, aiAlbumTab)

  // R246 (Owner สั่ง "ซ่อม"): ปุ่มโฆษณาลอยต้องเขียนลง canonical = floating_ad_config.items
  // (เดิมเขียนคีย์ legacy ที่หน้าร้านไม่อ่าน = ปุ่มหลอก)
  const [floatingConfig, setFloatingConfig] = useState<FloatingAdConfig | null>(null)
  useEffect(() => {
    void (async () => {
      try { setFloatingConfig(await getFloatingAdConfig()) } catch { /* ยังไม่ได้ตั้งค่า */ }
    })()
  }, [])
  const isFloatingCard = (item: AiAlbumItem) =>
    !!floatingConfig?.items?.some((it) => it.type === 'ai' && String(it.id) === item.path)
  async function toggleFloatingAd(item: AiAlbumItem) {
    try {
      const base = floatingConfig ?? (await getFloatingAdConfig())
      const items = base.items ?? []
      const exists = items.some((it) => it.type === 'ai' && String(it.id) === item.path)
      const next: FloatingAdConfig = exists
        ? { ...base, items: items.filter((it) => !(it.type === 'ai' && String(it.id) === item.path)) }
        : { ...base, items: [...items, { id: item.path, type: 'ai', enabled: true, order: items.length }] }
      const ok = await setFloatingAdConfig(next)
      if (!ok) throw new Error('save failed')
      setFloatingConfig(next)
      showToast(
        exists
          ? 'นำภาพนี้ออกจากการ์ดโฆษณาลอยแล้ว (ยังอยู่ในอัลบั้ม)'
          : 'เพิ่มเป็นการ์ดโฆษณาลอยแล้ว — จัดลำดับ/หัวข้อ/มาสคอตต่อได้ที่แท็บ 🪧 โฆษณาลอย',
        'success',
      )
      flashTo('mk-ai-album')
    } catch (err) {
      showToast('บันทึกโฆษณาลอยไม่สำเร็จ: ' + String((err as Error)?.message || err).slice(0, 100), 'error')
    }
  }

  // ==== ชุดภาพ (สูงสุด 5 รูป) ====
  function addImages(newUrls: string[]) {
    setImages((prev) => {
      const merged = [...prev]
      for (const u of newUrls) {
        if (merged.length >= MAX_POST_IMAGES) break
        if (!merged.includes(u)) merged.push(u)
      }
      if (merged.length !== prev.length + newUrls.filter((u) => !prev.includes(u)).length) {
        const added = merged.length - prev.length
        if (added < newUrls.length) showToast(`เลือกได้สูงสุด ${MAX_POST_IMAGES} รูป (เพิ่ม ${added} รูป)`, 'warning')
      }
      return merged
    })
  }

  /** R38: browse ไฟล์รูปจากเครื่อง (หลายไฟล์) → ย่อ 1080px/≤500KB → อัปโหลด uploads/ → แนบเข้าชุด */
  async function handleBrowseImage(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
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
        const sized = await compressToWebLimits(file, POST_IMAGE_MAX_SIDE, POST_IMAGE_MAX_BYTES)
        const safe = (sized.name || 'image.png').replace(/[^\w.-]+/g, '_').slice(-60)
        const path = `uploads/mk-${Date.now()}-${safe}`
        const { error } = await supabase.storage.from('bmb-images').upload(path, sized, { contentType: sized.type, upsert: false })
        if (error) throw error
        const { data } = supabase.storage.from('bmb-images').getPublicUrl(path)
        const url = data?.publicUrl
        if (!url) throw new Error('no public url')
        addImages([url])
        // R246: ไฟล์ที่อัปโหลดเอง = ต้นแบบที่ "เลือกเอง" (ไม่ต้องพึ่งชุดภาพโพสต์)
        setFileRefs((prev) => [...prev.filter((r) => r.url !== url), { name: file.name || 'ไฟล์ต้นแบบ', url }].slice(-MAX_POST_IMAGES))
        uploaded++
      }
      if (uploaded > 0) {
        showToast(`อัปโหลด ${uploaded} ไฟล์ + ย่ออัตโนมัติ (ยาวสุด ${POST_IMAGE_MAX_SIDE}px / ≤${POST_IMAGE_MAX_BYTES / 1024}KB) เข้าชุดภาพของโพสต์ + เป็นต้นแบบแล้ว`, 'success')
        flashTo('mk-images-strip')
      }
    } catch (err) {
      showToast('อัปโหลดรูปไม่สำเร็จ: ' + String((err as Error)?.message || err).slice(0, 120), 'error')
    } finally {
      setBrowseBusy(false)
    }
  }

  /**
   * R249: บัญชีเมนูที่อนุญาต = **เฉพาะเมนูที่จิ้มในขั้น ② (≤5)**
   * เดิม (R226) ไม่จิ้ม = ส่งชื่อเมนูทั้งแคตตาล็อก (ถึง 60 ชื่อ) เข้าพรอมป์ → โมเดลเลือกเมนูมั่ว
   * ไม่ตรงคำสั่ง · ตอนนี้ไม่จิ้ม = ไม่ระบุบัญชี (ใช้กฎ "เฉพาะเมนูที่ระบุ/ในรูปต้นแบบ")
   */
  function allowedMenuNamesNow(): string[] {
    return pickedRefs.map((r) => r.name)
  }

  function buildGenRequest(): GenerationRequest {
    return {
      purpose: genPurpose,
      foodMode: genType.foodMode,
      subject: genSubject.trim() || titleFallback.trim(),
      customNote: genNote.trim(),
      customExtra: genExtra.trim(),
      // R246: ต้นแบบ = ที่แอดมินเลือกเองเท่านั้น (ไม่ดึงภาพเจนเก่าในชุดภาพมาเป็นต้นแบบอัตโนมัติ)
      referenceImageUrl: primaryRefUrl,
      // R226: รูปประกอบทุกใบที่จิ้ม (≤5) · R246: + ไฟล์ที่อัปโหลดเอง / ชุดภาพเมื่อติ๊กยอมใช้
      referenceImageUrls: pickedRefs.length > 0
        ? pickedRefs.map((r) => r.url)
        : (fileRefs.length > 0
          ? fileRefs.map((r) => r.url)
          : (usePostImagesAsRef && images.length > 0 ? images : undefined)),
      allowedMenuNames: allowedMenuNamesNow(),
      referenceMode: genRefMode,
      packageName: genPackage.trim() || undefined,
      size: genSize.trim() || undefined,
      style: genStyle,
      wmMascot,
      wmPosition,
      wmMascotSize,
      ingredients: refIng.ingredients.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12),
      appearance: refIng.appearance.trim(),
      // R250: menuName = ชื่อเมนูจริงเท่านั้น (งานอาหาร) — งานการตลาดไม่ส่ง
      // (เดิมส่งข้อความอิสระเป็น "ชื่อเมนู" → EF ตีความหัวข้อโปรเป็นชื่ออาหาร และพรีวิว "เมนู: <ข้อความ>" หลอกตา)
      menuName: genType.kind ? (genSubject.trim() || titleFallback.trim()) : undefined,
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
    const subject = genSubject.trim() || titleFallback.trim()
    if (!subject) { showToast('ใส่โจทย์/หัวข้อ (ช่องภาพ หรือหัวข้อโพสต์) ก่อนสร้างภาพ', 'error'); return }

    const reference = primaryRefUrl
    if ((effectiveKind === 'menu' || effectiveKind === 'studio') && !reference) {
      showToast('ยังไม่ได้เลือกต้นแบบ — เลือกเมนูในขั้น ② หรืออัปโหลดไฟล์ต้นแบบ (ไม่แนบก็เจนจากโจทย์ข้อความได้)', 'info')
    }

    const request: GenerationRequest = { ...buildGenRequest(), customPrompt: promptEditorOpen && promptDraft.trim() ? promptDraft : undefined }
    // guard โปร (service ตรวจซ้ำอีกชั้น): ห้าม AI แต่งเงื่อนไข/ส่วนลดเอง — บอกชัดก่อนยิงโมเดล
    // R246: ผูกกับ "ประเภท" (registry) ไม่ใช่ kind — ภาพเว็บ/โฆษณาลอยไม่โดนดัก
    if (target.requiresPromoDetail && !hasPromoDetail(request)) {
      showToast('โปรโมชั่น: กรอกเงื่อนไขโปรโมชั่น โค้ด หรือรายละเอียดส่วนลดในขั้น ③ ก่อน เพื่อไม่ให้ AI แต่งเงื่อนไขเอง', 'warning')
      return
    }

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
          referenceIgnored: result.referenceIgnored,
          attempts: result.attempts,
          refPrepared: result.refPrepared,
        })
        if (result.prompt && result.promptComponents) setPromptPreview({ fullPrompt: result.prompt, components: result.promptComponents })
        await loadAiAlbum()
        flashTo('mk-gen-status')
        showToast(
          qa.ok
            ? `✅ สร้างภาพสำเร็จ${result.watermarked ? ' + ประกบลายน้ำแล้ว' : ''}${bgNote}${result.referenceIgnored ? ' · ⚠️ โมเดลไม่ได้ใช้รูปอ้างอิงที่แนบ (เจนจากข้อความแทนรูปจริง)' : ''} — อยู่ในอัลบั้มตามหมวด (ไม่แนบเข้าชุดอัตโนมัติ · กด "ใช้" เองเมื่อต้องการ)`
            : `⚠️ สร้างภาพสำเร็จ แต่ ${qa.warn} — ระบบไม่เลือกใช้แทนให้อัตโนมัติ (ตรวจดูก่อน แล้วกด "ใช้" เองถ้าผ่าน)`,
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

  /** จิ้มภาพในอัลบั้ม: toggle = เลือก/เลิกเลือกเข้าชุด (≤5) · replace = แทนที่ทั้งชุด (พฤติกรรมเดิม ContentTab) */
  function pickAiImage(url: string) {
    if (albumPickMode === 'replace') {
      setImages([url])
      flashTo('mk-images-strip')
      showToast('เลือกภาพนี้เป็นรูปโพสต์แล้ว (แทนรูปเดิม — โพสต์ใช้ทีละรูป)', 'success')
      return
    }
    setImages((prev) => {
      if (prev.includes(url)) return prev.filter((u) => u !== url)
      if (prev.length >= MAX_POST_IMAGES) {
        showToast(`เลือกได้สูงสุด ${MAX_POST_IMAGES} รูป`, 'warning')
        return prev
      }
      return [...prev, url]
    })
    flashTo('mk-images-strip')
    showToast('เพิ่ม/ลบรูปในชุดแล้ว', 'success')
  }

  /** ลบรูป: เอาออกจากชุด + ลบไฟล์จริง — ยกเว้นรูปแคตตาล็อก (ไฟล์ต้นทางของสินค้า ห้ามลบ) */
  async function handleRemoveImage(url: string) {
    setImages((prev) => prev.filter((x) => x !== url))
    // R226: ลบรูป = ถอดออกจากบัญชีเมนูประกอบด้วย (กันบัญชีค้าง)
    setPickedRefs((prev) => prev.filter((r) => r.url !== url))
    // R246: ไฟล์ต้นแบบที่อัปโหลดเองก็ต้องหลุดออกจากรายการต้นแบบด้วย
    setFileRefs((prev) => prev.filter((r) => r.url !== url))
    if (catalog.some((p) => p.image_url === url)) {
      showToast('เอาออกจากชุดภาพแล้ว (รูปเมนูจะยังคงอยู่ในฐานข้อมูล — ไม่ลบไฟล์ต้นทาง)', 'info')
      return
    }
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

  // picker เมนูต้นแบบ: แท็บตามหัวข้อจริง (buildHeadingGroups — ตัวเดียวกับ /shop และ /menu)
  const headingGroups = useMemo(() => buildHeadingGroups(catalog, menuCategories), [catalog, menuCategories])
  const activeGroupId = headingGroups.some((g) => g.category.id === pickerTab) ? pickerTab : (headingGroups[0]?.category.id ?? '')
  const activeGroup = headingGroups.find((g) => g.category.id === activeGroupId)

  function pickMenuAsReference(p: Product) {
    if (!p.image_url) return
    // R226: toggle บัญชีเมนูประกอบ — จิ้มซ้ำ = เอาออก · สูงสุด 5 รายการ (ภาพประกอบหลายเมนูได้ตามบัญชีนี้)
    const already = pickedRefs.some((r) => r.id === p.id)
    if (already) {
      setPickedRefs((prev) => prev.filter((r) => r.id !== p.id))
      setImages((prev) => prev.filter((u) => u !== p.image_url))
      setFileRefs((prev) => prev.filter((r) => r.url !== p.image_url))
      showToast(`เอา "${p.name}" ออกจากบัญชีเมนูประกอบแล้ว`, 'info')
      return
    }
    if (pickedRefs.length >= MAX_POST_IMAGES) {
      showToast(`เลือกเมนูประกอบได้สูงสุด ${MAX_POST_IMAGES} รายการ — เอารายการเดิมออกก่อน`, 'warning')
      return
    }
    addImages([p.image_url])
    setPickedRefs((prev) => [...prev, { id: p.id, name: p.name, url: p.image_url as string }])
    // R250: งานอาหาร (menu/studio) = ชื่อเมนูคือโจทย์หลัก → เติมชื่อเมนูให้
    // งานการตลาด = รูปเมนูเป็น "ภาพประกอบป้าย" ห้ามแตะโจทย์หลักที่แอดมินกรอกไว้ (เดิมพ่นชื่อเมนูทับหัวข้อโปร)
    if (genType.kind) setGenSubject(p.name)
    setCatalogDesc(p.description || '')
    showToast(`เพิ่ม "${p.name}" ในบัญชีเมนูประกอบ (${pickedRefs.length + 1}/${MAX_POST_IMAGES})`, 'success')
    flashTo('mk-images-strip')
  }

  const autoAspect = target.aspect
  const placementHelp: Record<string, string> = {
    home_banner: 'ภาพที่โผล่หน้าแรกคือการ์ดโฆษณาลอย — เปิดใช้จริงที่แท็บ 🪧 โฆษณาลอย ช่องนี้แค่บอก AI ให้จัดภาพ',
    floating_ad: 'เปิดใช้จริงที่แท็บ 🪧 โฆษณาลอย หรือกด "📌 เพิ่มเป็นการ์ดโฆษณาลอย" ที่อัลบั้มด้านล่าง — ช่องนี้แค่บอก AI ให้จัดภาพ',
    popup: 'ป๊อปอัปโปรจริงตั้งที่หน้าโปรโมชั่น (ติ๊ก "แสดงเป็นแบนเนอร์/ป๊อปอัป") — ช่องนี้แค่บอก AI ให้จัดภาพ',
    menu_banner: 'เว็บยังไม่มีตำแหน่งแบนเนอร์เมนูแยก — ข้อความนี้ใช้บอก AI ให้จัดภาพเท่านั้น',
  }
  return (
    <div data-testid="mk-image-studio-panel">
      <h2 className="font-bold text-brand-accent mb-1">🎨 สร้างภาพ</h2>
      <p className="text-xs text-brand-muted mb-4">ทำตามขั้น ①→⑤: เลือกประเภทภาพ → เลือกเมนูต้นแบบ (ถ้ามี) → รายละเอียด → ฉาก/ขนาด → ตรวจพรอมป์ที่ล็อกไว้แล้วกดสร้าง · ภาพที่เจนจะเข้าอัลบั้มตามหมวด ไม่ถูกใส่เข้าชุดภาพอัตโนมัติ (กด "ใช้" เอง)</p>

      {/* ===== ขั้น ① ประเภทภาพ ===== */}
      <section data-testid="mk-step-1-purpose" className="mb-4">
        <h3 className="font-semibold text-brand-accent mb-2 text-sm">① ประเภทภาพ — จะสร้างอะไร?</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2" role="radiogroup" aria-label="ประเภทภาพ">
          {PURPOSE_CARDS.map((c) => {
            // R246: เทียบด้วยคีย์ประเภทที่เลือก (purpose+foodMode รวมกัน) — ไม่มีทางเลือกค้าง/types ไม่ตรง
            const active = c.key === genTypeKey
            return (
              <button
                key={c.key}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`mk-purpose-${c.key.replace(':', '-')}`}
                onClick={() => selectGenType(c.key)}
                className={`text-left rounded-xl border p-3 text-sm ${active ? 'border-brand-primary bg-brand-primary/10 font-semibold' : 'border-brand-border hover:border-brand-primary'}`}
              >
                <span className="block">{c.label}</span>
                <span className="block text-xs text-brand-muted mt-1 font-normal">{c.desc}</span>
              </button>
            )
          })}
        </div>
        {/* R249: ลักษณะแคมเปญ — เฉพาะประเภท "ภาพสื่อสารการตลาด" (คุมโฟลเดอร์/ฟิลด์/ปลายทาง) */}
        {target.isMarketing && (
          <div className="mt-2 rounded-xl border border-brand-border p-3" data-testid="mk-campaign-select">
            <p className="text-sm font-medium mb-1">ลักษณะแคมเปญ — ภาพนี้ใช้ทำอะไร?</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="ลักษณะแคมเปญ">
              {CAMPAIGN_KINDS.map((c) => {
                const active = c.key === campaignKey
                return (
                  <button
                    key={c.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-testid={`mk-campaign-${c.key}`}
                    onClick={() => selectCampaign(c.key)}
                    className={`text-left rounded-xl border p-2 text-sm ${active ? 'border-brand-primary bg-brand-primary/10 font-semibold' : 'border-brand-border hover:border-brand-primary'}`}
                  >
                    <span className="block">{c.label}</span>
                    <span className="block text-xs text-brand-muted mt-1 font-normal">{c.desc}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
        <p className="text-xs text-brand-muted mt-1" data-testid="mk-type-next-step">ปลายทางของภาพประเภทนี้: {target.nextStep}</p>
        <div className="mt-2 rounded-xl border border-dashed border-brand-border p-3 text-sm flex flex-wrap items-center gap-2" data-testid="mk-go-video">
          <span>🎬 <b>ต้องการวิดีโอแนวตั้ง 9:16 แทน?</b> <span className="text-brand-muted">วิดีโอมีแท็บของตัวเอง (โมเดลวิดีโอ / ประกอบจากเทมเพลต) — ไปสร้างที่แท็บ “🎬 วิดีโอ”</span></span>
          {props.onGoVideo
            ? <button type="button" className="btn btn-outline btn-sm" onClick={props.onGoVideo} data-testid="mk-go-video-btn">ไปสร้างวิดีโอ →</button>
            : <span className="text-xs text-brand-muted">ไปที่ การตลาดและโปรโมชั่น (/admin/marketing) แท็บ “🎬 วิดีโอ”</span>}
        </div>
      </section>

      {/* ===== ขั้น ② ต้นแบบ ===== */}
      <section data-testid="mk-step-2-reference" className="mb-4">
        {/* R250: บทบาทของ "รูปเมนูจริง (PNG)" ต่างกันตามประเภท — งานอาหาร = ต้นแบบตัวเมนู · งานการตลาด = ภาพประกอบของป้าย */}
        <h3 className="font-semibold text-brand-accent mb-2 text-sm">
          {target.expectsMenuReference
            ? '② ต้นแบบ — ใช้รูปเมนูจริง (PNG) จากเว็บเป็นตัวอย่าง (แนะนำ)'
            : '② ภาพประกอบ — เลือกเมนูจริงที่จะโชว์บนป้าย (ถ้ามี)'}
        </h3>
        {headingGroups.length > 0 ? (
          <div className="rounded-xl border border-brand-border p-3" data-testid="mk-studio-menu-picker">
            <p className="text-sm font-medium mb-1">
              {target.expectsMenuReference
                ? `🍽️ เลือกเมนูต้นแบบจากเมนูทั้งหมด (สูงสุด ${MAX_POST_IMAGES} รายการ)`
                : `🖼️ เลือกเมนูที่จะโชว์บนป้าย (สูงสุด ${MAX_POST_IMAGES} รายการ)`}
            </p>
            <p className="text-xs text-brand-muted mb-2">
              {target.expectsMenuReference
                ? 'แตะเมนู = เพิ่มรูปนี้เข้าบัญชีต้นแบบของภาพที่จะเจน (แตะซ้ำ = เอาออก) · รูปเมนูจริงจากเว็บเป็นต้นแบบให้โมเดลวาดตาม · '
                : 'แตะเมนู = เพิ่มรูปเมนูจริงเป็นภาพประกอบบนป้าย (แตะซ้ำ = เอาออก) · โมเดลจะวาดเมนูตามรูปจริงวางบนป้าย · '}
              ภาพประกอบหลายเมนูได้เฉพาะเมนูในบัญชีนี้ · <b>ไม่จิ้มเลย = ไม่ระบุบัญชี</b> (ระบบไม่ใส่รายชื่อเมนูทั้งร้านลงพรอมป์ — ใช้เฉพาะเมนูที่ระบุ/ในรูปต้นแบบ) · 🚫 = เมนูยังไม่มีรูป · ✓ = อยู่ในบัญชีแล้ว (เลือก {pickedRefs.length}/{MAX_POST_IMAGES})
            </p>
            <p className="text-xs text-brand-muted mb-2" data-testid="mk-picked-refs-summary">
              บัญชีปัจจุบัน: {pickedRefs.length > 0 ? pickedRefs.map((r) => r.name).join(', ') : 'ยังไม่จิ้ม — ไม่ระบุบัญชีเมนู (ใช้เฉพาะเมนูที่ระบุ/ในรูปต้นแบบ)'}
            </p>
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
                    onClick={() => pickMenuAsReference(p)}
                    disabled={noImage || full}
                    data-testid={`mk-studio-pick-${p.id}`}
                    title={noImage ? `"${p.name}" ยังไม่มีรูปในระบบ` : inSet ? `"${p.name}" อยู่ในบัญชีแล้ว — แตะอีกครั้งเพื่อเอาออก` : `เพิ่มรูป "${p.name}" ในบัญชีเมนูประกอบ`}
                  >
                    {p.image_url
                      ? <img src={p.image_url} alt={p.name} className="w-8 h-8 object-cover rounded mr-1 inline-block" />
                      : <span className="mr-1 opacity-50">🚫</span>}
                    {inSet ? '✓ ' : ''}{p.name.slice(0, 12)}
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <p className="text-xs text-brand-muted">ยังไม่มีเมนูในแคตตาล็อก — เลือกไฟล์รูปจากเครื่องด้านล่างเป็นต้นแบบได้เลย</p>
        )}
        <div className="flex flex-wrap gap-2 mt-2">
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
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3" data-testid="mk-images-strip">
            <p className="w-full text-xs text-brand-muted font-medium">ชุดภาพปัจจุบัน {images.length}/{MAX_POST_IMAGES} รูป (ชุดนี้ใช้กับโพสต์ · ต้นแบบการเจนเลือกเองด้านบน)</p>
            {images.map((u, i) => (
              <span key={u} className="relative inline-block">
                <img src={u} alt="ภาพในชุด" className="w-24 h-24 object-cover rounded-lg border border-brand-border" />
                <button
                  type="button"
                  aria-label="ลบรูปนี้"
                  title="ลบรูปนี้ — ออกจากชุดภาพ + ลบไฟล์จริงจากคลัง (เฉพาะไฟล์ของเรา · รูปเมนูแคตตาล็อกจะไม่ถูกลบ)"
                  data-testid={`mk-img-del-${i}`}
                  onClick={() => void handleRemoveImage(u)}
                  className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-brand-primary text-white text-xs leading-none btn p-0"
                >✕</button>
              </span>
            ))}
            {props.showGenOnlyWarning && images.some(isGenImage) && images.length > 1 && (
              <p className="w-full text-xs text-brand-accent" data-testid="mk-images-gen-only">มีภาพเจนในชุด — ตอนสร้างโพสต์จะใช้ภาพเจน 1 รูปเท่านั้น (รูปต้นแบบ/รูปอื่นจะไม่ถูกแนบคู่กัน)</p>
            )}
          </div>
        )}
        {/* R246: ต้นแบบที่ใช้เจนจริง = ที่แอดมินเลือกเอง (ไม่ดึงภาพเจนเก่าในชุดภาพอัตโนมัติ) */}
        <div className="mt-3 rounded-xl border border-brand-border p-3 text-xs" data-testid="mk-gen-refs-summary">
          <p className="font-medium text-brand-fg">
            ต้นแบบที่จะใช้เจนครั้งนี้:{' '}
            {pickedRefs.length > 0
              ? `เมนูที่จิ้ม ${pickedRefs.length} รายการ (${pickedRefs.map((r) => r.name).join(', ')})`
              : fileRefs.length > 0
                ? `ไฟล์ที่อัปโหลดเอง ${fileRefs.length} ไฟล์`
                : usePostImagesAsRef && images.length > 0
                  ? `ภาพในชุดภาพ ${images.length} รูป (ติ๊กยอมใช้แล้ว)`
                  : 'ไม่มี — เจนจากข้อความตามโจทย์ในขั้น ③'}
          </p>
          <label className="mt-2 flex items-start gap-1 text-brand-muted" data-testid="mk-use-post-images-wrap">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={usePostImagesAsRef}
              onChange={(e) => setUsePostImagesAsRef(e.target.checked)}
              data-testid="mk-use-post-images-ref"
            />
            <span>ใช้ภาพในชุดภาพเป็นต้นแบบประกอบด้วย (ค่าเริ่มต้น: ไม่ใช้ — กันภาพเจนเก่าที่มีลายน้ำถูกใช้เป็นต้นแบบจนภาพเพี้ยน)</span>
          </label>
          {pickedRefs.length === 0 && (
            <p className="mt-2 text-brand-muted" data-testid="mk-menu-account-empty-hint">
              💡 ยังไม่ได้จิ้มเมนู — ระบบจะ<b>ไม่</b>ใส่รายชื่อเมนูทั้งร้านลงพรอมป์ (กันโมเดลเลือกเมนูมั่วจนภาพไม่ตรงคำสั่ง) · จิ้มเมนูที่จะให้ปรากฏในภาพได้สูงสุด {MAX_POST_IMAGES} รายการ
            </p>
          )}
        </div>
        {(effectiveKind === 'studio' || effectiveKind === 'menu') && (
          <label className="text-sm block mt-3" data-testid="mk-studio-refmode">
            บทบาทรูปต้นแบบ (ต้นแบบที่เลือกเองด้านบน)
            <select className="input w-full mt-1" value={genRefMode} onChange={(e) => setGenRefMode(e.target.value as typeof genRefMode)} data-testid="mk-studio-refmode-input">
              <option value="auto">อัตโนมัติ (มีแพกเกจในขั้น ③ = ใช้วัตถุดิบจากรูปต้นแบบ · ไม่มี = สไตล์/มุมกล้อง)</option>
              <option value="ingredients">ใช้วัตถุดิบจากรูปต้นแบบ (คงวัตถุดิบ เปลี่ยนแพกเกจ)</option>
              <option value="style">ต้นแบบสไตล์/มุมกล้องเท่านั้น (ไม่คงสินค้าเดิม)</option>
            </select>
            <span className="block text-xs text-brand-muted mt-1">ingredients = เอาวัตถุดิบ/ลักษณะอาหารจากรูปต้นแบบ มาใส่แพกเกจที่ระบุในขั้น ③ · style = ใช้รูปต้นแบบเป็นสไตล์/มุมกล้องเท่านั้น</span>
          </label>
        )}
        {genRefMode !== 'style' && (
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
        )}
      </section>

      {/* ===== ขั้น ③ รายละเอียดเฉพาะประเภท ===== */}
      <section data-testid="mk-step-3-details" className="mb-4">
        <h3 className="font-semibold text-brand-accent mb-2 text-sm">③ รายละเอียดของภาพนี้</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-sm">ชื่อสินค้า/หัวข้อ (โจทย์หลัก)
            <input className="input w-full mt-1" value={genSubject} onChange={(e) => setGenSubject(e.target.value)} placeholder="เช่น บิงซูมะม่วง — เลือกเมนูในขั้น ② จะเติมให้" data-testid="mk-gen-subject" />
          </label>
          <label className="text-sm">เพิ่มเติม (ไม่บังคับ)
            <input className="input w-full mt-1" value={genNote} onChange={(e) => setGenNote(e.target.value)} placeholder="เช่น โทนเหลืองทอง" />
          </label>
        </div>
        {effectiveKind === 'studio' && (
          <label className="text-sm block mt-3" data-testid="mk-studio-extra-prompt">
            รายละเอียดเพิ่มเติมของภาพนี้ (เฉพาะภาพสตูดิโอตัดพื้นหลัง)
            <textarea
              className="input w-full mt-1"
              rows={3}
              value={genExtra}
              onChange={(e) => setGenExtra(e.target.value)}
              placeholder="เช่น ให้เห็นไอร้อน เพิ่มผักสลัดแต่งจาน"
              data-testid="mk-studio-extra-input"
            />
            <span className="block text-xs text-brand-muted mt-1">พื้นหลังของภาพต้นแบบจะถูกตัดออกเป็นโปร่งใสให้ (โหมดนี้ไม่ได้ล็อกมุมกล้อง) · ระบบจับคู่หมวดอาหาร/ภาชนะมาตรฐาน/texture จากชื่อเมนูให้อัตโนมัติ — ดูข้อความจริงในพรีวิวพรอมป์ขั้น ⑤</span>
          </label>
        )}
        {target.isMarketing && campaignKey === 'promotion' && (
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
              <input className="input w-full mt-1" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} placeholder="เช่น BMB20" data-testid="mk-promo-code" />
            </label>
            <label className="text-sm block">
              ข้อความปุ่ม CTA (ถ้ามี)
              <input className="input w-full mt-1" value={promoCTA} onChange={(e) => setPromoCTA(e.target.value)} placeholder="เช่น สั่งเลย" data-testid="mk-promo-cta" />
            </label>
            <label className="text-sm block">
              เริ่มต้น (วันที่)
              <input className="input w-full mt-1" type="date" value={promoStartDate} onChange={(e) => setPromoStartDate(e.target.value)} data-testid="mk-promo-start" />
            </label>
            <label className="text-sm block">
              สิ้นสุด (วันที่)
              <input className="input w-full mt-1" type="date" value={promoEndDate} onChange={(e) => setPromoEndDate(e.target.value)} data-testid="mk-promo-end" />
            </label>
          </div>
        )}
        {target.isMarketing && campaignKey === 'festival' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3" data-testid="mk-festival-fields">
            <label className="text-sm block">
              ชื่อเทศกาล/กิจกรรม
              <input className="input w-full mt-1" value={festivalName} onChange={(e) => setFestivalName(e.target.value)} placeholder="เช่น สงกรานต์ 2569" data-testid="mk-festival-name" />
            </label>
            <label className="text-sm block">
              วันที่จัด
              <input className="input w-full mt-1" type="date" value={festivalDate} onChange={(e) => setFestivalDate(e.target.value)} data-testid="mk-festival-date" />
            </label>
            <label className="text-sm block sm:col-span-2">
              ธีม/บรรยากาศ
              <input className="input w-full mt-1" value={festivalTheme} onChange={(e) => setFestivalTheme(e.target.value)} placeholder="เช่น สนุก สดใส น้ำพุ" data-testid="mk-festival-theme" />
            </label>
          </div>
        )}
        {target.isMarketing && campaignKey === 'web' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3" data-testid="mk-floating-fields">
            <label className="text-sm block">
              จะใช้ภาพนี้ที่ไหน (บอก AI ให้จัดภาพ — ยังไม่เปิดใช้ตำแหน่งนี้)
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
              <span className="block text-xs text-brand-muted mt-1" data-testid="mk-floating-placement-help">{placementHelp[floatingPlacement] ?? ''}</span>
              {(floatingPlacement === 'home_banner' || floatingPlacement === 'floating_ad') && props.onGoFloatingAd && (
                <button type="button" className="btn btn-outline btn-sm mt-1" onClick={props.onGoFloatingAd} data-testid="mk-go-floating-ad">ไปเปิดใช้โฆษณาลอยจริง →</button>
              )}
            </label>
            <label className="text-sm block">
              ข้อความ CTA
              <input className="input w-full mt-1" value={floatingCTA} onChange={(e) => setFloatingCTA(e.target.value)} placeholder="เช่น ดูเมนูเลย" data-testid="mk-floating-cta" />
            </label>
            <label className="text-sm block sm:col-span-2">
              URL ปลายทาง
              <input className="input w-full mt-1" value={floatingDestUrl} onChange={(e) => setFloatingDestUrl(e.target.value)} placeholder="เช่น /menu?promo=songkran" data-testid="mk-floating-dest" />
            </label>
          </div>
        )}
        {effectiveKind === 'studio' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3" data-testid="mk-studio-package-size">
            <label className="text-sm block">
              แพกเกจ/ภาชนะ (กำหนดเอง — ว่างได้)
              <input className="input w-full mt-1" value={genPackage} onChange={(e) => setGenPackage(e.target.value)} placeholder="เช่น กล่องพลาสติก PP ฝาปิดสีดำ / ถุงซิป / ถาด" data-testid="mk-studio-package-input" />
            </label>
            <label className="text-sm block">
              ขนาดที่บรรจุ (กำหนดเอง — ว่างได้)
              <input className="input w-full mt-1" value={genSize} onChange={(e) => setGenSize(e.target.value)} placeholder="เช่น 500 กรัม / 6 ชิ้น / 1 ที่" data-testid="mk-studio-size-input" />
            </label>
            <span className="block text-xs text-brand-muted sm:col-span-2">แพกเกจ = ภาชนะที่อยากให้อาหารอยู่ในภาพ (เฉพาะโหมดภาพอาหาร) · ถ้าติ๊กบทบาทต้นแบบเป็นอัตโนมัติแล้วกรอกแพกเกจ ระบบจะคงวัตถุดิบจากรูปต้นแบบแล้วเปลี่ยนเป็นแพกเกจนี้ให้ · เว้นว่าง = ไม่ระบุ</span>
          </div>
        )}
      </section>

      {/* ===== ขั้น ④ ฉากและภาพ ===== */}
      <section data-testid="mk-step-4-scene" className="mb-4">
        <h3 className="font-semibold text-brand-accent mb-2 text-sm">④ ฉากและขนาดภาพ</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" data-testid="mk-scene-fields">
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
          <label className="text-sm block">สัดส่วนภาพ (ขนาดไฟล์จริง)
            <select className="input w-full mt-1" value={genAspect} onChange={(e) => setGenAspect(e.target.value as typeof genAspect)} data-testid="mk-aspect">
              <option value="auto">อัตโนมัติตามประเภท ({autoAspect} = {ASPECT_SIZE_PX[autoAspect]}px)</option>
              <option value="1:1">1:1 สแควร์ ({ASPECT_SIZE_PX['1:1']}px)</option>
              <option value="4:5">4:5 (Facebook feed) ({ASPECT_SIZE_PX['4:5']}px)</option>
              <option value="4:3">4:3 ({ASPECT_SIZE_PX['4:3']}px)</option>
              <option value="9:16">9:16 (สตอรี่/แนวตั้ง) ({ASPECT_SIZE_PX['9:16']}px)</option>
            </select>
            {effectiveKind === 'studio' && (
              <span className="block text-xs text-brand-muted mt-1" data-testid="mk-studio-size-note">โหมดตัดพื้นหลัง: ไฟล์สุดท้ายเป็น 1024×1024 พื้นโปร่งใสเสมอ (สัดส่วนด้านบนไม่มีผลกับไฟล์ของโหมดนี้)</span>
            )}
          </label>
          <label className="text-sm block">มุมลายน้ำ
            <select className="input w-full mt-1" value={wmPosition} onChange={(e) => setWmPosition(e.target.value as typeof wmPosition)} data-testid="mk-wm-position">
              <option value="bottom-right">ล่างขวา (ค่าเริ่มต้น)</option>
              <option value="bottom-left">ล่างซ้าย</option>
              <option value="top-left">บนซ้าย</option>
              <option value="top-right">บนขวา</option>
            </select>
          </label>
          <label className="text-sm block">สไตล์ภาพ
            <select className="input w-full mt-1" value={genStyle} onChange={(e) => setGenStyle(e.target.value as typeof genStyle)}>
              <option value="realistic">ถ่ายสมจริง</option>
              <option value="illustration">ภาพประกอบ</option>
              <option value="poster">กราฟิกป้าย</option>
            </select>
          </label>
          <label className="text-sm block">มาสคอตลายน้ำ
            <select className="input w-full mt-1" value={wmMascot} onChange={(e) => changeWmMascot(e.target.value)} data-testid="mk-wm-mascot">
              {WM_MASCOTS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
            <span className="block text-xs text-brand-muted mt-1">เลือก "ไม่ใช้มาสคอต" = ไม่มีลายน้ำทั้งโลโก้และมาสคอต</span>
          </label>
          <label className="text-sm block">ขนาดมาสคอตลายน้ำ
            <select className="input w-full mt-1" value={wmMascotSize} onChange={(e) => changeWmMascotSize(e.target.value as WatermarkMascotSize)} data-testid="mk-wm-mascot-size">
              {WM_MASCOT_SIZES.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
            <span className="block text-xs text-brand-muted mt-1">ขนาดคิดจากขนาดภาพจริง (สัดส่วนด้านสั้น) — เล็ก 16% · กลาง 24% · ใหญ่ 32%</span>
          </label>
          <label className="text-sm block">ห้ามมีในภาพ
            <input className="input w-full mt-1" value={avoidText} onChange={(e) => setAvoidText(e.target.value)} placeholder="เว้นว่าง = ไม่สั่ง" data-testid="mk-avoid-text" />
          </label>
        </div>
        {target.isMarketing && (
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
      </section>

      {/* ===== ขั้น ⑤ พรอมป์ที่จะส่ง (ล็อกให้ตรวจ) ===== */}
      <section data-testid="mk-step-5-prompt" className="mb-4">
        <h3 className="font-semibold text-brand-accent mb-2 text-sm">⑤ พรอมป์ที่จะส่ง — ตรวจก่อนกดสร้าง</h3>
        <p className="text-xs text-brand-muted mb-2">ระบบประกอบพรอมป์จากขั้น ①–④ แล้วล็อกข้อความนี้ให้ตรวจ ส่วนที่เว้นว่างจะไม่ถูกใส่เข้าไป (ไม่สั่ง = ไม่สร้างส่วนนั้น) · กดปุ่มนี้เพื่อดูข้อความจริงที่จะส่งให้โมเดล</p>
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
        )}
        <div className="mt-3" data-testid="mk-prompt-editor">
          <label className="text-sm block">
            <input type="checkbox" className="mr-1" checked={promptEditorOpen} onChange={(e) => { const open = e.target.checked; setPromptEditorOpen(open); if (open) setPromptDraft(generatePromptPreview(buildGenRequest()).fullPrompt) }} data-testid="mk-prompt-edit-toggle" />
            แก้พรอมป์เอง (ขั้นสูง — ข้อความที่แก้จะถูกส่งตรงแทนทั้งหมด)
          </label>
          {promptEditorOpen && (
            <>
              <textarea className="input w-full mt-1" rows={6} value={promptDraft} onChange={(e) => setPromptDraft(e.target.value)} data-testid="mk-prompt-edit-input" />
              <button type="button" className="btn btn-secondary btn-sm mt-1" onClick={() => setPromptDraft(generatePromptPreview(buildGenRequest()).fullPrompt)}>คืนค่าเริ่มต้น</button>
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2 mt-3">
          <button className="btn btn-primary" disabled={genBusy} onClick={() => void handleGenerateImage()} data-testid="mk-generate-image">
            {genBusy ? '⏳ กำลังสร้าง…' : '✨ สร้างภาพ'}
          </button>
        </div>
        <p className="text-xs text-brand-muted mt-2">เจนได้แม้ไม่มีภาพตัวอย่าง (ใช้โจทย์ในขั้น ③) · ทุกภาพถูกประกบลายน้ำแบรนด์อัตโนมัติ (ยกเว้นเลือกไม่ใช้มาสคอต)</p>
      </section>

      {/* ===== ผลเจน + อัลบั้ม ===== */}
      {genStatus.phase !== 'idle' && (
        <div
          className={`mt-3 rounded-xl border p-3 text-sm ${genStatus.phase === 'fail' ? 'border-red-400 bg-red-50 text-red-700' : genStatus.phase === 'ok' ? 'border-green-400 bg-green-50 text-green-700' : 'border-brand-border bg-brand-surface'}`}
          data-testid="mk-gen-status"
          role="status"
        >
          {genStatus.phase === 'running' && (
            <span>⏳ <b>{genStatus.step ? 'กำลังประมวลผลภาพ…' : 'กำลังสร้างภาพ…'}</b>{genStatus.step ? ` — ${genStatus.step}` : ' (วนโมเดลตามลำดับ — อาจใช้ 10–40 วินาที)'} · โจทย์: {genSubject.trim() || titleFallback.trim() || '—'} · ภาพอ้างอิง: {images.length ? 'มี (ภาพล่าสุดในชุด)' : 'ไม่มี'}</span>
          )}
          {genStatus.phase === 'ok' && (
            <span>✅ <b>สร้างสำเร็จ</b>{genStatus.model ? ` · โมเดล ${genStatus.model}` : ''} — บันทึกอัลบั้มตามหมวด + ไม่แนบเข้าชุดอัตโนมัติ{genStatus.qa && genStatus.qa.w ? ` · ขนาด ${genStatus.qa.w}×${genStatus.qa.h}px` : ''}{genStatus.bgRemoved ? ' · ลบพื้นหลัง+จัดกรอบ 1024 เรียบร้อย' : (genStatus.fallback === 'manual' ? ' · ยังไม่ลบพื้นหลัง (BEN2 ไม่พร้อม) — ตัดเองได้จากอัลบั้ม' : '')}</span>
          )}
          {genStatus.phase === 'ok' && genStatus.qa && !genStatus.qa.ok && (
            <span className="block mt-1 text-amber-700" data-testid="mk-gen-qa-warn">⚠️ {genStatus.qa.warn} — <b>ระบบไม่เลือกใช้แทนให้อัตโนมัติ</b> ตรวจภาพก่อน แล้วกด "ใช้" เองถ้าผ่าน</span>
          )}
          {genStatus.phase === 'ok' && genStatus.referenceIgnored && (
            <span className="block mt-2 rounded-lg border border-red-400 bg-red-50 text-red-700 p-2" data-testid="mk-gen-ref-ignored">
              🚨 <b>โมเดลไม่ได้ใช้รูปอ้างอิงที่แนบ</b> — ภาพนี้เจนจากข้อความเท่านั้น อาจไม่ตรงเมนูจริง/แพกเกจ
              <span className="block mt-1">แนะนำ: ตรวจภาพก่อนกด "ใช้" · กดสร้างใหม่ หรือเปลี่ยนประเภทเป็นภาพอาหาร/เมนู (ใช้รูปต้นแบบได้เสถียรกว่า)</span>
              {genStatus.refPrepared?.length ? (
                <span className="block mt-1 text-xs" data-testid="mk-gen-ref-prepared">รูปที่ส่งจริง: {genStatus.refPrepared.join(', ')}</span>
              ) : null}
              {genStatus.attempts?.length ? (
                <span className="block mt-1 text-xs break-words" data-testid="mk-gen-attempts">เหตุแต่ละทาง: {genStatus.attempts.join(' · ')}</span>
              ) : null}
            </span>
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
            <b>พรีวิวผลลัพธ์ล่าสุด</b> — อยู่ในอัลบั้มหมวดนี้แล้ว กด "ใช้" ที่อัลบั้มด้านล่างเพื่อใส่เข้าชุดภาพ<br />
            <a href={genStatus.url} target="_blank" rel="noreferrer" className="underline">เปิดไฟล์เต็ม</a>
          </div>
        </div>
      )}
      <div className="mt-3" data-testid="mk-ai-album">
        <p className="text-xs font-semibold text-brand-accent mb-1">🗂️ อัลบั้มภาพที่ AI สร้าง (<code>bmb-images/ai-generated/&lt;หมวด&gt;/</code>) — เลือกหมวด แล้วกดปุ่มบนรูปได้เอง</p>
        <div className="flex flex-wrap gap-1 mb-2" data-testid="mk-ai-album-tabs">
          {AI_ALBUM_TABS.map(({ key: k, label }) => (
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
        {albumLoading ? <p className="text-xs text-brand-muted">กำลังโหลดอัลบั้ม…</p> : visibleAiAlbum.length === 0 ? (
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
                    <img src={a.url} alt="ภาพที่ AI สร้าง" className="w-full h-20 object-cover" />
                    {a.disabled && (
                      <div className="absolute inset-0 bg-black/20 flex items-center justify-center pointer-events-none">
                        <span className="text-white text-[10px] font-bold bg-black/60 px-1 rounded">ไม่ผ่านเงื่อนไข</span>
                      </div>
                    )}
                    {isSelected && albumPickMode === 'toggle' && (
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center pointer-events-none">
                        <span className="text-white text-xl font-bold">✓</span>
                      </div>
                    )}
                  </div>
                  <div className="flex text-[9px] leading-none">
                    <button
                      type="button"
                      className={`flex-1 py-1 ${isSelected && albumPickMode === 'toggle' ? 'bg-green-600' : 'bg-brand-primary'} text-white`}
                      onClick={() => pickAiImage(a.url)}
                      data-testid={`mk-ai-pick-${a.name}`}
                      title={isSelected && albumPickMode === 'toggle' ? 'เลิกเลือกรูปนี้' : 'เลือกรูปนี้เข้าชุดภาพโพสต์'}
                      disabled={a.disabled || (albumPickMode === 'toggle' && !isSelected && images.length >= MAX_POST_IMAGES)}
                    >
                      {isSelected && albumPickMode === 'toggle' ? 'เลิก' : 'ใช้'}
                    </button>
                    {props.onCreateFromImage && (
                      <button
                        type="button"
                        className="flex-1 bg-green-600 text-white py-1"
                        onClick={() => props.onCreateFromImage?.(a.url)}
                        data-testid={`mk-ai-create-${a.name}`}
                        title="สร้างโพสต์/โปรโมชั่น/แบนเนอร์จากภาพนี้ + ส่งตรวจ CNT-01 (ใช้ข้อมูลฟอร์มทั้งหมดที่กรอก)"
                      >สร้างและส่งตรวจ</button>
                    )}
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
                  {(a.kind === 'promo' || a.kind === 'festival' || a.kind === 'web') && !a.disabled && (
                    <button
                      type="button"
                      className={`w-full text-[9px] py-1 ${isFloatingCard(a) ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-700'}`}
                      onClick={() => void toggleFloatingAd(a)}
                      data-testid={`mk-ai-floatad-${a.name}`}
                      title="เพิ่ม/นำออกจากการ์ดโฆษณาลอยจริง (floating_ad_config.items) — จัดลำดับต่อที่แท็บ 🪧 โฆษณาลอย"
                    >{isFloatingCard(a) ? '✓ อยู่บนการ์ดโฆษณาลอย' : '📌 เพิ่มเป็นการ์ดโฆษณาลอย'}</button>
                  )}
                </div>
              )
            })}
          </div>
        )}
        {album.hasMore && (
          <div className="mt-2">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={album.loadingMore}
              onClick={() => void album.loadMore()}
              data-testid="mk-ai-album-more"
            >
              {album.loadingMore ? '⏳ กำลังโหลด…' : '⬇️ โหลดภาพเพิ่ม'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
