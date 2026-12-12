import { beforeEach, describe, expect, it, vi } from 'vitest'

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }))

vi.mock('../lib/supabase', () => ({
  supabase: {
    functions: {
      invoke: invokeMock,
    },
  },
}))

vi.mock('../lib/bmbAdminApi_media', () => ({
  getCallerTenantId: vi.fn(),
}))

vi.mock('../lib/tenantScopedReads', () => ({
  resolveActiveBrandId: vi.fn(),
}))

import { createAdDraft } from '../lib/bmbAdminApi_marketingGrowth'
import growth from '../lib/bmbAdminApi_marketingGrowth.ts?raw'
import worker from '../../supabase/functions/marketing-manager-worker/index.ts?raw'
import migration251 from '../../supabase/migrations/251_marketing_manager_draft_schema_recovery.sql?raw'

describe('Phase 1 recovery — Meta Ads authorized path', () => {
  beforeEach(() => {
    invokeMock.mockReset()
  })

  it('calls meta-ads-worker instead of the service-role-only RPC', async () => {
    invokeMock.mockResolvedValue({ data: { ok: true, id: 'ad-draft-1' }, error: null })

    const id = await createAdDraft({ campaign_id: 'camp-1', account_id: 'act-1', requested_budget: 250 })

    expect(id).toBe('ad-draft-1')
    expect(invokeMock).toHaveBeenCalledWith('meta-ads-worker', {
      body: {
        campaign_id: 'camp-1',
        account_id: 'act-1',
        requested_budget: 250,
        payload: {},
      },
    })
    expect(growth).not.toContain("supabase.rpc('marketing_create_ad_draft'")
  })

  it('surfaces worker business errors instead of pretending success', async () => {
    invokeMock.mockResolvedValue({ data: { ok: false, error: 'ERR_BUDGET_CAP_EXCEEDED' }, error: null })

    await expect(createAdDraft({ campaign_id: 'camp-1', requested_budget: 999 })).rejects.toThrow('ERR_BUDGET_CAP_EXCEEDED')
  })
})

describe('Phase 1 recovery — AI Manager schema compatibility', () => {
  it('worker reads real marketing_posts/content_approvals columns', () => {
    expect(worker).toContain("select('id,approval_id,status,scheduled_for')")
    expect(worker).toContain("select('id,status,content_type,title,created_at')")
    expect(worker).not.toContain("select('id,approval,scheduled_at')")
    expect(worker).not.toContain("select('id,status,type')")
  })

  it('worker calls the corrected additive RPC with tenant context', () => {
    expect(worker).toContain('marketing_create_system_draft_v2')
    expect(worker).toContain('p_tenant_id')
    // Set B (P0-4): reads are tenant-scoped inside a per-tenant loop — the old
    // mixed-context + tenant_context_ambiguous guard is gone by construction.
    expect(worker).toContain("eq('tenant_id', tenantId)")
    expect(worker).not.toContain('pillarTenants')
    expect(worker).not.toContain('tenant_context_ambiguous')
  })

  it('migration 251 writes real columns and pending statuses only', () => {
    expect(migration251).toContain('marketing_create_system_draft_v2')
    expect(migration251).toContain('content_type')
    expect(migration251).toContain('image_urls')
    expect(migration251).toContain("'pending_approval'")
    expect(migration251).toContain('GRANT EXECUTE')
    expect(migration251).toContain('TO service_role')
    expect(migration251).not.toContain('INSERT INTO public.content_approvals (id, type,')
  })
})