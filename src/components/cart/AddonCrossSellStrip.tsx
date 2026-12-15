// ============================================
// Bite Me Baby — AddonCrossSellStrip (R49 · cross-sell แอดออนเรียงตามกำไร)
// ============================================
// Owner: "เมื่อลูกค้าเลือกเมนูหลัก → แสดง Add-on ที่แอดมินเปิดใช้แบบ Cross-sell
//         (จัดลำดับ Margin สูงสุดก่อน) ดึง real-time จาก DB ตามที่ Admin ตั้ง"
// ข้อมูลจริง = products.addons ของเมนูในตะกร้า (admin แก้ที่ AddonsEditor → บันทึกแปะบเห็นปั๊บ)
// gate: cross_sell_enabled=false = ซ่อน · main_dish_required=true = ต้องมีเมนูหลัก (ของในตะกร้า) ก่อนโชว์
// R151: เก็บ cost/margin_weight ตอนเรียง (เดิมทิ้ง → เรียงตามราคาไม่ใช่กำไร) ·
//       กดชิป = เปิด OrderBuilder ของเมนูนั้นพร้อมพรีติ๊กตัวเลือกนั้นทันที (ไม่ใช่ dead-end ไปหน้าเมนู) ·
//       อ่าน is_active/cross_sell ที่แอดมินตั้ง (ไม่ฮาร์ดโค้ด)
// R198: กลุ่มฟรี (ราคา 0฿ เช่น น้ำจิ้มฟรีในเมนู) ไม่โผล่ในแถบนี้ — ของแถมไม่ใช่อัพเซล
// ============================================

import { useEffect, useMemo, useState } from 'react'
import { useCartStore } from '@/store/cartStore'
import { useOrderBuilderStore } from '@/store/orderBuilderStore'
import { getBusinessSettings } from '@/lib/bmbAdminApi_settings'
import { normalizeAddonMarginPolicy, sortAddonsByMargin, effectiveAddonPrice } from '@/lib/addonMarginGuard'
// R152: allowlist แอดออนที่โผล่แผง cross-sell (ว่าง = ใช้สวิตช์ cross_sell เดิม)
import { UPSELL_CONFIG_KEY, DEFAULT_UPSELL_CONFIG, parseUpsellConfig, crossSellDecision, type UpsellConfig } from '@/lib/upsellConfig'
import { showToast } from '@/components/ui/ToastContainer'
import type { Product } from '@/types'

/** โครงสร้างเดียวกับ products.addons (คงชื่อ field ไว้ให้ sortAddonsByMargin อ่านกำไรได้จริง) */
interface CrossItem {
  key: string
  id: string
  name: string
  type: 'radio' | 'checkbox' | 'text'
  options: string[]
  parentName: string
  parentProduct: Product
  mode: 'SAME_DAY' | 'PRE_ORDER'
  price: number
  promo_price: number
  cost: number
  margin_weight: number
}

export function AddonCrossSellStrip() {
  const items = useCartStore((s) => s.items)
  const addItem = useCartStore((s) => s.addItem)
  const openBuilder = useOrderBuilderStore((s) => s.openBuilder)
  const [policy, setPolicy] = useState(() => normalizeAddonMarginPolicy(null))
  const [upsell, setUpsell] = useState<UpsellConfig>(DEFAULT_UPSELL_CONFIG)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (loaded) return
    setLoaded(true)
    let alive = true
    void getBusinessSettings()
      .then((s) => {
        if (!alive) return
        setPolicy(normalizeAddonMarginPolicy(s?.addon_margin_policy))
        setUpsell(parseUpsellConfig(s?.[UPSELL_CONFIG_KEY]))
      })
      .catch(() => undefined)
    return () => { alive = false }
  }, [loaded])

  const hasMainDish = items.length > 0

  // UXSWEEP P1-5 (R210): useMemo ต้องอยู่ก่อน early return ทุกจุด — เดิมอยู่หลัง return
  // 2 บรรทัด ทำให้จำนวน hook เปลี่ยนตาม policy ที่โหลด async (เสี่ยง React error #310
  // แบบ R199/R205-FIX) · คำนวณ list เสมอก่อน แล้วค่อย return null ทีหลัง
  const list: CrossItem[] = useMemo(() => {
    const seen = new Map<string, CrossItem>()
    for (const line of items) {
      const addons = Array.isArray(line.product.addons) ? (line.product.addons as unknown as Array<Record<string, unknown>>) : []
      for (const a of addons) {
        const id = String(a.id ?? '')
        if (!id || seen.has(id)) continue
        if (a.is_active === false) continue
        // R198 (Owner 2026-12-11): ของฟรีที่เอาไว้แถม (ราคาประสิทธิผล 0฿ เช่น กลุ่มน้ำจิ้มฟรีในเมนู)
        // ไม่ใช่สินค้าอัพเซล — ไม่ชวนซื้อในแถบนี้ไม่ว่า allowlist จะตั้งไว้หรือไม่
        // (ลูกค้ายังเลือกตัวเลือกฟรีได้ในหน้าต่างเลือกของเมนูหลักตามปกติ)
        if (effectiveAddonPrice(a) <= 0) continue
        // R152: allowlist กลางมาก่อน (false = ซ่อน · true = โชว์) · ไม่มี allowlist = ใช้สวิตช์เดิม
        const decision = crossSellDecision(upsell, id)
        if (decision === false) continue
        if (decision === null && a.cross_sell === false) continue
        const type = a.type === 'radio' || a.type === 'text' ? a.type : 'checkbox'
        seen.set(id, {
          key: `${line.product.id}:${id}`,
          id,
          name: String(a.name ?? ''),
          type,
          options: Array.isArray(a.options) ? (a.options as unknown[]).map(String) : [],
          parentName: line.product.name,
          parentProduct: line.product,
          mode: (line.line_mode ?? 'SAME_DAY') as 'SAME_DAY' | 'PRE_ORDER',
          price: Number(a.price) || 0,
          promo_price: effectiveAddonPrice(a),
          cost: Number(a.cost) || 0,
          margin_weight: Number(a.margin_weight) || 0,
        })
      }
    }
    return sortAddonsByMargin(Array.from(seen.values()))
  }, [items, upsell])

  if (!policy.enabled || !policy.crossSellEnabled) return null
  if (policy.mainDishRequired && !hasMainDish) return null
  if (list.length === 0) return null

  function openWithPreselect(x: CrossItem) {
    const first = x.type === 'text' ? '' : (x.options[0] ?? '')
    openBuilder(x.parentProduct, items.map((i) => i.product), (result) => {
      const customizations: Record<string, unknown> = {}
      if (result.addOns.length > 0) {
        customizations['addOns'] = result.addOns.map((a) => ({
          addonId: a.addonId,
          addonName: a.addonName,
          selections: a.selections,
          note: a.note ?? '',
        }))
      }
      if (result.notice.trim()) customizations['notice'] = result.notice.trim()
      const res = addItem(result.product, result.quantity, customizations, x.mode)
      if (res !== 'added') {
        showToast('เพิ่มลงตะกร้าไม่สำเร็จ — ลองอีกครั้ง', 'error')
        return
      }
      for (const rec of result.recommended) addItem(rec, 1, {}, x.mode)
      showToast(`เพิ่ม ${result.product.name} ลงตะกร้าแล้ว`, 'success')
    }, first ? x.id : null)
  }

  return (
    <div className="mb-4 rounded-2xl border border-brand-border bg-white p-3" data-testid="addon-cross-sell">
      <p className="text-xs font-bold text-brand-accent mb-2">✨ ทานคู่กันอร่อยกว่า</p>
      <div className="flex flex-wrap gap-2">
        {list.map((x) => (
          <button
            type="button"
            key={x.key}
            onClick={() => openWithPreselect(x)}
            className="rounded-full border border-brand-primary/40 bg-brand-bg px-3 py-1.5 text-xs text-brand-accent hover:bg-brand-primary/10"
            data-testid="addon-cross-sell-item"
          >
            {x.name}
            <span className="text-brand-muted"> · กับ {x.parentName}</span>
            <span className="font-bold text-brand-primary ml-1">
              ฿{x.promo_price}
              {x.promo_price > 0 && x.promo_price < x.price ? <s className="ml-1 opacity-60">฿{x.price}</s> : null}
            </span>
          </button>
        ))}
      </div>
      <p className="text-[11px] text-brand-primary mt-1">แตะชื่อเพื่อเพิ่มแอดออนนั้นลงตะกร้าได้ทันที →</p>
    </div>
  )
}