// ============================================
// Bite Me Baby — R144: สกัดวัตถุดิบจากรูปต้นแบบ (reference ingredient extraction)
//   · aiPolicy: task image_ingredients ACTIVE (vision) + ไม่อยู่ PROXY_BLOCKED_TASKS
//   · ai-proxy: IMAGE_INGREDIENTS_PROMPT + สาขา task (requireImage)
//   · helper imageIngredients: parse (pure) + fail-closed
//   · image-gen: รับ ingredients/appearance → บล็อก "วัตถุดิบจากรูปต้นแบบ" ใน prompt
//   · UI: ปุ่มสกัด + ช่องแก้ไข (mk-ref-ingredients) ทั้ง 2 หน้า
// NOTE: ไฟล์ต้องเป็น `.ts` (vitest include ไม่รับ .tsx) — source-contract assertions ผ่าน `?raw`
// ============================================
import { describe, it, expect } from 'vitest'
import { TASK_POLICY, PROXY_BLOCKED_TASKS, resolveTaskPolicy } from '@/lib/aiModels'
import { MODEL_OCR_PRIMARY } from '../../supabase/functions/_shared/aiPolicy.ts'
import { parseIngredientsContent } from '@/lib/imageIngredients'
import proxySrc from '../../supabase/functions/ai-proxy/index.ts?raw'
import imageGenSrc from '../../supabase/functions/image-gen/index.ts?raw'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'
import contentTabSrc from '../components/admin/ContentTab.tsx?raw'
import panelSrc from '../components/admin/ImageStudioPanel.tsx?raw'

describe('R144 — aiPolicy: image_ingredients task', () => {
  it('ACTIVE + vision primary (GLM 5.3 Flash) + bounded + ไม่ block', () => {
    const p = TASK_POLICY.image_ingredients
    expect(p.status).toBe('ACTIVE')
    expect(p.primary).toBe(MODEL_OCR_PRIMARY)
    expect(p.fallback).toBe('qwen/qwen3.7-flash')
    expect(p.timeoutMs).toBeLessThanOrEqual(60_000)
    expect(PROXY_BLOCKED_TASKS.has('image_ingredients')).toBe(false)
    expect(resolveTaskPolicy('image_ingredients').ok).toBe(true)
  })
})

describe('R144 — parseIngredientsContent (pure, fail-closed)', () => {
  it('parse JSON ที่ถูกต้อง', () => {
    const r = parseIngredientsContent('{"ingredients":["ชะอม","ไข่เป็ด"],"appearance":"ไข่เจียวในน้ำแกง"}')
    expect(r).not.toBeNull()
    expect(r!.ingredients).toEqual(['ชะอม', 'ไข่เป็ด'])
    expect(r!.appearance).toContain('น้ำแกง')
  })
  it('รองรับ ```json ครอบ + ตัดขยะก่อน/หลัง', () => {
    const r = parseIngredientsContent('ผลลัพธ์:\n```json\n{"ingredients":["กุ้ง"],"appearance":"มีกุ้ง"}\n```\nจบ')
    expect(r!.ingredients).toEqual(['กุ้ง'])
  })
  it('ไม่ผ่าน → null (fail-closed)', () => {
    expect(parseIngredientsContent('')).toBeNull()
    expect(parseIngredientsContent('ไม่ใช่ JSON')).toBeNull()
    expect(parseIngredientsContent('{"ingredients":[],"appearance":""}')).toBeNull()
  })
})

describe('R144 — ai-proxy: prompt + สาขา task', () => {
  it('มี IMAGE_INGREDIENTS_PROMPT + สาขา image_ingredients + requireImage', () => {
    expect(proxySrc).toContain('IMAGE_INGREDIENTS_PROMPT')
    expect(proxySrc).toContain("resolved.task === 'image_ingredients'")
    expect(proxySrc).toContain('image_ingredients')
    expect(proxySrc).toContain('ingredients')
  })
})

describe('R144 — image-gen: รับ ingredients/appearance เข้า prompt', () => {
  it('body + ctx + บล็อกวัตถุดิบจากรูปต้นแบบ', () => {
    expect(imageGenSrc).toContain('ingredients?: unknown')
    expect(imageGenSrc).toContain('appearance?: string')
    expect(imageGenSrc).toContain('วัตถุดิบจากรูปต้นแบบ:')
    expect(imageGenSrc).toContain('c.ingredients.join')
  })
})

describe('R144 — UI: ปุ่มสกัด + ช่องแก้ไข (R200: ใน ImageStudioPanel ตัวเดียว)', () => {
  it('ImageStudioPanel มี mk-ref-ingredients + ใช้ useReferenceIngredients (R145) · ทั้ง 2 หน้า render panel', () => {
    expect(marketingSrc).toContain('<ImageStudioPanel')
    expect(contentTabSrc).toContain('<ImageStudioPanel')
    // R145: ผ่าน shared hook (ไม่เรียก extractReferenceIngredients โดยตรง)
    expect(panelSrc).toContain('useReferenceIngredients')
    expect(panelSrc).toContain('shouldAutoExtract')
    expect(panelSrc).toContain('mk-ref-ingredients')
    expect(panelSrc).toContain('mk-ref-ingredients-btn')
    expect(panelSrc).toContain('mk-ref-ingredients-input')
    expect(panelSrc).toContain('mk-ref-appearance-input')
    expect(panelSrc).toContain('ingredients:')
    expect(panelSrc).toContain('appearance:')
  })
})