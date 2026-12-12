import { describe, expect, it } from 'vitest'
import { factCheckManagerPlanItem } from '../lib/marketingFactCheck'
import aiPolicy from '../../supabase/functions/_shared/aiPolicy.ts?raw'
import aiProxy from '../../supabase/functions/ai-proxy/index.ts?raw'
import worker from '../../supabase/functions/marketing-manager-worker/index.ts?raw'
import automation from '../../supabase/functions/automation-worker/index.ts?raw'
import cron from '../../supabase/functions/cron-tick/index.ts?raw'
import config from '../../supabase/config.toml?raw'
import migration249 from '../../supabase/migrations/249_marketing_manager_draft_rpc.sql?raw'

const products = [{ id: 'p1', name: 'ข้าวผัด', price: 120, is_available: true }]
const pillars = [{ id: 'pillar-1', key: 'food_desire', is_active: true }]
const assets = [{ id: 'm1', url: 'https://example.invalid/a.jpg', rights_status: 'original', usage_status: 'available', is_active: true }]

describe('AI Marketing Manager fact check', () => {
  it('accepts a grounded item', () => {
    const r = factCheckManagerPlanItem({ pillar_key: 'food_desire', title: 'ขายดี', body: 'สั่งเลย', menu_item_id: 'p1', asset_id: 'm1', image_url: 'https://example.invalid/a.jpg', scheduled_at: '2026-12-05T10:00:00+07:00' }, products, pillars, assets)
    expect(r.ok).toBe(true)
    expect(r.reasons).toEqual([])
  })

  it('blocks unknown menu/pillar/asset and reference-only asset', () => {
    const r = factCheckManagerPlanItem({ pillar_key: 'ghost', title: 'x', body: 'y', menu_item_id: 'missing', asset_id: 'm1', scheduled_at: '2026-12-05T10:00:00+07:00' }, products, pillars, [{ ...assets[0], rights_status: 'reference_only' }])
    expect(r.ok).toBe(false)
    expect(r.reasons).toContain('unknown_pillar')
    expect(r.reasons).toContain('unknown_menu_item')
    expect(r.reasons).toContain('asset_reference_only')
  })
})

describe('AI Marketing Manager source contracts', () => {
  it('aiPolicy defines worker-only manager task', () => {
    expect(aiPolicy).toContain('marketing_manager_plan')
    expect(aiPolicy).toContain('WORKER_ACTIVE_TASKS')
  })

  it('ai-proxy has manager branch and structured JSON', () => {
    expect(aiProxy).toContain('marketing_manager_plan')
    expect(aiProxy).toContain('MARKETING_MANAGER_PROMPT')
    expect(aiProxy).toContain('response_format: { type: \'json_object\' }')
  })

  it('worker uses real DB + fact check + draft RPC', () => {
    expect(worker).toContain('marketing_content_pillars')
    expect(worker).toContain('factCheckManagerPlan')
    expect(worker).toContain('marketing_create_system_draft')
    expect(worker).toContain('BMB_openrouter_api_key')
  })

  it('automation + cron invoke manager job without new scheduler', () => {
    expect(automation).toContain('marketing_manager')
    expect(cron).toContain('marketing_manager')
    expect(config).toContain('[functions.marketing-manager-worker]')
    // Set B: invokeWorker must be DEFINED (was called but never defined → every run failed)
    expect(automation).toContain('async function invokeWorker')
    expect(automation).not.toContain('serviceKey)')
    // Set B: manager job gated to the weekly Sunday window in cron-tick
    expect(cron).toContain('managerWindow')
  })

  it('migration 249 creates pending draft only', () => {
    expect(migration249).toContain('marketing_create_system_draft')
    expect(migration249).toContain("'pending'")
    expect(migration249).toContain('GRANT EXECUTE')
  })
})