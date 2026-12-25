// ============================================
// Bite Me Baby — R229: หนังสือที่จำด้วยเบอร์ (เซิร์ฟเวอร์ · migration 262)
// เบอร์เดียวกัน = คนเดียวกัน (ทุกช่องทาง: ไรเดอร์ส่งสำเร็จ / ลูกค้าสั่งเอง / POS ส่งบ้าน / แอดมิน)
// ต่างกันแค่ "สถานที่" (หลายที่ใต้เบอร์เดียว) หรือสถานะล็อกอิน — ตัวตนผูกกับเบอร์ที่ normalize แล้ว
// ค่าส่ง "ไม่เคย" จำลงหนังสือ: ทุกครั้งที่หยิบที่มาใช้ ต้องคำนวณใหม่จาก compute_delivery_fee
// (กฎเดียวกับร้าน ณ วันนั้น — โซน/ส่งฟรีที่แอดมินตั้งในศูนย์ขนส่ง)
// degrade: migration 262 ยังไม่ apply = อ่านคืน [] / เขียนคืน false เงียบ ๆ ไม่บล็อกการขาย/ส่งมอบ
// ============================================
import { supabase } from './supabase'
import { normalizeReferralPhone } from './referralClient'

export type DeliveryPlaceSource = 'rider_pod' | 'customer_checkout' | 'pos_home' | 'admin_manual'

export interface DeliveryPlaceRow {
  id: string
  phone_normalized: string
  customer_name: string | null
  address_text: string | null
  latitude: number | null
  longitude: number | null
  source: DeliveryPlaceSource | string
  last_order_number: string | null
  use_count: number
  last_seen_at: string
}

/** ปัดพิกัด 5 ตำแหน่ง (≈1 ม.) ให้ตรงนิยาม dedupe ฝั่ง server (D4(ก): พิกัดเป็นหลัก ข้อความอัปเดตล่าสุดทับ) */
export function roundCoord5(v: number | null | undefined): number | null {
  if (v == null || !Number.isFinite(Number(v))) return null
  return Math.round(Number(v) * 1e5) / 1e5
}

export interface RecordDeliveryPlaceInput {
  phone: string
  customerName?: string | null
  addressText?: string | null
  latitude?: number | null
  longitude?: number | null
  source: DeliveryPlaceSource
  orderNumber?: string | null
}

/**
 * บันทึก/อัปเดตสถานที่ของเบอร์นี้ (RPC เดียวฝั่ง server ตัดสิน dedupe)
 * เบอร์ว่าง/สั้นผิดรูปแบบ = ข้ามเงียบ ({ ok:false, skipped:true }) — ห้ามสร้าง "คน" จากเบอร์ว่าง
 */
export async function recordDeliveryPlace(
  input: RecordDeliveryPlaceInput,
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const phone = normalizeReferralPhone(input.phone)
  if (phone.length < 9) return { ok: false, skipped: true }
  try {
    const { error } = await supabase.rpc('record_delivery_place', {
      p_phone: input.phone,
      p_customer_name: input.customerName ?? null,
      p_address_text: input.addressText ?? null,
      p_latitude: roundCoord5(input.latitude),
      p_longitude: roundCoord5(input.longitude),
      p_source: input.source,
      p_order_number: input.orderNumber ?? null,
    })
    if (error) return { ok: false, error: error.message }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: String((e as Error)?.message ?? e).slice(0, 160) }
  }
}

/** ดึงสถานที่ที่จำของเบอร์นี้ (ล่าสุดก่อน) — RLS ฝั่ง server กรองแอดมิน/เจ้าของเบอร์ · พัง = [] */
export async function lookupDeliveryPlacesByPhone(phoneRaw: string): Promise<DeliveryPlaceRow[]> {
  const phone = normalizeReferralPhone(phoneRaw)
  if (phone.length < 9) return []
  try {
    const { data, error } = await supabase
      .from('customer_delivery_places')
      .select('id,phone_normalized,customer_name,address_text,latitude,longitude,source,last_order_number,use_count,last_seen_at')
      .eq('phone_normalized', phone)
      .order('last_seen_at', { ascending: false })
      .limit(10)
    if (error) return []
    return (data ?? []) as DeliveryPlaceRow[]
  } catch {
    return []
  }
}
