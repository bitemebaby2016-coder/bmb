// ============================================
// Bite Me Baby — R233 tests (Owner live photo 2026-12-26)
// อาการสด: POS พิมพ์ออกมา "ผิดแนว" — ตัวหนังสือยุบ/ซ้อน อ่านไม่ได้
// พิสูจน์จากโค้ด: เทมเพลตที่ออกคือเทมเพลต 2 ของ POS จริง (50×30 แนวนอน)
// แต่ตัววาด PNG หมุนเฉพาะ "ตำแหน่ง" ข้อความ (rotatePosOps) แล้ววาดตัวตั้งตรง
// แนวนอนทับกันโดยไม่หมุนตัวอักษร และทาง HTML พึ่ง CSS rotate(-90deg)
// ซึ่งไดรเวอร์/QZ บางตัวไม่รองรับ/บีบรูป → แก้ให้หมุนทั้งผืนเป็นภาพจริง
// ============================================
import { describe, it, expect } from 'vitest'
import {
  POS_PX_W, POS_PX_H, posStickerVerticalPages, posStickerDrawPages, renderPosStickerPngPages,
} from '@/lib/stickerPos50x30'
import stickerPosSrc from '@/lib/stickerPos50x30.ts?raw'
import type { PrintOrderData } from '@/lib/printService'

const posOrder: PrintOrderData = {
  order_number: 'BMB-20261226-2330',
  customer_name: 'สมหญิง ใจดี',
  customer_phone: '081-234-5678',
  items: [{ product_name: 'ข้าวมันไก่', quantity: 2, unit_price: 89 }],
  total_amount: 178,
  delivery_fee: 0,
  delivery_address: 'รับที่ร้าน (Pickup)',
  special_instructions: 'รับที่ร้าน',
  order_mode: 'SAME_DAY',
  payment_method: 'cash_on_delivery',
  delivery_method: 'pickup',
  source_channel: 'POS',
}

const RECT_W = 354
const RECT_H = 591

describe('R233 · เทมเพลต 2 ต้องหมุนตัวอักษรจริง (ไม่ใช่หมุนแค่ตำแหน่ง)', () => {
  it('ผืนแนวตั้งก่อนหมุน: กว้าง 354 × ยาว 591 — ทุกข้อความอยู่ในผืนนี้', () => {
    const pages = posStickerVerticalPages(posOrder, new Date('2026-12-26T12:03:00+07:00'))
    expect(pages.length).toBeGreaterThanOrEqual(1)
    for (const page of pages) {
      const bg = page.find((o) => o.kind === 'rect') as { w: number; h: number } | undefined
      expect(bg?.w).toBe(RECT_W)
      expect(bg?.h).toBe(RECT_H)
      for (const op of page) {
        if (op.kind === 'text') {
          expect(op.x).toBeGreaterThanOrEqual(0)
          expect(op.x).toBeLessThanOrEqual(RECT_W)
          expect(op.y).toBeGreaterThanOrEqual(0)
          expect(op.y).toBeLessThanOrEqual(RECT_H)
        }
      }
    }
  })

  it('ตัววาด PNG หมุนทั้งผืนด้วย canvas rotate แล้วส่งภาพ 591×354 (ไม่ใช่ภาพตั้งตรง)', () => {
    expect(stickerPosSrc).toContain('canvas.width = VW')
    expect(stickerPosSrc).toContain('canvas.height = VH')
    expect(stickerPosSrc).toContain('octx.translate(POS_PX_W, 0)')
    expect(stickerPosSrc).toContain('octx.rotate(Math.PI / 2)')
    expect(stickerPosSrc).toContain('out.width = POS_PX_W')
    expect(stickerPosSrc).toContain('out.height = POS_PX_H')
  })

  it('ทางพิมพ์จริงใช้ผืนแนวตั้งก่อนหมุน — rotatePosOps ไม่ได้อยู่ในเส้นทาง render อีก', () => {
    const renderFn = stickerPosSrc.slice(stickerPosSrc.indexOf('export async function renderPosStickerPngPages'))
    expect(renderFn.slice(0, 600)).toContain('posStickerVerticalPages(')
    expect(renderFn.slice(0, 600)).not.toContain('posStickerDrawPages(')
    // compat: drawList เดิมคงอยู่ (เทสต์ขอบ/ของเก่า) แต่ไม่ใช่ตัววาดจริง
    expect(stickerPosSrc).toContain('export function posStickerDrawPages(')
  })

  it('HTML ทาง QZ/dialog ใช้ภาพหมุนแล้วเต็มหน้า 50×30 — ไม่พึ่ง CSS rotate ในทางหลัก', () => {
    const htmlFn = stickerPosSrc.slice(stickerPosSrc.indexOf('export async function buildPosStickerHtml'))
    expect(htmlFn.slice(0, 1800)).toContain('renderPosStickerPngPages(o, at)')
    expect(htmlFn.slice(0, 1800)).toContain('class="posimg"')
    expect(htmlFn.slice(0, 1800)).toContain('@page { size: ${POS_STICKER_W_MM}mm ${POS_STICKER_H_MM}mm; margin: 0; }')
  })

  it('ขนาดภาพปลายทางคงเดิม 591×354 ตรง pageSizePx ที่ส่งเครื่อง', () => {
    expect(POS_PX_W).toBe(591)
    expect(POS_PX_H).toBe(354)
    // compat rotatePosOps ยังให้ขอบผืนจริงถูก (เทสต์เดิมใช้ตรวจขอบ)
    const pages = posStickerDrawPages(posOrder, new Date('2026-12-26T12:03:00+07:00'))
    for (const page of pages) {
      for (const op of page) {
        if (op.kind === 'text') {
          expect(op.x).toBeGreaterThanOrEqual(0)
          expect(op.x).toBeLessThanOrEqual(POS_PX_W)
          expect(op.y).toBeGreaterThanOrEqual(0)
          expect(op.y).toBeLessThanOrEqual(POS_PX_H)
        }
      }
    }
  })

  it('render ปลายทางคืน PNG จริงเมื่อมี canvas (jsdom ไม่มี = โยนชัด ไม่คืนภาพว่างเงียบ)', async () => {
    // jsdom ไม่มี canvas 2d → rasterize ต้องโยนคำไทยชัด (caller ตก fallback อย่างซื่อสัตย์)
    await expect(renderPosStickerPngPages(posOrder, new Date('2026-12-26T12:03:00+07:00'))).rejects.toThrow(/canvas 2d/)
  })
})
