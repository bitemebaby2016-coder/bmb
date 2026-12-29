import { describe, expect, it } from 'vitest'
import migration247 from '../../supabase/migrations/247_marketing_foundation.sql?raw'
import migration248 from '../../supabase/migrations/248_media_ai_metadata.sql?raw'
import adminMarketing from '../pages/admin/AdminMarketing.tsx?raw'
import adminMedia from '../pages/admin/AdminMediaPortfolio.tsx?raw'
import foundationPanel from '../components/admin/MarketingFoundationPanel.tsx?raw'
import mediaPanel from '../components/admin/MediaAiMetadataPanel.tsx?raw'

describe('AI Marketing Manager WP1 foundation', () => {
  it('migration 247 creates tenant/brand scoped pillars and campaigns', () => {
    expect(migration247).toContain('marketing_content_pillars')
    expect(migration247).toContain('marketing_campaigns')
    expect(migration247).toContain('marketing_campaign_pillars')
    expect(migration247).toContain('is_tenant_admin_of')
    expect(migration247).toContain('food_desire')
    expect(migration247).toContain('brand_story')
  })

  it('migration 248 extends media_assets with AI metadata', () => {
    expect(migration248).toContain('content_pillar_id')
    expect(migration248).toContain('asset_type')
    expect(migration248).toContain('rights_status')
    expect(migration248).toContain('usage_status')
    expect(migration248).toContain('related_product_ids')
    expect(migration248).toContain('tags')
  })

  it('AdminMarketing reuses existing hub and adds consolidated marketing & promotion tab', () => {
    expect(adminMarketing).toContain("id: 'marketing_promotion'")
    expect(adminMarketing).toContain('MarketingFoundationPanel')
    expect(adminMarketing).toContain("tab === 'approval_schedule'")
  })

  it('R246: คลังรูปจริง (AdminMediaPortfolio) ใช้ library เดิม + มีแท็บ AI metadata (ย้ายจากหน้า AdminMedia ที่ไม่มี route)', () => {
    expect(adminMedia).toContain('MediaAiMetadataPanel')
    expect(adminMedia).toContain('listMediaAssets')
    expect(adminMedia).toContain('uploadMediaAsset')
  })

  it('panels are Thai admin UI and use real API', () => {
    expect(foundationPanel).toContain('Content Pillars')
    expect(foundationPanel).toContain('แผนการตลาด')
    expect(foundationPanel).toContain('listContentPillars')
    expect(mediaPanel).toContain('Metadata สำหรับ AI')
    expect(mediaPanel).toContain('updateMediaAiMetadata')
  })
})