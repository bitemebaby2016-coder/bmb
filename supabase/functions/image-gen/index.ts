// ============================================
// Bite Me Baby — image-gen (E5/E6 · Part C 2026-10-22)
// ============================================
// E5: สร้างภาพโปรโมตอัตโนมัติจาก prompt สำเร็จรูป (menu / promo / festival)
// E6: สร้างได้ 3 แนว (realistic / illustration / poster) จากโจทย์เดียวกัน
//     แล้วแอดมินเลือก/ใช้เลย/แก้ prompt ใหม่ได้
//   · คีย์ OpenRouter อยู่ฝั่ง server เท่านั้น — **`BMB_OPENROUTER_API_KEY` = คีย์แยกของงาน
//     คอนเทนต์/เจนรูป/marketing/talk-to-bite** (Owner 2026-10-31) fallback
//     `OPENROUTER_API_KEY` (dev) กันดับ · ห้ามลง client)
//   · รูปที่ได้ = อัปโหลดเข้า site_assets (public-read ตาม m120/122) แล้วคืน
//     URL จริง — ใช้กับ social-publish-worker ได้ทันที (ไม่มี placeholder)
//   · verify_jwt = true (platform กัน anon) + เช็ค role=admin จากโปรไฟล์ผู้เรียก
// ============================================

const SB_URL = Deno.env.get('SUPABASE_URL') || ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
// Owner 2026-10-31: คีย์งานคอนเทนต์/เจนรูป/marketing/talk-to-bite = `BMB_openrouter_api_key`
// (Supabase secret: BMB_OPENROUTER_API_KEY) "แยกจาก dev" — BMB ก่อน · fallback dev กันดับ
const OPENROUTER_KEY = Deno.env.get('BMB_OPENROUTER_API_KEY') || Deno.env.get('OPENROUTER_API_KEY') || ''
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'
// โมเดลสร้างภาพ — env `IMAGE_GEN_MODELS` (comma-separated) · fallback = ค่าเริ่มต้นด้านล่าง
// R61 (Owner 2026-11-03 — สั่งสลับลำดับ): **หลัก = Qwen Image 2.1 Pro (`qwen/qwen-image-2.1-pro` ใช้ก่อน)**
//   รอง  = ByteDance Seed: Seedream 5.0 Flash (`bytedance-seed/seedream-5-0-flash`)
//   (ทั้งคู่พิสูจน์ด้วย probe จริงแล้ว: e2e/r55_model_ids.cjs + r55_smoke.log — qwen ผ่าน images API · seedream ผ่าน chat)
//   ⚠️ ถ้ามี secret `IMAGE_GEN_MODELS` ค่า env จะ override default → ต้องตั้ง secret ลำดับเดียวกันด้วย
// R32: โมเดลเดิมชื่อเดียวโดน retiring ของ OpenRouter = ตายทั้งฟีเจอร์ → วนลองทีละชื่อจนมีรูป
const IMAGE_MODEL_CANDIDATES = (Deno.env.get('IMAGE_GEN_MODELS') || Deno.env.get('IMAGE_GEN_MODEL') ||
  'qwen/qwen-image-2.1-pro,bytedance-seed/seedream-5-0-flash')
  .split(',').map((s) => s.trim()).filter(Boolean)

// R227 (Owner 2026-12-24): รูปเมนูส่วนใหญ่เป็น PNG ตัดขอบโปร่งใส — โมเดลภาพหลายตัวรับ alpha/ไฟล์ใหญ่ไม่ไหว
// = สาเหตุหลักที่ with-ref พังแล้วตก text-only เงียบ. แปลงทุกใบเป็น JPEG พื้นขาวก่อนส่ง (client ทำไม่ได้
// เพราะ EF เป็นฝั่งที่เห็นไฟล์จริง+ย่อได้) — ฟังก์ชัน decode/encode อยู่ในไฟล์นี้ช่วงหลัง (decodePngToJpegWhite)
const REF_MAX_SIDE = 1024
const REF_MAX_BYTES = 1200 * 1024

// R227: แปลงรูปอ้างอิงเป็น JPEG พื้นขาว (ตัด alpha) — decode PNG/JPEG/WebP ผ่าน ImageMagick/WebAssembly
// ไม่ใช้ lib ภายนอก: ใช้ decoder พื้นฐานที่มีใน Deno (ImageDecoder CAS) ถ้าไม่มี = คืนต้นฉบับ (fallback)
async function convertRefToJpegWhite(bytes: Uint8Array, mime: string): Promise<{ bytes: Uint8Array; mime: string; note: string }> {
  // ถ้าเป็น JPEG อยู่แล้วและไม่ใหญ่เกินกำหนด = ใช้ต่อตรง ๆ (เร็วสุด)
  if (mime === 'image/jpeg' && bytes.length <= REF_MAX_BYTES) return { bytes, mime, note: 'jpeg-passthrough' }
  try {
    // deno: ใช้ Canvas ผ่าน createImageBitmap ไม่พร้อมใน EF → decode ด้วย ImageDecoder ของ runtime ถ้ามี
    const ImgDec = (globalThis as unknown as { ImageDecoder?: typeof ImageDecoder }).ImageDecoder
    if (!ImgDec) return { bytes, mime, note: 'no-decoder-passthrough' }
    const src = await new ImgDec({ data: bytes.buffer.slice(0) as ArrayBuffer, type: mime }).decode()
    const bmp = src.image as ImageBitmap
    const maxSide = REF_MAX_SIDE
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
    const w = Math.max(1, Math.round(bmp.width * scale))
    const h = Math.max(1, Math.round(bmp.height * scale))
    const canvas = new OffscreenCanvas(w, h)
    const ctx = canvas.getContext('2d')
    if (!ctx) return { bytes, mime, note: 'no-canvas-passthrough' }
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bmp, 0, 0, w, h)
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 })
    const out = new Uint8Array(await blob.arrayBuffer())
    if (!out.length || out.length > REF_MAX_BYTES) return { bytes, mime, note: 'encode-too-big-passthrough' }
    return { bytes: out, mime: 'image/jpeg', note: 'converted-jpeg-white' }
  } catch {
    return { bytes, mime, note: 'decode-failed-passthrough' }
  }
}

// R248 (Owner live 2026-12-31 — "❌ สร้างไม่สำเร็จ: ERR_UNCAUGHT Maximum call stack size exceeded"):
//   เดิม R227 เข้ารหัสรูปอ้างอิงด้วยการ spread ไบต์ทั้งหมดของไฟล์เข้า String.fromCharCode เป็น argument
//   (V8 รับได้ ~125k ตัว · 150k = โยน) → รูปอ้างอิงจริง 200KB–1.2MB (REF_MAX_BYTES) เกินลิมิตสแตก =
//   RangeError "Maximum call stack size exceeded" แล้วหลุดไป outer catch = ERR_UNCAUGHT ทั้งที่ยังไม่เรียก
//   โมเดลสักตัว (attempts ว่าง · แอดมินไม่เห็นเหตุจริง) · กระทบทุกครั้งที่แนบ/จิ้มรูป
//   → แบ่งก้อน 0x8000 แพตเทิร์นเดียวกับ src/lib/marketingPostText.ts (ไม่ spread ทั้งไฟล์อีก)
function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000
  let bin = ''
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)))
  }
  return btoa(bin)
}

// R249: ตัดพรอมป์ที่ "ขอบบรรทัด" — เดิม slice(0, 4000) ตัดท้ายคำสั่งของแอดมินทิ้งเงียบ ๆ
function capPrompt(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const nl = cut.lastIndexOf('\n')
  return nl > max * 0.6 ? cut.slice(0, nl) : cut
}

function corsHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(), 'Content-Type': 'application/json' },
  })
}

// E5: prompt สำเร็จรูปตามประเภทงาน (แอดมินแค่เลือก+ใส่ชื่อสินค้า/หัวข้อ)
// R47 (Owner 2026-11-01): ยกเลิกกฎ "รูปอาหารห้ามเจน" — เจนภาพเมนู/อาหารได้เลย
//   · ถ้ามีรูปเมนูตัวอย่างแนบ (reference_image_url) = เอามาเป็นต้นแบบไดคัท/จัดวางประกอบ
//   · ข้อความโปรโมตบนภาพ ต้องเขียนตามรายละเอียดที่ให้มา (subject/note = หัวข้อ+เนื้อหาโพสต์)
// R143: prompt แยกตามประเภทภาพจริง (menu/promo/festival/studio) — แต่ละแบบดึงรายละเอียดที่เกี่ยวข้องจากข้อมูลที่มี
// studio = ภาพสตูดิโอสมจริง (พื้นขาว #FFFFFF · 45° · 100mm macro) — ห้ามใช้สีอ่อน/พาสเทล (ขัดกับสตูดิโอสมจริง)
export type ReferenceMode = 'auto' | 'ingredients' | 'style'
export interface PromptCtx {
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
  /** R144: วัตถุดิบ/ลักษณะที่สกัดจากรูปต้นแบบ (ว่าง = ไม่มี) */
  ingredients: string[]
  appearance: string
}

/** studio: ภาพเมนูอาหารสตูดิโอสมจริง — มุม/แสงคงที่ทุกรูป, พื้นขาว, 1 สินค้า 1 แพกเกจ */
function studioPrompt(c: PromptCtx): string {
  const pkg = c.packageName
    ? ` · แพกเกจ/ภาชนะ: ${c.packageName} (ใช้ภาชนะนี้เพียงคำสั่งเดียว — ห้ามใช้ภาชนะอื่นซ้ำ)`
    : ''
  const size = c.size ? ` · ขนาดที่บรรจุ: ${c.size}` : ''
  // R144: บล็อกวัตถุดิบจากรูปต้นแบบ (ถ้ามี) — เป็นข้อมูลหลักก่อน ref clause
  const ing = c.ingredients.length || c.appearance
    ? ` · วัตถุดิบจากรูปต้นแบบ: ${c.ingredients.join(', ') || '-'}${c.appearance ? ` · ลักษณะ: ${c.appearance}` : ''}`
    : ''
  const ref = c.hasReference
    ? (c.referenceMode === 'ingredients'
      ? ` · ถ้ามีภาพอ้างอิงแนบ ให้ใช้เป็นแหล่งวัตถุดิบ/หัวข้ออาหารเท่านั้น — คงวัตถุดิบอาหารจากภาพอ้างอิง แต่เปลี่ยนแพกเกจเป็น ${c.packageName || 'แพกเกจที่ระบุ'} · ห้ามคงภาชนะ/พื้นหลังจากภาพอ้างอิง · ไม่ต้องคงสินค้าเดิม`
      : ` · ถ้ามีภาพอ้างอิงแนบ ให้ใช้เป็นต้นแบบสไตล์/มุมกล้อง/การจัดจานเท่านั้น (style/layout reference) — สร้างสินค้าใหม่ชิ้นเดียวตาม subject ไม่ต้องคงสินค้าเดิมในภาพอ้างอิง`)
    : ''
  return `ภาพเมนูอาหาร "${c.subject}" สไตล์สตูดิโออาหารพรีเมียม สำหรับร้าน Bite Me Baby — จัดจานสวย มุมกล้อง 45 องศา แสงสตูดิโอ 45 องศา แสงนุ่ม พื้นหลังสีขาวล้วน #FFFFFF รายละเอียดอาหารคมชัด ไม่บิดงอ ไม่เบี้ยว สัดส่วนจานสมจริง อัตราส่วนภาพ 1:1 หรือ 4:3 เต็มกรอบ${c.note ? ` · ใช้รายละเอียดนี้เป็นข้อมูลหลัก: ${c.note}` : ''}${ing}${pkg}${size}${ref}`
}

/** menu: ภาพเมนู/อาหารแนะนำ (ผูกกับ Floating Ad) — มุม 45 แสงธรรมชาติ 4:3 */
function menuPrompt(c: PromptCtx): string {
  const ing = c.ingredients.length || c.appearance
    ? ` · วัตถุดิบจากรูปต้นแบบ: ${c.ingredients.join(', ') || '-'}${c.appearance ? ` · ลักษณะ: ${c.appearance}` : ''}`
    : ''
  return `ภาพเมนูอาหาร "${c.subject}" สำหรับร้าน Bite Me Baby — ภาพเมนูน่ากิน มุม 45 องศา แสงธรรมชาตินุ่ม พื้นหลังสะอาด จาน/ชามเด่นชัด ไม่บิดงอ ไม่เบี้ยว สัดส่วนจานสมจริง อัตราส่วนภาพ 4:3 เต็มกรอบ ไม่เว้นขอบเยอะ ไม่ต้องมีภาพตัวอย่างก็สร้างได้ — ใช้รายละเอียดต่อไปนี้เป็นข้อมูลหลักในการรังสรรค์ภาพ: ชื่อเมนู "${c.subject}"${c.note ? ` · รายละเอียด/เนื้อหาที่ต้องใช้ประกอบ: ${c.note}` : ''}${ing} · ถ้ามีภาพเมนูตัวอย่างแนบมาให้ใช้เป็นต้นแบบไดคัท/จัดวางให้เห็นเมนูชัดเจนตรงกับต้นแบบ`
}

/** promo: ป้ายโปรโมต/โค้ดลด — ส่วนลดต้องอ้างอิงจาก note เท่านั้น */
function promoPrompt(c: PromptCtx): string {
  const hasDiscountDetail = c.note && (c.note.includes('%') || c.note.includes('ลด') || c.note.includes('ส่วนลด') || c.note.includes('coupon') || c.note.includes('โค้ด') || c.note.includes('code') || c.note.includes('discount'))
  const discountInstruction = hasDiscountDetail
    ? ` · ข้อความโปรโมตบนภาพต้องตรงกับรายละเอียดส่วนลดนี้เป๊ะ: ${c.note}`
    : ' · ห้ามเขียนข้อความลดราคา/เปอร์เซ็นต์/คูปอง/โค้ดส่วนลด ใด ๆ บนภาพ (รอแอดมินระบุใน note ก่อน) — ให้โฟกัสที่ชื่อสินค้า/บรรยากาศ/บรรณานุการเท่านั้น'
  return `ป้ายโปรโมต "${c.subject}" สำหรับร้าน Bite Me Baby — ดีไซน์ดึงดูด สีสดใส จุดเด่นที่ข้อเสนอ${discountInstruction} · ถ้ามีภาพอ้างอิงแนบ ให้ใช้เป็นองค์ประกอบประกอบป้าย`
}

/** festival: ภาพเทศกาล/กิจกรรม — โทนอบอุ่น ฉลอง องค์ประกอบเทศกาลชัดเจน */
function festivalPrompt(c: PromptCtx): string {
  return `ภาพบรรยากาศเทศกาล "${c.subject}" โทนอบอุ่น สนุก ฉลอง สำหรับโปรโมทร้าน Bite Me Baby — องค์ประกอบเทศกาลชัดเจน${c.note ? ` · ข้อความโปรโมต/ตัวอักษรบนภาพต้องตรงกับรายละเอียดนี้เป๊ะ: ${c.note}` : ' · ถ้ามีข้อความบนภาพ ให้เขียนตรงกับหัวข้อที่ให้มา'}${c.note ? ' · ถ้ามีภาพอ้างอิงแนบ ให้จัดวางเป็นองค์ประกอบร่วม' : ''}`
}

/** R246: web — ภาพสำหรับเว็บ/การ์ดโฆษณาลอย (แยกโฟลเดอร์ ai-generated/web/ ไม่ปน promo · ไม่บังคับส่วนลด) */
function webPrompt(c: PromptCtx): string {
  const ing = c.ingredients.length || c.appearance
    ? ` · วัตถุดิบจากรูปต้นแบบ: ${c.ingredients.join(', ') || '-'}${c.appearance ? ` · ลักษณะ: ${c.appearance}` : ''}`
    : ''
  return `ภาพโฆษณาบนเว็บ "${c.subject}" สำหรับร้าน Bite Me Baby — องค์ประกอบชัดเจน อ่านง่าย เหมาะเป็นการ์ดโฆษณาลอย/แบนเนอร์บนหน้าเว็บ${c.note ? ` · ใช้รายละเอียดนี้เป็นข้อมูลหลัก: ${c.note}` : ''}${ing} · ถ้ามีภาพอ้างอิงแนบ ให้ใช้เป็นองค์ประกอบของภาพตามบัญชีเมนูที่อนุญาต`
}

const KIND_PRESETS: Record<string, (c: PromptCtx) => string> = {
  menu: menuPrompt,
  promo: promoPrompt,
  festival: festivalPrompt,
  studio: studioPrompt,
  web: webPrompt,
}

// E6: 3 แนวจากโจทย์เดียวกัน
const STYLE_MODIFIERS: Record<string, string> = {
  realistic: 'สไตล์ภาพถ่ายสมจริง แสงนุ่ม รายละเอียดสูง สมดุลสีธรรมชาติ',
  illustration: 'สไตล์ภาพประกอบสีน้ำน่ารัก ลายเส้นละมุน พาสเทล',
  poster: 'สไตล์กราฟิกป้ายโฆษณา รูปทรงหนา คอนทราสต์สูง ดูทันสมัย',
}

// IMG: กฎเหล็กสำหรับทุกการเจน (ห้ามเจนโลโก้เอง + ห้ามตีความเป็นร้านขนมหวาน — ดูจากชื่อเมนู)
const LOGO_RULE =
  'ห้ามเจน/วาด/ติดโลโก้ร้านหรือโลโก้ใด ๆ บนภาพ (ระบบจะประกบโลโก้จริงเองภายหลัง) · ห้ามตีความว่า Bite Me Baby เป็นร้านขนมหวาน — ให้ดูจากชื่อเมนูแล้วสรุปประเภทสินค้าจริง'
// R225: ล็อกเมนูทุกประเภท (mirror unifiedImageGeneration.SYSTEM_MENU_LOCK_RULE ทุกตัวอักษร)
// R226: เปลี่ยนเป็นบัญชีที่อนุญาต — ภาพประกอบหลายเมนูได้เฉพาะเมนูในบัญชี (จิ้ม ≤5 หรือแคตตาล็อกสด)
const MENU_LOCK_RULE =
  'อาหารในภาพต้องมาจากบัญชีเมนูที่ระบุในคำสั่งเท่านั้น (only dishes from the allowed menu list specified in the prompt, no invented food) — ห้ามเพิ่ม/แต่งจานหรืออาหารอื่นที่อยู่นอกบัญชี/พร็อพอาหารที่ไม่เกี่ยวข้อง · ภาพประกอบหลายเมนูได้เฉพาะเมนูในบัญชีที่ระบุเท่านั้น'

// IMG: กฎเหล็กเฉพาะภาพเมนูอาหาร (Studio/Menu) — Geometry Lock / Zero Hallucination / พื้นขาว / สแตนด์ 45°
// R249: แยก Geometry Lock เป็นค่าของตัวเอง (mirror client SYSTEM_STUDIO_GEOMETRY_RULE) เพื่อ compose
// system rules ได้ลำดับเดียวกับฝั่ง client (พรีวิว = ของจริง) — ข้อความไม่เปลี่ยนจากเดิม
const STUDIO_GEOMETRY_RULE = 'กฎเหล็ก (Geometry Lock / Zero Hallucination): ล็อกมุมกล้องและสัดส่วนตามภาพต้นฉบับ ห้ามเพิ่มสินค้า/พร็อพที่ไม่มีในต้นฉบับ · พื้นหลังสีขาวล้วน #FFFFFF · แสงสตูดิโอ 45 องศา · 100mm macro look, tack-sharp focus · ห้ามมีพร็อพส่วนเกิน'
const STUDIO_SYSTEM_RULES = STUDIO_GEOMETRY_RULE + ' · ' + LOGO_RULE
// R249: กฎภาพอาหาร/เมนู (kind menu) — mirror client SYSTEM_FOOD_PHOTO_RULE ทุกตัวอักษร
const FOOD_PHOTO_RULE =
  'ภาพอาหารสมจริงสำหรับเมนูร้าน: จัดจานสวย มุมกล้อง 45 องศา แสงนุ่ม รายละเอียดอาหารคมชัด ไม่บิดงอ ไม่เบี้ยว สัดส่วนจานสมจริง เต็มกรอบ ไม่เว้นขอบเยอะ'
// R249: กฎข้อความบนภาพของงานการตลาด — mirror client SYSTEM_MARKETING_TEXT_RULE ทุกตัวอักษร
const MARKETING_TEXT_RULE =
  'ข้อความ/ตัวเลข/เงื่อนไข/โค้ดบนภาพต้องเขียนตรงตามที่ระบุในคำสั่งเท่านั้น ห้ามแต่งราคา ส่วนลด เงื่อนไข หรือวันที่ขึ้นเอง และห้ามเพิ่มข้อความอื่นนอกเหนือจากที่ระบุ'
// R250 (Owner live 2026-12-31 — "เจนโปรออกมาเป็นเมนู"): กฎ "นี่คือโปสเตอร์" ของงานการตลาด —
// mirror client SYSTEM_MARKETING_POSTER_RULE ทุกตัวอักษร (เดิมไม่มีกฎนี้ + MENU_LOCK ติดตลอดจนโมเดลวาดอาหารจานเดียว)
const MARKETING_POSTER_RULE =
  'งานนี้คือโปสเตอร์/แบนเนอร์การตลาด — ต้องมีพื้นที่กราฟิก/ป้ายข้อความที่อ่านชัด จัดองค์ประกอบแบบโฆษณา ไม่ใช่ภาพอาหารจานเดียว · ถ้ามีรูปเมนูแนบ ให้เมนูจากรูปเป็นภาพเด่นของป้าย'

// IMG: ลบพื้นหลัง (Segmentation) ผ่านบริการภายนอก BEN2 (primary) — ถ้าไม่พร้อม/พัง = fallback ให้แอดมินตัดเอง
// TODO(owner): ตั้ง secret `BEN2_ENDPOINT` (+ `BEN2_API_KEY` ถ้าต้องใช้ auth) — ถ้าไม่ตั้ง = ข้ามขั้นตอนนี้ (แอดมินตัดเอง)
const BEN2_ENDPOINT = Deno.env.get('BEN2_ENDPOINT') || ''
const BEN2_KEY = Deno.env.get('BEN2_API_KEY') || ''

/** เรียก BEN2 ตัดพื้นหลัง — คืน {bytes,mime} โปร่งใส หรือ null (ไม่พร้อม/พัง = ให้แอดมินตัดเอง) */
async function removeBackgroundBEN2(bytes: Uint8Array, mime: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (!BEN2_ENDPOINT) return null
  try {
    const form = new FormData()
    form.append('image_file', new Blob([bytes], { type: mime }), 'input')
    const r = await fetch(BEN2_ENDPOINT, {
      method: 'POST',
      headers: BEN2_KEY ? { Authorization: `Bearer ${BEN2_KEY}` } : {},
      body: form,
    })
    if (!r.ok) return null
    const out = new Uint8Array(await r.arrayBuffer())
    if (!out.length) return null
    const outMime = r.headers.get('content-type') || 'image/png'
    return { bytes: out, mime: outMime }
  } catch {
    return null
  }
}

// R74-OMNI s7 (2026-11-07 · แก้ ERR_FORBIDDEN ตอนเจนภาพ — Owner "เคยเจนรูปได้ ทำไมเออเร่อ"):
//   เดิม query `profiles?select=role` ไม่ filter ตัวเอง + policy `profiles_public_read`
//   (SELECT USING=true · มีตั้งแต่ migration 001) คืน "ทุกแถว" → `rows[0]` = แถวแรกตาม
//   ลำดับ physical ของ heap (สุ่ม · มัก 'customer' 46/49) = แอดมินจริงก็โดน ERR_FORBIDDEN
//   (ที่เคยผ่าน = แถวแรกเคยเป็นแอดมินตัวแรกสุด — heap reorder หลังลบข้อมูลเทสต์แล้วพัง)
//   → filter `id = sub ของ JWT` (แถวตัวเองชัวร์) + รับ role ตาม canonical `is_admin()`
//   (migration 146) = role IN ('admin','owner') ไม่ใช่เท่ากับ 'admin' อย่างเดียว
async function isAdmin(jwt: string): Promise<boolean> {
  try {
    const payload = jwt.split('.')[1] || ''
    const b64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))) as { sub?: string }
    const sub = String(claims.sub || '')
    if (!sub) return false
    const res = await fetch(`${SB_URL}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(sub)}`, {
      headers: { apikey: SERVICE, Authorization: `Bearer ${jwt}` },
    })
    if (!res.ok) return false
    const rows = (await res.json()) as Array<{ role?: string | null }>
    return rows.length > 0 && (rows[0].role === 'admin' || rows[0].role === 'owner')
  } catch {
    return false
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  // R21 Phase 4 EF audit (live probe 2026-10-29): OPTIONS เดิมตอบ 200 "ok"
// โดยไม่มีหัว CORS → browser preflight จาก biteme-baby.com ถูกบล็อก
// (AdminMarketing → image-gen invoke ไม่ผ่าน) — ตอบ CORS ทุกเมธอดเสมอ
if (req.method === 'OPTIONS') return new Response('ok', { status: 200, headers: corsHeaders() })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)
  try {
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!jwt) return json({ error: 'unauthorized' }, 401)
  if (!(await isAdmin(jwt))) return json({ error: 'ERR_FORBIDDEN' }, 403)
  if (!OPENROUTER_KEY) return json({ error: 'ERR_IMAGE_GEN_UNCONFIGURED', hint: 'set OPENROUTER_API_KEY secret' }, 503)

  let body: {
    kind?: string; style?: string; subject?: string; note?: string; reference_image_url?: string;
    reference_image_urls?: unknown; allowed_menu_names?: unknown;
    menu_name?: string; category?: string; container_type?: string; texture_keywords?: unknown;
    package?: string; size?: string; reference_mode?: string;
    ingredients?: unknown; appearance?: string;
    custom_prompt?: string; aspect?: string;
  }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid json' }, 400)
  }
  const kind = String(body.kind || '')
  const style = String(body.style || '')
  const subject = String(body.subject || '').trim()
  if (!KIND_PRESETS[kind]) return json({ error: 'ERR_INVALID_KIND' }, 400)
  if (!STYLE_MODIFIERS[style]) return json({ error: 'ERR_INVALID_STYLE' }, 400)
  if (!subject) return json({ error: 'ERR_MISSING_SUBJECT' }, 400)

  // IMG: JSON payload มาตรฐาน (menu_name/category/container_type/texture_keywords) — เฉพาะภาพเมนู (studio/menu)
  const isFood = kind === 'studio' || kind === 'menu'
  const isStudio = kind === 'studio'
  const menuName = String(body.menu_name || '').trim() || subject
  const packageName = String(body.package || '').trim()
  const size = String(body.size || '').trim()
  // R144: วัตถุดิบที่สกัดจากรูปต้นแบบ (vision) — ส่งเข้า prompt เป็นข้อมูลหลัก
  const ingredients = Array.isArray(body.ingredients)
    ? body.ingredients.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 12)
    : []
  const appearance = String(body.appearance || '').trim()
  const refUrl = String(body.reference_image_url || '').trim()
  // R226: รูปประกอบหลายใบ (≤5) + บัญชีเมนูที่อนุญาต — กันซ้ำ/ตัดว่าง · fallback รูปเดียวเดิมถ้า array ว่าง
  const refUrls: string[] = []
  for (const u of [...(Array.isArray(body.reference_image_urls) ? body.reference_image_urls : []), ...(refUrl ? [refUrl] : [])]) {
    const t = typeof u === 'string' ? u.trim() : ''
    if (t && !refUrls.includes(t)) refUrls.push(t)
  }
  const allowedMenuNames = Array.isArray(body.allowed_menu_names)
    ? [...new Set(body.allowed_menu_names.filter((n): n is string => typeof n === 'string' && n.trim().length > 0).map((n) => n.trim()))].slice(0, 60)
    : []
  // R143: reference_mode — auto = ingredients เมื่อมี package (ใช้วัตถุดิบจากรูปต้นแบบ), มิฉะนั้น style
  const rawRefMode = String(body.reference_mode || 'auto').trim()
  const referenceMode: ReferenceMode = (rawRefMode === 'ingredients' || rawRefMode === 'style') ? rawRefMode : 'auto'
  const effectiveReferenceMode: ReferenceMode = referenceMode === 'auto' ? (packageName ? 'ingredients' : 'style') : referenceMode
  const payloadBits: string[] = []
  if (isFood) {
    const category = String(body.category || '').trim()
    const container = String(body.container_type || '').trim()
    const textures = Array.isArray(body.texture_keywords)
      ? body.texture_keywords.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 6)
      : []
    if (category) payloadBits.push(`หมวดอาหาร: ${category}`)
    // A (Owner 2026-11-29): studio — ถ้าผู้ใช้กำหนดแพกเกจ ให้ "แทน" ค่าภาชนะ auto
    // (เหลือคำสั่งภาชนะ/แพกเกจเดียว ไม่ซ้อนกัน = กันสองแพกเกจ/สองจาน) · เฉพาะ studio
    if (isStudio && packageName) {
      payloadBits.push(`แพกเกจ/ภาชนะ: ${packageName}`)
    } else {
      if (container) payloadBits.push(`ภาชนะ: ${container}`)
      if (packageName) payloadBits.push(`แพกเกจ: ${packageName}`)
    }
    if (size) payloadBits.push(`ขนาดที่บรรจุ: ${size}`)
    if (textures.length) payloadBits.push(`เท็กซ์เจอร์: ${textures.join(', ')}`)
  }
  // R249 (Owner 2026-12-31): ข้อมูลอาหารที่ client ไม่ได้ส่งมาในพรอมป์ แต่ระบบจับคู่ให้
  // (หมวดอาหาร/ภาชนะมาตรฐาน/เท็กซ์เจอร์ จาก buildStudioPayload) → ต่อท้ายพรอมป์จริงทุกเส้น
  // เดิมข้อมูลชุดนี้อยู่ใน ctx ที่ถูกใช้เฉพาะ KIND_PRESETS = ไม่เคยถึงโมเดลเมื่อ client ส่ง custom_prompt
  const autoBits: string[] = []
  if (isFood) {
    const autoCategory = String(body.category || '').trim()
    const autoContainer = String(body.container_type || '').trim()
    const autoTextures = Array.isArray(body.texture_keywords)
      ? body.texture_keywords.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 6)
      : []
    if (autoCategory) autoBits.push(`หมวดอาหาร: ${autoCategory}`)
    if (autoContainer && !(isStudio && packageName)) autoBits.push(`ภาชนะมาตรฐาน: ${autoContainer}`)
    if (autoTextures.length) autoBits.push(`เท็กซ์เจอร์: ${autoTextures.join(', ')}`)
  }
  const enrichedNote = [String(body.note || ''), payloadBits.join(' · ')].filter(Boolean).join(' · ')
  const ctx: PromptCtx = {
    subject: menuName,
    note: enrichedNote,
    menuName,
    category: String(body.category || '').trim(),
    containerType: String(body.container_type || '').trim(),
    textureKeywords: Array.isArray(body.texture_keywords) ? body.texture_keywords.filter((t): t is string => typeof t === 'string') : [],
    packageName,
    size,
    referenceMode: effectiveReferenceMode,
    hasReference: !!refUrl,
    ingredients,
    appearance,
  }
  // B (Owner 2026-11-29): studio — บังคับหนึ่งสินค้า/หนึ่งชุด + ภาพต้นแบบ=สไตล์เท่านั้น (กันสองสินค้า/สองแพกเกจ)
  // R143: reference_mode=ingredients → อ้างอิงวัตถุดิบ ไม่คงภาชนะ/พื้นหลังเดิม (ยังห้ามสินค้าซ้ำ)
  const singleProductRule = isStudio
    ? (effectiveReferenceMode === 'ingredients'
      ? ' · สร้างสินค้าเพียง 1 ชิ้น/1 ชุดในภาพเดียว — ห้ามสินค้าซ้ำ/สองแพกเกจ/สองจาน (single serving, no duplicate, no second package) · ภาพอ้างอิงใช้เป็นแหล่งวัตถุดิบอาหารเท่านั้น ไม่ต้องคงสินค้าเดิม'
      : ' · สร้างสินค้าเพียง 1 ชิ้น/1 ชุดในภาพเดียว — ห้ามสินค้าซ้ำ/สองแพกเกจ/สองจาน (single serving, no duplicate, no second package) · ภาพอ้างอิงใช้เป็นต้นแบบสไตล์/มุมกล้องเท่านั้น ไม่ต้องคงสินค้าเดิม')
    : ''
  // R184: custom_prompt (client ประกอบ prompt สั้นส่งตรง — พรีวิว=ของจริง) ชนะ preset เสมอ
  //   system rules ของ path นี้ = กฎขั้นต่ำเท่านั้น (โลโก้ + หนึ่งสินค้าสำหรับ studio) ไม่ใช้ Geometry Lock
  const customPrompt = String(body.custom_prompt || '').trim()
  // R226: บัญชีเมนูเข้า preset fallback ด้วย (path ที่ไม่ส่ง custom_prompt) — เฉพาะ non-studio ที่ไม่ใช่ภาพสินค้าเดี่ยว
  const allowedLineEf = (!isStudio && allowedMenuNames.length)
    ? ` · บัญชีเมนูที่อนุญาตให้ปรากฏในภาพ (เลือกจากเมนูจริงของร้านเท่านั้น): ${allowedMenuNames.join(', ')} — ภาพประกอบหลายเมนูได้เฉพาะจากบัญชีนี้ ห้ามแต่งเมนู/จานอื่นที่ไม่อยู่ในบัญชี`
    : ''
  // R249 (Owner 2026-12-31 — "ภาพไม่ตรงคำสั่ง/รายละเอียด"): กฎของ kind ต้องใช้ "เสมอ"
  // เดิม systemRules ผูกกับ custom_prompt → client ส่ง custom_prompt ทุกครั้ง จึงข้าม STUDIO_SYSTEM_RULES
  // (Geometry Lock/พื้นขาว/45°/100mm) และกฎข้อความการตลาดไปทั้งหมด = กฎที่ออกแบบไว้ไม่เคยถึงโมเดล
  // R250: งานการตลาด = LOGO · POSTER · TEXT (+ MENU_LOCK เฉพาะเมื่อมีบัญชีเมนู/รูปแนบ — mirror client
  // systemRulesForKind(kind, refMode, hasMenuAccount) ทุกตัวอักษร; เดิม MENU_LOCK ติดตลอด = กฎลอย + วาดอาหารเปล่า)
  const systemRules = isStudio
    ? `${STUDIO_SYSTEM_RULES} · ${singleProductRule} · ${MENU_LOCK_RULE}`
    : isFood
      ? `${LOGO_RULE} · ${FOOD_PHOTO_RULE} · ${MENU_LOCK_RULE}`
      : `${LOGO_RULE} · ${MARKETING_POSTER_RULE} · ${MARKETING_TEXT_RULE}${allowedMenuNames.length ? ' · ' + MENU_LOCK_RULE : ''}`
  // R249: ต่อข้อมูลอาหารที่ระบบจับคู่ให้ (autoBits) เข้าพรอมป์จริงทุกเส้น + เพดาน 8000 ตัดที่ขอบบรรทัด
  const autoLine = autoBits.length ? ` · ข้อมูลอาหารจากระบบ (ใช้เป็นแนวทาง): ${autoBits.join(' · ')}` : ''
  const basePrompt = customPrompt
    ? capPrompt(customPrompt, 8000)
    : KIND_PRESETS[kind](ctx) + allowedLineEf + ' — ' + STYLE_MODIFIERS[style]
  const userPrompt = basePrompt + autoLine
  // R184: สัดส่วนภาพจาก client (fallback เดิม 1024x1024 เมื่อ provider ไม่รับ)
  const ASPECT_SIZES: Record<string, string> = { '1:1': '1024x1024', '4:5': '1024x1280', '4:3': '1344x1024', '9:16': '768x1344' }
  const reqSize = ASPECT_SIZES[String(body.aspect || '').trim()] || '1024x1024'
  // R39 (Owner): "เอาภาพที่ชี้มาทำร่วมเจนด้วย" — ส่งภาพอ้างอิงเป็น part ที่ 2 ของ message
  // (โมเดลที่รับ image input จะใช้เป็นต้นแบบ · ตัวที่ไม่รับ = HTTP error → วน pass ถัดไปแบบไม่แนบภาพ)

  // 1) สร้างภาพผ่าน OpenRouter — R41: 2 ทางต่อโมเดล
  //   (A) /api/v1/images/generations (ทุกโมเดล image ในทะเบียนมี endpoint นี้) — text-only pass
  //   (B) chat/completions (fallback + ทางเดียวตอนแนบภาพอ้างอิง)
  //   parse รวมทุกรูปทรง response ที่พบ (data[].b64_json/url · message.images[] · content parts · source base64)
  let dataUrl = ''
  let usedModel = ''
  let usedPass = '' // R188: pass ที่สำเร็จจริง (with-ref = โมเดลรับรูปอ้างอิงไปใช้)
  const attempts: string[] = []
  // R226: หลายรูปก่อน (with-refs) → รูปเดียวเดิม (with-ref) → text-only · used_reference นับทั้งสองแบบแรก
  // R227: โหลด+แปลงรูปอ้างอิงก่อนวนโมเดล (PNG โปร่งใส -> JPEG พื้นขาว ย่อ <=1024) — ใช้ทั้ง edit/chat path
  const refPrepared: Array<{ url: string; bytes: Uint8Array; mime: string; note: string; dataUrl: string }> = []
  for (const u of refUrls.slice(0, 5)) {
    try {
      const fr = await fetch(u)
      if (!fr.ok) continue
      const raw = new Uint8Array(await fr.arrayBuffer())
      const mime0 = fr.headers.get('content-type') || (u.includes('.png') || u.includes('.PNG') ? 'image/png' : u.includes('.webp') ? 'image/webp' : 'image/jpeg')
      const conv = await convertRefToJpegWhite(raw, mime0)
      // R248: เข้ารหัส base64 ในวง try ต่อใบ — รูปใบที่เข้ารหัสไม่ได้ (ใหญ่/พัง) ถูกข้ามไป
      // ไม่ลากทั้ง request ไปตก outer catch = ERR_UNCAUGHT (รูปใบอื่นยังใช้ต่อได้)
      refPrepared.push({ url: u, bytes: conv.bytes, mime: conv.mime, note: conv.note, dataUrl: `data:${conv.mime};base64,${bytesToBase64(conv.bytes)}` })
    } catch { /* รูปใบนี้พัง = ข้ามใบนี้ (ใบอื่นยังใช้ต่อได้) */ }
  }
  const refDataUrls = refPrepared.map((r) => r.dataUrl)
  const passes: Array<'with-refs' | 'with-ref' | 'text-only'> = refPrepared.length > 1
    ? ['with-refs', 'with-ref', 'text-only']
    : refPrepared.length === 1 ? ['with-ref', 'text-only'] : ['text-only']
  const pickImage = (j: unknown): string => {
    const o = j as Record<string, unknown> | null
    const d0 = Array.isArray(o?.data) ? ((o.data as Array<Record<string, string>>)[0] || null) : null
    if (d0) {
      if (d0.b64_json) return `data:image/png;base64,${d0.b64_json}`
      if (d0.url) return d0.url
      if (d0.image_url) return d0.image_url
    }
    const msg = (o?.choices as Array<Record<string, unknown>> | undefined)?.[0]?.message as Record<string, unknown> | undefined
    if (msg) {
      const imgs = Array.isArray(msg.images) ? (msg.images as Array<Record<string, string>>) : []
      for (const im of imgs) {
        const u = im?.image?.url || im?.image_url?.url || (typeof im?.image_url === 'string' ? im.image_url : '') || im?.url
        if (u) return u
      }
      const parts = Array.isArray(msg.content) ? (msg.content as Array<Record<string, unknown>>) : []
      for (const part of parts) {
        if (part?.type === 'image_url' && (part.image_url as { url?: string })?.url) return (part.image_url as { url: string }).url
        if (part?.type === 'image') {
          const src = part.source as { data?: string; media_type?: string } | undefined
          if (src?.data) return `data:${src.media_type || 'image/png'};base64,${src.data}`
          if (typeof part.image_url === 'string') return part.image_url
        }
        if (typeof part?.text === 'string') {
          const m = /data:image\/[^;]+;base64,[A-Za-z0-9+/=]+/.exec(part.text)
          if (m) return m[0]
        }
      }
      if (typeof msg.content === 'string') {
        const m = /data:image\/[^;]+;base64,[A-Za-z0-9+/=]+/.exec(msg.content)
        if (m) return m[0]
      }
    }
    return ''
  }
  try {
    outer: for (const pass of passes) {
      // R227: (A0) Images edit — ทางที่โมเดลภาพรับรูปอ้างอิงจริง (Qwen/Seedream edit) ก่อน chat path
      if (pass !== 'text-only' && refPrepared.length) {
        for (const model of IMAGE_MODEL_CANDIDATES) {
          try {
            const refsForEdit = pass === 'with-refs' ? refDataUrls : refDataUrls.slice(0, 1)
            const er = await fetch('https://openrouter.ai/api/v1/images', {
              method: 'POST',
              headers: { Authorization: `Bearer ${OPENROUTER_KEY}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ model, prompt: `${systemRules} · ${userPrompt}`, input_references: refsForEdit, response_format: 'url', ...(refsForEdit.length ? {} : {}) }),
            })
            const ej = await er.json().catch(() => null)
            const eu = er.ok ? pickImage(ej) : ''
            if (eu) { dataUrl = eu; usedModel = `${model} [images-edit]`; usedPass = pass; break outer }
            const emsg = ((ej as { error?: { message?: string } } | null)?.error?.message) || ''
            attempts.push(`${model}:edit${er.status}${emsg ? ' ' + String(emsg).slice(0, 70) : ''}`)
          } catch { attempts.push(`${model}:edit_exception`) }
        }
        if (dataUrl) break outer
      }
      for (const model of IMAGE_MODEL_CANDIDATES) {
        // (A) images API — text-only เท่านั้น (ภาพอ้างอิง = chat path ที่ model รับ input image)
        if (pass === 'text-only') {
          try {
            // IMG-1 (Owner 2026-11-03 "ทุกภาพที่ระบบเอามาใช้ = ลดขนาดอัตโนมัติ"): ขอลดตั้งแต่ต้นทาง
            // size=1024x1024 (พอเหมาะกับเว็บ) — ถ้า provider ไม่รับ parameter (400/422)
            // = retry โดยไม่ส่ง size → พฤติกรรมเดิมเป๊ะ ไม่มีทางแย่กว่าเดิม
            const callImages = async (body: Record<string, unknown>) => {
              const r = await fetch('https://openrouter.ai/api/v1/images/generations', {
                method: 'POST',
                headers: { Authorization: `Bearer ${OPENROUTER_KEY}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
              })
              const j = await r.json().catch(() => null)
              return { r, j }
            }
            let { r: ir, j: ij } = await callImages({ model, prompt: `${systemRules} · ${userPrompt}`, n: 1, size: reqSize })
            if (!ir.ok && (ir.status === 400 || ir.status === 422)) {
              attempts.push(`${model}:size_param_unsupported${ir.status}`)
              ;({ r: ir, j: ij } = await callImages({ model, prompt: `${systemRules} · ${userPrompt}`, n: 1 }))
            }
            const iu = ir.ok ? pickImage(ij) : ''
            if (iu) { dataUrl = iu; usedModel = `${model} [images-api]`; usedPass = pass; break outer }
            const imsg = ((ij as { error?: { message?: string } } | null)?.error?.message) || ''
            attempts.push(`${model}:images${ir.status}${imsg ? ' ' + String(imsg).slice(0, 70) : ''}`)
          } catch { attempts.push(`${model}:images_exception`) }
        }
        // (B) chat completions — ส่ง system prompt (กฎเหล็ก) แยก role ชัดเจน
        // R226: with-refs = แนบทุกใบที่จิ้ม · with-ref = รูปเดียวเดิม (fallback เมื่อโมเดลรับหลายรูปไม่ไหว)
        // R227: ใช้รูปที่แปลงแล้ว (JPEG พื้นขาว data URL) แทน URL PNG โปร่งใสตรง ๆ — กันโมเดลปฏิเสธ alpha/ขนาด
        const content = pass === 'with-refs'
          ? [{ type: 'text', text: userPrompt }, ...refDataUrls.map((u) => ({ type: 'image_url', image_url: { url: u } }))]
          : pass === 'with-ref'
            ? [{ type: 'text', text: userPrompt }, { type: 'image_url', image_url: { url: refDataUrls[0] || refUrl } }]
            : userPrompt
        if (pass !== 'text-only' && refPrepared.length) attempts.push(`refs:${refPrepared.map((r) => r.note).join(',')}`)
        const res = await fetch(OPENROUTER_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${OPENROUTER_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            modalities: ['image', 'text'],
            messages: [{ role: 'system', content: systemRules }, { role: 'user', content }],
          }),
        })
        const j = await res.json().catch(() => null)
        const u = res.ok ? pickImage(j) : ''
        if (u) { dataUrl = u; usedModel = model; usedPass = pass; break outer }
        const msgErr = ((j as { error?: { message?: string } } | null)?.error?.message) || ''
        attempts.push(`${model}:chat${res.status}${msgErr ? ' ' + String(msgErr).slice(0, 70) : ''}${res.ok ? ' no_image' : ''}`)
      }
    }
    if (!dataUrl) return json({ error: 'ERR_IMAGE_GEN_FAILED', detail: attempts.join(' · ') || 'no model succeeded', attempts }, 502)
  } catch (e) {
    return json({ error: 'ERR_IMAGE_GEN_FAILED', detail: String(e instanceof Error ? e.message : e).slice(0, 200), attempts }, 502)
  }

  // 2) อัปโหลดเข้า site_assets (public) — ได้ URL จริงไปใช้ต่อทันที
  const isDataUrl = dataUrl.startsWith('data:')
  const mime = isDataUrl ? (dataUrl.match(/^data:([^;]+);/)?.[1] || 'image/png') : 'image/png'
  // R40 (Owner: "ให้ไปอยู่ในอัลบั้มเดียวกันแยกโฟลเดอร์") — เดิม site-assets/marketing = เห็นที่อื่นยาก
  // → bmb-images/ai-generated/ = อัลบั้มเดียวกับภาพแคตตาลอก/browse แยกโฟลเดอร์ชัดเจน (list ได้จาก UI)
  // R55 (Owner): "แยกภาพที่เจนออกมาเป็นคนละอัลบั้มตามหมวดหมู่ที่ให้เจน"
  // → ai-generated/<kind>/ (menu | promo | festival | studio) — อัลบั้มแยกตามหมวดตามคำสั่ง
  const safeKind = KIND_PRESETS[kind] ? kind : 'menu'
  try {
    let bytes: Uint8Array
    if (isDataUrl) {
      bytes = Uint8Array.from(atob(dataUrl.split(',')[1] || ''), (c) => c.charCodeAt(0))
    } else {
      bytes = new Uint8Array(await (await fetch(dataUrl)).arrayBuffer())
    }
    // IMG: ลบพื้นหลัง (Segmentation) เฉพาะภาพเมนู (studio) ผ่าน BEN2 — ไม่พร้อม/พัง = fallback แอดมินตัดเอง
    let uploadBytes = bytes
    let uploadMime = mime
    let bgRemoved = false
    let fallback = ''
    if (kind === 'studio') {
      const cut = await removeBackgroundBEN2(bytes, mime)
      if (cut) {
        uploadBytes = cut.bytes
        uploadMime = cut.mime
        bgRemoved = true
      } else {
        fallback = 'manual'
      }
    }
    const ext = uploadMime.includes('jpeg') ? 'jpg' : uploadMime.includes('webp') ? 'webp' : 'png'
    const objectPath = `ai-generated/${safeKind}/gen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.${ext}`
    const up = await fetch(`${SB_URL}/storage/v1/object/bmb-images/${objectPath}`, {
      method: 'POST',
      headers: {
        apikey: SERVICE,
        Authorization: `Bearer ${SERVICE}`,
        'Content-Type': uploadMime,
        'x-upsert': 'true',
      },
      body: uploadBytes,
    })
    if (!up.ok) return json({ error: 'ERR_IMAGE_UPLOAD_FAILED', detail: `HTTP ${up.status}` }, 502)

    const publicUrl = `${SB_URL}/storage/v1/object/public/bmb-images/${objectPath}`
    return json({ ok: true, url: publicUrl, kind, style, prompt: userPrompt, system_rules: systemRules, used_reference: (usedPass === 'with-ref' || usedPass === 'with-refs') && refPrepared.length > 0, ref_prepared: refPrepared.map((r) => r.note), model: usedModel, attempts, folder: `ai-generated/${safeKind}`, bg_removed: bgRemoved, fallback })
  } catch (e) {
    return json({ error: 'ERR_IMAGE_UPLOAD_FAILED', detail: String(e instanceof Error ? e.message : e).slice(0, 200) }, 502)
  }
  } catch (e) {
    // R40: error ทุกกรณีต้องเป็น JSON ที่ client อ่านได้ — เดิม crash = body ว่าง → Owner เห็นแค่ "non-2xx" ไม่รู้เหตุ
    return json({ error: 'ERR_UNCAUGHT', detail: String(e instanceof Error ? e.message : e).slice(0, 300) }, 500)
  }
})