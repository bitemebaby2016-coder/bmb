// ============================================
// Bite Me Baby — QR-to-Cart (?add=) contract + additive landing decisions
// ============================================
// Owner-approved 2026-12-12: QR รายเมนู = ADDITIVE (เพิ่มลงตะกร้าเดิม ห้าม clearCart)
// แยกจาก ?cart= ที่เป็น REPLACE (Social AI) โดยสิ้นเชิง — เทสต์ชุดนี้ล็อก:
//  1) URL contract: b64url {v:1,id} เท่านั้น (ไม่มีราคา/PII) + domain canonical
//  2) decode strict + ถอด % double-encode ได้ (สแกน/คัดลอกข้ามแอป)
//  3) resolveQrLanding: bare add / เปิด builder เมื่อมีแอดออน / ถามยืนยันเมื่อซ้ำ / unavailable
//  4) mode derive จาก deriveOrderMode canonical (ห้าม hardcode)
//  5) wiring ใน Layout: handler ?add= แยก effect, strip param, เรียก addItem ตรง
//     และห้ามแตะพฤติกรรม ?cart= (clearCart ต้องอยู่เฉพาะ effect เดิม)
//  6) Admin panel: ใช้ qrProductUrl + gate เมนูสั่งไม่ได้
// ============================================

import { describe, it, expect, beforeEach } from 'vitest'
import {
  encodeQrParam,
  decodeQrParam,
  normalizeQrParam,
  qrProductUrl,
  hasActiveAddons,
  isQrProductOrderable,
  findQrExistingLine,
  resolveQrLanding,
  QR_CANONICAL_ORIGIN,
} from '@/lib/qrCartLink'
import { useCartStore } from '@/store/cartStore'
import type { Product } from '@/types'
import layoutSrc from '../components/layout/Layout.tsx?raw'
import panelSrc from '../components/admin/ProductQrPanel.tsx?raw'
import checkoutSrc from '../pages/CheckoutPage.tsx?raw'
import cartPageSrc from '../pages/CartPage.tsx?raw'
import adminProductsSrc from '../pages/admin/AdminProducts.tsx?raw'

const prod = (id: string, over: Partial<Product> = {}) =>
  ({
    id, name: `menu-${id}`, price: 79, description: '', category_id: 'cat-1', image_url: '',
    is_available: true, is_featured: false, is_preorder: false, prep_minutes: 10,
    sort_order: 0, created_at: '', addons: [], ...over,
  }) as unknown as Product

const addonGroup = { id: 'ag-1', name: 'ไข่เพิ่ม', type: 'checkbox', options: ['ไข่ดาว'], max_selections: 1, price: 10, is_active: true }

beforeEach(() => {
  useCartStore.getState().clearCart()
})

describe('QR URL contract (?add=)', () => {
  it('round-trip: encode → decode ได้ id เดิม', () => {
    expect(decodeQrParam(encodeQrParam('prod-abc-123'))).toBe('prod-abc-123')
  })

  it('payload มีแค่ v+id — ไม่มีราคา/PII/ฟิลด์ธุรกิจอื่น', () => {
    const raw = encodeQrParam('p-1')
    const json = JSON.parse(Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))
    expect(Object.keys(json).sort()).toEqual(['id', 'v'])
    expect(json.id).toBe('p-1')
  })

  it('id ว่าง → encode คืน empty และ URL ไม่พ่วง param', () => {
    expect(encodeQrParam('  ')).toBe('')
    expect(qrProductUrl('')).toBe(`${QR_CANONICAL_ORIGIN}/shop`)
  })

  it('URL ใช้ canonical production domain + param ?add=', () => {
    const url = qrProductUrl('p-9')
    expect(url.startsWith('https://biteme-baby.com/shop?add=')).toBe(true)
    expect(decodeQrParam(new URL(url).searchParams.get('add'))).toBe('p-9')
  })

  it('decode strict: ค่าผิดรูป/version ผิด/id ว่าง = null', () => {
    expect(decodeQrParam(null)).toBeNull()
    expect(decodeQrParam('')).toBeNull()
    expect(decodeQrParam('not-base64-json!!!')).toBeNull()
    const wrongV = Buffer.from(JSON.stringify({ v: 2, id: 'p-1' }), 'utf8').toString('base64url')
    expect(decodeQrParam(wrongV)).toBeNull()
    const emptyId = Buffer.from(JSON.stringify({ v: 1, id: ' ' }), 'utf8').toString('base64url')
    expect(decodeQrParam(emptyId)).toBeNull()
  })

  it('normalize ถอด % double-encode ได้ (เคสคัดลอกข้ามแอป)', () => {
    const enc = encodeQrParam('p-dup')
    const mangled = encodeURIComponent(encodeURIComponent(enc.replace(/-/g, '%2D')))
    expect(normalizeQrParam(mangled)).toBe('p-dup')
    expect(normalizeQrParam(enc)).toBe('p-dup')
  })
})

describe('resolveQrLanding — additive decisions', () => {
  it('เมนูไม่มีแอดออน + ตะกร้าว่าง → add-bare (SAME_DAY ตามสิทธิ์จริง)', () => {
    expect(resolveQrLanding(prod('a'), [])).toEqual({ kind: 'add-bare', mode: 'SAME_DAY' })
  })

  it('เมนู preorder-only → add-bare เป็น PRE_ORDER (derive ไม่ hardcode)', () => {
    const p = prod('a', { available_same_day: false, available_preorder: true, is_preorder: true } as Partial<Product>)
    expect(resolveQrLanding(p, [])).toEqual({ kind: 'add-bare', mode: 'PRE_ORDER' })
  })

  it('เมนูมีแอดออนเปิดขาย → open-builder (ห้าม bypass ตัวเลือก)', () => {
    const p = prod('a', { addons: [addonGroup] } as unknown as Partial<Product>)
    expect(resolveQrLanding(p, [])).toEqual({ kind: 'open-builder', mode: 'SAME_DAY' })
  })

  it('แอดออนกลุ่มปิด (is_active=false) อย่างเดียว → ไม่นับเป็นตัวเลือก add-bare ได้', () => {
    const p = prod('a', { addons: [{ ...addonGroup, is_active: false }] } as unknown as Partial<Product>)
    expect(hasActiveAddons(p)).toBe(false)
    expect(resolveQrLanding(p, []).kind).toBe('add-bare')
  })

  it('บรรทัดเดียวกันมีในตะกร้าแล้ว → confirm-duplicate พร้อมจำนวนเดิม', () => {
    useCartStore.getState().addItem(prod('a'), 2, {}, 'SAME_DAY')
    const action = resolveQrLanding(prod('a'), useCartStore.getState().items)
    expect(action).toEqual({ kind: 'confirm-duplicate', mode: 'SAME_DAY', existingQty: 2 })
  })

  it('เมนูเดิมแต่คนละโหมด = คนละบรรทัด ไม่ใช่ duplicate', () => {
    useCartStore.getState().addItem(prod('a'), 1, {}, 'PRE_ORDER')
    expect(resolveQrLanding(prod('a'), useCartStore.getState().items)).toEqual({ kind: 'add-bare', mode: 'SAME_DAY' })
  })

  it('เมนูเดิม options ต่าง = แยกบรรทัด (findQrExistingLine ไม่ชน)', () => {
    useCartStore.getState().addItem(prod('a'), 1, { topping: ['ไข่'] }, 'SAME_DAY')
    expect(findQrExistingLine(useCartStore.getState().items, 'a', 'SAME_DAY', { topping: ['หอม'] })).toBeNull()
    expect(findQrExistingLine(useCartStore.getState().items, 'a', 'SAME_DAY', { topping: ['ไข่'] })).not.toBeNull()
  })

  it('ใช้ไม่ได้ทุกแบบ → unavailable และห้ามแตะตะกร้า', () => {
    useCartStore.getState().addItem(prod('keep'), 1, {}, 'SAME_DAY')
    const items = useCartStore.getState().items
    expect(resolveQrLanding(null, items).kind).toBe('unavailable')
    expect(resolveQrLanding(prod('x', { is_available: false }), items).kind).toBe('unavailable')
    expect(resolveQrLanding(prod('x', { archived: true } as Partial<Product>), items).kind).toBe('unavailable')
    expect(resolveQrLanding(prod('x', { available_same_day: false, available_preorder: false, is_preorder: false } as Partial<Product>), items).kind).toBe('unavailable')
    expect(isQrProductOrderable(prod('ok'))).toBe(true)
    // ตะกร้าเดิมยังอยู่ครบ
    expect(useCartStore.getState().items).toHaveLength(1)
    expect(useCartStore.getState().items[0].product.id).toBe('keep')
  })

  it('additive จริง: A แล้ว B ลงตะกร้าเดียวกันโดยไม่ลบ A', () => {
    useCartStore.getState().addItem(prod('a'), 1, {}, 'SAME_DAY')
    const actionB = resolveQrLanding(prod('b'), useCartStore.getState().items)
    expect(actionB.kind).toBe('add-bare')
    if (actionB.kind === 'add-bare') useCartStore.getState().addItem(prod('b'), 1, {}, actionB.mode)
    const ids = useCartStore.getState().items.map((i) => i.product.id)
    expect(ids).toEqual(['a', 'b'])
  })
})

describe('Layout wiring — additive แยกจาก ?cart= REPLACE', () => {
  it('มี handler ?add= แยก + strip param + เรียก resolveQrLanding', () => {
    expect(layoutSrc).toContain("sp.has('add')")
    expect(layoutSrc).toContain('resolveQrLanding')
    expect(layoutSrc).toContain("url.searchParams.delete('add')")
    expect(layoutSrc).toContain('QrDuplicateConfirm')
  })

  it('handler QR เรียก addItem ตรงและไม่มี clearCart ใน effect ?add=', () => {
    const qrEffectStart = layoutSrc.indexOf("sp.has('add')")
    const qrEffectEnd = layoutSrc.indexOf('// Header hide-on-scroll', qrEffectStart)
    expect(qrEffectStart).toBeGreaterThan(-1)
    expect(qrEffectEnd).toBeGreaterThan(qrEffectStart)
    const qrBlock = layoutSrc.slice(qrEffectStart, qrEffectEnd)
    expect(qrBlock).not.toContain('clearCart')
    // effect ส่งทุกการลงตะกร้าผ่าน doQrAdd ตัวเดียว (ข้างในเรียก cartStore.addItem ตรง)
    expect(qrBlock).toContain('doQrAdd')
    const doQrAddStart = layoutSrc.indexOf('function doQrAdd')
    expect(layoutSrc.slice(doQrAddStart, doQrAddStart + 400)).toContain('addItem')
  })

  it('?cart= REPLACE เดิมยังอยู่: clearCart ก่อนเติมใน effect เดิม', () => {
    const cartEffect = layoutSrc.slice(layoutSrc.indexOf("searchParams.get('cart')"), layoutSrc.indexOf("sp.has('add')"))
    expect(cartEffect).toContain('clearCart()')
  })

  it('สำเร็จแล้วเปิดตะกร้า (setCheckoutOpen + navigate /cart)', () => {
    expect(layoutSrc).toContain("navigate('/cart')")
    expect(layoutSrc).toContain('setCheckoutOpen(true)')
  })
})

describe('Checkout continuity + Admin wiring', () => {
  it('Checkout มีปุ่มเพิ่มเมนูอื่นกลับไป /menu โดยไม่ล้างตะกร้า', () => {
    expect(checkoutSrc).toContain('data-testid="checkout-add-more"')
    expect(checkoutSrc).toContain('to="/menu"')
  })

  it('Cart มีปุ่มเพิ่มเมนูอื่น', () => {
    expect(cartPageSrc).toContain('data-testid="cart-add-more"')
  })

  it('Admin panel ใช้ qrCartLink + gate เมนูสั่งไม่ได้ + download/print', () => {
    expect(panelSrc).toContain('qrProductUrl')
    expect(panelSrc).toContain('isQrProductOrderable')
    expect(panelSrc).toContain('data-testid="qr-download"')
    expect(panelSrc).toContain('data-testid="qr-print"')
    expect(panelSrc).toContain('data-testid="qr-preview"')
  })

  it('AdminProducts ต่อปุ่ม QR รายเมนูเข้า panel', () => {
    expect(adminProductsSrc).toContain('ProductQrPanel')
    expect(adminProductsSrc).toContain('admin-qr-open-')
  })
})
