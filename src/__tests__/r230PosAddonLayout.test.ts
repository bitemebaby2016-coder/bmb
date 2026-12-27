// ============================================
// Bite Me Baby — R230 tests (Owner live feedback 2026-12-25 จากภาพ POS จริง)
// ภาพต้นเรื่อง: แถวรายการขายบีบชื่อเมนูจนแตกตัวอักษรทีละตัว (ปุ่ม −/ช่อง/＋/ราคา/✕ อัดแถวเดียว)
//  → R230 จัดแถวใหม่: บรรทัด 1 = ชื่อเต็ม+แอดออน+✕ · บรรทัด 2 = − จำนวน + ราคา
// และ POS ต้องผูกแอดออนได้แบบเว็บ (radio/checkbox/text)
// R239 (Owner 2026-12-27): สั่งซิงก์อัพเซลเพิ่ม — สัญญา "ห้ามมี upsell" ในไฟล์นี้ถูก supersede
//   โดย r239PosCatalogSync (resolver ตัวเดียวกับเว็บ) · สัญญาเดิมที่เหลือในไฟล์นี้คงไว้ทั้งหมด
//   ราคาพรีวิวใช้ helper ชุดเดียวกับเว็บ (addonDisplay/addonMarginGuard) — server คิดเงินจริงเสมอ
// ============================================
import { describe, it, expect } from 'vitest'
import { addonSelectionsPrice, addOnSummaryText, resolveAddOnLines } from '@/lib/addonDisplay'
import { effectiveAddonPrice } from '@/lib/addonMarginGuard'
import type { Product, ProductAddon } from '@/types'
import adminPosSrc from '@/pages/admin/AdminPos.tsx?raw'

const groups: ProductAddon[] = [
  { id: 'ag-radio', product_id: 'p1', name: 'ระดับความเผ็ด', price: 0, type: 'radio', options: ['ไม่เผ็ด', 'เผ็ดน้อย'], max_selections: 1 } as ProductAddon,
  { id: 'ag-check', product_id: 'p1', name: 'ท็อปปิ้ง', price: 15, promo_price: 10, type: 'checkbox', options: ['ไข่ต้ม', 'ไข่ดอง'], max_selections: 2, option_prices: { 'ไข่ต้ม': 12, 'ไข่ดอง': 20 } } as unknown as ProductAddon,
  { id: 'ag-text', product_id: 'p1', name: 'หมายเหตุแอดออน', price: 5, type: 'text', options: [], max_selections: 1 } as ProductAddon,
]
const product = { id: 'p1', name: 'ข้าวมันไก่ทดสอบชื่อยาวมาก', price: 79, addons: groups } as unknown as Product

describe('R230 · ราคาแอดออน POS = ชุดเดียวกับเว็บ (helper เดียว ไม่คำนวณซ้ำ)', () => {
  it('option_prices ทับราคากลุ่ม · promo_price ทับราคาปกติ (mirror server compute_addons_price)', () => {
    const check = groups[1]
    expect(addonSelectionsPrice(check, ['ไข่ต้ม'])).toBe(12)
    expect(addonSelectionsPrice(check, ['ไข่ต้ม', 'ไข่ดอง'])).toBe(32)
    expect(effectiveAddonPrice(check)).toBe(10) // promo ทับ 15
    expect(addonSelectionsPrice(groups[0], ['เผ็ดน้อย'])).toBe(0) // กลุ่มฟรี
  })

  it('สรุปบรรทัดพร้อมราคาต่อหน่วยตรงกัน (radio ฟรี + checkbox option_prices)', () => {
    const lines = resolveAddOnLines(product, {
      addOns: [
        { addonId: 'ag-radio', selections: ['เผ็ดน้อย'] },
        { addonId: 'ag-check', selections: ['ไข่ต้ม', 'ไข่ดอง'] },
      ],
    }, 2)
    expect(lines.reduce((s, l) => s + l.linePrice, 0)).toBe(32) // ต่อหน่วย
    const text = addOnSummaryText({
      product,
      customizations: { addOns: [{ addonId: 'ag-check', selections: ['ไข่ต้ม'] }] },
    })
    expect(text).toContain('ท็อปปิ้ง')
    expect(text).toContain('ไข่ต้ม')
  })
})

describe('R230 · โครงสร้าง POS (source contract)', () => {
  it('แถวรายการ 2 บรรทัด: ชื่อเต็มแถวตัวเอง + ปุ่มอยู่แถวถัดไป (ไม่บีบชื่อ)', () => {
    expect(adminPosSrc).toContain('data-testid={`pos-line-${idx}`}')
    expect(adminPosSrc).toContain("overflowWrap: 'anywhere'")
    expect(adminPosSrc).toContain('data-testid={`pos-line-addons-${idx}`}')
    // เลิกโครงเก่า: ชื่อยัดแถวเดียวกับ −/input/＋/ราคา/✕
    expect(adminPosSrc).not.toContain('className="flex items-center gap-2 py-1 border-b border-brand-border"')
  })

  it('กล่องแอดออน: radio/checkbox/text + เพดานเลือก + หมายเหตุรายเมนู (R239 supersede เฉพาะส่วน upsell)', () => {
    expect(adminPosSrc).toContain('data-testid="pos-addon-dialog"')
    expect(adminPosSrc).toContain('data-testid={`pos-addon-radio-${a.id}-${opt}`}')
    expect(adminPosSrc).toContain('data-testid={`pos-addon-check-${a.id}-${opt}`}')
    expect(adminPosSrc).toContain('data-testid={`pos-addon-text-${a.id}`}')
    expect(adminPosSrc).toContain('data-testid="pos-addon-notice"')
    expect(adminPosSrc).toContain('data-testid="pos-addon-confirm"')
    // R239: อัพเซลซิงก์เว็บแล้ว — ห้ามมีข้อความล็อกเก่า "ไม่มีเมนูแนะนำ" และห้ามใช้ตัวตัดสินของเว็บตรง ๆ
    // (POS ต้องผ่าน resolvePosUpsell ชุดเดียวกับ resolveUpsellProducts เท่านั้น — ดู r239PosCatalogSync)
    expect(adminPosSrc).not.toContain('ไม่มีเมนูแนะนำ')
    expect(adminPosSrc).not.toContain('pickRecommendations')
    expect(adminPosSrc).toContain('resolvePosUpsell(')
    expect(adminPosSrc).toContain('data-testid="pos-upsell-section"')
  })

  it('เมนูไม่มีแอดออนเปิดขายและไม่มีอัปเซล = เพิ่มบรรทัดตรง ๆ (จิ้มซ้ำ +1) · มีแอดออน = เปิดกล่องก่อน', () => {
    expect(adminPosSrc).toContain('function openProduct(p: PosProduct)')
    // R239: เกรด "เปิดขาย" ใช้ posActiveAddonGroups (is_active !== false เรียง sort_order) แหล่งเดียว
    expect(adminPosSrc).toContain('posActiveAddonGroups(p)')
    expect(adminPosSrc).toContain('onClick={() => openProduct(p)}')
    expect(adminPosSrc).toContain('!l.addOns?.length && !l.note')
  })

  it('ส่งออเดอร์: options.addOns + special_request ต่อบรรทัด (Order Hub เดิม · server คิดเงินจริง)', () => {
    expect(adminPosSrc).toContain('addOns: l.addOns')
    expect(adminPosSrc).toContain('addOnTotal: Number(((l.addOnUnitPrice ?? 0) * l.quantity).toFixed(2))')
    expect(adminPosSrc).toContain("options: (l.addOns?.length || l.note)")
    // R231: พิมพ์อ่านแถวจริงจากศูนย์ออเดอร์ (customizations มาจาก order_items จริง ไม่ประกอบจาก state)
    // R236: แถวจริงนั้นคือ printRow หลัง refetch ค่าตกลงแล้ว (ไม่ใช่ confirmedRow ก่อนบันทึก)
    expect(adminPosSrc).toContain('buildPrintOrderData({ ...printRow, delivery_shift: shift })')
    expect(adminPosSrc).toContain('const full = await getOrder(result.order_number)')
  })

  it('ยอดรวม POS = (ราคาเมนู + แอดออน/หน่วย) × จำนวน', () => {
    expect(adminPosSrc).toContain('(Number(l.product.price) + (l.addOnUnitPrice ?? 0)) * l.quantity')
    expect(adminPosSrc).toContain('addonSelectionsPrice(a, sel)')
    expect(adminPosSrc).toContain('effectiveAddonPrice(a)')
  })
})
