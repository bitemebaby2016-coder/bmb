// ============================================
// Bite Me Baby — R154: Add-on Library API (relational, tenant-scoped)
// ============================================
// แหล่งกว้าง (authoring) ของคลังแอดออน: addon_groups / addons / product_addon_groups
//   ทุก write ผ่าน resolveAdminTenantId() + writeAuditLog (กติกา RLS is_tenant_admin · m071)
//   หลัง mutation ที่กระทบเมนู (group/option/link) → เรียก recomposeProductAddons() เขียน
//   products.addons (JSON snapshot) ผ่าน compose เท่านั้น (กัน drift — ห้ามแก้ JSON ที่อื่น)
// อ่านอย่างเดียวโดย kitchen/inventory เป็นไปได้เพราะ RLS เขียนเฉพาะ admin/tenant_admin
// ============================================

import { supabase } from './supabase'
import { resolveAdminTenantId, updateProduct, getProducts } from './bmbAdminApi_products'
import { writeAuditLog } from './auditLog'
import { composeProductAddons, type AddonJson } from './addonCompose'
import type { AddonGroup, AddonOption, ProductAddonLink } from '@/types'

export interface AddonLibrary {
  groups: AddonGroup[]
  options: AddonOption[]
  links: ProductAddonLink[]
}

function rid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 100000)}`
}

function n(v: unknown, def = 0): number {
  const x = Number(v)
  return Number.isFinite(x) ? x : def
}

/** อ่านคลังของ tenant (กลุ่ม + ตัวเลือก + ลิงก์) เรียงลำดับคงที่ */
export async function listAddonLibrary(tenantId?: string): Promise<AddonLibrary> {
  const tenant = tenantId || resolveAdminTenantId()
  const [gRes, oRes, lRes] = await Promise.all([
    supabase.from('addon_groups').select('*').eq('tenant_id', tenant).order('sort_order', { ascending: true }).order('name', { ascending: true }),
    supabase.from('addons').select('*').eq('tenant_id', tenant).order('sort_order', { ascending: true }).order('name', { ascending: true }),
    supabase.from('product_addon_groups').select('*').eq('tenant_id', tenant).order('sort_order', { ascending: true }),
  ])
  if (gRes.error) console.error('[listAddonLibrary] groups error:', gRes.error)
  if (oRes.error) console.error('[listAddonLibrary] options error:', oRes.error)
  if (lRes.error) console.error('[listAddonLibrary] links error:', lRes.error)
  return {
    groups: (gRes.data || []) as AddonGroup[],
    options: (oRes.data || []) as AddonOption[],
    links: (lRes.data || []) as ProductAddonLink[],
  }
}

// ───────────────────────── Groups ─────────────────────────

export interface GroupInput {
  name: string
  type?: AddonGroup['type']
  price?: number
  max_selections?: number
  promo_price?: number
  cost?: number
  margin_weight?: number
  cross_sell?: boolean
  max_len?: number
  sort_order?: number
}

function groupRow(input: GroupInput, tenant: string) {
  return {
    id: rid('ag'),
    tenant_id: tenant,
    name: String(input.name || '').trim(),
    type: input.type === 'text' ? 'text' : input.type === 'radio' ? 'radio' : 'checkbox',
    price: n(input.price),
    max_selections: Math.max(1, n(input.max_selections, 1)),
    promo_price: n(input.promo_price),
    cost: n(input.cost),
    margin_weight: n(input.margin_weight),
    cross_sell: input.cross_sell !== false,
    max_len: Math.max(0, n(input.max_len)),
    sort_order: n(input.sort_order),
    is_active: true,
  }
}

export async function createGroup(input: GroupInput): Promise<AddonGroup | null> {
  const tenant = resolveAdminTenantId()
  const row = groupRow(input, tenant)
  const { data, error } = await supabase.from('addon_groups').insert(row).select().single()
  if (error) { console.error('[createGroup] Error:', error); return null }
  writeAuditLog({ action: 'settings_change', entity_type: 'addon_group', entity_id: row.id, description: `สร้างกลุ่มแอดออนในคลัง: ${row.name}`, metadata: row })
  return data as AddonGroup
}

export async function updateGroup(id: string, patch: Partial<GroupInput>): Promise<AddonGroup | null> {
  const tenant = resolveAdminTenantId()
  const set: Record<string, unknown> = {}
  if (patch.name !== undefined) set.name = String(patch.name).trim()
  if (patch.type !== undefined) set.type = patch.type === 'text' ? 'text' : patch.type === 'radio' ? 'radio' : 'checkbox'
  if (patch.price !== undefined) set.price = n(patch.price)
  if (patch.max_selections !== undefined) set.max_selections = Math.max(1, n(patch.max_selections, 1))
  if (patch.promo_price !== undefined) set.promo_price = n(patch.promo_price)
  if (patch.cost !== undefined) set.cost = n(patch.cost)
  if (patch.margin_weight !== undefined) set.margin_weight = n(patch.margin_weight)
  if (patch.cross_sell !== undefined) set.cross_sell = patch.cross_sell !== false
  if (patch.max_len !== undefined) set.max_len = Math.max(0, n(patch.max_len))
  if (patch.sort_order !== undefined) set.sort_order = n(patch.sort_order)
  if (Object.keys(set).length === 0) return null
  const { data, error } = await supabase.from('addon_groups').update(set).eq('id', id).eq('tenant_id', tenant).select().single()
  if (error) { console.error('[updateGroup] Error:', error); return null }
  writeAuditLog({ action: 'settings_change', entity_type: 'addon_group', entity_id: id, description: 'อัปเดตกลุ่มแอดออนในคลัง', metadata: set })
  await recomposeProductsForGroup(id)
  return data as AddonGroup
}

/** ลบกลุ่ม: ถ้ามีลิงก์ = soft (ปิด is_active) · ถ้าไม่มีลิงก์ = hard (ลบตัวเลือกแล้วกลุ่ม) */
export async function softDeleteGroup(id: string): Promise<boolean> {
  const tenant = resolveAdminTenantId()
  const { count, error: cErr } = await supabase
    .from('product_addon_groups')
    .select('addon_group_id', { count: 'exact', head: true })
    .eq('addon_group_id', id)
  if (cErr) { console.error('[softDeleteGroup] count error:', cErr); return false }
  if ((count || 0) > 0) {
    const { error } = await supabase.from('addon_groups').update({ is_active: false }).eq('id', id).eq('tenant_id', tenant)
    if (error) { console.error('[softDeleteGroup] soft error:', error); return false }
    writeAuditLog({ action: 'settings_change', entity_type: 'addon_group', entity_id: id, description: 'ปิดกลุ่มแอดออนในคลัง (soft — มีลิงก์อยู่)' })
    await recomposeProductsForGroup(id)
    return true
  }
  const { error: oErr } = await supabase.from('addons').delete().eq('addon_group_id', id).eq('tenant_id', tenant)
  if (oErr) { console.error('[softDeleteGroup] option delete error:', oErr); return false }
  const { error } = await supabase.from('addon_groups').delete().eq('id', id).eq('tenant_id', tenant)
  if (error) { console.error('[softDeleteGroup] hard error:', error); return false }
  writeAuditLog({ action: 'settings_change', entity_type: 'addon_group', entity_id: id, description: 'ลบกลุ่มแอดออนในคลัง (hard — ไม่มีลิงก์)' })
  return true
}

/** Hard delete กลุ่มแอดออน: ถอดลิงก์ทั้งหมด → ลบตัวเลือก → ลบกลุ่ม (ใช้เมื่อต้องการลบทิ้งจริง) */
export async function hardDeleteGroup(id: string): Promise<boolean> {
  const tenant = resolveAdminTenantId()
  // 1. ถอดลิงก์ทั้งหมด
  const { error: unlinkErr } = await supabase
    .from('product_addon_groups')
    .delete()
    .eq('addon_group_id', id)
    .eq('tenant_id', tenant)
  if (unlinkErr) { console.error('[hardDeleteGroup] unlink error:', unlinkErr); return false }
  // 2. ลบตัวเลือกทั้งหมด
  const { error: optErr } = await supabase
    .from('addons')
    .delete()
    .eq('addon_group_id', id)
    .eq('tenant_id', tenant)
  if (optErr) { console.error('[hardDeleteGroup] option delete error:', optErr); return false }
  // 3. ลบกลุ่ม
  const { error } = await supabase.from('addon_groups').delete().eq('id', id).eq('tenant_id', tenant)
  if (error) { console.error('[hardDeleteGroup] group delete error:', error); return false }
  writeAuditLog({ action: 'settings_change', entity_type: 'addon_group', entity_id: id, description: 'ลบกลุ่มแอดออนในคลังแบบบังคับ (hard delete — ถอดลิงก์แล้วลบ)' })
  return true
}

// ───────────────────────── Options ─────────────────────────

export interface OptionInput {
  name: string
  price?: number
  promo_price?: number
  cost?: number
  margin_weight?: number
  sort_order?: number
  is_active?: boolean
}

export async function createOption(groupId: string, input: OptionInput): Promise<AddonOption | null> {
  const tenant = resolveAdminTenantId()
  const row = {
    id: rid('ao'),
    addon_group_id: groupId,
    tenant_id: tenant,
    name: String(input.name || '').trim(),
    price: n(input.price),
    promo_price: n(input.promo_price),
    cost: n(input.cost),
    margin_weight: n(input.margin_weight),
    sort_order: n(input.sort_order),
    is_active: input.is_active !== false,
  }
  const { data, error } = await supabase.from('addons').insert(row).select().single()
  if (error) { console.error('[createOption] Error:', error); return null }
  writeAuditLog({ action: 'settings_change', entity_type: 'addon_option', entity_id: row.id, description: `เพิ่มตัวเลือกแอดออน: ${row.name}`, metadata: row })
  await recomposeProductsForGroup(groupId)
  return data as AddonOption
}

export async function updateOption(id: string, patch: Partial<OptionInput>): Promise<AddonOption | null> {
  const tenant = resolveAdminTenantId()
  const set: Record<string, unknown> = {}
  if (patch.name !== undefined) set.name = String(patch.name).trim()
  if (patch.price !== undefined) set.price = n(patch.price)
  if (patch.promo_price !== undefined) set.promo_price = n(patch.promo_price)
  if (patch.cost !== undefined) set.cost = n(patch.cost)
  if (patch.margin_weight !== undefined) set.margin_weight = n(patch.margin_weight)
  if (patch.sort_order !== undefined) set.sort_order = n(patch.sort_order)
  if (patch.is_active !== undefined) set.is_active = patch.is_active !== false
  if (Object.keys(set).length === 0) return null
  const { data, error } = await supabase.from('addons').update(set).eq('id', id).eq('tenant_id', tenant).select().single()
  if (error) { console.error('[updateOption] Error:', error); return null }
  writeAuditLog({ action: 'settings_change', entity_type: 'addon_option', entity_id: id, description: 'อัปเดตตัวเลือกแอดออน', metadata: set })
  if (data?.addon_group_id) await recomposeProductsForGroup(String(data.addon_group_id))
  return data as AddonOption
}

export async function deleteOption(id: string): Promise<boolean> {
  const tenant = resolveAdminTenantId()
  const { data: existing } = await supabase.from('addons').select('addon_group_id').eq('id', id).eq('tenant_id', tenant).maybeSingle()
  const { error } = await supabase.from('addons').delete().eq('id', id).eq('tenant_id', tenant)
  if (error) { console.error('[deleteOption] Error:', error); return false }
  writeAuditLog({ action: 'settings_change', entity_type: 'addon_option', entity_id: id, description: 'ลบตัวเลือกแอดออน' })
  if (existing?.addon_group_id) await recomposeProductsForGroup(String(existing.addon_group_id))
  return true
}

// ───────────────────────── Links (เมนู ↔ กลุ่ม) ─────────────────────────

export interface LinkInput {
  maxSelection?: number
  sortOrder?: number
  /** true = ไม่ recompose ตอนนี้ (ไปเรียก recomposeProductAddons เองหลังอัปเดตครบ — กันอ่านค่าเก่าทับ) */
  skipRecompose?: boolean
}

export async function linkGroup(productId: string, groupId: string, opts?: LinkInput): Promise<ProductAddonLink | null> {
  const tenant = resolveAdminTenantId()
  const { data: existing } = await supabase
    .from('product_addon_groups')
    .select('product_id')
    .eq('product_id', productId)
    .eq('addon_group_id', groupId)
    .maybeSingle()
  if (existing) {
    const set: Record<string, unknown> = { is_active: true }
    if (opts?.maxSelection !== undefined) set.max_selection = n(opts.maxSelection, -1)
    if (opts?.sortOrder !== undefined) set.sort_order = n(opts.sortOrder)
    const { data, error } = await supabase.from('product_addon_groups').update(set).eq('product_id', productId).eq('addon_group_id', groupId).eq('tenant_id', tenant).select().single()
    if (error) { console.error('[linkGroup] update error:', error); return null }
    if (!opts?.skipRecompose) await recomposeProductAddons(productId)
    return data as ProductAddonLink
  }
  // R180: ผูกกลุ่มใหม่โดยไม่ระบุ sortOrder = ต่อท้ายลำดับเดิมของเมนูนี้ (max+1)
  // เดิมแปะ 0 ทุกลิงก์ → sort_order ทับซ้อนทั้งเมนู → ลำดับหน้าร้านขึ้นกับ tie-break ที่แอดมินมองไม่เห็น
  let insertSort = n(opts?.sortOrder)
  if (opts?.sortOrder === undefined) {
    const existingSorts = await supabase
      .from('product_addon_groups')
      .select('sort_order')
      .eq('product_id', productId)
      .eq('tenant_id', tenant)
    insertSort = (existingSorts.data ?? []).reduce((mx, r) => Math.max(mx, n(r.sort_order, -1)), -1) + 1
  }
  const row = {
    product_id: productId,
    addon_group_id: groupId,
    tenant_id: tenant,
    max_selection: opts?.maxSelection !== undefined ? n(opts.maxSelection, -1) : -1,
    sort_order: insertSort,
    is_active: true,
  }
  const { data, error } = await supabase.from('product_addon_groups').insert(row).select().single()
  if (error) { console.error('[linkGroup] insert error:', error); return null }
  writeAuditLog({ action: 'settings_change', entity_type: 'product_addon_link', entity_id: `${productId}:${groupId}`, description: 'ผูกกลุ่มแอดออนเข้าเมนู', metadata: row })
  await recomposeProductAddons(productId)
  return data as ProductAddonLink
}

export async function unlinkGroup(productId: string, groupId: string): Promise<boolean> {
  const tenant = resolveAdminTenantId()
  const { error } = await supabase.from('product_addon_groups').delete().eq('product_id', productId).eq('addon_group_id', groupId).eq('tenant_id', tenant)
  if (error) { console.error('[unlinkGroup] Error:', error); return false }
  writeAuditLog({ action: 'settings_change', entity_type: 'product_addon_link', entity_id: `${productId}:${groupId}`, description: 'ถอดกลุ่มแอดออนออกจากเมนู' })
  await recomposeProductAddons(productId)
  return true
}

export async function setLinkActive(productId: string, groupId: string, active: boolean): Promise<boolean> {
  const tenant = resolveAdminTenantId()
  const { error } = await supabase.from('product_addon_groups').update({ is_active: active }).eq('product_id', productId).eq('addon_group_id', groupId).eq('tenant_id', tenant)
  if (error) { console.error('[setLinkActive] Error:', error); return false }
  writeAuditLog({ action: 'settings_change', entity_type: 'product_addon_link', entity_id: `${productId}:${groupId}`, description: active ? 'เปิดลิงก์แอดออนในเมนู' : 'ปิดลิงก์แอดออนในเมนู' })
  await recomposeProductAddons(productId)
  return true
}

// ───────────────────────── Recompose (write-through snapshot) ─────────────────────────

/** เขียน products.addons ของเมนูหนึ่งเมนูจากคลังจริง (ผ่าน compose เท่านั้น) */
export async function recomposeProductAddons(productId: string): Promise<boolean> {
  const lib = await listAddonLibrary()
  const links = lib.links.filter((l) => String(l.product_id) === String(productId))
  const addons = composeProductAddons({ links, groups: lib.groups, options: lib.options }) as AddonJson[]
  const updated = await updateProduct(productId, { addons })
  return !!updated
}

/** recompose ทุกเมนูที่ลิงก์กลุ่มนี้ (หลัง group/option เปลี่ยน) */
export async function recomposeProductsForGroup(groupId: string): Promise<void> {
  const tenant = resolveAdminTenantId()
  const { data, error } = await supabase.from('product_addon_groups').select('product_id').eq('addon_group_id', groupId).eq('tenant_id', tenant)
  if (error) { console.error('[recomposeProductsForGroup] Error:', error); return }
  const ids = Array.from(new Set((data || []).map((r) => String((r as { product_id: string }).product_id))))
  for (const pid of ids) await recomposeProductAddons(pid)
}

// ───────────────────────── Import (JSON → library, idempotent) ─────────────────────────

export interface ImportResult {
  groups: number
  options: number
  links: number
  skipped: number
}

/**
 * นำเข้า products.addons (JSON เดิม) เข้าคลัง แบบ idempotent:
 * - dedupe กลุ่มตามชื่อ (case-insensitive) ต่อ tenant → เจอแล้วใช้ซ้ำ
 * - สร้างตัวเลือกจาก addon.options (+ option_prices) เฉพาะที่ยังไม่มีในกลุ่มนั้น
 * - ผูกเมนู↔กลุ่ม (ข้ามถ้าลิงก์อยู่แล้ว) · max_selection จาก addon.max_selections
 * เรียกครั้งเดียวก็ได้ / เรียกซ้ำก็ไม่พัง (ไม่สร้างซ้ำ)
 */
export async function importAddonsFromProducts(tenantId?: string): Promise<ImportResult> {
  const tenant = tenantId || resolveAdminTenantId()
  const result: ImportResult = { groups: 0, options: 0, links: 0, skipped: 0 }

  const lib = await listAddonLibrary(tenant)
  const groupsByName = new Map<string, AddonGroup>()
  for (const g of lib.groups) groupsByName.set(String(g.name).trim().toLowerCase() + '|' + g.type, g)
  const optionsByGroup = new Map<string, Set<string>>()
  for (const o of lib.options) {
    const key = String(o.addon_group_id)
    const set = optionsByGroup.get(key) ?? new Set<string>()
    set.add(String(o.name).trim().toLowerCase())
    optionsByGroup.set(key, set)
  }
  const linked = new Set<string>(lib.links.map((l) => `${l.product_id}:${l.addon_group_id}`))

  const products = await getProducts(tenant)
  for (const p of products) {
    const addons = Array.isArray(p.addons) ? p.addons : []
    for (const a of addons) {
      if (!a || !a.id) continue
      const name = String(a.name || '').trim()
      if (!name) { result.skipped++; continue }
      const type = a.type === 'text' ? 'text' : a.type === 'radio' ? 'radio' : 'checkbox'
      const key = name.toLowerCase() + '|' + type

      let group = groupsByName.get(key)
      if (!group) {
        const created = await createGroup({
          name,
          type: a.type,
          price: n(a.price),
          max_selections: Math.max(1, n(a.max_selections, 1)),
          promo_price: n(a.promo_price),
          cost: n(a.cost),
          margin_weight: n(a.margin_weight),
          cross_sell: a.cross_sell !== false,
          max_len: n(a.max_len),
          sort_order: result.groups,
        })
        if (!created) { result.skipped++; continue }
        group = created
        groupsByName.set(key, group)
        optionsByGroup.set(group.id, new Set<string>())
        result.groups++
      }

      const existingOpts = optionsByGroup.get(group.id) ?? new Set<string>()
      const optNames = Array.isArray(a.options) ? a.options.map(String) : []
      const table = (a.option_prices && typeof a.option_prices === 'object') ? a.option_prices as Record<string, number> : {}
      let optIdx = 0
      for (const optName of optNames) {
        const trimmed = optName.trim()
        if (!trimmed) continue
        if (existingOpts.has(trimmed.toLowerCase())) { optIdx++; continue }
        const createdOpt = await createOption(group.id, {
          name: trimmed,
          price: n(table[trimmed]),
          sort_order: optIdx,
        })
        if (createdOpt) {
          existingOpts.add(trimmed.toLowerCase())
          result.options++
        }
        optIdx++
      }
      optionsByGroup.set(group.id, existingOpts)

      const linkKey = `${p.id}:${group.id}`
      if (linked.has(linkKey)) continue
      const linkedRow = await linkGroup(p.id, group.id, { maxSelection: Math.max(1, n(a.max_selections, 1)) })
      if (linkedRow) { linked.add(linkKey); result.links++ }
    }
  }

  writeAuditLog({ action: 'settings_change', entity_type: 'addon_library', description: 'นำเข้าแอดออนจาก products.addons เข้าคลัง', metadata: result })
  return result
}