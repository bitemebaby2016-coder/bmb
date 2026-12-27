// ============================================
// Bite Me Baby — R236 tests (Owner 2026-12-27 live-test ภาพสด + ทาง A):
// "POS พริ้นท์สติกเกอร์ ไม่ต้องบังคับที่อยู่ไม่ใช่เหรอ" + "ค่าขนส่งคิดจากระบบหลัก
//  ถ้าไม่เพิ่มกฎนอกเวลานอกระยะทางตกลงค่าขนส่งเอง ถ้าพิมพ์ใส่คือมีค่าส่ง
//  ไม่ได้พิมพ์มันใช้โปรของระบบอยู่แล้ว ผ่านโปร 2 ไทร์ ถ้าเกินระยะถึงจะเป็นตกลงเอง"
//
// ต้นเหตุพิสูจน์จากโค้ด (2 ชั้น + ลำดับพิมพ์ผิด):
//  ① AdminPos เดิมบล็อกที่อยู่ว่างตั้งแต่ handleSubmit + placeholder มี * → ออเดอร์ไม่เกิด
//  ② trigger validate_pre_order_delivery (m037) บังคับ dropoff_detail ไม่ว่างสำหรับ
//     PRE_ORDER ทุกช่องทาง — พิมพ์ล่วงหน้าที่อยู่ว่างโดนเซิร์ฟเวอร์ปฏิเสธเสมอ
//  ③ สติกเกอร์พิมพ์จากแถวที่โหลด "ก่อน" บันทึกค่าตกลงหน้าร้าน (m264) → โชว์ค่าส่ง 0 ผิด
//
// ทาง A ที่ Owner เลือกหลังอ่าน Master Rules (ไม่มี migration ใหม่):
//  * ปลดด่านหน้าจอ POS อย่างเดียว (เหลือเบอร์ 9+ + เกินเพดาน) — ไม่แตะ DB/RLS/trigger เลย
//  * ที่อยู่ว่าง → fallback "ชื่อ + เบอร์" ส่งเข้า Order Hub ให้ผ่าน trigger เดิม m037
//    (ค่า fallback ไม่บันทึกเป็นสถานที่จำลงหนังสือเบอร์)
//  * ปักพิกัด = ระบบหลักคิดเหมือนเดิม (m261 โปร 2 ไทร์ · เกินเพดานยังบล็อก)
//  * ไม่ปัก + ไม่พิมพ์ตัวเลข = 0 (m263 เดิม) · ไม่ปัก + พิมพ์ = ตัวเลขนั้น (m264 เดิม)
//    และสติกเกอร์อ่านค่าหลังบันทึกแล้ว (refetch printRow — แก้บั๊กข้อ ③)
//  * เว็บลูกค้ายังบังคับที่อยู่พรีออเดอร์เหมือนเดิมเป๊ะ (trigger m037 ไม่ถูกแก้)
// ============================================

import { describe, expect, it } from 'vitest'
import adminPosSrc from '@/pages/admin/AdminPos.tsx?raw'
import mig263Src from '../../supabase/migrations/263_pos_home_no_coords_r231.sql?raw'
import mig261Src from '../../supabase/migrations/261_free_shipping_tiers_r222.sql?raw'
import mig264Src from '../../supabase/migrations/264_pos_agreed_delivery_fee_r232.sql?raw'
import mig037Src from '../../supabase/migrations/037_m1_p0_blockers_repaired.sql?raw'

describe('R236 ทาง A · หน้าจอ POS ไม่บังคับที่อยู่ (เหลือเบอร์+เกินเพดานเท่านั้น)', () => {
  it('ไม่มีด่าน "กรุณากรอกที่อยู่สำหรับจัดส่ง" และไม่มีเงื่อนไขที่อยู่บังคับอีก', () => {
    expect(adminPosSrc).not.toContain("showToast('กรุณากรอกที่อยู่สำหรับจัดส่ง'")
    expect(adminPosSrc).not.toContain('if (!homeAddress.trim())')
  })

  it('placeholder ช่องที่อยู่เอาดาวบังคับออก + บอกชัดว่าไม่บังคับที่ POS', () => {
    expect(adminPosSrc).toContain('placeholder="ที่อยู่สำหรับจัดส่ง (ไม่บังคับที่ POS')
    expect(adminPosSrc).not.toContain('placeholder="ที่อยู่สำหรับจัดส่ง *"')
  })

  it('ด่านส่งที่บ้านเหลือ: เบอร์ 9+ หลัก + pickup_only (เกินเพดาน) เท่านั้น', () => {
    expect(adminPosSrc).toContain("normalizeReferralPhone(customerPhone).length < 9")
    expect(adminPosSrc).toContain("homeTier === 'pickup_only'")
    expect(adminPosSrc).toContain('อยู่นอกพื้นที่จัดส่ง (เกิน')
  })

  it('ที่อยู่ว่างใช้ fallback ชื่อ+เบอร์ส่งเข้า Order Hub (ผ่าน trigger เดิม ไม่แตะ DB)', () => {
    expect(adminPosSrc).toContain('const typedHomeAddress = homeAddress.trim()')
    expect(adminPosSrc).toContain("const effectiveHomeAddress = typedHomeAddress || `${customerName.trim()} ${customerPhone.trim()}`.trim()")
    expect(adminPosSrc).toContain('delivery_address: effectiveHomeAddress,')
  })

  it('fallback ไม่ถูกบันทึกเป็นสถานที่จำ — recordDeliveryPlace เช็ก usedAddressFallback', () => {
    expect(adminPosSrc).toContain('const usedAddressFallback = isTakeaway && !typedHomeAddress')
    expect(adminPosSrc).toContain('if (isTakeaway && !usedAddressFallback && normalizeReferralPhone(customerPhone).length >= 9) {')
  })
})


describe('R236 ทาง A · ฐานข้อมูลไม่ถูกแตะ — เกณฑ์เดิมยังอยู่เป๊ะ', () => {
  it('m037: trigger ยังบังคับ PRE_ORDER + dropoff_detail ไม่ว่าง (เว็บลูกค้าไม่ถอย)', () => {
    expect(mig037Src).toContain('CREATE OR REPLACE FUNCTION public.validate_pre_order_delivery()')
    expect(mig037Src).toContain("IF NEW.order_mode::text = 'PRE_ORDER'")
    expect(mig037Src).toContain("COALESCE(NEW.dropoff_detail, '') = ''")
    expect(mig037Src).toContain("RAISE EXCEPTION 'ERR_PRE_ORDER_REQUIRES_ADDRESS")
    expect(mig037Src).toContain('trg_pre_order_address_check')
  })

  it('m261: โปรส่งฟรี 2 ไทร์ยังอยู่ใน compute_delivery_fee (ปักพิกัดคิดจากระบบหลัก)', () => {
    expect(mig261Src).toContain('R222 FREE-SHIPPING 2 TIERS')
    expect(mig261Src).toContain('free_shipping_threshold_narrow')
  })

  it('m263: ไม่ปักพิกัด = 0 ตอนยืนยัน / มีพิกัด = คิดเต็ม + เว็บไม่มีพิกัดยัง ERR', () => {
    expect(mig263Src).toContain("IF v_channel = 'POS' AND (p_dropoff_latitude IS NULL OR p_dropoff_longitude IS NULL) THEN")
    expect(mig263Src).toContain('ERR_MISSING_DELIVER' + 'Y_COORDS')
  })

  it('m264: ตัวเลขตกลงเองบันทึกทีหลังได้เฉพาะ POS ไม่มีพิกัด ยังไม่จ่าย', () => {
    expect(mig264Src).toContain("IF COALESCE(v_order.source_channel, '') <> 'POS' THEN")
    expect(mig264Src).toContain('ERR_ORDER_HAS_COORDS')
  })
})

describe('R236 ทาง A · ลำดับหลังขาย — สติกเกอร์อ่านค่าตกลงที่บันทึกแล้ว', () => {
  it('บันทึกค่าตกลง (setAgreedDeliveryFee) เสร็จแล้ว refetch แถวใหม่ก่อน buildPrintOrderData', () => {
    const feeAt = adminPosSrc.indexOf('await setAgreedDeliveryFee(result.order_number, agreedFee)')
    const refetchAt = adminPosSrc.indexOf('printRow = (await getOrder(result.order_number)) ?? printRow')
    const buildAt = adminPosSrc.indexOf('buildPrintOrderData({ ...printRow, delivery_shift: shift })')
    expect(feeAt).toBeGreaterThan(-1)
    expect(refetchAt).toBeGreaterThan(feeAt)
    expect(buildAt).toBeGreaterThan(refetchAt)
  })

  it('printData มาจาก printRow (แถวหลังบันทึก) ไม่ใช่ confirmedRow เดิม', () => {
    expect(adminPosSrc).toContain('let printRow = confirmedRow')
    expect(adminPosSrc).toContain('await resolveStickerShift(printRow.delivery_round_id)')
    expect(adminPosSrc).not.toContain('buildPrintOrderData({ ...confirmedRow, delivery_shift: shift })')
  })

  it('ไม่พิมพ์ตัวเลข (agreedFee=0) = ไม่ยิง RPC ค่าตกลง — ค่าส่งคง 0 จาก m263 ตามเดิม', () => {
    expect(adminPosSrc).toContain('if (isTakeaway && agreedFee > 0) {')
  })
})
