import { describe, expect, it } from 'vitest'
import { assertAdDraftAllowed, capiEndpoint, parseUtm, videoModelCandidates } from '../lib/marketingGrowth'
import migration250 from '../../supabase/migrations/250_marketing_growth_wp3_wp5.sql?raw'
import measurement from '../../supabase/functions/marketing-measurement-worker/index.ts?raw'
import video from '../../supabase/functions/video-gen/index.ts?raw'
import migration252 from '../../supabase/migrations/252_marketing_video_jobs_wp4_refs.sql?raw'
import ads from '../../supabase/functions/meta-ads-worker/index.ts?raw'
import config from '../../supabase/config.toml?raw'
import admin from '../pages/admin/AdminMarketing.tsx?raw'
import panel from '../components/admin/MarketingGrowthPanel.tsx?raw'
// R246: วิดีโอ (WP4) แยกเป็นแท็บของตัวเอง — panel ที่ถือ testid wp4-* คือ VideoStudioPanel
import videoPanel from '../components/admin/VideoStudioPanel.tsx?raw'

describe('marketing growth pure helpers', () => {
  it('parses UTM and builds CAPI endpoint', () => {
    expect(parseUtm('?utm_source=fb&utm_medium=paid&utm_campaign=x')).toMatchObject({ source: 'fb', medium: 'paid', campaign: 'x' })
    expect(capiEndpoint('px1')).toContain('/px1/events')
  })

  it('uses seedance first and hailuo fallback', () => {
    expect(videoModelCandidates()).toEqual(['bytedance/seedance-2.5-flash', 'minimax/hailuo-3'])
  })

  it('blocks ad draft without owner approval or over budget cap', () => {
    expect(() => assertAdDraftAllowed({ campaignStatus: 'planned', ownerApprovalStatus: 'approved', budgetCap: 100, requestedBudget: 50 })).not.toThrow()
    expect(() => assertAdDraftAllowed({ campaignStatus: 'draft', ownerApprovalStatus: 'approved', budgetCap: 100, requestedBudget: 50 })).toThrow('ERR_CAMPAIGN_NOT_ACTIVE')
    expect(() => assertAdDraftAllowed({ campaignStatus: 'active', ownerApprovalStatus: 'pending', budgetCap: 100, requestedBudget: 50 })).toThrow('ERR_OWNER_APPROVAL_REQUIRED')
    expect(() => assertAdDraftAllowed({ campaignStatus: 'active', ownerApprovalStatus: 'approved', budgetCap: 100, requestedBudget: 101 })).toThrow('ERR_BUDGET_CAP_EXCEEDED')
  })
})

describe('marketing growth source contracts', () => {
  it('migration 250 creates WP3-WP5 tables and draft-only RPC', () => {
    expect(migration250).toContain('marketing_utm_links')
    expect(migration250).toContain('marketing_events')
    expect(migration250).toContain('marketing_video_jobs')
    expect(migration250).toContain('marketing_ad_drafts')
    expect(migration250).toContain('ERR_OWNER_APPROVAL_REQUIRED')
    expect(migration250).toContain('ERR_BUDGET_CAP_EXCEEDED')
  })

  it('measurement worker collects and flushes CAPI without external publish', () => {
    expect(measurement).toContain("action === 'flush'")
    expect(measurement).toContain('graph.facebook.com/v21.0')
    expect(measurement).toContain('capi_status')
  })

  it('video worker uses required model chain', () => {
    expect(video).toContain('bytedance/seedance-2.5-flash,minimax/hailuo-3')
    expect(video).toContain('marketing_video_jobs')
  })

  it('video worker reads WP4 reference/overlay columns additively', () => {
    expect(video).toContain('reference_image_urls')
    expect(video).toContain('background_video_url')
    expect(video).toContain('overlay')
  })

  it('P0-4: measurement collector validates tenant/brand/campaign and drops body pixel', () => {
    expect(measurement).toContain('ERR_TENANT_NOT_FOUND')
    expect(measurement).toContain('ERR_BRAND_TENANT_MISMATCH')
    expect(measurement).toContain('ERR_CAMPAIGN_TENANT_MISMATCH')
    expect(measurement).toContain('ALLOWED_EVENTS')
    expect(measurement).toContain('pixel_id: null')
    expect(measurement).not.toContain('pixel_id: body.pixel_id')
  })

  it('P0-4: video-gen scopes job lookup to caller tenant, fail-closed', () => {
    expect(video).toContain('callerContext')
    expect(video).toContain("eq('tenant_id', caller.tenantId)")
    expect(video).toContain('ERR_TENANT_CONTEXT_MISSING')
    expect(video).not.toContain('async function isAdmin')
  })

  it('migration 252 adds WP4 columns without touching WP3/WP5 tables', () => {
    expect(migration252).toContain('ADD COLUMN IF NOT EXISTS reference_image_urls')
    expect(migration252).toContain('ADD COLUMN IF NOT EXISTS background_video_url')
    expect(migration252).toContain('ADD COLUMN IF NOT EXISTS overlay')
    expect(migration252).toContain("mode IN ('model', 'overlay')")
    // must not alter WP3/WP5 tables
    expect(migration252).not.toContain('ALTER TABLE public.marketing_utm_links')
    expect(migration252).not.toContain('ALTER TABLE public.marketing_ad_drafts')
  })

  it('ads worker is draft-only and config wires all functions', () => {
    expect(ads).toContain('external_publish: false')
    expect(ads).toContain('marketing_create_ad_draft')
    expect(config).toContain('[functions.marketing-measurement-worker]')
    expect(config).toContain('[functions.video-gen]')
    expect(config).toContain('[functions.meta-ads-worker]')
  })

  it('admin exposes growth in marketing & promotion tab', () => {
    expect(admin).toContain("id: 'marketing_promotion'")
    expect(admin).toContain('MarketingGrowthPanel')
  })

  it('WP4 panel exposes menu refs, upload, brand text, mode and preview (R246: อยู่ที่ VideoStudioPanel)', () => {
    expect(videoPanel).toContain('data-testid="wp4-video-section"')
    expect(videoPanel).toContain('data-testid="wp4-menus"')
    expect(videoPanel).toContain('data-testid="wp4-video-upload"')
    expect(videoPanel).toContain('data-testid="wp4-brand"')
    expect(videoPanel).toContain('data-testid="wp4-mode"')
    expect(videoPanel).toContain('data-testid="wp4-overlay-preview"')
    // R246: วิดีโอไม่อยู่ปนในแผงวัดผลอีก (ต้องไม่ย้อนกลับ)
    expect(panel).not.toContain('data-testid="wp4-video-section"')
    expect(admin).toContain("id: 'video'")
    expect(admin).toContain('VideoStudioPanel')
    // WP3 / WP5 sections preserved
    expect(panel).toContain('WP3 — UTM / Pixel / CAPI / Analytics')
    expect(panel).toContain('WP5 — Meta Ads / Budget governance')
  })
})