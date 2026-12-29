// ============================================
// Bite Me Baby — AdminMarketing (Part C · 2026-10-22) — Control Center ของทีมการตลาด
// ============================================
// แท็บเรียงตามลำดับการทำงานจริง:
//   Overview — ตัวเลขจริงจาก marketing_posts · การตลาด & โปรโมชั่น — แผน/แคมเปญ/AI Manager/UTM/CAPI/วิดีโอ/Meta Ads draft + สินค้าขายดี/เมนู/เจนภาพ/สร้างโพสต์
//   ตรวจ & อนุมัติ — คนอนุมัติเท่านั้น · ตั้งเวลาเผยแพร่ — marketing_schedule_post (server บังคับ approval)
//   ตั้งค่ากติกา — marketing_rules · รายงาน — ผลเผยแพร่จริง (provider post id, error, attempts)
// อนุมัติ != ตั้งเวลา != เผยแพร่ — แยกกันชัดเจนทุกชั้น
import { useCallback, useEffect, useMemo, useState } from 'react'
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
import { PromotionsTab } from '@/components/admin/PromotionsTab'
import { getPromotionsAdmin, attachPromotionScope, type PromotionRow } from '@/lib/bmbAdminApi_promotions'
import { ImageStudioPanel, MAX_POST_IMAGES } from '@/components/admin/ImageStudioPanel'
import { MarketingFoundationPanel } from '@/components/admin/MarketingFoundationPanel'
import { MarketingGrowthPanel } from '@/components/admin/MarketingGrowthPanel'
import { VideoStudioPanel } from '@/components/admin/VideoStudioPanel'
import { getProducts, getCategories } from '@/lib/bmbAdminApi_products'
import { generateMarketingPostText, buildMenuContextFromCatalog } from '@/lib/marketingPostText'
import type { Product, ProductCategory } from '@/types'

type Tab = 'overview' | 'marketing_promotion' | 'video' | 'approval_schedule' | 'floating_ad' | 'report_settings'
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
  // R246 (Owner 1A/ทาง 1): วิดีโอมีแท็บของตัวเอง — แยกจาก "โต & วัดผล" (UTM/Pixel/Meta Ads)
  { id: 'video', label: '🎬 วิดีโอ' },
  { id: 'approval_schedule', label: '☑️ อนุมัติ & ตั้งเวลา' },
  // R205 เฟส F: Floating ย้ายจากท้ายแท็บรายงาน&ตั้งค่า มาเป็นหมวดเฉพาะของตัวเอง (Owner อนุมัติ)
  { id: 'floating_ad', label: '🪧 โฆษณาลอย' },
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
  // R205 เฟส F: floating_ad เป็นแท็บตรงใน TABS แล้ว (ไม่ผ่าน LEGACY) — คง mapping ไว้กัน bookmark เก่าพัง
  floating_ad: 'floating_ad',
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

// R200: ค่าคงที่ชุดภาพสูงสุดย้ายไปแหล่งเดียวกับ ImageStudioPanel (re-export กันผู้ใช้เดิมพัง)
export { MAX_POST_IMAGES } from '@/components/admin/ImageStudioPanel'

export function AdminMarketing() {
  const [tab, setTab] = useState<Tab>(() => {
    // C5/Q3: deep-link ?tab= จาก redirect ของหน้าเดิม (bookmark ไม่ตาย)
    const t = new URLSearchParams(window.location.search).get('tab')
    if (TABS.some((x) => x.id === t)) return t as Tab
    return (t && LEGACY_TAB[t]) || 'overview'
  })
  // R200: deep-link ?inner= (เช่น ทางลัดไปแท็บวิดีโอ measurement จาก ContentTab) + bookmark เก่า ?tab=studio → แท็บสร้างภาพ
  const [innerTab, setInnerTab] = useState<MarketingInnerTab>(() => {
    const p = new URLSearchParams(window.location.search)
    const inner = p.get('inner')
    if (inner && MARKETING_INNER_TABS.some((x) => x.id === inner)) return inner as MarketingInnerTab
    return p.get('tab') === 'studio' ? 'image' : 'catalog'
  })
  const [posts, setPosts] = useState<MarketingPostRow[]>([])
  const [approvals, setApprovals] = useState<ContentApprovalRow[]>([])
  const [rules, setRules] = useState<MarketingRules | null>(null)
  const [sellers, setSellers] = useState<Array<{ product_id: string; product_name: string; units: number }>>([])
  // R32 (Owner): Picker เมนู "ทั้งหมด" ใน Planner — แอดมินจิ้มเลือกได้ทั้งพรีออเดอร์และเซมเดย์
  // R79 (เจ้าของ 2026-11-20): Product เต็ม (getProducts) + หัวข้อเมนู (getCategories) — จัดแท็บตามหัวข้อจริง
  const [catalog, setCatalog] = useState<Product[]>([])
  const [menuCategories, setMenuCategories] = useState<ProductCategory[]>([])
  const [loading, setLoading] = useState(true)

  const [title, setTitle] = useState('')
  const [bodyText, setBodyText] = useState('')
  const [contentType, setContentType] = useState<'post' | 'promotion' | 'banner' | 'announcement'>('post')
  const [images, setImages] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  // R141: สถานะ AI เจนข้อความโพสต์ (Studio/Planner) — ปุ่ม "✨ เอไอเจนข้อความโพสต์"
  const [aiPostBusy, setAiPostBusy] = useState(false)
  // R200: state/JSX เจนภาพทั้งหมดย้ายไป ImageStudioPanel (ใช้ร่วมกับ ContentTab) —
  // หน้านี้ถือเฉพาะโจทย์ภาพ 3 ค่าที่ปุ่มเลือกเมนู/สินค้าขายดี และ AI เจนข้อความโพสต์ อ่านร่วมกัน
  const [genSubject, setGenSubject] = useState('')
  const [genNote, setGenNote] = useState('')
  const [genExtra, setGenExtra] = useState('')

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

  // R200: สถานะเจนภาพ/อัลบั้มอยู่ภายใน ImageStudioPanel ทั้งหมด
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

  // R200: กลุ่มหัวข้อสำหรับ picker ต้นแบบคำนวณภายใน ImageStudioPanel (buildHeadingGroups)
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
      // R247: ส่งราคาจริงจากแคตตาล็อกให้ guard R32 — AI แต่งราคาที่ไม่มีจริง = ไม่ใช้ผล (fail-closed)
      const realPrices = catalog.map((p) => Number(p.price)).filter((n) => Number.isFinite(n))
      const r = await generateMarketingPostText({ images, subject, note, menuContext, realPrices })
      if (r.ok) {
        if (r.title) setTitle(r.title)
        if (r.body) setBodyText(r.body)
        const tagNote = r.tags && r.tags.length > 0 ? ` · แฮชแท็ก ${r.tags.length} ตัว` : ''
        showToast(`เอไอเจนข้อความโพสต์แล้ว${tagNote} — แก้ต่อได้ก่อนกด "สร้างโพสต์"`, 'success')
        flashTo('mk-studio-merged')
      } else if (r.reason === 'price_mismatch') {
        showToast('เอไอเจนข้อความไม่สำเร็จ — ข้อความที่ได้มีราคาไม่ตรงกับเมนูจริงในระบบ (ไม่นำมาใช้) ลองใหม่ หรือพิมพ์เองได้', 'error')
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
  const [approvalFilter, setApprovalFilter] = useState<ApprovalFilter>('all')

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
        return null
      default:
        return null
    }
  }

  function shouldShowApproval(approval: ContentApprovalRow): boolean {
    // R203 (Owner): รายการที่ยัง "รออนุมัติ" ต้องเห็นเสมอทุกวัน — เดิมกรองตามวันที่สร้าง
    // ทำให้คิวที่สร้างเมื่อวานถูกซ่อนใต้ตัวกรอง "วันนี้" (ค่าเริ่มต้น) หาไม่เจอบนไลฟ์
    if (approval.status === 'pending') return true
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

  // R200: browse/buildGenRequest/handleGenerateImage ย้ายไป ImageStudioPanel ทั้งชุด

  // R200: จัดการรูปในชุด/อัลบั้มอยู่ใน ImageStudioPanel (รวมกฎกันลบรูปแคตตาล็อกต้นทาง)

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

      {tab === 'video' && <VideoStudioPanel />}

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
            <h2 className="font-bold text-brand-accent mb-2">🍽️ เลือกเมนูเพื่อเริ่มโพสต์ (พรีออเดอร์ + เซมเดย์)</h2>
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
                          showToast('แนบรูปเมนูจริงเข้าชุดภาพโพสต์แล้ว — เขียนโพสต์/เจนภาพต่อที่แท็บ 🎨 สร้างภาพ', 'success')
                        }
                        setTab('marketing_promotion')
                        // R246: ฟอร์มโพสต์มีที่เดียวคือแท็บ 🎨 สร้างภาพ (เดิมมี PostForm ซ้ำ 2 แท็บ)
                        setInnerTab('image')
                        flashTo('mk-studio-merged')
                      }}
                    >
                      {preorder ? '⏳ ' : '⚡ '}{p.name}{p.price != null ? ` ฿${Number(p.price).toFixed(0)}` : ''} <span className="text-brand-muted">{preorder ? '(พรีออเดอร์)' : '(เซมเดย์)'}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          <p className="text-xs text-brand-muted" data-testid="mk-catalog-next-hint">จิ้มเมนูด้านบน = เติมหัวข้อ/เนื้อหา + รูปเข้าชุดภาพ แล้วพาไปแท็บ <b>🎨 สร้างภาพ</b> ที่มีฟอร์มโพสต์ตัวเดียวของระบบ</p>
        </div>
      )}

      {tab === 'marketing_promotion' && innerTab === 'image' && (
        <div className="card">
          <ImageStudioPanel
            images={images} setImages={setImages}
            genSubject={genSubject} setGenSubject={setGenSubject}
            genNote={genNote} setGenNote={setGenNote}
            genExtra={genExtra} setGenExtra={setGenExtra}
            titleFallback={title}
            catalog={catalog} menuCategories={menuCategories}
            onGoVideo={() => { setTab('video'); flashTo('mk-marketing-inner-tabs') }}
            onGoFloatingAd={() => setTab('floating_ad')}
          />
          {/* R47 (Owner: "สองเซคชั่นของหน้าเอไอสตูดิโอ ยุบรวมกัน") — PostForm อยู่ในการ์ดเดียวกับเครื่องมือภาพ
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
            const typeIcon: Record<string, string> = { post: '📝', promotion: '🎁', banner: '🖼️', announcement: '📢' }
            const typeLabel: Record<string, string> = { post: 'โพสต์ทั่วไป', promotion: 'โปรโมชั่น', banner: 'แบนเนอร์', announcement: 'ประกาศ' }
            // Get type label with fallback for unknown content types
            const getTypeLabel = (ct: string) => typeLabel[ct] ?? 'เนื้อหาอื่นๆ'
            const getTypeIcon = (ct: string) => typeIcon[ct] ?? '📄'
            const created = new Date(a.created_at)
            return (
              <div key={a.id} className="card" data-testid={`mk-aprow-${a.id}`}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="min-w-0">
                    <span className={`badge mr-1 ${
                      a.content_type === 'promotion' ? 'badge-warning' :
                      a.content_type === 'banner' ? 'badge-info' :
                      a.content_type === 'announcement' ? 'badge-accent' : 'badge-default'
                    }`}>{getTypeIcon(a.content_type)} {getTypeLabel(a.content_type)}</span>
                    <p className="font-bold inline">{a.title || '(ไม่มีชื่อ)'}</p>
                    <p className="text-xs text-brand-muted mb-1">📅 {created.toLocaleDateString('th-TH')} {created.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}</p>
                    {a.body && <p className="text-sm text-brand-muted break-all">{a.body.slice(0, 200)}...</p>}
                    {/* R203: โชว์รูปแบนเนอร์ในคิวอนุมัติ (เดิมไม่แสดงรูปเลย จำไม่ได้ว่าคือตัวไหน) */}
                    {a.image_url && <img src={a.image_url} alt="รูปแบนเนอร์รอตรวจ" data-testid={`mk-approval-img-${a.id}`} className="mt-2 h-20 w-36 object-cover rounded-lg border border-brand-border" />}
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
                {/* เนื้อหาย่อย — ให้เห็นประเภท + ย่อยหัวข้อ เพื่อให้แต่ละแถวดูแยกกันชัด */}
                <div className="mt-2 p-2 rounded-lg border border-slate-200 text-xs text-brand-muted">
                  {getTypeLabel(a.content_type)} — 
                  {a.body ? a.body.slice(0, 100).replace(/\s+/g, ' ') + '...' : '—'} 
                  {a.image_url && ` | รูปประกอบ`}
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
          {/* R201 (Owner): จุดสร้าง/ตั้งค่าโค้ดโปรเคยย้ายไปหน้า marketing-promotions จนหาไม่เจอ — เอากลับมาหน้านี้ใต้แผงงบ/Kill Switch (ใช้ PromotionsTab ตัวเดิม ไม่สร้างฟอร์มซ้ำ) */}
          <PromotionCodesPanel />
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
        <div className="space-y-2" data-testid="mk-publish-log">
          <h3 className="font-bold text-brand-accent text-sm">📋 รายละเอียดการเผยแพร่ ({posts.length} รายการ)</h3>
          {posts.length === 0 && <p className="text-sm text-brand-muted">ยังไม่มีข้อมูลเผยแพร่</p>}
          {posts.length > 0 && (
            <div className="card divide-y divide-brand-border">
              {posts.map((p) => (
                <details key={p.id} className="p-2" data-testid={`mk-publish-row-${p.id}`}>
                  <summary className="cursor-pointer flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{p.title}</span>
                    <span className={STATUS_CLS[p.status] || 'badge'}>{p.status}</span>
                    <span className="ml-auto text-xs text-brand-muted">รายละเอียดการเผยแพร่ ▾</span>
                  </summary>
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-brand-muted">
                    <div>เผยแพร่เมื่อ: {p.published_at ? new Date(p.published_at).toLocaleString('th-TH') : '—'}</div>
                    <div>Provider ID: <span className="font-mono">{p.provider_post_id || '—'}</span></div>
                    <div>ครั้งที่ยิง: {p.publish_attempts}</div>
                    <div>ข้อผิดพลาด: <span className="text-red-500">{p.error || '—'}</span></div>
                  </div>
                </details>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'floating_ad' && (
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
 * [R201 · Owner] แผงสร้าง/ตั้งค่าโค้ดโปรโมชั่น — ฝังในแท็บ 📈 รายงาน & ตั้งค่า ต่อจากแผงงบ/Kill Switch
 * เดิมจุดสร้างโค้ดอยู่ /admin/promotions ซึ่งถูก redirect ไป /admin/marketing-promotions?tab=promotions
 * และไม่มีในเมนูหลัก Owner จึงหาไม่เจอ — ใช้ PromotionsTab ตัวเดิม (embedded) เพื่อไม่ให้ CRUD โค้ดมี 2 สำเนา:
 * สร้าง/แก้/พักใช้/ลบโค้ด + เงื่อนไข (ขั้นต่ำ/เพดาน/สิทธิ์/ซ้อนสิทธิ์/จำกัดสินค้า) ยัง validate + บันทึกผ่าน
 * validatePromotionForm/upsertPromotion ชุดเดิมทุกอย่าง / หน้า marketing-promotions คงเดิมไม่แตะ
 */
function PromotionCodesPanel() {
  const [promotions, setPromotions] = useState<PromotionRow[]>([])

  useEffect(() => {
    void (async () => {
      try {
        setPromotions(await attachPromotionScope(await getPromotionsAdmin()))
      } catch { /* โหลดไม่ได้ = รายการว่างไว้ก่อน กดสร้างใหม่ยังทำงานผ่านฟอร์มได้เมื่อโหลดสำเร็จรอบถัดไป */ }
    })()
  }, [])

  return (
    <div className="card space-y-3" data-testid="mk-promo-codes-panel">
      <h3 className="font-bold text-brand-accent">🎁 สร้างโค้ดโปรโมชั่น</h3>
      <p className="text-sm text-brand-muted">
        สร้าง/ตั้งค่าโค้ดส่วนลดได้ที่นี่เลย (อยู่ใต้แผงงบ & Kill Switch ด้านบน) — กด “+ สร้างโปรโมชั่นใหม่” แล้วกรอกรหัสโค้ด (เช่น BMB10) ส่วนลด และเงื่อนไข จากนั้นกดบันทึก
        <br />
        <b>เรื่องการอนุมัติ:</b> ถ้าติ๊ก “แสดงเป็นแบนเนอร์หน้าแรก” โค้ดจะถูกส่งเข้าคิวตรวจเนื้อหา (CNT-01) — ไปอนุมัติได้ที่แท็บ <b>☑️ อนุมัติ &amp; ตั้งเวลา</b> ในหน้านี้ หรือที่ <span className="font-mono">/admin/marketing-promotions?tab=approvals</span> · หลังอนุมัติแล้ว ต้องเพิ่มการ์ดโปรนี้ใน <b>Floating Ad</b> ด้านล่างของแท็บนี้ (รายการว่าง → + เพิ่ม → 💾 บันทึก) แบนเนอร์จึงลอยบนหน้าแรก · ถ้า<b>ไม่ติ๊ก</b>แบนเนอร์ โค้ดใช้งานได้ทันที ไม่เข้าคิว (R203/R204)
      </p>
      <PromotionsTab embedded promotions={promotions} setPromotions={setPromotions} />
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