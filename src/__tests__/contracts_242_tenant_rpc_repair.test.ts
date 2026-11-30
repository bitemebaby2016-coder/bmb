// ============================================
// BMB — Migration 242 source-contract test (tenant RPC canonical repair)
// ยืนยัน (Owner 2026-11-30):
//   - recreate 4 RPC (list/get/update/set_status) เป็น canonical
//   - ALTER FUNCTION ... OWNER TO postgres (ข้าม RLS เหมือน create)
//   - update/set_status มี #variable_conflict use_column (แก้ ambiguous id)
//   - role broaden: is_platform OR role IN (admin,tenant_admin,owner)
//   - คงสิทธิ์เดิม REVOKE anon + GRANT authenticated
// ============================================

import { describe, it, expect } from 'vitest'
import mig242Src from '../../supabase/migrations/242_tenant_rpc_canonical_repair.sql?raw'

describe('Migration 242 — tenant RPC canonical repair', () => {
  it('recreate 4 RPC', () => {
    expect(mig242Src).toMatch(/CREATE OR REPLACE FUNCTION public\.tenant_list_admin\(/)
    expect(mig242Src).toMatch(/CREATE OR REPLACE FUNCTION public\.tenant_get_admin\(/)
    expect(mig242Src).toMatch(/CREATE OR REPLACE FUNCTION public\.tenant_update_admin\(/)
    expect(mig242Src).toMatch(/CREATE OR REPLACE FUNCTION public\.tenant_set_status\(/)
  })

  it('ALTER FUNCTION ... OWNER TO postgres ครบ 4 RPC', () => {
    const owners = mig242Src.match(/ALTER FUNCTION public\.tenant_\w+\([^)]*\) OWNER TO postgres/g) || []
    expect(owners.length).toBeGreaterThanOrEqual(4)
  })

  it('#variable_conflict use_column ครบ (แก้ ambiguous id ใน update/set_status)', () => {
    const hits = mig242Src.match(/#variable_conflict use_column/g) || []
    expect(hits.length).toBeGreaterThanOrEqual(4)
  })

  it('role broaden: is_platform OR role IN (admin,tenant_admin,owner)', () => {
    expect(mig242Src).toMatch(/is_platform/)
    expect(mig242Src).toMatch(/'admin','tenant_admin','owner'/)
  })

  it('คงสิทธิ์เดิม REVOKE anon + GRANT authenticated ครบ 4 RPC', () => {
    expect(mig242Src).toMatch(/REVOKE EXECUTE ON FUNCTION public\.tenant_list_admin\(\) FROM PUBLIC, anon/)
    expect(mig242Src).toMatch(/GRANT EXECUTE ON FUNCTION public\.tenant_list_admin\(\) TO authenticated/)
    expect(mig242Src).toMatch(/REVOKE EXECUTE ON FUNCTION public\.tenant_update_admin\(text,text,text,text\) FROM PUBLIC, anon/)
    expect(mig242Src).toMatch(/GRANT EXECUTE ON FUNCTION public\.tenant_set_status\(text,text\) TO authenticated/)
  })

  it('คงตรรกะเดิม (RETURN QUERY + CONFLICT + normalize slug)', () => {
    expect(mig242Src).toMatch(/RETURN QUERY SELECT t\.id, t\.name, t\.slug/)
    expect(mig242Src).toMatch(/CONFLICT: Slug already in use/)
    expect(mig242Src).toMatch(/REGEXP_REPLACE\(v_norm_slug, '\[\^a-z0-9\]\+', '-', 'g'\)/)
  })
})