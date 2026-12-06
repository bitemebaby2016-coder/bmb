// ============================================
// R179 — ห้ามสินค้าจากหมวดเดียวกันแสดงติดกัน (เธียเตอร์ + เซกชันเมนูแนะนำ)
// Owner 2026-12-06: "การขึ้นแสดงของเธียเตอร์และเซ็กชั่นเมนูแนะนำ ห้ามให้สินค้าจากหมวดเดียวกันแสดงอยู่ติดกัน"
// ล็อก pure helper + การประยุกต์ใช้ใน resolvePopularItems / pickTheaterStage
// ============================================
import { describe, expect, it } from 'vitest'
import { diversifyByCategory } from '@/lib/categoryDiversity'
import { resolvePopularItems, DEFAULT_HOME_POPULAR, type HomePopularConfig } from '@/lib/homePopular'
import { pickTheaterStage } from '@/lib/theaterStage'
import type { Product, ProductCategory } from '@/types'

function prod(id: string, over: Partial<Product> = {}): Product {
  return {
    id,
    name: `เมนู ${id}`,
    description: '',
    price: 100,
    category_id: 'cat-a',
    image_url: '',
    is_available: true,
    is_featured: false,
    is_preorder: false,
    prep_minutes: 10,
    sort_order: 0,
    created_at: '',
    ...over,
  } as Product
}

function cat(id: string, over: Partial<ProductCategory> = {}): ProductCategory {
  return { id, name: id, slug: id, icon: '🍜', sort_order: 0, is_active: true, ...over }
}

const cfg = (over: Partial<HomePopularConfig> = {}): HomePopularConfig => ({
  ...DEFAULT_HOME_POPULAR,
  productIds: [],
  disabledIds: [],
  ...over,
})

/** ไม่มีคู่ที่ติดกันแล้วหมวดเดียวกัน */
function expectNoAdjacentSameCategory(items: Array<{ category_id?: string | null }>) {
  for (let i = 1; i < items.length; i++) {
    const prev = items[i - 1].category_id
    const cur = items[i].category_id
    // รายการไร้หมวด (null/'' ) ไม่ถือว่าเป็นหมวดเดียวกัน
    if (prev && cur) expect(cur).not.toBe(prev)
  }
}

describe('R179 · diversifyByCategory (pure helper)', () => {
  it('จัดลำดับกระจายหมวด ไม่มีหมวดเดียวกันติดกัน + คงสมาชิกครบ', () => {
    const input = [
      prod('a1', { category_id: 'a' }),
      prod('a2', { category_id: 'a' }),
      prod('b1', { category_id: 'b' }),
      prod('b2', { category_id: 'b' }),
      prod('c1', { category_id: 'c' }),
    ]
    const out = diversifyByCategory(input, (p) => p.category_id)
    expect(out.map((p) => p.id).sort()).toEqual(input.map((p) => p.id).sort())
    expectNoAdjacentSameCategory(out)
  })

  it('หมวดเดียวหมด (เลี่ยงไม่ได้) → คงลำดับเดิม', () => {
    const input = [prod('a1', { category_id: 'a' }), prod('a2', { category_id: 'a' }), prod('a3', { category_id: 'a' })]
    const out = diversifyByCategory(input, (p) => p.category_id)
    expect(out.map((p) => p.id)).toEqual(['a1', 'a2', 'a3'])
  })

  it('รายการไม่มีหมวด (null/…) ไม่ถูกจับว่าหมวดเดียวกัน', () => {
    const input = [
      prod('x', { category_id: null as unknown as string }),
      prod('y', { category_id: '' }),
      prod('z', { category_id: 'a' }),
    ]
    const out = diversifyByCategory(input, (p) => p.category_id)
    expect(out).toHaveLength(3)
    expectNoAdjacentSameCategory(out)
  })

  it('เหลือ 0–1 รายการ → คืนเดิม', () => {
    expect(diversifyByCategory([], (p: Product) => p.category_id)).toEqual([])
    const one = [prod('a1', { category_id: 'a' })]
    expect(diversifyByCategory(one, (p) => p.category_id).map((p) => p.id)).toEqual(['a1'])
  })
})

describe('R179 · เซกชันเมนูแนะนำ (resolvePopularItems) ไม่มีหมวดเดียวกันติดกัน', () => {
  const cats = [cat('cat-a'), cat('cat-b'), cat('cat-c')]

  it('สินค้าหลายหมวด → ลำดับโชว์ไม่มีหมวดเดียวกันติดกัน', () => {
    const products = [
      prod('a1', { category_id: 'cat-a', sort_order: 0 }),
      prod('a2', { category_id: 'cat-a', sort_order: 1 }),
      prod('a3', { category_id: 'cat-a', sort_order: 2 }),
      prod('b1', { category_id: 'cat-b', sort_order: 3 }),
      prod('b2', { category_id: 'cat-b', sort_order: 4 }),
      prod('c1', { category_id: 'cat-c', sort_order: 5 }),
    ]
    const out = resolvePopularItems(products, cats, cfg({ autoRotate: false, showCount: 10 }), Date.now(), {})
    expect(out.length).toBe(6)
    expectNoAdjacentSameCategory(out)
  })

  it('หมวดเดียว → คงลำดับเดิม (ไม่ทำอะไร)', () => {
    const products = [prod('a1'), prod('a2'), prod('a3')]
    const out = resolvePopularItems(products, cats, cfg({ autoRotate: false, showCount: 10 }), Date.now(), {})
    expect(out.map((p) => p.id)).toEqual(['a1', 'a2', 'a3'])
  })
})

describe('R179 · เธียเตอร์ (pickTheaterStage) ไม่มีหมวดเดียวกันติดกัน', () => {
  it('สินค้าหลายหมวดที่ผ่านกติกาเวที → ไม่มีหมวดเดียวกันติดกัน', () => {
    const products = [
      prod('a1', { category_id: 'cat-a' }),
      prod('a2', { category_id: 'cat-a' }),
      prod('b1', { category_id: 'cat-b' }),
      prod('b2', { category_id: 'cat-b' }),
      prod('c1', { category_id: 'cat-c' }),
    ]
    const out = pickTheaterStage(products, {}, 10)
    expect(out.length).toBeGreaterThan(1)
    expectNoAdjacentSameCategory(out)
  })
})