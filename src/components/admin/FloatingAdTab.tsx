// ============================================
// Bite Me Baby — Floating Ad Tab (แท็บจัดการโฆษณาลอย)
// แท็บเฉพาะใน /admin/marketing: ตั้งค่าภาพรวม + จัดการการ์ดต่อรายการ + Preview
// (canonical = floating_ad_config.items — ภาพที่จะเพิ่มจากการ์ดมาจากคลังภาพ AI/โปร/โพสต์/เมนู)
// ============================================
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { showToast } from '@/components/ui/ToastContainer'
import { getFloatingAdConfig, setFloatingAdConfig } from '@/lib/bmbAdminApi_settings'
import { getPromotionsAdmin, type PromotionRow } from '@/lib/bmbAdminApi_promotions'
import { listMarketingPosts, type MarketingPostRow } from '@/lib/adminMarketing'
import { getProducts } from '@/lib/bmbAdminApi_products'
import { listAiAlbumFiles } from '@/lib/bmbAdminApi_media'
import type { Product } from '@/types'
import { ToggleSwitch } from './ToggleSwitch'
import { FloatingAdCard, type FloatingBannerPromo } from '@/components/home/FloatingAdBanners'
import type { FloatingAdConfig, FloatingAdItem, FloatingAdSourceType } from '@/types'
// R205 เฟส F: Preview ใช้ตัวตัดสินเดียวกับหน้าร้าน (resolver) + สถานะอนุมัติจริงของโปร
import { resolveFloatingAdCards } from '@/lib/floatingAdResolver'
import { listContentApprovals } from '@/lib/contentApproval'
import { bangkokDateKey } from '@/lib/promotionClient'
import { derivePromoDisplayStatus } from '@/lib/promoStatus'

export interface FloatingAdTabProps {
  load: () => Promise<void>
}

type SourceItem = { id: string; title: string; description: string; image: string; type: FloatingAdSourceType; meta?: string; reason?: string | null; canAdd?: boolean }

/** R205 เฟส F: เหตุผลที่โปรนี้ยังขึ้นการ์ดไม่ได้/ต้องระวัง — เดิม pool กรองเงียบหายโดยไม่บอกเหตุผล */
function promoPoolInfo(p: PromotionRow, approvalById: ReadonlyMap<string, string>): { reason: string | null; canAdd: boolean } {
  if (!p.is_banner) return { reason: 'ยังไม่ติ๊ก “แสดงเป็นแบนเนอร์หน้าแรก”', canAdd: false }
  if (!p.banner_image) return { reason: 'ไม่มีรูปแบนเนอร์', canAdd: false }
  const st = derivePromoDisplayStatus(p, approvalById, bangkokDateKey())
  if (st.approval === 'rejected') return { reason: 'คิวอนุมัติปัดตกแล้ว', canAdd: false }
  if (st.approval === 'unsent' || st.approval === 'unknown') return { reason: 'ยังไม่ส่งตรวจอนุมัติ', canAdd: false }
  if (st.approval === 'pending') return { reason: '⏳ รออนุมัติ — เพิ่มไว้ก่อนได้ จะแสดงเมื่ออนุมัติ', canAdd: true }
  if (st.window === 'expired') return { reason: '⌛ หมดช่วงโปรแล้ว (แก้วันที่ที่ตัวโปร)', canAdd: true }
  if (st.window === 'upcoming') return { reason: '🗓️ ยังไม่เริ่ม (ตามวันที่โปร)', canAdd: true }
  if (!p.is_active) return { reason: 'โปรปิดอยู่ (พัก) — เปิดใช้ที่รายการโปร', canAdd: true }
  return { reason: null, canAdd: true }
}

function promoMeta(p: PromotionRow): string {
  const disc = p.discount_type === 'percentage' ? `ลด ${p.discount_value}%` : `ลด ฿${p.discount_value}`
  const range = `เริ่ม: ${p.start_date || 'ทันที'} → ถึง: ${p.end_date || 'ไม่กำหนด'}`
  return `${disc} • ขั้นต่ำ ฿${p.min_order_amount} • ${range}`
}

function toSourceItem(p: PromotionRow): SourceItem {
  return {
    id: p.id,
    title: p.name,
    description: p.description || '',
    image: p.banner_image || '',
    type: 'promotion',
    meta: promoMeta(p),
  }
}

function toSourceItemPost(p: MarketingPostRow): SourceItem {
  return {
    id: p.id,
    title: p.title,
    description: p.body || '',
    image: p.image_urls?.[0] || '',
    type: 'post',
    meta: `สถานะ: ${p.status}`,
  }
}

function toSourceItemProduct(p: Product): SourceItem {
  return {
    id: p.id,
    title: p.name,
    description: p.description || '',
    image: p.image_url || '',
    type: 'product',
    meta: `฿${p.price}`,
  }
}

function toSourceItemMenu(f: { name: string; url: string }): SourceItem {
  return {
    id: f.name,
    title: f.name,
    description: '',
    image: f.url,
    type: 'menu',
    meta: 'ภาพเมนู AI',
  }
}

const AI_KIND_LABEL: Record<string, string> = {
  menu: 'เมนู',
  studio: 'สตูดิโอ',
  promo: 'โปรโมช',
  festival: 'เทศกาล',
  legacy: 'รุ่นก่อน',
}

/** R143: ภาพ AI เจนทุกหมวด → SourceItem (id = path จริง เพื่อไม่ชนกันข้ามหมวด) */
function toSourceItemAi(f: { name: string; url: string; path: string }): SourceItem {
  const parts = String(f.path || '').split('/')
  const kind = parts.length >= 3 ? parts[1] : 'legacy'
  return {
    id: f.path,
    title: f.name,
    description: '',
    image: f.url,
    type: 'ai',
    meta: `ภาพ AI · ${AI_KIND_LABEL[kind] || kind}`,
  }
}

/** แปลง source type → คีย์ใน config.sources (menu ไม่มีการ์ดตั้งค่าแยก = ใช้ products เป็นค่าเริ่มต้น) */
// (R205 เฟส F: สวิตช์แยกแหล่งถูกลบออกจาก UI — resolver ไม่เคยอ่าน sources.enabled/maxItems
//  การ์ดที่เลือกใน items คือตัวตัดสินเดียว เหลือ total maxCount อย่างเดียวให้ตรงความจริง)

// (R205 เฟส F: Preview ใช้ resolveFloatingAdCards โดยตรง — ลิงก์ปลายทางของการ์ดมาจาก resolver
//  href ของตาแหล่งไม่ได้คำนวณซ้ำที่นี่อีก)

export function FloatingAdTab({ load }: FloatingAdTabProps) {
  const [config, setConfig] = useState<FloatingAdConfig>({
    enabled: true,
    maxCount: 3,
    sources: {
      promotions: { enabled: true, maxItems: 3 },
      posts: { enabled: true, maxItems: 3 },
      products: { enabled: true, maxItems: 3 },
      ai: { enabled: true, maxItems: 3 },
    },
  })
  const [available, setAvailable] = useState<Record<FloatingAdSourceType, SourceItem[]>>({
    promotion: [],
    post: [],
    product: [],
    menu: [],
    ai: [],
  })
  // R205 เฟส F: catalog ดิบ + สถานะอนุมัติ สำหรับ resolver (Preview/สรุปสด) และเหตุผลรายใบ
  const [allPromotions, setAllPromotions] = useState<PromotionRow[]>([])
  const [allPosts, setAllPosts] = useState<MarketingPostRow[]>([])
  const [allProducts, setAllProducts] = useState<Product[]>([])
  const [menuCatalog, setMenuCatalog] = useState<Array<{ id: string; name: string; url: string }>>([])
  const [aiCatalog, setAiCatalog] = useState<Array<{ id: string; name: string; url: string }>>([])
  const [approvalById, setApprovalById] = useState<Map<string, string>>(new Map())
  const [approvedImages, setApprovedImages] = useState<Set<string>>(new Set())
  const [poolQuery, setPoolQuery] = useState('')
  const [editingItem, setEditingItem] = useState<FloatingAdItem | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  // Load config + available items
  useEffect(() => {
    void (async () => {
      setIsLoading(true)
      try {
        const [cfg, promos, posts, products, aiFiles, approvals] = await Promise.all([
          getFloatingAdConfig(),
          getPromotionsAdmin(),
          listMarketingPosts(),
          getProducts(),
          listAiAlbumFiles(),
          listContentApprovals({ limit: 500 }).catch(() => [] as Awaited<ReturnType<typeof listContentApprovals>>),
        ])
        setConfig(cfg)
        // R205 เฟส F: เก็บ catalog ดิบไว้ป้อน resolver + แนบเหตุผลที่ยังเพิ่ม/แสดงไม่ได้ทุกแหล่ง
        // (เดิมกรองเงียบหาย: โปรปิดอยู่/ไม่มีรูป/ยังไม่อนุมัติ, โพสต์ยังไม่เผยแพร่, เมนูไม่ติ๊กแนะนำ)
        const byId = new Map(approvals.map((a) => [a.id, a.status]))
        setApprovalById(byId)
        setApprovedImages(new Set(approvals.filter((a) => a.status === 'approved' && a.image_url).map((a) => a.image_url as string)))
        setAllPromotions(promos)
        setAllPosts(posts)
        setAllProducts(products)
        setMenuCatalog(aiFiles.filter((f) => f.path.startsWith('ai-generated/menu/')).map((f) => ({ id: f.name, name: f.name, url: f.url })))
        setAiCatalog(aiFiles.map((f) => ({ id: f.path, name: f.name, url: f.url })))
        setAvailable({
          promotion: promos.map((p) => ({ ...toSourceItem(p), ...promoPoolInfo(p, byId) })),
          post: posts.map((p) => {
            const base = toSourceItemPost(p)
            if (!p.is_floating_ad) return { ...base, reason: 'ยังไม่ติ๊กโฆษณาลอย (ที่แถวโพสต์ในแท็บอนุมัติ)', canAdd: false }
            if (p.status !== 'published') return { ...base, reason: `สถานะ: ${p.status} (ต้องเผยแพร่แล้ว)`, canAdd: false }
            if (!p.image_urls?.[0]) return { ...base, reason: 'ไม่มีรูปในโพสต์', canAdd: true }
            return { ...base, reason: null, canAdd: true }
          }),
          product: products.map((p) => {
            const base = toSourceItemProduct(p)
            if (p.archived) return { ...base, reason: 'เก็บถาวรแล้ว', canAdd: false }
            if (!p.is_floating_ad) return { ...base, reason: 'ยังไม่ติ๊กเมนูแนะนำให้ลอย', canAdd: false }
            if (!p.is_available) return { ...base, reason: 'ปิดขายอยู่', canAdd: false }
            return { ...base, reason: null, canAdd: true }
          }),
          menu: aiFiles.filter((f) => f.path.startsWith('ai-generated/menu/')).map(toSourceItemMenu),
          // R143: ภาพที่ AI เจนทุกหมวด (menu/studio/promo/festival + รูต) เลือกใส่การ์ดได้ทุกใบ
          ai: aiFiles.map(toSourceItemAi),
        })
      } catch (e) {
        console.error('[FloatingAdTab] Load error:', e)
        showToast('โหลดข้อมูลโฆษณาลอยไม่สำเร็จ', 'error')
      } finally {
        setIsLoading(false)
      }
    })()
  }, [])

  // Build merged items for display (config.items + available pool)
  const getDisplayItems = useCallback((): Array<FloatingAdItem & { sourceItem?: SourceItem }> => {
    const items = config.items ?? []
    const result: Array<FloatingAdItem & { sourceItem?: SourceItem }> = items.map((item) => {
      const sourceItems = available[item.type] ?? []
      const sourceItem = sourceItems.find((s) => s.id === item.id)
      return { ...item, sourceItem }
    })
    return result
  }, [config.items, available])

  const getAvailablePool = useCallback((type: FloatingAdSourceType) => {
    const usedIds = new Set((config.items ?? []).filter((i) => i.type === type).map((i) => i.id))
    const q = poolQuery.trim().toLowerCase()
    return (available[type] ?? []).filter((s) => {
      if (usedIds.has(s.id)) return false
      if (!q) return true
      return `${s.title} ${s.description} ${s.id} ${s.meta ?? ''}`.toLowerCase().includes(q)
    })
  }, [config.items, available, poolQuery])

  // Handlers
  const handleSave = async () => {
    setIsSaving(true)
    try {
      const ok = await setFloatingAdConfig(config)
      if (ok) {
        showToast('บันทึกการตั้งค่าโฆษณาลอยแล้ว', 'success')
        await load()
      } else {
        showToast('บันทึกไม่สำเร็จ', 'error')
      }
    } catch (e) {
      showToast('เกิดข้อผิดพลาด: ' + String(e), 'error')
    } finally {
      setIsSaving(false)
    }
  }

  // R205 เฟส F: เพิ่ม/ย้าย/เปิด-ปิด/นำออก/แก้ไขการ์ด บันทึกอัตโนมัติทันที
  // (เดิมต้องเลื่อนขึ้นไปกดบันทึกใน Section A — ลืมกด = การ์ดหายตอนรีเฟรชโดยไม่มีเตือน)
  const persist = useCallback(async (next: FloatingAdConfig) => {
    setConfig(next)
    const ok = await setFloatingAdConfig(next).catch(() => false)
    if (!ok) showToast('บันทึกล่าสุดไม่สำเร็จ — กดปุ่มบันทึกการตั้งค่าทั้งหมดด้านบนอีกครั้ง', 'error')
  }, [])

  const updateConfig = useCallback(<K extends keyof FloatingAdConfig>(key: K, value: FloatingAdConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }))
  }, [])

  const addItem = useCallback((sourceItem: SourceItem) => {
    const newItem: FloatingAdItem = {
      id: sourceItem.id,
      type: sourceItem.type,
      title: sourceItem.title,
      description: sourceItem.description,
      image: sourceItem.image,
      order: (config.items?.length ?? 0),
      enabled: true,
    }
    void persist({ ...config, items: [...(config.items ?? []), newItem] })
  }, [config, persist])

  const removeItem = useCallback((itemId: string, type: FloatingAdSourceType) => {
    void persist({ ...config, items: (config.items ?? []).filter((i) => !(i.id === itemId && i.type === type)) })
  }, [config, persist])

  const moveItem = useCallback((itemId: string, type: FloatingAdSourceType, direction: 'up' | 'down') => {
    const items = [...(config.items ?? [])]
    const idx = items.findIndex((i) => i.id === itemId && i.type === type)
    if (idx === -1) return
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1
    if (targetIdx < 0 || targetIdx >= items.length) return
    ;[items[idx], items[targetIdx]] = [items[targetIdx], items[idx]]
    void persist({ ...config, items: items.map((item, i) => ({ ...item, order: i })) })
  }, [config, persist])

  const toggleItemEnabled = useCallback((itemId: string, type: FloatingAdSourceType) => {
    void persist({
      ...config,
      items: (config.items ?? []).map((i) => (i.id === itemId && i.type === type ? { ...i, enabled: !i.enabled } : i)),
    })
  }, [config, persist])

  const openEditItem = useCallback((item: FloatingAdItem) => {
    setEditingItem({ ...item })
  }, [])

  const closeEditItem = useCallback(() => {
    setEditingItem(null)
  }, [])

  const saveEditItem = useCallback(() => {
    if (!editingItem) return
    void persist({
      ...config,
      items: (config.items ?? []).map((i) => (i.id === editingItem.id && i.type === editingItem.type ? { ...editingItem } : i)),
    })
    setEditingItem(null)
  }, [editingItem, config, persist])

  // Handle edit form changes
  const handleEditChange = useCallback((field: keyof FloatingAdItem, value: string | boolean) => {
    if (!editingItem) return
    setEditingItem((prev) => (prev ? { ...prev, [field]: value } : null))
  }, [editingItem])

  // R215: ช่องตัวเลขมาสคอต (ขนาด/ตำแหน่ง) — เว้นว่าง = ค่าอัตโนมัติเดิม (undefined)
  const handleEditMascotNumber = useCallback((field: 'mascotSizePct' | 'mascotPos', raw: string) => {
    if (!editingItem) return
    const trimmed = raw.trim()
    const n = trimmed === '' ? NaN : Math.trunc(Number(trimmed))
    const value = Number.isFinite(n) ? n : undefined
    setEditingItem((prev) => (prev ? { ...prev, [field]: value } : null))
  }, [editingItem])

  // R205 เฟส F: Preview ใช้ resolver ตัวเดียวกับหน้าร้าน (เดิมประกอบจาก config.items ล้วน
  // → เห็นการ์ดใน Preview ทั้งที่หน้าร้านไม่แสดงเพราะยังไม่อนุมัติ/โปรปิด/หมดช่วงเวลา)
  // FIX React #310: hook ต้องเรียกก่อน early return… ด้านล่าง — เดิม useMemo นี้อยู่หลัง
  // `if (isLoading) return` ทำให้ render รอบโหลดเสร็จเรียก hook เพิ่ม 1 ตัว → หน้าแอดมินพังทั้งแท็บ
  const approvedApprovalIds = useMemo(
    () => new Set([...approvalById].filter(([, s]) => s === 'approved').map(([id]) => id)),
    [approvalById],
  )

  if (isLoading) return <div className="text-center py-8 text-brand-muted">กำลังโหลดข้อมูลโฆษณาลอย…</div>

  const displayItems = getDisplayItems()
  const typeLabels: Record<FloatingAdSourceType, string> = { promotion: 'โปรโมชั่น', post: 'กิจกรรม', product: 'เมนูแนะนำ', menu: 'ภาพเมนู AI', ai: 'ภาพ AI เจน' }
  const typeIcons: Record<FloatingAdSourceType, string> = { promotion: '🎁', post: '📝', product: '🍽️', menu: '🍳', ai: '🖼️' }
  const resolvedLive = resolveFloatingAdCards({
    config,
    catalog: { promotions: allPromotions, products: allProducts, posts: allPosts, menu: menuCatalog, ai: aiCatalog },
    todayKey: bangkokDateKey(),
    approvedImages,
    approvedApprovalIds,
  })
  const previewPromos: FloatingBannerPromo[] = resolvedLive.map((c) => ({
    id: c.id,
    title: c.title,
    description: c.description ?? '',
    image: c.image ?? '',
    sourceType: c.sourceType,
    href: c.href,
    coupon: c.coupon,
    mascot: c.mascot,
    mascotSizePct: c.mascotSizePct,
    mascotPos: c.mascotPos,
  }))
  const liveCardIds = new Set(resolvedLive.map((c) => c.id))
  const cardIdOf = (item: FloatingAdItem) =>
    `${item.type === 'promotion' ? 'promo' : item.type === 'product' ? 'prod' : item.type === 'menu' ? 'menu' : item.type === 'ai' ? 'ai' : 'post'}-${item.id}`
  /** เหตุผลที่การ์ดที่บันทึกไว้ยังไม่แสดงหน้าร้าน (null = กำลังแสดงอยู่) */
  const itemBlockReason = (item: FloatingAdItem): string | null => {
    if (liveCardIds.has(cardIdOf(item))) return null
    if (!item.enabled) return 'ปิดการ์ดนี้อยู่'
    const src = (available[item.type] ?? []).find((s) => s.id === item.id)
    if (src?.reason) return src.reason
    if (!src) return 'ต้นทางถูกลบหรือเปลี่ยนไปแล้ว'
    return 'เงื่อนไขยังไม่ครบ'
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* R205 เฟส F: สรุปสดจาก resolver — เห็นทันทีว่าตอนนี้หน้าร้านแสดงจริงกี่ใบ */}
      <div className="card" data-testid="floating-live-summary">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-brand-accent">🪧 โฆษณาลอยบนหน้าแรก</span>
          <span className={`badge ${config.enabled ? 'badge-success' : 'badge-danger'}`}>{config.enabled ? 'เปิดใช้งานรวม' : 'ปิดทั้งระบบ'}</span>
          <span className="badge badge-info" data-testid="floating-live-count">แสดงจริงตอนนี้ {resolvedLive.length} ใบ (สูงสุด {config.maxCount})</span>
        </div>
        <p className="text-xs text-brand-muted mt-2">
          การ์ดจะลอยหน้าแรกเมื่อครบเงื่อนไข: เปิดการ์ด + ต้นทางถูกต้อง (โปรเปิดใช้/อยู่ในช่วงเวลา/ผ่านอนุมัติ หรือโพสต์เผยแพร่แล้ว/เมนูไม่ปิดขาย) — ใบที่ยังไม่ขึ้นจะมีเหตุผลกำกับในตารางด้านล่าง
        </p>
      </div>

      {/* Section A: Overview Settings */}
      <div className="card space-y-6">
        <h3 className="font-bold text-brand-accent text-lg">⚙️ การตั้งค่าภาพรวม</h3>

        <div className="space-y-4">
          {/* Enable toggle + maxCount */}
          <div className="flex items-center gap-4 flex-wrap">
            <ToggleSwitch
              checked={config.enabled}
              onChange={(v) => updateConfig('enabled', v)}
              label={config.enabled ? 'เปิดใช้งานโฆษณาลอย' : 'ปิดโฆษณาลอยทั้งหมด'}
            />
            <div className="flex items-center gap-2 ml-auto">
              <label className="text-sm text-brand-text">จำนวนสูงสุด:</label>
              <input
                type="number"
                min="1"
                max="5"
                value={config.maxCount}
                onChange={(e) => updateConfig('maxCount', Math.min(Math.max(parseInt(e.target.value) || 1, 1), 5))}
                className="w-20 px-2 py-1 border border-brand-border rounded text-sm text-brand-text bg-brand-surface"
              />
            </div>
          </div>

          {/* Background Image */}
          <div className="space-y-2">
            <label className="text-sm text-brand-text">รูปพื้นหลัง Overlay (optional):</label>
            <input
              type="text"
              value={config.backgroundImage ?? ''}
              onChange={(e) => updateConfig('backgroundImage', e.target.value || undefined)}
              placeholder="https://example.com/bg.jpg — หรือเว้นว่างเพื่อใช้มาสคอต/รูปการ์ดเอง"
              className="w-full px-3 py-2 border border-brand-border rounded text-sm text-brand-text bg-brand-surface"
            />
            <p className="text-xs text-brand-muted">URL รูปภาพพื้นหลังเดียวสำหรับ overlay ทั้งหมด (optional)</p>
          </div>

          {/* R205 เฟส F: ตัดการ์ดสวิตช์แยกแหล่งออก — ตัวตัดสินหน้าร้านไม่เคยอ่าน enabled/maxItems รายแหล่ง
              (ปิดแหล่งแล้วยังแสดง) เหลือ "จำนวนสูงสุดรวม" ตัวเดียวตามความจริงของการแสดงผล */}
          <p className="text-xs text-brand-muted">
            จำนวนสูงสุดด้านบนคือเพดานรวมทุกแหล่ง · การ์ดแต่ละใบเปิด/ปิดและลำดับจัดการในตารางด้านล่าง (บันทึกอัตโนมัติ)
          </p>

          <button
            onClick={handleSave}
            disabled={isSaving}
            className="w-full md:w-auto px-6 py-3 bg-brand-primary text-white rounded-lg font-medium hover:bg-brand-primary/90 disabled:opacity-50 transition-colors"
          >
            {isSaving ? 'กำลังบันทึก…' : '💾 บันทึกการตั้งค่าทั้งหมด'}
          </button>
        </div>
      </div>

      {/* Section B: Card Management */}
      <div className="card space-y-6">
        <h3 className="font-bold text-brand-accent text-lg">🃏 จัดการการ์ดโฆษณาลอย (เรียงลำดับการแสดงผล)</h3>
        <p className="text-sm text-brand-muted">ลากลำดับ (ปุ่ม ↑/↓) • สลับเปิด/ปิดต่อการ์ด • แก้ไขหัวข้อ/คำอธิบาย/รูป (override) • นำออกจากรายการ</p>
        <p className="text-xs text-brand-muted">💾 เพิ่ม/ย้าย/เปิด-ปิด/นำออก/แก้ไขการ์ด <b>บันทึกอัตโนมัติทันที</b> ไม่ต้องเลื่อนไปกดบันทึกด้านบน (ปุ่มบันทึกด้านบนใช้สำหรับค่าภาพรวม: เปิดระบบ/จำนวนสูงสุด/รูปพื้นหลัง)</p>

        {displayItems.length === 0 && (
          <div className="text-center py-8 text-brand-muted">
            ยังไม่มีการ์ดที่เลือก — กดเพิ่มจาก "รายการว่าง" ด้านล่าง
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-brand-muted border-b border-brand-border">
                <th className="pb-2 pr-4 w-10">ลำดับ</th>
                <th className="pb-2 pr-4 w-10">เปิด</th>
                <th className="pb-2 pr-4 w-16">รูป</th>
                <th className="pb-2 pr-4">ประเภท</th>
                <th className="pb-2 pr-4">หัวข้อ</th>
                <th className="pb-2 pr-4">คำอธิบาย</th>
                <th className="pb-2 pr-4 w-28">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {displayItems.map((item, idx) => (
                <tr key={`${item.type}-${item.id}`} className="border-b border-brand-border/50 hover:bg-brand-bg/50">
                  <td className="py-3 pr-4 text-center text-brand-muted">
                    <span className="font-mono">{idx + 1}</span>
                    <div className="flex flex-col gap-1 mt-1">
                      <button
                        onClick={() => moveItem(item.id, item.type, 'up')}
                        disabled={idx === 0}
                        className="text-xs text-brand-accent hover:text-brand-accent/70 disabled:opacity-30"
                        title="เลื่อนขึ้น"
                      >
                        ↑
                      </button>
                      <button
                        onClick={() => moveItem(item.id, item.type, 'down')}
                        disabled={idx === displayItems.length - 1}
                        className="text-xs text-brand-accent hover:text-brand-accent/70 disabled:opacity-30"
                        title="เลื่อนลง"
                      >
                        ↓
                      </button>
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-center">
                    <ToggleSwitch
                      checked={item.enabled}
                      onChange={() => toggleItemEnabled(item.id, item.type)}
                      label=""
                    />
                  </td>
                  <td className="py-3 pr-4">
                    {item.image ? (
                      <img src={item.image} alt={item.title} className="w-12 h-12 rounded-lg object-cover border border-brand-border" />
                    ) : (
                      <div className="w-12 h-12 rounded-lg border border-brand-border bg-brand-surface flex items-center justify-center text-2xl">
                        {typeIcons[item.type]}
                      </div>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-brand-accent/10 text-brand-accent border border-brand-accent/20">
                      {typeIcons[item.type]} {typeLabels[item.type]}
                    </span>
                  </td>
                  <td className="py-3 pr-4 max-w-xs font-medium text-brand-text">
                    <div className="truncate">{item.title ?? item.sourceItem?.title ?? '—'}</div>
                    {itemBlockReason(item) && (
                      <div className="text-[11px] text-amber-600 font-normal" data-testid={`floating-item-reason-${item.type}-${item.id}`}>⚠️ ยังไม่แสดง: {itemBlockReason(item)}</div>
                    )}
                  </td>
                  <td className="py-3 pr-4 max-w-md truncate text-brand-muted">
                    {item.description ?? item.sourceItem?.description ?? '—'}
                  </td>
                  <td className="py-3 pr-4">
                    <div className="flex gap-1">
                      <button
                        onClick={() => openEditItem(item)}
                        className="px-2 py-1 text-xs bg-brand-surface border border-brand-border rounded hover:bg-brand-bg text-brand-text"
                      >
                        ✏️ แก้ไข
                      </button>
                      <button
                        onClick={() => removeItem(item.id, item.type)}
                        className="px-2 py-1 text-xs bg-red-50 border border-red-200 rounded hover:bg-red-100 text-red-700"
                      >
                        🗑️ นำออก
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Available Pool — R205 เฟส F: เห็นทุกแหล่งแบบโปร่งใส (จาง+เหตุผล) ไม่กรองเงียบหาย + ค้นหาได้ */}
        <div className="pt-4 border-t border-brand-border">
          <h4 className="font-medium text-brand-text mb-1">รายการทั้งหมดให้เลือก (ทุกแหล่ง)</h4>
          <p className="text-xs text-brand-muted mb-3">รายการที่ยังไม่เข้าเงื่อนไขแสดงแบบจางพร้อมเหตุผลกำกับ — แก้ต้นเหตุแล้วการ์ดจะขึ้นเอง · โปรที่รออนุมัติเพิ่มไว้ก่อนได้ จะแสดงเมื่ออนุมัติ</p>
          <input
            className="input mb-3"
            value={poolQuery}
            onChange={(e) => setPoolQuery(e.target.value)}
            placeholder="🔍 ค้นหารายการ (ชื่อ/รายละเอียด/รหัสโค้ด)…"
            data-testid="floating-pool-search"
          />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {(['promotion', 'post', 'product', 'menu', 'ai'] as FloatingAdSourceType[]).map((source) => {
              const pool = getAvailablePool(source)
              return (
                <div key={source} className="card p-3 max-h-80 overflow-y-auto">
                  <h5 className="font-medium text-brand-text mb-2 flex items-center gap-1">
                    {typeIcons[source]} {typeLabels[source]} ({pool.length})
                  </h5>
                  {pool.length === 0 ? (
                    <p className="text-sm text-brand-muted text-center py-4">— ไม่มีรายการ —</p>
                  ) : (
                    <div className="space-y-2">
                      {pool.map((src) => (
                        <button
                          key={src.id}
                          onClick={() => addItem(src)}
                          disabled={src.canAdd === false}
                          className="w-full text-left p-2 border border-brand-border rounded hover:bg-brand-bg transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                          data-testid={`floating-pool-${src.type}-${src.id}`}
                        >
                          <img
                            src={src.image}
                            alt={src.title}
                            className="w-8 h-8 rounded object-cover border border-brand-border"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-brand-text truncate">{src.title}</p>
                            <p className="text-xs text-brand-muted truncate">{src.description || 'ไม่มีคำอธิบาย'}</p>
                            {src.meta && <p className="text-[11px] text-brand-muted/80 truncate">{src.meta}</p>}
                            {src.reason && <p className="text-[11px] text-amber-600 truncate">{src.reason}</p>}
                          </div>
                          <span className="text-xs text-brand-accent">{src.canAdd === false ? '—' : '+ เพิ่ม'}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Section C: Preview — ใช้การ์ดจริง (pointer-events: none) */}
      <div className="card space-y-4">
        <h3 className="font-bold text-brand-accent text-lg">👁️ ตัวอย่างจริงที่จะแสดงหน้าแรก (Preview)</h3>
        <p className="text-sm text-brand-muted">ใช้ตัวตัดสินชุดเดียวกับหน้าร้าน — เห็นเฉพาะการ์ดที่จะแสดงจริงตอนนี้ (ผ่านอนุมัติ/เปิดใช้/อยู่ในช่วงเวลา) · การ์ดที่ยังไม่ขึ้นดูเหตุผลในตารางด้านบน</p>
        <div
          className="relative border border-brand-border rounded overflow-hidden"
          style={config.backgroundImage ? { backgroundImage: `url(${config.backgroundImage})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
        >
          <div className="flad-stack p-4" style={{ pointerEvents: 'none' }}>
            {previewPromos.length === 0 ? (
              <p className="text-center py-8 text-brand-muted">ตอนนี้ไม่มีการ์ดที่จะแสดงจริง (เปิดระบบ/เงื่อนไขต้นทาง/คิวอนุมัติ ยังไม่ครบ — ดูเหตุผลรายใบในตารางจัดการการ์ดด้านบน)</p>
            ) : (
              previewPromos.map((promo, idx) => (
                <FloatingAdCard key={promo.id} promo={promo} pos={idx} />
              ))
            )}
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-brand-surface rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="font-bold text-lg text-brand-text">✏️ แก้ไขการ์ด: {editingItem.title}</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm text-brand-text mb-1">หัวข้อ (override)</label>
                <input
                  type="text"
                  value={editingItem.title ?? ''}
                  onChange={(e) => handleEditChange('title', e.target.value)}
                  className="w-full px-3 py-2 border border-brand-border rounded text-sm text-brand-text bg-brand-surface"
                  placeholder="ใช้หัวข้อต้นฉบับ"
                />
              </div>
              <div>
                <label className="block text-sm text-brand-text mb-1">คำอธิบาย (override)</label>
                <textarea
                  value={editingItem.description ?? ''}
                  onChange={(e) => handleEditChange('description', e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 border border-brand-border rounded text-sm text-brand-text bg-brand-surface"
                  placeholder="ใช้คำอธิบายต้นฉบับ"
                />
              </div>
              <div>
                <label className="block text-sm text-brand-text mb-1">URL รูปภาพ (override)</label>
                <input
                  type="text"
                  value={editingItem.image ?? ''}
                  onChange={(e) => handleEditChange('image', e.target.value)}
                  className="w-full px-3 py-2 border border-brand-border rounded text-sm text-brand-text bg-brand-surface"
                  placeholder="ใช้รูปต้นฉบับ"
                />
              </div>
              {/* R215 (Owner): มาสคอตที่ประกอบบนรูป — กำหนดขนาด/ตำแหน่งให้พอดีกับภาพที่เจนต่อการ์ด */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-brand-text mb-1">ขนาดมาสคอตบนรูป (%)</label>
                  <input
                    type="number"
                    min={12}
                    max={80}
                    value={editingItem.mascotSizePct ?? ''}
                    onChange={(e) => handleEditMascotNumber('mascotSizePct', e.target.value)}
                    className="w-full px-3 py-2 border border-brand-border rounded text-sm text-brand-text bg-brand-surface"
                    placeholder="46 = ค่าเดิม"
                    data-testid="floating-edit-mascot-size"
                  />
                  <p className="text-[11px] text-brand-muted mt-1">12–80 · เว้นว่าง = 46% เดิม</p>
                </div>
                <div>
                  <label className="block text-sm text-brand-text mb-1">ตำแหน่งมาสคอต</label>
                  <select
                    value={editingItem.mascotPos ?? ''}
                    onChange={(e) => handleEditMascotNumber('mascotPos', e.target.value)}
                    className="w-full px-3 py-2 border border-brand-border rounded text-sm text-brand-text bg-brand-surface"
                    data-testid="floating-edit-mascot-pos"
                  >
                    <option value="">สลับอัตโนมัติ (เดิม)</option>
                    <option value="0">ขวาล่าง</option>
                    <option value="1">ซ้ายล่าง</option>
                    <option value="2">ขวาบน</option>
                    <option value="3">ซ้ายบน</option>
                  </select>
                  <p className="text-[11px] text-brand-muted mt-1">ปกติสลับมุมตามลำดับการ์ด — เลือกตรึงมุมได้</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="edit-enabled"
                  checked={editingItem.enabled}
                  onChange={(e) => handleEditChange('enabled', e.target.checked)}
                  className="w-4 h-4 accent-brand-accent"
                />
                <label htmlFor="edit-enabled" className="text-sm text-brand-text">เปิดใช้งานการ์ดนี้</label>
              </div>
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <button
                onClick={closeEditItem}
                className="px-4 py-2 border border-brand-border rounded text-sm text-brand-text hover:bg-brand-bg"
              >
                ยกเลิก
              </button>
              <button
                onClick={saveEditItem}
                className="px-4 py-2 bg-brand-accent text-white rounded text-sm hover:bg-brand-accent/90"
              >
                บันทึก
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}