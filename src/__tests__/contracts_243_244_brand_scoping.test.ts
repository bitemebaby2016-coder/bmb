// ============================================
// BMB — Migration 243/244 source-contract test (F-TEN1 brand scoping)
// ประเภท: STATIC SOURCE-CONTRACT (regex — ไม่ execute ต่อ DB)
// ยืนยัน (Owner 2026-12-01):
//   - 243: products.brand_id nullable + index (NULL = shared, backward compatible)
//   - 244: customer_channel_identities.brand_id nullable + index
//   - idempotent (ADD COLUMN IF NOT EXISTS / CREATE INDEX IF NOT EXISTS)
// ============================================

import { describe, it, expect } from 'vitest'
import mig243Src from '../../supabase/migrations/243_products_brand_id.sql?raw'
import mig244Src from '../../supabase/migrations/244_customer_channel_identities_brand_id.sql?raw'

describe('Migration 243 — products.brand_id (nullable, brand menu scoping)', () => {
  it('ADD COLUMN IF NOT EXISTS brand_id (idempotent)', () => {
    expect(mig243Src).toMatch(/ALTER TABLE public\.products ADD COLUMN IF NOT EXISTS brand_id TEXT/)
  })
  it('nullable (ไม่มี NOT NULL) — NULL = shared ทุก brand', () => {
    expect(mig243Src).toMatch(/brand_id TEXT;/)
    expect(mig243Src).not.toMatch(/brand_id TEXT NOT NULL/)
  })
  it('index brand_id + (tenant_id, brand_id)', () => {
    expect(mig243Src).toMatch(/CREATE INDEX IF NOT EXISTS idx_products_brand_id ON public\.products \(brand_id\)/)
    expect(mig243Src).toMatch(/CREATE INDEX IF NOT EXISTS idx_products_tenant_brand ON public\.products \(tenant_id, brand_id\)/)
  })
  it('BEGIN/COMMIT (transactional)', () => {
    expect(mig243Src).toMatch(/BEGIN;/)
    expect(mig243Src).toMatch(/COMMIT;/)
  })
})

describe('Migration 244 — customer_channel_identities.brand_id (social tenant scoping)', () => {
  it('ADD COLUMN IF NOT EXISTS brand_id (idempotent)', () => {
    expect(mig244Src).toMatch(/ALTER TABLE public\.customer_channel_identities ADD COLUMN IF NOT EXISTS brand_id TEXT/)
  })
  it('nullable (ไม่มี NOT NULL)', () => {
    expect(mig244Src).toMatch(/brand_id TEXT;/)
    expect(mig244Src).not.toMatch(/brand_id TEXT NOT NULL/)
  })
  it('index brand_id', () => {
    expect(mig244Src).toMatch(/CREATE INDEX IF NOT EXISTS idx_cci_brand_id ON public\.customer_channel_identities \(brand_id\)/)
  })
  it('BEGIN/COMMIT (transactional)', () => {
    expect(mig244Src).toMatch(/BEGIN;/)
    expect(mig244Src).toMatch(/COMMIT;/)
  })
})