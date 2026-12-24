// ============================================
// Bite Me Baby — R145: Auto Reference Ingredients (สกัดวัตถุดิบ/ลักษณะอัตโนมัติ + แยกแพกเกจ)
//   · helper shouldAutoExtract (pure) — studio/menu + refMode≠style + มีรูป = true
//   · shared hook useReferenceIngredients — auto-fire ต่อ imageUrl + reextract + fail-closed
//   · UI ทั้งสองหน้าใช้ hook (ไม่มี state/ฟังก์ชันซ้ำเดิม handleExtractIngredients/ingIngredients)
// NOTE: ไฟล์ต้องเป็น `.ts` (vitest include ไม่รับ .tsx) — source-contract ผ่าน `?raw`
// ============================================
import { describe, it, expect } from 'vitest'
import { shouldAutoExtract } from '@/lib/imageIngredients'
import hookSrc from '@/hooks/useReferenceIngredients.ts?raw'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'
import contentTabSrc from '../components/admin/ContentTab.tsx?raw'
import panelSrc from '../components/admin/ImageStudioPanel.tsx?raw'

describe('R145 — shouldAutoExtract (pure)', () => {
  it('studio/menu + auto/ingredients + มีรูป = true', () => {
    expect(shouldAutoExtract('studio', 'auto', 'https://x/a.jpg')).toBe(true)
    expect(shouldAutoExtract('studio', 'ingredients', 'https://x/a.jpg')).toBe(true)
    expect(shouldAutoExtract('menu', 'auto', 'https://x/a.jpg')).toBe(true)
    expect(shouldAutoExtract('menu', 'ingredients', 'https://x/a.jpg')).toBe(true)
  })

  it('style / ไม่มีรูป = false', () => {
    expect(shouldAutoExtract('studio', 'style', 'https://x/a.jpg')).toBe(false)
    expect(shouldAutoExtract('menu', 'style', 'https://x/a.jpg')).toBe(false)
    expect(shouldAutoExtract('studio', 'auto', undefined)).toBe(false)
    expect(shouldAutoExtract('studio', 'auto', '   ')).toBe(false)
  })

  it('R225: promo/festival + มีรูป = true (เดิมตัดทิ้ง → โมเดลแต่งอาหารเอง)', () => {
    expect(shouldAutoExtract('promo', 'auto', 'https://x/a.jpg')).toBe(true)
    expect(shouldAutoExtract('festival', 'ingredients', 'https://x/a.jpg')).toBe(true)
    expect(shouldAutoExtract('promo', 'style', 'https://x/a.jpg')).toBe(false)
  })
})

describe('R145 — shared hook useReferenceIngredients', () => {
  it('อ้าง extractReferenceIngredients + auto-fire guard + reextract + fail-closed', () => {
    expect(hookSrc).toContain('extractReferenceIngredients')
    expect(hookSrc).toContain('lastRef')
    expect(hookSrc).toContain('reextract')
    expect(hookSrc).toContain('DEBOUNCE_MS')
    expect(hookSrc).toContain('status')
    // fail-closed: error คงค่าเดิม (ไม่ set ค่าปลอม)
    expect(hookSrc).toContain("'error'")
  })

  it('import จาก @/lib/imageIngredients', () => {
    expect(hookSrc).toContain("from '@/lib/imageIngredients'")
  })
})

describe('R145 — UI source-contract (ลดความซ้ำซ้อน)', () => {
  it('R200: ImageStudioPanel (แหล่งเดียวของทั้ง 2 หน้า) ใช้ useReferenceIngredients + shouldAutoExtract', () => {
    expect(marketingSrc).toContain('<ImageStudioPanel')
    expect(contentTabSrc).toContain('<ImageStudioPanel')
    expect(panelSrc).toContain('useReferenceIngredients')
    expect(panelSrc).toContain('shouldAutoExtract')
    expect(panelSrc).toContain('refIng.reextract()')
    expect(panelSrc).toContain('mk-ref-ingredients-status')
  })

  it('ไม่มี state/ฟังก์ชันซ้ำเดิม (handleExtractIngredients / ingIngredients) — ใน panel และหน้าทั้งสอง', () => {
    for (const src of [panelSrc, marketingSrc, contentTabSrc]) {
      expect(src).not.toContain('handleExtractIngredients')
      expect(src).not.toContain('ingIngredients')
      expect(src).not.toContain('ingAppearance')
      expect(src).not.toContain('ingBusy')
      // ต้องไม่เรียก extractReferenceIngredients โดยตรงในหน้า (ผ่าน hook เท่านั้น)
      expect(src).not.toContain('extractReferenceIngredients')
    }
  })

  it('package แยก + label กำหนดเอง (ไม่ปนกับ appearance) — ใน ImageStudioPanel', () => {
    expect(panelSrc).toContain('แพกเกจ/ภาชนะ (กำหนดเอง — ว่างได้)')
    expect(panelSrc).toContain('ลักษณะอาหารบนจาน (แก้ไขได้)')
  })
})