// ============================================
// BMB — Migration 240 source-contract test (tenant_create_admin RETURN QUERY)
// ประเภท: STATIC SOURCE-CONTRACT (regex — ไม่ execute ต่อ DB)
// ยืนยัน (Owner 2026-11-30: "query has no destination for result data"):
//   - tenant_create_admin ถูก CREATE OR REPLACE ใน m240
//   - final INSERT ใช้ RETURN QUERY INSERT ... RETURNING (มี destination)
//   - คง #variable_conflict use_column + สิทธิ์เดิม + ตรรกะเดิม
// ============================================

import { describe, it, expect } from 'vitest'
import mig240Src from '../../supabase/migrations/240_tenant_create_admin_return_query.sql?raw'

describe('Migration 240 — tenant_create_admin RETURN QUERY fix', () => {
  it('CREATE OR REPLACE tenant_create_admin', () => {
    expect(mig240Src).toMatch(/CREATE OR REPLACE FUNCTION public\.tenant_create_admin\(/)
  })

  it('ใช้ RETURN QUERY INSERT ... RETURNING (มี destination ของ result)', () => {
    expect(mig240Src).toMatch(/RETURN QUERY INSERT INTO public\.tenants/)
    expect(mig240Src).toMatch(/RETURNING id, name, slug, status, created_at/)
  })

  it('ไม่มี bare INSERT ... RETURNING ที่ไม่มี destination (ละบรรทัดคอมเมนต์)', () => {
    const code = mig240Src
      .split('\n')
      .filter((l) => !l.trim().startsWith('--'))
      .join('\n')
    const bare = code.match(/(?<!RETURN QUERY )INSERT INTO public\.tenants[\s\S]{0,120}RETURNING/g) || []
    expect(bare.length).toBe(0)
  })

  it('คง #variable_conflict use_column + SECURITY DEFINER + สิทธิ์เดิม', () => {
    expect(mig240Src).toMatch(/#variable_conflict use_column/)
    expect(mig240Src).toMatch(/SECURITY DEFINER/)
    expect(mig240Src).toMatch(/REVOKE EXECUTE ON FUNCTION public\.tenant_create_admin\(text,text\) FROM PUBLIC, anon/)
    expect(mig240Src).toMatch(/GRANT EXECUTE ON FUNCTION public\.tenant_create_admin\(text,text\) TO authenticated/)
  })

  it('คงตรรกะเดิม (normalize slug + CONFLICT + platform-only)', () => {
    expect(mig240Src).toMatch(/REGEXP_REPLACE\(v_norm_slug, '\[\^a-z0-9\]\+', '-', 'g'\)/)
    expect(mig240Src).toMatch(/CONFLICT: Slug already exists/)
    expect(mig240Src).toMatch(/Only platform admins can create tenants/)
  })
})