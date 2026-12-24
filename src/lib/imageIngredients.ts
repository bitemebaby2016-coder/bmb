// ============================================
// Bite Me Baby — R144: สกัดวัตถุดิบจากรูปต้นแบบ (reference ingredient extraction)
// ============================================
// ก่อนเจนภาพเมนู: อ่าน "รูปอ้างอิงที่แนบ" ด้วย vision model (ผ่าน ai-proxy task=image_ingredients)
// แล้วสกัดวัตถุดิบจริง + ลักษณะจาน → ส่งเข้า image-gen เป็นข้อมูลหลัก
// - ใช้ร่วมกันทั้ง /admin/marketing (AdminMarketing) และ /admin/marketing-promotions (ContentTab)
// - fail-closed: error/timeout/parse ไม่ผ่าน → {ok:false} (หน้าคงค่าเดิม / ใช้ reference แบบ style)
// - ห้ามแต่งวัตถุดิบที่ไม่เห็นในภาพ (prompt ฝั่ง ai-proxy บังคับแล้ว)
// ============================================

import { supabase } from '@/lib/supabase'
import { urlToBase64 } from '@/lib/marketingPostText'

export interface ReferenceIngredients {
  ok: boolean
  ingredients: string[]
  appearance: string
  reason?: string
}

/**
 * R145: ควร auto-extract วัตถุดิบจากรูปต้นแบบไหม (pure — ใช้จริงใน useReferenceIngredients)
 * R225: ขยายให้ promo/festival/เว็บ (เดิมตัดทิ้ง → โมเดลแต่งอาหารเอง) — ทุก kind ที่มีรูปอ้างอิง
 * ยกเว้นโหมด style (ตั้งใจไม่คงสินค้าเดิม) จึงใช้วัตถุดิบล็อกเมนูได้อย่างเดียว
 */
export function shouldAutoExtract(kind: string, refMode: string, imageUrl?: string): boolean {
  void kind
  if (refMode === 'style') return false
  return typeof imageUrl === 'string' && imageUrl.trim().length > 0
}

/** ดึง content จาก ai-proxy response (data.choices[0].message.content) — string หรือ array parts */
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

/** parse JSON {ingredients[],appearance} แบบ tolerant (ตัด ```json ครอบ) — fail-closed ถ้าไม่ผ่าน */
export function parseIngredientsContent(content: string): { ingredients: string[]; appearance: string } | null {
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
  const o = obj as { ingredients?: unknown; appearance?: unknown }
  const ingredients = Array.isArray(o?.ingredients)
    ? o.ingredients
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim())
        .slice(0, 12)
    : []
  const appearance = typeof o?.appearance === 'string' ? o.appearance.trim() : ''
  if (ingredients.length === 0 && !appearance) return null
  return { ingredients, appearance }
}

/**
 * สกัดวัตถุดิบ/ลักษณะจานจากรูปอ้างอิง ผ่าน ai-proxy (task=image_ingredients).
 * คืน {ok:true,ingredients,appearance} หรือ {ok:false,reason} (fail-closed).
 */
export async function extractReferenceIngredients(opts: { imageUrl: string; menuName?: string }): Promise<ReferenceIngredients> {
  const imageUrl = (opts.imageUrl || '').trim()
  if (!imageUrl) return { ok: false, ingredients: [], appearance: '', reason: 'no_image' }
  const menuName = (opts.menuName || '').trim()

  const b64 = await urlToBase64(imageUrl)
  if (!b64) return { ok: false, ingredients: [], appearance: '', reason: 'image_fetch_failed' }

  let data: unknown
  try {
    const res = await supabase.functions.invoke('ai-proxy', {
      body: {
        task: 'image_ingredients',
        context: menuName ? `ชื่อเมนูอ้างอิง: ${menuName}` : '',
        imageBase64: b64.base64,
        mimeType: b64.mimeType,
      },
    })
    if (res.error) return { ok: false, ingredients: [], appearance: '', reason: 'invoke_failed' }
    data = res.data
  } catch {
    return { ok: false, ingredients: [], appearance: '', reason: 'invoke_failed' }
  }

  const parsed = parseIngredientsContent(extractContent(data))
  if (!parsed) return { ok: false, ingredients: [], appearance: '', reason: 'parse_failed' }
  return { ok: true, ingredients: parsed.ingredients, appearance: parsed.appearance }
}