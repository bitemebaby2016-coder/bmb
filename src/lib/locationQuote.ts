// ============================================
// Bite Me Baby — Deterministic delivery answer (R228)
// ============================================
// หลังได้พิกัดสด: ตอบระยะ/ค่าส่ง/สิทธิ์ส่งฟรีจากโค้ดทันทีในแชท (ไม่ผ่านการตีความของ LLM)
// ค่าส่งมาจากเซิร์ฟเวอร์ (fetchServerDeliveryFee — ชุดเดียวกับ checkout) ห้ามเดา
// ถ้าเซิร์ฟเวอร์คำนวณไม่ได้ = บอกตามจริง ไม่เสนอตัวเลข
// ============================================

import { haversineDistanceKm } from './deliveryRouter'
import { getKitchenPoint } from '@/config/kitchenPoint'
import { fetchServerDeliveryFee } from './deliveryFeeApi'
import { usePlatformConfigStore } from '@/config/platformConfig'
import { describeFreeShippingFromConfig } from './freeShippingTiers'

export interface PointLike { latitude: number; longitude: number; addressDetail?: string }

/** pure — ข้อความตอบระยะ/ค่าส่ง (ระบบเขียนเอง · ตัวเลขทั้งหมดมาจากค่าที่คำนวณ/ดึงจริง) */
export function buildDeliveryAnswerText(args: {
  point: PointLike
  capturedAt?: number | null
  now?: number
  fee: number | null
  feeSource: string
}): string {
  const { point, fee } = args
  // R251: พิกัดร้าน = platformConfig.kitchen (hydrate business_settings.kitchen_location)
  const kitchen = getKitchenPoint()
  const km = haversineDistanceKm(kitchen.latitude, kitchen.longitude, point.latitude, point.longitude)
  const now = args.now ?? Date.now()
  const ageMin = args.capturedAt ? Math.max(0, Math.round((now - args.capturedAt) / 60000)) : null
  const fresh = ageMin != null && ageMin < 2 ? ' (พิกัดสดจากเครื่องคุณเมื่อครู่ครับ)' : ageMin != null && ageMin >= 2 ? ` (พิกัดที่บันทึกไว้เมื่อ ${ageMin} นาทีที่แล้วครับ)` : ''
  const delivery = usePlatformConfigStore.getState().config.delivery
  const lines = [
    `📍 ระยะจากร้านถึงจุดนี้ประมาณ ${km.toFixed(1)} กม.ครับ${fresh}`,
  ]
  if (fee != null && args.feeSource === 'server') {
    lines.push(`ค่าจัดส่งตามโซนที่ร้านตั้ง: ${fee}฿ ครับ (ระบบคำนวณจากเซิร์ฟเวอร์ — ค่าเดียวกับตอนสั่งจริง)`)
  } else {
    lines.push('ค่าจัดส่ง: ระบบยังคำนวณค่าส่งจากเซิร์ฟเวอร์ไม่ได้ในขณะนี้ครับ — ลองกด “📍 แชร์ตำแหน่งปัจจุบันของฉัน” อีกครั้ง หรือเช็คที่หน้าเช็กระยะได้เลยครับ')
  }
  if (delivery.freeShippingEnforced) {
    lines.push(`🎁 โปรส่งฟรี (ตามที่ร้านตั้ง): ${describeFreeShippingFromConfig(delivery)}`)
  }
  lines.push('พิกัดนี้จะติดไปหน้าชำระเงินให้อัตโนมัติครับ')
  return lines.join('\n')
}

/** ดึงค่าส่ง server จริงแล้วประกอบข้อความตอบ (ใช้ในเว็บแชทหลังได้พิกัด trusted) */
export async function answerDeliveryForPoint(point: PointLike, capturedAt?: number | null): Promise<string> {
  const q = await fetchServerDeliveryFee({
    dropoffLatitude: point.latitude,
    dropoffLongitude: point.longitude,
    deliveryMethod: 'self_delivery',
    itemsCount: 1,
    subtotal: null,
  }).catch(() => ({ delivery_fee: null, source: 'error' as const }))
  return buildDeliveryAnswerText({ point, capturedAt, fee: q.delivery_fee, feeSource: q.source })
}
