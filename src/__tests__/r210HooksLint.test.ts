// ============================================
// Bite Me Baby — UXSWEEP P1-5 (R210) eslint react-hooks คุมบั๊ก hooks-after-return ใน CI
//   ต้นเหตุเชิงระบบ: บั๊ก hooks-after-early-return ระดับ React #310 เกิดซ้ำ 2 ครั้ง
//   (R199-FIX FloatingAdTab, R205-FIX PromotionsTab) เพราะ ESLint ไม่มี
//   eslint-plugin-react-hooks เลยจับไม่ได้ · รอบนี้ติดตั้งปลั๊กอิน + เปิด
//   rules-of-hooks=error (exhaustive-deps=warn 30 จุดเดิมตั้งใจตามคอมเมนต์ ไม่บล็อก build)
//   และพบเคสจริงเคสที่ 3: AddonCrossSellStrip useMemo หลัง early return ×2 → ย้าย hook ขึ้นบนสุด
// ============================================
import { describe, it, expect } from 'vitest'
import eslintConfigSrc from '../../eslint.config.js?raw'
import addonStripSrc from '../components/cart/AddonCrossSellStrip.tsx?raw'

describe('R210 P1-5 — hooks lint เปิดใช้จริง + AddonCrossSellStrip ไม่มี hook หลัง early return', () => {
  it('eslint.config เปิด react-hooks/rules-of-hooks=error และ exhaustive-deps=warn', () => {
    expect(eslintConfigSrc).toContain("import reactHooks from 'eslint-plugin-react-hooks'")
    expect(eslintConfigSrc).toContain("'react-hooks/rules-of-hooks': 'error'")
    expect(eslintConfigSrc).toContain("'react-hooks/exhaustive-deps': 'warn'")
  })

  it('AddonCrossSellStrip: useMemo อยู่ก่อนเงื่อนไข policy.return ทั้งหมด (ลำดับ hook คงที่ทุก render)', () => {
    const at = addonStripSrc.indexOf('export function AddonCrossSellStrip')
    const body = addonStripSrc.slice(at)
    const memoAt = body.indexOf('const list: CrossItem[] = useMemo')
    const gateAt = body.indexOf('if (!policy.enabled || !policy.crossSellEnabled) return null')
    const mainDishAt = body.indexOf('if (policy.mainDishRequired && !hasMainDish) return null')
    expect(memoAt).toBeGreaterThan(-1)
    expect(gateAt).toBeGreaterThan(memoAt)
    expect(mainDishAt).toBeGreaterThan(memoAt)
  })
})
