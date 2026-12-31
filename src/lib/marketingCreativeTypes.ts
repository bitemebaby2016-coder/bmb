// ============================================
// Bite Me Baby — Marketing Creative Type Registry (แหล่งความจริงเดียว)
// ============================================
// R246: รวม "ประเภทภาพการตลาด" ที่เคยกระจาย 3 ที่ (panel / unified / EF) ไว้ที่เดียว
// R249 (Owner 2026-12-31 อนุมัติเต็มแผน): ยุบ 5 ประเภท → 3 งานจริงที่เว็บใช้
//   ① ภาพอาหาร/เมนู (ภาพถ่าย)          → kind 'menu'    1:1
//   ② ภาพอาหาร/เมนู (สตูดิโอตัดพื้นหลัง)  → kind 'studio'  1:1
//   ③ ภาพสื่อสารการตลาด                 → 3 "ลักษณะแคมเปญ": โปรโมชั่น · เทศกาล · เว็บ/โฆษณาลอย
//        kind 'promo' | 'festival' | 'web' (โฟลเดอร์เดิมตามแคมเปญ — ไม่ย้ายไฟล์เก่า)
// เหตุผลที่ยุบ: promo/festival/web ทำงานเหมือนกันทุกอย่าง (4:5 · ลายน้ำ · ปลายทาง /promotions + การ์ดลอย ·
//   promoAiBannerFiles รับทั้ง 3) ต่างกันแค่โฟลเดอร์/guard/ชุดฟิลด์ → จึงเป็น "แคมเปญ" ไม่ใช่ "ประเภทภาพ"
// คีย์ที่จำ: bmb:gen-type (3 ประเภท) + bmb:gen-campaign (แคมเปญ) — อ่านค่าคีย์รุ่นก่อน (R246) ได้
// ============================================
import type { AspectRatio, CreativePurpose, FoodMode } from '@/lib/unifiedImageGeneration'
import type { GenKind } from '@/lib/aiImageStudio'

/** ประเภทภาพ 3 แบบ (การ์ดขั้น ①) */
export type MarketingImageTypeKey = 'food_photo' | 'food_cutout' | 'marketing'
/** ลักษณะแคมเปญ (เฉพาะประเภท marketing) — คุมโฟลเดอร์/ฟิลด์/guard/ปลายทาง */
export type CampaignKind = 'promotion' | 'festival' | 'web'

export interface CampaignKindDef {
  key: CampaignKind
  label: string
  desc: string
  /** purpose ที่ส่งเข้า unifiedImageGeneration (คุม guard + kind) */
  purpose: CreativePurpose
  /** โฟลเดอร์เก็บภาพจริง: bmb-images/ai-generated/<kind>/ (ต้องตรงกับ EF image-gen) */
  kind: GenKind
  aspect: AspectRatio
  /** true = ต้องกรอกเงื่อนไข/โค้ด/รายละเอียดส่วนลดก่อนเจน (กัน AI แต่งเงื่อนไขเอง — R146) */
  requiresPromoDetail: boolean
  nextStep: string
}

export interface MarketingImageTypeDef {
  key: MarketingImageTypeKey
  label: string
  desc: string
  /** ประเภทอาหาร purpose ตายตัว · marketing = null (ขึ้นกับแคมเปญ) */
  purpose: CreativePurpose | null
  /** เฉพาะ purpose 'food_photo' (photo/cutout) — ประเภทอื่นไม่ใช้ */
  foodMode?: FoodMode
  kind: GenKind | null
  /** สัดส่วนเริ่มต้นเมื่อแอดมินไม่เลือกเอง */
  aspect: AspectRatio
  requiresPromoDetail: boolean
  nextStep: string
  /** true = ควรมีรูปเมนู/อาหารเป็นต้นแบบ (ใช้เป็นคำแนะนำในขั้น ②) */
  expectsMenuReference: boolean
  /** เฉพาะประเภท marketing — ลักษณะแคมเปญที่เลือกได้ */
  campaignKinds?: readonly CampaignKind[]
}

/** 3 ประเภทภาพ — ลำดับเดียวกับที่แสดงบนหน้าจอ */
export const MARKETING_IMAGE_TYPES: readonly MarketingImageTypeDef[] = [
  {
    key: 'food_photo',
    label: '🍽️ ภาพอาหาร/เมนู — ภาพถ่าย',
    desc: 'สแควร์ 1:1 (1024×1024) สำหรับแคตตาล็อก/Facebook · ได้ภาพ+ลายน้ำ',
    purpose: 'food_photo',
    foodMode: 'photo',
    kind: 'menu',
    aspect: '1:1',
    requiresPromoDetail: false,
    nextStep: 'ใช้เป็นรูปเมนู/ภาพโพสต์ (อัลบั้ม ai-generated/menu/)',
    expectsMenuReference: true,
  },
  {
    key: 'food_cutout',
    label: '✂️ ภาพอาหาร/เมนู — สตูดิโอตัดพื้นหลัง',
    desc: '1024×1024 พื้นโปร่งใส — ระบบลบพื้นหลัง+จัดกรอบให้ (ไดคัท)',
    purpose: 'food_photo',
    foodMode: 'cutout',
    kind: 'studio',
    aspect: '1:1',
    requiresPromoDetail: false,
    nextStep: 'ใช้เป็นรูปเมนูไดคัทในแคตตาล็อก (อัลบั้ม ai-generated/studio/)',
    expectsMenuReference: true,
  },
  {
    key: 'marketing',
    label: '📣 ภาพสื่อสารการตลาด (โปสเตอร์/โฆษณา)',
    desc: '4:5 (1024×1280) มีข้อความ/ป้ายตามที่กรอก — เลือก "ลักษณะแคมเปญ" ด้านล่าง (โปรโมชั่น · เทศกาล · เว็บ/โฆษณาลอย)',
    purpose: null,
    kind: null,
    aspect: '4:5',
    requiresPromoDetail: false,
    nextStep: 'ใช้กับโพสต์/โปรโมชั่น/การ์ดโฆษณาลอย (อัลบั้มตามลักษณะแคมเปญ: promo · festival · web)',
    expectsMenuReference: false,
    campaignKinds: ['promotion', 'festival', 'web'],
  },
]

/** 3 ลักษณะแคมเปญของประเภท marketing — โฟลเดอร์/ฟิลด์/guard/ปลายทาง ตามนี้ */
export const CAMPAIGN_KINDS: readonly CampaignKindDef[] = [
  {
    key: 'promotion',
    label: '🎁 โปรโมชั่น/แคมเปญ',
    desc: '4:5 (1024×1280) เหมาะ Facebook feed · ต้องกรอกเงื่อนไข/โค้ดโปรจริง',
    purpose: 'promotion_campaign',
    kind: 'promo',
    aspect: '4:5',
    requiresPromoDetail: true,
    nextStep: 'ใช้กับโพสต์/การ์ดโฆษณาลอย (อัลบั้ม ai-generated/promo/)',
  },
  {
    key: 'festival',
    label: '🎪 เทศกาล/กิจกรรม',
    desc: '4:5 (1024×1280) เหมาะ Facebook feed',
    purpose: 'festival_event',
    kind: 'festival',
    aspect: '4:5',
    requiresPromoDetail: false,
    nextStep: 'ใช้กับโพสต์/หน้าโปรโมชั่น (อัลบั้ม ai-generated/festival/)',
  },
  {
    key: 'web',
    label: '🌐 เว็บ/โฆษณาลอย',
    desc: '4:5 (1024×1280) เก็บแยกโฟลเดอร์ของตัวเอง — เปิดใช้จริงที่แท็บ 🪧 โฆษณาลอย',
    purpose: 'web_floating_creative',
    kind: 'web',
    aspect: '4:5',
    requiresPromoDetail: false,
    nextStep: 'กด "เพิ่มเป็นการ์ดโฆษณาลอย" ที่อัลบั้ม หรือจัดการต่อที่แท็บ 🪧 โฆษณาลอย (อัลบั้ม ai-generated/web/)',
  },
]

const TYPE_BY_KEY: Record<string, MarketingImageTypeDef> = Object.fromEntries(
  MARKETING_IMAGE_TYPES.map((t) => [t.key, t]),
)
const CAMPAIGN_BY_KEY: Record<string, CampaignKindDef> = Object.fromEntries(
  CAMPAIGN_KINDS.map((c) => [c.key, c]),
)

/** ดึงคำนิยามประเภทจากคีย์ (สตริงใหม่/ไม่รู้จัก = ถอยไปประเภทเริ่มต้น = marketing) */
export function marketingTypeByKey(key: string | null | undefined): MarketingImageTypeDef {
  return (key && TYPE_BY_KEY[key]) || (TYPE_BY_KEY.marketing as MarketingImageTypeDef)
}

/** ดึงคำนิยามแคมเปญจากคีย์ (ไม่รู้จัก = โปรโมชั่น) */
export function campaignKindByKey(key: string | null | undefined): CampaignKindDef {
  return (key && CAMPAIGN_BY_KEY[key]) || (CAMPAIGN_BY_KEY.promotion as CampaignKindDef)
}

export interface MarketingTarget {
  typeKey: MarketingImageTypeKey
  campaignKey: CampaignKind
  purpose: CreativePurpose
  kind: GenKind
  aspect: AspectRatio
  requiresPromoDetail: boolean
  nextStep: string
  expectsMenuReference: boolean
  isMarketing: boolean
}

/**
 * ค่าเป้าหมายจริงของการ์ดที่เลือก = (ประเภท + แคมเปญ) → purpose/kind/สัดส่วน/guard/ปลายทาง
 * UI/request ต้องอ่านจากฟังก์ชันนี้เท่านั้น (ไม่มีคำนวณซ้ำใน panel)
 */
export function resolveMarketingTarget(
  typeKey: string | null | undefined,
  campaignKey: string | null | undefined,
): MarketingTarget {
  const type = marketingTypeByKey(typeKey)
  const campaign = campaignKindByKey(campaignKey)
  if (type.key === 'marketing') {
    return {
      typeKey: 'marketing',
      campaignKey: campaign.key,
      purpose: campaign.purpose,
      kind: campaign.kind,
      aspect: campaign.aspect,
      requiresPromoDetail: campaign.requiresPromoDetail,
      nextStep: campaign.nextStep,
      expectsMenuReference: false,
      isMarketing: true,
    }
  }
  return {
    typeKey: type.key,
    campaignKey: campaign.key,
    purpose: type.purpose as CreativePurpose,
    kind: type.kind as GenKind,
    aspect: type.aspect,
    requiresPromoDetail: false,
    nextStep: type.nextStep,
    expectsMenuReference: type.expectsMenuReference,
    isMarketing: false,
  }
}

/**
 * R249: purpose (legacy/ปลายทาง) → ประเภทการ์ด
 * legacy aliases: menu_product_studio → ภาพถ่าย · food_marketing_creative → ตัดพื้นหลัง
 * · promotion_campaign/festival_event/web_floating_creative → marketing (แยกด้วย campaignKindOfPurpose)
 */
export function marketingTypeKeyOf(purpose: CreativePurpose | string, foodMode?: FoodMode): MarketingImageTypeKey {
  if (purpose === 'food_photo') return foodMode === 'cutout' ? 'food_cutout' : 'food_photo'
  if (purpose === 'menu_product_studio') return 'food_photo'
  if (purpose === 'food_marketing_creative') return 'food_cutout'
  if (purpose === 'promotion_campaign' || purpose === 'festival_event' || purpose === 'web_floating_creative') return 'marketing'
  return 'marketing'
}

/** purpose → ลักษณะแคมเปญ (เฉพาะฝั่ง marketing) */
export function campaignKindOfPurpose(purpose: CreativePurpose | string): CampaignKind {
  if (purpose === 'festival_event') return 'festival'
  if (purpose === 'web_floating_creative') return 'web'
  return 'promotion'
}

/** guard โปรผูกกับ "แคมเปญ" (purpose) ไม่ใช่โฟลเดอร์ — เฉพาะโปรโมชั่นที่ต้องมีรายละเอียดส่วนลด */
export function requiresPromoDetailFor(purpose: CreativePurpose | string): boolean {
  return purpose === 'promotion_campaign'
}

/** คีย์ localStorage ของประเภทที่เลือก + ลักษณะแคมเปญ (แยกคีย์ → F5 แล้วไม่กลับเป็นอย่างอื่น) */
export const MARKETING_TYPE_STORAGE_KEY = 'bmb:gen-type'
export const CAMPAIGN_KIND_STORAGE_KEY = 'bmb:gen-campaign'
/** คีย์เดิม (เก็บเฉพาะ purpose) — อ่านเพื่อ migrate ครั้งเดียว */
export const LEGACY_GEN_PURPOSE_STORAGE_KEY = 'bmb:gen-purpose'

/** ค่าที่รุ่นก่อน (≤R246) บันทึกไว้ใน bmb:gen-type → คีย์ใหม่ */
const LEGACY_TYPE_ALIASES: Record<string, MarketingImageTypeKey> = {
  'food_photo:photo': 'food_photo',
  'food_photo:cutout': 'food_cutout',
  'promotion_campaign': 'marketing',
  'festival_event': 'marketing',
  'web_floating_creative': 'marketing',
}

/** อ่านประเภทที่บันทึกไว้ (รองรับคีย์รุ่นก่อน + legacy purpose) → คีย์การ์ดที่ถูกต้องเสมอ */
export function parseStoredMarketingType(
  storedType: string | null | undefined,
  legacyPurpose: string | null | undefined,
): MarketingImageTypeKey {
  const s = String(storedType || '').trim()
  if (s && TYPE_BY_KEY[s]) return s as MarketingImageTypeKey
  if (s && LEGACY_TYPE_ALIASES[s]) return LEGACY_TYPE_ALIASES[s]
  if (legacyPurpose) return marketingTypeKeyOf(legacyPurpose)
  return 'marketing'
}

/** อ่านลักษณะแคมเปญที่บันทึกไว้ (รองรับค่าประเภทแบบเก่าที่บอกแคมเปญอยู่ในตัว) */
export function parseStoredCampaignKind(
  storedCampaign: string | null | undefined,
  storedType: string | null | undefined,
  legacyPurpose: string | null | undefined,
): CampaignKind {
  const c = String(storedCampaign || '').trim()
  if (c && CAMPAIGN_BY_KEY[c]) return c as CampaignKind
  const t = String(storedType || '').trim()
  if (t === 'festival_event') return 'festival'
  if (t === 'web_floating_creative') return 'web'
  if (t === 'promotion_campaign') return 'promotion'
  if (legacyPurpose) return campaignKindOfPurpose(legacyPurpose)
  return 'promotion'
}


