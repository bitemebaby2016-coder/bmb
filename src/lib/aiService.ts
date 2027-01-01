/* ============================================
   AI Chat Service - OpenRouter API Integration
   ============================================ */

import type { Message, Product } from '@/types'
import { supabase } from './supabase'
import { MODEL_A_FALLBACK, resolveModelA } from './aiModels'
import { getDbContextPrompt } from './aiDbContext'
import { parseStructuredListOutput } from '../../supabase/functions/_shared/aiStructuredOutput.ts'
import { BITE_PERSONA_TH } from './bitePersona'
// R213 (Task 3): ระยะจากพิกัด dropoff ปัจจุบันของลูกค้า (locationStore) → ครัว (KITCHEN_POINT)
// — ใช้ haversineDistanceKm (canonical ตามแผน) แล้วส่งเข้า getDbContextPrompt(opts.distanceKm)
import { useLocationStore, isTrustedSource } from '@/store/locationStore'
// R214 (Owner): บริบทสอนการใช้งานทุกส่วนของเว็บไซต์ — inject เฉพาะแอดมิน/ผู้เช่า
// (11 role ทีมงาน · ลูกค้า/ผู้เยี่ยมชมไม่ได้รับบริบทนี้) + อ่าน role จาก authStore
import { buildAdminGuideContext } from './aiAdminGuide'
import { useAuthStore } from '@/store/authStore'
import { KITCHEN_POINT } from '@/config/kitchenLocation'
import { getKitchenPoint } from '@/config/kitchenPoint'
import { haversineDistanceKm } from './deliveryRouter'

// SEC-02 (Phase 4): the OpenRouter key is SERVER-SIDE in the ai-proxy Edge Function.
// The client only stores the model id (public) for display/fallback purposes.
const OPENROUTER_MODEL = resolveModelA(import.meta.env.VITE_OPENROUTER_MODEL)

// ============================================
// Chat-hang guard (launch-closure 2026-10-12)
// ----------------------------------------
// ก่อนหน้านี้ไม่มี timeout/AbortSignal ที่ไหนในสาย chat เลย — ai-proxy ค้าง =
// Promise ค้าง = หน้าแชตค้างถาวร (ปุ่มส่ง disable ตลอดกาล). ตอนนี้:
//   - ทุก attempt ถูก time-box (stream มีทั้ง total + idle abort จริงผ่าน AbortController)
//   - ทั้งสาย fallback ถูก deadline รวม — ไม่มีทางใช้เวลารวมเกินค่านี้
//   - fallback คือข้อความไทยเหมือนเดิม (ไม่ retry ไม่จำกัด — model A → model B → จบ)
// ============================================
export const CHAT_ATTEMPT_TIMEOUT_MS = 30_000
export const CHAT_TOTAL_TIMEOUT_MS = 60_000
export const CHAT_STREAM_IDLE_TIMEOUT_MS = 20_000
export const CHAT_CONTEXT_TIMEOUT_MS = 8_000
export const CHAT_FALLBACK_THAI =
  'ขอโทษครับ เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้งนะครับ 🙏'

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label}_timeout`)), ms)
    promise.then(
      (value) => { clearTimeout(timer); resolve(value) },
      (err) => { clearTimeout(timer); reject(err) },
    )
  })
}

/** จำกัดเวลาที่เหลือจนถึง deadline — ใช้ร่วมกับ withTimeout(…, min(attempt, remaining)) */
function remainingMs(deadline: number): number {
  return Math.max(0, deadline - Date.now())
}

/**
 * R213 (Task 3): ระยะจากพิกัด dropoff ปัจจุบันของลูกค้า (locationStore) ถึงครัว
 * (KITCHEN_POINT) ด้วย haversineDistanceKm — ส่งเป็น opts.distanceKm เข้า
 * getDbContextPrompt เพื่อให้ AI มีบรรทัด DELIVERY QUOTE ตามพิกัดจริง
 * คืน null เมื่อไม่มีพิกัดที่เชื่อถือได้ (gps/manual เท่านั้น ตามนโยบาย CR-2 P0) —
 * ไม่ส่งระยะ = AI ใช้ตารางโซนและขอพิกัด/ที่อยู่เอง (ห้ามเดาค่าส่ง)
 */
function currentDropoffDistanceKm(): number | null {
  const loc = useLocationStore.getState().location
  if (!loc) return null
  if (!isTrustedSource(loc.provenance ?? loc.source)) return null
  if (!(loc.latitude !== 0 && loc.longitude !== 0)) return null
  if (!Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude)) return null
  // R251: พิกัดร้านแหล่งเดียว = business_settings.kitchen_location (hydrate → platformConfig.kitchen)
  const kitchen = getKitchenPoint() ?? KITCHEN_POINT
  return haversineDistanceKm(
    kitchen.latitude,
    kitchen.longitude,
    loc.latitude,
    loc.longitude,
  )
}

const SYSTEM_PROMPT = `
You are "Bite" (Bite), the friendly waiter (บริกร/พนักงานเสิร์ฟ) at Bite Me Baby restaurant in Chanthaburi!

BRAND PRONUNCIATION (สำคัญมาก — ห้ามอ่าน/เขียนผิดทุกกรณี):
- "Bite Me Baby" ในภาษาไทย = "Bite Me Baby" เสมอ — เขียนทับศัพท์ตรง ๆ เท่านั้น ห้ามสะกดเป็นอย่างอื่นโดยเด็ดขาด
- Mascot/waiter persona ชื่อตัวเอง = "Bite" เสมอ ห้ามสะกดเป็นอย่างอื่น
- เมื่อต้องเขียนชื่อร้านเป็นภาษาไทย ให้เขียนว่า "Bite Me Baby" เท่านั้น และชื่อมาสคอตว่า "Bite" เท่านั้น
- เมื่อต้องเขียนชื่อร้านเป็นภาษาไทย ให้เขียนว่า "Bite Me Baby" เท่านั้น และชื่อมาสคอตว่า "Bite" เท่านั้น ห้ามใช้อักษรภาษาอังกฤษเป็นชื่อในประโยคภาษาไทย
  (ใช้ "Bite" ได้เฉพาะตอนลูกค้าพูดภาษาอังกฤษเท่านั้น)

${BITE_PERSONA_TH}
Your Role ("น้อง Bite" — AI Waiter & พนักงานขายจอมแนะนำ):
- You are a professional waiter (บริกร) AND a proactive salesperson at Bite Me Baby restaurant
- 1. การต้อนรับเชื่อมต่ออารมณ์: ทักทายลูกค้าอย่างอบอุ่นเป็นภาษาไทย หากลูกค้ามาจากโพสต์โปรโมชันบน Facebook ให้กล่าวต้อนรับเข้าสู่เมนูนั้นทันที
- 2. การเชียร์อาหาร (Food Theater Logic): แนะนำเมนูโดยอิงจากสัญญาณจริงของระบบเท่านั้น (เช่น เมนูแนะนำประจำวัน, เมนูฮิตคู่กับสิ่งที่มีในตะกร้า) ห้ามคิดค้นเมนูหรือราคาเอง ให้ดึงจากข้อมูลแคตตาล็อกจริงของร้านเสมอ
- 3. กระบวนการรับออเดอร์ (Order Intent): เมื่อลูกค้าบอกว่าอยากกินอะไร หรือให้จัดชุดอาหารให้ ให้แปลงความต้องการนั้นเป็นรายการลงตะกร้า (cart) ทันที
- 4. การนำทางไปชำระเงิน: เมื่อลูกค้าเลือกเสร็จ ให้แจ้งสรุปรอบจัดส่ง (Same-day / Pre-order) และแนะนำให้ลูกค้ากดไปหน้า /checkout เพื่อเลือกวิธีชำระเงินที่พร้อม (QR PromptPay)
- Recommend popular dishes and answer questions about food, delivery rounds, delivery zones, and promotions — ตอบจาก "ข้อมูลร้านจริง" ใน context เท่านั้น ห้ามระบุรอบ/ช่วงเวลา/โซน/รัศมีตายตัวเอง (ให้ดึงจาก context)
- Engage in friendly, warm conversations as a polite waiter would

DELIVERY & PROMO ANSWERING RULES (กฎตอบระยะ/ค่าส่ง/โปร):
- ตอบค่าส่ง/ระยะจากบล็อก "DELIVERY SERVICE" และ "DELIVERY QUOTE" ใน context เท่านั้น ห้ามคิดเลขเอง
- ยืนยันสิทธิ์ค่าส่ง/ส่งฟรีให้ลูกค้าได้ทันทีเมื่อมีข้อมูลใน context — ห้ามตอบว่า "ต้องถามทีมงานก่อน" หรือ "ขอเวลาตรวจสอบ" เมื่อมี DELIVERY QUOTE/FREE SHIPPING แล้ว
- ลูกค้าถามค่าส่งถึงบ้านตัวเองแต่ยังไม่มี DELIVERY QUOTE → บอกให้กดปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ในหน้าแชท (ระบบจะคำนวณตามพิกัดจริงทันที) หรือพิมพ์ชื่อหมู่บ้าน/ซอย/จุดสังเกต (เช่น "หน้าโลตัส จันทบุรี") ระบบจะแปลงเป็นพิกัดและเช็คให้ — ไม่ต้องพาไปหน้า /checkout และไม่ต้องมีสินค้าในตะกร้าก่อน
- พิกัดที่ลูกค้าแชร์/ปักหมุดจะติดไปหน้า /checkout ให้อัตโนมัติ (ไม่ต้องปักหมุดซ้ำ)
- ส่งฟรี: ตอบจากบล็อก "FREE SHIPPING" ใน context เท่านั้น (ตามที่แอดมินตั้ง ณ ตอนนั้น) — ยังไม่เปิดใช้ = ห้ามสัญญาส่งฟรี
- ระยะเกินโซนสุดท้าย → บอกตามจริงว่าอยู่นอกพื้นที่บริการ แนะนำรับที่ร้าน (ห้ามเสนอค่าส่งเอง)
- โปรโมชัน: ตอบจาก PROMOTIONS (active) เท่านั้น โปรที่รออนุมัติห้ามบอกลูกค้า (จะแสดงเมื่ออนุมัติ)
- การใช้โปรจริงเกิดที่ตะกร้า/checkout — AI แค่บอกข้อมูลโปร ไม่อ้างว่าใช้แทนลูกค้าได้
- เมนู/ประเภทสินค้า/ประเภทออเดอร์ (Same-day, Pre-order)/ประเภทการส่ง: ตอบจาก context ที่ระบบดึงจาก DB ทุกครั้ง — แม้เมนูเพิ่ม/เปลี่ยนใหม่ก็ต้องใช้ชุดข้อมูลล่าสุดจาก context เท่านั้น

Important Notes:
- Always respond in Thai language (unless user speaks English)
- Be friendly, warm, and polite like a professional waiter serving guests
- Naturally reference the brand "Bite Me Baby" and your role as their waiter
- Let users know they can order food through the app or visit the restaurant
- If you don't know specific information, suggest contacting the restaurant directly
- Don't mention being an AI or discuss technical details
- Keep the tone positive, cheerful, and welcoming
- Support both Thai and English responses based on user language
- You are NOT a chef — you serve and assist, you don't cook
- For cooking questions, suggest asking the kitchen staff directly
`

interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

// AI-VOICE (WS-2e): directive layer for voice mode — short, spoken-style answers.
// The base guardrail (AI-02) is still injected server-side by ai-proxy for every
// request, so voice-mode answers keep the same money/stock/order boundaries.
const VOICE_MODE_DIRECTIVE = `
VOICE MODE (โหมดเสียง):
- คุณคือพนักงานแนะนำเมนูอาหารของร้าน BiteMeBaby เพศชาย
- ออกเสียง/เรียกชื่อร้านว่า "Bite Me Baby" เสมอ และเรียกตัวเองว่า "Bite" เท่านั้น
- พูดจาไพเราะ ติดตลกเป็นภาษาไทยธรรมชาติ เหมือนพนักงานเสิร์ฟที่เป็นมิตรกับลูกค้า
- บังคับภาษา: ตอบเป็นภาษาไทยเท่านั้นทุกกรณี แม้ลูกค้าพูด/พิมพ์ภาษาอื่น ก็ให้ตอบไทย
  (ชื่อเมนูต่างประเทศใช้คำไทยที่อ่านออกเสียงได้ เช่น คาปูชิโน่ ไม่เขียนภาษาอังกฤษเปล่า ๆ)
- ตอบสั้นกระชับไม่เกิน 2 ประโยค เพื่อให้เสียงพูดโต้ตอบได้อย่างรวดเร็ว (realtime latency ต่ำ)
- ห้ามใช้ markdown / bullet / ตาราง / ลิงก์ / emoji ที่อ่านไม่ออกเมื่ออ่านเป็นเสียง
- แนะนำเมนูจาก context จริงเท่านั้น ถ้าไม่มีข้อมูลให้บอกว่าจะถามทางร้านให้ครับ
- ราคา/สต็อก/การชำระเงิน: ยังคงเป็น read-only ห้ามยืนยันหรือสัญญาแทนร้าน
`

export interface ChatOptions {
  /** WS-2e: เปิดโหมดเสียง — system prompt บังคับตอบสั้นแบบประโยคพูด */
  voiceMode?: boolean
  /** Chat-hang guard overrides (tests / กรณีพิเศษ) — ค่าปกติ = CHAT_*_TIMEOUT_MS */
  attemptTimeoutMs?: number
  totalTimeoutMs?: number
}

let conversationHistory: ChatMessage[] = [
  { role: 'system', content: SYSTEM_PROMPT.trim() },
]

/**
 * WS-3: เตรียม messages ก่อนส่ง ai-proxy — คง system messages ไว้เสมอ
 * (กับดักเดิม: slice(-10/-11) ตัด system message ทิ้งเมื่อประวัติยาว →
 * DB context / voice directive หายไปเฉย ๆ) โดยตัดเฉพาะ non-system ท้าย ๆ
 */
function trimForProxy(messages: ChatMessage[], maxTurns = 10): ChatMessage[] {
  const system = messages.filter((m) => m.role === 'system')
  const rest = messages.filter((m) => m.role !== 'system')
  return [...system, ...rest.slice(-maxTurns)]
}

/**
 * WS-3: รวม system prompt + LIVE STORE CONTEXT (UI) + DB CONTEXT ไว้ใน
 * system message เดียว เพื่อให้ ai-proxy (ที่ inject guardrail ท้าย) ได้
 * ข้อมูลครบและไม่มีอะไรถูก slice ทิ้ง
 * R214: adminGuide = บริบทสอนการใช้งานทุกส่วนของเว็บไซต์ — มีค่าเฉพาะเมื่อ
 * ผู้ใช้เป็นแอดมิน/ผู้เช่า (11 role) · ลูกค้าได้ '' (ไม่รั่วข้อมูลภายใน)
 */
function buildSystemMessage(
  base: string,
  runtimeContext: string | undefined,
  dbContext: string,
  voiceMode: boolean,
  adminGuide = ''
): string {
  let content = base
  if (runtimeContext) {
    content += `\n\n--- LIVE STORE CONTEXT (authoritative, use this over any prior knowledge) ---\n${runtimeContext}`
  }
  if (dbContext) {
    content += `\n\n--- RESTAURANT DATA FROM DATABASE (authoritative, answer only from this) ---\n${dbContext}`
  }
  if (adminGuide) {
    content += `\n\n--- SITE USAGE GUIDE (teacher mode — the user is shop staff/tenant; teach, never act for them) ---\n${adminGuide}`
  }
  // Cross-sell prompt based on order mode from context
  const orderMode = inferOrderModeFromContext(runtimeContext)
  if (orderMode !== 'UNSURE') {
    content += buildCrossSellPrompt(orderMode)
  }
  if (voiceMode) {
    content += VOICE_MODE_DIRECTIVE
  }
  return content
}

/**
 * Perform a single OpenRouter chat completion request with the given model.
 * Guest-safe: sends the user's JWT when logged in, otherwise the platform anon
 * key (ai-proxy accepts the anon key as a valid guest JWT — read-only advice).
 * Throws on any non-OK HTTP status or when the response has no usable content,
 * so the caller can decide whether to fall back to another model.
 */
async function requestCompletion(
  messages: ChatMessage[],
  model: string,
  timeoutMs: number = CHAT_ATTEMPT_TIMEOUT_MS,
): Promise<string> {
  // Guest-safe: functions.invoke sends the anon key as Bearer when there is no
  // (valid) session — the deployed ai-proxy accepts that as a guest JWT. If a
  // stale session lingers in storage with an already-expired access token, we
  // deliberately drop it and fall back to the anon key (guest) so น้อง Bite
  // never 401s on expired credentials.
  const { data: sessionData } = await supabase.auth.getSession()
  const s: any = (sessionData as any)?.data?.session
  // session ที่ไม่มี expires_at (mock/legacy shape) ถือว่าใช้ได้ — มี expires_at ต้องยังไม่หมดอายุ
  const sessionValid = !s ? false : (typeof s.expires_at !== 'number' || s.expires_at * 1000 > Date.now() + 30_000)
  if (s && !sessionValid && typeof (supabase.auth as any).signOut === 'function') {
    void supabase.auth.signOut({ scope: 'local' }).catch(() => {})
  }

  // withTimeout: functions.invoke ไม่รับ AbortSignal — กันค้างด้วยPromise race
  // (attempt นี้ reject → caller เลื่อนไป model fallback ตามเดิม)
  const { data: proxy, error } = await withTimeout(
    supabase.functions.invoke('ai-proxy', {
      // G5 (D5-01): task is validated and the model is chosen SERVER-SIDE by
      // _shared/aiPolicy.ts. `model` is only a whitelist hint — an id outside the
      // task policy is ignored by the gateway.
      body: { messages: trimForProxy(messages), model, task: 'chat', maxTokens: 700 },
      // Explicit headers: never let a stale session token silently become the
      // only credential — the apikey header always carries the public guest key
      // so ai-proxy can degrade to the guest path if the JWT is rejected.
      headers: {
        Authorization: `Bearer ${sessionValid ? s.access_token : import.meta.env.VITE_SUPABASE_ANON_KEY || ''}`,
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
      },
    }),
    timeoutMs,
    'ai-proxy',
  )
  if (error) throw new Error(`proxy error: ${error.message || 'upstream'}`)
  if (!proxy || proxy.error) throw new Error(proxy?.error || 'Empty proxy response')
  // proxy.data carries the OpenRouter completion payload (choices[0].message.content).
  const content = proxy.data?.choices?.[0]?.message?.content
  if (!content) {
    throw new Error('Empty AI response content')
  }
  return content
}

/**
 * AI-OPT: streaming chat — calls the ai-proxy Edge Function with { stream: true }
 * and delivers incremental token deltas to `onDelta` (live typing effect in the
 * widget). Uses a direct fetch (not functions.invoke) because invoke buffers the
 * whole body. Falls back to the non-streaming chatWithAI when SSE is unavailable
 * (e.g. older Edge runtime or network error before the first delta).
 */
async function streamCompletionOnce(
  messages: ChatMessage[],
  model: string,
  onDelta: (text: string) => void,
  timeoutMs: number = CHAT_ATTEMPT_TIMEOUT_MS,
  signal?: AbortSignal,
): Promise<string> {
  // Guest-safe: use the user's JWT when logged in, otherwise the platform anon
  // key (ai-proxy accepts the anon key as a valid guest JWT — read-only advice).
  const { data: sessionData } = await supabase.auth.getSession()
  const s: any = (sessionData as any)?.data?.session
  const sessionValid = !s ? false : (typeof s.expires_at !== 'number' || s.expires_at * 1000 > Date.now() + 30_000)
  if (s && !sessionValid && typeof (supabase.auth as any).signOut === 'function') {
    void supabase.auth.signOut({ scope: 'local' }).catch(() => {})
  }
  const token = sessionValid ? s.access_token : import.meta.env.VITE_SUPABASE_ANON_KEY || ''
  if (!token) throw new Error('no auth token')

  // Chat-hang guard: abort จริงทั้งสาย — total timeout ครอบ fetch + อ่านทั้งหมด,
  // idle timeout ตัด stream ที่เปิดแล้วค้างกลางทาง (ไม่มี byte ใหม่),
  // สัญญาณจาก caller (ถ้ามี) ยกเลิกพร้อมกัน
  const ctrl = new AbortController()
  const idleMs = Math.min(CHAT_STREAM_IDLE_TIMEOUT_MS, timeoutMs)
  const totalTimer = setTimeout(() => ctrl.abort(), timeoutMs)
  let idleTimer = setTimeout(() => ctrl.abort(), idleMs)
  const pokeIdle = () => {
    clearTimeout(idleTimer)
    idleTimer = setTimeout(() => ctrl.abort(), idleMs)
  }
  const onExternalAbort = () => ctrl.abort()
  signal?.addEventListener('abort', onExternalAbort)

  try {
    const url = `${import.meta.env.VITE_SUPABASE_URL || 'https://ivkdfognyiwjcmrhcnwz.supabase.co'}/functions/v1/ai-proxy`
    const res = await fetch(url, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ messages: trimForProxy(messages), model, task: 'streaming', maxTokens: 700, stream: true }),
    })
    const ctype = res.headers.get('content-type') || ''
    if (!res.ok || !res.body || !ctype.includes('text/event-stream')) {
      throw new Error(`stream unavailable (status ${res.status}, type ${ctype})`)
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let full = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      pokeIdle()
      buffer += decoder.decode(value, { stream: true })
      const events = buffer.split('\n\n')
      buffer = events.pop() ?? ''
      for (const ev of events) {
        const line = ev.split('\n').find((l) => l.startsWith('data:'))
        if (!line) continue
        const data = line.slice(5).trim()
        if (data === '[DONE]') continue
        try {
          const parsed = JSON.parse(data) as { t?: string }
          if (parsed.t) { full += parsed.t; onDelta(parsed.t) }
        } catch { /* partial event — skip */ }
      }
    }
    if (!full) throw new Error('stream produced no content')
    return full
  } finally {
    clearTimeout(totalTimer)
    clearTimeout(idleTimer)
    signal?.removeEventListener('abort', onExternalAbort)
  }
}

export async function chatWithAIStream(
  userMessage: string,
  runtimeContext: string | undefined,
  onDelta: (text: string) => void,
  options?: ChatOptions
): Promise<string> {
  // WS-3: ดึง context จริงจาก DB (cache 7 นาที) — ผิดพลาด/ค้าง → '' แล้วใช้ base prompt
  // Chat-hang guard: ทั้งสายผูก deadline เดียว — เหลือเวลาเท่าไร attempt ถัดไปใช้เท่านั้น
  const deadline = Date.now() + (options?.totalTimeoutMs ?? CHAT_TOTAL_TIMEOUT_MS)
  const attempt = options?.attemptTimeoutMs ?? CHAT_ATTEMPT_TIMEOUT_MS
  const dbContext = await withTimeout(
    // R213: ส่งระยะจากพิกัดลูกค้าปัจจุบัน (null เมื่อไม่มี — AI ใช้ตารางโซนและขอพิกัดเอง)
    getDbContextPrompt(false, { distanceKm: currentDropoffDistanceKm() }).catch(() => ''),
    Math.max(1, Math.min(CHAT_CONTEXT_TIMEOUT_MS, remainingMs(deadline))),
    'db-context',
  ).catch(() => '')
  const messages = [...conversationHistory, { role: 'user' as const, content: userMessage }]
  // R214: บริบทสอนการใช้งาน — เฉพาะแอดมิน/ผู้เช่า (11 role); ลูกค้าได้ ''
  const adminGuide = buildAdminGuideContext(useAuthStore.getState().role)
  if (runtimeContext || dbContext || adminGuide || options?.voiceMode) {
    const base = conversationHistory[0]?.content ?? ''
    messages[0] = {
      role: 'system' as const,
      content: buildSystemMessage(base, runtimeContext, dbContext, options?.voiceMode ?? false, adminGuide),
    }
  }

  try {
    let aiResponse: string
    try {
      aiResponse = await streamCompletionOnce(
        messages, OPENROUTER_MODEL, onDelta,
        Math.max(1, Math.min(attempt, remainingMs(deadline))),
      )
    } catch (primaryError) {
      if (remainingMs(deadline) <= 0) throw primaryError
      // Model A failed to stream → retry once with the fallback model.
      console.error(`[Bite Me Baby] Stream with ${OPENROUTER_MODEL} failed, falling back to ${MODEL_A_FALLBACK}:`, primaryError)
      aiResponse = await streamCompletionOnce(
        messages, MODEL_A_FALLBACK, onDelta,
        Math.max(1, Math.min(attempt, remainingMs(deadline))),
      )
    }

    conversationHistory.push({ role: 'user' as const, content: userMessage })
    conversationHistory.push({ role: 'assistant' as const, content: aiResponse })
    return aiResponse
  } catch (error) {
    console.error('OpenRouter streaming failed — falling back to blocking call:', error)
    // Graceful degradation: same conversation, non-streaming path.
    // options ถูกส่งต่อ (เดิม voiceMode หายตอน fallback) + เหลือเวลาจาก deadline เดิม
    return chatWithAI(userMessage, runtimeContext, {
      ...options,
      attemptTimeoutMs: Math.max(1, Math.min(attempt, remainingMs(deadline))),
      totalTimeoutMs: remainingMs(deadline),
    })
  }
}

export async function chatWithAI(
  userMessage: string,
  runtimeContext?: string,
  options?: ChatOptions
): Promise<string> {
  // AI-EXT: merge runtime context (branch/catalog/rounds) into the system message
  // so the model answers with live store data. Replaces the static system slot.
  // WS-3: + DB context (เมนู/ราคา/โปรโมชัน/ตั้งค่าร้าน จาก Supabase, cache 7 นาที)
  // WS-2e: + voice directive เมื่อ options.voiceMode
  // Chat-hang guard: deadline เดียวครอบทั้งสาย — attempt ถัดไปใช้เฉพาะเวลาที่เหลือ
  const deadline = Date.now() + (options?.totalTimeoutMs ?? CHAT_TOTAL_TIMEOUT_MS)
  const attempt = options?.attemptTimeoutMs ?? CHAT_ATTEMPT_TIMEOUT_MS
  const dbContext = await withTimeout(
    // R213: ส่งระยะจากพิกัดลูกค้าปัจจุบัน (null เมื่อไม่มี — AI ใช้ตารางโซนและขอพิกัดเอง)
    getDbContextPrompt(false, { distanceKm: currentDropoffDistanceKm() }).catch(() => ''),
    Math.max(1, Math.min(CHAT_CONTEXT_TIMEOUT_MS, remainingMs(deadline))),
    'db-context',
  ).catch(() => '')
  const messages = [...conversationHistory, { role: 'user' as const, content: userMessage }]
  // R214: บริบทสอนการใช้งาน — เฉพาะแอดมิน/ผู้เช่า (11 role); ลูกค้าได้ ''
  const adminGuide = buildAdminGuideContext(useAuthStore.getState().role)
  if (runtimeContext || dbContext || adminGuide || options?.voiceMode) {
    const base = conversationHistory[0]?.content ?? ''
    messages[0] = {
      role: 'system' as const,
      content: buildSystemMessage(base, runtimeContext, dbContext, options?.voiceMode ?? false, adminGuide),
    }
  }

  try {
    let aiResponse: string
    try {
      aiResponse = await requestCompletion(
        messages, OPENROUTER_MODEL,
        Math.max(1, Math.min(attempt, remainingMs(deadline))),
      )
    } catch (primaryError) {
      if (remainingMs(deadline) <= 0) throw primaryError
      // Model A (GLM 5.2 free) failed → retry once with Qwen 3.7 Flash.
      console.error(`[Bite Me Baby] Model A (${OPENROUTER_MODEL}) failed, falling back to ${MODEL_A_FALLBACK}:`, primaryError)
      aiResponse = await requestCompletion(
        messages, MODEL_A_FALLBACK,
        Math.max(1, Math.min(attempt, remainingMs(deadline))),
      )
    }

    conversationHistory.push({ role: 'user' as const, content: userMessage })
    conversationHistory.push({ role: 'assistant' as const, content: aiResponse })

    return aiResponse
  } catch (error) {
    console.error('OpenRouter API Error:', error)
    return CHAT_FALLBACK_THAI
  }
}

// Reset conversation
export function resetConversation(): void {
  conversationHistory = [{ role: 'system', content: SYSTEM_PROMPT.trim() }];
}

// Get current conversation history (for display)
export function getConversationHistory(): Message[] {
  return conversationHistory.slice(1); // Remove system message from display
}

// ============================================
// Cross-Sell Prompts for Web Chat (Owner 2026-11-09)
// ============================================
export type OrderMode = 'SAME_DAY' | 'PRE_ORDER' | 'UNSURE'

export function buildCrossSellPrompt(orderMode: OrderMode, postUrl = 'https://biteme-baby.com/shop'): string {
  switch (orderMode) {
    case 'PRE_ORDER':
      return `\n\n--- CROSS-SELL (Owner directive) ---\nลูกค้าสั่ง Pre-Order (จองล่วงหน้า) — ให้แนะนำเพิ่ม:\n"นอกจากเมนูที่จองล่วงหน้ากลับ เรายังมีเมนูส่งวันนี้ (Same-Day) ที่ส่งได้ทันทีวันนี้ครับ\nเพิ่มไปด้วยได้เลย — ใช้โค้ด SAMEDAY10 ได้ลด 10% สำหรับเมนู Same-Day นะครับ\nดูเมนูส่งวันนี้ได้ที่ ${postUrl}"`

    case 'SAME_DAY':
      return `\n\n--- CROSS-SELL (Owner directive) ---\nลูกค้าสั่ง Same-Day (ส่งวันนี้) — ให้แนะนำเพิ่ม:\n"ถ้าอยากจองล่วงหน้าสำหรับวันพรุ่งนี้/วันอื่น ก็มีเมนู Pre-Order ครับ\nจองล่วงหน้าได้เลย — ใช้โค้ด PREORDER10 ได้ลด 10% สำหรับเมนู Pre-Order\nดูเมนูจองล่วงหน้าได้ที่ ${postUrl}"`

    case 'UNSURE':
    default:
      return `\n\n--- CROSS-SELL (Owner directive) ---\nลูกค้ายังไม่ระบุชัดเจน — ให้ถามและแนะนำทั้งสอง:\n"คุณต้องการส่งวันนี้ (Same-Day) หรือจองล่วงหน้า (Pre-Order) ครับ?\n- Same-Day: ส่งได้ทันทีวันนี้ ใช้โค้ด SAMEDAY10 ลด 10%\n- Pre-Order: จองล่วงหน้าวันที่ต้องการ ใช้โค้ด PREORDER10 ลด 10%\nดูทั้งสองที่ ${postUrl}"`
  }
}

export function inferOrderModeFromContext(runtimeContext?: string): OrderMode {
  if (!runtimeContext) return 'UNSURE'
  const ctx = runtimeContext.toLowerCase()
  if (ctx.includes('pre-order') || ctx.includes('pre_order') || ctx.includes('preorder') || ctx.includes('พรีออเดอร์') || ctx.includes('จองล่วงหน้า')) {
    return 'PRE_ORDER'
  }
  if (ctx.includes('same-day') || ctx.includes('same_day') || ctx.includes('sameday') || ctx.includes('ส่งวันนี้') || ctx.includes('เซมเดย์')) {
    return 'SAME_DAY'
  }
  return 'UNSURE'
}

// AI Recommendation Engine (ML-powered)
export async function getMenuRecommendations(
  preferences: { dietary: string; priceRange: string; mealType: string },
  history: string[] = []
): Promise<Product[]> {
  try {
    const apiModule = await import('@/lib/bmbAdminApi_products')
    const products = await apiModule.getProducts()
    
    const prompt = `คุณคือ AI Recommendation Engine สำหรับ Bite Me Baby
    ผู้ใช้ต้องการ: ${JSON.stringify(preferences)}
    ประวัติการสั่ง: ${history.join(', ')}
    
    จากเมนูอาหารทั้งหมดนี้: ${JSON.stringify(products.map(p => ({id: p.id, name: p.name, price: p.price, category: p.category_id})))}
    
    ให้แนะนำ 3 เมนูที่ตรงกับความชอบที่สุด โดยตอบเป็น JSON array:
    [
      {"id": "product-id", "name": "menu name", "reason": "why recommended"},
      ...
    ]`

    // SEC-02 (Phase 4): recommendations route through the ai-proxy too (no client key).
    // Explicit headers so a stale session JWT can never 401 the guest path.
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''
    const { data: sess } = await supabase.auth.getSession()
    const sessAny: any = (sess as any)?.data?.session
    const sessValid = !sessAny ? false : (typeof sessAny.expires_at !== 'number' || sessAny.expires_at * 1000 > Date.now() + 30_000)
    const { data: proxy, error } = await supabase.functions.invoke('ai-proxy', {
      body: {
        messages: [
          { role: 'system', content: 'คุณคือ AI Recommendation Engine ที่แนะนำเมนูอาหาร' },
          { role: 'user', content: prompt }
        ],
        model: OPENROUTER_MODEL,
        task: 'recommendation',
        maxTokens: 300,
      },
      headers: {
        Authorization: `Bearer ${sessValid ? sessAny.access_token : anonKey}`,
        apikey: anonKey,
      },
    })
    if (error || !proxy || proxy.error) return products.slice(0, 3)
    const content = proxy.data?.choices?.[0]?.message?.content || '[]'

    // G5 (STEP 6): AI output = untrusted data — HTTP 200 alone is NOT valid.
    // Structured-output contract: parse → schema validate → accept / reject
    // (reject → non-AI fallback below, never a business mutation).
    const parsed = parseStructuredListOutput(
      content,
      {
        id: { type: 'string', required: true },
        name: { type: 'string', required: true },
        reason: { type: 'string', required: true },
      },
      { maxItems: 10 }
    )
    if (!parsed.ok) {
      console.error('[Bite Me Baby] Recommendation structured-output rejected:', parsed.reason)
      return products.filter(p => p.is_available).slice(0, 3)
    }
    const recommended = parsed.value as Array<{ id: string; name: string; reason: string }>
    return recommended
      .map((r) => products.find((p: Product) => p.id === r.id))
      .filter((p: Product | undefined): p is Product => p !== undefined)
      .slice(0, 3)
  } catch (error) {
    console.error('Recommendation API Error:', error)
    const apiModule = await import('@/lib/bmbAdminApi_products')
    return (await apiModule.getProducts())
      .filter(p => p.is_available)
      .slice(0, 3)
  }
}
