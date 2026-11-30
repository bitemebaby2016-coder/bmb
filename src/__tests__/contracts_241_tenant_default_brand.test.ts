// ============================================
// BMB — Migration 241 source-contract test (tenant_create_admin default brand)
// ประเภท: STATIC SOURCE-CONTRACT (regex — ไม่ execute ต่อ DB)
// ยืนยัน (Owner 2026-11-30):
//   - tenant_create_admin สร้าง default brand อัตโนมัติ (อ้าง tenant name/slug)
//   - brand is_published=false (แอดมินกดเผยแพร่เอง) + is_default=true
//   - set tenants.default_brand_id
//   - คง RETURN QUERY + #variable_conflict use_column + สิทธิ์เดิม
// ============================================

import { describe, it, expect } from 'vitest'
import mig241Src from '../../supabase/migrations/241_tenant_create_admin_default_brand.sql?raw'

describe('Migration 241 — tenant_create_admin default brand', () => {
  it('CREATE OR REPLACE tenant_create_admin', () => {
    expect(mig241Src).toMatch(/CREATE OR REPLACE FUNCTION public\.tenant_create_admin\(/)
  })

  it('สร้าง default brand อ้าง tenant name/slug + is_published=false + is_default=true', () => {
    expect(mig241Src).toMatch(/INSERT INTO public\.brands/)
    expect(mig241Src).toMatch(/is_default, is_published\)/)
    expect(mig241Src).toMatch(/'active', true, false\)/)
  })

  it('set tenants.default_brand_id', () => {
    expect(mig241Src).toMatch(/UPDATE public\.tenants SET default_brand_id = v_brand_id/)
  })

  it('คง RETURN QUERY INSERT + #variable_conflict use_column + สิทธิ์เดิม', () => {
    expect(mig241Src).toMatch(/RETURN QUERY INSERT INTO public\.tenants/)
    expect(mig241Src).toMatch(/#variable_conflict use_column/)
    expect(mig241Src).toMatch(/REVOKE EXECUTE ON FUNCTION public\.tenant_create_admin\(text,text\) FROM PUBLIC, anon/)
    expect(mig241Src).toMatch(/GRANT EXECUTE ON FUNCTION public\.tenant_create_admin\(text,text\) TO authenticated/)
  })

  it('คงตรรกะเดิม (platform-only + CONFLICT + normalize slug)', () => {
    expect(mig241Src).toMatch(/Only platform admins can create tenants/)
    expect(mig241Src).toMatch(/CONFLICT: Slug already exists/)
    expect(mig241Src).toMatch(/REGEXP_REPLACE\(v_norm_slug, '\[\^a-z0-9\]\+', '-', 'g'\)/)
  })
})