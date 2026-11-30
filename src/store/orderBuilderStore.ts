// ============================================
// Bite Me Baby — Order Builder (upsell / add-on / topping modal)
// Grab & 7-Eleven style: when the customer adds an item we show a sheet to
//   - pick toppings / add-ons (from products.addons),
//   - add recommended companion items (rule-based upsell),
// then add everything to the cart. Add-on prices are re-derived SERVER-SIDE
// (migration 016 → create_order_with_items), so the client only passes choices.
// ============================================

import { create } from 'zustand'
import type { Product } from '@/types'
// R152: อัพเซลอ่านค่าที่แอดมินตั้ง (business_settings.upsell_config) — ไม่มี config = rule เดิม
import { resolveUpsellProducts, type UpsellConfig } from '@/lib/upsellConfig'

export interface AddOnChoice {
  addonId: string
  addonName: string
  selections: string[]
  note?: string
}

export interface OrderBuilderResult {
  product: Product
  quantity: number
  addOns: AddOnChoice[]
  addOnTotal: number
  recommended: Product[]
  /** R51: Notice/หมายเหตุถึงร้านต่อเมนู (ไม่บังคับ) — ไหลลง special_request บรรทัด
   *  (ปริ้นช่อง Menu "(...)" ของสติกเกอร์ + 📝 ในคิวครัว) */
  notice: string
}

interface OrderBuilderState {
  open: boolean
  product: Product | null
  catalog: Product[]
  onConfirm: ((result: OrderBuilderResult) => void) | null
  /** R151: cross-sell กดชิป → เปิดกล่องพร้อมติ๊กตัวเลือกนั้นให้ (null = เปิดปกติ) */
  preselectAddonId: string | null
  openBuilder: (
    product: Product,
    catalog: Product[],
    onConfirm: (result: OrderBuilderResult) => void,
    preselectAddonId?: string | null,
  ) => void
  closeBuilder: () => void
}

/** Rule-based upsell picks: prefer different categories, then featured, limit N.
 *  R152: ถ้ามี config ที่แอดมินตั้ง = ใช้ config เป็นตัวตัดสิน (auto/manual/perProduct) */
export function pickRecommendations(
  product: Product,
  catalog: Product[],
  max = 4,
  cfg?: UpsellConfig | null,
): Product[] {
  if (cfg) return resolveUpsellProducts(product, catalog, cfg, max)
  const others = (catalog || [])
    .filter((p) => p.id !== product.id && p.is_available !== false)
  const same = others.filter((p) => p.category_id === product.category_id)
  const diff = others.filter((p) => p.category_id !== product.category_id)
  const ranked = [
    ...diff.filter((p) => p.is_featured),
    ...same.filter((p) => p.is_featured),
    ...diff,
    ...same,
  ]
  const seen = new Set<string>()
  const out: Product[] = []
  for (const p of ranked) {
    if (seen.has(p.id)) continue
    seen.add(p.id)
    out.push(p)
    if (out.length >= max) break
  }
  return out
}

export const useOrderBuilderStore = create<OrderBuilderState>((set) => ({
  open: false,
  product: null,
  catalog: [],
  onConfirm: null,
  preselectAddonId: null,
  openBuilder: (product, catalog, onConfirm, preselectAddonId = null) => {
    document.body.classList.add('ob-lock')
    set({ open: true, product, catalog, onConfirm, preselectAddonId })
  },
  closeBuilder: () => {
    document.body.classList.remove('ob-lock')
    set({ open: false, product: null, catalog: [], onConfirm: null, preselectAddonId: null })
  },
}))