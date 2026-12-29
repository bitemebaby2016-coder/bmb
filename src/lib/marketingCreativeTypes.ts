// ============================================
// Bite Me Baby — R246: Marketing Creative Type Registry (แหล่งความจริงเดียว)
// ============================================
// เดิม "ประเภทภาพการตลาด" กระจายอยู่ 3 ที่ และไม่ตรงกัน:
//   · ImageStudioPanel.PURPOSE_CARDS (การ์ด 5 ใบ)
//   · unifiedImageGeneration.PURPOSE_TO_KIND (purpose → kind)
//   · aiImageStudio.GenKind/AI_ALBUM_KINDS + EF image-gen KIND_PRESETS (โฟลเดอร์เก็บ 4 หมวด)
// ผลที่เกิดจริง: ภาพ "เว็บ/โฆษณาลอย" ถูก map ไป kind 'promo'
//   → เก็บปนกับโปรโมชั่น + โดน promo guard (ต้องกรอกส่วนลดก่อนเจน → เจนไม่ได้)
//   → เลือก "ตัดพื้นหลัง" แล้ว F5 กลับเป็น "ภาพถ่าย" (foodMode ไม่ถูกจำ)
// R246: ทุกอย่างอ่านจากตารางนี้ที่เดียว — purpose/foodMode → kind(โฟลเดอร์) · สัดส่วน ·
//   guard · ปลายทางใช้งานจริง · คีย์ localStorage ของ "ประเภทที่เลือก"
// ============================================
import type { AspectRatio, CreativePurpose, FoodMode } from '@/lib/unifiedImageGeneration'
import type { GenKind } from '@/lib/aiImageStudio'

/** คีย์ประเภทภาพของการ์ดในหน้าสร้างภาพ (คงรูปแบบเดิมเพื่อไม่ให้ testid/บุ๊กมาร์กพัง) */
export type MarketingImageTypeKey =
  | 'food_photo:photo'
  | 'food_photo:cutout'
  | 'promotion_campaign'
  | 'festival_event'
  | 'web_floating_creative'

export interface MarketingImageTypeDef {
  /** คีย์การ์ด (testid = mk-purpose-${key.replace(':','-')}) */
  key: MarketingImageTypeKey
  label: string
  desc: string
  purpose: CreativePurpose
  /** เฉพาะ purpose 'food_photo' (photo/cutout) — ประเภทอื่นไม่ใช้ */
  foodMode?: FoodMode
  /** โฟลเดอร์เก็บภาพจริง: bmb-images/ai-generated/<kind>/ (ต้องตรงกับ EF image-gen) */
  kind: GenKind
  /** สัดส่วนเริ่มต้นเมื่อแอดมินไม่เลือกเอง */
  aspect: AspectRatio
  /** true = ต้องกรอกเงื่อนไข/โค้ด/รายละเอียดส่วนลดก่อนเจน (กัน AI แต่งเงื่อนไขเอง — R146) */
  requiresPromoDetail: boolean
  /** ปลายทางใช้งานจริงหลังเจนเสร็จ (บอกแอดมินตรง ๆ ไม่ให้เข้าใจว่าตอนเจน=ขึ้นเว็บแล้ว) */
  nextStep: string
  /** true = ควรมีรูปเมนู/อาหารเป็นต้นแบบ (ใช้เป็นคำแนะนำในขั้น ②) */
  expectsMenuReference: boolean
}

/** 5 ประเภทภาพการตลาด — ลำดับเดียวกับที่แสดงบนหน้าจอ */
export const MARKETING_IMAGE_TYPES: readonly MarketingImageTypeDef[] = [
  {
    key: 'food_photo:photo',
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
    key: 'food_photo:cutout',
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
    key: 'promotion_campaign',
    label: '🎁 ภาพโปรโมชั่น/แคมเปญ',
    desc: '4:5 (1024×1280) เหมาะ Facebook feed · ต้องกรอกเงื่อนไข/โค้ดโปรจริง',
    purpose: 'promotion_campaign',
    kind: 'promo',
    aspect: '4:5',
    requiresPromoDetail: true,
    nextStep: 'ใช้กับโพสต์/การ์ดโฆษณาลอย (อัลบั้ม ai-generated/promo/)',
    expectsMenuReference: false,
  },
  {
    key: 'festival_event',
    label: '🎪 ภาพเทศกาล/กิจกรรม',
    desc: '4:5 (1024×1280) เหมาะ Facebook feed',
    purpose: 'festival_event',
    kind: 'festival',
    aspect: '4:5',
    requiresPromoDetail: false,
    nextStep: 'ใช้กับโพสต์/หน้าโปรโมชั่น (อัลบั้ม ai-generated/festival/)',
    expectsMenuReference: false,
  },
  {
    key: 'web_floating_creative',
    label: '🌐 ภาพสำหรับเว็บ/โฆษณาลอย',
    desc: '4:5 (1024×1280) เก็บแยกโฟลเดอร์ของตัวเอง — เปิดใช้จริงที่แท็บ 🪧 โฆษณาลอย',
    purpose: 'web_floating_creative',
    kind: 'web',
    aspect: '4:5',
    requiresPromoDetail: false,
    nextStep: 'กด "เพิ่มเป็นการ์ดโฆษณาลอย" ที่อัลบั้ม หรือจัดการต่อที่แท็บ 🪧 โฆษณาลอย (อัลบั้ม ai-generated/web/)',
    expectsMenuReference: false,
  },
]

const BY_KEY: Record<string, MarketingImageTypeDef> = Object.fromEntries(
  MARKETING_IMAGE_TYPES.map((t) => [t.key, t]),
)

/** ดึงคำนิยามประเภทจากคีย์ (สตริงใหม่/ไม่รู้จัก = ถอยไปประเภทเริ่มต้น) */
export function marketingTypeByKey(key: string | null | undefined): MarketingImageTypeDef {
  return (key && BY_KEY[key]) || BY_KEY.promotion_campaign
}

/**
 * purpose (+ foodMode) → คีย์การ์ด
 * legacy aliases: menu_product_studio → ภาพถ่าย · food_marketing_creative → ตัดพื้นหลัง
 */
export function marketingTypeKeyOf(purpose: CreativePurpose | string, foodMode?: FoodMode): MarketingImageTypeKey {
  if (purpose === 'food_photo') return foodMode === 'cutout' ? 'food_photo:cutout' : 'food_photo:photo'
  if (purpose === 'menu_product_studio') return 'food_photo:photo'
  if (purpose === 'food_marketing_creative') return 'food_photo:cutout'
  if (purpose === 'promotion_campaign') return 'promotion_campaign'
  if (purpose === 'festival_event') return 'festival_event'
  if (purpose === 'web_floating_creative') return 'web_floating_creative'
  return 'promotion_campaign'
}

/** guard โปรผูกกับ "ประเภท" ไม่ใช่ "โฟลเดอร์" — เฉพาะภาพโปรโมชั่น/แคมเปญเท่านั้นที่ต้องมีรายละเอียดโปร */
export function requiresPromoDetailFor(purpose: CreativePurpose | string): boolean {
  return purpose === 'promotion_campaign'
}

/** คีย์ localStorage ของประเภทที่เลือก (เก็บ purpose+foodMode รวมกัน → F5 แล้วไม่กลับเป็นประเภทอื่น) */
export const MARKETING_TYPE_STORAGE_KEY = 'bmb:gen-type'
/** คีย์เดิม (เก็บเฉพาะ purpose) — อ่านเพื่อ migrate ครั้งเดียว */
export const LEGACY_GEN_PURPOSE_STORAGE_KEY = 'bmb:gen-purpose'

/** อ่านค่าที่บันทึกไว้ (ใหม่ก่อน แล้วค่อย legacy purpose) → คีย์การ์ดที่ถูกต้องเสมอ */
export function parseStoredMarketingType(
  storedType: string | null | undefined,
  legacyPurpose: string | null | undefined,
): MarketingImageTypeKey {
  if (storedType && BY_KEY[storedType]) return storedType as MarketingImageTypeKey
  if (legacyPurpose) return marketingTypeKeyOf(legacyPurpose)
  return 'promotion_campaign'
}
