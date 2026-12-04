// ============================================
// BMB — Migration 253 source-contract test (WP4 template video promo)
// ประเภท: STATIC SOURCE-CONTRACT (regex — ไม่ execute ต่อ DB)
// ยืนยัน:
//   - video_templates / video_storyboard_scenes / video_compose_jobs (additive, idempotent)
//   - RLS tenant-scoped (is_tenant_admin_of) ทั้ง 3 ตาราง
//   - FK cascade template -> scenes/jobs, CHECK status
//   - BEGIN/COMMIT transactional
// ============================================

import { describe, it, expect } from 'vitest'
import mig253Src from '../../supabase/migrations/253_video_templates_storyboard_compose.sql?raw'

describe('Migration 253 — video_templates', () => {
  it('CREATE TABLE IF NOT EXISTS video_templates (idempotent)', () => {
    expect(mig253Src).toMatch(/CREATE TABLE IF NOT EXISTS public\.video_templates \(/)
  })
  it('status CHECK draft|published', () => {
    expect(mig253Src).toMatch(/status\s+TEXT NOT NULL DEFAULT 'draft'[\s\S]*?CHECK \(status IN \('draft', 'published'\)\)/)
  })
  it('tenant-scoped RLS policy', () => {
    expect(mig253Src).toMatch(/CREATE POLICY video_templates_tenant_write ON public\.video_templates[\s\S]*?is_tenant_admin_of\(tenant_id\)/)
  })
})

describe('Migration 253 — video_storyboard_scenes', () => {
  it('CREATE TABLE IF NOT EXISTS video_storyboard_scenes + FK template ON DELETE CASCADE', () => {
    expect(mig253Src).toMatch(/CREATE TABLE IF NOT EXISTS public\.video_storyboard_scenes \(/)
    expect(mig253Src).toMatch(/template_id\s+TEXT NOT NULL REFERENCES public\.video_templates\(id\) ON DELETE CASCADE/)
  })
  it('scene RLS scopes via parent template tenant', () => {
    expect(mig253Src).toMatch(/CREATE POLICY video_storyboard_scenes_tenant_write[\s\S]*?EXISTS \([\s\S]*?is_tenant_admin_of\(t\.tenant_id\)/)
  })
})

describe('Migration 253 — video_compose_jobs', () => {
  it('CREATE TABLE IF NOT EXISTS video_compose_jobs + status CHECK', () => {
    expect(mig253Src).toMatch(/CREATE TABLE IF NOT EXISTS public\.video_compose_jobs \(/)
    expect(mig253Src).toMatch(/CHECK \(status IN \('pending', 'running', 'completed', 'failed'\)\)/)
  })
  it('compose job RLS tenant-scoped', () => {
    expect(mig253Src).toMatch(/CREATE POLICY video_compose_jobs_tenant_write ON public\.video_compose_jobs[\s\S]*?is_tenant_admin_of\(tenant_id\)/)
  })
})

describe('Migration 253 — hygiene', () => {
  it('ENABLE ROW LEVEL SECURITY on all three tables', () => {
    expect(mig253Src).toMatch(/ALTER TABLE public\.video_templates ENABLE ROW LEVEL SECURITY/)
    expect(mig253Src).toMatch(/ALTER TABLE public\.video_storyboard_scenes ENABLE ROW LEVEL SECURITY/)
    expect(mig253Src).toMatch(/ALTER TABLE public\.video_compose_jobs ENABLE ROW LEVEL SECURITY/)
  })
  it('REVOKE anon + GRANT authenticated', () => {
    expect(mig253Src).toMatch(/REVOKE ALL ON public\.video_templates FROM anon/)
    expect(mig253Src).toMatch(/GRANT SELECT, INSERT, UPDATE, DELETE ON public\.video_compose_jobs TO authenticated/)
  })
  it('BEGIN/COMMIT (transactional)', () => {
    expect(mig253Src).toMatch(/BEGIN;/)
    expect(mig253Src).toMatch(/COMMIT;/)
  })
})