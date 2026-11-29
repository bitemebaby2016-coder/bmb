// ============================================
// BMB — Migration 235 source-contract test (tenant_self_register)
// ประเภท: STATIC SOURCE-CONTRACT (ตรวจเนื้อ SQL ผ่าน regex — ไม่ execute ต่อ DB)
//   Runtime proof (auth.uid + atomic tenant/brand/profile) ต้องรันบน DB จริง
//   หลัง apply 235 (Owner live test) — ไฟล์นี้ล็อกสัญญาของโค้ดก่อน deploy
// ครอบคลุม (Owner 2026-11-29: เปิด multi-tenant + self-register):
//   - SECURITY DEFINER + search_path = public (ห้าม client เขียน tenants/brands ตรง)
//   - auth.uid() ว่าง → UNAUTHENTICATED
//   - normalize slug + กัน slug ซ้ำ (CONFLICT)
//   - สร้าง tenant + brand (id เจนเอง) + default_brand_id
//   - reassign profile เฉพาะเมื่อไม่ใช่ platform owner (ห้าม demote is_platform)
//   - ไม่แตะ is_platform
//   - REVOKE anon/public + GRANT authenticated
// ============================================

import { describe, it, expect } from 'vitest'
import mig235Src from '../../supabase/migrations/235_tenant_self_register.sql?raw'

describe('Migration 235 — tenant_self_register (multi-tenant self signup)', () => {
  it('สร้าง function แบบ SECURITY DEFINER + search_path = public', () => {
    expect(mig235Src).toMatch(/CREATE OR REPLACE FUNCTION public\.tenant_self_register\(/)
    expect(mig235Src).toMatch(/SECURITY DEFINER/)
    expect(mig235Src).toMatch(/SET search_path = public/)
  })

  it('auth.uid() ว่าง → UNAUTHENTICATED', () => {
    expect(mig235Src).toMatch(/v_uid := auth\.uid\(\)/)
    expect(mig235Src).toMatch(/IF v_uid IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'/)
  })

  it('normalize slug + กัน slug ซ้ำ (CONFLICT) เหมือน tenant_create_admin', () => {
    expect(mig235Src).toMatch(/REGEXP_REPLACE\(v_norm_slug, '\[\^a-z0-9\]\+', '-', 'g'\)/)
    expect(mig235Src).toMatch(/CONFLICT: Slug already exists/)
  })

  it('สร้าง tenant + brand (id เจนเอง) + default_brand_id', () => {
    expect(mig235Src).toMatch(/INSERT INTO public\.tenants/)
    expect(mig235Src).toMatch(/INSERT INTO public\.brands/)
    expect(mig235Src).toMatch(/v_brand_id := 'brand-' \|\| replace\(gen_random_uuid\(\)::text, '-', ''\)/)
    expect(mig235Src).toMatch(/UPDATE public\.tenants SET default_brand_id = v_brand_id/)
  })

  it('reassign profile เฉพาะไม่ใช่ platform owner (ห้าม demote is_platform)', () => {
    expect(mig235Src).toMatch(/IF NOT v_is_platform THEN/)
    expect(mig235Src).toMatch(/SET tenant_id = v_tenant_id, role = 'admin'/)
    // is_platform ต้องไม่ถูก UPDATE ในไฟล์นี้
    expect(mig235Src).not.toMatch(/SET[^;]*is_platform\s*=/i)
  })

  it('REVOKE anon/public + GRANT authenticated', () => {
    expect(mig235Src).toMatch(/REVOKE EXECUTE ON FUNCTION public\.tenant_self_register\(text,text,text,text\) FROM PUBLIC, anon/)
    expect(mig235Src).toMatch(/GRANT EXECUTE ON FUNCTION public\.tenant_self_register\(text,text,text,text\) TO authenticated/)
  })
})