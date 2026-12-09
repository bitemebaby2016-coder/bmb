// ============================================
// Bite Me Baby — R154: Add-on Library API + source contract
// - importAddonsFromProducts idempotent (dedupe กลุ่มตามชื่อ + ลิงก์ซ้ำ) ด้วย fake supabase จริง
// - source contract: ชิปมีใน manager/การ์ดเมนู · inline editor ถูกนำออก · read-only guard ·
//   compose เป็นผู้เขียน products.addons เท่านั้น
// ============================================
import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── fake supabase (in-memory) สำหรับทดสอบ import จริง ──
const h = vi.hoisted(() => {
  type Row = Record<string, any>
  const tables: Record<string, Row[]> = { addon_groups: [], addons: [], product_addon_groups: [], products: [] }
  function q(table: string) {
    let rows: Row[] = tables[table]
    let mode: 'select' | 'insert' | 'update' | 'delete' = 'select'
    let payload: any = null
    let single = false
    let maybe = false
    let head = false
    const api: any = {
      select(_cols?: any, opts?: any) { if (opts && opts.head) head = true; return api },
      insert(r: any) { mode = 'insert'; payload = Array.isArray(r) ? r : [r]; return api },
      update(s: any) { mode = 'update'; payload = s; return api },
      delete() { mode = 'delete'; return api },
      eq(col: string, val: any) { rows = rows.filter((r) => String(r[col]) === String(val)); return api },
      order() { return api },
      single() { single = true; return api },
      maybeSingle() { maybe = true; return api },
      then(res: any, rej: any) { return Promise.resolve(run()).then(res, rej) },
    }
    async function run() {
      if (mode === 'insert') {
        const arr = (payload as Row[]).map((r) => ({ ...r }))
        tables[table].push(...arr)
        return { data: single ? arr[0] : arr, error: null }
      }
      if (mode === 'update') {
        for (const r of rows) Object.assign(r, payload)
        return { data: single || maybe ? (rows[0] ?? null) : rows, error: null }
      }
      if (mode === 'delete') {
        const del = new Set(rows)
        tables[table] = tables[table].filter((r) => !del.has(r))
        return { error: null }
      }
      if (head) return { data: null, error: null, count: rows.length }
      return { data: single || maybe ? (rows[0] ?? null) : rows, error: null }
    }
    return api
  }
  return { tables, from: (t: string) => q(t), reset() { for (const k of Object.keys(tables)) tables[k].length = 0 } }
})

vi.mock('@/lib/supabase', () => ({ supabase: { from: h.from } }))
vi.mock('@/lib/auditLog', () => ({ writeAuditLog: vi.fn() }))
vi.mock('@/lib/bmbAdminApi_products', () => ({
  resolveAdminTenantId: () => 'tenant-bmb-001',
  updateProduct: vi.fn(async () => ({ id: 'p1' })),
  getProducts: vi.fn(async () => (h.tables.products as any[]).length ? h.tables.products : [
    {
      id: 'p1', name: 'ส้มตำ', addons: [
        { id: 'a1', name: 'เพิ่มชีส', price: 15, type: 'checkbox', options: ['ปกติ', 'ชีสเพิ่ม'], max_selections: 1, option_prices: { ชีสเพิ่ม: 5 } },
      ],
    },
  ]),
}))

import { importAddonsFromProducts } from '@/lib/bmbAdminApi_addonLibrary'
import managerSrc from '../components/admin/AddonUpsellManager.tsx?raw'
import productsSrc from '../pages/admin/AdminProducts.tsx?raw'
import chipsSrc from '../components/admin/ProductAddonChips.tsx?raw'
import apiSrc from '../lib/bmbAdminApi_addonLibrary.ts?raw'
import composeSrc from '../lib/addonCompose.ts?raw'

describe('R154 importAddonsFromProducts — idempotent (JSON → library)', () => {
  beforeEach(() => { h.reset() })

  it('นำเข้าครั้งแรก = สร้างกลุ่ม/ตัวเลือก/ลิงก์ครบ', async () => {
    const r1 = await importAddonsFromProducts('tenant-bmb-001')
    expect(r1.groups).toBe(1)
    expect(r1.options).toBe(2)
    expect(r1.links).toBe(1)
    expect(h.tables.addon_groups).toHaveLength(1)
    expect(h.tables.addons).toHaveLength(2)
    expect(h.tables.product_addon_groups).toHaveLength(1)
  })

  it('นำเข้าซ้ำ = ไม่สร้างซ้ำ (0/0/0) — dedupe ชื่อกลุ่ม + ลิงก์เดิม', async () => {
    await importAddonsFromProducts('tenant-bmb-001')
    const r2 = await importAddonsFromProducts('tenant-bmb-001')
    expect(r2).toMatchObject({ groups: 0, options: 0, links: 0 })
    expect(h.tables.addon_groups).toHaveLength(1)
    expect(h.tables.addons).toHaveLength(2)
    expect(h.tables.product_addon_groups).toHaveLength(1)
  })
})

describe('R154 source contract — ชิป/คลัง/นำเข้า/อ่านอย่างเดียว + compose เขียนเดียว', () => {
  it('AddonUpsellManager มีชิปคลัง + ปุ่มบันทึก + นำเข้า + testid เดิมครบ', () => {
    expect(managerSrc).toContain('data-testid="addon-upsell-tab"')
    expect(managerSrc).toContain('data-testid="addon-zone"')
    expect(managerSrc).toContain('data-testid="upsell-zone"')
    expect(managerSrc).toContain('data-testid="addon-library"')
    expect(managerSrc).toContain('data-testid="addon-lib-chip"')
    expect(managerSrc).toContain('data-testid="addon-manager-save"')
    expect(managerSrc).toContain('data-testid="addon-lib-import"')
    expect(managerSrc).toContain('data-testid="upsell-save"')
    expect(managerSrc).toContain('data-testid="upsell-reset"')
    expect(managerSrc).toContain('data-testid="addon-upsell-readonly"')
    expect(managerSrc).toContain('/admin/products?tab=products&edit=')
  })

  it('AdminProducts ถอด inline AddonsEditor ออก + ใช้ชิปการ์ด ProductAddonChips', () => {
    expect(productsSrc).not.toContain('<AddonsEditor')
    expect(productsSrc).toContain('ProductAddonChips')
    expect(productsSrc).toContain("searchParams.get('edit')")
    expect(productsSrc).toContain('handleEditProduct(target)')
  })

  it('ProductAddonChips โหลดคลัง + ผูก/ถอด + เคารพสิทธิ์อ่านอย่างเดียว', () => {
    expect(chipsSrc).toContain('listAddonLibrary')
    expect(chipsSrc).toContain('linkGroup')
    expect(chipsSrc).toContain('unlinkGroup')
    expect(chipsSrc).toContain('canManage')
    expect(chipsSrc).toContain('data-testid="product-addon-chips"')
  })

  it('R180: dragstart ต้อง setData (ไม่งั้นเบราว์เซอร์ไม่ยิง drop → ลากไม่เคยบันทึก) + drop ล้มเหลวต้อง toast', () => {
    expect(chipsSrc).toContain("e.dataTransfer.setData('text/plain', groupId)")
    expect(chipsSrc).toContain('บันทึกลำดับไม่สำเร็จ')
    // container-level drop fallback กันปล่อยพลาดแถวแล้วเงียบ
    expect(chipsSrc).toContain('onDrop={handleContainerDrop}')
    // ลำดับที่โชว์ = กติกาเดียวกับ compose (link.sort_order → group.sort_order → id)
    expect(chipsSrc).toContain('groupSortById')
  })

  it('API: compose เป็นผู้เขียน products.addons ผ่าน recompose · import มี dedupe markers', () => {
    expect(apiSrc).toContain('composeProductAddons')
    expect(apiSrc).toContain('recomposeProductAddons')
    expect(apiSrc).toContain('groupsByName')
    expect(apiSrc).toContain('const linked = new Set')
    expect(composeSrc).toContain('export function composeProductAddons')
  })

  it('R180 API: ผูกกลุ่มใหม่ไม่ระบุ sortOrder = ต่อท้ายลำดับเดิม (max+1 · ห้ามแปะ 0 ซ้ำ)', () => {
    expect(apiSrc).toContain('insertSort')
    expect(apiSrc).toContain("if (opts?.sortOrder === undefined)")
  })

  it('UI ไม่มีคำว่า “ท็อปปิ้ง”/🧁 (R153 คงเดิม)', () => {
    for (const src of [managerSrc, productsSrc, chipsSrc]) {
      expect(src).not.toContain('ท็อปปิ้ง')
      expect(src).not.toContain('🧁')
    }
  })
})