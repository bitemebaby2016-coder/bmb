// ============================================
// Bite Me Baby — R141: AI เจนข้อความโพสต์ (Studio) จากภาพ + ชื่อเมนู + รายละเอียด
//   · aiPolicy: task marketing_post_draft ACTIVE (vision) + ไม่อยู่ใน PROXY_BLOCKED_TASKS
//   · ai-proxy: visionExtract รูปแบบเดียวกับ ocr (คง ocr ไว้) + MARKETING_POST_PROMPT + สาขา task + context
//   · helper marketingPostText: pick/build/parse (pure) + CTA/tags/grounding + fail-closed
//   · UI: ปุ่ม "✨ เอไอเจนข้อความโพสต์" (mk-ai-post-text) ทั้ง 3 ที่ (shared/inline/ContentTab)
// NOTE: ไฟล์ต้องเป็น `.ts` (vitest include ไม่รับ .tsx) — source-contract assertions ผ่าน `?raw`
// ============================================
import { describe, it, expect } from 'vitest'
import { TASK_POLICY, PROXY_BLOCKED_TASKS, resolveTaskPolicy } from '@/lib/aiModels'
import { MODEL_OCR_PRIMARY } from '../../supabase/functions/_shared/aiPolicy.ts'
import {
  pickPostDraftImage,
  buildMenuContextFromCatalog,
  parsePostDraftContent,
  isGenImage,
} from '@/lib/marketingPostText'
import proxySrc from '../../supabase/functions/ai-proxy/index.ts?raw'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'
import contentTabSrc from '../components/admin/ContentTab.tsx?raw'
import postFormSrc from '../components/admin/PostForm.tsx?raw'
import helperSrc from '@/lib/marketingPostText.ts?raw'

describe('R141 — aiPolicy: marketing_post_draft task', () => {
  it('ACTIVE + vision primary (GLM 5.3 Flash) + bounded', () => {
    const p = TASK_POLICY.marketing_post_draft
    expect(p.status).toBe('ACTIVE')
    expect(p.primary).toBe(MODEL_OCR_PRIMARY)
    expect(p.primary).toBe('z-ai/glm-5.3-flash')
    expect(p.fallback).toBe('qwen/qwen3.7-flash')
    expect(p.maxTokens).toBeGreaterThan(0)
    expect(p.maxTokens).toBeLessThanOrEqual(3000)
    expect(p.timeoutMs).toBeGreaterThan(0)
    expect(p.timeoutMs).toBeLessThanOrEqual(60_000)
  })

  it('client เรียกเองได้ (resolveTaskPolicy ok) + ไม่อยู่ใน PROXY_BLOCKED_TASKS', () => {
    expect(PROXY_BLOCKED_TASKS.has('marketing_post_draft')).toBe(false)
    const r = resolveTaskPolicy('marketing_post_draft')
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.task).toBe('marketing_post_draft')
  })

  it('ocr_extract ยังคงเดิม (ไม่แตกพฤติกรรม ocr)', () => {
    expect(TASK_POLICY.ocr_extract.primary).toBe('z-ai/glm-5.3-flash')
    expect(TASK_POLICY.ocr_extract.status).toBe('ACTIVE')
  })
})

describe('R141 — ai-proxy: visionExtract + marketing branch (ocr คงเดิม)', () => {
  it('มี MARKETING_POST_PROMPT + visionExtract + สาขา marketing_post_draft', () => {
    expect(proxySrc).toContain('MARKETING_POST_PROMPT')
    expect(proxySrc).toContain('async function visionExtract(')
    expect(proxySrc).toContain("resolved.task === 'marketing_post_draft'")
    expect(proxySrc).toContain('systemPrompt: MARKETING_POST_PROMPT')
  })

  it('marketing โต้ตอบภาพไม่บังคับ + context + temperature 0.7 + json_object', () => {
    expect(proxySrc).toContain('requireImage: false')
    expect(proxySrc).toContain('userText: typeof payload.context')
    expect(proxySrc).toContain('temperature: 0.7')
    expect(proxySrc).toContain('response_format: { type: \'json_object\' }')
  })

  it('payload type มี context + ocr ยังใช้ OCR_PROMPT/temperature 0', () => {
    expect(proxySrc).toContain('context?: string')
    expect(proxySrc).toContain('systemPrompt: OCR_PROMPT')
    expect(proxySrc).toContain('temperature: 0,')
    // no-messages ยกเว้น ocr + marketing (ทั้งคู่ prompt ฝั่งเซิร์ฟเวอร์)
    expect(proxySrc).toContain("resolved.task !== 'marketing_post_draft'")
  })

  it('MARKETING_POST_PROMPT: ห้ามแต่งราคา/สต็อก + ห้าม URL + CTA biteme-baby.com/shop + แฮชแท็ก', () => {
    expect(proxySrc).toContain('NEVER invent or state any price')
    expect(proxySrc).toContain('NEVER write any URL')
    expect(proxySrc).toContain('biteme-baby.com/shop')
    expect(proxySrc).toContain('"tags":string[]')
  })
})

describe('R141 — marketingPostText pure helpers', () => {
  it('isGenImage ตรวจ /ai-generated/', () => {
    expect(isGenImage('https://x/bmb-images/ai-generated/studio/a.webp')).toBe(true)
    expect(isGenImage('https://x/bmb-images/uploads/b.jpg')).toBe(false)
  })

  it('pickPostDraftImage เลือกรูปเจนก่อน แล้วค่อยแรกสุด', () => {
    expect(pickPostDraftImage([])).toBe('')
    expect(pickPostDraftImage(['https://x/uploads/a.jpg'])).toBe('https://x/uploads/a.jpg')
    expect(pickPostDraftImage(['https://x/uploads/a.jpg', 'https://x/ai-generated/menu/b.webp'])).toBe('https://x/ai-generated/menu/b.webp')
  })

  it('buildMenuContextFromCatalog ใส่ชื่อ/ราคา/สถานะ (ห้ามให้ AI แต่ง)', () => {
    const ctx = buildMenuContextFromCatalog([
      { name: 'ข้าวผัด', price: 60, is_available: true },
      { name: 'บิงซู', price: null, is_available: false },
    ])
    expect(ctx).toContain('ข้าวผัด ฿60 (ขายได้)')
    expect(ctx).toContain('บิงซู (หมด)')
  })

  it('parsePostDraftContent parse JSON + ตัด ```json + ล้าง # ที่ tags', () => {
    const r = parsePostDraftContent('```json\n{"title":"อร่อย","body":"ลองชิม","tags":["#เด็ด","ร้านอร่อย"]}\n```')
    expect(r).not.toBeNull()
    expect(r?.title).toBe('อร่อย')
    expect(r?.body).toBe('ลองชิม')
    expect(r?.tags).toEqual(['เด็ด', 'ร้านอร่อย'])
  })

  it('parsePostDraftContent fail-closed กับ garbage / ว่าง', () => {
    expect(parsePostDraftContent('')).toBeNull()
    expect(parsePostDraftContent('not json at all')).toBeNull()
    expect(parsePostDraftContent('{"title":"","body":""}')).toBeNull()
  })
})

describe('R141 — helper source: CTA/grounding/fail-closed + ใช้ ai-proxy', () => {
  it('helper เรียก ai-proxy task marketing_post_draft + มี grounding ห้ามแต่ง + tags', () => {
    expect(helperSrc).toContain("supabase.functions.invoke('ai-proxy'")
    expect(helperSrc).toContain("task: 'marketing_post_draft'")
    expect(helperSrc).toContain('ห้ามแต่ง')
    expect(helperSrc).toContain('tags')
    // fail-closed: คืน {ok:false} เมื่อ parse ไม่ผ่าน
    expect(helperSrc).toContain("reason: 'parse_failed'")
    expect(helperSrc).toContain("reason: 'invoke_failed'")
  })
})

describe('R141 — UI: ปุ่ม AI เจนข้อความโพสต์ทั้ง 3 ที่', () => {
  it('shared PostForm มีปุ่ม + props onAiGenerate/aiBusy', () => {
    expect(postFormSrc).toContain('mk-ai-post-text')
    expect(postFormSrc).toContain('onAiGenerate')
    expect(postFormSrc).toContain('aiBusy')
  })

  it('AdminMarketing (inline PostForm) + ContentTab มีปุ่ม + handleAiPostText', () => {
    for (const src of [marketingSrc, contentTabSrc]) {
      expect(src).toContain('mk-ai-post-text')
      expect(src).toContain('handleAiPostText')
      expect(src).toContain('generateMarketingPostText')
      expect(src).toContain('buildMenuContextFromCatalog')
    }
  })
})