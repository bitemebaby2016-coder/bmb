// ============================================
// Bite Me Baby — Promotions Tab (Promotion CRUD + แบนเนอร์/มาสคอต)
// R246: ContentTab ถูกยุบ · R247: ย้ายตัวเลือก "ภาพแบนเนอร์/มาสคอต" (เครื่อง/คลังภาพ AI/มาสคอตมาตรฐาน 4 ท่า + พรีวิวประกอบ)
//   จากหน้า AdminPromotions ที่ไม่มี route เข้ามาที่นี่ (แหล่งเดียวของงานโปรโมชั่น)
// ============================================
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { showToast } from '@/components/ui/ToastContainer'
import { getPromotionsAdmin, upsertPromotion, deletePromotion, togglePromotion, attachPromotionScope, setPromotionApprovalId, type PromotionRow } from '@/lib/bmbAdminApi_promotions'
import { submitContentForApproval, listContentApprovals } from '@/lib/contentApproval'
import { validatePromotionForm, bangkokDateKey } from '@/lib/promotionClient'
import { derivePromoDisplayStatus, PROMO_GROUP_LABELS, type PromoDisplayStatus } from '@/lib/promoStatus'
import { getProducts } from '@/lib/bmbAdminApi_products'
import { uploadMediaAsset, listAiAlbumFiles, type AiAlbumFile } from '@/lib/bmbAdminApi_media'
import { MASCOT_POSES } from '@/components/home/FloatingAdBanners'
import { getOverrideUrl, loadMascotOverrides } from '@/lib/mascotService'

const EMPTY_FORM = {
  name: '',
  description: '',
  code: '',
  discount_type: 'percentage' as 'percentage' | 'fixed_amount',
  discount_value: 10,
  min_order_amount: 0,
  start_date: '',
  end_date: '',
  is_active: true,
  is_banner: false,
  banner_image: '',
  banner_mascot: '',
  stackable: false,
  applies_to: 'all_products' as 'all_products' | 'specific_products',
  max_discount_amount: null as number | null,
  usage_limit: null as number | null,
  scope_product_ids: [] as string[],
}

export interface PromotionsTabProps {
  /** Promotions from parent container (shared state) */
  promotions: PromotionRow[]
  /** Setter for promotions to update parent state */
  setPromotions: (promos: PromotionRow[]) => void
  /**
   * R201: ฝังในแท็บ 📈 รายงาน & ตั้งค่า ของ /admin/marketing (ใต้แผงงบ/Kill Switch)
   * — ซ่อนหัวหน้าเต็มหน้า (h1 + ปุ่มกลับ) และกรอบหน้า ทำให้ฟอร์มสร้างโค้ดอยู่บนหน้าเดียวกับงบโปร
   * หน้าเดิม /admin/marketing-promotions?tab=promotions ไม่ส่งค่านี้ = หน้าตาเดิมทุกอย่าง
   */
  embedded?: boolean
}

export function PromotionsTab({ promotions, setPromotions, embedded = false }: PromotionsTabProps) {
  const [products, setProducts] = useState<Array<{ id: string; name: string; price: number }>>([])
  // R205 (เฟส 0-1): สถานะอนุมัติจริงจากคิว CNT-01 — เดิมป้าย "รอตรวจเนื้อหา" โชว์ทุกโปรแบนเนอร์
  // ตลอดกาลโดยไม่ดูว่าอนุมัติไปแล้ว (ต้นตอสถานะตีกัน) โหลดเองที่นี่ให้ใช้ได้ทั้งสองหน้า (ฝัง/เต็มหน้า)
  const [approvalById, setApprovalById] = useState<Map<string, string>>(new Map())
  const [showAddForm, setShowAddForm] = useState(false)
  const [editing, setEditing] = useState<PromotionRow | null>(null)
  const [form, setForm] = useState({ ...EMPTY_FORM })
  const formRef = useRef<HTMLDivElement>(null)
  // R247: แนบภาพ/มาสคอต (เครื่อง / คลังภาพ AI / มาสคอตมาตรฐาน) — ย้ายมาจาก AdminPromotions (ไม่มี route)
  const [uploading, setUploading] = useState(false)
  const [albumPanel, setAlbumPanel] = useState<null | 'image' | 'mascot'>(null)
  const [album, setAlbum] = useState<AiAlbumFile[] | null>(null)
  const [mascotUploading, setMascotUploading] = useState(false)

  useEffect(() => {
    void (async () => setProducts(await getProducts()))()
    void reloadApprovals()
    // มาสคอตมาตรฐาน (โฟลเดอร์ override) ต้องโหลดก่อน getOverrideUrl ถึงจะมี URL
    void loadMascotOverrides()
  }, [])

  async function reloadApprovals() {
    try {
      const rows = await listContentApprovals({ limit: 500 })
      setApprovalById(new Map(rows.map((r) => [r.id, r.status])))
    } catch { /* โหลดสถานะตรวจไม่ได้ = ป้ายอนุมัติจะไม่ขึ้น (derive จะเป็น unknown) ไม่บล็อกการใช้งานโปร */ }
  }

  const todayKey = bangkokDateKey()
  // R205: เรียงตามกลุ่มความสำคัญ (ใช้ได้จริง → รอตรวจ → รอเปิดใช้ → ยังไม่เริ่ม → ปัดตก → หมดอายุ)
  // ภายในกลุ่มใหม่อยู่บนสุด — แทนลำดับวันที่สร้างอย่างเดียวที่ปนโปรหมดอายุกับโปรใช้ได้
  const statusOf = (p: PromotionRow): PromoDisplayStatus => derivePromoDisplayStatus(p, approvalById, todayKey)
  const sortedPromotions = [...promotions].sort((a, b) => {
    const ga = statusOf(a).group
    const gb = statusOf(b).group
    if (ga !== gb) return ga - gb
    return String(b.created_at || '').localeCompare(String(a.created_at || ''))
  })

  function scrollToForm() {
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  function openCreate() {
    setEditing(null)
    setForm({ ...EMPTY_FORM })
    setShowAddForm(true)
    scrollToForm()
  }

  function openEdit(promo: PromotionRow) {
    setEditing(promo)
    setForm({
      name: promo.name,
      description: promo.description || '',
      code: promo.code || '',
      discount_type: promo.discount_type,
      discount_value: Number(promo.discount_value),
      min_order_amount: Number(promo.min_order_amount),
      start_date: (promo.start_date || '').slice(0, 10),
      end_date: (promo.end_date || '').slice(0, 10),
      is_active: promo.is_active,
      is_banner: promo.is_banner || false,
      banner_image: promo.banner_image || '',
      banner_mascot: promo.banner_mascot || '',
      stackable: promo.stackable ?? false,
      applies_to: promo.applies_to ?? 'all_products',
      max_discount_amount:
        promo.max_discount_amount === null || promo.max_discount_amount === undefined
          ? null
          : Number(promo.max_discount_amount),
      usage_limit:
        promo.usage_limit === null || promo.usage_limit === undefined
          ? null
          : Number(promo.usage_limit),
      scope_product_ids: promo.scope_product_ids ?? [],
    })
    setShowAddForm(true)
    scrollToForm()
  }

  async function handleSave() {
    const validated = validatePromotionForm(form, promotions, editing?.id)
    if (!validated.ok) {
      showToast(validated.errors[0], 'warning')
      return
    }
    const v = validated.values
    // R205: เตือนรูปแบบรหัสโค้ดผิดปกติ (มีวรรค/สัญลักษณ์พิเศษ/ยาวมาก) — ลูกค้าต้องพิมพ์เองที่ตะกร้า
    // ไม่บล็อกการบันทึก (กดยืนยันต่อได้) แค่กันเคสกรอกประโยคแทนรหัสอย่าง "ลดทันที 20.- (ขั้นต่ำ 120.-)"
    if (v.code && !/^[A-Za-z0-9_-]+$/.test(v.code)) {
      if (!window.confirm(`รหัสโค้ด "${v.code}" มีวรรคหรือสัญลักษณ์พิเศษ — ลูกค้าจะพิมพ์ใช้ยากมาก\nบันทึกแบบนี้ต่อไหม? (แนะนำใช้ตัวพิมพ์ใหญ่สั้น ๆ เช่น BMB10)`)) return
    }
    const row: PromotionRow = {
      id: editing?.id || '',
      name: v.name,
      description: v.description || null,
      code: v.code || null,
      discount_type: v.discount_type,
      discount_value: v.discount_value,
      min_order_amount: v.min_order_amount,
      start_date: v.start_date || null,
      end_date: v.end_date || null,
      is_active: v.is_active,
      is_banner: v.is_banner,
      banner_image: v.banner_image || null,
      banner_mascot: form.banner_mascot || null,
      stackable: v.stackable ?? false,
      applies_to: v.applies_to ?? 'all_products',
      max_discount_amount: v.max_discount_amount ?? null,
      usage_limit: v.usage_limit ?? null,
      scope_product_ids: v.scope_product_ids ?? [],
    }
    const saved = await upsertPromotion(row)
    if (!saved.ok) {
      showToast(`บันทึกโปรโมชั่นไม่สำเร็จ: ${saved.error}`, 'error')
      return
    }
    if (row.is_banner) {
      // R203 (Owner หาคิวอนุมัติไม่เจอ): แนบรูปแบนเนอร์+มาสคอตเข้าคิวด้วย (เดิมส่งแค่ชื่อ+รายละเอียด
      // → แถวในคิวจำไม่ได้ว่าเป็นแบนเนอร์ตัวไหน) และบอกชัดว่าตรวจที่แท็บไหนหลังบันทึกสำเร็จ
      const approvalId = await submitContentForApproval('banner', row.name, row.description || '', row.banner_image || undefined, form.banner_mascot || undefined)
      if (approvalId) {
        // Persist approval_id to promotion row for traceability
        await setPromotionApprovalId(row.id, approvalId)
        showToast('บันทึกโปรโมชั่นแล้ว + ส่งแบนเนอร์เข้าคิวตรวจเนื้อหา (CNT-01) — ไปอนุมัติที่แท็บ ☑️ อนุมัติ & ตั้งเวลา (แบนเนอร์จะขึ้นหน้าแรกเมื่ออนุมัติ)', 'success')
      } else {
        showToast('บันทึกโปรโมชั่นแล้ว แต่ส่งเข้าคิวตรวจเนื้อหาไม่สำเร็จ — แบนเนอร์จะแสดงตามปุ่มเปิดใช้งาน (Active) เท่านั้น', 'warning')
      }
    } else {
      showToast('บันทึกโปรโมชั่นแล้ว', 'success')
    }
    setShowAddForm(false)
    setPromotions(await attachPromotionScope(await getPromotionsAdmin()))
    void reloadApprovals()
  }

  // ---- R247 (ย้ายมาจาก AdminPromotions): แนบภาพ/มาสคอต จากเครื่อง หรือจากคลังภาพ AI + ประกอบเอง ----
  async function handleUploadBanner(file: File) {
    setUploading(true)
    try {
      const asset = await uploadMediaAsset(file, 'image', form.name || 'banner')
      if (asset?.url) {
        setForm((f) => ({ ...f, banner_image: asset.url }))
        showToast('อัปโหลดรูปสำเร็จ — รูปจะใช้เป็นแบนเนอร์ตามที่ตั้งค่าไว้', 'success')
      } else {
        showToast('อัปโหลดรูปไม่สำเร็จ — ลองอีกครั้ง หรือวางลิงก์รูปในช่องด้านบนแทน', 'error')
      }
    } finally {
      setUploading(false)
    }
  }

  /** เปิด/ปิดคลังภาพ — target = จะเอาไปเป็น "รูปแบนเนอร์" หรือ "มาสคอต" */
  async function handleBrowseAlbum(target: 'image' | 'mascot') {
    if (albumPanel === target) { setAlbumPanel(null); return }
    if (!album) {
      const files = await listAiAlbumFiles()
      setAlbum(files)
      if (files.length === 0) showToast('ยังไม่มีภาพในคลังภาพ AI — เจนภาพที่แท็บ 🎨 สร้างภาพ ก่อน หรืออัปโหลดจากเครื่อง', 'warning')
    }
    setAlbumPanel(target)
    requestAnimationFrame(() => document.getElementById('promo-album-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }))
  }

  function pickFromAlbum(url: string) {
    if (albumPanel === 'mascot') {
      setForm((f) => ({ ...f, banner_mascot: url }))
      showToast('ตั้งมาสคอตจากคลังภาพแล้ว — ดูตัวอย่างประกอบด้านล่าง', 'success')
    } else {
      setForm((f) => ({ ...f, banner_image: url }))
      showToast('ใช้ภาพจากคลังภาพเป็นรูปแบนเนอร์แล้ว', 'success')
    }
  }

  async function handleUploadMascot(file: File) {
    setMascotUploading(true)
    try {
      const asset = await uploadMediaAsset(file, 'mascot', form.name || 'mascot')
      if (asset?.url) {
        setForm((f) => ({ ...f, banner_mascot: asset.url }))
        showToast('อัปโหลดมาสคอตสำเร็จ — ดูตัวอย่างประกอบด้านล่าง', 'success')
      } else {
        showToast('อัปโหลดมาสคอตไม่สำเร็จ — ลองใหม่ หรือเลือกจากคลังภาพได้', 'error')
      }
    } finally {
      setMascotUploading(false)
    }
  }

  async function handleToggle(promo: PromotionRow) {
    // R205: เปิดใช้โปรนอกช่วงเวลาที่กำหนด (หมดอายุ/ยังไม่เริ่ม) ต้องเตือนก่อน — เดิมเปิดได้เงียบ ๆ
    if (!promo.is_active) {
      const st = statusOf(promo)
      if (st.window !== 'in') {
        const range = `${promo.start_date ? `เริ่ม ${promo.start_date}` : 'เริ่มทันที'} → ${promo.end_date ? `ถึง ${promo.end_date}` : 'ไม่กำหนดวันสิ้นสุด'}`
        if (!window.confirm(`โปรนี้${st.window === 'expired' ? 'หมดอายุแล้ว' : 'ยังไม่ถึงวันเริ่ม'} (${range})\nเปิดใช้ตอนนี้ลูกค้าจะใช้โค้ดไม่ได้ในช่วงนอกเวลา — เปิดต่อไหม?`)) return
      }
    }
    const res = await togglePromotion(promo.id, !promo.is_active)
    if (res.ok) {
      showToast(promo.is_active ? 'พักโปรโมชั่นแล้ว — ลูกค้าใช้โค้ดนี้ไม่ได้จนกว่าจะเปิดใหม่' : 'เปิดใช้งานโปรโมชั่นแล้ว — ลูกค้าใช้โค้ดได้ตามเงื่อนไข', 'success')
      setPromotions(await attachPromotionScope(await getPromotionsAdmin()))
    } else {
      showToast(`เปลี่ยนสถานะไม่สำเร็จ: ${res.error ?? 'ลองอีกครั้ง'}`, 'error')
    }
  }

  async function handleDelete(promo: PromotionRow) {
    if (!window.confirm(`ลบโปรโมชั่น "${promo.name}"? — โค้ด ${promo.code || '(ไม่มีโค้ด)'} จะใช้ไม่ได้ทันที`)) return
    const res = await deletePromotion(promo.id)
    if (res.ok) {
      showToast('ลบโปรโมชั่นแล้ว', 'success')
      setPromotions(await attachPromotionScope(await getPromotionsAdmin()))
    } else {
      showToast(`ลบไม่สำเร็จ: ${res.error ?? 'ลองอีกครั้ง'}`, 'error')
    }
  }

  return (
    <div className={embedded ? 'space-y-3' : 'max-w-7xl mx-auto px-4 py-6'}>
      {!embedded && (
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-bold text-brand-accent">🎁 โปรโมชั่น/ส่วนลด</h1>
          <Link to="/admin" className="btn btn-outline">← กลับหน้าภาพรวม</Link>
        </div>
      )}

      <div className="mb-4">
        <button onClick={openCreate} className="btn btn-primary">+ สร้างโปรโมชั่นใหม่</button>
        <p className="text-xs text-brand-muted mt-1">💡 แนบรูปแบนเนอร์/มาสคอตได้ในฟอร์มด้านล่าง (จากเครื่อง · จากคลังภาพ AI · มาสคอตมาตรฐาน 4 ท่า · พรีวิวประกอบ)</p>
      </div>

      {showAddForm && (
        <div className="card mb-6 p-4" ref={formRef}>
          <h3 className="font-bold text-brand-accent mb-3">{editing ? 'แก้ไขโปรโมชั่น' : 'สร้างโปรโมชั่นใหม่'}</h3>
          <div className={embedded ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'grid grid-cols-2 gap-3'}>
            <input className="input" placeholder="ชื่อโปรโมชั่น *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className="input" placeholder="รหัสโค้ด (เช่น BMB10)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            <input className="input" placeholder="รายละเอียด" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <select className="input" value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value as any })}>
              <option value="percentage">ลดเป็นเปอร์เซ็นต์ (%)</option>
              <option value="fixed_amount">ลดเป็นจำนวนเงิน (บาท)</option>
            </select>
            <input type="number" className="input" placeholder="มูลค่าส่วนลด" value={form.discount_value} onChange={(e) => setForm({ ...form, discount_value: Number(e.target.value) })} />
            <input type="number" className="input" placeholder="ยอดสั่งขั้นต่ำ (บาท)" value={form.min_order_amount} onChange={(e) => setForm({ ...form, min_order_amount: Number(e.target.value) })} />
            <input
              type="number"
              min={0}
              className="input"
              placeholder="เพดานส่วนลด/ออเดอร์ (บาท · ว่าง = ไม่จำกัด)"
              value={form.max_discount_amount ?? ''}
              onChange={(e) => setForm({ ...form, max_discount_amount: e.target.value === '' ? null : Number(e.target.value) })}
              data-testid="promo-max-discount"
            />
            <input
              type="number"
              min={1}
              className="input"
              placeholder="จำนวนสิทธิ์ใช้โค้ด (ว่าง = ไม่จำกัด)"
              value={form.usage_limit ?? ''}
              onChange={(e) => setForm({ ...form, usage_limit: e.target.value === '' ? null : Number(e.target.value) })}
              data-testid="promo-usage-limit"
            />
            <label className="text-sm flex items-center gap-2">
              เริ่ม:
              <input type="date" className="input" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
            </label>
            <label className="text-sm flex items-center gap-2">
              ถึง:
              <input type="date" className="input" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              เปิดใช้งาน
            </label>
            <label className="flex items-center gap-2" title="ปิด = เลือกข้อเสนอที่ดีที่สุดอย่างเดียว (เปิดจริงตอนระบบแต้มมาถึง)">
              <input type="checkbox" checked={form.stackable} onChange={(e) => setForm({ ...form, stackable: e.target.checked })} data-testid="promo-stackable" />
              🧩 ซ้อนกับสิทธิ์อื่นได้
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.is_banner} onChange={(e) => setForm({ ...form, is_banner: e.target.checked })} />
              🏠 แสดงเป็นแบนเนอร์หน้าแรก (ลูกค้าปิดได้)
            </label>
            <label className="text-sm">
              สินค้าที่ร่วมรายการ
              <select
                className="input w-full"
                value={form.applies_to}
                onChange={(e) => setForm({ ...form, applies_to: e.target.value as 'all_products' | 'specific_products' })}
                data-testid="promo-applies-to"
              >
                <option value="all_products">ทั้งออเดอร์ (ทุกสินค้า)</option>
                <option value="specific_products">จำกัดสินค้าที่เลือก</option>
              </select>
            </label>
            {form.applies_to === 'specific_products' && (
              <div className="col-span-2 rounded-xl border border-brand-border p-3" data-testid="promo-scope-picker">
                <p className="text-xs text-brand-muted mb-2">
                  เลือกสินค้าที่เข้าเกณฑ์ส่วนลด (ส่วนลดคิดจากยอดของสินค้าเหล่านี้เท่านั้น — เลือกแล้วอย่างน้อย 1 รายการ)
                </p>
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {products.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={form.scope_product_ids.includes(p.id)}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            scope_product_ids: e.target.checked
                              ? [...form.scope_product_ids, p.id]
                              : form.scope_product_ids.filter((id) => id !== p.id),
                          })
                        }
                      />
                      <span>{p.name}</span>
                      <span className="text-brand-muted">฿{p.price}</span>
                    </label>
                  ))}
                  {products.length === 0 && <p className="text-xs text-brand-muted">ยังไม่มีสินค้าในระบบ</p>}
                </div>
              </div>
            )}
            {/* R202 (Owner): เดิมช่องนี้ readOnly — ปลดล็อกให้วางลิงก์รูปเองได้ (R247: ตัวเลือกไฟล์/คลังภาพ/มาสคอตอยู่ในแผงด้านล่าง) */}
            <input
              className="input"
              placeholder="ลิงก์รูปแบนเนอร์ (วาง URL รูปที่นี่ได้เลย)"
              value={form.banner_image}
              onChange={(e) => setForm({ ...form, banner_image: e.target.value })}
              data-testid="promo-banner-image-url"
            />
            <p className="text-xs text-brand-muted col-span-2">🖼 วางลิงก์รูปแบนเนอร์ในช่องด้านบน หรือแนบจากเครื่อง/เลือกจากคลังภาพ AI ด้านล่าง (เห็นตัวอย่างเมื่อมีรูป)</p>
            {form.banner_image && (
              <div className="col-span-2" data-testid="promo-banner-preview">
                <img src={form.banner_image} alt="ตัวอย่างรูปแบนเนอร์" className="w-full h-32 object-cover rounded-xl border border-brand-border" />
              </div>
            )}

            {/* R61/R247: แนบรูป/มาสคอต = จากเครื่อง | จากคลังภาพ AI | มาสคอตมาตรฐาน + พรีวิวประกอบ (ย้ายมาจาก AdminPromotions) */}
            <div className="col-span-2 rounded-xl border border-brand-border p-3 space-y-3" data-testid="promo-attach-panel">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-brand-muted">🖼 ภาพแบนเนอร์:</span>
                <input
                  type="file"
                  accept="image/*"
                  className="input w-56"
                  aria-label="เลือกรูปแบนเนอร์จากเครื่อง"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void handleUploadBanner(f)
                    e.target.value = ''
                  }}
                />
                {uploading && <span className="text-sm text-brand-muted">กำลังอัปโหลดรูป…</span>}
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => void handleBrowseAlbum('image')}
                  data-testid="promo-banner-album"
                >
                  📁 เลือกจากคลังภาพ AI
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-brand-muted">🎭 มาสคอต:</span>
                {MASCOT_POSES.map((pose, i) => {
                  const src = getOverrideUrl(pose)
                  return src ? (
                    <button
                      key={pose}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, banner_mascot: src }))}
                      data-testid={`promo-mascot-std-${i}`}
                      className={`rounded-lg border p-0.5 ${form.banner_mascot === src ? 'border-brand-primary ring-2 ring-brand-primary/60' : 'border-brand-border'}`}
                      title={`มาสคอตท่า ${pose}`}
                    >
                      <img src={src} alt="" className="h-10 w-10 object-contain" />
                    </button>
                  ) : null
                })}
                <input
                  type="file"
                  accept="image/*"
                  className="input w-56"
                  aria-label="อัปโหลดมาสคอตจากเครื่อง"
                  data-testid="promo-mascot-file"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void handleUploadMascot(f)
                    e.target.value = ''
                  }}
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => void handleBrowseAlbum('mascot')}
                  data-testid="promo-mascot-album"
                >
                  📁 จากคลังภาพ AI
                </button>
                {form.banner_mascot && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setForm((f) => ({ ...f, banner_mascot: '' }))}
                    data-testid="promo-mascot-clear"
                  >
                    ✕ ไม่ใช้มาสคอต
                  </button>
                )}
                {mascotUploading && <span className="text-sm text-brand-muted">กำลังอัปโหลดมาสคอต…</span>}
              </div>

              {/* คลังภาพ AI — กดเลือกแล้วใส่ตามปุ่มที่เปิด (ภาพแบนเนอร์ หรือ มาสคอต) */}
              {albumPanel && (
                <div className="rounded-lg border border-brand-border p-2" id="promo-album-panel" data-testid="promo-album-panel">
                  <p className="text-xs text-brand-muted mb-2">
                    คลังภาพ AI (bmb-images/ai-generated) — กดเลือกเพื่อใช้เป็น <b>{albumPanel === 'mascot' ? 'มาสคอต' : 'รูปแบนเนอร์'}</b>
                  </p>
                  {album && album.length > 0 ? (
                    <div className="grid grid-cols-4 gap-2 max-h-56 overflow-y-auto">
                      {album.map((a, i) => (
                        <button
                          key={a.path}
                          type="button"
                          onClick={() => pickFromAlbum(a.url)}
                          data-testid={`promo-album-pick-${i}`}
                          className="rounded border border-brand-border p-1 hover:border-brand-primary"
                          title={a.name}
                        >
                          <img src={a.url} alt={a.name} className="h-16 w-full rounded object-cover" loading="lazy" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-brand-muted">{album && album.length === 0 ? 'ยังไม่มีภาพในคลัง — เจนภาพที่แท็บ 🎨 สร้างภาพ แล้วกลับมาเลือกใหม่' : 'กำลังโหลดคลังภาพ…'}</p>
                  )}
                </div>
              )}

              {/* ตัวอย่างประกอบ = ใช้คลาสชุดเดียวกับการ์ดหน้าแรก (เห็นตรงกันเป๊ะ) */}
              <div data-testid="promo-compose-preview">
                <p className="text-xs text-brand-muted mb-1">ตัวอย่างประกอบ (แบบเดียวกับหน้าแรก):</p>
                <div className="flad-media">
                  {form.banner_image && <img src={form.banner_image} alt="ตัวอย่างรูปแบนเนอร์" />}
                  {form.banner_mascot && <img src={form.banner_mascot} alt="" className="flad-mascot-composed flad-mascot-pos-0" />}
                </div>
              </div>
            </div>
          </div>
          <div className="flex gap-3 mt-4">
            <button onClick={handleSave} className="btn btn-success">💾 บันทึก</button>
            <button onClick={() => setShowAddForm(false)} className="btn btn-outline">ยกเลิก</button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {sortedPromotions.map((p, idx) => {
          const st = statusOf(p)
          const prevGroup = idx > 0 ? statusOf(sortedPromotions[idx - 1]).group : -1
          return (
          <>
            {st.group !== prevGroup && (
              <h4 className="text-sm font-bold text-brand-muted pt-1" data-testid="promo-group-heading">{PROMO_GROUP_LABELS[st.group]}</h4>
            )}
          <div key={p.id} className="card">
            <div className="flex items-center justify-between mb-2">
              <div>
                <div className="font-bold text-brand-accent">
                  {p.name}
                  {p.code && <span className="ml-2 badge badge-primary">{p.code}</span>}
                </div>
                <div className="text-sm text-brand-muted">
                  {p.discount_type === 'percentage' ? `ลด ${p.discount_value}%` : `ลด ฿${p.discount_value}`} • ขั้นต่ำ ฿{p.min_order_amount} • {p.start_date ? `เริ่ม ${p.start_date}` : 'เริ่มทันที'} → {p.end_date ? `ถึง ${p.end_date}` : 'ไม่กำหนดวันสิ้นสุด'}
                </div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {p.applies_to === 'specific_products' && (
                    <span className="badge badge-info text-xs" data-testid="promo-badge-scope">🎯 จำกัดสินค้า {(p.scope_product_ids ?? []).length} รายการ</span>
                  )}
                  {p.max_discount_amount !== null && p.max_discount_amount !== undefined && (
                    <span className="badge badge-warning text-xs">เพดาน ฿{Number(p.max_discount_amount)}</span>
                  )}
                  {p.usage_limit !== null && p.usage_limit !== undefined && (
                    <span className={`badge text-xs ${Number(p.usage_count ?? 0) >= Number(p.usage_limit) ? 'badge-danger' : 'badge-primary'}`} data-testid="promo-badge-usage">
                      สิทธิ์ {Number(p.usage_count ?? 0)}/{Number(p.usage_limit)}
                    </span>
                  )}
                  {p.stackable && <span className="badge badge-success text-xs">🧩 ซ้อนได้</span>}
                  {p.is_banner && <span className="badge badge-info text-xs">🏠 แบนเนอร์</span>}
                </div>
                {st.nextAction && (
                  <div className="text-xs text-brand-muted mt-1" data-testid="promo-next-action">
                    ขั้นถัดไป: {st.nextAction.href ? <Link to={st.nextAction.href} className="text-brand-primary underline">{st.nextAction.label}</Link> : st.nextAction.label}
                  </div>
                )}
              </div>
              <div className="text-right">
                <span className={`badge ${st.tone === 'success' ? 'badge-success' : st.tone === 'danger' ? 'badge-danger' : st.tone === 'warning' ? 'badge-warning' : st.tone === 'muted' ? '' : 'badge-info'}`} data-testid="promo-status-chip">{st.label}</span>
                {p.is_banner && st.approval === 'pending' && (
                  <Link to="/admin/marketing-promotions?tab=approvals" className="badge badge-info text-xs" data-testid="promo-approval-badge" title="แบนเนอร์จะส่งเข้าคิวตรวจเนื้อหาก่อนแสดงผล">🛡️ รอตรวจเนื้อหา</Link>
                )}
                {p.is_banner && st.approval === 'approved' && (
                  <span className="badge badge-success text-xs" data-testid="promo-approval-badge">✅ อนุมัติแล้ว</span>
                )}
                {p.is_banner && st.approval === 'rejected' && (
                  <Link to="/admin/marketing-promotions?tab=approvals" className="badge badge-danger text-xs" data-testid="promo-approval-badge">❌ ปัดตกแล้ว</Link>
                )}
                {p.is_banner && st.approval === 'unsent' && (
                  <span className="badge badge-warning text-xs" data-testid="promo-approval-badge">📝 ยังไม่ส่งตรวจ</span>
                )}
                <div className="flex gap-2 mt-1">
                  <button onClick={() => openEdit(p)} className="btn btn-outline text-sm">✏️ แก้ไข</button>
                  <button onClick={() => handleToggle(p)} className="btn btn-outline text-sm">{p.is_active ? '⏸ พักใช้' : '▶ เปิดใช้'}</button>
                  <button onClick={() => handleDelete(p)} className="btn btn-danger text-sm">🗑 ลบ</button>
                </div>
              </div>
            </div>
          </div>
          </>
          )
        })}
      </div>

      {promotions.length === 0 && (
        <div className="text-center py-12 text-brand-muted">ยังไม่มีโปรโมชั่น — กดปุ่ม "สร้างโปรโมชั่นใหม่" ด้านบนได้เลยค่ะ</div>
      )}
    </div>
  )
}