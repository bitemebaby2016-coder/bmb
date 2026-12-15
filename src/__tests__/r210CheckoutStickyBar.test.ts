// ============================================
// Bite Me Baby — UXSWEEP P2-3 (R210) แถบยืนยันสั่งซื้อมือถือในหน้า Checkout
//   เดิม: ปุ่มยืนยันอยู่ท้ายฟอร์มยาว (ที่อยู่/รอบส่ง/ช่องทางชำระเงิน/สรุป) ลูกค้ามือถือ
//   ต้องเลื่อนสุดจึงกดสั่งซื้อได้ แม้กรอกครบตั้งแต่ต้นหน้า
//   แก้: CheckoutStickyBar (จอ <lg) โชว์ยอดรวม + ปุ่มที่ผูก handler/disabled/label
//   ชุดเดียวกับปุ่มหลัก (คำนวณ label ที่ parent ครั้งเดียว ส่งเป็น prop) และ publish
//   ความสูงเข้า --bmb-sticky-h แบบ StickyCartBar ให้ Footer clearance หลบอัตโนมัติ
// ============================================
import { describe, it, expect } from 'vitest'
import checkoutSrc from '../pages/CheckoutPage.tsx?raw'

describe('R210 P2-3 — Checkout มีแถบยืนยันมือถือผูกปุ่มหลักชุดเดิม', () => {
  it('CheckoutStickyBar เป็น component แยก publish --bmb-sticky-h + cleanup unmount', () => {
    expect(checkoutSrc).toContain('function CheckoutStickyBar(')
    expect(checkoutSrc).toContain("document.documentElement.style.setProperty('--bmb-sticky-h'")
    expect(checkoutSrc).toContain("document.documentElement.style.removeProperty('--bmb-sticky-h')")
    expect(checkoutSrc).toContain('data-testid="checkout-sticky-bar"')
    expect(checkoutSrc).toContain('data-testid="checkout-sticky-place-order"')
  })

  it('ปุ่มในแถบใช้ handler + disabled ชุดเดียวกับปุ่มหลัก และแสดงยอดรวม', () => {
    expect(checkoutSrc).toContain('onPlaceOrder={() => void handlePlaceOrder()}')
    expect(checkoutSrc).toContain('disabled={isProcessing || !selectedRoundId}')
    expect(checkoutSrc).toContain('data-testid="checkout-sticky-total"')
    // ปุ่มหลักเดิมยังอยู่ครบ ไม่ถูกแทนที่
    expect(checkoutSrc).toContain('data-testid="place-order"')
    expect(checkoutSrc).toContain('onClick={handlePlaceOrder}')
  })

  it('แถบโชว์เฉพาะจอ <lg และลอยเหนือ BottomNav ด้วยตัวแปรวัดจริง', () => {
    expect(checkoutSrc).toContain('lg:hidden fixed inset-x-0 z-40')
    expect(checkoutSrc).toContain("bottom: 'var(--bmb-bottom-nav-h, 0px)'")
  })
})
