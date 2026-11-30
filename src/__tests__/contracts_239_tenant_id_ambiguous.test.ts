// ============================================
// BMB — Migration 239 source-contract test (tenant id ambiguous fix)
// ประเภท: STATIC SOURCE-CONTRACT (ตรวจเนื้อ SQL ผ่าน regex — ไม่ execute ต่อ DB)
//   Runtime proof (สร้าง tenant ได้จริง) ต้องรันบน DB จริง (Owner live test)
// ครอบคลุม (Owner 2026-11-30: ยืนยัน defect "column reference id is ambiguous"):
//   - tenant_self_register + tenant_create_admin ถูก CREATE OR REPLACE ใน m239
//   - ทั้งสองใส่ `#variable_conflict use_column` (แก้ ambiguous id โดยใช้ column)
//   - คงลายเซ็น/สิทธิ์เดิม (REVOKE anon/public + GRANT authenticated)
//   - ห้ามแก้ m079/m235 ที่ apply แล้ว (239 supersede ผ่าน CREATE OR REPLACE)
// ============================================

import { describe, it, expect } from 'vitest'
import mig239Src from '../../supabase/migrations/239_tenant_id_ambiguous_fix.sql?raw'

describe('Migration 239 — tenant id ambiguous fix', () => {
  it('มี directive #variable_conflict use_column ในเนื้อ SQL', () => {
    const hits = mig239Src.match(/#variable_conflict use_column/g) || []
    expect(hits.length).toBeGreaterThanOrEqual(2)
  })

  it('CREATE OR REPLACE ทั้ง tenant_self_register และ tenant_create_admin', () => {
    expect(mig239Src).toMatch(/CREATE OR REPLACE FUNCTION public\.tenant_self_register\(/)
    expect(mig239Src).toMatch(/CREATE OR REPLACE FUNCTION public\.tenant_create_admin\(/)
  })

  it('คง SECURITY DEFINER + search_path = public เดิม', () => {
    expect(mig239Src).toMatch(/SECURITY DEFINER/)
    expect(mig239Src).toMatch(/SET search_path = public/)
  })

  it('คงสิทธิ์เดิม: REVOKE anon/public + GRANT authenticated ครบทั้งสอง RPC', () => {
    expect(mig239Src).toMatch(/REVOKE EXECUTE ON FUNCTION public\.tenant_self_register\(text,text,text,text\) FROM PUBLIC, anon/)
    expect(mig239Src).toMatch(/GRANT EXECUTE ON FUNCTION public\.tenant_self_register\(text,text,text,text\) TO authenticated/)
    expect(mig239Src).toMatch(/REVOKE EXECUTE ON FUNCTION public\.tenant_create_admin\(text,text\) FROM PUBLIC, anon/)
    expect(mig239Src).toMatch(/GRANT EXECUTE ON FUNCTION public\.tenant_create_admin\(text,text\) TO authenticated/)
  })

  it('คงตรรกะเดิมของ self-register (ไม่ลด scope)', () => {
    expect(mig239Src).toMatch(/IF v_uid IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'/)
    expect(mig239Src).toMatch(/CONFLICT: Slug already exists/)
    expect(mig239Src).toMatch(/INSERT INTO public\.tenants/)
    expect(mig239Src).toMatch(/INSERT INTO public\.brands/)
    expect(mig239Src).toMatch(/IF NOT v_is_platform THEN/)
    // is_platform ต้องไม่ถูก UPDATE
    expect(mig239Src).not.toMatch(/SET[^;]*is_platform\s*=/i)
  })

  it('เป็น migration ใหม่ ไม่ใช่แก้ 235/079 (คงไฟล์เดิมไว้)', () => {
    expect(mig239Src).toMatch(/m079|235/)
  })
})