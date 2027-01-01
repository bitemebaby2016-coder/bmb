// ============================================
// Bite Me Baby — Geocode area guard (R251)
// ============================================
// Owner 2026-12-31: "ลูกค้าเช็คที ห่างไป 200–300 กม. ล่าสุด 600 กว่าโล"
// ต้นเหตุ = ค้นหาชื่อสถานที่แบบไม่จำกัดพื้นที่ → พิมพ์ชื่อหมู่บ้าน/ถนน ได้จังหวัดอื่น
// (วัดจริง: "หมู่บ้านสวน" → ลำปาง 687 กม. · "ตลาด" → โคราช 269 กม. · "หมู่บ้านชลลดา" → นนทบุรี 235 กม.)
// แก้: กรอบค้นหาคำนวณจากพิกัดร้าน + รัศมียอมรับ (config delivery_policy.geocode_accept_km)
//      + ตรวจระยะก่อนใช้ผลลัพธ์ (เกิน = ไม่ใช้)
// pure — mirror ของ supabase/functions/_shared/geocodePlace.ts (worker) ทุกสูตร
// ============================================

import { haversineDistanceKm } from './deliveryRouter'

export interface LatLngPoint { latitude: number; longitude: number }

/** ตัวเลือกสำหรับ geocodeAddress — ส่งพิกัดร้าน + รัศมียอมรับ (จาก platformConfig) */
export interface GeocodeAreaOptions {
  shop?: LatLngPoint | null
  acceptKm?: number | null
}

/** รัศมียอมรับเริ่มต้น (กม.) — Owner: ครอบจันทบุรี / อย่างต่ำ 30 กม. รอบร้าน */
export const GEOCODE_ACCEPT_KM_DEFAULT = 60

function effectiveRadius(radiusKm?: number | null): number {
  const r = Number(radiusKm)
  return Number.isFinite(r) && r > 0 ? r : GEOCODE_ACCEPT_KM_DEFAULT
}

/** กรอบ viewbox ของ Nominatim (west,north,east,south) จากจุดกลาง + รัศมี กม. */
export function buildViewboxFromCenter(center: LatLngPoint, radiusKm?: number | null): string {
  const r = effectiveRadius(radiusKm)
  const dLat = r / 110.574
  const cosLat = Math.cos((center.latitude * Math.PI) / 180)
  const dLng = r / (111.32 * Math.max(0.2, Math.abs(cosLat)))
  return [center.longitude - dLng, center.latitude + dLat, center.longitude + dLng, center.latitude - dLat]
    .map((n) => Number(n.toFixed(5)))
    .join(',')
}

/** กรอบ `bounds` ของ Google Geocoding: "swLat,swLng|neLat,neLng" */
export function buildBoundsParam(center: LatLngPoint, radiusKm?: number | null): string {
  const r = effectiveRadius(radiusKm)
  const dLat = r / 110.574
  const cosLat = Math.cos((center.latitude * Math.PI) / 180)
  const dLng = r / (111.32 * Math.max(0.2, Math.abs(cosLat)))
  const sw = `${Number((center.latitude - dLat).toFixed(5))},${Number((center.longitude - dLng).toFixed(5))}`
  const ne = `${Number((center.latitude + dLat).toFixed(5))},${Number((center.longitude + dLng).toFixed(5))}`
  return `${sw}|${ne}`
}

/** ผลค้นหาอยู่ในเขตร้านหรือไม่ (เกินรัศมียอมรับ = ไม่ใช้) */
export function isWithinAcceptRadius(
  shop: LatLngPoint | null | undefined,
  point: LatLngPoint | null | undefined,
  acceptKm?: number | null,
): boolean {
  if (!shop || !point) return true
  if (!Number.isFinite(shop.latitude) || !Number.isFinite(shop.longitude)) return true
  if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)) return false
  return haversineDistanceKm(shop.latitude, shop.longitude, point.latitude, point.longitude) <= effectiveRadius(acceptKm)
}
