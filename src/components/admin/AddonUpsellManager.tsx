// ============================================
// Bite Me Baby — R152/R154: แท็บ "➕ แอดออน & อัพเซล" (จัดการรวมใน MenuHub)
// ============================================
// โซน A (R154) = คลังแอดออน (relational) + ชิปผูกเมนู (กดผูก/ถอด) + นำเข้าจาก JSON เดิม
//   ข้อมูลแอดออนอยู่ addon_groups/addons/product_addon_groups (แก้ได้ที่โซน A ทั้งหมด)
//   products.addons (JSON) เป็น snapshot ราคาจริงที่ compose เขียนอัตโนมัติ (ห้ามแก้เอง)
// โซน B = อัพเซล (business_settings.upsell_config) — ของเดิมจาก R152 คงเดิม
// สิทธิ์ = เขียนได้เฉพาะแอดมิน/เจ้าขององค์กร (อ่านอย่างเดียวสำหรับ kitchen/inventory)
// ============================================

import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { getProducts } from '@/lib/bmbAdminApi_products'
import { getCategoriesAdmin } from '@/lib/bmbAdminApi_products'
import { getBusinessSettings, setBusinessSetting } from '@/lib/bmbAdminApi_settings'
import { writeAuditLog } from '@/lib/auditLog'
import { showToast } from '@/components/ui/ToastContainer'
import { ToggleSwitch } from '@/components/admin/ToggleSwitch'
import { AddonsEditor, emptyAddonGroup, type AddonDraft } from '@/components/admin/AddonsEditor'
import { AddonMarginPolicyCard } from '@/components/admin/AddonMarginPolicyCard'
import {
  listAddonLibrary,
  createGroup,
  updateGroup,
  softDeleteGroup,
  hardDeleteGroup,
  createOption,
  updateOption,
  deleteOption,
  linkGroup,
  unlinkGroup,
  importAddonsFromProducts,
  recomposeProductsForGroup,
  type AddonLibrary,
} from '@/lib/bmbAdminApi_addonLibrary'
import { useAuthStore } from '@/store/authStore'
import {
  UPSELL_CONFIG_KEY,
  DEFAULT_UPSELL_CONFIG,
  parseUpsellConfig,
  collectAddonGroups,
  type UpsellConfig,
} from '@/lib/upsellConfig'
import type { Product, ProductCategory, AddonGroup } from '@/types'

function num(v: unknown, def = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : def
}

/** คำนวณราคาที่จะโชว์ใน UI (promo_price > 0 ใช้ promo, มิฉะนั้นใช้ price) */
function displayPrice(group: AddonGroup): number {
  return num(group.promo_price) > 0 ? num(group.promo_price) : num(group.price)
}

/** แปลงกลุ่มคลัง + ตัวเลือก เป็น AddonDraft เดียว (สำหรับโหลดเข้า AddonsEditor) */
function groupToDraft(group: AddonGroup, lib: AddonLibrary): AddonDraft {
  const opts = lib.options
    .filter((o) => String(o.addon_group_id) === String(group.id))
    .sort((a, b) => num(a.sort_order) - num(b.sort_order))
  const optionPrices: Record<string, number> = {}
  for (const o of opts) if (num(o.price) > 0) optionPrices[String(o.name)] = num(o.price)
  return {
    id: group.id,
    name: group.name,
    price: num(group.price),
    type: group.type,
    options: opts.map((o) => String(o.name)),
    max_selections: Math.max(1, num(group.max_selections, 1)),
    promo_price: num(group.promo_price),
    cost: num(group.cost),
    margin_weight: num(group.margin_weight),
    option_prices: optionPrices,
    is_active: group.is_active !== false,
    cross_sell: group.cross_sell !== false,
    max_len: num(group.max_len),
  }
}

export function AddonUpsellManager() {
  const role = useAuthStore((s) => s.role)
  // RLS เขียน products/addon_* ได้เฉพาะ is_tenant_admin (m071)
  const canManage = role === 'admin' || role === 'tenant_admin'

  const [products, setProducts] = useState<Product[]>([])
  const [cats, setCats] = useState<ProductCategory[]>([])
  const [cfg, setCfg] = useState<UpsellConfig>({ ...DEFAULT_UPSELL_CONFIG })
  const [loading, setLoading] = useState(true)
  const [savingCfg, setSavingCfg] = useState(false)

  // ── โซน A: คลังแอดออน + ชิปผูกเมนู ──
  const [lib, setLib] = useState<AddonLibrary>({ groups: [], options: [], links: [] })
  const [pickId, setPickId] = useState('')
  const [busy, setBusy] = useState(false)
  // การแก้กลุ่มในคลัง (null = กำลังไม่แก้)
  const [editGroupId, setEditGroupId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<AddonDraft | null>(null)
  const [savingGroup, setSavingGroup] = useState(false)

  // ── โซน B: ตัวเลือกสินค้าอัพเซล ──
  const [pickerId, setPickerId] = useState('')
  const [pairMain, setPairMain] = useState('')
  const [pairPick, setPairPick] = useState('')

  useEffect(() => {
    let alive = true
    void (async () => {
      const [prods, allCats, settings, library] = await Promise.all([
        getProducts().catch(() => [] as Product[]),
        getCategoriesAdmin().catch(() => [] as ProductCategory[]),
        getBusinessSettings().catch(() => ({}) as Record<string, unknown>),
        listAddonLibrary().catch(() => ({ groups: [], options: [], links: [] } as AddonLibrary)),
      ])
      if (!alive) return
      setProducts(prods)
      setCats(allCats)
      setCfg(parseUpsellConfig(settings?.[UPSELL_CONFIG_KEY]))
      setLib(library)
      setLoading(false)
    })()
    return () => { alive = false }
  }, [])

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const catLabel = useMemo(() => {
    const m = new Map<string, string>()
    for (const c of cats) m.set(c.id, `${c.icon ? c.icon + ' ' : ''}${c.name}`)
    return m
  }, [cats])

  const groups = useMemo(() => {
    const out: Array<{ label: string; items: Product[] }> = []
    for (const c of [...cats].filter((x) => !x.archived).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))) {
      const items = products.filter((p) => p.category_id === c.id && !(p as unknown as Record<string, unknown>).archived)
      if (items.length > 0) out.push({ label: catLabel.get(c.id) ?? c.name, items })
    }
    return out
  }, [products, cats, catLabel])

  const addonGroups = useMemo(() => collectAddonGroups(products), [products])
  const selected = byId.get(pickId) ?? null

  const linkedIds = useMemo(
    () => new Set(lib.links.filter((l) => String(l.product_id) === String(pickId)).map((l) => String(l.addon_group_id))),
    [lib.links, pickId],
  )

  async function reloadLibrary() {
    const fresh = await listAddonLibrary().catch(() => null)
    if (fresh) setLib(fresh)
  }

  function chooseProduct(id: string) {
    setPickId(id)
    setEditGroupId(null)
    setEditDraft(null)
  }

  // ── ชิปผูก/ถอดกลุ่ม (โซน A) ──
  async function toggleLink(groupId: string) {
    if (!pickId) { showToast('เลือกเมนูก่อน', 'info'); return }
    if (!canManage) { showToast('สิทธิ์: อ่านอย่างเดียว', 'warning'); return }
    setBusy(true)
    const isLinked = linkedIds.has(groupId)
    const ok = isLinked ? await unlinkGroup(pickId, groupId) : await linkGroup(pickId, groupId)
    setBusy(false)
    if (!ok) { showToast('ผูก/ถอดแอดออนไม่สำเร็จ — ลองใหม่', 'error'); return }
    await reloadLibrary()
    setProducts((prev) => prev.map((p) => (p.id === pickId ? { ...p } : p)))
    showToast(isLinked ? 'ถอดกลุ่มออกจากเมนูแล้ว' : 'ผูกกลุ่มเข้าเมนูแล้ว', 'success')
  }

  // ── คลัง: เริ่มแก้/สร้าง/ทำซ้ำ/ลบ ──
  function startNewGroup() {
    setEditGroupId(null)
    setEditDraft(emptyAddonGroup())
  }
  function editGroup(g: AddonGroup) {
    setEditGroupId(g.id)
    setEditDraft(groupToDraft(g, lib))
  }
  async function duplicateGroup(g: AddonGroup) {
    if (!canManage) { showToast('สิทธิ์: อ่านอย่างเดียว', 'warning'); return }
    setBusy(true)
    const created = await createGroup({
      name: `${g.name} (สำเนา)`,
      type: g.type,
      price: num(g.price),
      max_selections: Math.max(1, num(g.max_selections, 1)),
      promo_price: num(g.promo_price),
      cost: num(g.cost),
      margin_weight: num(g.margin_weight),
      cross_sell: g.cross_sell !== false,
      max_len: num(g.max_len),
      sort_order: lib.groups.length,
    })
    if (created) {
      const opts = lib.options.filter((o) => String(o.addon_group_id) === String(g.id)).sort((a, b) => num(a.sort_order) - num(b.sort_order))
      for (let i = 0; i < opts.length; i++) {
        await createOption(created.id, { name: String(opts[i].name), price: num(opts[i].price), sort_order: i })
      }
    }
    setBusy(false)
    await reloadLibrary()
    showToast(created ? 'ทำซ้ำกลุ่มแล้ว' : 'ทำซ้ำไม่สำเร็จ', created ? 'success' : 'error')
  }
  async function removeGroup(g: AddonGroup) {
    if (!canManage) { showToast('สิทธิ์: อ่านอย่างเดียว', 'warning'); return }
    setBusy(true)
    const hasLinks = linkedCount(g) > 0
    const ok = hasLinks ? await softDeleteGroup(g.id) : await hardDeleteGroup(g.id)
    setBusy(false)
    if (editGroupId === g.id) { setEditGroupId(null); setEditDraft(null) }
    await reloadLibrary()
    showToast(ok ? (hasLinks ? 'ปิดกลุ่มแล้ว (ยังมีลิงก์)' : 'ลบกลุ่มถาวรแล้ว') : 'ลบไม่สำเร็จ', ok ? 'success' : 'error')
  }

  async function forceHardDeleteGroup(g: AddonGroup) {
    if (!canManage) { showToast('สิทธิ์: อ่านอย่างเดียว', 'warning'); return }
    if (linkedCount(g) === 0) { showToast('กลุ่มนี้ไม่มีลิงก์ — ใช้ปุ่ม "ลบ" ธรรมดาได้เลย', 'info'); return }
    if (!confirm(`⚠️ ยืนยันลบถาวร?\nกลุ่ม "${g.name}" มีลิงก์กับ ${linkedCount(g)} เมนู\nจะถอดลิงก์ทั้งหมด แล้วลบกลุ่มและตัวเลือกทิ้งเลย (ไม่สามารถกู้คืนได้)`)) return
    setBusy(true)
    const ok = await hardDeleteGroup(g.id)
    setBusy(false)
    if (editGroupId === g.id) { setEditGroupId(null); setEditDraft(null) }
    await reloadLibrary()
    showToast(ok ? 'ลบกลุ่มถาวรแล้ว (ถอดลิงก์ครบแล้ว)' : 'ลบไม่สำเร็จ', ok ? 'success' : 'error')
  }

  // ── คลัง: บันทึกกลุ่มที่แก้ (สร้างใหม่ หรือ อัปเดต + sync ตัวเลือก) ──
  async function saveGroup() {
    if (!editDraft) return
    if (!canManage) { showToast('สิทธิ์: อ่านอย่างเดียว', 'warning'); return }
    const name = editDraft.name.trim()
    if (!name) { showToast('กรุณาใส่ชื่อกลุ่ม', 'warning'); return }
    setSavingGroup(true)
    const optNames = editDraft.options.map((o) => o.trim()).filter((o) => o !== '')
    const table = editDraft.option_prices || {}

    if (editGroupId) {
      const updated = await updateGroup(editGroupId, {
        name,
        type: editDraft.type,
        price: num(editDraft.price),
        max_selections: Math.max(1, num(editDraft.max_selections, 1)),
        promo_price: num(editDraft.promo_price),
        cost: num(editDraft.cost),
        margin_weight: num(editDraft.margin_weight),
        cross_sell: editDraft.cross_sell !== false,
        max_len: num(editDraft.max_len),
      })
      if (updated) {
        // sync ตัวเลือก: ลบของเดิมทั้งหมด แล้วสร้างใหม่จาก draft  (ให้ตรงกับ draft)
        const existing = lib.options.filter((o) => String(o.addon_group_id) === String(editGroupId))
        for (const o of existing) await deleteOption(o.id)
        for (let i = 0; i < optNames.length; i++) {
          await createOption(editGroupId, { name: optNames[i], price: num(table[optNames[i]]), sort_order: i })
        }
      }
    } else {
      const created = await createGroup({
        name,
        type: editDraft.type,
        price: num(editDraft.price),
        max_selections: Math.max(1, num(editDraft.max_selections, 1)),
        promo_price: num(editDraft.promo_price),
        cost: num(editDraft.cost),
        margin_weight: num(editDraft.margin_weight),
        cross_sell: editDraft.cross_sell !== false,
        max_len: num(editDraft.max_len),
        sort_order: lib.groups.length,
      })
      if (created) {
        for (let i = 0; i < optNames.length; i++) {
          await createOption(created.id, { name: optNames[i], price: num(table[optNames[i]]), sort_order: i })
        }
      }
    }
    setSavingGroup(false)
    setEditGroupId(null)
    setEditDraft(null)
    await reloadLibrary()
    showToast('บันทึกกลุ่มในคลังแล้ว — เมนูที่ผูกจะอัปเดตตามทันที', 'success')
  }

  // ── นำเข้า JSON เดิมเข้าคลัง (idempotent) ──
  async function runImport() {
    if (!canManage) { showToast('สิทธิ์: อ่านอย่างเดียว', 'warning'); return }
    setBusy(true)
    const res = await importAddonsFromProducts()
    setBusy(false)
    await reloadLibrary()
    setProducts(await getProducts().catch(() => products))
    showToast(`นำเข้าแล้ว: กลุ่ม ${res.groups} · ตัวเลือก ${res.options} · ลิงก์ ${res.links}${res.skipped ? ` · ข้าม ${res.skipped}` : ''}`, 'success')
  }

  // ── Recompose ทั้งร้าน: เขียน products.addons ใหม่จากคลังสำหรับทุกเมนู ──
  async function recomposeAll() {
    if (!canManage) { showToast('สิทธิ์: อ่านอย่างเดียว', 'warning'); return }
    setBusy(true)
    const lib = await listAddonLibrary()
    let okCount = 0
    for (const g of lib.groups) {
      try {
        await recomposeProductsForGroup(g.id)
        okCount++
      } catch {
        // ignore error, count only success
      }
    }
    setBusy(false)
    await reloadLibrary()
    setProducts(await getProducts().catch(() => products))
    showToast(`Recompose เสร็จ: อัปเดต ${okCount}/${lib.groups.length} กลุ่ม`, 'success')
  }

  function toggleDisabled(id: string) {
    setCfg((c) => ({
      ...c,
      disabledIds: c.disabledIds.includes(id) ? c.disabledIds.filter((x) => x !== id) : [...c.disabledIds, id],
    }))
  }

  function addUpsell(id: string) {
    if (!id) return
    if (pairMain) {
      const cur = cfg.perProduct[pairMain] ?? []
      if (cur.includes(id)) { showToast('อยู่ในรายการคู่นี้แล้ว', 'info'); return }
      setCfg((c) => ({ ...c, perProduct: { ...c.perProduct, [pairMain]: [...cur, id] } }))
      setPairPick('')
      return
    }
    if (cfg.productIds.includes(id)) { showToast('อยู่ในรายการแล้ว', 'info'); return }
    setCfg((c) => ({ ...c, productIds: [...c.productIds, id] }))
    setPickerId('')
  }

  function removeUpsell(id: string) {
    if (pairMain) {
      const cur = cfg.perProduct[pairMain] ?? []
      setCfg((c) => ({ ...c, perProduct: { ...c.perProduct, [pairMain]: cur.filter((x) => x !== id) } }))
      return
    }
    setCfg((c) => ({ ...c, productIds: c.productIds.filter((x) => x !== id), disabledIds: c.disabledIds.filter((x) => x !== id) }))
  }

  async function saveConfig() {
    if (!canManage) { showToast('สิทธิ์: อ่านอย่างเดียว', 'warning'); return }
    if (!cfg.title.trim()) { showToast('กรุณาใส่หัวข้อที่โชว์หน้าลูกค้า', 'warning'); return }
    if (cfg.mode === 'manual' && cfg.productIds.length === 0 && Object.keys(cfg.perProduct).length === 0) {
      showToast('โหมดเลือกเอง: ต้องเลือกสินค้าอย่างน้อย 1 รายการ (หรือใช้โหมดอัตโนมัติ)', 'warning')
      return
    }
    setSavingCfg(true)
    const ok = await setBusinessSetting(UPSELL_CONFIG_KEY, cfg)
    setSavingCfg(false)
    if (!ok) { showToast('บันทึกค่าอัพเซลไม่สำเร็จ — ลองใหม่', 'error'); return }
    writeAuditLog({ action: 'settings_change', entity_type: UPSELL_CONFIG_KEY, description: 'บันทึกค่าอัพเซล/ครอสเซลล์', metadata: cfg })
    showToast('💾 บันทึกอัพเซลแล้ว — มีผลกับหน้าร้านรอบโหลดถัดไป', 'success')
  }

  function resetConfig() {
    setCfg(parseUpsellConfig(null))
    showToast('↺ คืนค่าเริ่มต้นแล้ว — กดบันทึกเพื่อใช้จริง', 'info')
  }

  if (loading) return <div className="text-sm text-brand-muted" data-testid="addon-upsell-loading">กำลังโหลด…</div>

  const pairList = pairMain ? (cfg.perProduct[pairMain] ?? []) : cfg.productIds
  const linkedCount = (g: AddonGroup) => lib.links.filter((l) => String(l.addon_group_id) === String(g.id)).length

  return (
    <div className="space-y-6" data-testid="addon-upsell-tab">
      {!canManage && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800" data-testid="addon-upsell-readonly">
          โหมดอ่านอย่างเดียว — บัญชีนี้แก้ไขแอดออน/อัพเซลไม่ได้ (ติดต่อผู้ดูแลร้าน)
        </div>
      )}

      {/* ───────── โซน A: คลังแอดออน + ชิปผูกเมนู ───────── */}
      <section className="card bg-brand-bg" data-testid="addon-zone">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h2 className="text-lg font-bold text-brand-accent">➕ แอดออน / แอดออน (ต่อเมนู)</h2>
          <Link to="/menu" target="_blank" className="btn btn-outline text-xs">ดูหน้าลูกค้า ↗</Link>
        </div>
        <p className="text-xs text-brand-muted mb-3">
          เลือกเมนู → กดชิปกลุ่มจากคลังเพื่อผูก/ถอดแอดออน · สร้าง/แก้/ลบกลุ่มได้ที่ส่วน “คลังแอดออน” ด้านล่าง
          การเปลี่ยนแปลงมีผลกับหน้าร้านรอบโหลดถัดไป (ออเดอร์เก่าใช้ราคาที่บันทึกไว้แล้ว)
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-brand-accent mb-1">เลือกเมนูที่จะตั้งแอดออน</label>
            <select
              className="input"
              data-testid="addon-manager-product-select"
              value={pickId}
              onChange={(e) => chooseProduct(e.target.value)}
            >
              <option value="">— เลือกเมนู —</option>
              {groups.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.items.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · ฿{p.price} · แอดออน {Array.isArray(p.addons) ? p.addons.length : 0} กลุ่ม
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            {selected ? (
              <Link
                to={`/admin/products?tab=products&edit=${encodeURIComponent(selected.id)}`}
                className="btn btn-outline text-sm w-full"
                data-testid="addon-manager-open-product"
              >
                ✏️ ไปที่การ์ดเมนูนี้
              </Link>
            ) : (
              <span className="text-xs text-brand-muted">เลือกเมนูก่อน เพื่อดู/แก้แอดออน</span>
            )}
          </div>
        </div>

        {selected ? (
          <div className="mb-3">
            <label className="block text-xs font-medium text-brand-accent mb-2">
              ผูกแอดออนเข้าเมนู “{selected.name}” (กดชิป = ผูก/ถอด)
            </label>
            {lib.groups.length === 0 ? (
              <p className="text-sm text-brand-muted italic">ยังไม่มีกลุ่มในคลัง — สร้างกลุ่มใหม่ด้านล่างหรือนำเข้าจาก products.addons</p>
            ) : (
              <div className={`flex flex-wrap gap-2 ${!canManage ? 'pointer-events-none opacity-70' : ''}`}>
                {lib.groups.map((g) => {
                  const on = linkedIds.has(g.id)
                  return (
                    <button
                      key={g.id}
                      type="button"
                      data-testid="addon-lib-chip"
                      aria-pressed={on}
                      disabled={busy || !canManage}
                      onClick={() => void toggleLink(g.id)}
                      className={`rounded-full border px-3 py-1 text-xs transition ${
                        on ? 'border-brand-primary bg-brand-primary text-white' : 'border-brand-border bg-white text-brand-accent hover:bg-brand-bg'
                      }`}
                    >
                      {on ? '✓ ' : ''}{g.name} · ฿{displayPrice(g)}
                    </button>
                  )
                })}
              </div>
            )}
            <div className="flex flex-wrap gap-2 mt-3">
              <button type="button" className="btn btn-outline text-xs" data-testid="addon-lib-new" disabled={!canManage} onClick={startNewGroup}>
                ➕ สร้างกลุ่มใหม่ในคลัง
              </button>
              <button type="button" className="btn btn-outline text-xs" data-testid="addon-lib-import" disabled={busy || !canManage} onClick={() => void runImport()}>
                📥 นำเข้าจาก products.addons
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-brand-muted italic">เลือกเมนูก่อน เพื่อผูกแอดออนเข้าเมนู</p>
        )}
      </section>

      {/* ───────── คลังแอดออน (library CRUD) ───────── */}
      <section className="card bg-brand-bg" data-testid="addon-library">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h2 className="text-lg font-bold text-brand-accent">📚 คลังแอดออน</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-outline text-xs" data-testid="addon-lib-new-2" disabled={!canManage} onClick={startNewGroup}>
              ➕ สร้างกลุ่มใหม่
            </button>
            <button type="button" className="btn btn-outline text-xs" data-testid="addon-lib-recompose-all" disabled={busy || !canManage} onClick={() => void recomposeAll()}>
              🔄 Recompose ทั้งร้าน
            </button>
          </div>
        </div>
        <p className="text-xs text-brand-muted mb-3">
          กลุ่ม/ตัวเลือกกลางของร้าน — แก้ที่นี่ครั้งเดียว เมนูที่ผูกกลุ่มนี้จะอัปเดตราคาตามทันที (ผ่าน compose)
        </p>

        {editDraft ? (
          <div className={`rounded-xl border border-brand-border bg-white p-3 ${!canManage ? 'pointer-events-none opacity-70' : ''}`}>
            <h3 className="font-bold text-brand-accent mb-2">{editGroupId ? 'แก้ไขกลุ่มในคลัง' : 'สร้างกลุ่มใหม่ในคลัง'}</h3>
            <AddonsEditor value={[editDraft]} onChange={(next) => setEditDraft(next[0] ?? null)} />
            <div className="flex gap-2 mt-3">
              <button
                type="button"
                className="btn btn-primary text-sm"
                data-testid="addon-manager-save"
                disabled={savingGroup || !canManage}
                onClick={() => void saveGroup()}
              >
                {savingGroup ? 'กำลังบันทึก…' : '💾 บันทึกกลุ่มในคลัง'}
              </button>
              <button type="button" className="btn btn-outline text-sm" onClick={() => { setEditGroupId(null); setEditDraft(null) }}>
                ยกเลิก
              </button>
            </div>
          </div>
        ) : lib.groups.length === 0 ? (
          <p className="text-sm text-brand-muted italic">ยังไม่มีกลุ่มในคลัง — กด “สร้างกลุ่มใหม่” หรือ “นำเข้าจาก products.addons”</p>
        ) : (
          <ul className="space-y-2" data-testid="addon-library-list">
            {lib.groups.map((g) => (
              <li key={g.id} className="rounded-xl border border-brand-border bg-white p-3 flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-brand-accent truncate">
                    {g.name} · ฿{displayPrice(g)} · {g.type === 'text' ? 'ข้อความ' : g.type === 'radio' ? 'Radio' : 'Checkbox'}
                    {g.is_active === false ? ' (ปิด)' : ''}
                  </p>
                  <p className="text-xs text-brand-muted">
                    ตัวเลือก {lib.options.filter((o) => String(o.addon_group_id) === String(g.id)).length} · ผูกใน {linkedCount(g)} เมนู
                  </p>
                </div>
                <div className={`flex gap-2 ${!canManage ? 'pointer-events-none opacity-60' : ''}`}>
                  <button type="button" className="btn btn-outline text-xs" data-testid="addon-lib-edit" disabled={!canManage} onClick={() => editGroup(g)}>✏️ แก้ไข</button>
                  <button type="button" className="btn btn-outline text-xs" data-testid="addon-lib-dup" disabled={busy || !canManage} onClick={() => void duplicateGroup(g)}>⧉ ทำซ้ำ</button>
                  {linkedCount(g) > 0 ? (
                    <>
                      <button type="button" className="btn btn-outline text-xs text-amber-600" data-testid="addon-lib-soft-del" disabled={busy || !canManage} onClick={() => void removeGroup(g)}>🚫 ปิดการใช้งาน</button>
                      <button type="button" className="btn btn-outline text-xs text-red-600" data-testid="addon-lib-hard-del" disabled={busy || !canManage} onClick={() => void forceHardDeleteGroup(g)}>🗑️ ลบถาวร</button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-outline text-xs text-red-500" data-testid="addon-lib-del" disabled={busy || !canManage} onClick={() => void removeGroup(g)}>🗑️ ลบ</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* กฎกำไรแอดออน (ของเดิม) */}
      <AddonMarginPolicyCard />

      {/* ───────── โซน B: อัพเซล ───────── */}
      <section className="card bg-brand-bg" data-testid="upsell-zone">
        <h2 className="text-lg font-bold text-brand-accent mb-1">🛍️ อัพเซล (สินค้าที่แนะนำให้ซื้อเพิ่ม)</h2>
        <p className="text-xs text-brand-muted mb-3">
          โหมดอัตโนมัติ = ใช้สินค้าที่ขายอยู่ทั้งหมด (สินค้าใหม่ขึ้นเอง) · โหมดเลือกเอง = เฉพาะรายการที่เลือก
          ผูกกับเมนูหลักเป็นรายคู่ได้ · รายการที่ปิดจะยังอยู่แต่ตัวเองไม่โชว์
        </p>

        <div className={canManage ? '' : 'pointer-events-none opacity-70'}>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end mb-3">
            <div className="flex items-center gap-3">
              <ToggleSwitch checked={cfg.enabled} onChange={(v) => setCfg({ ...cfg, enabled: v })} label="เปิดอัพเซล" testId="upsell-enabled" />
            </div>
            <div>
              <label className="block text-xs font-medium text-brand-accent mb-1">โหมด</label>
              <select
                className="input"
                data-testid="upsell-mode"
                value={cfg.mode}
                onChange={(e) => setCfg({ ...cfg, mode: e.target.value === 'manual' ? 'manual' : 'auto' })}
              >
                <option value="auto">อัตโนมัติ (สินค้าที่ขายอยู่ทั้งหมด)</option>
                <option value="manual">เลือกเอง (รายการที่กำหนด)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-brand-accent mb-1">หัวข้อหน้าลูกค้า</label>
              <input
                className="input"
                data-testid="upsell-title"
                value={cfg.title}
                onChange={(e) => setCfg({ ...cfg, title: e.target.value })}
                placeholder="อาจอยากลองเพิ่ม"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-brand-accent mb-1">จำนวนสูงสุด (1-12)</label>
              <input
                type="number"
                min={1}
                max={12}
                className="input"
                data-testid="upsell-max"
                value={cfg.maxItems}
                onChange={(e) => setCfg({ ...cfg, maxItems: Math.min(12, Math.max(1, parseInt(e.target.value || '1', 10) || 1)) })}
              />
            </div>
          </div>

          <div className="rounded-xl border border-brand-border bg-white p-3 mb-3">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <label className="text-xs font-medium text-brand-accent">
                {pairMain ? `เพิ่มอัพเซลให้เมนูหลัก: ${byId.get(pairMain)?.name ?? pairMain}` : 'เพิ่มสินค้าอัพเซล'}
              </label>
              <select
                className="input max-w-72"
                data-testid="upsell-picker"
                value={pairPick || pickerId}
                onChange={(e) => (pairMain ? setPairPick(e.target.value) : setPickerId(e.target.value))}
              >
                <option value="">— เลือกสินค้า —</option>
                {groups.map((g) => (
                  <optgroup key={g.label} label={g.label}>
                    {g.items.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} · ฿{p.price}{p.is_featured ? ' ⭐' : ''}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button type="button" className="btn btn-primary text-xs" onClick={() => addUpsell(pairPick || pickerId)}>
                + เพิ่ม
              </button>
              {pairMain && (
                <button type="button" className="btn btn-outline text-xs" onClick={() => { setPairMain(''); setPairPick('') }}>
                  ✕ ออกจากโหมดผูกเมนูหลัก
                </button>
              )}
            </div>

            {pairList.length === 0 ? (
              <p className="text-sm text-brand-muted italic">ยังไม่มีรายการ — เพิ่มสินค้าด้านบน</p>
            ) : (
              <ul className="space-y-1" data-testid="upsell-selected">
                {pairList.map((id) => {
                  const p = byId.get(id)
                  const off = cfg.disabledIds.includes(id)
                  return (
                    <li key={id} className="flex items-center gap-2 px-2 py-1 rounded-lg bg-brand-bg">
                      <span className="text-sm flex-1 min-w-0 truncate">
                        {p ? p.name : `${id} (ไม่พบในรายการ — ซ่อนอัตโนมัติ)`}
                        {p?.is_featured ? ' ⭐' : ''}
                      </span>
                      <label className="flex items-center gap-1 text-xs">
                        <input type="checkbox" checked={!off} onChange={() => toggleDisabled(id)} />
                        โชว์
                      </label>
                      <button type="button" className="text-xs text-red-500" onClick={() => removeUpsell(id)}>✕</button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-brand-border bg-white p-3 mb-3">
            <label className="block text-xs font-medium text-brand-accent mb-2">ผูกอัพเซลกับเมนูหลักเป็นรายคู่ (ไม่บังคับ)</label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="input max-w-72"
                data-testid="upsell-pair-main"
                value={pairMain}
                onChange={(e) => { setPairMain(e.target.value); setPairPick('') }}
              >
                <option value="">— เลือกเมนูหลัก —</option>
                {groups.map((g) => (
                  <optgroup key={g.label} label={g.label}>
                    {g.items.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <span className="text-xs text-brand-muted">
                {pairMain ? `กำลังตั้งคู่ของ: ${byId.get(pairMain)?.name ?? pairMain}` : 'เลือกเมนูหลักก่อน แล้วค่อยเพิ่มสินค้าอัพเซล'}
              </span>
            </div>
            {Object.keys(cfg.perProduct).length > 0 && (
              <ul className="mt-2 space-y-1">
                {Object.entries(cfg.perProduct).map(([mainId, ids]) => (
                  <li key={mainId} className="text-xs text-brand-muted">
                    • {byId.get(mainId)?.name ?? mainId} → {ids.length} รายการ
                    <button
                      type="button"
                      className="ml-2 text-red-500"
                      onClick={() => setCfg((c) => { const next = { ...c.perProduct }; delete next[mainId]; return { ...c, perProduct: next } })}
                    >
                      ลบคู่นี้
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-brand-border bg-white p-3 mb-3">
            <label className="block text-xs font-medium text-brand-accent mb-1">
              แอดออนที่โชว์ในแผง Cross-sell (ว่าง = ใช้สวิตช์เดิมของแต่ละกลุ่ม)
            </label>
            {addonGroups.length === 0 ? (
              <p className="text-xs text-brand-muted">ยังไม่มีแอดออนในร้าน — เพิ่มที่โซน A ก่อน</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {addonGroups.map(({ addon, productId, productName }) => {
                  const on = cfg.crossSellAddonIds.includes(addon.id)
                  return (
                    <button
                      key={`${productId}:${addon.id}`}
                      type="button"
                      data-testid="upsell-crosssell-chip"
                      aria-pressed={on}
                      onClick={() =>
                        setCfg((c) => ({
                          ...c,
                          crossSellAddonIds: c.crossSellAddonIds.includes(addon.id)
                            ? c.crossSellAddonIds.filter((x) => x !== addon.id)
                            : [...c.crossSellAddonIds, addon.id],
                        }))
                      }
                      className={`rounded-full border px-3 py-1 text-xs ${
                        on ? 'border-brand-primary bg-brand-primary text-white' : 'border-brand-border bg-white text-brand-accent'
                      }`}
                    >
                      {addon.name} · {productName}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary text-sm"
              data-testid="upsell-save"
              disabled={savingCfg || !canManage}
              onClick={() => void saveConfig()}
            >
              {savingCfg ? 'กำลังบันทึก…' : '💾 บันทึกค่าอัพเซล'}
            </button>
            <button
              type="button"
              className="btn btn-outline text-sm"
              data-testid="upsell-reset"
              disabled={!canManage}
              onClick={resetConfig}
            >
              ↺ คืนค่าเริ่มต้น
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}