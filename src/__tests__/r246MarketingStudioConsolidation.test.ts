// ============================================
// Bite Me Baby — R246: ศูนย์การตลาดเดียว · ประเภทภาพชัด · ต้นแบบเลือกเอง · วิดีโอแยกแท็บ
// ============================================
// Owner อนุมัติ 4 ข้อ: (1A) เหลือศูนย์เดียว /admin/marketing · (2-ทาง1) ภาพเว็บแยกโฟลเดอร์ web
// · (3) ปุ่มโฆษณาลอยต้องเขียนการ์ดจริง · (4-ทาง1) วิดีโอมีแท็บของตัวเอง + กันงานค้างเมื่อไม่มี worker
// ============================================
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  MARKETING_IMAGE_TYPES,
  CAMPAIGN_KINDS,
  marketingTypeByKey,
  marketingTypeKeyOf,
  parseStoredMarketingType,
  requiresPromoDetailFor,
  MARKETING_TYPE_STORAGE_KEY,
  LEGACY_GEN_PURPOSE_STORAGE_KEY,
} from '@/lib/marketingCreativeTypes'
import { PURPOSE_TO_KIND, resolveKind, invokeImageGeneration, type GenerationRequest } from '@/lib/unifiedImageGeneration'
import { AI_ALBUM_KINDS } from '@/lib/aiImageStudio'
import { AI_ALBUM_TABS, filterAiAlbumByTab, type AiAlbumItem } from '@/lib/aiAlbum'
import panelSrc from '../components/admin/ImageStudioPanel.tsx?raw'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'
import growthSrc from '../components/admin/MarketingGrowthPanel.tsx?raw'
import videoSrc from '../components/admin/VideoStudioPanel.tsx?raw'
import templateSrc from '../components/admin/VideoTemplatePanel.tsx?raw'
import promoSrc from '../pages/admin/AdminMarketingPromotions.tsx?raw'
import mediaPortfolioSrc from '../pages/admin/AdminMediaPortfolio.tsx?raw'
import resolverSrc from '../lib/floatingAdResolver.ts?raw'
import efSrc from '../../supabase/functions/image-gen/index.ts?raw'

const req = (over: Partial<GenerationRequest> = {}): GenerationRequest => ({
  purpose: 'web_floating_creative',
  subject: 'โฆษณาลอย',
  generateCount: 1,
  ...over,
})

describe('R246 — registry ประเภทภาพ (แหล่งความจริงเดียว)', () => {
  it('R249: ยุบเหลือ 3 ประเภท (อาหาร 2 + การตลาด 1 ที่มี 3 แคมเปญ) — kind ตรงโฟลเดอร์จริง', () => {
    expect(MARKETING_IMAGE_TYPES.map((t) => t.key)).toEqual(['food_photo', 'food_cutout', 'marketing'])
    expect(MARKETING_IMAGE_TYPES.map((t) => t.kind)).toEqual(['menu', 'studio', null])
    expect(MARKETING_IMAGE_TYPES.map((t) => t.aspect)).toEqual(['1:1', '1:1', '4:5'])
    // ทุก kind (รวมของแคมเปญ) ต้องอยู่ในคลังที่ระบบสแกนจริง
    for (const t of MARKETING_IMAGE_TYPES) if (t.kind) expect(AI_ALBUM_KINDS).toContain(t.kind)
    for (const c of CAMPAIGN_KINDS) expect(AI_ALBUM_KINDS).toContain(c.kind)
    expect(CAMPAIGN_KINDS.map((c) => c.key)).toEqual(['promotion', 'festival', 'web'])
  })

  it('legacy purpose 2 ตัวยัง migrate เข้าประเภทที่ถูก (ไม่หลุดเป็นภาพโปร)', () => {
    // R249: คีย์ประเภทใหม่ (food_photo / food_cutout / marketing)
    expect(marketingTypeKeyOf('menu_product_studio')).toBe('food_photo')
    expect(marketingTypeKeyOf('food_marketing_creative')).toBe('food_cutout')
    expect(marketingTypeKeyOf('food_photo', 'cutout')).toBe('food_cutout')
    expect(marketingTypeKeyOf('food_photo')).toBe('food_photo')
  })

  it('จำประเภทที่เลือก (คีย์เดียว + แคมเปญแยกคีย์) → F5 ไม่กลับเป็นภาพถ่าย', () => {
    expect(MARKETING_TYPE_STORAGE_KEY).toBe('bmb:gen-type')
    expect(LEGACY_GEN_PURPOSE_STORAGE_KEY).toBe('bmb:gen-purpose')
    expect(parseStoredMarketingType('food_photo:cutout', null)).toBe('food_cutout')
    expect(parseStoredMarketingType(null, 'food_photo')).toBe('food_photo')
    expect(parseStoredMarketingType('ไม่รู้จัก', 'festival_event')).toBe('marketing')
    expect(parseStoredMarketingType(null, null)).toBe('marketing')
    expect(marketingTypeByKey('food_cutout').kind).toBe('studio')
  })

  it('guard รายละเอียดโปรผูกกับ "แคมเปญ" — ภาพเว็บ/โฆษณาลอยไม่ต้องกรอกส่วนลด', () => {
    expect(requiresPromoDetailFor('promotion_campaign')).toBe(true)
    expect(requiresPromoDetailFor('web_floating_creative')).toBe(false)
    expect(requiresPromoDetailFor('festival_event')).toBe(false)
    // R249: registry แคมเปญต้องบอกตรงกัน (ประเภทอาหารไม่เคยต้องกรอกส่วนลด)
    expect(CAMPAIGN_KINDS.filter((c) => c.requiresPromoDetail).map((c) => c.key)).toEqual(['promotion'])
    expect(MARKETING_IMAGE_TYPES.filter((t) => t.requiresPromoDetail)).toHaveLength(0)
  })
})

describe('R246 — ภาพเว็บ/โฆษณาลอย: kind web + ไม่โดน promo guard', () => {
  it('purpose → kind ตรง (web แยกโฟลเดอร์)', () => {
    expect(PURPOSE_TO_KIND.web_floating_creative).toBe('web')
    expect(resolveKind('web_floating_creative')).toBe('web')
    expect(resolveKind('promotion_campaign')).toBe('promo')
  })

  it('gen ภาพเว็บโดยไม่กรอกส่วนลด = ไม่ถูกดัก ERR_PROMO_DISCOUNT_REQUIRED (เดิมโดน)', async () => {
    const web = await invokeImageGeneration(req())
    expect(web.error).not.toBe('ERR_PROMO_DISCOUNT_REQUIRED')
    // เทียบของเดิม: โปรโมชั่นยังต้องมีรายละเอียด (ไม่ถอยกฎ R146)
    const promo = await invokeImageGeneration(req({ purpose: 'promotion_campaign', customNote: 'สวย ๆ โทนส้ม' }))
    expect(promo.ok).toBe(false)
    expect(promo.error).toBe('ERR_PROMO_DISCOUNT_REQUIRED')
  })

  it('EF image-gen รู้จัก kind web (ไม่งั้น 400 ERR_INVALID_KIND) + มี prompt ของตัวเอง', () => {
    expect(efSrc).toContain('web: webPrompt')
    expect(efSrc).toContain('function webPrompt(')
    // R249: kind ทั้งหมด (อาหาร 2 + แคมเปญ 3) ต้องมี prompt ของตัวเองใน EF (fallback path)
    for (const k of ['menu', 'studio']) expect(efSrc).toContain(`${k}: ${k}Prompt`)
    for (const c of CAMPAIGN_KINDS) expect(efSrc).toContain(`${c.kind}: ${c.kind}Prompt`)
  })
})

describe('R246 — คลังภาพ AI แหล่งเดียว + แท็บมี web + โหลดเพิ่มได้', () => {
  const mk = (path: string, kind: string, disabled = false): AiAlbumItem => ({
    name: path.split('/').pop() || 'x.webp', url: 'u', path, kind, disabled,
  })
  it('แท็บคลังมี web และกรองตามแท็บถูก (all ตัด disabled · web แสดงเฉพาะ web)', () => {
    expect(AI_ALBUM_TABS.map((t) => t.key)).toContain('web')
    const items = [mk('ai-generated/web/a.webp', 'web'), mk('ai-generated/promo/b.webp', 'promo'), mk('ai-generated/_disabled/web/c.webp', 'web', true)]
    expect(filterAiAlbumByTab(items, 'web').map((i) => i.path)).toEqual(['ai-generated/web/a.webp'])
    expect(filterAiAlbumByTab(items, 'all')).toHaveLength(2)
    expect(filterAiAlbumByTab(items, 'disabled')).toHaveLength(1)
  })
})

describe('R246 — ImageStudioPanel: ประเภท/ต้นแบบ/คลัง/โฆษณาลอย', () => {
  it('ใช้ registry ประเภท + คีย์เดียว (ไม่ประกาศรายการซ้ำใน panel)', () => {
    expect(panelSrc).toContain('const PURPOSE_CARDS = MARKETING_IMAGE_TYPES')
    expect(panelSrc).toContain('const [genTypeKey, setGenTypeKey]')
    expect(panelSrc).toContain('const effectiveKind = target.kind')
    expect(panelSrc).not.toContain('PURPOSE_DESCRIPTIONS')
    expect(panelSrc).not.toContain("resolveKind(genPurpose, foodMode)")
    expect(panelSrc).toContain('data-testid="mk-type-next-step"')
  })

  it('ต้นแบบ = ที่แอดมินเลือกเอง (เมนูที่จิ้ม/ไฟล์ที่อัปโหลด) + สวิตช์ยอมใช้ชุดภาพ (ค่าเริ่มต้นไม่ใช้)', () => {
    expect(panelSrc).toContain('const primaryRefUrl = pickedRefs.length > 0')
    expect(panelSrc).toContain('referenceImageUrls: pickedRefs.length > 0')
    expect(panelSrc).toContain('referenceImageUrl: primaryRefUrl')
    expect(panelSrc).toContain('data-testid="mk-gen-refs-summary"')
    expect(panelSrc).toContain('data-testid="mk-use-post-images-ref"')
    expect(panelSrc).toContain('const [usePostImagesAsRef, setUsePostImagesAsRef] = useState(false)')
    // vision (สกัดวัตถุดิบ) ผูกกับต้นแบบที่เลือกเองเท่านั้น
    expect(panelSrc).toContain('enabled: shouldAutoExtract(effectiveKind, genRefMode, primaryRefUrl)')
  })

  it('คลังภาพใช้ hook กลาง + แท็บจากแหล่งเดียว + ปุ่มโหลดเพิ่ม', () => {
    expect(panelSrc).toContain('useAiAlbum()')
    expect(panelSrc).toContain('AI_ALBUM_TABS.map')
    expect(panelSrc).toContain('filterAiAlbumByTab(aiAlbum, aiAlbumTab)')
    expect(panelSrc).toContain('data-testid="mk-ai-album-more"')
    expect(panelSrc).not.toContain('for (const kind of AI_ALBUM_KINDS)')
  })

  it('ปุ่มโฆษณาลอยเขียนการ์ดจริง (floating_ad_config.items) ไม่ใช่คีย์ legacy ที่หน้าร้านไม่อ่าน', () => {
    expect(panelSrc).toContain('getFloatingAdConfig')
    expect(panelSrc).toContain('setFloatingAdConfig')
    expect(panelSrc).toContain("type: 'ai'")
    expect(panelSrc).not.toContain('floating_ad_image')
    expect(panelSrc).not.toContain("setBusinessSetting('floating_ad_image'")
    expect(panelSrc).toContain('data-testid={`mk-ai-floatad-${a.name}`}')
    // ภาพเว็บต้องตั้งเป็นการ์ดโฆษณาลอยได้ด้วย
    expect(panelSrc).toContain("a.kind === 'web'")
    // ลิงก์ปลายทางการ์ด ai ไป /promotions → หน้าโปรต้องเห็นภาพ web ด้วย
    expect(resolverSrc).toContain("p.startsWith('ai-generated/web/')")
  })

  it('R249: บัญชีเมนูเลิกส่งทั้งแคตตาล็อก — เหลือคำใบ้ให้จิ้มเมนู (ไม่มีการเตือน 60 ชื่ออีก)', () => {
    expect(panelSrc).toContain('data-testid="mk-menu-account-empty-hint"')
    expect(panelSrc).not.toContain('mk-menu-account-cap-warn')
    expect(panelSrc).not.toContain('allowedNamesCount > 60')
  })
})

describe('R246 — วิดีโอ: แท็บของตัวเอง 2 โหมดชัด + กันงานค้างเมื่อไม่มี worker', () => {
  it('/admin/marketing มีแท็บ 🎬 วิดีโอ + การ์ดภาพชี้ไปแท็บนั้น', () => {
    expect(marketingSrc).toContain("{ id: 'video', label: '🎬 วิดีโอ' }")
    expect(marketingSrc).toContain('VideoStudioPanel')
    expect(marketingSrc).toContain("{tab === 'video' && <VideoStudioPanel />}")
    expect(marketingSrc).toContain("setTab('video')")
  })

  it('แผงวัดผล (โต & วัดผล) ไม่มีวิดีโอปนอีก — เหลือ UTM/Pixel + Meta Ads', () => {
    expect(growthSrc).not.toContain('VideoTemplatePanel')
    expect(growthSrc).not.toContain('createVideoJob')
    expect(growthSrc).not.toContain('wp4-video-section')
  })

  it('VideoStudioPanel แยก 2 โหมด: โมเดล (เสียเงิน) / เทมเพลต (ฟรี) + ไม่มีคำอ้างผิดเรื่องค่าใช้จ่าย', () => {
    expect(videoSrc).toContain('data-testid="video-mode-model"')
    expect(videoSrc).toContain('data-testid="video-mode-template"')
    expect(videoSrc).toContain('วิดีโอจากโมเดล (เสียเงิน)')
    expect(videoSrc).toContain('ประกอบจากเทมเพลต (ฟรี)')
    expect(videoSrc).toContain('<VideoTemplatePanel />')
  })

  it('ปิดปุ่มติดคิว compose เมื่อ worker/bridge ไม่พร้อม + บอกเหตุ (กัน pending ค้าง)', () => {
    expect(templateSrc).toContain('data-testid="wp4-worker-offline-warn"')
    expect(templateSrc).toContain('disabled={busy || !bridgeOnline || !workerRunning}')
    expect(templateSrc).toContain('data-testid="wp4-compose-blocked-hint"')
  })
})

describe('R246 — ศูนย์เดียว: ContentTab/AdminMedia ยุบ + แท็บ AI metadata เข้าถึงได้', () => {
  it('ไฟล์สำเนาถูกยุบจริง และหน้าเดิมเด้งเข้าศูนย์กลาง', () => {
    expect(fs.existsSync(path.resolve(__dirname, '../components/admin/ContentTab.tsx'))).toBe(false)
    expect(fs.existsSync(path.resolve(__dirname, '../pages/admin/AdminMedia.tsx'))).toBe(false)
    expect(promoSrc).not.toContain('ContentTab')
    expect(promoSrc).toContain("CONTENT_CENTER_LINK = '/admin/marketing?tab=marketing_promotion&inner=image'")
    expect(promoSrc).toContain('<Navigate to={CONTENT_CENTER_LINK} replace />')
    expect(promoSrc).not.toContain("id: 'content'")
  })

  it('ฟอร์มโพสต์เหลือชุดเดียวใน AdminMarketing (เดิมมี PostForm 2 แท็บ)', () => {
    expect(marketingSrc.split('<PostForm').length - 1).toBe(1)
  })

  it('MediaAiMetadataPanel ย้ายเข้าแท็บของคลังรูปจริง (เข้าถึงจากเมนูได้)', () => {
    expect(mediaPortfolioSrc).toContain('MediaAiMetadataPanel')
    expect(mediaPortfolioSrc).toContain("['aimeta', '🤖 แท็ก AI ของสื่อ']")
    expect(mediaPortfolioSrc).toContain("tab === 'aimeta'")
  })
})

