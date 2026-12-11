// ============================================
// Bite Me Baby — OrderBuilderModal (upsell / add-on sheet)
// Rendered globally by Layout. Style: bottom sheet on mobile, centered on desktop.
// R151: ราคาใช้ helper เดียวกับตะกร้า/เช็คเอาท์ (promo_price + option_prices) ·
//       โชว์เฉพาะกลุ่มที่แอดมินเปิด (is_active) · รองรับ preselect จากแผง cross-sell ·
//       ข้อความไทย + aria-pressed ครบทุกชิป
// ============================================

import { useEffect, useState } from 'react'
import type { Product, ProductAddon } from '@/types'
import { useOrderBuilderStore, pickRecommendations, type AddOnChoice, type OrderBuilderResult } from '@/store/orderBuilderStore'
import { useCartStore } from '@/store/cartStore'
import { showToast } from '@/components/ui/ToastContainer'
import { effectiveAddonPrice } from '@/lib/addonMarginGuard'
import { addonSelectionsPrice } from '@/lib/addonDisplay'
// R152: หัวข้อ/รายการอัพเซลที่แอดมินตั้ง (ถ้าไม่มี config = ใช้กฎเดิม)
import { getBusinessSettings } from '@/lib/bmbAdminApi_settings'
import { UPSELL_CONFIG_KEY, DEFAULT_UPSELL_CONFIG, parseUpsellConfig, type UpsellConfig } from '@/lib/upsellConfig'
// R197: ปฏิทินเมนู (menu_schedule) + โหมดสั่งซื้อของสินค้าหลัก — อัพเซลต้องกรองด้วยทั้งคู่ ไม่งั้น
// เมนูจองล่วงหน้าที่ยังไม่ลงปฏิทินจะโผล่ใน "แนะนำให้ลอง" และกดสั่งได้ทั้งที่ปุ่มหลักล็อกไว้
import { getProductScheduleMap } from '@/lib/productSchedule'
import { deriveOrderMode } from '@/lib/talkToBite'

interface AddOnSelectionState {
  selected: string[]
  note: string
}

export function OrderBuilderModal() {
  const { open, product, catalog, onConfirm, closeBuilder, preselectAddonId } = useOrderBuilderStore()
  const [quantity, setQuantity] = useState(1)
  const [addOns, setAddOns] = useState<Record<string, AddOnSelectionState>>({})
  const [recommendedIds, setRecommendedIds] = useState<Set<string>>(new Set())
  const [recCandidates, setRecCandidates] = useState<Product[]>([])
  // R152: ค่าอัพเซลที่แอดมินตั้ง (โหลดตอนโหลดร้าน — ใช้เป็นหัวข้อ + ตัวตัดรายการ)
  const [upsellCfg, setUpsellCfg] = useState<UpsellConfig>(DEFAULT_UPSELL_CONFIG)
  // R51: Notice/หมายเหตุถึงร้าน (ต่อเมนู · ไม่บังคับ) — ผูกกับข้อมูลที่ปริ้นลงเทมเพลต
  const [notice, setNotice] = useState('')
  // R51: ช้อนส้อม = ระดับตะกร้า · ดีฟault "ไม่รับ" ลูกค้าติ๊กเลือกเองได้ในกล่องนี้
  const cutlery = useCartStore((s) => s.cutlery)
  const setCutlery = useCartStore((s) => s.setCutlery)

  useEffect(() => {
    if (open && product) {
      setQuantity(1)
      // R151: cross-sell ส่ง preselectAddonId มา → ติ๊กตัวเลือกแรกให้ (กันลูกค้ากดซ้ำ)
      const list = Array.isArray(product.addons) ? product.addons : []
      const pre = preselectAddonId ? list.find((a) => String(a.id) === String(preselectAddonId)) : null
      const first = pre && pre.type !== 'text' ? (Array.isArray(pre.options) ? pre.options[0] ?? '' : '') : ''
      setAddOns(pre && first ? { [String(pre.id)]: { selected: [first], note: '' } } : {})
      setRecommendedIds(new Set())
      // R152: อ่านค่าอัพเซลล่าสุดทุกครั้งที่เปิดกล่อง (แอดมินแก้แล้วลูกค้าเห็นรอบถัดไป)
      // R197: ส่งโหมดของสินค้าหลัก + ปฏิทินเมนูไปด้วยเสมอ — กันอัพเซลข้ามโหมด/เมนูยังไม่ลงปฏิทิน
      // (getProductScheduleMap มี cache + คืน {} เมื่อโหลดไม่ได้ → โหมดจองล่วงหน้าจะไม่แนะนำอะไรเลย (ปลอดภัยกว่าโชว์ผิด))
      const orderMode = deriveOrderMode(product)
      void Promise.all([
        getBusinessSettings(),
        getProductScheduleMap().catch(() => ({} as Record<string, string>)),
      ])
        .then(([s, scheduleMap]) => {
          const c = parseUpsellConfig(s?.[UPSELL_CONFIG_KEY])
          setUpsellCfg(c)
          setRecCandidates(pickRecommendations(product, catalog, c.maxItems, c, { orderMode, scheduleMap }))
        })
        .catch(() => setRecCandidates(pickRecommendations(product, catalog, upsellCfg.maxItems, upsellCfg, { orderMode, scheduleMap: {} })))
      setNotice('')
    }
  }, [open, product, catalog, preselectAddonId])

  // P2-8: Esc closes the sheet through the SAME closeBuilder lifecycle as the
  // ✕ button and backdrop click. Only active while the builder is open; other
  // dialogs (promo banners / cart isolation) keep their own dismissal paths.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeBuilder()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, closeBuilder])

  if (!open || !product) return null

  // R151: กลุ่มที่แอดมินปิด (is_active=false) ต้องไม่โชว์/ไม่คิดราคา
  const addonsList: ProductAddon[] = (Array.isArray(product.addons) ? product.addons : [])
    .filter((a) => (a as unknown as Record<string, unknown>).is_active !== false)
  // เรียงตาม sort_order ที่แอดมินตั้งใน AddonUpsellManager (ต่ำสุดขึ้นก่อน)
  const addonsForSale = [...addonsList].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))

  function optionPrice(addon: ProductAddon, opt: string): number {
    const table = (addon as unknown as Record<string, unknown>).option_prices as Record<string, number> | undefined
    const p = table?.[opt.trim()]
    return typeof p === 'number' && p > 0 ? p : effectiveAddonPrice(addon as unknown as Record<string, unknown>)
  }

  function formatAddonPriceRange(addon: ProductAddon): string {
    const rec = addon as unknown as Record<string, unknown>
    const min = rec.price_range_min as number | undefined
    const max = rec.price_range_max as number | undefined
    if (min !== undefined && max !== undefined && min > 0 && max > 0) {
      return min === max ? `+฿${min}` : `+฿${min}-${max}`
    }
    // fallback to group effective price
    return `+฿${effectiveAddonPrice(rec)}`
  }

  function selectedCount(addonId: string): number {
    return (addOns[addonId]?.selected ?? []).length
  }

  function toggleOption(addon: ProductAddon, option: string) {
    const cur = addOns[addon.id]?.selected ?? []
    if (cur.includes(option)) {
      setAddOns({ ...addOns, [addon.id]: { ...(addOns[addon.id] ?? { note: '' }), selected: cur.filter((o) => o !== option) } })
      return
    }
    if (cur.length >= addon.max_selections) {
      showToast(`เลือกได้ไม่เกิน ${addon.max_selections} อย่างสำหรับ "${addon.name}"`, 'warning')
      return
    }
    setAddOns({ ...addOns, [addon.id]: { ...(addOns[addon.id] ?? { note: '' }), selected: [...cur, option] } })
  }

  function setRadio(addon: ProductAddon, option: string) {
    setAddOns({ ...addOns, [addon.id]: { ...(addOns[addon.id] ?? { note: '' }), selected: [option] } })
  }

  function setNote(addonId: string, note: string) {
    const base = addOns[addonId] ?? { selected: [], note: '' }
    setAddOns({ ...addOns, [addonId]: { ...base, note } })
  }

  // Server mirrors this math (migration 016 → 181 → 237 compute_addons_price:
  //   promo_price ถ้ามี + option_prices ทับราคากลุ่ม)
  function addOnTotal(): number {
    let total = 0
    for (const addon of addonsForSale) {
      const state = addOns[addon.id]
      if (!state) continue
      if (addon.type === 'text') {
        if (state.selected.length > 0 || state.note.trim() !== '') total += effectiveAddonPrice(addon as unknown as Record<string, unknown>)
      } else {
        total += addonSelectionsPrice(addon as unknown as Record<string, unknown>, state.selected)
      }
    }
    return total
  }

  const recTotal = recommendedIds.size > 0
    ? Array.from(recommendedIds).reduce((sum, id) => {
        const p = recCandidates.find((c) => c.id === id)
        return sum + (p ? Number(p.price) || 0 : 0)
      }, 0)
    : 0

  const unitTotal = (Number(product.price) || 0) + addOnTotal()
  const grandTotal = unitTotal * quantity + recTotal

  function confirm() {
    const result: OrderBuilderResult = {
      product: product as Product,
      quantity: Math.max(1, quantity),
      addOns: addonsForSale
        .map((a) => {
          const s = addOns[a.id]
          if (!s) return null
          return {
            addonId: a.id,
            addonName: a.name,
            selections: s.selected,
            note: a.type === 'text' ? s.note : undefined,
          } as AddOnChoice
        })
        .filter(Boolean) as AddOnChoice[],
      addOnTotal: addOnTotal(),
      recommended: Array.from(recommendedIds)
        .map((id) => recCandidates.find((c) => c.id === id))
        .filter((p) => !!p) as Product[],
      notice: notice.trim(),
    }
    onConfirm?.(result)
    closeBuilder()
  }

  const recommendations = recCandidates.filter((c) => !recommendedIds.has(c.id))
  return (
    <div className="ob-backdrop" role="dialog" aria-modal="true" aria-label={`Customize ${product.name}`} onClick={closeBuilder}>
      <div className="ob-sheet" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="ob-header">
          <div className="flex items-center gap-3 min-w-0">
            {product.image_url ? (
              <img src={product.image_url} alt={product.name} className="ob-thumb" loading="lazy" />
            ) : (
              <span className="ob-thumb img-fallback" role="img" aria-label={product.name} />
            )}
            <div className="min-w-0">
              <h3 className="font-bold text-brand-accent truncate">{product.name}</h3>
              <div className="text-sm text-brand-muted">฿{Number(product.price) || 0}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="ob-qty-btn" aria-label="ลดจำนวน" onClick={() => setQuantity(Math.max(1, quantity - 1))}>−</button>
            <span data-testid="ob-quantity" className="ob-qty">{quantity}</span>
            <button type="button" className="ob-qty-btn" aria-label="เพิ่มจำนวน" onClick={() => setQuantity(Math.min(99, quantity + 1))}>+</button>
            <button type="button" className="ob-close" aria-label="ปิด" onClick={closeBuilder}>✕</button>
          </div>
        </div>

        <div className="ob-body">
          {/* Add-ons */}
          {addonsForSale.length > 0 && (
            <section className="ob-section">
              <h4 className="ob-section-title">➕ แอดออน / ตัวเลือกเพิ่มเติม</h4>
              
              {addonsForSale.map((addon) => (
                <div key={addon.id} className="ob-addon" data-testid="ob-addon">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{addon.name}</span>
                    <span className="text-xs text-brand-muted">
                      {formatAddonPriceRange(addon)}
                      {Number((addon as unknown as Record<string, unknown>).promo_price) > 0 &&
                        Object.keys(((addon as unknown as Record<string, unknown>).option_prices ?? {}) as Record<string, number>).length === 0 && (
                        <s className="ml-1 opacity-60">฿{Number(addon.price) || 0}</s>
                      )}
                    </span>
                  </div>

                  {addon.type === 'radio' && (
                    <div className="ob-options">
                      {addon.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          aria-pressed={(addOns[addon.id]?.selected ?? []).includes(opt)}
                          className={`ob-chip ${(addOns[addon.id]?.selected ?? []).includes(opt) ? 'ob-chip--on' : ''}`}
                          onClick={() => setRadio(addon, opt)}
                        >
                          <span>{opt}</span>
                          <span className="text-xs text-brand-muted ml-1">+฿{optionPrice(addon, opt)}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {addon.type === 'checkbox' && (
                    <div className="ob-options">
                      {addon.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          aria-pressed={(addOns[addon.id]?.selected ?? []).includes(opt)}
                          className={`ob-chip ${(addOns[addon.id]?.selected ?? []).includes(opt) ? 'ob-chip--on' : ''}`}
                          onClick={() => toggleOption(addon, opt)}
                        >
                          <span>{opt}</span>
                          <span className="text-xs text-brand-muted ml-1">+฿{optionPrice(addon, opt)}</span>
                        </button>
                      ))}
                      <div className="text-xs text-brand-muted">
                        เลือกแล้ว {selectedCount(addon.id)}/{addon.max_selections} อย่าง
                      </div>
                    </div>
                  )}

                  {addon.type === 'text' && (
                    <textarea
                      className="input mt-1"
                      rows={1}
                      maxLength={(addon as unknown as Record<string, unknown>).max_len ? Number((addon as unknown as Record<string, unknown>).max_len) : undefined}
                      placeholder="ระบุรายละเอียดเพิ่มเติม เช่น ซอสครึ่งส่วน ไม่ใส่หอม"
                      value={addOns[addon.id]?.note ?? ''}
                      onChange={(e) => setNote(addon.id, e.target.value)}
                    />
                  )}
                </div>
              ))}
            </section>
          )}
          {/* Upsell recommendations */}
          {recommendations.length > 0 && (
            <section className="ob-section">
              <h4 className="ob-section-title">✨ {upsellCfg.title}</h4>
              <div className="ob-recs" data-testid="ob-recs">
                {recommendations.map((rec) => {
                  const on = recommendedIds.has(rec.id)
                  return (
                    <div key={rec.id} className="ob-rec">
                      <div className="ob-rec-info">
                        {rec.image_url ? (
                          <img src={rec.image_url} alt={rec.name} className="ob-rec-img" loading="lazy" />
                        ) : (
                          <span className="ob-rec-img img-fallback" role="img" aria-label={rec.name} />
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-sm truncate">{rec.name}</div>
                          <div className="text-xs text-brand-muted">฿{Number(rec.price) || 0}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className={`ob-chip ${on ? 'ob-chip--on' : ''}`}
                        aria-pressed={on}
                        onClick={() => {
                          const next = new Set(recommendedIds)
                          if (on) next.delete(rec.id)
                          else next.add(rec.id)
                          setRecommendedIds(next)
                        }}
                      >
                        {on ? '✓ เพิ่มแล้ว' : '+ เพิ่ม'}
                      </button>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {!addonsList.length && recommendations.length === 0 && (
            <p className="text-sm text-brand-muted">เมนูนี้ยังไม่มีตัวเลือกเพิ่มเติม</p>
          )}
        </div>

        {/* R51: Notice/หมายเหตุถึงร้าน + ช้อนส้อม (ค่าเริ่มต้นไม่รับ) */}
        <section className="ob-section" data-testid="ob-notice-section">
          <h4 className="ob-section-title">Notice/หมายเหตุถึงร้าน(ไม่จำเป็นต้องระบุ)</h4>
          <textarea
            className="input"
            rows={2}
            data-testid="ob-notice"
            placeholder="ระบุรายละเอียดคำขอ(ขึ้นอยู่กับดุลพินิจของทางร้าน)"
            value={notice}
            onChange={(e) => setNotice(e.target.value)}
          />
          <label className="flex items-center gap-2 mt-3 text-sm cursor-pointer select-none" data-testid="ob-cutlery">
            <input
              type="checkbox"
              checked={cutlery}
              onChange={(e) => setCutlery(e.target.checked)}
            />
            <span>🧻 รับช้อนส้อม (ค่าเริ่มต้น: ไม่รับ — ติ๊กถ้าต้องการ)</span>
          </label>
        </section>

        {/* Footer */}
        <div className="ob-footer">
          <div className="text-sm text-brand-muted" data-testid="ob-item-total">
            {quantity} × ฿{unitTotal.toFixed(2)}{recTotal > 0 ? ` + ฿${recTotal.toFixed(2)} ไอเทมเสริม` : ''}
          </div>
          <button
            type="button"
            data-testid="ob-confirm"
            className="btn btn-primary ob-confirm"
            onClick={confirm}
          >
            เพิ่มลงตะกร้า · ฿{grandTotal.toFixed(2)}
          </button>
        </div>
      </div>
    </div>
  )
}