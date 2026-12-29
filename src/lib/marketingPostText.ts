// ============================================
// Bite Me Baby — R141: AI เจนข้อความโพสต์การตลาด (Studio)
// ============================================
// อ่าน "รูปที่แนบ/เลือก + ชื่อเมนู + รายละเอียด + ข้อมูลเมนูในระบบ" แล้วเจน
// หัวข้อ + เนื้อหาโพสต์ขาย + CTA + แฮชแท็ก มาเติมในฟอร์ม (แก้ต่อได้) ก่อนกด "สร้างโพสต์" เดิม
// ใช้ร่วมกันทั้ง /admin/marketing (AdminMarketing) · R246: ContentTab ถูกยุบ · R247: เพิ่ม guard ราคาจริง `pricesAreReal`
//
// - ไฟล์นี้คือแหล่งเดียวของตรรกะเจนข้อความ (shared) — ทั้งสองหน้าเรียก `generateMarketingPostText`
// - ภาพ: เลือกรูปแรก (ถ้ามี /ai-generated/ ให้รูปนั้นก่อน) → ดึงเป็น base64 (บีดถ้าใหญ่)
// - ส่งผ่าน ai-proxy (task=marketing_post_draft, server-side model policy) — client ไม่มีสิทธิ์เลือกโมเดล
// - fail-closed: ถ้า error/timeout/parse ไม่ผ่าน → คืน {ok:false} (หน้าคงค่าเดิม ให้ผู้ใช้พิมพ์เอง)
// - ห้ามแต่งราคา/สต็อก/URL ฝั่ง prompt ที่ ai-proxy (ระบบแนบลิงก์/QR เอง)
// ============================================

import { supabase } from '@/lib/supabase'
import { compressToWebLimits, POST_IMAGE_MAX_SIDE, POST_IMAGE_MAX_BYTES } from '@/lib/bmbAdminApi_media'

export interface MarketingPostTextResult {
  ok: boolean
  title?: string
  body?: string
  tags?: string[]
  reason?: string
}

/** ข้อมูลเมนูขั้นต่ำที่ต้องใช้ grounding (ราคา/สต็อกมาจากระบบจริง — ห้ามให้ AI แต่ง) */
export interface MenuContextItem {
  name: string
  price?: number | null
  is_available?: boolean | null
}

const AI_GENERATED_MARKER = '/ai-generated/'

/** R44/R141: ถ้ามี /ai-generated/ ให้เลือกรูปนั้นก่อน (ภาพเมนูที่เจน/ตัดพื้นหลัง) */
export function isGenImage(url: string): boolean {
  return typeof url === 'string' && url.includes(AI_GENERATED_MARKER)
}

/** เลือกรูปเดียวสำหรับอ่านข้อความโพสต์ — รูปเจนก่อน แล้วค่อยให้แรกสุด */
export function pickPostDraftImage(images: string[]): string {
  const list = Array.isArray(images)
    ? images.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    : []
  if (list.length === 0) return ''
  const gen = list.find(isGenImage)
  return gen || list[0]
}

/** สร้าง menuContext (grounding) จากแคตตาลอกจริง — ชื่อ + ราคา + สถานะขายได้/หมด */
export function buildMenuContextFromCatalog(items: MenuContextItem[]): string {
  const lines = (Array.isArray(items) ? items : [])
    .filter((p) => p && typeof p.name === 'string' && p.name.trim())
    .slice(0, 40)
    .map((p) => {
      const price = p.price != null && Number.isFinite(Number(p.price)) ? ` ฿${Number(p.price).toFixed(0)}` : ''
      const stock = p.is_available === false ? ' (หมด)' : p.is_available === true ? ' (ขายได้)' : ''
      return `${p.name.trim()}${price}${stock}`
    })
  return lines.join('\n')
}

/** fetch รูป → File → (บีดถ้าใหญ่) → base64 สำหรับส่ง vision */
export async function urlToBase64(url: string): Promise<{ base64: string; mimeType: string } | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    const type = (blob.type || 'image/jpeg').toLowerCase()
    if (!type.startsWith('image/')) return null
    const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg'
    let file = new File([blob], `post-draft.${ext}`, { type, lastModified: Date.now() })
    if (file.size > POST_IMAGE_MAX_BYTES) {
      file = await compressToWebLimits(file, POST_IMAGE_MAX_SIDE, POST_IMAGE_MAX_BYTES)
    }
    const bytes = new Uint8Array(await file.arrayBuffer())
    let bin = ''
    const chunk = 0x8000
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)))
    }
    return { base64: btoa(bin), mimeType: file.type || type }
  } catch {
    return null
  }
}

/** ดึง content จาก ai-proxy response (data.choices[0].message.content) — รองรับ string หรือ array parts */
function extractContent(data: unknown): string {
  const d = data as {
    data?: { choices?: Array<{ message?: { content?: unknown } }> }
    choices?: Array<{ message?: { content?: unknown } }>
  } | null
  const choices = d?.data?.choices ?? d?.choices
  const raw = choices?.[0]?.message?.content
  if (typeof raw === 'string') return raw
  if (Array.isArray(raw)) {
    return raw
      .map((part) => {
        if (typeof part === 'string') return part
        const t = (part as { text?: unknown })?.text
        return typeof t === 'string' ? t : ''
      })
      .join('')
  }
  return ''
}

/** parse JSON {title,body,tags[]} แบบ tolerant (ตัด ```json ครอบ) — fail-closed ถ้าไม่ผ่าน */
export function parsePostDraftContent(content: string): { title: string; body: string; tags: string[] } | null {
  if (!content || !content.trim()) return null
  let text = content.trim()
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) text = fence[1].trim()
  let obj: unknown
  try {
    obj = JSON.parse(text)
  } catch {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start < 0 || end <= start) return null
    try {
      obj = JSON.parse(text.slice(start, end + 1))
    } catch {
      return null
    }
  }
  const o = obj as { title?: unknown; body?: unknown; tags?: unknown }
  const title = typeof o?.title === 'string' ? o.title.trim() : ''
  const body = typeof o?.body === 'string' ? o.body.trim() : ''
  if (!title && !body) return null
  const tags = Array.isArray(o?.tags)
    ? o.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim().replace(/^#+/, ''))
    : []
  return { title, body, tags }
}

/** R32/R247 (Owner): แคปชันที่ AI ขัดให้ ห้ามมี "ราคา" ที่ไม่มีในสินค้าจริง — ถ้ามี = ไม่ใช้ผลจาก AI
 *  (pure — test ได้ · จับทั้ง ฿79 / ฿ 79 / 79 บาท ที่ AI อาจแต่งขึ้น)
 *  R247: ย้ายมาจาก AdminAiStudio (หน้ารุ่นก่อนที่ไม่มี route) เข้ามาที่เส้นทางเจนข้อความจริง */
export function pricesAreReal(polished: string, realPrices: Set<number>): boolean {
  // ไม่มีราคาจริงอ้างอิง = ห้ามมีราคาใด ๆ ใน polished (กัน AI แต่งลอย)
  if (realPrices.size === 0) return !/฿\s?\d+|\d+\s*บาท/.test(polished)
  const baht = polished.match(/฿\s?(\d+)/g) || []
  for (const m of baht) {
    if (!realPrices.has(Number(m.replace(/[^\d]/g, '')))) return false
  }
  const bare = polished.match(/(\d+)\s*บาท/g) || []
  for (const m of bare) {
    if (!realPrices.has(Number(m.replace(/[^\d]/g, '')))) return false
  }
  return true
}

export interface GenerateMarketingPostTextOptions {
  images: string[]
  subject: string
  note: string
  /** menuContext จาก buildMenuContextFromCatalog (grounding ราคา/สต็อก) */
  menuContext?: string
  /** R247: ราคาจริงจากแคตตาล็อก (ส่งเข้ามา = บังคับ guard R32 กับข้อความที่ AI คืน) */
  realPrices?: number[]
}

/**
 * เจนข้อความโพสต์การตลาดจากภาพ + ชื่อเมนู + รายละเอียด ผ่าน ai-proxy (task=marketing_post_draft).
 * คืน {ok:true,title,body,tags} หรือ {ok:false,reason} (fail-closed — หน้าคงค่าเดิม).
 */
export async function generateMarketingPostText(opts: GenerateMarketingPostTextOptions): Promise<MarketingPostTextResult> {
  const subject = (opts.subject || '').trim()
  const note = (opts.note || '').trim()
  const menuContext = (opts.menuContext || '').trim()
  const context = [
    subject ? `ชื่อเมนู/หัวข้อ: ${subject}` : '',
    note ? `รายละเอียด: ${note}` : '',
    menuContext ? `ข้อมูลเมนูในระบบ (ราคา/สต็อกจริง — ห้ามแต่ง):\n${menuContext}` : '',
  ].filter(Boolean).join('\n')

  const imgUrl = pickPostDraftImage(opts.images || [])
  let imagePayload: { imageBase64?: string; mimeType?: string } = {}
  if (imgUrl) {
    const b64 = await urlToBase64(imgUrl)
    if (b64) imagePayload = { imageBase64: b64.base64, mimeType: b64.mimeType }
  }

  let data: unknown
  try {
    const res = await supabase.functions.invoke('ai-proxy', {
      body: { task: 'marketing_post_draft', context, ...imagePayload },
    })
    if (res.error) return { ok: false, reason: 'invoke_failed' }
    data = res.data
  } catch {
    return { ok: false, reason: 'invoke_failed' }
  }

  const parsed = parsePostDraftContent(extractContent(data))
  if (!parsed) return { ok: false, reason: 'parse_failed' }

  // R32/R247: guard ราคาจริง — ข้อความที่ AI คืนต้องไม่มีราคาที่ไม่อยู่ในแคตตาล็อก (fail-closed)
  if (opts.realPrices) {
    const realSet = new Set(opts.realPrices.map((n) => Number(n)).filter((n) => Number.isFinite(n)))
    if (!pricesAreReal(`${parsed.title}\n${parsed.body}`, realSet)) {
      return { ok: false, reason: 'price_mismatch' }
    }
  }
  return { ok: true, title: parsed.title, body: parsed.body, tags: parsed.tags }
}