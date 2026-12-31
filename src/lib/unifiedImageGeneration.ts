// ============================================
// Bite Me Baby — Unified Image Generation Service (R184)
// ============================================
// Canonical service used by AdminMarketing + ContentTab.
// R184 changes (Owner decisions):
//  - Prompt สั้น ตรงไปตรงมา: แต่ละส่วนใส่โล่งก็ไม่สร้าง (ไม่มีค่าที่ล็อกตายตัว)
//  - พรีวิว = ของจริง 100%: user prompt ที่ประกอบ = ที่ส่ง EF ทุกตัวอักษร +
//    system rules ฝั่งเซิร์ฟเวอร์แสดง verbatim (EF ตอบกลับ system_rules ให้เทียบ)
//  - ยุบ 01+02 → purpose เดียว 'food_photo' (โหมด photo→menu kind / cutout→studio kind)
//  - สแควร์ 1:1 เฉพาะเมนู ที่เหลือเหมาะ Facebook (promo/festival/floating = 4:5)
//  - promo: ตัวเลข % ไม่บังคับอีกต่อไป ใช้ข้อความเงื่อนไข/โค้ดแทน + guard ตรวจรายละเอียดโปร
//  - ข้อความบนภาพ: AI วาด (ค่าเริ่มต้น) หรือโปรแกรมประกบ overlay (ทางเลือก)
// ============================================

import { supabase } from '@/lib/supabase'
import {
  type GenKind,
  type GenQa,
  type ReferenceMode,
  type StudioPayload,
  buildStudioPayload,
  applyBrandWatermark,
  checkGenQuality,
  finalizeStudioImage,
  removeGeneratedByUrl,
  autoMascotForKind,
  fetchBitmap,
  AI_ALBUM_KINDS,
  WM_MASCOTS,
} from '@/lib/aiImageStudio'
import { extractReferenceIngredients, shouldAutoExtract } from '@/lib/imageIngredients'
import { urlToBase64 } from '@/lib/marketingPostText'
// R246: guard ของ "ประเภท" มาจาก registry เดียว (ไม่ผูกกับ kind/โฟลเดอร์อีก)
import { requiresPromoDetailFor } from '@/lib/marketingCreativeTypes'

// ============================================
// Creative Purposes (R184: 01+02 ยุบเป็น food_photo)
// ============================================

export type CreativePurpose =
  | 'food_photo'               // ภาพอาหาร/เมนู (ยุบ 01 เมนูต้นฉบับ + 02 มาร์เก็ตติ้งอาหาร)
  | 'menu_product_studio'      // legacy alias → menu
  | 'food_marketing_creative'  // legacy alias → studio
  | 'promotion_campaign'
  | 'festival_event'
  | 'web_floating_creative'

export type FoodMode = 'photo' | 'cutout'
export type AspectRatio = '1:1' | '4:5' | '4:3' | '9:16'
export type WatermarkPosition = 'bottom-right' | 'bottom-left' | 'top-left' | 'top-right'

export const PURPOSE_TO_KIND: Record<CreativePurpose, GenKind> = {
  food_photo: 'menu',
  menu_product_studio: 'menu',
  food_marketing_creative: 'studio',
  promotion_campaign: 'promo',
  festival_event: 'festival',
  // R246: ภาพเว็บ/โฆษณาลอยมีโฟลเดอร์ของตัวเอง (ai-generated/web/) — ไม่ปนกับ promo
  // และไม่ถูก promo guard ดักอีก (guard ผูกกับ purpose ไม่ใช่ kind)
  web_floating_creative: 'web',
}

export function resolveKind(purpose: CreativePurpose, foodMode?: FoodMode): GenKind {
  if (purpose === 'food_photo') return foodMode === 'cutout' ? 'studio' : 'menu'
  return PURPOSE_TO_KIND[purpose]
}

export const PURPOSE_LABELS: Record<CreativePurpose, string> = {
  food_photo: 'ภาพอาหาร/เมนู (Food Photo)',
  menu_product_studio: 'เมนูสินค้า (Menu Product Studio)',
  food_marketing_creative: 'มาร์เก็ตติ้งอาหาร (Food Marketing Creative)',
  promotion_campaign: 'โปรโมชั่น/แคมเปญ (Promotion & Campaign)',
  festival_event: 'เทศกาล/กิจกรรม (Festival & Event)',
  web_floating_creative: 'เว็บ/โฆษณาลอย (Web & Floating Creative)',
}

export const PURPOSE_DESCRIPTIONS: Record<CreativePurpose, string> = {
  food_photo: 'ภาพอาหาร/เมนู — เลือกโหมดภาพถ่าย (1:1 สำหรับแคตตาล็อก/Facebook) หรือตัดพื้นหลังโปร่งใสพื้นขาว (สตูดิโอ)',
  menu_product_studio: 'สร้างภาพเมนู/สินค้าต้นฉบับ — ผูกกับข้อมูลเมนูจริง',
  food_marketing_creative: 'สร้างภาพศิลปะมาร์เก็ตติ้งจากภาพอาหารที่อนุมัติแล้ว',
  promotion_campaign: 'สร้างภาพสำหรับโปรโมชั่น/แคมเปญจริง — ข้อความโปรโมชั่นตรงตามที่กรอก ห้ามแต่งเงื่อนไขเอง',
  festival_event: 'สร้างภาพเทศกาล/กิจกรรม — ใช้เฉพาะรายละเอียดที่กรอก ไม่แต่งเมนู/โปรเอง',
  web_floating_creative: 'สร้างภาพสำหรับวางบนเว็บ — แบนเนอร์/โฆษณาลอย ขนาดตามตำแหน่งที่เลือก',
}

// สัดส่วนเริ่มต้นต่อวัตถุประสงค์ (Owner: สแควร์เฉพาะเมนู ที่เหลือเหมาะ Facebook)
export const PURPOSE_DEFAULT_ASPECT: Record<CreativePurpose, AspectRatio> = {
  food_photo: '1:1',
  menu_product_studio: '1:1',
  food_marketing_creative: '1:1',
  promotion_campaign: '4:5',
  festival_event: '4:5',
  web_floating_creative: '4:5',
}

/**
 * R250: สไตล์เริ่มต้นต่อประเภท — งานการตลาด (promo/festival/web) = โปสเตอร์กราฟิก
 * เดิม default 'realistic' ทุกประเภท → พรอมป์งานโปรมีบรรทัด "สไตล์: ภาพถ่ายสมจริง" สวนทางกับป้ายโฆษณา
 * (แอดมินเลือกเองได้เสมอ — ค่านี้ใช้เมื่อไม่เลือก)
 */
export const PURPOSE_DEFAULT_STYLE: Record<CreativePurpose, 'realistic' | 'illustration' | 'poster'> = {
  food_photo: 'realistic',
  menu_product_studio: 'realistic',
  food_marketing_creative: 'realistic',
  promotion_campaign: 'poster',
  festival_event: 'poster',
  web_floating_creative: 'poster',
}

export function resolveStyle(request: GenerationRequest): 'realistic' | 'illustration' | 'poster' {
  return request.style || PURPOSE_DEFAULT_STYLE[request.purpose] || 'realistic'
}

export const ASPECT_SIZE_PX: Record<AspectRatio, string> = {
  '1:1': '1024x1024',
  '4:5': '1024x1280',
  '4:3': '1344x1024',
  '9:16': '768x1344',
}

export function resolveAspect(req: GenerationRequest): AspectRatio {
  if (req.aspect && req.aspect !== 'auto') return req.aspect
  return PURPOSE_DEFAULT_ASPECT[req.purpose] || '1:1'
}

// ============================================
// System rules ฝั่งเซิร์ฟเวอร์ (mirror กับ EF — พรีวิวต้องตรงของจริง)
// ============================================

export const SYSTEM_LOGO_RULE =
  'ห้ามเจน/วาด/ติดโลโก้ร้านหรือโลโก้ใด ๆ บนภาพ (ระบบจะประกบโลโก้จริงเองภายหลัง) · ' +
  'ห้ามตีความว่า Bite Me Baby เป็นร้านขนมหวาน — ให้ดูจากชื่อเมนูแล้วสรุปประเภทสินค้าจริง'
export const SYSTEM_FOOD_SINGLE_STYLE =
  'สร้างสินค้าเพียง 1 ชิ้น/1 ชุดในภาพเดียว — ห้ามสินค้าซ้ำ/สองแพกเกจ/สองจาน (single serving, no duplicate, no second package) · ภาพอ้างอิงใช้เป็นต้นแบบสไตล์/มุมกล้องเท่านั้น ไม่ต้องคงสินค้าเดิม'
export const SYSTEM_FOOD_SINGLE_INGREDIENTS =
  'สร้างสินค้าเพียง 1 ชิ้น/1 ชุดในภาพเดียว — ห้ามสินค้าซ้ำ/สองแพกเกจ/สองจาน (single serving, no duplicate, no second package) · ภาพอ้างอิงใช้เป็นแหล่งวัตถุดิบอาหารเท่านั้น ไม่ต้องคงสินค้าเดิม'
/** R225: ล็อกเมนูทุกประเภท (promo/festival/เว็บ) — ห้าม AI แต่งอาหาร/จานอื่นเพิ่ม (ต้นเหตุ "เมนูมั่วประกอบหลายเมนู") */
export const SYSTEM_MENU_LOCK_RULE =
  'อาหารในภาพต้องมาจากบัญชีเมนูที่ระบุในคำสั่งเท่านั้น (only dishes from the allowed menu list specified in the prompt, no invented food) — ห้ามเพิ่ม/แต่งจานหรืออาหารอื่นที่อยู่นอกบัญชี/พร็อพอาหารที่ไม่เกี่ยวข้อง · ภาพประกอบหลายเมนูได้เฉพาะเมนูในบัญชีที่ระบุเท่านั้น'

/** R249: กฎ Geometry Lock (mirror EF STUDIO_SYSTEM_RULES ทุกตัวอักษร) — ต้องอยู่ใน "ของจริง" ไม่ใช่แค่ในพรีวิว */
export const SYSTEM_STUDIO_GEOMETRY_RULE = 'กฎเหล็ก (Geometry Lock / Zero Hallucination): ล็อกมุมกล้องและสัดส่วนตามภาพต้นฉบับ ห้ามเพิ่มสินค้า/พร็อพที่ไม่มีในต้นฉบับ · พื้นหลังสีขาวล้วน #FFFFFF · แสงสตูดิโอ 45 องศา · 100mm macro look, tack-sharp focus · ห้ามมีพร็อพส่วนเกิน'
/** R249: กฎภาพอาหาร/เมนู (kind menu) — mirror EF FOOD_PHOTO_RULE ทุกตัวอักษร */
export const SYSTEM_FOOD_PHOTO_RULE =
  'ภาพอาหารสมจริงสำหรับเมนูร้าน: จัดจานสวย มุมกล้อง 45 องศา แสงนุ่ม รายละเอียดอาหารคมชัด ไม่บิดงอ ไม่เบี้ยว สัดส่วนจานสมจริง เต็มกรอบ ไม่เว้นขอบเยอะ'
/** R249: กฎข้อความบนภาพของงานการตลาด — mirror EF MARKETING_TEXT_RULE ทุกตัวอักษร (กัน AI แต่งส่วนลดเอง) */
export const SYSTEM_MARKETING_TEXT_RULE =
  'ข้อความ/ตัวเลข/เงื่อนไข/โค้ดบนภาพต้องเขียนตรงตามที่ระบุในคำสั่งเท่านั้น ห้ามแต่งราคา ส่วนลด เงื่อนไข หรือวันที่ขึ้นเอง และห้ามเพิ่มข้อความอื่นนอกเหนือจากที่ระบุ'
/**
 * R250 (Owner live 2026-12-31 — "เจนโปรออกมาเป็นเมนู"): งานการตลาดต้องมีกฎ "นี่คือโปสเตอร์"
 * เดิม system rules งานการตลาด = LOGO + MENU_LOCK + MARKETING_TEXT — MENU_LOCK (กฎบัญชีเมนูอาหาร)
 * ดันโมเดลไปฝั่งวาดอาหารจานเดียว และไม่มีกฎบอกว่าต้องเป็นป้าย/มีพื้นที่ข้อความ → ภาพโปรออกมาเป็นภาพเมนูเปล่า
 * (mirror EF MARKETING_POSTER_RULE ทุกตัวอักษร)
 */
export const SYSTEM_MARKETING_POSTER_RULE =
  'งานนี้คือโปสเตอร์/แบนเนอร์การตลาด — ต้องมีพื้นที่กราฟิก/ป้ายข้อความที่อ่านชัด จัดองค์ประกอบแบบโฆษณา ไม่ใช่ภาพอาหารจานเดียว · ถ้ามีรูปเมนูแนบ ให้เมนูจากรูปเป็นภาพเด่นของป้าย'

export function systemRulesForKind(kind: GenKind, effectiveRefMode?: ReferenceMode, hasMenuAccount?: boolean): string {
  if (kind === 'studio') {
    const single = effectiveRefMode === 'ingredients' ? SYSTEM_FOOD_SINGLE_INGREDIENTS : SYSTEM_FOOD_SINGLE_STYLE
    // R249: ลำดับเดียวกับ EF — Geometry Lock · LOGO · single · MENU_LOCK (พรีวิว = ของจริง)
    return `${SYSTEM_STUDIO_GEOMETRY_RULE} · ${SYSTEM_LOGO_RULE} · ${single} · ${SYSTEM_MENU_LOCK_RULE}`
  }
  if (kind === 'menu') return `${SYSTEM_LOGO_RULE} · ${SYSTEM_FOOD_PHOTO_RULE} · ${SYSTEM_MENU_LOCK_RULE}`
  // R250: งานการตลาด = LOGO · POSTER · TEXT — MENU_LOCK ต่อท้ายเฉพาะเมื่อแอดมินระบุบัญชีเมนู/แนบรูป
  // (เดิม MENU_LOCK ติดตลอด ทั้งที่ไม่มีบัญชี = กฎลอย + ดันโมเดลไปวาดอาหาร)
  return `${SYSTEM_LOGO_RULE} · ${SYSTEM_MARKETING_POSTER_RULE} · ${SYSTEM_MARKETING_TEXT_RULE}${hasMenuAccount ? ` · ${SYSTEM_MENU_LOCK_RULE}` : ''}`
}

// ============================================
// Prompt assembly (สั้น, ใส่เฉพาะส่วนที่มีค่า)
// ============================================

export interface PromptComponents {
  /** system prompt ที่เซิร์ฟเวอร์ส่งคู่กับ user prompt (แสดง verbatim) */
  systemRules: string
  coreRules: string
  categoryTemplate: string
  businessContext: string
  referenceInterpretation: string
  customInstructions: string
  negativeInstructions: string
  outputConstraints: string
}

export interface GenerationRequest {
  purpose: CreativePurpose
  foodMode?: FoodMode
  subject: string
  customNote?: string
  customExtra?: string
  /** พรอมป์ฉบับแก้เอง (advanced) — ถ้ามี จะส่งแทน prompt ที่ประกอบอัตโนมัติทั้งก้อน */
  customPrompt?: string
  referenceImageUrl?: string
  /** R226: รูปประกอบหลายใบ (≤5) จากเมนูจริงที่จิ้มในขั้น ② — ส่งคู่ referenceImageUrl (ใบหลัก) */
  referenceImageUrls?: string[]
  /** R226: บัญชีเมนูที่อนุญาตให้ปรากฏในภาพ — จิ้มจากแคตตาล็อก หรือแคตตาล็อกสดทั้งหมดเมื่อไม่จิ้ม */
  allowedMenuNames?: string[]
  referenceMode?: ReferenceMode
  packageName?: string
  size?: string
  style?: 'realistic' | 'illustration' | 'poster'
  wmMascot?: string
  wmPosition?: WatermarkPosition
  /** R225: ขนาดมาสคอตลายน้ำ (อิสระจากขนาด pill) */
  wmMascotSize?: 'small' | 'medium' | 'large'
  ingredients?: string[]
  appearance?: string
  menuName?: string
  // scene (ว่าง/auto = ไม่สั่งส่วนนั้น)
  sceneBackground?: string
  cameraAngle?: string
  lighting?: string
  // ข้อความบนภาพ
  textOnImage?: string
  /** true = โปรแกรมประกบข้อความเอง (overlay) และสั่งโมเดลห้ามวาดข้อความ */
  overlayText?: boolean
  /** ห้ามมีในภาพ (ว่าง = ไม่สั่ง) */
  avoidText?: string
  // promo
  promoHeadline?: string
  promoCondition?: string
  promoCode?: string
  promoStartDate?: string
  promoEndDate?: string
  promoCTA?: string
  /** R192: คำอธิบายเมนูจริงจากแคตตาล็อก (เฉพาะเมื่อเลือกเมนู) — ใช้ได้ทุกประเภท */
  menuDescription?: string
  // festival
  festivalName?: string
  festivalDate?: string
  festivalTheme?: string
  // floating / web
  floatingPlacement?: string
  floatingCTA?: string
  floatingDestUrl?: string
  // output
  aspect?: AspectRatio | 'auto'
  generateCount?: number
}

export interface GenerationResult {
  ok: boolean
  url?: string
  model?: string
  qa?: GenQa
  bgRemoved?: boolean
  fallback?: string
  prompt?: string
  systemRules?: string
  promptComponents?: PromptComponents
  error?: string
  attempts?: string[]
  watermarked?: boolean
  /** R188: ส่งรูปอ้างอิงไปแต่โมเดลไม่ได้ใช้ (fallback text-only) — UI ต้องเตือน ห้ามเงียบ */
  referenceIgnored?: boolean
  /** R227: วิธีเตรียมรูปอ้างอิงที่ EF ทำจริง (jpeg-white/png-passthrough ฯลฯ) — โชว์เมื่อรูปไม่ถูกใช้ */
  refPrepared?: string[]
  cropped?: boolean
  overlaid?: boolean
}

const STYLE_LABELS: Record<string, string> = {
  realistic: 'ภาพถ่ายสมจริง แสงนุ่ม รายละเอียดสูง',
  illustration: 'ภาพประกอบสีน้ำน่ารัก ลายเส้นละมุน',
  poster: 'กราฟิกป้ายโฆษณา คอนทราสต์สูง ทันสมัย',
}

const BACKGROUND_LABELS: Record<string, string> = {
  white: 'พื้นหลังขาวล้วน #FFFFFF',
  restaurant: 'บรรยากาศในร้านอาหาร',
  table: 'โต๊ะไม้ธรรมชาติ',
  festival: 'บรรยากาศเทศกาล',
  minimal: 'พื้นหลังเรียบง่าย สะอาด',
}

const ANGLE_LABELS: Record<string, string> = {
  '45': 'มุมกล้อง 45 องศา',
  top: 'มุมสูงจากด้านบน',
  close: 'ภาพระยะใกล้ รายละเอียดอาหารคมชัด',
}

const LIGHTING_LABELS: Record<string, string> = {
  studio: 'แสงสตูดิโอนุ่ม',
  daylight: 'แสงธรรมชาติ',
  warm: 'แสงอบอุ่น',
}

const PLACEMENT_LABELS: Record<string, string> = {
  home_banner: 'แบนเนอร์หน้าแรก',
  floating_ad: 'โฆษณาลอย',
  popup: 'ป๊อปอัป',
  menu_banner: 'แบนเนอร์เมนู',
}

const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

export function formatThaiPeriod(start?: string, end?: string): string {
  const fmt = (iso: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
    if (!m) return iso.trim()
    const y = Number(m[1]) + 543
    return `${Number(m[3])} ${THAI_MONTHS[Number(m[2]) - 1]} ${y}`
  }
  const s = start?.trim() ? fmt(start) : ''
  const e = end?.trim() ? fmt(end) : ''
  if (s && e) return `${s} – ${e}`
  return s || e
}

/** R226: รูปอ้างอิงทั้งหมดสำหรับเจนนี้ — หลายใบ (≤5) ก่อน แล้วตามด้วยใบหลัก กันซ้ำ */
export function allReferenceUrls(req: GenerationRequest): string[] {
  const out: string[] = []
  for (const u of [...(req.referenceImageUrls ?? []), ...(req.referenceImageUrl ? [req.referenceImageUrl] : [])]) {
    const t = (u || '').trim()
    if (t && !out.includes(t)) out.push(t)
  }
  return out.slice(0, 5)
}

/**
 * R226: บรรทัดบัญชีเมนูที่อนุญาต — จิ้มแล้วใช้ชุดที่จิ้ม / ไม่จิ้มใช้แคตตาล็อกสดที่ส่งเข้ามา.
 * studio/menu (ภาพสินค้าเดี่ยว) ไม่ใช้บรรทัดนี้ (คงกฎ 1 ชิ้นเดิม).
 */
export function allowedMenuLine(req: GenerationRequest, kind: GenKind): string {
  if (kind === 'studio' || kind === 'menu') return ''
  // R249: รับเฉพาะชื่อที่ "แอดมินจิ้ม" (≤5) — กันรายชื่อเมนูทั้งร้านไหลเข้าพรอมป์ (โมเดลเลือกมั่ว)
  const names = [...new Set((req.allowedMenuNames ?? []).map((n) => (n || '').trim()).filter(Boolean))].slice(0, 12)
  if (!names.length) {
    return allReferenceUrls(req).length
      ? 'อาหารในภาพใช้เฉพาะเมนูจากรูปประกอบที่แนบเท่านั้น ห้ามแต่งจาน/อาหารอื่นนอกเหนือจากรูปที่แนบ'
      : ''
  }
  return `บัญชีเมนูที่อนุญาตให้ปรากฏในภาพ (เลือกจากเมนูจริงของร้านเท่านั้น): ${names.join(', ')} — ภาพประกอบหลายเมนูได้เฉพาะจากบัญชีนี้ ห้ามแต่งเมนู/จานอื่นที่ไม่อยู่ในบัญชี`
}

function subjectLine(req: GenerationRequest, kind: GenKind): string {
  const subject = req.menuName || req.subject
  // R250: งานการตลาดต้องบอกโมเดลชัดว่านี่คือ "โปสเตอร์/ป้าย" ไม่ใช่ภาพอาหาร
  // (เดิม "ภาพโฆษณาบนเว็บ \"X\" สำหรับร้าน" อ่อนเกิน → โมเดลวาดภาพอาหารจานเดียวไม่มีข้อความ)
  if (kind === 'promo') return `โปสเตอร์โฆษณาโปรโมชั่น "${subject}" สำหรับร้าน Bite Me Baby`
  if (kind === 'festival') return `ป้ายเทศกาล/กิจกรรม "${subject}" สำหรับร้าน Bite Me Baby`
  if (req.purpose === 'web_floating_creative') return `การ์ดโฆษณาบนเว็บ "${subject}" สำหรับร้าน Bite Me Baby`
  return `ภาพอาหาร "${subject}" สำหรับร้าน Bite Me Baby`
}

// ============================================
// R249: บล็อกคำสั่งในพรอมป์ + งบความยาว (กันคำสั่งสำคัญหลุดท้ายพรอมป์)
// ============================================

/** หัวข้อบล็อก — บอกโมเดลว่าอะไรสำคัญที่สุด (คำสั่งแอดมินมาก่อน) */
export const PROMPT_BLOCK = {
  main: '【คำสั่งหลัก — ต้องทำตามเป๊ะ】',
  text: '【ข้อความบนภาพ】',
  type: '【ประเภทงาน/เงื่อนไข】',
  ref: '【ต้นแบบ/วัตถุดิบ】',
  scene: '【ฉาก/สไตล์】',
  rule: '【ข้อห้าม/เอาต์พุต】',
} as const

/** งบความยาว "คำสั่งหลัก" (หัวข้อ + รายละเอียดที่แอดมินพิมพ์) — เกิน = ตัดท้ายพร้อมย่อ */
export const MAIN_COMMAND_MAX_CHARS = 1500
/** งบรวมของ user prompt (EF รับได้ 8000 — client คุมก่อนเพื่อไม่ให้ท้ายพรอมป์หลุด) */
export const USER_PROMPT_MAX_CHARS = 6000

/** ตัดเฉพาะ "ท้าย" ของคำสั่งหลัก (ไม่ตัดหัวข้อ) — คงหัวข้อ + รายละเอียดเท่าที่พอดี */
function capMainCommand(lines: string[]): string[] {
  if (lines.join('\n').length <= MAIN_COMMAND_MAX_CHARS) return lines
  const out = [...lines]
  while (out.length > 1 && out.join('\n').length > MAIN_COMMAND_MAX_CHARS) out.pop()
  const head = out.join('\n')
  const dropped = lines[out.length]
  const room = MAIN_COMMAND_MAX_CHARS - head.length - 2
  if (dropped && room > 20) out.push(`${dropped.slice(0, room)}…`)
  return out
}

/** คุมความยาวรวม — เป้าแรกตัด "รายละเอียดเมนู" (ข้อมูลเสริม) ก่อน แล้วจึงตัดที่ขอบบรรทัด */
function finalizeUserPrompt(lines: string[]): string {
  const text = lines.join('\n')
  if (text.length <= USER_PROMPT_MAX_CHARS) return text
  const withoutDesc = lines.filter((l) => !l.startsWith('รายละเอียดเมนู:'))
  const shorter = withoutDesc.join('\n')
  if (shorter.length <= USER_PROMPT_MAX_CHARS) return shorter
  const cut = shorter.slice(0, USER_PROMPT_MAX_CHARS)
  const nl = cut.lastIndexOf('\n')
  return nl > USER_PROMPT_MAX_CHARS * 0.6 ? cut.slice(0, nl) : cut
}

/**
 * ประกอบ user prompt แบบสั้น — แต่ละส่วนมีค่าเท่านั้นที่ถูกใส่
 * (Owner: ไม่กรอก = ไม่สร้างส่วนนั้น)
 */
export function assembleUserPrompt(request: GenerationRequest): string {
  const kind = resolveKind(request.purpose, request.foodMode)

  // ===== R249: จัดบล็อกตามลำดับความสำคัญ — คำสั่งของแอดมินต้องมาก่อนเสมอ =====
  // (ต้นเหตุ "ภาพไม่ตรงคำสั่ง" เดิม: ทุกบรรทัดน้ำหนักเท่ากัน + รายชื่อเมนูทั้งร้านแซมกลางพรอมป์)
  const mainLines: string[] = [subjectLine(request, kind)]
  if (request.customNote?.trim()) mainLines.push(`รายละเอียดเพิ่มเติม: ${request.customNote.trim()}`)
  if (request.customExtra?.trim() && request.customExtra.trim() !== request.customNote?.trim()) {
    mainLines.push(`รายละเอียดภาพ: ${request.customExtra.trim()}`)
  }
  const lines: string[] = [PROMPT_BLOCK.main, ...capMainCommand(mainLines)]

  // ② ข้อความบนภาพ (ความสำคัญรองจากหัวข้อ — ต้องเป๊ะ)
  if (request.overlayText) {
    lines.push(PROMPT_BLOCK.text, 'ห้ามมีข้อความหรือตัวอักษรใด ๆ ในภาพ (ระบบจะประกบข้อความให้ภายหลัง)')
  } else if (request.textOnImage?.trim()) {
    lines.push(PROMPT_BLOCK.text, `ข้อความบนภาพต้องเขียนตามนี้เป๊ะ: "${request.textOnImage.trim()}"`)
  }

  // ③ รายละเอียดเฉพาะประเภท/แคมเปญ (ใส่เฉพาะที่กรอก)
  const typeLines: string[] = []
  if (request.purpose === 'promotion_campaign') {
    if (request.promoHeadline?.trim()) typeLines.push(`ข้อความหัวข้อหลักบนภาพ: "${request.promoHeadline.trim()}"`)
    if (request.promoCondition?.trim()) typeLines.push(`เงื่อนไขโปรโมชั่น: ${request.promoCondition.trim()}`)
    if (request.promoCode?.trim()) typeLines.push(`โค้ดโปรโมชั่น: ${request.promoCode.trim()}`)
    if (request.promoCTA?.trim()) typeLines.push(`ข้อความปุ่ม CTA: "${request.promoCTA.trim()}"`)
    const period = formatThaiPeriod(request.promoStartDate, request.promoEndDate)
    if (period) typeLines.push(`ระยะเวลาโปรโมชั่น: ${period}`)
  }
  if (request.purpose === 'festival_event') {
    const parts: string[] = []
    if (request.festivalName?.trim()) parts.push(`เทศกาล: ${request.festivalName.trim()}`)
    if (request.festivalDate?.trim()) parts.push(`วันที่: ${request.festivalDate.trim()}`)
    if (request.festivalTheme?.trim()) parts.push(`ธีม: ${request.festivalTheme.trim()}`)
    if (parts.length) typeLines.push(parts.join(' · '))
  }
  if (request.purpose === 'web_floating_creative') {
    const parts: string[] = []
    if (request.floatingPlacement && PLACEMENT_LABELS[request.floatingPlacement]) parts.push(`ตำแหน่งสื่อ: ${PLACEMENT_LABELS[request.floatingPlacement]}`)
    if (request.floatingCTA?.trim()) parts.push(`ข้อความปุ่ม CTA: "${request.floatingCTA.trim()}"`)
    // R250: URL ปลายทางไม่ใช่ข้อมูลภาพ — ถอดออกจากพรอมป์ (คงใช้จริงตอนกด "ใช้" ฝั่งโฆษณาลอย)
    if (parts.length) typeLines.push(parts.join(' · '))
  }
  if (kind === 'studio' || kind === 'menu') {
    const parts: string[] = []
    if (request.packageName?.trim()) parts.push(`แพกเกจ/ภาชนะ: ${request.packageName.trim()}`)
    if (request.size?.trim()) parts.push(`ขนาดที่บรรจุ: ${request.size.trim()}`)
    if (parts.length) typeLines.push(parts.join(' · '))
  }
  if (typeLines.length) lines.push(PROMPT_BLOCK.type, ...typeLines)

  // ④ ต้นแบบ/วัตถุดิบ/ข้อมูลเมนู (ใส่เฉพาะที่มีค่า)
  const refLines: string[] = []
  const allowedLine = allowedMenuLine(request, kind)
  if (allowedLine) refLines.push(allowedLine)
  if (request.menuDescription?.trim()) refLines.push(`รายละเอียดเมนู: ${request.menuDescription.trim()}`)
  const ingParts: string[] = []
  if (request.ingredients?.length) ingParts.push(`วัตถุดิบจากรูปต้นแบบ: ${request.ingredients.join(', ')}`)
  if (request.appearance?.trim()) ingParts.push(`ลักษณะอาหาร: ${request.appearance.trim()}`)
  if (ingParts.length) refLines.push(ingParts.join(' · '))
  if ((kind === 'studio' || kind === 'menu') && request.referenceImageUrl) {
    const rawMode = request.referenceMode || 'auto'
    const eff = rawMode === 'auto' ? (request.packageName ? 'ingredients' : 'style') : rawMode
    refLines.push(eff === 'ingredients'
      ? 'ใช้ภาพอ้างอิงเป็นแหล่งวัตถุดิบอาหารเท่านั้น คงวัตถุดิบเดิม เปลี่ยนภาชนะตามที่ระบุ ไม่คงพื้นหลังจากภาพอ้างอิง'
      : 'ใช้ภาพอ้างอิงเป็นต้นแบบสไตล์/มุมกล้องเท่านั้น สร้างสินค้าใหม่ 1 ชิ้นตามหัวข้อ')
  }

  // R188: ทุกประเภท — ถ้ามีรูปอ้างอิงแนบ ต้องสั่งใช้ชัด ๆ (R225 เข้มขึ้น: ห้ามเพิ่มจานอื่นในภาพ)
  // R226: หลายใบ = ทุกใบเป็นองค์ประกอบที่อนุญาต ใช้เมนูจากรูปประกอบได้หลายรายการตามบัญชี
  if ((request.referenceImageUrl || allReferenceUrls(request).length) && kind !== 'studio' && kind !== 'menu') {
    const nRefs = allReferenceUrls(request).length
    refLines.push(nRefs > 1
      ? `ใช้รูปประกอบที่แนบ ${nRefs} รูปเป็นต้นแบบอาหาร คงลักษณะอาหารและจานตามรูปประกอบแต่ละใบ วางเป็นองค์ประกอบของภาพได้หลายรายการเฉพาะจากรูปที่แนบ/บัญชีเมนูที่อนุญาตเท่านั้น ห้ามเพิ่มจานหรืออาหารอื่นนอกเหนือจากนี้`
      : 'ใช้รูปที่แนบเป็นรูปอาหารต้นแบบหลัก คงลักษณะอาหารและจานตามรูปอ้างอิง วางเป็นองค์ประกอบเด่นของภาพ เฉพาะเมนูที่ระบุในคำสั่ง/รูปอ้างอิงเท่านั้น ห้ามเพิ่มจานหรืออาหารอื่นในภาพ')
  }
  if (refLines.length) lines.push(PROMPT_BLOCK.ref, ...refLines)

  // ⑤ ฉาก/สไตล์ (R187: ธีมแบรนด์เป็นค่าเริ่มต้นเมื่อไม่เลือกพื้นหลังเอง — เลือกฉากเองชนะ)
  const sceneLines: string[] = []
  if (kind !== 'studio' && (!request.sceneBackground || request.sceneBackground === 'auto')) {
    sceneLines.push('ธีมแบรนด์: ร้านอาหารไทย จันทบุรี โทนส้มอุ่น (#FF5E1E)')
  }
  const sceneParts: string[] = []
  if (request.sceneBackground && request.sceneBackground !== 'auto' && BACKGROUND_LABELS[request.sceneBackground]) {
    sceneParts.push(BACKGROUND_LABELS[request.sceneBackground])
  }
  if (request.cameraAngle && request.cameraAngle !== 'auto' && ANGLE_LABELS[request.cameraAngle]) {
    sceneParts.push(ANGLE_LABELS[request.cameraAngle])
  }
  if (request.lighting && request.lighting !== 'auto' && LIGHTING_LABELS[request.lighting]) {
    sceneParts.push(LIGHTING_LABELS[request.lighting])
  }
  // โหมดตัดพื้นหลัง (studio) = พื้นขาวโดยนิยามของโหมด (pipeline ลบพื้นหลังอยู่แล้ว)
  if (kind === 'studio' && !sceneParts.length) sceneParts.push('พื้นหลังขาวล้วน #FFFFFF')
  if (sceneParts.length) sceneLines.push(sceneParts.join(' · '))
  sceneLines.push(`สไตล์: ${STYLE_LABELS[resolveStyle(request)] || STYLE_LABELS.realistic}`)
  lines.push(PROMPT_BLOCK.scene, ...sceneLines)

  // ⑥ ข้อห้าม/เอาต์พุต
  const ruleLines: string[] = []
  if (request.avoidText?.trim()) ruleLines.push(`ห้าม: ${request.avoidText.trim()}`)
  ruleLines.push(`สัดส่วนภาพ ${resolveAspect(request)}`)
  lines.push(PROMPT_BLOCK.rule, ...ruleLines)

  return finalizeUserPrompt(lines)
}

/** user prompt ที่จะส่งจริง (customPrompt override ชนะเสมอ) */
export function buildUserPrompt(request: GenerationRequest): string {
  const custom = request.customPrompt?.trim()
  return custom ? custom : assembleUserPrompt(request)
}

export function assemblePrompt(request: GenerationRequest): PromptComponents {
  const kind = resolveKind(request.purpose, request.foodMode)
  const aspect = resolveAspect(request)
  const userPrompt = buildUserPrompt(request)

  const bgParts: string[] = []
  if (request.menuName) bgParts.push(`เมนู: ${request.menuName}`)
  if (request.packageName) bgParts.push(`แพกเกจ: ${request.packageName}`)
  if (request.size) bgParts.push(`ขนาด: ${request.size}`)
  if (request.promoCondition) bgParts.push(`เงื่อนไขโปรโมชั่น: ${request.promoCondition}`)
  if (request.promoCode) bgParts.push(`โค้ด: ${request.promoCode}`)
  const period = formatThaiPeriod(request.promoStartDate, request.promoEndDate)
  if (period) bgParts.push(`ระยะเวลา: ${period}`)

  let referenceInterpretation = 'ไม่มีภาพอ้างอิง — ไม่มีการส่งรูปต้นแบบ'
  if (request.referenceImageUrl) {
    const rawMode = request.referenceMode || 'auto'
    const eff = rawMode === 'auto' ? (request.packageName ? 'ingredients' : 'style') : rawMode
    referenceInterpretation = eff === 'ingredients'
      ? 'โหมดวัตถุดิบ (ingredients): คงวัตถุดิบอาหารจากรูปต้นแบบ เปลี่ยนภาชนะ/พื้นหลัง'
      : 'โหมดสไตล์ (style): ใช้รูปต้นแบบเป็นสไตล์/มุมกล้องเท่านั้น'
    if (request.ingredients?.length) referenceInterpretation += `\nวัตถุดิบที่สกัด: ${request.ingredients.join(', ')}`
    if (request.appearance) referenceInterpretation += `\nลักษณะที่สกัด: ${request.appearance}`
  }

  return {
    systemRules: systemRulesForKind(kind, (() => {
      const raw = request.referenceMode || 'auto'
      return raw === 'auto' ? (request.packageName ? 'ingredients' : 'style') : raw
    })(), // R250: สถานะ "มีบัญชีเมนู" ต้องตรงกับ EF (EF คำนวณจาก allowed_menu_names/รูปแนบ)
    !!(request.allowedMenuNames?.some((n) => (n || '').trim()) || allReferenceUrls(request).length)),
    coreRules:
      'Bite Me Baby · โลโก้จริงประกบโดยระบบ (ห้าม AI วาดโลโก้เอง) · ห้ามแต่งราคา/ส่วนลด/เงื่อนไข/เมนูที่ไม่มีจริง · ' +
      'ข้อมูลอาหารต้องตรงข้อมูลจริง/รูปอ้างอิง',
    categoryTemplate: userPrompt.split('\n').slice(0, 2).join('\n'),
    businessContext: bgParts.length ? bgParts.join('\n') : 'ไม่ได้ระบุข้อมูลธุรกิจเพิ่มเติม',
    referenceInterpretation,
    customInstructions: userPrompt,
    negativeInstructions: request.avoidText?.trim() ? `ห้าม: ${request.avoidText.trim()}` : 'ไม่ได้ระบุข้อห้ามเพิ่มเติม',
    outputConstraints: `สัดส่วนภาพ ${aspect} (${ASPECT_SIZE_PX[aspect]}) · 1 รูปต่อคำสั่ง`,
  }
}

// ============================================
// Promo guard (ตรวจรายละเอียดโปรจากฟิลด์เฉพาะทางหรือ note)
// ============================================

export function promoDetailText(request: GenerationRequest): string {
  return [
    request.promoCondition || '',
    request.promoCode || '',
    request.customNote || '',
    request.customExtra || '',
    request.customPrompt || '',
  ].join(' ')
}

export function hasPromoDetail(request: GenerationRequest): boolean {
  if (request.promoCondition?.trim() || request.promoCode?.trim()) return true
  const t = promoDetailText(request)
  return /%|ลด|ส่วนลด|coupon|โค้ด|code|discount|ส่งฟรี/i.test(t)
}

// ============================================
// Reference ingredients (R143–R145 คงเดิม)
// ============================================

export interface ReferenceExtractionResult {
  ok: boolean
  ingredients: string[]
  appearance: string
  reason?: string
}

export async function extractReferenceIngredientsForGeneration(
  imageUrl: string,
  menuName: string
): Promise<ReferenceExtractionResult> {
  const result = await extractReferenceIngredients({ imageUrl, menuName })
  return { ok: result.ok, ingredients: result.ingredients, appearance: result.appearance, reason: result.reason }
}

export function shouldAutoExtractForGeneration(
  purpose: CreativePurpose,
  foodMode: FoodMode | undefined,
  referenceMode: ReferenceMode | undefined,
  imageUrl?: string
): boolean {
  return shouldAutoExtract(resolveKind(purpose, foodMode), referenceMode || 'auto', imageUrl)
}

// ============================================
// Post-processing helpers: crop ตาม aspect + overlay ข้อความ
// ============================================

async function uploadCanvasToAlbum(canvas: HTMLCanvasElement, kind: GenKind, prefix: string): Promise<string | null> {
  try {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
    if (!blob) return null
    const path = `ai-generated/${kind}/${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.png`
    const { error } = await supabase.storage.from('bmb-images').upload(path, blob, { contentType: 'image/png', upsert: false })
    if (error) return null
    return supabase.storage.from('bmb-images').getPublicUrl(path).data.publicUrl
  } catch { return null }
}

export async function cropToAspect(srcUrl: string, kind: GenKind, aspect: AspectRatio): Promise<string> {
  if (aspect === '1:1') return srcUrl
  try {
    const img = await fetchBitmap(srcUrl)
    if (!img) return srcUrl
    const [aw, ah] = aspect.split(':').map(Number)
    const target = aw / ah
    const cur = img.width / img.height
    if (Math.abs(cur - target) < 0.01) return srcUrl
    let cw = img.width, ch = img.height, cx = 0, cy = 0
    if (cur > target) { cw = Math.round(img.height * target); cx = Math.round((img.width - cw) / 2) }
    else { ch = Math.round(img.width / target); cy = Math.round((img.height - ch) / 2) }
    const canvas = document.createElement('canvas')
    canvas.width = cw; canvas.height = ch
    const ctx = canvas.getContext('2d')
    if (!ctx) return srcUrl
    ctx.drawImage(img, cx, cy, cw, ch, 0, 0, cw, ch)
    const uploaded = await uploadCanvasToAlbum(canvas, kind, 'crop')
    return uploaded || srcUrl
  } catch { return srcUrl }
}

export async function applyTextOverlay(srcUrl: string, kind: GenKind, lines: string[]): Promise<string> {
  const clean = lines.map((l) => l.trim()).filter(Boolean)
  if (!clean.length) return srcUrl
  try {
    const img = await fetchBitmap(srcUrl)
    if (!img) return srcUrl
    const w = img.width, h = img.height
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return srcUrl
    ctx.drawImage(img, 0, 0)
    const fontPx = Math.max(22, Math.round(w * 0.042))
    const lineH = Math.round(fontPx * 1.45)
    const stripH = lineH * clean.length + Math.round(fontPx * 1.1)
    const stripY = h - stripH
    ctx.fillStyle = 'rgba(24, 16, 10, 0.72)'
    ctx.fillRect(0, stripY, w, stripH)
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `bold ${fontPx}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    clean.forEach((line, i) => {
      ctx.fillText(line, w / 2, stripY + Math.round(fontPx * 0.55) + i * lineH + lineH / 2, w * 0.92)
    })
    const uploaded = await uploadCanvasToAlbum(canvas, kind, 'overlay')
    return uploaded || srcUrl
  } catch { return srcUrl }
}

export function overlayLinesFor(request: GenerationRequest): string[] {
  const lines: string[] = []
  if (request.promoHeadline?.trim()) lines.push(request.promoHeadline.trim())
  if (request.promoCondition?.trim()) lines.push(request.promoCondition.trim())
  if (request.promoCode?.trim()) lines.push(`โค้ด ${request.promoCode.trim()}`)
  const period = formatThaiPeriod(request.promoStartDate, request.promoEndDate)
  if (period) lines.push(period)
  if (!lines.length && request.textOnImage?.trim()) lines.push(request.textOnImage.trim())
  return lines
}

// ============================================
// Generation invocation
// ============================================

const IMAGE_GEN_FUNCTION = 'image-gen'

export async function invokeImageGeneration(request: GenerationRequest): Promise<GenerationResult> {
  const kind = resolveKind(request.purpose, request.foodMode)
  const aspect = resolveAspect(request)
  // R250: สไตล์ default ต่อประเภท (การตลาด = poster) — ไม่ใช่ 'realistic' ตายตัว
  const style = resolveStyle(request)
  const count = request.generateCount || 1
  // §4.1/03 + R146: โปรโมชั่นต้องมีรายละเอียดที่ผู้ใช้กรอก — ห้าม AI เรียกส่วนลด/เงื่อนไขเอง (fail-closed)
  // R246: ผูกกับ "ประเภท" (promotion_campaign) ไม่ใช่ kind — ภาพเว็บ/โฆษณาลอย (kind web) ไม่ต้องมีส่วนลด
  if (requiresPromoDetailFor(request.purpose) && !hasPromoDetail(request)) {
    return { ok: false, error: 'ERR_PROMO_DISCOUNT_REQUIRED' }
  }

  const userPrompt = buildUserPrompt(request)
  const note = [request.customNote, request.customExtra].filter(Boolean).join(' · ')

  const refUrlsAll = allReferenceUrls(request)
  const payload: Record<string, unknown> = {
    kind,
    style,
    subject: request.menuName || request.subject,
    note,
    reference_image_url: request.referenceImageUrl,
    // R226: รูปประกอบหลายใบ + บัญชีเมนูที่อนุญาต (EF แนบหลายรูปใน with-ref, fallback รูปเดียว)
    reference_image_urls: refUrlsAll,
    allowed_menu_names: [...new Set((request.allowedMenuNames ?? []).map((n) => (n || '').trim()).filter(Boolean))],
    // R184: prompt ที่ประกอบแล้วส่งตรง (พรีวิว = ของจริง) + สัดส่วนที่เลือก
    custom_prompt: userPrompt,
    aspect,
  }

  // R225: ส่งวัตถุดิบที่สกัดให้ทุก kind ที่มีรูปอ้างอิง (เดิม studio/menu เท่านั้น → promo ไม่มีข้อมูลล็อกเมนู)
  if (kind === 'studio' || kind === 'menu' || request.referenceImageUrl) {
    payload.reference_mode = request.referenceMode || 'auto'
    payload.ingredients = request.ingredients || []
    payload.appearance = request.appearance || ''
  }
  if (kind === 'studio') {
    const studioPayload = buildStudioPayload(
      request.menuName || request.subject,
      [request.customNote, request.customExtra].filter(Boolean).join(' · '),
      request.packageName || '',
      request.size || '',
      request.referenceMode || 'auto'
    )
    Object.assign(payload, {
      menu_name: studioPayload.menu_name,
      category: studioPayload.category,
      container_type: studioPayload.container_type,
      texture_keywords: studioPayload.texture_keywords,
      package: studioPayload.package,
      size: studioPayload.size,
      reference_mode: studioPayload.reference_mode,
    })
  }

  let lastError: string | undefined
  let lastAttempts: string[] = []

  for (let i = 0; i < count; i++) {
    const { data, error } = await supabase.functions.invoke(IMAGE_GEN_FUNCTION, { body: payload })

    if (error || !data?.ok) {
      let detail = data?.error || error?.message || 'ERR_IMAGE_GEN_FAILED'
      const ctx = (error as unknown as { context?: Response } | null)?.context
      if (ctx && typeof ctx.text === 'function') {
        try {
          const raw = await ctx.text()
          if (ctx && typeof ctx.text === 'function') {
            try {
              const b = JSON.parse(raw) as { error?: string; detail?: string }
              const d = `${b?.error ?? ''} ${b?.detail ?? ''}`.trim()
              if (d) detail = d
            } catch { detail = `${detail} | ${raw.slice(0, 180)}` }
          }
        } catch { /* keep original */ }
      }
      lastError = detail
      lastAttempts = data?.attempts || []
      continue
    }

    let baseUrl = data.url as string
    let bgRemoved = false

    if (kind === 'studio' && data.bg_removed && data.url) {
      const finalized = await finalizeStudioImage(data.url)
      if (finalized !== data.url) await removeGeneratedByUrl(data.url)
      baseUrl = finalized
      bgRemoved = true
    }

    // crop ตามสัดส่วน (เฉพาะ non-studio — studio ผ่าน pipeline จัดกรอบแล้ว)
    let cropped = false
    if (kind !== 'studio') {
      const croppedUrl = await cropToAspect(baseUrl, kind, aspect)
      if (croppedUrl !== baseUrl) { await removeGeneratedByUrl(baseUrl); baseUrl = croppedUrl; cropped = true }
    }

    // overlay ข้อความด้วยโค้ด (ถ้าเลือก) — ข้อความเป๊ะ ไม่ผ่านโมเดล
    let overlaid = false
    if (request.overlayText) {
      const lines = overlayLinesFor(request)
      if (lines.length) {
        const overlaidUrl = await applyTextOverlay(baseUrl, kind, lines)
        if (overlaidUrl !== baseUrl) { await removeGeneratedByUrl(baseUrl); baseUrl = overlaidUrl; overlaid = true }
      }
    }

    const wmMascot = request.wmMascot || autoMascotForKind(kind)
    // R225: มาสคอตขนาดอิสระ + เว้นโซน CTA ล่างเมื่อภาพมีปุ่ม CTA (โมเดลวาด) หรือใช้ overlay ข้อความ
    const wmUrl = await applyBrandWatermark(baseUrl, kind, wmMascot, request.wmPosition, {
      mascotSize: request.wmMascotSize,
      avoidBottomCtaZone: !!(request.promoCTA?.trim() || request.floatingCTA?.trim() || request.overlayText),
    })
    if (wmUrl !== baseUrl) await removeGeneratedByUrl(baseUrl)

    const qa = await checkGenQuality(wmUrl, kind)
    const promptComponents = assemblePrompt(request)
    const serverPrompt = typeof data.prompt === 'string' ? data.prompt : undefined
    const serverSystem = typeof data.system_rules === 'string' ? data.system_rules : undefined

    return {
      ok: true,
      url: wmUrl,
      model: data.model,
      qa,
      bgRemoved,
      fallback: data.fallback,
      prompt: serverPrompt ?? userPrompt,
      systemRules: serverSystem ?? promptComponents.systemRules,
      promptComponents: { ...promptComponents, systemRules: serverSystem ?? promptComponents.systemRules, customInstructions: serverPrompt ?? userPrompt },
      attempts: data.attempts,
      watermarked: wmUrl !== baseUrl,
      referenceIgnored: (!!request.referenceImageUrl || refUrlsAll.length > 0) && data.used_reference === false,
      refPrepared: Array.isArray(data.ref_prepared) ? data.ref_prepared : undefined,
      cropped,
      overlaid,
    }
  }

  return { ok: false, error: lastError || 'ERR_IMAGE_GEN_FAILED', attempts: lastAttempts }
}

// ============================================
// Generation history (localStorage helper — คงเดิม)
// ============================================

export interface GenerationHistoryEntry {
  id: string
  timestamp: string
  purpose: CreativePurpose
  subject: string
  prompt: string
  promptComponents: PromptComponents
  result: GenerationResult
  referenceImageUrl?: string
  referenceMode?: ReferenceMode
  wmMascot?: string
}

const HISTORY_KEY = 'bmb:image-gen:history'
const MAX_HISTORY = 50

export function saveGenerationHistory(entry: GenerationHistoryEntry): void {
  try {
    const existing = getGenerationHistory()
    const updated = [entry, ...existing].slice(0, MAX_HISTORY)
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated))
  } catch { /* quota */ }
}

export function getGenerationHistory(): GenerationHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}

export function clearGenerationHistory(): void {
  try { localStorage.removeItem(HISTORY_KEY) } catch { /* ignore */ }
}

// ============================================
// Prompt preview (ตรงกับที่ส่งจริง — R184)
// ============================================

export function generatePromptPreview(request: GenerationRequest): {
  fullPrompt: string
  components: PromptComponents
  metadata: {
    purpose: CreativePurpose
    kind: GenKind
    style: string
    referenceMode: string
    hasReference: boolean
    generateCount: number
    aspect: AspectRatio
  }
} {
  const components = assemblePrompt(request)
  const fullPrompt = buildUserPrompt(request)
  return {
    fullPrompt,
    components,
    metadata: {
      purpose: request.purpose,
      kind: resolveKind(request.purpose, request.foodMode),
      style: request.style || 'realistic',
      referenceMode: request.referenceMode || 'auto',
      hasReference: !!request.referenceImageUrl,
      generateCount: request.generateCount || 1,
      aspect: resolveAspect(request),
    },
  }
}

// ============================================
// Backward-compatible re-exports
// ============================================

export {
  type GenKind,
  type GenQa,
  type ReferenceMode,
  type StudioPayload,
  buildStudioPayload,
  applyBrandWatermark,
  checkGenQuality,
  finalizeStudioImage,
  removeGeneratedByUrl,
  autoMascotForKind,
  AI_ALBUM_KINDS,
  WM_MASCOTS,
  extractReferenceIngredients,
  shouldAutoExtract,
  urlToBase64,
}