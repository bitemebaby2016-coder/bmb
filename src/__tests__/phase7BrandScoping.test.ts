// ============================================
// BMB — Phase 7 (F-TEN1) brand scoping tests (R166)
// ยืนยัน (Owner 2026-12-01):
//   - tenantScopedReads: brandScopeOr / scopeByBrand (NULL = shared)
//   - brandResolver: ?brand= รองรับ tenant slug (fallback → default/first active)
//   - product reads (client + server) wire brand scope
// ============================================

import { describe, it, expect, vi } from 'vitest'
import { brandScopeOr, scopeByBrand } from '../lib/tenantScopedReads'
import resolverSrc from '../lib/brandResolver.ts?raw'
import productsApiSrc from '../lib/bmbAdminApi_products.ts?raw'
import aiDbContextSrc from '../lib/aiDbContext.ts?raw'
import shopCtxSrc from '../../supabase/functions/_shared/shopContext.ts?raw'
import workerSrc from '../../supabase/functions/social-ai-worker/index.ts?raw'
import postWorkerSrc from '../../supabase/functions/social-post-worker/index.ts?raw'

describe('tenantScopedReads — brand scope filter', () => {
  it('brandScopeOr(null) = null (ไม่ต้อง filter)', () => {
    expect(brandScopeOr(null)).toBeNull()
    expect(brandScopeOr(undefined)).toBeNull()
  })
  it('brandScopeOr(id) = brand_id.eq.<id>,brand_id.is.null (NULL = shared)', () => {
    expect(brandScopeOr('brand-x')).toBe('brand_id.eq.brand-x,brand_id.is.null')
  })
  it('scopeByBrand เรียก .or เมื่อมี brandId', () => {
    const or = vi.fn()
    const q = { or } as unknown as { or: (f: string) => unknown }
    scopeByBrand(q, 'brand-x')
    expect(or).toHaveBeenCalledWith('brand_id.eq.brand-x,brand_id.is.null')
  })
  it('scopeByBrand คืน query เดิมเมื่อไม่มี brandId', () => {
    const or = vi.fn()
    const q = { or } as unknown as { or: (f: string) => unknown }
    expect(scopeByBrand(q, null)).toBe(q)
    expect(or).not.toHaveBeenCalled()
  })
})

describe('brandResolver — ?brand= รองรับ tenant slug', () => {
  it('มี resolveTenantIdBySlug + ใช้ใน resolveBrand (fallback 1b)', () => {
    expect(resolverSrc).toMatch(/export async function resolveTenantIdBySlug/)
    expect(resolverSrc).toMatch(/resolveTenantIdBySlug\(opts\.urlParams!\.brandSlug\)/)
    expect(resolverSrc).toMatch(/resolveDefaultBrand\(tenantId\)/)
    expect(resolverSrc).toMatch(/resolveFirstActiveBrand\(tenantId\)/)
  })
})

describe('product reads wire brand scope (client + server)', () => {
  it('client getProducts/getSameDay/getPreorder/getFeatured ใช้ scopeByBrand', () => {
    expect(productsApiSrc).toMatch(/import \{ resolveActiveBrandId, scopeByBrand \} from '@\/lib\/tenantScopedReads'/)
    // 4 จุด: getProducts + 3 ตัวที่เหลือ
    const count = (productsApiSrc.match(/scopeByBrand\(query, resolveActiveBrandId\(\)\)/g) || []).length
    expect(count).toBeGreaterThanOrEqual(4)
  })
  it('aiDbContext กรองตาม resolveActiveBrandId (NULL = shared)', () => {
    // R213: import ขยายเพิ่ม resolveActiveTenantId (โซนค่าส่ง scope ตาม tenant) — สัญญา brand-scope เดิมคงเดิม
    expect(aiDbContextSrc).toMatch(/import \{ resolveActiveBrandId, resolveActiveTenantId \} from '\.\/tenantScopedReads'/)
    expect(aiDbContextSrc).toMatch(/const activeBrandId = resolveActiveBrandId\(\)/)
    expect(aiDbContextSrc).toMatch(/!bid \|\| bid === activeBrandId/)
  })
  it('server getShopContext/filterCatalogByOrderWindow รับ brandId (NULL = shared)', () => {
    expect(shopCtxSrc).toMatch(/brandId\?: string \| null/)
    expect(shopCtxSrc).toMatch(/brand_id\.eq\.\$\{brandId\},brand_id\.is\.null/)
    expect(shopCtxSrc).toMatch(/filterCatalogByOrderWindow\(\{ sbUrl: deps\.sbUrl, serviceKey: deps\.serviceKey \}, brandId\)/)
  })
  it('workers ส่ง brandId เข้า getShopContext', () => {
    expect(workerSrc).toMatch(/getShopContext\(\{ sbUrl: SB_URL, serviceKey: SERVICE \}, \{ brandId:/)
    expect(postWorkerSrc).toMatch(/getShopContext\(\{ sbUrl: SB_URL, serviceKey: SERVICE \}, \{ brandId: brandRow\.id \}\)/)
  })
})