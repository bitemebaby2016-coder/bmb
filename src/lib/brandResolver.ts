

// ============================================
// Bite Me Baby — Brand Resolver (TEN-05: Customer/Public Routing Foundation)
// Pure server-side/public resolver: resolve by URL param, subdomain hint, or default.
// Returns canonical { tenant_id, brand_id, brand } tuple.
// All downstream consumers use this — never hardcode if/else per brand.
// ============================================

import { supabase } from './supabase'

export type ResolvedBrandResult = {
  /** Brand slug that led to resolution */
  slug: string
  /** Brand primary key */
  brand_id: string
  /** Tenant ID this brand belongs to */
  tenant_id: string
  /** Full brand row from DB (presentation fields) */
  brand: {
    id: string
    tenant_id: string
    name: string
    display_name: string
    tagline: string
    description: string
    logo_url_icon: string
    status: 'active' | 'inactive' | 'suspended'
    is_default: boolean
    is_published: boolean
    theme_tokens: Record<string, any>
    created_at: string
    updated_at: string
  } | null
  /** Fallback path: how we arrived at this brand */
  source: 'url-param' | 'tenant-default' | 'first-active' | 'global-fallback' | 'fallback'
}

/** Resolve brand by slug — returns only active+published brands */
export async function resolveBrandBySlug(slug: string): Promise<ResolvedBrandResult | null> {
  const { data, error } = await supabase
    .from('brands')
    .select('*')
    .eq('slug', slug.trim())
    .eq('is_published', true)
    .eq('status', 'active')
    .maybeSingle()

  if (error || !data) return null
  return {
    slug,
    brand_id: data.id,
    tenant_id: data.tenant_id!,
    brand: data as any,
    source: 'url-param'
  }
}

/** Resolve default brand for a given tenant */
export async function resolveDefaultBrand(tenantId: string): Promise<ResolvedBrandResult | null> {
  const { data, error } = await supabase
    .from('brands')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('is_default', true)
    .eq('is_published', true)
    .eq('status', 'active')
    .maybeSingle()

  if (error || !data) return null
  return {
    slug: data.slug,
    brand_id: data.id,
    tenant_id: data.tenant_id!,
    brand: data as any,
    source: 'tenant-default'
  }
}

/** Resolve tenant id by tenant slug (R166 Phase 7: ?brand= may carry a tenant slug) */
export async function resolveTenantIdBySlug(slug: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('tenants')
    .select('id')
    .eq('slug', slug.trim())
    .maybeSingle()
  if (error || !data?.id) return null
  return data.id as string
}

/** Resolve first active published brand (optionally scoped to tenant, or global if tenant is null) */
export async function resolveFirstActiveBrand(tenantId: string | null): Promise<ResolvedBrandResult | null> {
  let query = supabase.from('brands').select('*')
    .eq('is_published', true)
    .eq('status', 'active')
    .order('is_default', { ascending: false })
    .limit(1)
  
  if (tenantId) {
    query = query.eq('tenant_id', tenantId)
  } else {
    // Global fallback: first active published brand across ALL tenants
    query = query.order('created_at', { ascending: true }).limit(1)
  }
  
  const { data, error } = await query.maybeSingle()
  if (error || !data) return null
  return {
    slug: data.slug,
    brand_id: data.id,
    tenant_id: data.tenant_id!,
    brand: data as any,
    source: tenantId ? 'first-active' : 'global-fallback'
  }
}

/**
 * Universal brand resolver — input varies, output always consistent.
 * Resolution chain:
 * 1. ?brand=<slug> → direct lookup
 * 2. Default brand for resolved tenant → via tenants.default_brand_id
 * 3. First active brand for tenant → fallback
 * 4. Global fallback → first active brand across all tenants (TEN-06: uses resolvedBrandStore)
 */
export interface UrlParamContext {
  brandSlug?: string
}

export interface ResolveOptions {
  urlParams?: UrlParamContext
  /** Optional explicit tenant_hint (NOT trusted — only used for fallback ordering) */
  tenantHint?: string
}

export async function resolveBrand(opts: ResolveOptions): Promise<ResolvedBrandResult> {
  const urlParams = opts?.urlParams; const tenantHint = opts?.tenantHint

  // 1. Direct URL param lookup
  if (opts.urlParams?.brandSlug && opts.urlParams.brandSlug.trim()) {
    const result = await resolveBrandBySlug(opts.urlParams!.brandSlug)
    if (result) return result
    console.warn('[BrandResolver] Brand not found or not active:', opts.urlParams?.brandSlug)
    // 1b. R166 Phase 7: ?brand= may carry a TENANT slug (e.g. crymebaby) → resolve tenant → default/first active brand
    const tenantId = await resolveTenantIdBySlug(opts.urlParams!.brandSlug)
    if (tenantId) {
      const def = await resolveDefaultBrand(tenantId)
      if (def) return def
      const first = await resolveFirstActiveBrand(tenantId)
      if (first) return first
    }
  }

  // 2. Try tenant_hint's default brand
  if (tenantHint) {
    const result = await resolveDefaultBrand(tenantHint)
    if (result) return result
  }

  // 3. Try tenant_hint's first active brand
  if (tenantHint) {
    const result = await resolveFirstActiveBrand(tenantHint)
    if (result) return result
  }

  // 4. Global fallback — use TEN-06 adminTenantContext if available, otherwise first active published brand
  const globalFallback = await resolveFirstActiveBrand(null)
  if (globalFallback) return globalFallback

  // 5. Ultimate fallback
  console.error('[BrandResolver] No active brands found! Returning fallback.')
  return {
    slug: 'unknown',
    brand_id: '',
    tenant_id: 'tenant-bmb-001', // Last resort — should never happen in normal operation
    brand: null,
    source: 'fallback'
  }
}

/** Quick validation — does this brand slug exist and is it accessible? */
export async function validateBrandAccessible(slug: string): Promise<boolean> {
  const { count, error } = await supabase
    .from('brands')
    .select('id', { count: 'exact', head: true })
    .eq('slug', slug.trim())
    .eq('is_published', true)
    .eq('status', 'active')

  if (error) return false
  return (count ?? 0) > 0
}

// ============================================
// TEN-07: Branch Resolution (Public Checkout Integration)
// Resolve active branch from URL param or first available round's branch
// ============================================

export type ResolvedBranchResult = {
  /** Branch primary key */
  branch_id: string
  /** Full branch row from DB */
  branch: {
    id: string
    name: string
    slug: string
    tenant_id: string
    status: 'active' | 'inactive' | 'suspended'
    kitchen_latitude?: number
    kitchen_longitude?: number
    created_at: string
  } | null
  /** How we arrived at this branch */
  source: 'url-param' | 'round-based' | 'tenant-default' | 'fallback'
}

/** Resolve branch by explicit branch_slug URL param */
export async function resolveBranchBySlug(slug: string): Promise<ResolvedBranchResult | null> {
  const { data, error } = await supabase
    .from('branches')
    .select('*')
    .eq('slug', slug.trim())
    .eq('status', 'active')
    .maybeSingle()

  if (error || !data) return null
  return {
    branch_id: data.id,
    branch: data as any,
    source: 'url-param'
  }
}

/** Resolve branch from an active delivery_round */
export async function resolveBranchFromRound(roundId: string): Promise<ResolvedBranchResult | null> {
  const { data, error } = await supabase
    .from('delivery_rounds')
    .select('branch_id')
    .eq('id', roundId)
    .eq('status', 'active')
    .single()

  if (error || !data?.branch_id) return null

  // Fetch full branch details
  const { data: branchData, error: branchError } = await supabase
    .from('branches')
    .select('*')
    .eq('id', data.branch_id)
    .eq('status', 'active')
    .maybeSingle()

  if (branchError || !branchData) return null

  return {
    branch_id: branchData.id,
    branch: branchData as any,
    source: 'round-based'
  }
}

/** Universal public branch resolver — input varies, output always consistent. */
export interface PublicBranchResolveOptions {
  urlParams?: {
    branchSlug?: string
    roundId?: string
  }
}

export async function resolvePublicBranch(opts: PublicBranchResolveOptions): Promise<ResolvedBranchResult> {
  const urlParams = opts?.urlParams

  // 1. Direct URL param lookup (?branch=<slug>)
  if (urlParams?.branchSlug && urlParams.branchSlug.trim()) {
    const result = await resolveBranchBySlug(urlParams.branchSlug)
    if (result) return result
    console.warn('[BranchResolver] Branch not found or inactive:', urlParams?.branchSlug)
  }

  // 2. Resolve from selected round ?roundId=<id>
  if (urlParams?.roundId) {
    const result = await resolveBranchFromRound(urlParams.roundId)
    if (result) return result
    console.warn('[BranchResolver] Active round not found:', urlParams?.roundId)
  }

  // 3. Fallback — first active branch
  const fallback = await supabase
    .from('branches')
    .select('*')
    .eq('status', 'active')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!fallback.error && fallback.data) {
    return {
      branch_id: fallback.data.id,
      branch: fallback.data as any,
      source: 'fallback'
    }
  }

  // 4. Ultimate fallback — should never happen in normal operation
  console.error('[BranchResolver] No active branches found!')
  return {
    branch_id: '',
    branch: null,
    source: 'fallback'
  }
}
