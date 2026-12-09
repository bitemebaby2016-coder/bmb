// ============================================
// Bite Me Baby — Unified Image Generation Service
// ============================================
// Single canonical service for image generation used by both
// AdminMarketing (Marketing & Promotion → Image tab) and ContentTab.
// Encapsulates: prompt assembly, reference handling, generation invocation,
// post-processing, quality verification, and generation history.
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
  AI_ALBUM_KINDS,
  WM_MASCOTS,
} from '@/lib/aiImageStudio'
import { extractReferenceIngredients, shouldAutoExtract } from '@/lib/imageIngredients'
import { urlToBase64 } from '@/lib/marketingPostText'

// ============================================
// 5 Creative Purposes (mapped to existing GenKind)
// ============================================

export type CreativePurpose =
  | 'menu_product_studio'      // 01 — Create original product/menu image
  | 'food_marketing_creative'  // 02 — Turn approved food image into marketing artwork
  | 'promotion_campaign'       // 03 — Create artwork for promotions/campaigns
  | 'festival_event'           // 04 — Create festival/event artwork
  | 'web_floating_creative'    // 05 — Create artwork for web placements

// Map creative purposes to existing GenKind
export const PURPOSE_TO_KIND: Record<CreativePurpose, GenKind> = {
  menu_product_studio: 'menu',
  food_marketing_creative: 'studio',
  promotion_campaign: 'promo',
  festival_event: 'festival',
  web_floating_creative: 'promo', // Uses promo kind for web banners
}

export const PURPOSE_LABELS: Record<CreativePurpose, string> = {
  menu_product_studio: 'เมนูสินค้า (Menu Product Studio)',
  food_marketing_creative: 'มาร์เก็ตติ้งอาหาร (Food Marketing Creative)',
  promotion_campaign: 'โปรโมชั่น/แคมเปญ (Promotion & Campaign)',
  festival_event: 'เทศกาล/กิจกรรม (Festival & Event)',
  web_floating_creative: 'เว็บ/โฆษณาลอย (Web & Floating Creative)',
}

export const PURPOSE_DESCRIPTIONS: Record<CreativePurpose, string> = {
  menu_product_studio: 'สร้างภาพเมนู/สินค้าต้นฉบับ — ผูกกับข้อมูลเมนูจริง วัตถุดิบ/ลักษณะ/แพกเกจ ตามข้อมูลอ้างอิง',
  food_marketing_creative: 'สร้างภาพศิลปะมาร์เก็ตติ้งจากภาพอาหารที่อนุมัติแล้ว — รักษาตัวตนอาหารจริง พื้นหลัง/องค์ประกอบสร้างสรรค์',
  promotion_campaign: 'สร้างภาพสำหรับโปรโมชั่น/แคมเปญจริง — ใช้ข้อมูลโปรโมชั่นจริง ราคา/ส่วนลด/เงื่อนไขตรงตามที่ตั้งไว้',
  festival_event: 'สร้างภาพเทศกาล/กิจกรรม — ใช้บริบทกิจกรรมที่เลือก เนื้อหาสร้างสรรค์ตามเทศกาล/โอกาส',
  web_floating_creative: 'สร้างภาพสำหรับวางบนเว็บ — แบนเนอร์ Landing Page, โฆษณาลอย, ป๊อปอัป, ขนาด/อัตราส่วนตามตำแหน่งจริง',
}

// ============================================
// Prompt Assembly — Canonical Mechanism
// ============================================

export interface PromptComponents {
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
  subject: string
  customNote?: string
  customExtra?: string
  referenceImageUrl?: string
  referenceMode?: ReferenceMode
  packageName?: string
  size?: string
  style?: 'realistic' | 'illustration' | 'poster'
  wmMascot?: string
  ingredients?: string[]
  appearance?: string
  // Category-specific fields
  menuName?: string
  category?: string
  containerType?: string
  textureKeywords?: string[]
  // Quality control
  generateCount?: number
  qualityThreshold?: number
}

export interface GenerationResult {
  ok: boolean
  url?: string
  model?: string
  qa?: GenQa
  bgRemoved?: boolean
  fallback?: string
  prompt?: string
  promptComponents?: PromptComponents
  error?: string
  attempts?: string[]
  /** true = applyBrandWatermark สร้างไฟล์ใหม่จริง (ประกบลายน้ำแล้ว) */
  watermarked?: boolean
}

// Protected Core Rules (cannot be overridden by user input)
const CORE_BRAND_RULES = `
BMB Brand Identity Rules (Protected — cannot be overridden):
- Brand: Bite Me Baby (ร้านอาหารจัดส่งเมืองจันทบุรี)
- Logo: ระบบประกบโลโก้จริงอัตโนมัติ (ห้าม AI เจน/วาดโลโก้เอง)
- Mascot: น้อง Bite (มาสคอตลายน้ำ — ระบบเลือก/ประกบอัตโนมัติ)
- Food Accuracy: วัตถุดิบ/ลักษณะอาหารต้องตรงกับข้อมูลจริง/รูปอ้างอิง
- Business Data Integrity: ราคา/ส่วนลด/เงื่อนไข/เมนู ต้องมาจากระบบจริง ห้าม AI แต่ง
- No Hallucination: ห้ามสร้างเมนู/สินค้า/โปรโมชั่น/ราคาที่ไม่มีจริง
`

// Category Templates (versioned)
const CATEGORY_TEMPLATES: Record<GenKind, string> = {
  menu: `
Category: Menu Product Image (menu)
Purpose: ภาพเมนูอาหารสำหรับร้าน Bite Me Baby — ภาพเมนูน่ากิน มุม 45 องศา แสงธรรมชาตินุ่ม พื้นหลังสะอาด จาน/ชามเด่นชัด ไม่บิดงอ ไม่เบี้ยว สัดส่วนจานสมจริง อัตราส่วนภาพ 4:3 เต็มกรอบ
Constraints: ไม่เว้นขอบเยอะ · ใช้รายละเอียดจากชื่อเมนู/โน้ตเป็นข้อมูลหลัก · ถ้ามีภาพอ้างอิง ใช้เป็นต้นแบบไดคัท/จัดวางให้เห็นเมนูชัดเจน
`,
  studio: `
Category: Studio Food Photography (studio)
Purpose: ภาพเมนูอาหารสตูดิโอสมจริง — จัดจานสวย มุมกล้อง 45 องศา แสงสตูดิโอ 45 องศา แสงนุ่ม พื้นหลังสีขาวล้วน #FFFFFF รายละเอียดอาหารคมชัด ไม่บิดงอ ไม่เบี้ยว สัดส่วนจานสมจริง อัตราส่วนภาพ 1:1 หรือ 4:3 เต็มกรอบ
Constraints: พื้นขาว #FFFFFF บังคับ · แสง 45° บังคับ · 100mm macro look · ห้ามโทนพาสเทล/สีอ่อน (ขัดกับสตูดิโอสมจริง) · 1 สินค้า 1 แพกเกจ · ห้ามสินค้าซ้ำ/สองแพกเกจ/สองจาน
`,
  promo: `
Category: Promotion Banner (promo)
Purpose: ป้ายโปรโมต/โค้ดลด — ดีไซน์ดึงดูด สีสดใส จุดเด่นที่ข้อเสนอ
Constraints: ส่วนลด/โค้ดต้องอ้างอิงจาก note เท่านั้น · ห้าม AI เรียกส่วนลดเอง · ถ้ามีภาพอ้างอิง ใช้เป็นองค์ประกอบประกอบป้าย
`,
  festival: `
Category: Festival/Event Artwork (festival)
Purpose: ภาพบรรยากาศเทศกาล — โทนอบอุ่น สนุก ฉลอง สำหรับโปรโมทร้าน Bite Me Baby — องค์ประกอบเทศกาลชัดเจน
Constraints: ข้อความบนภาพต้องตรงกับหัวข้อ/โน้ตที่ให้มา · ถ้ามีภาพอ้างอิง ใช้เป็นองค์ประกอบร่วม
`,
}

// Style Modifiers
const STYLE_MODIFIERS: Record<string, string> = {
  realistic: 'สไตล์ภาพถ่ายสมจริง แสงนุ่ม รายละเอียดสูง สมดุลสีธรรมชาติ',
  illustration: 'สไตล์ภาพประกอบสีน้ำน่ารัก ลายเส้นละมุน พาสเทล',
  poster: 'สไตล์กราฟิกป้ายโฆษณา รูปทรงหนา คอนทราสต์สูง ดูทันสมัย',
}

// Negative Instructions (universal)
const UNIVERSAL_NEGATIVE = `
Universal Negative Instructions:
- ห้ามเจน/วาด/ติดโลโก้ร้านหรือโลโก้ใด ๆ บนภาพ (ระบบจะประกบเอง)
- ห้ามตีความว่า Bite Me Baby เป็นร้านขนมหวาน — ให้ดูจากชื่อเมนูแล้วสรุปประเภทสินค้าจริง
- ห้ามเพิ่มสินค้า/พร็อพ/ตัวละคร/ข้อความที่ไม่ได้ระบุ
- ห้ามเบี้ยว/บิดงอ/ขนาดไม่ตรงกรอบ
- ห้ามมีพื้นหลังสกปรก/วุ่นวาย (studio = ขาวล้วน #FFFFFF)
`

// Output Constraints per Kind
const OUTPUT_CONSTRAINTS: Record<GenKind, string> = {
  menu: 'Aspect ratio: 4:3 (เต็มกรอบ, ไม่เว้นขอบเยอะ) · Resolution: ≥1024px · Format: WebP/PNG',
  studio: 'Aspect ratio: 1:1 หรือ 4:3 (เต็มกรอบ) · Resolution: 1024x1024 · Background: #FFFFFF · Post-process: trim → center-pad 1024 → alpha WebP ≤500KB',
  promo: 'Aspect ratio: 9:16 หรือ 4:3 · Resolution: ≥1024px · Format: WebP/PNG',
  festival: 'Aspect ratio: 9:16 หรือ 4:3 · Resolution: ≥1024px · Format: WebP/PNG',
}

/**
 * Assemble the complete prompt from components (for preview/logging)
 */
export function assemblePrompt(request: GenerationRequest): PromptComponents {
  const kind = PURPOSE_TO_KIND[request.purpose]
  const style = request.style || 'realistic'

  // 1. Core Rules (Protected)
  const coreRules = CORE_BRAND_RULES.trim()

  // 2. Category Template
  const categoryTemplate = CATEGORY_TEMPLATES[kind].trim()

  // 3. Business Context
  const businessContextParts: string[] = []
  if (request.menuName) businessContextParts.push(`Menu Name: ${request.menuName}`)
  if (request.category) businessContextParts.push(`Category: ${request.category}`)
  if (request.containerType) businessContextParts.push(`Container: ${request.containerType}`)
  if (request.textureKeywords?.length) businessContextParts.push(`Textures: ${request.textureKeywords.join(', ')}`)
  if (request.packageName) businessContextParts.push(`Package: ${request.packageName}`)
  if (request.size) businessContextParts.push(`Size: ${request.size}`)
  const businessContext = businessContextParts.length > 0 ? businessContextParts.join('\n') : '(No specific business context provided)'

  // 4. Reference Interpretation
  let referenceInterpretation = 'No reference image provided.'
  if (request.referenceImageUrl) {
    // R182: undefined = auto (parity กับ server: body.reference_mode || 'auto')
    const rawMode = request.referenceMode || 'auto'
    const effectiveMode = rawMode === 'auto'
      ? (request.packageName ? 'ingredients' : 'style')
      : rawMode
    if (effectiveMode === 'ingredients') {
      referenceInterpretation = `Reference Image: ${request.referenceImageUrl}\nMode: INGREDIENTS — Use reference as source of food ingredients/appearance ONLY. Preserve ingredients from reference, change package to "${request.packageName || 'specified package'}". Do NOT preserve container/background from reference.`
    } else {
      referenceInterpretation = `Reference Image: ${request.referenceImageUrl}\nMode: STYLE — Use reference as style/layout/camera angle reference only. Create new product per subject. Do NOT preserve product identity from reference.`
    }
    if (request.ingredients?.length) {
      referenceInterpretation += `\nExtracted Ingredients: ${request.ingredients.join(', ')}`
    }
    if (request.appearance) {
      referenceInterpretation += `\nExtracted Appearance: ${request.appearance}`
    }
  }

  // 5. Custom Instructions
  const customParts: string[] = []
  if (request.subject) customParts.push(`Subject: ${request.subject}`)
  if (request.customNote) customParts.push(`Note: ${request.customNote}`)
  if (request.customExtra) customParts.push(`Extra: ${request.customExtra}`)
  const customInstructions = customParts.length > 0 ? customParts.join('\n') : '(No custom instructions)'

  // 6. Negative Instructions
  const negativeInstructions = UNIVERSAL_NEGATIVE.trim()

  // 7. Output Constraints
  const outputConstraints = OUTPUT_CONSTRAINTS[kind]

  return {
    coreRules,
    categoryTemplate,
    businessContext,
    referenceInterpretation,
    customInstructions,
    negativeInstructions,
    outputConstraints,
  }
}

/**
 * Build the final user prompt sent to the model
 */
export function buildUserPrompt(request: GenerationRequest): string {
  const kind = PURPOSE_TO_KIND[request.purpose]
  const style = request.style || 'realistic'

  // Build context for kind-specific prompt builder
  const ctx = {
    subject: request.menuName || request.subject,
    note: [request.customNote, request.customExtra].filter(Boolean).join(' · '),
    menuName: request.menuName || request.subject,
    category: request.category || '',
    containerType: request.containerType || '',
    textureKeywords: request.textureKeywords || [],
    packageName: request.packageName || '',
    size: request.size || '',
    referenceMode: request.referenceMode || 'auto',
    hasReference: !!request.referenceImageUrl,
    ingredients: request.ingredients || [],
    appearance: request.appearance || '',
  }

  // Import kind-specific prompt builders (from aiImageStudio logic replicated here for server parity)
  const kindPrompt = buildKindPrompt(kind, ctx)
  const styleModifier = STYLE_MODIFIERS[style] || STYLE_MODIFIERS.realistic

  return `${kindPrompt} — ${styleModifier}`
}

// Replicate server-side kind prompt builders for client-side preview parity
function buildKindPrompt(kind: GenKind, ctx: {
  subject: string
  note: string
  menuName: string
  category: string
  containerType: string
  textureKeywords: string[]
  packageName: string
  size: string
  referenceMode: ReferenceMode
  hasReference: boolean
  ingredients: string[]
  appearance: string
}): string {
  const ing = ctx.ingredients.length || ctx.appearance
    ? ` · วัตถุดิบจากรูปต้นแบบ: ${ctx.ingredients.join(', ') || '-'}${ctx.appearance ? ` · ลักษณะ: ${ctx.appearance}` : ''}`
    : ''

  const ref = ctx.hasReference
    ? (ctx.referenceMode === 'ingredients'
      ? ` · ถ้ามีภาพอ้างอิงแนบ ให้ใช้เป็นแหล่งวัตถุดิบ/หัวข้ออาหารเท่านั้น — คงวัตถุดิบอาหารจากภาพอ้างอิง แต่เปลี่ยนแพกเกจเป็น ${ctx.packageName || 'แพกเกจที่ระบุ'} · ห้ามคงภาชนะ/พื้นหลังจากภาพอ้างอิง · ไม่ต้องคงสินค้าเดิม`
      : ` · ถ้ามีภาพอ้างอิงแนบ ให้ใช้เป็นต้นแบบสไตล์/มุมกล้อง/การจัดจานเท่านั้น (style/layout reference) — สร้างสินค้าใหม่ชิ้นเดียวตาม subject ไม่ต้องคงสินค้าเดิมในภาพอ้างอิง`)
    : ''

  const singleProductRule = kind === 'studio'
    ? (ctx.referenceMode === 'ingredients'
      ? ' · สร้างสินค้าเพียง 1 ชิ้น/1 ชุดในภาพเดียว — ห้ามสินค้าซ้ำ/สองแพกเกจ/สองจาน (single serving, no duplicate, no second package) · ภาพอ้างอิงใช้เป็นแหล่งวัตถุดิบอาหารเท่านั้น ไม่ต้องคงสินค้าเดิม'
      : ' · สร้างสินค้าเพียง 1 ชิ้น/1 ชุดในภาพเดียว — ห้ามสินค้าซ้ำ/สองแพกเกจ/สองจาน (single serving, no duplicate, no second package) · ภาพอ้างอิงใช้เป็นต้นแบบสไตล์/มุมกล้องเท่านั้น ไม่ต้องคงสินค้าเดิม')
    : ''

  switch (kind) {
    case 'studio':
      return `ภาพเมนูอาหาร "${ctx.subject}" สไตล์สตูดิโออาหารพรีเมียม สำหรับร้าน Bite Me Baby — จัดจานสวย มุมกล้อง 45 องศา แสงสตูดิโอ 45 องศา แสงนุ่ม พื้นหลังสีขาวล้วน #FFFFFF รายละเอียดอาหารคมชัด ไม่บิดงอ ไม่เบี้ยว สัดส่วนจานสมจริง อัตราส่วนภาพ 1:1 หรือ 4:3 เต็มกรอบ${ctx.note ? ` · ใช้รายละเอียดนี้เป็นข้อมูลหลัก: ${ctx.note}` : ''}${ing}${ctx.packageName ? ` · แพกเกจ/ภาชนะ: ${ctx.packageName} (ใช้ภาชนะนี้เพียงคำสั่งเดียว — ห้ามใช้ภาชนะอื่นซ้ำ)` : ''}${ctx.size ? ` · ขนาดที่บรรจุ: ${ctx.size}` : ''}${ref}${singleProductRule}`

    case 'menu':
      return `ภาพเมนูอาหาร "${ctx.subject}" สำหรับร้าน Bite Me Baby — ภาพเมนูน่ากิน มุม 45 องศา แสงธรรมชาตินุ่ม พื้นหลังสะอาด จาน/ชามเด่นชัด ไม่บิดงอ ไม่เบี้ยว สัดส่วนจานสมจริง อัตราส่วนภาพ 4:3 เต็มกรอบ ไม่เว้นขอบเยอะ ไม่ต้องมีภาพตัวอย่างก็สร้างได้ — ใช้รายละเอียดต่อไปนี้เป็นข้อมูลหลักในการรังสรรค์ภาพ: ชื่อเมนู "${ctx.subject}"${ctx.note ? ` · รายละเอียด/เนื้อหาที่ต้องใช้ประกอบ: ${ctx.note}` : ''}${ing} · ถ้ามีภาพเมนูตัวอย่างแนบมาให้ใช้เป็นต้นแบบไดคัท/จัดวางให้เห็นเมนูชัดเจนตรงกับต้นแบบ`

    case 'promo': {
      const hasDiscountDetail = ctx.note && (ctx.note.includes('%') || ctx.note.includes('ลด') || ctx.note.includes('ส่วนลด') || ctx.note.includes('coupon') || ctx.note.includes('โค้ด') || ctx.note.includes('code') || ctx.note.includes('discount'))
      const discountInstruction = hasDiscountDetail
        ? ` · ข้อความโปรโมตบนภาพต้องตรงกับรายละเอียดส่วนลดนี้เป๊ะ: ${ctx.note}`
        : ' · ห้ามเขียนข้อความลดราคา/เปอร์เซ็นต์/คูปอง/โค้ดส่วนลด ใด ๆ บนภาพ (รอแอดมินระบุใน note ก่อน) — ให้โฟกัสที่ชื่อสินค้า/บรรยากาศ/บรรณานุการเท่านั้น'
      return `ป้ายโปรโมต "${ctx.subject}" สำหรับร้าน Bite Me Baby — ดีไซน์ดึงดูด สีสดใส จุดเด่นที่ข้อเสนอ${discountInstruction} · ถ้ามีภาพอ้างอิงแนบ ให้ใช้เป็นองค์ประกอบประกอบป้าย`
    }

    case 'festival':
      return `ภาพบรรยากาศเทศกาล "${ctx.subject}" โทนอบอุ่น สนุก ฉลอง สำหรับโปรโมทร้าน Bite Me Baby — องค์ประกอบเทศกาลชัดเจน${ctx.note ? ` · ข้อความโปรโมต/ตัวอักษรบนภาพต้องตรงกับรายละเอียดนี้เป๊ะ: ${ctx.note}` : ' · ถ้ามีข้อความบนภาพ ให้เขียนตรงกับหัวข้อที่ให้มา'}${ctx.note ? ' · ถ้ามีภาพอ้างอิงแนบ ให้จัดวางเป็นองค์ประกอบร่วม' : ''}`

    default:
      return `ภาพ "${ctx.subject}" สำหรับร้าน Bite Me Baby${ctx.note ? ` · ${ctx.note}` : ''}`
  }
}

// ============================================
// Reference Ingredients Extraction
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
  return {
    ok: result.ok,
    ingredients: result.ingredients,
    appearance: result.appearance,
    reason: result.reason,
  }
}

export function shouldAutoExtractForGeneration(
  purpose: CreativePurpose,
  referenceMode: ReferenceMode | undefined,
  imageUrl?: string
): boolean {
  const kind = PURPOSE_TO_KIND[purpose]
  return shouldAutoExtract(kind, referenceMode || 'auto', imageUrl)
}

// ============================================
// Generation Invocation
// ============================================

const IMAGE_GEN_FUNCTION = 'image-gen'

export async function invokeImageGeneration(
  request: GenerationRequest
): Promise<GenerationResult> {
  const kind = PURPOSE_TO_KIND[request.purpose]
  const style = request.style || 'realistic'
  const count = request.generateCount || 1
  // §4.1/03 + R146: โปรโมชั่น = ส่วนลดต้องมาจากผู้ใช้เท่านั้น — ห้าม AI เรียกส่วนลดเอง (fail-closed)
  const note = [request.customNote, request.customExtra].filter(Boolean).join(' · ')
  if (kind === 'promo' && !(note && (note.includes('%') || note.includes('ลด') || note.includes('ส่วนลด') || note.includes('coupon') || note.includes('โค้ด') || note.includes('code') || note.includes('discount')))) {
    return { ok: false, error: 'ERR_PROMO_DISCOUNT_REQUIRED' }
  }

  // Build payload for edge function
  const payload: Record<string, unknown> = {
    kind,
    style,
    subject: request.menuName || request.subject,
    note,
    reference_image_url: request.referenceImageUrl,
  }

  // Add studio/menu specific fields
  if (kind === 'studio' || kind === 'menu') {
    payload.reference_mode = request.referenceMode || 'auto'
    payload.ingredients = request.ingredients || []
    payload.appearance = request.appearance || ''
  }

  // Add studio payload fields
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

  // For multiple images, we invoke sequentially (edge function handles one at a time)
  // Return first successful result
  let lastError: string | undefined
  let lastAttempts: string[] = []

  for (let i = 0; i < count; i++) {
    const { data, error } = await supabase.functions.invoke(IMAGE_GEN_FUNCTION, {
      body: payload,
    })

    if (error || !data?.ok) {
      let detail = data?.error || error?.message || 'ERR_IMAGE_GEN_FAILED'
      const ctx = (error as unknown as { context?: Response } | null)?.context
      if (ctx && typeof ctx.text === 'function') {
        try {
          const raw = await ctx.text()
          if (raw) {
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

    // Success - process the result
    let baseUrl = data.url as string
    let bgRemoved = false
    let fallback = ''

    // Studio post-processing
    if (kind === 'studio' && data.bg_removed && data.url) {
      const finalized = await finalizeStudioImage(data.url)
      if (finalized !== data.url) await removeGeneratedByUrl(data.url)
      baseUrl = finalized
      bgRemoved = true
    }

    // Apply watermark
    const wmMascot = request.wmMascot || autoMascotForKind(kind)
    const wmUrl = await applyBrandWatermark(baseUrl, kind, wmMascot)
    if (wmUrl !== baseUrl) await removeGeneratedByUrl(baseUrl)

    // Quality check
    const qa = await checkGenQuality(wmUrl, kind)

    // Build prompt components for preview (client parity) — server prompt จริงมาก่อนเสมอ
    const promptComponents = assemblePrompt(request)
    const userPrompt = buildUserPrompt(request)
    const serverPrompt = typeof data.prompt === 'string' ? data.prompt : undefined

    return {
      ok: true,
      url: wmUrl,
      model: data.model,
      qa,
      bgRemoved,
      fallback: data.fallback,
      prompt: serverPrompt ?? userPrompt,
      promptComponents,
      attempts: data.attempts,
      watermarked: wmUrl !== baseUrl,
    }
  }

  return {
    ok: false,
    error: lastError || 'ERR_IMAGE_GEN_FAILED',
    attempts: lastAttempts,
  }
}

// ============================================
// Generation History (optional persistence)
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
// Preview Helper (for UI Prompt Preview)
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
  }
} {
  const components = assemblePrompt(request)
  const fullPrompt = buildUserPrompt(request)
  const kind = PURPOSE_TO_KIND[request.purpose]

  return {
    fullPrompt,
    components,
    metadata: {
      purpose: request.purpose,
      kind,
      style: request.style || 'realistic',
      referenceMode: request.referenceMode || 'auto',
      hasReference: !!request.referenceImageUrl,
      generateCount: request.generateCount || 1,
    },
  }
}

// ============================================
// Exports for backward compatibility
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