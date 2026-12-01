// ============================================
// Bite Me Baby — AI Upsell Context tests (R160 · G7)
// Offline, pure — ตรวจว่า buildUpsellContext สร้างบรรทัดจาก upsell_config จริง
// ============================================

import { describe, it, expect } from 'vitest'
import type { Product } from '@/types'
import { buildUpsellContext } from '@/lib/aiUpsellContext'
import { DEFAULT_UPSELL_CONFIG, type UpsellConfig } from '@/lib/upsellConfig'

function prod(id: string, name: string, price: number, category_id = 'c1'): Product {
  return { id, name, price, category_id, is_available: true, is_featured: false } as Product
}

const catalog: Product[] = [
  prod('main', 'ข้าวกะเพรา', 60, 'main'),
  prod('a', 'ไข่ดาว', 15, 'addon'),
  prod('b', 'น้ำเปล่า', 10, 'drink'),
  prod('c', 'ชาเย็น', 25, 'drink'),
]

describe('R160 · buildUpsellContext (AI เห็น upsell ที่แอดมินตั้ง)', () => {
  it('ไม่มี config = คืน "" (ไม่ยัด upsell)', () => {
    expect(buildUpsellContext([catalog[0]], catalog, null)).toBe('')
  })

  it('ตะกร้าว่าง = คืน ""', () => {
    expect(buildUpsellContext([], catalog, DEFAULT_UPSELL_CONFIG)).toBe('')
  })

  it('auto mode: แนะนำสินค้าหมวดอื่น (ไม่ซ้ำตะกร้า) + ราคาจริง', () => {
    const cfg: UpsellConfig = { ...DEFAULT_UPSELL_CONFIG, mode: 'auto', maxItems: 3 }
    const line = buildUpsellContext([catalog[0]], catalog, cfg)
    expect(line).toContain('UPSELL')
    expect(line).toContain('ไข่ดาว 15฿')
    expect(line).toContain('ชาเย็น 25฿')
    // ห้ามแนะนำสินค้าในตะกร้าเอง
    expect(line).not.toContain('ข้าวกะเพรา')
  })

  it('manual mode: ใช้เฉพาะ productIds ที่ตั้งไว้', () => {
    const cfg: UpsellConfig = {
      ...DEFAULT_UPSELL_CONFIG,
      mode: 'manual',
      productIds: ['b'],
      maxItems: 6,
    }
    const line = buildUpsellContext([catalog[0]], catalog, cfg)
    expect(line).toContain('น้ำเปล่า 10฿')
    expect(line).not.toContain('ไข่ดาว')
  })

  it('perProduct: ผูกกับเมนูหลักที่ระบุเท่านั้น', () => {
    const cfg: UpsellConfig = {
      ...DEFAULT_UPSELL_CONFIG,
      mode: 'auto',
      perProduct: { main: ['c'] },
      maxItems: 6,
    }
    const line = buildUpsellContext([catalog[0]], catalog, cfg)
    expect(line).toContain('ชาเย็น 25฿')
    expect(line).not.toContain('ไข่ดาว')
  })

  it('disabledIds: ตัดสินค้าที่ปิดออกจากผลแนะนำ', () => {
    const cfg: UpsellConfig = {
      ...DEFAULT_UPSELL_CONFIG,
      mode: 'auto',
      disabledIds: ['a'],
      maxItems: 6,
    }
    const line = buildUpsellContext([catalog[0]], catalog, cfg)
    expect(line).not.toContain('ไข่ดาว')
    expect(line).toContain('ชาเย็น')
  })

  it('ไม่มีอะไรแนะนำได้ = คืน "" (เช่น ตะกร้ามีทุกอย่างแล้ว)', () => {
    const cfg: UpsellConfig = { ...DEFAULT_UPSELL_CONFIG, mode: 'auto', maxItems: 6 }
    // ตะกร้ามีสินค้าครบทุกตัว → resolve คืนว่าง
    const line = buildUpsellContext(catalog, catalog, cfg)
    expect(line).toBe('')
  })
})