// ============================================
// Bite Me Baby — Shared geocoding + delivery-check helpers (pure + thin fetch)
// ============================================
// R216 (ตามสั่ง Owner 2026-12-20): ลูกค้า Messenger ส่งพิกัดผ่านแชทไม่ได้ (ไม่มีปุ่ม
// โลเคชั่นในแชทธุรกิจ) → ให้พิมพ์ "ชื่อหมู่บ้าน / ซอย / จุดสังเกต" แล้ว Backend
// แปลงเป็นพิกัด (Geocoding) แล้วส่งเข้าคำนวณระยะ/ค่าส่งจาก config จริงของร้าน
// (compute_delivery_fee_rpc — single source of truth เดียวกับที่แอดมินตั้ง)
//
// กฎ ZERO-FAKE: geocode ล้มเหลว = คืน null (ห้ามเดาพิกัดจากชื่อ) · fee ล้มเหลว =
// บอกตามจริง (ห้ามเดาค่าส่ง) — ทุกบล็อกข้อความสร้างจากค่าที่ระบบได้จริงเท่านั้น
//
// ไฟล์นี้ PURE ล้วน (นอกจาก geocodePlaceTh ที่เรียก fetch — Deno/Vitest ได้ทั้งคู่)
// pattern เดียวกับ deliveryZonesLines.ts · ค่าพิกัด/ค่าส่ง/เกณฑ์ส่งฟรีทั้งหมดมาจาก
// DB/config ของผู้เรียก — ห้าม hardcode ตัวเลขระยะ/ค่าส่ง/โปรโมชันในไฟล์นี้เด็ดขาด
// ============================================

/** คำถามหมวด "เช็คระยะ/ค่าส่ง" ที่ลูกค้าพิมพ์บ่อย — ตัดออกก่อนส่งเข้า geocode */
const DELIVERY_QUERY_NOISE_RE =
  /(ค่าส่ง|ระยะทาง|ระยะส่ง|เช็ก|เช็ค|ตรวจ|จัดส่ง|ส่งถึง|ส่งได้|ส่งฟรี|โลเคชั่น|ล็อเคชั่น|พิกัด|แชร์|ที่อยู่|บ้านฉัน|บ้านผม|กี่บาท|เท่าไหร่|ไหม|ได้ไหม|ครับ|ค่ะ|นะ|อยู่ที่|ให้หน่อย|หน่อย|เช็กระยะ|เช็กค่าส่ง)/g

/** pure — ตัดคำถาม/คำหวงออกจากข้อความลูกค้าเพื่อเอา "ชื่อสถานที่" ที่เหลือไป geocode
 *  คืน '' เมื่อไม่เหลืออะไรพอจะ geocode ได้ (ผู้เรียกต้องไม่ยิง geocode ด้วยข้อความว่าง) */
export function extractPlaceQuery(userText: string): string {
  const t = String(userText ?? '')
    .replace(DELIVERY_QUERY_NOISE_RE, ' ')
    .replace(/[?!,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return t.length >= 3 ? t.slice(0, 120) : ''
}

// ============================================
// R251 (Owner 2026-12-31): "ลูกค้าเช็คที ห่างไป 200–300 กม. ล่าสุด 600 กว่าโล"
// ต้นเหตุจริง = ค้นหาชื่อสถานที่แบบไม่จำกัดพื้นที่ (viewbox เดิมเป็นแค่ bias · bounded=0)
// → พิมพ์ "หมู่บ้านสวน" ได้ลำปาง 687 กม. / "ตลาด" ได้โคราช 269 กม.
// แก้: ① กรอบค้นหา (viewbox) คำนวณจากพิกัดร้าน + รัศมียอมรับ (config) + bounded=1
//      ② ตรวจผลลัพธ์ก่อนใช้: ระยะจากร้าน > รัศมียอมรับ = ไม่ใช้ (null → ถามลูกค้าต่อ)
// ห้าม hardcode ตัวเลขระยะ: รัศมียอมรับมาจาก delivery_policy.geocode_accept_km (ผู้เรียกส่งมา)
// ============================================

/** รัศมียอมรับผลค้นหาชื่อสถานที่ (กม.) เมื่อผู้เรียกไม่ได้ส่งค่า (Owner: ครอบจันทบุรี / อย่างต่ำ 30 กม. รอบร้าน) */
export const GEOCODE_ACCEPT_KM_DEFAULT = 60

export interface GeocodeAreaOptions {
  /** พิกัดร้าน (business_settings.kitchen_location) — จุดอ้างอิงของกรอบค้นหา + ตรวจขอบเขต */
  shop?: { latitude: number; longitude: number } | null
  /** รัศมียอมรับ (กม.) — ไม่ส่ง/ไม่ใช่ตัวเลข = GEOCODE_ACCEPT_KM_DEFAULT (ใช้เมื่อมี shop) */
  acceptKm?: number | null
}

/** pure — กรอบ viewbox ของ Nominatim (west,north,east,south) จากจุดกลาง + รัศมี กม. */
export function buildViewboxFromCenter(
  center: { latitude: number; longitude: number },
  radiusKm: number,
): string {
  const r = Number.isFinite(radiusKm) && radiusKm > 0 ? radiusKm : GEOCODE_ACCEPT_KM_DEFAULT
  const dLat = r / 110.574
  const cosLat = Math.cos((center.latitude * Math.PI) / 180)
  const dLng = r / (111.32 * Math.max(0.2, Math.abs(cosLat)))
  const west = center.longitude - dLng
  const east = center.longitude + dLng
  const south = center.latitude - dLat
  const north = center.latitude + dLat
  return [west, north, east, south].map((n) => Number(n.toFixed(5))).join(',')
}

/** pure — URL ค้นหาของ Nominatim (OSM Geocoding — ฟรี ไม่ต้องมี key · countrycodes=th
 *  กันผลจากประเทศอื่น · มีพิกัดร้าน = กรอบค้นหาครอบร้าน + bounded=1 (ไม่ให้หลุดจังหวัด) */
export function buildNominatimUrl(placeQuery: string, opts?: GeocodeAreaOptions): string {
  const q = encodeURIComponent(String(placeQuery || '').trim())
  const shop = opts?.shop && Number.isFinite(opts.shop.latitude) && Number.isFinite(opts.shop.longitude)
    ? opts.shop
    : null
  const radiusKm = opts?.acceptKm != null && Number.isFinite(Number(opts.acceptKm)) && Number(opts.acceptKm) > 0
    ? Number(opts.acceptKm)
    : GEOCODE_ACCEPT_KM_DEFAULT
  const params = [
    'format=jsonv2',
    'q=' + q,
    'countrycodes=th',
    'limit=1',
    'accept-language=th',
    shop ? 'viewbox=' + buildViewboxFromCenter(shop, radiusKm) : 'viewbox=101.9,13.1,102.6,12.2',
    shop ? 'bounded=1' : 'bounded=0',
  ].join('&')
  return `https://nominatim.openstreetmap.org/search?${params}`
}

export interface GeocodePoint {
  latitude: number
  longitude: number
  /** ที่อยู่/ชื่อจุดแบบเต็มที่ OSM คืน (แสดงให้ลูกค้ายืนยัน — ไม่แต่งเอง) */
  formattedAddress: string
}

/** pure — parse คำตอบ Nominatim → จุดแรกที่พิกัด valid · ไม่มีผล = null (ห้ามเดา) */
export function parseNominatimResponse(raw: unknown): GeocodePoint | null {
  if (!Array.isArray(raw) || raw.length === 0) return null
  const first = raw[0] as Record<string, unknown>
  const lat = Number(first?.lat)
  const lng = Number(first?.lon)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null
  const formatted = String(first?.display_name ?? '').trim()
  return {
    latitude: lat,
    longitude: lng,
    formattedAddress: formatted || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
  }
}

/** pure — จุดอยู่ในรัศมียอมรับรอบร้านหรือไม่ (เกิน = ไม่ใช้ผลค้นหา — กันพิกัดข้ามจังหวัด) */
export function isPointWithinAcceptRadius(
  shop: { latitude: number; longitude: number } | null | undefined,
  point: { latitude: number; longitude: number } | null | undefined,
  acceptKm?: number | null,
): boolean {
  if (!shop || !point) return true
  if (!Number.isFinite(shop.latitude) || !Number.isFinite(shop.longitude)) return true
  if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)) return false
  const radius = acceptKm != null && Number.isFinite(Number(acceptKm)) && Number(acceptKm) > 0
    ? Number(acceptKm)
    : GEOCODE_ACCEPT_KM_DEFAULT
  return haversineKmPure(shop.latitude, shop.longitude, point.latitude, point.longitude) <= radius
}

/** Geocoding ชื่อสถานที่ภาษาไทยผ่าน Nominatim OSM — คืน null เมื่อหาไม่เจอ/เน็ตล้ม/นอกเขตร้าน (ZERO-FAKE)
 *  R251: ส่ง opts.shop + opts.acceptKm → กรอบค้นหาครอบร้าน + ตรวจขอบเขตก่อนใช้ (ไม่ให้ปักข้ามจังหวัด) */
export async function geocodePlaceTh(
  placeQuery: string,
  fetchFn: typeof fetch = fetch,
  opts?: GeocodeAreaOptions,
): Promise<GeocodePoint | null> {
  const q = String(placeQuery ?? '').trim()
  if (q.length < 3) return null
  try {
    const res = await fetchFn(buildNominatimUrl(q, opts), {
      headers: {
        // นโยบายใช้งาน Nominatim: ระบุ UA ที่ติดต่อได้ (ใช้โดเมนร้านตามจริง)
        'User-Agent': 'biteme-baby.com/1.0 (contact: admin@biteme-baby.com)',
        Accept: 'application/json',
      },
    })
    if (!res.ok) return null
    const j: unknown = await res.json().catch(() => null)
    const point = parseNominatimResponse(j)
    if (!point) return null
    // R251: ผลค้นหาอยู่นอกเขตร้าน = ไม่ใช้ (ไม่คืนพิกัดผิดให้ระบบคิดระยะ/ค่าส่ง)
    if (!isPointWithinAcceptRadius(opts?.shop ?? null, point, opts?.acceptKm)) return null
    return point
  } catch {
    return null
  }
}


/** pure — แยกสถานะค่าส่งจากข้อความ error ของ compute_delivery_fee (production จริง):
 *  'outside' = อยู่นอกพื้นที่บริการ/ยังไม่มีโซนครอบคลุม (EXCEEDS_/BEYOND_SERVICE_AREA/NO_DELIVERY_ZONE)
 *  'unavailable' = ระบบขัดข้องจริง (ห้ามเดา) */
export function feeStateFromError(message: string | null | undefined): 'outside' | 'unavailable' {
  const m = String(message ?? '')
  return /EXCEEDS_|BEYOND_SERVICE_AREA|NO_DELIVERY_ZONE/.test(m) ? 'outside' : 'unavailable'
}

/** pure — haversine (กม.) ใช้ตอนโชว์ระยะในบล็อกสรุป · สูตรเดียวกับฝั่ง client
 *  (mirror ของ deliveryRouter.haversineDistanceKm / public.haversine_km) */
export function haversineKmPure(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export interface DeliveryCheckData {
  /** สถานที่ที่ลูกค้าพิมพ์ (ต้นทางของพิกัด — ข้อความจริง ไม่แต่ง) */
  placeText: string | null
  point: GeocodePoint | null
  /** ระยะ (กม.) จากพิกัดครัว (business_settings.kitchen_location ฝั่งผู้เรียก) — null = คำนวณไม่ได้ */
  distanceKm: number | null
  /** ค่าส่งจาก compute_delivery_fee (ค่าเดียวกับตอนสั่งจริง) — null = คำนวณไม่ได้ */
  deliveryFee: number | null
  feeSource: 'server' | 'outside' | 'unavailable'
  /** เกณฑ์ส่งฟรีจาก business_settings.delivery_policy — enforced=false = ห้ามสัญญาส่งฟรี
   *  R222: เพิ่มชั้นแคบ (optional — ไม่ส่ง = เกณฑ์เดียวแบบเดิมเป๊ะ) */
  freeShipping: {
    enforced: boolean
    threshold: number | null
    thresholdNarrow?: number | null
    radiusKmNarrow?: number | null
    radiusKmWide?: number | null
    /** R222: รัศมีไรเดอร์ร้าน (delivery_policy.bite_drive_radius_km) — ผู้เรียกส่งเสมอเมื่อ enforced */
    shopRadiusKm?: number | null
  } | null
  /** ตารางโซนดึงไม่ได้ (shopContext zones = null) — บอกตามจริง */
  zonesUnavailable?: boolean
}

/** pure — ชั้นส่งฟรีจาก DeliveryCheckData.freeShipping (ใช้ helper กลางชุดเดียวกับเว็บ)
 *  Attempt 2 (R222): เดิมส่ง shopRadiusKm = radiusKmWide ทำให้ทั้งคู่ว่าง → tiers ว่าง →
 *  DATA block ไม่โชว์เกณฑ์เลย (จุดที่เทส r216 จับได้) — ผู้เรียกต้องส่งรัศมีร้านจริง
 *  ผ่าน shopRadiusKm (delivery_policy.bite_drive_radius_km) เสมอ */
export function freeShippingTiersOf(d: DeliveryCheckData) {
  if (!d.freeShipping?.enforced) return []
  return resolveFreeShippingTiers({
    threshold: d.freeShipping.threshold,
    radiusKmWide: d.freeShipping.radiusKmWide,
    thresholdNarrow: d.freeShipping.thresholdNarrow,
    radiusKmNarrow: d.freeShipping.radiusKmNarrow,
    shopRadiusKm: d.freeShipping.shopRadiusKm,
  })
}

/** R228: อายุพิกัดจากพินในเธรด (มิลลิวินาที) — ผู้เรียกส่งมาเพื่อให้ DATA บอกชัดว่าเป็นพิกัดเก่า */
export interface DeliveryCheckDataExtra {
  /** อายุของพิกัดที่ใช้ (จากข้อความพินก่อนหน้า) — null/ไม่ส่ง = พิกัดจากข้อความปัจจุบัน/ชื่อสถานที่ */
  pointAgeMs?: number | null
  /** R244: พินเก่าในเธรด (ไม่ใช่พิกัดสดของรอบนี้) — true = ห้ามตอบระยะ/ค่าส่งเป็นปัจจุบัน ให้ชวนเช็คระยะใหม่แทน */
  pointIsStaleThreadPin?: boolean | null
  /** R251 (Owner 2026-12-31): พินในเธรดที่ยังสด (≤ 5 นาที) = ใช้เป็นพิกัดปัจจุบันของรอบนี้ได้ */
  pointIsFreshThreadPin?: boolean | null
}

/** pure — บล็อก DATA สำหรับยัดเข้า context AI (Messenger worker) — โทน/กติกาเดียวกับ
 *  REPLY_GROUNDING_RULES: AI ตอบจากบล็อกนี้เท่านั้น ห้ามเดา ห้ามบอก "ต้องถามทีมงานก่อน"
 *  เมื่อมีข้อมูล · ทุกตัวเลขมาจากค่าที่ผู้เรียกได้จาก DB/RPC จริง */
export function buildDeliveryCheckLines(d: DeliveryCheckData & DeliveryCheckDataExtra): string[] {
  const lines: string[] = []
  lines.push('--- DELIVERY CHECK (DATA — ตอบค่าส่ง/ระยะจากบล็อกนี้เท่านั้น ห้ามเดา ห้ามบอกว่าต้องถามทีมงานก่อน) ---')
  // R244 (Owner 2026-12-28): พินเก่าในเธรด ≠ พิกัดปัจจุบัน — ห้ามยัดระยะ/ค่าส่งของพินเก่าให้ LLM พูดเป็นปัจจุบัน (เคส 1.9 กม. ค้าง)
  const stalePoint = d.pointIsStaleThreadPin === true ? d.point : null
  const isStaleThreadPin = stalePoint != null
  if (stalePoint) {
    lines.push(`พิกัดเดิมในแชทนี้ (พินที่ลูกค้าส่งไว้ก่อนหน้า — ไม่ใช่พิกัดปัจจุบัน): ${stalePoint.formattedAddress}`)
    lines.push('ห้ามพูดเลขระยะ/ค่าส่งใด ๆ เป็นปัจจุบันจากพิกัดเดิมนี้เด็ดขาด (ลูกค้าอาจย้ายที่แล้ว) · ห้ามอ้างว่า "ทีมงานรีเซ็ตพิกัด/วัดระยะให้" (ไม่มีขั้นตอนนั้น) · ตอบตามบล็อกนี้เท่านั้นแล้วชวนใช้ลิงก์แชทท้ายข้อความ หรือพิมพ์ชื่อหมู่บ้าน-ซอย-จุดสังเกต หรือวางลิงก์ Google Maps ส่งมาในแชทนี้')
  } else if (d.point) {
    if (d.placeText) lines.push(`สถานที่ที่ลูกค้าพิมพ์: "${d.placeText}" → พิกัดจากระบบแผนที่: ${d.point.formattedAddress}`)
    else lines.push(`พิกัดลูกค้า: ${d.point.formattedAddress}`)
    if (d.pointIsFreshThreadPin === true) lines.push('พิกัดนี้คือพินที่ลูกค้าเพิ่งส่งในแชทนี้ (ไม่เกิน 5 นาที) — ใช้เป็นพิกัดปัจจุบันของรอบนี้ได้')
  } else {
    lines.push('ยังไม่มีจุดส่งของรอบนี้ (ลูกค้ายังไม่ได้ส่งพิกัด/พิมพ์ชื่อสถานที่ หรือชื่อที่พิมพ์ค้นหาไม่เจอในเขตพื้นที่ร้าน)')
    lines.push('กติกาการตอบเมื่อไม่มีจุดส่ง: ห้ามตอบสั้น ๆ ว่า "ระบบยังไม่มีพิกัด" หรือ "ไม่มีข้อมูล" ลอย ๆ (ลูกค้าจะคิดว่าระบบพัง) — ให้บอกว่ายังไม่ได้ระบุจุดส่ง แล้วชวนทำ 1 อย่างที่สะดวก: กดลิงก์แชทท้ายข้อความ (มีปุ่มแชร์ตำแหน่ง) · พิมพ์ชื่อหมู่บ้าน/ซอย/จุดสังเกต · วางลิงก์ Google Maps ในแชทนี้')
  }
  if (!isStaleThreadPin && d.distanceKm !== null) lines.push(`ระยะทางจากร้าน (โดยประมาณ): ${d.distanceKm.toFixed(1)} กม.`)
  if (!isStaleThreadPin && d.deliveryFee !== null) {
    lines.push(`ค่าจัดส่งตามโซนที่แอดมินตั้ง (server คำนวณ — ค่าเดียวกับตอนสั่งจริง): ${d.deliveryFee}฿`)
  } else if (!isStaleThreadPin) {
    lines.push(
      d.feeSource === 'outside'
        ? 'ค่าจัดส่ง: พิกัดนี้อยู่นอกพื้นที่บริการจัดส่งของร้าน (หรือยังไม่มีโซนครอบคลุม) — บอกลูกค้าตามจริง + แนะนำรับที่ร้าน/ติดต่อร้าน ห้ามเดาค่าส่ง'
        : 'ค่าจัดส่ง: ระบบยังคำนวณไม่ได้ในขณะนี้ (ห้ามเดาค่าส่ง) — ให้ชวนกดลิงก์แชทท้ายข้อความ หรือติดต่อร้าน',
    )
  }
  if (d.freeShipping) {
    // R222: บอกทั้ง 2 ชั้นพร้อมระยะ (ไม่ตั้งชั้นแคบ = เกณฑ์เดียวแบบเดิมเป๊ะ)
    const tiers = freeShippingTiersOf(d)
    lines.push(
      d.freeShipping.enforced && d.freeShipping.threshold !== null && tiers.length > 0
        ? `กติกาส่งฟรี (แอดมินตั้ง): ${describeFreeShippingTiers(tiers)}`
        : 'กติกาส่งฟรี: ขณะนี้ร้านยังไม่เปิดใช้โปรส่งฟรี (ห้ามสัญญาส่งฟรีกับลูกค้า)',
    )
  }
  if (d.zonesUnavailable) {
    lines.push('ตารางโซนค่าส่ง: ยังดึงไม่ได้ (ห้ามเดาค่าส่ง — ใช้ลิงก์แชท/ติดต่อร้าน)')
  }
  // R228: กัน LLM พูดเลขระยะเก่าซ้ำ/อ้างทีมงานรีเซ็ตที่ไม่มีอยู่จริง (เคส 1.9 กม. ค้าง)
  if (d.pointAgeMs != null && Number.isFinite(d.pointAgeMs) && d.point && d.pointAgeMs >= 60_000) {
    const mins = Math.round(d.pointAgeMs / 60000)
    lines.push(`หมายเหตุอายุพิกัด: พิกัดนี้มาจากพินที่ลูกค้าส่งไว้เมื่อ ${mins} นาทีที่แล้ว (ไม่ใช่พิกัดปัจจุบัน) — ถ้าลูกค้าย้ายที่แล้ว ให้ใช้ลิงก์แชทท้ายข้อความส่งพิกัดใหม่ อย่ายืนยันเลขนี้ว่าเป็นปัจจุบัน`)
  }
  if (!d.point) {
    lines.push('ห้ามพูดเลขระยะ/ค่าส่งใด ๆ จากบทสนทนาก่อนหน้าเด็ดขาด (ไม่มีพิกัดสดในรอบนี้) — ห้ามพูดเลขระยะ/ค่าส่งใด ๆ จากบทสนทนาก่อนหน้า (รวมเลขเดิมที่เคยตอบ) · ห้ามอ้างว่า "ทีมงานรีเซ็ตพิกัด/วัดระยะให้" (ไม่มีขั้นตอนนั้น) · ตอบตามบล็อกนี้เท่านั้นแล้วชวนกดลิงก์แชทท้ายข้อความ/พิมพ์ชื่อหมู่บ้าน-ซอย-จุดสังเกต หรือวางลิงก์ Google Maps ส่งมาในแชทนี้')
  }
  lines.push(
    // R252 (Owner 2027-01-01 "อย่ายัดทุกอย่างทุกลิงก์ลงไปในการตอบ ถ้าลูกค้าไม่ได้ถามเรื่องนั้น ๆ"):
    // เดิมบังคับ "ชวนสั่งต่อผ่านลิงก์ท้ายข้อความเสมอ" → บอทเสียบเรื่องสั่งซื้อ/เมนูทุกครั้งแม้ลูกค้าถามแค่ระยะทาง
    'กติกาการตอบ: ยืนยันค่าส่ง/ระยะให้ลูกค้าได้ทันทีจากบล็อกนี้ (ไม่ต้องรอทีมงาน) · ตอบเฉพาะเรื่องที่ลูกค้าถามในรอบนี้ — ถ้าถามระยะ/ค่าส่ง = ตอบระยะ/ค่าส่ง แล้วชี้ปุ่ม "📍 เช็คระยะทาง" ท้ายข้อความให้กดเช็คต่อ ไม่ต้องยัดเรื่องเมนู/สั่งซื้อ/โปร ถ้าลูกค้าไม่ได้ถาม · ห้ามเขียนลิงก์เอง',
  )
  return lines
}

/** pure — URL หน้าแชท Talk to Bite สำหรับ "เช็คระยะ" (R251 + R252)
 *  - token = opaque handoff token ของ migration 245 (ห้ามใส่ PSID ดิบ — F-B3)
 *  - chat=check → หน้าเว็บเปิดเข้า "โหมดแชท" ทันที (ข้ามหน้า landing "เข้าสู่ร้าน/เข้าแชท")
 *    + Bite ทักทายบอกให้กดปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ด้านล่าง (Owner 2027-01-01) */
export function buildDeliveryChatUrl(site: string, token: string | null): string {
  const base = String(site || 'https://biteme-baby.com').replace(/\/$/, '')
  let sParam = ''
  if (token) {
    // R222 ข้อ 4 (Owner 2026-12-23 "ย่อตัวลิงก์ให้เหลือแค่สองบรรทัด"): เดิมห่อ token ใน
    // base64 JSON {v,src,t,h} — summary ไทยยาวพา URL บวมเป็น 7 บรรทัดใน Messenger
    // ใหม่: ?s=<token ตรง ๆ> (UUID 36 ตัว — decodeSocialContextParam รับทั้ง 2 รูปแบบ)
    const tok = String(token).trim()
    sParam = /^[A-Za-z0-9_-]{8,128}$/.test(tok) ? tok : ''
  }
  const qs = sParam ? `s=${sParam}&chat=check` : 'chat=check'
  return `${base}/talk-to-bite?${qs}`
}

/** pure — footer ลิงก์ท้ายข้อความ (ระบบเขียน — AI ห้ามเขียนลิงก์เอง ตามกติกา R57/พรอมป์เดิม)
 *  R251 (Owner 2026-12-31 "มันควรส่งไปหน้าแชท Talk to Bite เลย"): ลิงก์ชี้หน้าแชท /talk-to-bite
 *  (ปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน" อยู่ในแชทนั้นอยู่แล้ว + พิมพ์ชื่อสถานที่/วางลิงก์ Maps ได้)
 *  R252 (Owner 2027-01-01 "อย่ายัดทุกอย่างทุกลิงก์ลงไปในการตอบ ถ้าลูกค้าไม่ได้ถามเรื่องนั้น ๆ"):
 *  ตัดบรรทัด "🍽️ สั่งอาหาร: /shop" ออก — เหลือเฉพาะลิงก์ที่เกี่ยวกับเรื่องที่ลูกค้าถาม
 *  (แชทส่วนตัว Messenger ใช้เป็น "ปุ่ม" ไม่ใช่ข้อความ — ดู sendMessengerButton ใน worker)
 *  summary = บริบทที่ระบบเขียน (ไม่มี URL · ≤ 200 ตัวอักษร — เว้นว่าง = ใช้บรรทัดมาตรฐาน) */
export function buildDeliveryFooterLink(site: string, token: string | null, summary?: string): string {
  return `📍 เช็คระยะในแชท: ${buildDeliveryChatUrl(site, token)}`
}

/** pure — ข้อความสรุปผล "สำหรับลูกค้า" (หน้าเช็กระยะ + ข้อความกลับเข้าแชท Messenger) —
 *  ภาษาลูกค้า ไม่มีหัวข้อ DATA/กติกา AI · ทุกตัวเลขจากค่าที่ผู้เรียกได้จาก DB/RPC จริง */
export function buildDeliveryCheckCustomerText(d: DeliveryCheckData): string {
  const lines: string[] = ['📍 ผลการเช็กระยะจัดส่ง (Bite Me Baby)']
  if (d.point) lines.push(`สถานที่: ${d.point.formattedAddress}`)
  if (d.distanceKm !== null) lines.push(`ระยะทางจากร้าน (โดยประมาณ): ${d.distanceKm.toFixed(1)} กม.`)
  if (d.deliveryFee !== null) lines.push(`ค่าจัดส่งตามโซนที่ร้านตั้ง: ${d.deliveryFee} บาท (ระบบคำนวณจากเซิร์ฟเวอร์ — ค่าเดียวกับตอนสั่งจริง)`)
  else if (d.feeSource === 'outside') lines.push('ค่าจัดส่ง: พิกัดนี้อยู่นอกพื้นที่บริการจัดส่งของร้านครับ — สั่งแบบรับที่ร้านได้เลย หรือติดต่อร้านเพื่อสอบถามครับ')
  else lines.push('ค่าจัดส่ง: ระบบยังคำนวณไม่ได้ในขณะนี้ — ลองกดยืนยันพิกัดใหม่ หรือติดต่อร้านได้เลยครับ')
  if (d.freeShipping) {
    // R222: ข้อความลูกค้า — บอก 2 ชั้นพร้อมระยะ (ไม่ตั้งชั้นแคบ = เกณฑ์เดียวแบบเดิม)
    const tiers = freeShippingTiersOf(d)
    lines.push(
      d.freeShipping.enforced && d.freeShipping.threshold !== null && tiers.length > 0
        ? `โปรส่งฟรี (ตามที่ร้านตั้ง): ${describeFreeShippingTiers(tiers)}ครับ`
        : 'โปรส่งฟรี: ขณะนี้ร้านยังไม่เปิดใช้โปรส่งฟรีครับ',
    )
  }
  lines.push('พิกัดนี้จะติดไปหน้าชำระเงินให้อัตโนมัติ — ไม่ต้องปักหมุดซ้ำครับ')
  return lines.join('\n')
}

import { resolveFreeShippingTiers, describeFreeShippingTiers, isFreeShippingAt } from './freeShippingTiers.ts'

// ============================================
// R219 (Owner 2026-12-21 "ส่งพิน Google Maps แล้วบอตยังตอบว่ารอทีมงานวัดระยะ"):
// ลูกค้าแชร์จุดมาเป็น "ลิงก์ Google Maps" (maps.app.goo.gl/… · google.com/maps/…)
// เดิม extractPlaceQuery พาลิงก์ไป geocode ชื่อสถานที่ → หาไม่เจอ → point=null →
// AI ตอบเลี่ยม "รอทีมงานวัดระยะ" ทั้งที่พิกัดจริงอยู่ในลิงก์เสมอ
// กฎ ZERO-FAKE เหมือนเดิม: ขยายลิงก์/parse ไม่ได้ = null (ห้ามเดาพิกัด) ·
// ห้าม hardcode ตัวเลขระยะ/ค่าส่ง — ค่าส่งยังมาจาก compute_delivery_fee เท่านั้น
// ============================================

/** pure — ดึง URL ทั้งหมดในข้อความลูกค้า (ตัดวรรคตอนท้ายที่มาติดกับแชท) */
export function extractMapUrls(userText: string): string[] {
  const raw = String(userText ?? '').match(/https?:\/\/[^\s<>"')\]]+/gi) ?? []
  return raw.map((u) => u.replace(/[.,;:!?)\]]+$/, '')).filter(Boolean)
}

function isFiniteLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  )
}

/** pure — ดึงพิกัดจาก URL Google Maps รูปแบบที่พบบ่อย (ไม่ยิงเน็ต):
 *  /@lat,lng · ?q=lat,lng · ?query= · ?ll= · !3dlat!4dlng · bare pair ใน path
 *  รองรับ comma เข้ารหัส %2C · ไม่เจอ/พิกัดผิดช่วง = null (ห้ามเดา) */
export function parseMapCoordsFromUrl(url: string): { latitude: number; longitude: number } | null {
  let t = String(url ?? '').trim()
  if (!t) return null
  try { t = decodeURIComponent(t) } catch { /* คง raw — parse ต่อได้ */ }
  const patterns: RegExp[] = [
    /@(-?\d{1,3}\.\d{1,})[,%]+(-?\d{1,3}\.\d{1,})/,
    /[?&](?:q|query|ll|destination|daddr)=(-?\d{1,3}\.\d{1,})[,%]+(-?\d{1,3}\.\d{1,})/,
    /!3d(-?\d{1,3}\.\d{1,})!4d(-?\d{1,3}\.\d{1,})/,
    /\/(-?\d{1,2}\.\d{4,})[,%]+(-?\d{1,3}\.\d{4,})(?:[\/,?@]|$)/,
  ]
  for (const re of patterns) {
    const m = re.exec(t)
    if (!m) continue
    const lat = Number(m[1])
    const lng = Number(m[2])
    if (isFiniteLatLng(lat, lng)) return { latitude: lat, longitude: lng }
  }
  return null
}

/** pure — พิกัดล้วนในข้อความ (จาก Messenger location attachment ที่ webhook ต่อท้าย
 *  เป็น "(พิกัดจาก Messenger: lat,long)" หรือลูกค้าพิมพ์ lat,lng ตรง ๆ) */
export function parseBareCoordsFromText(text: string): { latitude: number; longitude: number } | null {
  const m = /(-?\d{1,2}\.\d{3,})\s*[,\s]\s*(-?\d{1,3}\.\d{3,})/.exec(String(text ?? ''))
  if (!m) return null
  const lat = Number(m[1])
  const lng = Number(m[2])
  return isFiniteLatLng(lat, lng) ? { latitude: lat, longitude: lng } : null
}

const SHORT_MAP_HOST_RE = /^(?:maps\.app\.goo\.gl|goo\.gl|g\.co)$/i

function isShortMapLink(url: string): boolean {
  try { return SHORT_MAP_HOST_RE.test(new URL(url).hostname) } catch { return false }
}

/** ขยายลิงก์ย่อตาม redirect เพื่ออ่านพิกัดจาก URL ปลายทาง — server-side only
 *  (เบราว์เซอร์ขยายไม่ได้ — CORS ทำให้ final URL อ่านไม่ได้) · ล้ม/timeout = null */
export async function expandShortMapLink(
  url: string,
  fetchFn: typeof fetch = fetch,
  timeoutMs = 6000,
): Promise<string | null> {
  try {
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), Math.max(1000, timeoutMs))
    try {
      const res = await fetchFn(url, {
        redirect: 'follow',
        signal: ac.signal,
        headers: { 'User-Agent': 'biteme-baby.com/1.0 (contact: admin@biteme-baby.com)' },
      })
      const finalUrl = (res as Response).url || ''
      return /^https?:\/\//i.test(finalUrl) ? finalUrl : null
    } finally {
      clearTimeout(timer)
    }
  } catch {
    return null
  }
}

export interface ResolvedMapPoint {
  latitude: number
  longitude: number
  /** ป้ายกลางที่ระบบสร้าง (ไม่แต่งที่อยู่เอง) — ใช้เป็น formattedAddress ของพิกัด */
  label: string
}

/** คืนพิกัดจาก "ลิงก์แผนที่/พิกัดล้วน" ในข้อความลูกค้า — ลิงก์ย่อขยายฝั่ง server ก่อน
 *  parse · แหล่งอื่น (ชื่อสถานที่) ยังใช้ geocodePlaceTh ตามเดิม · ล้มทั้งหมด = null */
export async function resolveMapPointFromText(
  userText: string,
  fetchFn: typeof fetch = fetch,
): Promise<ResolvedMapPoint | null> {
  const text = String(userText ?? '')
  for (const u of extractMapUrls(text)) {
    let target = u
    if (isShortMapLink(u)) {
      const expanded = await expandShortMapLink(u, fetchFn)
      if (!expanded) continue // ขยายไม่ได้ = ลิงก์นี้ใช้ไม่ได้ (ลองลิงก์ถัดไป — ห้ามเดา)
      target = expanded
    }
    const c = parseMapCoordsFromUrl(target)
    if (c) {
      return {
        latitude: c.latitude,
        longitude: c.longitude,
        label: `หมุด Google Maps (${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)})`,
      }
    }
  }
  const bare = parseBareCoordsFromText(text)
  if (bare) {
    return {
      latitude: bare.latitude,
      longitude: bare.longitude,
      label: `หมุดพิกัด (${bare.latitude.toFixed(5)}, ${bare.longitude.toFixed(5)})`,
    }
  }
  return null
}
