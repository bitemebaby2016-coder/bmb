// ============================================
// Bite Me Baby — ImageStudioPanel (R200: รวม UI เจนภาพ 2 สำเนาเป็นตัวเดียว)
// เดิม: AdminMarketing (แท็บ 🎨 สร้างภาพ) และ ContentTab มีฟอร์มเจนภาพซ้ำกันคนละชุด
// ใหม่: คอมโพเนนต์เดียวใช้ทั้ง 2 หน้า เรียงขั้น ①→⑤ ในหน้าเดียว:
//   ① ประเภทภาพ · ② ต้นแบบจากเมนู/ไฟล์เครื่อง · ③ รายละเอียดเฉพาะประเภท
//   ④ ฉาก/สัดส่วน/ข้อความ/ลายน้ำ · ⑤ พรีวิวพรอมป์ (ล็อกให้ตรวจ) + ปุ่มเจน
// engine ไม่เปลี่ยน: invokeImageGeneration/generatePromptPreview ใต้ unifiedImageGeneration เท่านั้น
// ============================================
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { supabase } from '@/lib/supabase'
import { showToast } from '@/components/ui/ToastContainer'
import { flashTo } from '@/lib/uiFlash'
import { compressToWebLimits, POST_IMAGE_MAX_SIDE, POST_IMAGE_MAX_BYTES } from '@/lib/bmbAdminApi_media'
import { setBusinessSetting } from '@/lib/bmbAdminApi_settings'
import { shouldAutoExtract } from '@/lib/imageIngredients'
import { useReferenceIngredients } from '@/hooks/useReferenceIngredients'
import { WM_MASCOTS, WM_MASCOT_SIZES, AI_ALBUM_KINDS, type GenQa, type WatermarkMascotSize } from '@/lib/aiImageStudio'
import {
  invokeImageGeneration,
  generatePromptPreview,
  resolveKind,
  hasPromoDetail,
  ASPECT_SIZE_PX,
  PURPOSE_DEFAULT_ASPECT,
  PURPOSE_DESCRIPTIONS,
  type GenerationRequest,
  type CreativePurpose,
  type PromptComponents,
  type AspectRatio,
  type WatermarkPosition,
  type FoodMode,
} from '@/lib/unifiedImageGeneration'
import { buildHeadingGroups } from '@/lib/catalogStructure'
import type { Product, ProductCategory } from '@/types'

/** ชุดภาพโพสต์สูงสุด (เดิม AdminMarketing MAX_POST_IMAGES — ย้ายมาแหล่งเดียวที่ panel นี้) */
export const MAX_POST_IMAGES = 5

type AiAlbumItem = { name: string; url: string; path: string; kind: string; disabled: boolean; created_at?: string | null }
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

const PURPOSE_CARDS: Array<{ key: string; label: string; desc: string }> = [
  { key: 'food_photo:photo', label: '🍽️ ภาพอาหาร/เมนู — ภาพถ่าย', desc: 'สแควร์ 1:1 (1024×1024) สำหรับแคตตาล็อก/Facebook · ได้ภาพ+ลายน้ำ' },
  { key: 'food_photo:cutout', label: '✂️ ภาพอาหาร/เมนู — สตูดิโอตัดพื้นหลัง', desc: '1024×1024 พื้นโปร่งใส — ระบบลบพื้นหลัง+จัดกรอบให้ (ไดคัท)' },
  { key: 'promotion_campaign', label: '🎁 ภาพโปรโมชั่น/แคมเปญ', desc: '4:5 (1024×1280) เหมาะ Facebook feed · ต้องกรอกเงื่อนไข/โค้ดโปรจริง' },
  { key: 'festival_event', label: '🎪 ภาพเทศกาล/กิจกรรม', desc: '4:5 (1024×1280) เหมาะ Facebook feed' },
  { key: 'web_floating_creative', label: '🌐 ภาพสำหรับเว็บ/โฆษณาลอย', desc: '4:5 (1024×1280) เป็นไฟล์ตั้งต้น — เปิดใช้จริงที่ Floating Ad อีกขั้น' },
]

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
  // Creative Purpose (R184: ยุบภาพอาหารเป็น purpose เดียว + โหมดพื้นหลัง, จำข้ามหน้า/ข้ามรอบโหลด)
  const [genPurpose, setGenPurpose] = useState<CreativePurpose>(() => {
    try {
      const saved = localStorage.getItem('bmb:gen-purpose') as CreativePurpose | null
      const valid: CreativePurpose[] = ['food_photo', 'promotion_campaign', 'festival_event', 'web_floating_creative', 'menu_product_studio', 'food_marketing_creative']
      return saved && valid.includes(saved) ? saved : 'promotion_campaign'
    } catch { return 'promotion_campaign' }
  })
  function changeGenPurpose(v: CreativePurpose, mode?: FoodMode) {
    setGenPurpose(v)
    if (mode) setFoodMode(mode)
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
  // R226: บัญชีเมนูประกอบที่จิ้มในขั้น ② (id + ชื่อ + url) — สูงสุด 5 รายการ · ว่าง = ใช้แคตตาล็อกสดทั้งหมด
  const [pickedRefs, setPickedRefs] = useState<Array<{ id: string; name: string; url: string }>>([])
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

  const effectiveKind = resolveKind(genPurpose, foodMode)
  const refImageUrl = images.length > 0 ? images[images.length - 1] : undefined
  const refIng = useReferenceIngredients({
    imageUrl: refImageUrl,
    menuName: genSubject.trim() || titleFallback.trim() || 'เมนูแนะนำ',
    enabled: shouldAutoExtract(effectiveKind, genRefMode, refImageUrl),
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

  // ==== อัลบั้มภาพ AI (แยกหมวด ai-generated/<kind>/ + ปิดใช้งาน = _disabled/) ====
  const [aiAlbum, setAiAlbum] = useState<AiAlbumItem[]>([])
  const [aiAlbumTab, setAiAlbumTab] = useState<'all' | 'menu' | 'studio' | 'promo' | 'festival' | 'disabled' | 'legacy'>('all')
  const [albumLoading, setAlbumLoading] = useState(false)
      const loadAiAlbum = useCallback(async () => {
    setAlbumLoading(true)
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
            // R202: เก็บ created_at จากรายการเพื่อใช้เรียงลำดับข้ามประเภท
            const item: AiAlbumItem = {
              name: f.name,
              path: `${dir}/${f.name}`,
              kind,
              disabled,
              url: s.getPublicUrl(`${dir}/${f.name}`).data.publicUrl,
              created_at: f.created_at,
            }
            out.push(item)
          }
        }
      }
      // R202: เรียงภาพทั้งหมดตามวันที่เจนล่าสุด (รวมทุก kind)
      out.sort((a, b) => {
        const aDate = new Date(a.created_at ?? 0).getTime()
        const bDate = new Date(b.created_at ?? 0).getTime()
        return bDate - aDate
      })
      const { data: root } = await s.list('ai-generated', { limit: 60, sortBy: { column: 'created_at', order: 'desc' } })
      for (const f of root || []) {
        if (!f.name || f.name.startsWith('.') || f.id == null) continue
        const p = `ai-generated/${f.name}`
        out.push({ name: f.name, path: p, kind: 'legacy', disabled: false, url: s.getPublicUrl(p).data.publicUrl, created_at: f.created_at })
      }
      // รี-sort ทั้งชุดหลังจากเพิ่มรูปlegacy เข้าไป
      out.sort((a, b) => {
        const aDate = new Date(a.created_at ?? 0).getTime()
        const bDate = new Date(b.created_at ?? 0).getTime()
        return bDate - aDate
      })
      setAiAlbum(out)
    } catch { /* เงียบ — list ไม่ได้ = โชว์ข้อความว่ายังไม่มีภาพ */ }
    finally { setAlbumLoading(false) }
  }, [])
  useEffect(() => { void loadAiAlbum() }, [loadAiAlbum])
  const visibleAiAlbum = aiAlbum.filter((a) => (aiAlbumTab === 'all' ? !a.disabled : aiAlbumTab === 'disabled' ? a.disabled : aiAlbumTab === 'legacy' ? a.kind === 'legacy' : a.kind === aiAlbumTab))

  // ภาพโฆษณาลอยจากอัลบั้ม (legacy key floating_ad_image — canonical จริงคือ FloatingAdTab config.items)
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
        uploaded++
      }
      if (uploaded > 0) {
        showToast(`อัปโหลด ${uploaded} ไฟล์ + ย่ออัตโนมัติ (ยาวสุด ${POST_IMAGE_MAX_SIDE}px / ≤${POST_IMAGE_MAX_BYTES / 1024}KB) เข้าชุดภาพของโพสต์แล้ว`, 'success')
        flashTo('mk-images-strip')
      }
    } catch (err) {
      showToast('อัปโหลดรูปไม่สำเร็จ: ' + String((err as Error)?.message || err).slice(0, 120), 'error')
    } finally {
      setBrowseBusy(false)
    }
  }

  /** R226: บัญชีเมนูที่อนุญาต — จิ้มแล้วใช้ชุดที่จิ้ม (≤5) / ไม่จิ้มเลยใช้ชื่อเมนูจริงจากแคตตาล็อกปัจจุบันทั้งหมด */
  function allowedMenuNamesNow(): string[] {
    if (pickedRefs.length > 0) return pickedRefs.map((r) => r.name)
    return [...new Set(catalog.map((p) => (p.name || '').trim()).filter(Boolean))]
  }

  function buildGenRequest(): GenerationRequest {
    return {
      purpose: genPurpose,
      foodMode,
      subject: genSubject.trim() || titleFallback.trim(),
      customNote: genNote.trim(),
      customExtra: genExtra.trim(),
      referenceImageUrl: catalogRefUrl || (images.length > 0 ? images[images.length - 1] : undefined),
      // R226: รูปประกอบทุกใบที่จิ้ม (≤5) — studio/menu ใช้ใบหลักตามเดิมใน prompt ฝั่งอาหาร
      referenceImageUrls: pickedRefs.length > 0 ? pickedRefs.map((r) => r.url) : (images.length > 0 ? images : undefined),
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
      menuName: genSubject.trim() || titleFallback.trim(),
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

    const reference = images.length > 0 ? images[images.length - 1] : undefined
    if ((effectiveKind === 'menu' || effectiveKind === 'studio') && !reference && !catalogRefUrl) {
      showToast('ยังไม่มีรูปเมนูตัวอย่างในชุดภาพ — เลือกเมนูต้นแบบในขั้น ② หรือเลือกไฟล์จากเครื่อง (ไม่แนบก็เจนจากโจทย์ข้อความได้)', 'info')
    }

    const request: GenerationRequest = { ...buildGenRequest(), customPrompt: promptEditorOpen && promptDraft.trim() ? promptDraft : undefined }
    // guard โปร (service ตรวจซ้ำอีกชั้น): ห้าม AI แต่งเงื่อนไข/ส่วนลดเอง — บอกชัดก่อนยิงโมเดล
    if (effectiveKind === 'promo' && !hasPromoDetail(request)) {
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
    if (catalogRefUrl === url) setCatalogRefUrl('')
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
      if (catalogRefUrl === p.image_url) setCatalogRefUrl('')
      showToast(`เอา "${p.name}" ออกจากบัญชีเมนูประกอบแล้ว`, 'info')
      return
    }
    if (pickedRefs.length >= MAX_POST_IMAGES) {
      showToast(`เลือกเมนูประกอบได้สูงสุด ${MAX_POST_IMAGES} รายการ — เอารายการเดิมออกก่อน`, 'warning')
      return
    }
    addImages([p.image_url])
    setPickedRefs((prev) => [...prev, { id: p.id, name: p.name, url: p.image_url as string }])
    setCatalogRefUrl(p.image_url)
    setGenSubject(p.name)
    setCatalogDesc(p.description || '')
    showToast(`เพิ่ม "${p.name}" ในบัญชีเมนูประกอบ (${pickedRefs.length + 1}/${MAX_POST_IMAGES})`, 'success')
    flashTo('mk-images-strip')
  }

  const autoAspect = PURPOSE_DEFAULT_ASPECT[genPurpose] ?? '1:1'
  const placementHelp: Record<string, string> = {
    home_banner: 'ภาพที่โผล่หน้าแรกคือการ์ดโฆษณาลอย — เปิดใช้จริงที่แท็บรายงาน&ตั้งค่า > โฆษณาลอย (Floating Ad) ช่องนี้แค่บอก AI ให้จัดภาพ',
    floating_ad: 'เปิดใช้จริงที่แท็บรายงาน&ตั้งค่า > โฆษณาลอย (Floating Ad) หรือกด "📌 ตั้งเป็นโฆษณาลอย" ที่อัลบั้มด้านล่าง — ช่องนี้แค่บอก AI ให้จัดภาพ',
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
            const active =
              (c.key === 'food_photo:photo' && ((genPurpose === 'food_photo' && foodMode === 'photo') || genPurpose === 'menu_product_studio')) ||
              (c.key === 'food_photo:cutout' && ((genPurpose === 'food_photo' && foodMode === 'cutout') || genPurpose === 'food_marketing_creative')) ||
              (c.key === 'promotion_campaign' && genPurpose === 'promotion_campaign') ||
              (c.key === 'festival_event' && genPurpose === 'festival_event') ||
              (c.key === 'web_floating_creative' && genPurpose === 'web_floating_creative')
            return (
              <button
                key={c.key}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`mk-purpose-${c.key.replace(':', '-')}`}
                onClick={() => {
                  if (c.key === 'food_photo:photo') changeGenPurpose('food_photo', 'photo')
                  else if (c.key === 'food_photo:cutout') changeGenPurpose('food_photo', 'cutout')
                  else changeGenPurpose(c.key as CreativePurpose)
                }}
                className={`text-left rounded-xl border p-3 text-sm ${active ? 'border-brand-primary bg-brand-primary/10 font-semibold' : 'border-brand-border hover:border-brand-primary'}`}
              >
                <span className="block">{c.label}</span>
                <span className="block text-xs text-brand-muted mt-1 font-normal">{c.desc}</span>
              </button>
            )
          })}
        </div>
        <p className="text-xs text-brand-muted mt-1">{PURPOSE_DESCRIPTIONS[genPurpose]}</p>
        <div className="mt-2 rounded-xl border border-dashed border-brand-border p-3 text-sm flex flex-wrap items-center gap-2" data-testid="mk-go-video">
          <span>🎬 <b>ต้องการวิดีโอแนวตั้ง 9:16 แทน?</b> <span className="text-brand-muted">วิดีโอใช้เครื่องมือคนละชุด (ประกอบจากเทมเพลต/โมเดลวิดีโอ) — ไปสร้างที่ panel วิดีโอเดิม</span></span>
          {props.onGoVideo
            ? <button type="button" className="btn btn-outline btn-sm" onClick={props.onGoVideo} data-testid="mk-go-video-btn">ไปสร้างวิดีโอ →</button>
            : <span className="text-xs text-brand-muted">ไปที่ การตลาดและโปรโมชั่น (/admin/marketing) แท็บ “🚀 โต &amp; วัดผล”</span>}
        </div>
      </section>

      {/* ===== ขั้น ② ต้นแบบ ===== */}
      <section data-testid="mk-step-2-reference" className="mb-4">
        <h3 className="font-semibold text-brand-accent mb-2 text-sm">② ต้นแบบ — ใช้รูปอะไรเป็นตัวอย่าง? (ถ้ามี)</h3>
        {headingGroups.length > 0 ? (
          <div className="rounded-xl border border-brand-border p-3" data-testid="mk-studio-menu-picker">
            <p className="text-sm font-medium mb-1">🍽️ เลือกเมนูประกอบจากเมนูทั้งหมด (สูงสุด {MAX_POST_IMAGES} รายการ)</p>
            <p className="text-xs text-brand-muted mb-2">แตะเมนู = เพิ่มรูปนี้เข้า<b>บัญชีเมนูประกอบ</b>ของภาพที่จะเจน (แตะซ้ำ = เอาออก) · ภาพประกอบหลายเมนูได้เฉพาะเมนูในบัญชีนี้ · <b>ไม่จิ้มเลย = ใช้เมนูจริงในเว็บปัจจุบันทั้งหมดเป็นบัญชี</b> · 🚫 = เมนูยังไม่มีรูป · ✓ = อยู่ในบัญชีแล้ว (เลือก {pickedRefs.length}/{MAX_POST_IMAGES})</p>
            <p className="text-xs text-brand-muted mb-2" data-testid="mk-picked-refs-summary">
              บัญชีปัจจุบัน: {pickedRefs.length > 0 ? pickedRefs.map((r) => r.name).join(', ') : `ยังไม่จิ้ม — ใช้แคตตาล็อกสด ${catalog.length} รายการทั้งหมด`}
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
            <p className="w-full text-xs text-brand-muted font-medium">ชุดภาพปัจจุบัน {images.length}/{MAX_POST_IMAGES} รูป (รูปสุดท้าย = ต้นแบบของการเจนครั้งถัดไป)</p>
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
        {(effectiveKind === 'studio' || effectiveKind === 'menu') && (
          <label className="text-sm block mt-3" data-testid="mk-studio-refmode">
            บทบาทรูปต้นแบบ (รูปสุดท้ายในชุด หรือเมนูที่เพิ่งเลือกในขั้น ②)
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
        {genPurpose === 'festival_event' && (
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
        {genPurpose === 'web_floating_creative' && (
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
    </div>
  )
}
