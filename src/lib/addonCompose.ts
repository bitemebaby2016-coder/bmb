// ============================================
// Bite Me Baby — R154: Add-on Library → products.addons composer (pure)
// ============================================
// แปลงข้อมูลคลัง (addon_groups / addons / product_addon_groups) เป็น products.addons JSON
//   ตาม "Data mapping (library → JSON)" ของแผน R154:
//     id/name/price/type      ← addon_groups
//     options                 ← addons ที่ active เรียงตาม sort_order
//     max_selections          ← link.max_selection > 0 ? link.max_selection : group.max_selections
//     option_prices           ← { option.name: option.price } เมื่อ price > 0 (เฉพาะ option active)
//     promo_price/cost/margin_weight/max_len/cross_sell ← คอลัมน์ addon_groups (ปล่อยว่างเมื่อ default)
//     is_active               ← link.is_active && group.is_active
// pure = ไม่ fetch เอง · อ่านข้อมูลไม่พัง = คืนค่าว่าง/ข้ามอย่างปลอดภัย
// สำคัญ: compose เป็นที่ "เดียว" ที่เขียน products.addons — ห้ามแก้ JSON ที่อื่น (กัน drift)
// ============================================

import type { AddonGroup, AddonOption, ProductAddonLink, ProductAddon } from '@/types'

/** JSON ที่เก็บใน products.addons (ไม่มี product_id ภายใน array) */
export type AddonJson = Omit<ProductAddon, 'product_id'>

export interface ComposeInput {
  links: ProductAddonLink[]
  groups: AddonGroup[]
  options: AddonOption[]
}

function num(v: unknown, def = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : def
}

/**
 * composeProductAddons — แปลงคลังของ tenant เป็น products.addons JSON สำหรับเมนูหนึ่งเมนู
 * - เรียงกลุ่มตาม link.sort_order → (tie) group.sort_order → (tie) link.addon_group_id
 *   (R180: tie-break รองด้วย group.sort_order — กติกาเดียวกับ popover แอดมิน กัน "ลำดับที่แอดมินเห็น ≠ ลำดับลูกค้า")
 * - ข้ามลิงก์ที่หากลุ่มไม่พบ (กันลิงก์ตาย)
 * - option_prices ทำจาก option active เท่านั้น (ราคา > 0)
 */
export function composeProductAddons(input: ComposeInput): AddonJson[] {
  const links = Array.isArray(input?.links) ? input.links : []
  const groups = Array.isArray(input?.groups) ? input.groups : []
  const options = Array.isArray(input?.options) ? input.options : []

  const groupById = new Map<string, AddonGroup>()
  for (const g of groups) if (g && g.id) groupById.set(String(g.id), g)

  const optionsByGroup = new Map<string, AddonOption[]>()
  for (const o of options) {
    if (!o || !o.addon_group_id) continue
    const key = String(o.addon_group_id)
    const arr = optionsByGroup.get(key) ?? []
    arr.push(o)
    optionsByGroup.set(key, arr)
  }

  const groupSortOf = (gid: string): number => num(groupById.get(gid)?.sort_order, 0)
  const ordered = [...links].sort((a, b) => {
    const d = num(a.sort_order) - num(b.sort_order)
    if (d !== 0) return d
    const gd = groupSortOf(String(a.addon_group_id)) - groupSortOf(String(b.addon_group_id))
    if (gd !== 0) return gd
    return String(a.addon_group_id).localeCompare(String(b.addon_group_id))
  })

  const out: AddonJson[] = []
  for (const link of ordered) {
    const gid = String(link.addon_group_id || '')
    const group = groupById.get(gid)
    if (!group) continue // ลิงก์ตาย → ข้าม

    const groupOpts = (optionsByGroup.get(gid) ?? [])
      .filter((o) => o.is_active !== false)
      .sort((a, b) => num(a.sort_order) - num(b.sort_order))
    const optionNames = groupOpts.map((o) => String(o.name))
    const optionPrices: Record<string, number> = {}
    // ช่วงราคาที่โชว์หัวกลุ่ม — คำนวณจากราคาตัวเลือกจริงเท่านั้น
    // (ไม่มี option_prices = ไม่เขียน range → ลูกค้าเห็นราคา effective ของกลุ่ม รองรับโปรให้ถูก)
    let priceMin: number | undefined
    let priceMax: number | undefined
    for (const o of groupOpts) {
      const p = num(o.price)
      if (p > 0) {
        optionPrices[String(o.name)] = p
        if (priceMin === undefined || p < priceMin) priceMin = p
        if (priceMax === undefined || p > priceMax) priceMax = p
      }
    }

    const maxOverride = num(link.max_selection, -1)
    const maxSelections = maxOverride > 0 ? maxOverride : Math.max(1, num(group.max_selections, 1))

    const promo = num(group.promo_price)
    const cost = num(group.cost)
    const weight = num(group.margin_weight)
    const maxLen = num(group.max_len)
    const crossSell = group.cross_sell !== false
    const active = link.is_active !== false && group.is_active !== false

    const json: AddonJson = {
      id: String(group.id),
      name: String(group.name ?? ''),
      price: num(group.price),
      type: group.type === 'text' ? 'text' : group.type === 'radio' ? 'radio' : 'checkbox',
      options: optionNames,
      max_selections: maxSelections,
      sort_order: num(link.sort_order),
      ...(Object.keys(optionPrices).length > 0 ? { option_prices: optionPrices } : {}),
      ...(promo > 0 ? { promo_price: promo } : {}),
      ...(cost > 0 ? { cost } : {}),
      ...(weight > 0 ? { margin_weight: weight } : {}),
      ...(maxLen > 0 ? { max_len: maxLen } : {}),
      ...(crossSell === false ? { cross_sell: false } : {}),
      ...(active === false ? { is_active: false } : {}),
      ...(priceMin !== undefined && priceMin > 0 ? { price_range_min: priceMin } : {}),
      ...(priceMax !== undefined && priceMax > 0 ? { price_range_max: priceMax } : {}),
    }
    out.push(json)
  }
  return out
}