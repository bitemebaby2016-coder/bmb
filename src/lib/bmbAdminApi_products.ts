// ============================================
// Bite Me Baby Admin API - Products & Categories (TEN-06: Tenant-scoped via adminTenantContext)
// TEN-05: Catalog queries are tenant-scoped via brandContextStore
// TEN-06: Now uses adminTenantContext for active tenant boundary enforcement
// ============================================

import { supabase } from './supabase'
import type { Product, ProductCategory, ProductAddon, RoundPeriod, DeliveryRound, MenuSection } from '@/types'
import { useBrandContextStore } from '@/store/resolvedBrandStore'
import { useAdminTenantContextStore } from '@/lib/adminTenantContext'
import { resolveActiveBrandId, scopeByBrand } from '@/lib/tenantScopedReads'

/**
 * TEN-06/07: resolve the tenant for admin writes.
 * Priority: adminTenantContext (TenantSelector) → brandContext (customer resolve) → seed default.
 * Every INSERT into a tenant-scoped table MUST go through this (migration 103 adds the
 * DB-side default as a safety net, but explicit is better than implicit).
 */
export function resolveAdminTenantId(): string {
  const ctx = useAdminTenantContextStore.getState().activeTenantId
  if (ctx) return ctx
  const brand = useBrandContextStore.getState().resolved?.tenant_id
  if (brand) return brand
  return 'tenant-bmb-001'
}


/** JSON shape stored in products.addons (no product_id inside the JSON array). */
export type AddonJson = Omit<ProductAddon, 'product_id'>

export interface ProductForm {
  id?: string
  name: string
  description: string
  price: number
  category_id: string
  image_url: string
  is_available: boolean
  is_featured: boolean
  is_preorder?: boolean
  available_same_day?: boolean
  available_preorder?: boolean
  prep_minutes: number
  sort_order?: number
  // ✅ migration 170: ต้นทุนต่อหน่วย (แอดมินกรอก — ใช้คำนวณกำไร real-time)
  cogs?: number
  packaging_cost?: number
  other_unit_cost?: number
  delivery_round_id?: string
  scheduled_date?: string
  addons?: AddonJson[]
}

// ============================================
// Products API — Supabase-backed + TEN-06 tenant-scoped
// ============================================

/** Get products with optional tenant filter (TEN-06: auto-scope from adminTenantContext or brand context) */
export async function getProducts(tenantHint?: string): Promise<Product[]> {
  // TEN-06: Prefer explicit adminTenantContext activeTenantId
  let effectiveTenant = tenantHint || useAdminTenantContextStore.getState().activeTenantId
  if (!effectiveTenant) {
    effectiveTenant = (useBrandContextStore.getState().resolved?.tenant_id as string | null) || null
  }
  
  let query = supabase.from('products').select('*').order('sort_order', { ascending: true })
  
  if (effectiveTenant) {
    query = query.eq('tenant_id', effectiveTenant)
  } else {
    // No tenant resolved → show all (fallback for unauthenticated / bootstrapping)
    // Will be RLS-enforced by DB policies anyway
  }
  // R166 Phase 7 (F-TEN1): brand-scoped menu — NULL brand_id = shared (เมนูเดิมไม่หาย)
  query = scopeByBrand(query, resolveActiveBrandId())

  const { data, error } = await query
  if (error) { console.error('[getProducts] Error:', error); return [] }
  return (data || []) as Product[]
}

export async function getProductsAdmin(): Promise<Product[]> {
  // TEN-06: Platform admin sees ALL products; tenant admin only sees own tenant's
  const ctx = useAdminTenantContextStore.getState()
  const isPlatform = ctx.isAdminScopePlatform
  
  let query = supabase.from('products').select('*').order('sort_order', { ascending: true })
  
  if (!isPlatform && ctx.activeTenantId) {
    query = query.eq('tenant_id', ctx.activeTenantId)
  }
  // If platform admin with no activeTenant selected → show all (RLS will enforce)
  
  const { data, error } = await query
  if (error) { console.error('[getProductsAdmin] Error:', error); return [] }
  return (data || []) as Product[]
}

export async function getProduct(id: string): Promise<Product | null> {
  const { data, error } = await supabase.from('products').select('*').eq('id', id).single()
  if (error) { console.error('[getProduct] Error:', error); return null }
  return data as Product
}

export async function getSameDayProducts(): Promise<Product[]> {
  // Canonical mode column (migration 023). Fallback keeps legacy rows working:
  // a product without the column defaults to same-day-orderable (DB default true).
  let query = supabase.from('products').select('*').eq('is_available', true).order('sort_order', { ascending: true })
  query = scopeByBrand(query, resolveActiveBrandId())
  const { data, error } = await query
  if (error) { console.error('[getSameDayProducts] Error:', error); return [] }
  return ((data || []) as Product[]).filter((p) => p.available_same_day ?? !p.is_preorder)
}

export async function getPreorderProducts(): Promise<Product[]> {
  // Canonical mode column (migration 023). Fallback = deprecated alias mirror.
  let query = supabase.from('products').select('*').eq('is_available', true).order('sort_order', { ascending: true })
  query = scopeByBrand(query, resolveActiveBrandId())
  const { data, error } = await query
  if (error) { console.error('[getPreorderProducts] Error:', error); return [] }
  return ((data || []) as Product[]).filter((p) => p.available_preorder ?? p.is_preorder)
}

export async function getFeaturedProducts(): Promise<Product[]> {
  let query = supabase.from('products').select('*').eq('is_available', true).eq('is_featured', true).order('sort_order', { ascending: true })
  query = scopeByBrand(query, resolveActiveBrandId())
  const { data, error } = await query
  if (error) { console.error('[getFeaturedProducts] Error:', error); return [] }
  return (data || []) as Product[]
}

export interface MenuSalesStat {
  product_id: string
  sold_count: number
}

// R73g: ยอดขายจริงต่อสินค้า (m192 menu_sales_stats · หน้าต่าง N วัน · ไม่มี PII/ไม่มียอดเงิน)
// คืน [] เมื่อ RPC ไม่พร้อม/มีปัญหา = caller fallback ไป heuristic เดิม (ไม่ปลอมข้อมูล)
export async function getMenuSalesStats(days = 30): Promise<MenuSalesStat[]> {
  try {
    const { data, error } = await supabase.rpc('menu_sales_stats', { p_days: days })
    if (error || !Array.isArray(data)) return []
    return data.map((r: { product_id?: string; sold_count?: number }) => ({
      product_id: String(r?.product_id ?? ''),
      sold_count: Number(r?.sold_count) || 0,
    }))
  } catch {
    return []
  }
}

export async function createProduct(data: ProductForm): Promise<Product | null> {
  const productData = {
    // Unique even for rapid consecutive creations (Date.now() alone can
    // collide within the same millisecond → duplicate TEXT PK error).
    id: data.id || `prod-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: data.name, description: data.description, price: data.price,
    category_id: data.category_id, image_url: data.image_url,
    is_available: data.is_available, is_featured: data.is_featured,
    is_preorder: data.is_preorder ?? false,
    available_same_day: data.available_same_day ?? true,
    available_preorder: data.available_preorder ?? data.is_preorder ?? false,
    prep_minutes: data.prep_minutes,
    sort_order: data.sort_order || 0, delivery_round_id: data.delivery_round_id,
    scheduled_date: data.scheduled_date,
    // migration 170: ต้นทุนต่อหน่วย (ค่าเริ่มต้น 0 — แอดมินแก้ภายหลังได้)
    cogs: data.cogs ?? 0,
    packaging_cost: data.packaging_cost ?? 0,
    other_unit_cost: data.other_unit_cost ?? 0,
    addons: Array.isArray(data.addons) ? data.addons : [],
    tenant_id: resolveAdminTenantId(),
  }
  const { data: result, error } = await supabase.from('products').insert(productData).select().single()
  if (error) { console.error('[createProduct] Error:', error); return null }
  return result as Product
}

export async function updateProduct(id: string, data: Partial<ProductForm>): Promise<Product | null> {
  const updateData: any = { ...data }
  const { data: result, error } = await supabase.from('products').update(updateData).eq('id', id).select().single()
  if (error) { console.error('[updateProduct] Error:', error); return null }
  return result as Product
}

export async function deleteProduct(id: string): Promise<boolean> {
  const { error } = await supabase.from('products').delete().eq('id', id)
  if (error) { console.error('[deleteProduct] Error:', error); return false }
  return true
}

// ============================================
// Delivery Rounds API — Supabase-backed (v3.1+)
// ============================================

export interface DeliveryRoundForm {
  id?: string
  round_key: RoundPeriod
  display_name: string
  cutoff_time: string
  delivery_start: string
  delivery_end: string
  max_capacity: number
  date: string
}

export async function getDeliveryRounds(): Promise<DeliveryRound[]> {
  // DB columns: scheduled_date (not 'date'), name (not 'round_key')
  const { data, error } = await supabase.from('delivery_rounds').select('*').order('scheduled_date').order('name', { ascending: true })
  if (error) { console.error('[getDeliveryRounds] Error:', error); return [] }
  return (data || []) as DeliveryRound[]
}

export async function getActiveDeliveryRounds(): Promise<DeliveryRound[]> {
  const today = new Date().toISOString().split('T')[0]
  // DB columns: scheduled_date (not 'date'), name (not 'round_key')
  const { data, error } = await supabase.from('delivery_rounds').select('*').eq('scheduled_date', today).eq('status', 'active').order('name', { ascending: true })
  if (error) { console.error('[getActiveDeliveryRounds] Error:', error); return [] }
  return (data || []) as DeliveryRound[]
}

/** TEN-07: resolve the branch for admin writes — delivery_rounds RLS (is_branch_admin) requires branch_id. */
export async function resolveAdminBranchId(): Promise<string> {
  const ctx = useAdminTenantContextStore.getState().activeBranchId
  if (ctx) return ctx
  const tenant = resolveAdminTenantId()
  const { data } = await supabase
    .from('branches')
    .select('id')
    .eq('tenant_id', tenant)
    .eq('status', 'active')
    .order('created_at', { ascending: true })
    .limit(1)
  return (data?.[0]?.id as string) || 'branch-tenant-bmb-001-main'
}

export async function createDeliveryRound(data: DeliveryRoundForm): Promise<DeliveryRound | null> {
  // DB columns: scheduled_date (not 'date'), name/round_key (not 'round_key')
  // MIG-119 FIX: delivery_rounds RLS = is_branch_admin(branch_id) → without
  //   branch_id every create failed ("violates row-level security policy").
  const { data: result, error } = await supabase.from('delivery_rounds').insert({ id: data.id || `round-${Date.now()}`, name: data.round_key, round_key: data.round_key, display_name: data.display_name, cutoff_time: data.cutoff_time, delivery_start: data.delivery_start, delivery_end: data.delivery_end, max_capacity: data.max_capacity, scheduled_date: data.date, date: data.date, status: 'active', current_count: 0, tenant_id: resolveAdminTenantId(), branch_id: await resolveAdminBranchId() }).select().single()
  if (error) { console.error('[createDeliveryRound] Error:', error); return null }
  return result as DeliveryRound
}

export async function closeDeliveryRound(id: string): Promise<DeliveryRound | null> {
  const { data: result, error } = await supabase.from('delivery_rounds').update({ status: 'closed' }).eq('id', id).select().single()
  if (error) { console.error('[closeDeliveryRound] Error:', error); return null }
  return result as DeliveryRound
}

// ============================================
// Categories API — Supabase-backed
// ============================================

export interface CategoryForm {
  id?: string
  name: string
  slug: string
  icon: string
  sort_order: number
  is_active: boolean
  /** migration 185 — สวิตช์แอดมิน per-category (undefined = true) */
  allow_same_day?: boolean
  allow_pre_order?: boolean
}

export async function getCategories(): Promise<ProductCategory[]> {
  // TEN-05: Tenant-scope via resolved brand context
  const currentTenant = useBrandContextStore.getState().resolved?.tenant_id
  let query = supabase.from('product_categories').select('*').eq('is_active', true).order('sort_order', { ascending: true })
  if (currentTenant) {
    query = query.eq('tenant_id', currentTenant)
  }
  const { data, error } = await query
  if (error) { console.error('[getCategories] Error:', error); return [] }
  return (data || []) as ProductCategory[]
}

export async function getCategoriesAdmin(): Promise<ProductCategory[]> {
  const { data, error } = await supabase.from('product_categories').select('*').order('sort_order', { ascending: true })
  if (error) { console.error('[getCategoriesAdmin] Error:', error); return [] }
  return (data || []) as ProductCategory[]
}

export async function createCategory(data: { id?: string; name: string; slug: string; icon: string; sort_order: number; is_active: boolean; menu_section_id?: string | null; allow_same_day?: boolean; allow_pre_order?: boolean }): Promise<ProductCategory | null> {
  const { data: result, error } = await supabase.from('product_categories').insert({ id: data.id || `cat-${Date.now()}`, name: data.name, slug: data.slug, icon: data.icon, sort_order: data.sort_order, is_active: data.is_active, menu_section_id: data.menu_section_id ?? null, allow_same_day: data.allow_same_day ?? true, allow_pre_order: data.allow_pre_order ?? true, tenant_id: resolveAdminTenantId() }).select().single()
  if (error) { console.error('[createCategory] Error:', error); return null }
  return result as ProductCategory
}

// migration 185 — เพิ่ม allow_same_day/allow_pre_order (สวิตช์แอดมิน per-category)
export async function updateCategory(id: string, data: Partial<{ name: string; icon: string; sort_order: number; is_active: boolean; menu_section_id: string | null; allow_same_day: boolean; allow_pre_order: boolean }>): Promise<ProductCategory | null> {
  const { data: result, error } = await supabase.from('product_categories').update(data).eq('id', id).select().single()
  if (error) { console.error('[updateCategory] Error:', error); return null }
  return result as ProductCategory
}

export async function deleteCategory(id: string): Promise<boolean> {
  const { error } = await supabase.from('product_categories').delete().eq('id', id)
  if (error) { console.error('[deleteCategory] Error:', error); return false }
  return true
}

// ============================================
// Sections (migration 055 — CAT-01: Menu → Section → Category → Product)
// Tenant-owned catalog (TEN-D01=A) — section is a real catalog entity.
// ============================================

export interface SectionForm {
  id?: string
  name: string
  slug: string
  description?: string
  sort_order: number
  is_active: boolean
}

export async function getSections(): Promise<MenuSection[]> {
  // TEN-05: Tenant-scope via resolved brand context
  const currentTenant = useBrandContextStore.getState().resolved?.tenant_id
  let query = supabase.from('menu_sections').select('*').eq('is_active', true).order('sort_order', { ascending: true })
  if (currentTenant) {
    query = query.eq('tenant_id', currentTenant)
  }
  const { data, error } = await query
  if (error) { console.error('[getSections] Error:', error); return [] }
  return (data || []) as MenuSection[]
}

export async function getSectionsAdmin(): Promise<MenuSection[]> {
  const { data, error } = await supabase.from('menu_sections').select('*').order('sort_order', { ascending: true })
  if (error) { console.error('[getSectionsAdmin] Error:', error); return [] }
  return (data || []) as MenuSection[]
}

export async function createSection(data: SectionForm): Promise<MenuSection | null> {
  const { data: result, error } = await supabase.from('menu_sections').insert({
    id: data.id || `sec-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: data.name, slug: data.slug, description: data.description ?? '',
    sort_order: data.sort_order, is_active: data.is_active,
    tenant_id: resolveAdminTenantId(),
  }).select().single()
  if (error) { console.error('[createSection] Error:', error); return null }
  return result as MenuSection
}

export async function updateSection(id: string, data: Partial<SectionForm>): Promise<MenuSection | null> {
  const { data: result, error } = await supabase.from('menu_sections').update(data).eq('id', id).select().single()
  if (error) { console.error('[updateSection] Error:', error); return null }
  return result as MenuSection
}

// Archive (CAT-D04=B): deactivate — NOT a hard delete.
export async function archiveSection(id: string): Promise<MenuSection | null> {
  return updateSection(id, { is_active: false })
}

export async function restoreSection(id: string): Promise<MenuSection | null> {
  return updateSection(id, { is_active: true })
}

// ============================================
// Soft archive (migration 055 — CAT-D04=B)
// archive = archived:true + is_available:false → RLS hides from customers,
// server gate (trg_catalog_visibility_gate) rejects new orders.
// restore = archived:false (availability stays OFF; admin re-enables explicitly).
// ============================================

export async function archiveProduct(id: string): Promise<Product | null> {
  const { data, error } = await supabase.from('products').update({ archived: true, is_available: false }).eq('id', id).select().single()
  if (error) { console.error('[archiveProduct] Error:', error); return null }
  return data as Product
}

export async function restoreProduct(id: string): Promise<Product | null> {
  const { data, error } = await supabase.from('products').update({ archived: false }).eq('id', id).select().single()
  if (error) { console.error('[restoreProduct] Error:', error); return null }
  return data as Product
}

export async function archiveCategory(id: string): Promise<ProductCategory | null> {
  const { data, error } = await supabase.from('product_categories').update({ archived: true, is_active: false }).eq('id', id).select().single()
  if (error) { console.error('[archiveCategory] Error:', error); return null }
  return data as ProductCategory
}

export async function restoreCategory(id: string): Promise<ProductCategory | null> {
  const { data, error } = await supabase.from('product_categories').update({ archived: false }).eq('id', id).select().single()
  if (error) { console.error('[restoreCategory] Error:', error); return null }
  return data as ProductCategory
}

