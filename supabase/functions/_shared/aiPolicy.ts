// ============================================
// Bite Me Baby — AI Routing Policy (G5, D5-01/D5-05)
// ============================================
// SERVER-SIDE single source of truth for task → model policy.
// Imported by:
//   - supabase/functions/ai-proxy/index.ts (Deno, runtime enforcement)
//   - src/lib/aiModels.ts (re-export so the client can only ever see the
//     server-approved ids — the client can NEVER extend this list)
//
// Policy (owner directive 2026-10-16 — replaces the 2026-10-01/10-03 model
// picks; ERNIE Bot cancelled by owner — not available on OpenRouter):
//   Web "น้อง Bite" chain (chat/recommendation on the website):
//     Primary  : qwen/qwen3.7-flash         (OpenRouter)
//     Fallback : xiaomi/mimo-v2.6-flash     (OpenRouter)
//   Facebook automation chain (posts / comment replies / Messenger chat):
//     Primary  : baidu/ernie-5.5-flash-preview (OpenRouter — :free slug retired
//                by provider 2026-12, HTTP 404 live proof; paid slug is the same
//                model, verified HTTP 200 — follow-up closure 2026-12-13)
//     Fallback : qwen/qwen3.7-flash         (OpenRouter)
//
// Rules locked by Owner (D5-01):
//   - A client-supplied model id is accepted ONLY if it equals a model that
//     this policy already approves for the task (primary or fallback).
//     Any other id is IGNORED → the task policy primary is used instead.
//   - Client-supplied `model_id` / `provider` / `endpoint` keys are ignored
//     unconditionally (no provider/endpoint override exists anywhere).
//   - Only ACTIVE tasks may be executed. RESERVED tasks are policy-defined
//     for G6/G7 but MUST NOT be executed by ai-proxy in G5.

/** Web "น้อง Bite" chain (Owner 2026-10-16). */
export const MODEL_A_PRIMARY = 'qwen/qwen3.7-flash'
export const MODEL_A_FALLBACK = 'xiaomi/mimo-v2.6-flash'
/** Facebook automation chain (Owner 2026-11-28). */
export const MODEL_FB_PRIMARY = 'baidu/ernie-5.5-flash-preview'
export const MODEL_FB_FALLBACK = 'qwen/qwen3.7-flash'

// ============================================
// OCR / Vision chain (Owner 2026-11-26 — Phase 2 Cost Intelligence):
//   Primary  : GLM 5.3 Flash  (z-ai/glm-5.3-flash)  — vision
//   Fallback : Qwen 3.7 Flash  (qwen/qwen3.7-flash)  — vision
// Structured JSON output, reasoning OFF, temperature 0 (deterministic extract).
// The model id is server-authoritative; the client can never override it.
// ============================================
export const MODEL_OCR_PRIMARY = 'z-ai/glm-5.3-flash'
export const MODEL_OCR_FALLBACK = 'qwen/qwen3.7-flash'

export type AiTask =
  | 'chat'
  | 'streaming'
  | 'recommendation'
  | 'voice_stt'
  | 'tool_support'
  | 'content_automation'
  | 'admin_ai'
  | 'support'
  | 'ocr_extract'
  // R141: AI เจนข้อความโพสต์การตลาด (Studio) จากภาพเมนู + ชื่อเมนู + รายละเอียด.
  // ใช้ร่วมกันทั้ง /admin/marketing (AdminMarketing) และ /admin/marketing-promotions (ContentTab).
  // vision (อ่านภาพเมนูจริง) + structured JSON — เรียกเองฝั่ง client ผ่าน ai-proxy (ไม่ต้องมี worker).
  | 'marketing_post_draft'
  // R144: สกัดวัตถุดิบ/ลักษณะจานจากรูปต้นแบบ (vision) ก่อนสร้างภาพเมนู —
  // ใช้เฉพาะภาพอ้างอิงที่แนบใน Studio/Menu แล้วส่งผลลัพธ์เข้า image-gen.
  | 'image_ingredients'
  // G5: RESERVED / POLICY-DEFINED — no social execution in G5 (D5-05)
  | 'social_comment_classify'
  | 'social_reply_draft'
  | 'social_post_draft'
  // AI Marketing Manager: weekly plan + draft generation (worker/server only).
  | 'marketing_manager_plan'

export interface AiTaskPolicy {
  primary: string
  fallback: string
  /** Hard cap for max_tokens on this task — client maxTokens is clamped. */
  maxTokens: number
  /** Upstream timeout (ms) — fail-safe, no business mutation is ever possible. */
  timeoutMs: number
  /** ACTIVE = executable now · RESERVED = policy-defined only (G6/G7). */
  status: 'ACTIVE' | 'RESERVED'
}

export const TASK_POLICY: Record<AiTask, AiTaskPolicy> = {
  // maxTokens 2026-10-16: budgets raised — MODEL_A_* are REASONING models now;
  // the thinking pass consumed the old 300-700 budgets before any content was
  // emitted (content=null -> AI_EMPTY_CONTENT across the AI pipeline). Budgets
  // must cover reasoning + final content (verified against live OpenRouter).
  chat: { primary: MODEL_A_PRIMARY, fallback: MODEL_A_FALLBACK, maxTokens: 1800, timeoutMs: 30_000, status: 'ACTIVE' },
  streaming: { primary: MODEL_A_PRIMARY, fallback: MODEL_A_FALLBACK, maxTokens: 1800, timeoutMs: 45_000, status: 'ACTIVE' },
  recommendation: { primary: MODEL_A_PRIMARY, fallback: MODEL_A_FALLBACK, maxTokens: 1500, timeoutMs: 30_000, status: 'ACTIVE' },
  voice_stt: { primary: 'google/gemini-2.5-flash', fallback: 'whisper-large-v3 (Groq)', maxTokens: 300, timeoutMs: 60_000, status: 'ACTIVE' },
  tool_support: { primary: MODEL_A_PRIMARY, fallback: MODEL_A_FALLBACK, maxTokens: 2500, timeoutMs: 30_000, status: 'ACTIVE' },
  content_automation: { primary: MODEL_FB_PRIMARY, fallback: MODEL_FB_FALLBACK, maxTokens: 2200, timeoutMs: 60_000, status: 'ACTIVE' },
  admin_ai: { primary: MODEL_A_PRIMARY, fallback: MODEL_A_FALLBACK, maxTokens: 1800, timeoutMs: 30_000, status: 'ACTIVE' },
  support: { primary: MODEL_A_PRIMARY, fallback: MODEL_A_FALLBACK, maxTokens: 1800, timeoutMs: 30_000, status: 'ACTIVE' },
  // OCR vision extract — GLM 5.3 Flash primary, Qwen fallback; structured JSON.
  ocr_extract: { primary: MODEL_OCR_PRIMARY, fallback: MODEL_OCR_FALLBACK, maxTokens: 2000, timeoutMs: 60_000, status: 'ACTIVE' },
  // R141: AI เจนข้อความโพสต์การตลาด — vision เช่นเดียวกับ OCR (GLM 5.3 Flash primary, Qwen fallback),
  // structured JSON, temperature ~0.7 (สร้างสรรค์) · ACTIVE + ไม่อยู่ใน PROXY_BLOCKED_TASKS (client เรียกเองได้).
  marketing_post_draft: { primary: MODEL_OCR_PRIMARY, fallback: MODEL_OCR_FALLBACK, maxTokens: 1200, timeoutMs: 30_000, status: 'ACTIVE' },
  // R144: สกัดวัตถุดิบจากรูปต้นแบบ — vision เช่นเดียวกับ OCR (GLM 5.3 Flash primary, Qwen fallback),
  // structured JSON, temperature 0 (deterministic) · ACTIVE + ไม่อยู่ PROXY_BLOCKED_TASKS (client เรียกเองได้).
  image_ingredients: { primary: MODEL_OCR_PRIMARY, fallback: MODEL_OCR_FALLBACK, maxTokens: 800, timeoutMs: 30_000, status: 'ACTIVE' },
  social_comment_classify: { primary: MODEL_FB_PRIMARY, fallback: MODEL_FB_FALLBACK, maxTokens: 1500, timeoutMs: 30_000, status: 'RESERVED' },
  social_reply_draft: { primary: MODEL_FB_PRIMARY, fallback: MODEL_FB_FALLBACK, maxTokens: 1800, timeoutMs: 30_000, status: 'RESERVED' },
  social_post_draft: { primary: MODEL_FB_PRIMARY, fallback: MODEL_FB_FALLBACK, maxTokens: 2200, timeoutMs: 60_000, status: 'ACTIVE' },
  // Set B live-test fix (2026-12-12): MODEL_FB_PRIMARY slug ':free' was retired
  // by OpenRouter (chat completions HTTP 404 "unavailable for free — use slug
  // baidu/ernie-5.5-flash-preview"). Manager-only change to the paid slug of the
  // SAME model (verified HTTP 200); other MODEL_FB_PRIMARY tasks unchanged.
  // maxTokens 8000 / timeout 120s (manager-only exception to the 3000/60s caps,
  // covered in aiRouting.test): live proofs 2026-12-12 — at 2400 the ernie
  // reasoning ate the whole budget (reasoning_tokens=2401, empty content); at
  // 3000 reasoning took 2005 and the long-form Thai plan JSON still truncated
  // (finish=length). Weekly cadence × 2 tenants bounds the cost (~$0.01/week).
  marketing_manager_plan: { primary: 'baidu/ernie-5.5-flash-preview', fallback: MODEL_FB_FALLBACK, maxTokens: 8000, timeoutMs: 120_000, status: 'RESERVED' },
}

export const DEFAULT_TASK: AiTask = 'chat'

/** G6: social comment tasks are executable ONLY by the server-side social-ai-worker —
 *  never by client calls through ai-proxy (stays 400 there). */
export type PolicyContext = 'proxy' | 'worker' | 'post_worker'
export const WORKER_ACTIVE_TASKS: ReadonlySet<string> = new Set([
  'social_comment_classify',
  'social_reply_draft',
  'marketing_manager_plan',
])

/** G7 (D-G7-A): social_post_draft is executable ONLY by social-post-worker.
 *  Even when ACTIVE, ai-proxy (client path) must keep rejecting it — otherwise
 *  a guest client could generate post drafts through the public chat gateway. */
export const PROXY_BLOCKED_TASKS: ReadonlySet<string> = new Set(['social_post_draft'])
export const POST_WORKER_ACTIVE_TASKS: ReadonlySet<string> = new Set(['social_post_draft'])

export type TaskResolution =
  | { ok: true; task: AiTask; policy: AiTaskPolicy }
  | { ok: false; reason: 'invalid_task' | 'reserved_task' }

/** Server-side task validation (STEP 3): unknown task → invalid_task, reserved → reserved_task. */
export function resolveTaskPolicy(task: unknown, context: PolicyContext = 'proxy'): TaskResolution {
  const t = typeof task === 'string' ? task.trim() : ''
  if (!t) return { ok: true, task: DEFAULT_TASK, policy: TASK_POLICY[DEFAULT_TASK] }
  const policy = (TASK_POLICY as Record<string, AiTaskPolicy | undefined>)[t]
  if (!policy) return { ok: false, reason: 'invalid_task' }
  if (policy.status !== 'ACTIVE') {
    // G6: the social-ai-worker may execute the two social tasks listed in
    // WORKER_ACTIVE_TASKS; ai-proxy (client path) NEVER can.
    if (context === 'worker' && WORKER_ACTIVE_TASKS.has(t)) {
      return { ok: true, task: t as AiTask, policy }
    }
    return { ok: false, reason: 'reserved_task' }
  }
  // G7 (D-G7-A): social_post_draft is post-worker-ONLY. Even when ACTIVE it is
  // blocked on the proxy (client) path and on the G6 worker context — a client
  // must never generate post drafts through the public chat gateway.
  if (PROXY_BLOCKED_TASKS.has(t)) {
    if (context === 'post_worker') return { ok: true, task: t as AiTask, policy }
    return { ok: false, reason: 'reserved_task' }
  }
  return { ok: true, task: t as AiTask, policy }
}

export interface RoutingDecision {
  task: AiTask
  model: string
  /** true = the client-supplied id was an approved model for this task */
  clientModelAccepted: boolean
}

/**
 * STEP 1 (D5-01): choose the model SERVER-SIDE.
 * A client-supplied id passes only when it is already approved by the task
 * policy; every other id (or provider/endpoint-shaped keys) is ignored and
 * the policy primary is used. There is NO path to extend the whitelist.
 */
export function pickModelForTask(task: AiTask, policy: AiTaskPolicy, requestedModel: unknown): RoutingDecision {
  const accepted =
    typeof requestedModel === 'string' &&
    (requestedModel === policy.primary || requestedModel === policy.fallback)
  return {
    task,
    model: accepted && typeof requestedModel === 'string' ? requestedModel : policy.primary,
    clientModelAccepted: accepted,
  }
}

/**
 * STEP 9: strip every client-supplied routing key. `model` is resolved through
 * the whitelist; `model_id` / `provider` / `endpoint` are dead keys — this
 * helper makes that explicit and unit-testable.
 */
export function sanitizeRoutingRequest(payload: {
  model?: unknown
  model_id?: unknown
  provider?: unknown
  endpoint?: unknown
  task?: unknown
}): { task: unknown; model: unknown } {
  void payload.model_id
  void payload.provider
  void payload.endpoint
  return { task: payload.task, model: payload.model }
}

/** Keys a client may influence — everything else (incl. provider/endpoint) is ignored. */
export const CLIENT_ROUTING_KEYS = ['task', 'model'] as const
