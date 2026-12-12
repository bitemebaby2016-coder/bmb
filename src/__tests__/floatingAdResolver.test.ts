// ============================================
// Bite Me Baby — floatingAdResolver tests
// CANONICAL = config.items; flags เป็นเพียงคลังวัตถุดิบ; items ว่าง = แสดงอะไรเลย
// ============================================

import { describe, it, expect } from 'vitest'
import { resolveFloatingAdCards, type FloatingAdCatalog } from '@/lib/floatingAdResolver'
import type { FloatingAdConfig } from '@/types'

const TODAY = '2026-11-27'

function cfg(over: Partial<FloatingAdConfig> = {}): FloatingAdConfig {
  return {
    enabled: true,
    maxCount: 3,
    sources: {
      promotions: { enabled: true, maxItems: 3 },
      posts: { enabled: true, maxItems: 3 },
      products: { enabled: true, maxItems: 3 },
      ai: { enabled: true, maxItems: 3 },
    },
    items: [],
    ...over,
  }
}

function promo(over: Record<string, unknown> = {}) {
  return {
    id: 'p1', name: 'Promo 1', description: 'desc', code: 'C1',
    discount_type: 'percentage', discount_value: 10, min_order_amount: 0,
    is_active: true, is_banner: true, banner_image: 'img',
    start_date: '2026-11-01', end_date: '2026-11-30', created_at: '2026-11-01',
    ...over,
  } as any
}
function product(over: Record<string, unknown> = {}) {
  return {
    id: 'pr1', name: 'Product 1', description: 'pdesc', price: 100, image_url: 'pimg',
    is_available: true, is_floating_ad: true, archived: false, ...over,
  } as any
}
function post(over: Record<string, unknown> = {}) {
  return {
    id: 'po1', title: 'Post 1', body: 'pbody', image_urls: ['poimg'],
    status: 'published', is_floating_ad: true, ...over,
  } as any
}

const emptyCatalog: FloatingAdCatalog = { promotions: [], products: [], posts: [] }

describe('resolveFloatingAdCards — canonical = config.items', () => {
  it('enabled=false → ไม่มีการ์ด', () => {
    const out = resolveFloatingAdCards({
      config: cfg({ enabled: false, items: [{ id: 'p1', type: 'promotion', order: 0, enabled: true }] }),
      catalog: { ...emptyCatalog, promotions: [promo()] },
      todayKey: TODAY,
    })
    expect(out).toEqual([])
  })

  it('items ว่าง → ไม่มีการ์ด (ไม่มี seed จาก flag)', () => {
    const out = resolveFloatingAdCards({
      config: cfg({ items: [] }),
      catalog: { ...emptyCatalog, promotions: [promo()], products: [product()], posts: [post()] },
      todayKey: TODAY,
    })
    expect(out).toEqual([])
  })

  it('เรียงตาม order, ตัด enabled=false, และ cap ตาม maxCount', () => {
    const out = resolveFloatingAdCards({
      config: cfg({
        maxCount: 2,
        items: [
          { id: 'p1', type: 'promotion', order: 2, enabled: true },
          { id: 'pr1', type: 'product', order: 0, enabled: true },
          { id: 'po1', type: 'post', order: 1, enabled: false },
        ],
      }),
      catalog: { promotions: [promo()], products: [product()], posts: [post()] },
      todayKey: TODAY,
    })
    expect(out.map((c) => c.id)).toEqual(['prod-pr1', 'promo-p1'])
  })

  it('promotion: ต้อง is_banner + is_active + อยู่ในช่วงวันที่', () => {
    const base = { ...emptyCatalog, promotions: [promo()] }
    const items = [{ id: 'p1', type: 'promotion' as const, order: 0, enabled: true }]
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog: base, todayKey: TODAY })).toHaveLength(1)
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog: { ...base, promotions: [promo({ is_banner: false })] }, todayKey: TODAY })).toHaveLength(0)
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog: { ...base, promotions: [promo({ is_active: false })] }, todayKey: TODAY })).toHaveLength(0)
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog: { ...base, promotions: [promo({ start_date: '2026-12-01' })] }, todayKey: TODAY })).toHaveLength(0)
  })

  it('promotion: ถ้ามี approval_id + รูป ต้องอยู่ใน approvedImages', () => {
    const items = [{ id: 'p1', type: 'promotion' as const, order: 0, enabled: true }]
    const p = promo({ approval_id: 'a1', banner_image: 'approved-img' })
    const catalog = { ...emptyCatalog, promotions: [p] }
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog, todayKey: TODAY, approvedImages: new Set(['approved-img']) })).toHaveLength(1)
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog, todayKey: TODAY, approvedImages: new Set() })).toHaveLength(0)
  })

  it('R204: gate ด้วย approval_id เป็นหลัก — อนุมัติแล้วผ่านแม้ approvedImages ว่าง (คิว pre-R203 ไม่มี image_url)', () => {
    const items = [{ id: 'p1', type: 'promotion' as const, order: 0, enabled: true }]
    const p = promo({ approval_id: 'a1', banner_image: 'some-img' })
    const catalog = { ...emptyCatalog, promotions: [p] }
    // approval_id อนุมัติแล้ว → แสดงได้เลย ไม่ต้องมีรูปใน approvedImages
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog, todayKey: TODAY, approvedImages: new Set(), approvedApprovalIds: new Set(['a1']) })).toHaveLength(1)
    // approval_id ยังไม่ผ่านการอนุมัติ → ซ่อน แม้รูปจะอยู่ใน approvedImages (gate ใหม่มี precedence)
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog, todayKey: TODAY, approvedImages: new Set(['some-img']), approvedApprovalIds: new Set() })).toHaveLength(0)
  })

  it('product: ต้อง is_floating_ad + is_available + ไม่ archived', () => {
    const items = [{ id: 'pr1', type: 'product' as const, order: 0, enabled: true }]
    const base = { ...emptyCatalog, products: [product()] }
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog: base, todayKey: TODAY })).toHaveLength(1)
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog: { ...base, products: [product({ is_floating_ad: false })] }, todayKey: TODAY })).toHaveLength(0)
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog: { ...base, products: [product({ is_available: false })] }, todayKey: TODAY })).toHaveLength(0)
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog: { ...base, products: [product({ archived: true })] }, todayKey: TODAY })).toHaveLength(0)
  })

  it('post: ต้อง is_floating_ad + status=published', () => {
    const items = [{ id: 'po1', type: 'post' as const, order: 0, enabled: true }]
    const base = { ...emptyCatalog, posts: [post()] }
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog: base, todayKey: TODAY })).toHaveLength(1)
    expect(resolveFloatingAdCards({ config: cfg({ items }), catalog: { ...base, posts: [post({ status: 'draft' })] }, todayKey: TODAY })).toHaveLength(0)
  })

  it('override title/description/image จาก item; href/coupon จาก base', () => {
    const out = resolveFloatingAdCards({
      config: cfg({ items: [{ id: 'p1', type: 'promotion', order: 0, enabled: true, title: 'Override', description: 'OD', image: 'oimg' }] }),
      catalog: { ...emptyCatalog, promotions: [promo()] },
      todayKey: TODAY,
    })
    expect(out[0]).toMatchObject({ id: 'promo-p1', sourceType: 'promotion', title: 'Override', description: 'OD', image: 'oimg', coupon: 'C1' })
  })

  it('กรอง dismissed ออก', () => {
    const out = resolveFloatingAdCards({
      config: cfg({ items: [
        { id: 'p1', type: 'promotion', order: 0, enabled: true },
        { id: 'pr1', type: 'product', order: 1, enabled: true },
      ] }),
      catalog: { promotions: [promo()], products: [product()], posts: [] },
      todayKey: TODAY,
      dismissed: new Set(['promo-p1']),
    })
    expect(out.map((c) => c.id)).toEqual(['prod-pr1'])
  })

  it('menu: ยังทำงานเดิม (ดู catalog.menu เท่านั้น — backward compatible)', () => {
    const out = resolveFloatingAdCards({
      config: cfg({ items: [{ id: 'm1.webp', type: 'menu', order: 0, enabled: true }] }),
      catalog: { ...emptyCatalog, menu: [{ id: 'm1.webp', name: 'm1.webp', url: 'menu-img' }] },
      todayKey: TODAY,
    })
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ id: 'menu-m1.webp', sourceType: 'menu', image: 'menu-img', href: '/menu' })
  })

  it('ai: การ์ดภาพ AI เจนทุกหมวด (catalog.ai) แสดงได้ · href ตามโฟลเดอร์', () => {
    const ai = [
      { id: 'ai-generated/menu/m1.webp', name: 'm1.webp', url: 'ai-menu' },
      { id: 'ai-generated/promo/p1.webp', name: 'p1.webp', url: 'ai-promo' },
      { id: 'ai-generated/festival/f1.webp', name: 'f1.webp', url: 'ai-fest' },
      { id: 'ai-generated/legacy.webp', name: 'legacy.webp', url: 'ai-legacy' },
    ]
    const out = resolveFloatingAdCards({
      config: cfg({ maxCount: 4, items: [
        { id: 'ai-generated/menu/m1.webp', type: 'ai' as const, order: 0, enabled: true },
        { id: 'ai-generated/promo/p1.webp', type: 'ai' as const, order: 1, enabled: true },
        { id: 'ai-generated/festival/f1.webp', type: 'ai' as const, order: 2, enabled: true },
        { id: 'ai-generated/legacy.webp', type: 'ai' as const, order: 3, enabled: true },
      ] }),
      catalog: { ...emptyCatalog, ai },
      todayKey: TODAY,
    })
    expect(out.map((c) => c.sourceType)).toEqual(['ai', 'ai', 'ai', 'ai'])
    expect(out.map((c) => c.href)).toEqual(['/menu', '/promotions', '/promotions', '/promotions'])
    expect(out[0].image).toBe('ai-menu')
  })

  it('ai: override title/description/image จาก item ได้เหมือนแหล่งอื่น', () => {
    const out = resolveFloatingAdCards({
      config: cfg({ items: [{ id: 'ai-generated/promo/p1.webp', type: 'ai', order: 0, enabled: true, title: 'ภาพที่เลือกเอง', description: 'คำอธิบาย', image: 'override-img' }] }),
      catalog: { ...emptyCatalog, ai: [{ id: 'ai-generated/promo/p1.webp', name: 'p1.webp', url: 'ai-promo' }] },
      todayKey: TODAY,
    })
    expect(out[0]).toMatchObject({ sourceType: 'ai', title: 'ภาพที่เลือกเอง', description: 'คำอธิบาย', image: 'override-img' })
  })

  it('ai: ไม่มีไฟล์ใน catalog.ai = ไม่มีการ์ด (ไม่ fallback รูปอื่น)', () => {
    const out = resolveFloatingAdCards({
      config: cfg({ items: [{ id: 'ai-generated/promo/x.webp', type: 'ai', order: 0, enabled: true }] }),
      catalog: { ...emptyCatalog, ai: [] },
      todayKey: TODAY,
    })
    expect(out).toEqual([])
  })
})