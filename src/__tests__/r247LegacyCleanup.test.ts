// ============================================
// Bite Me Baby — R247: เก็บกวาดหน้าตาย 2 หน้า (AdminPromotions / AdminAiStudio) ตาม Owner อนุมัติ
// ============================================
// กติกาที่ใช้: ห้ามลบก่อนย้ายความสามารถ/สัญญาที่ยังต้องมีไปพื้นผิวที่ใช้งานจริง
//   ① AdminPromotions (ไม่มี route) — ตัวเลือกภาพ/มาสคอตแบนเนอร์โปร (เครื่อง/คลังภาพ/มาสคอตมาตรฐาน/พรีวิว)
//      → ย้ายเข้า PromotionsTab (แหล่งจริงที่ทั้ง 2 หน้าการตลาดใช้) · สัญญา r61 ชี้มาที่นี่
//   ② AdminAiStudio (ไม่มี route) — guard ราคาจริง pricesAreReal (R32)
//      → ย้ายเข้า marketingPostText + บังคับใช้จริงในเส้นทาง "✨ เอไอเจนข้อความโพสต์" (fail-closed)
// ============================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const invokeMock = vi.fn()
vi.mock('@/lib/supabase', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invokeMock(...args) } },
}))

import { pricesAreReal, generateMarketingPostText } from '@/lib/marketingPostText'
import promoPanelSrc from '../components/admin/PromotionsTab.tsx?raw'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'
import postTextSrc from '@/lib/marketingPostText.ts?raw'

const fileExists = (rel: string) => fs.existsSync(path.resolve(__dirname, rel))

describe('R247 — ลบหน้าตาย 2 หน้า (ไม่มี route) ออกจากโค้ดจริง', () => {
  it('AdminPromotions.tsx + AdminAiStudio.tsx ถูกลบ และไม่มีใคร import อีก', () => {
    expect(fileExists('../pages/admin/AdminPromotions.tsx')).toBe(false)
    expect(fileExists('../pages/admin/AdminAiStudio.tsx')).toBe(false)
    // App.tsx ต้องไม่มี route ชี้สองหน้านี้อยู่ก่อนแล้ว (ยืนยันไม่มีการอ้างถึงค้าง)
    const appSrc = fs.readFileSync(path.resolve(__dirname, '../App.tsx'), 'utf8')
    expect(appSrc).not.toContain('AdminPromotions')
    expect(appSrc).not.toContain('AdminAiStudio')
  })
})

describe('R247 — ความสามารถที่ยังต้องมีถูกย้ายเข้าพื้นผิวจริงก่อนลบ', () => {
  it('PromotionsTab: แผงแนบภาพ/มาสคอต + โหลดมาสคอตมาตรฐาน + คลังภาพ + พรีวิวประกอบ', () => {
    expect(promoPanelSrc).toContain('data-testid="promo-attach-panel"')
    expect(promoPanelSrc).toContain('loadMascotOverrides')
    expect(promoPanelSrc).toContain('data-testid="promo-banner-album"')
    expect(promoPanelSrc).toContain('data-testid="promo-mascot-file"')
    expect(promoPanelSrc).toContain('data-testid="promo-mascot-album"')
    expect(promoPanelSrc).toContain('data-testid={`promo-mascot-std-${i}`}')
    expect(promoPanelSrc).toContain('data-testid="promo-mascot-clear"')
    expect(promoPanelSrc).toContain('data-testid="promo-compose-preview"')
    // ต้องไม่เหลือข้อความชี้ไปแท็บที่ถูกยุบแล้ว (ContentTab)
    expect(promoPanelSrc).not.toContain('📝 สร้างเนื้อหา')
  })

  it('guard ราคาจริง pricesAreReal อยู่ที่ marketingPostText และถูกบังคับในเส้นทางเจนข้อความ', () => {
    expect(postTextSrc).toContain('export function pricesAreReal(')
    expect(postTextSrc).toContain("reason: 'price_mismatch'")
    expect(marketingSrc).toContain('realPrices')
    expect(marketingSrc).toContain("r.reason === 'price_mismatch'")
  })
})

describe('R247 — pricesAreReal (กติกา R32: ราคาในข้อความต้องมีจริงในแคตตาล็อก)', () => {
  it('ราคาจริงผ่าน · ราคาที่ AI แต่งใหม่ = ไม่ผ่าน', () => {
    const real = new Set([50, 15, 79])
    expect(pricesAreReal('ข้าวมันไก่ ฿50 น้ำชา ฿15 อร่อย!', real)).toBe(true)
    expect(pricesAreReal('บราวนี่ราคา ฿79 หอมมาก', real)).toBe(true)
    expect(pricesAreReal('พิเศษวันนี้ ฿99 เท่านั้น', real)).toBe(false)
    expect(pricesAreReal('ลดเหลือ 120 บาท คุ้มมาก', real)).toBe(false)
  })

  it('ไม่มีราคาอ้างอิง = ห้ามมีราคาใด ๆ ในข้อความ', () => {
    expect(pricesAreReal('แคปชันลอย ๆ ไม่มีตัวเลข', new Set())).toBe(true)
    expect(pricesAreReal('ราคา ฿50 นะ', new Set())).toBe(false)
  })
})

describe('R247 — generateMarketingPostText บังคับ guard ราคาจริง (fail-closed)', () => {
  beforeEach(() => { invokeMock.mockReset() })

  it('AI ใส่ราคาที่ไม่มีในแคตตาล็อก → { ok:false, reason:price_mismatch } (ไม่นำข้อความมาใช้)', async () => {
    invokeMock.mockResolvedValue({
      data: { choices: [{ message: { content: JSON.stringify({ title: 'โปรเด็ด', body: 'ข้าวผัด ฿99 เท่านั้น', tags: [] }) } }] },
    })
    const r = await generateMarketingPostText({
      images: [], subject: 'ข้าวผัด', note: '', menuContext: 'ข้าวผัด ฿60 (ขายได้)', realPrices: [60],
    })
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('price_mismatch')
  })

  it('ราคาตรงแคตตาล็อก → ผ่าน (ok:true)', async () => {
    invokeMock.mockResolvedValue({
      data: { choices: [{ message: { content: JSON.stringify({ title: 'โปรเด็ด', body: 'ข้าวผัด ฿60 เท่านั้น', tags: ['อร่อย'] }) } }] },
    })
    const r = await generateMarketingPostText({
      images: [], subject: 'ข้าวผัด', note: '', menuContext: 'ข้าวผัด ฿60 (ขายได้)', realPrices: [60],
    })
    expect(r.ok).toBe(true)
    expect(r.body).toContain('฿60')
  })

  it('ไม่ส่ง realPrices = ยังทำงานแบบเดิม (ไม่ย้อนพฤติกรรม - guard เป็น opt-in ที่หน้าแอดมินส่งมา)', async () => {
    invokeMock.mockResolvedValue({
      data: { choices: [{ message: { content: JSON.stringify({ title: 'โปร', body: 'ข้าวผัด ฿99', tags: [] }) } }] },
    })
    const r = await generateMarketingPostText({ images: [], subject: 'ข้าวผัด', note: '' })
    expect(r.ok).toBe(true)
  })
})
