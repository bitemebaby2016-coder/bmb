// ============================================
// Bite Me Baby — R152: แท็บ "➕ แอดออน & อัพเซล" (จัดการรวมใน MenuHub)
// ============================================
// ปรับจากของเดิมทั้งหมด (ไม่สร้างระบบใหม่):
//   โซน A = AddonsEditor + AddonMarginPolicyCard เดิม (ย้ายจากฟอร์มเมนูมาไว้ที่เดียว)
//   โซน B = รูปแบบจัดการจาก HomePopularManager เดิม (business_settings + ตัวเลือกสินค้าตามหมวด)
//   ลิงก์จริง = อ้าง product.id + deep-link ไปการ์ดเมนู (/admin/products?tab=products&edit=<id>)
//   สินค้าใหม่ในอนาคต = โหมด auto อ่าน catalog สด (ไม่ต้องแก้โค้ด/ลิงก์)
//   สิทธิ์ = เขียนได้เฉพาะแอดมิน/เจ้าขององค์กร (อ่านอย่างเดียวสำหรับ kitchen/inventory)
// ============================================

import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { getProducts, updateProduct } from '@/lib/bmbAdminApi_products'
import { getCategoriesAdmin } from '@/lib/bmbAdminApi_products'
import { getBusinessSettings, setBusinessSetting } from '@/lib/bmbAdminApi_settings'
import { writeAuditLog } from '@/lib/auditLog'
import { showToast } from '@/components/ui/ToastContainer'
import { ToggleSwitch } from '@/components/admin/ToggleSwitch'
import { AddonsEditor, toAddonDrafts, addonDraftsToJson, type AddonDraft } from '@/components/admin/AddonsEditor'
import { AddonMarginPolicyCard } from '@/components/admin/AddonMarginPolicyCard'
import { useAuthStore } from '@/store/authStore'
import {
  UPSELL_CONFIG_KEY,
  DEFAULT_UPSELL_CONFIG,
  parseUpsellConfig,
  collectAddonGroups,
  type UpsellConfig,
} from '@/lib/upsellConfig'
import type { Product, ProductCategory } from '@/types'

export function AddonUpsellManager() {
  const role = useAuthStore((s) => s.role)
  // RLS เขียน products ได้เฉพาะ is_tenant_admin (m071) — ให้ตรงกับ role ที่มีอำนาจจริง
  const canManage = role === 'admin' || role === 'tenant_admin'

  const [products, setProducts] = useState<Product[]>([])
  const [cats, setCats] = useState<ProductCategory[]>([])
  const [cfg, setCfg] = useState<UpsellConfig>({ ...DEFAULT_UPSELL_CONFIG })
  const [loading, setLoading] = useState(true)
  const [savingCfg, setSavingCfg] = useState(false)

  // ── โซน A: เลือกเมนูเพื่อแก้แอดออน ──
  const [pickId, setPickId] = useState('')
  const [addons, setAddons] = useState<AddonDraft[]>([])
  const [savingAddon, setSavingAddon] = useState(false)

  // ── โซน B: ตัวเลือกสินค้าอัพเซล ──
  const [pickerId, setPickerId] = useState('')
  const [pairMain, setPairMain] = useState('')
  const [pairPick, setPairPick] = useState('')

  useEffect(() => {
    let alive = true
    void (async () => {
      const [prods, allCats, settings] = await Promise.all([
        getProducts().catch(() => [] as Product[]),
        getCategoriesAdmin().catch(() => [] as ProductCategory[]),
        getBusinessSettings().catch(() => ({}) as Record<string, unknown>),
      ])
      if (!alive) return
      setProducts(prods)
      setCats(allCats)
      setCfg(parseUpsellConfig(settings?.[UPSELL_CONFIG_KEY]))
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

  function chooseProduct(id: string) {
    setPickId(id)
    const p = byId.get(id)
    setAddons(p ? toAddonDrafts(p.addons) : [])
  }

  async function saveAddons() {
    if (!selected) return
    if (!canManage) { showToast('สิทธิ์: อ่านอย่างเดียว (ติดต่อผู้ดูแลระบบ)', 'warning'); return }
    setSavingAddon(true)
    const ok = await updateProduct(selected.id, { addons: addonDraftsToJson(addons) })
    setSavingAddon(false)
    if (!ok) { showToast('บันทึกแอดออนไม่สำเร็จ — ตรวจสิทธิ์/เชื่อมต่อแล้วลองใหม่', 'error'); return }
    writeAuditLog({
      action: 'product_update',
      entity_type: 'product',
      entity_id: selected.id,
      description: `อัปเดตแอดออน (แท็บแอดออน): ${selected.name}`,
      metadata: { addons: addonDraftsToJson(addons) },
    })
    setProducts((prev) => prev.map((p) => (p.id === selected.id ? { ...p, addons: addonDraftsToJson(addons) as Product['addons'] } : p)))
    showToast('บันทึกแอดออนแล้ว — หน้าร้านรอบโหลดถัดไปเห็นทันที', 'success')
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

  // R153: คืนค่าเริ่มต้นจาก lib (ไม่ใช่ค่าตายตัวในโค้ด) — แอดมินอยากเริ่มใหม่ได้เอง
  function resetConfig() {
    setCfg(parseUpsellConfig(null))
    showToast('↺ คืนค่าเริ่มต้นแล้ว — กดบันทึกเพื่อใช้จริง', 'info')
  }

  if (loading) return <div className="text-sm text-brand-muted" data-testid="addon-upsell-loading">กำลังโหลด…</div>

  const pairList = pairMain ? (cfg.perProduct[pairMain] ?? []) : cfg.productIds

  return (
    <div className="space-y-6" data-testid="addon-upsell-tab">
      {!canManage && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800" data-testid="addon-upsell-readonly">
          โหมดอ่านอย่างเดียว — บัญชีนี้แก้ไขแอดออน/อัพเซลไม่ได้ (ติดต่อผู้ดูแลร้าน)
        </div>
      )}

      {/* ───────── โซน A: แอดออน/แอดออน ───────── */}
      <section className="card bg-brand-bg" data-testid="addon-zone">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h2 className="text-lg font-bold text-brand-accent">➕ แอดออน / แอดออน (ต่อเมนู)</h2>
          <Link to="/menu" target="_blank" className="btn btn-outline text-xs">ดูหน้าลูกค้า ↗</Link>
        </div>
        <p className="text-xs text-brand-muted mb-3">
          เลือกเมนู → เพิ่ม/แก้/ลบกลุ่มแอดออน ตั้งราคา/โปร/ต้นทุน/น้ำหนักกำไร/ราคาต่อตัวเลือก หรือเปิด-ปิดได้เอง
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
          <div className={canManage ? '' : 'pointer-events-none opacity-70'}>
            <AddonsEditor value={addons} onChange={setAddons} />
            <div className="flex gap-2 mt-3">
              <button
                type="button"
                className="btn btn-primary text-sm"
                data-testid="addon-manager-save"
                disabled={savingAddon || !canManage}
                onClick={() => void saveAddons()}
              >
                {savingAddon ? 'กำลังบันทึก…' : '💾 บันทึกแอดออนเมนูนี้'}
              </button>
              <button type="button" className="btn btn-outline text-sm" onClick={() => chooseProduct(pickId)}>
                ↺ คืนค่าเดิม
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-brand-muted italic">ยังไม่มีแอดออนในเมนูที่เลือก — เลือกเมนูอื่นหรือเพิ่มใหม่ได้เลย</p>
        )}
      </section>

      {/* กฎกำไรแอดออน (ของเดิม — ย้ายมาไว้ที่เดียวกับรายการ) */}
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

            {/* รายการสินค้าอัพเซล */}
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

          {/* ผูกกับเมนูหลักเป็นรายคู่ */}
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

          {/* cross-sell allowlist */}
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