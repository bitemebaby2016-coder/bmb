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

/** pure — URL ค้นหาของ Nominatim (OSM Geocoding — ฟรี ไม่ต้องมี key · countrycodes=th
 *  กันผลจากประเทศอื่น · viewbox จันทบุรี+รอบ ๆ เพื่อจัดอันดับใกล้ร้านก่อน) */
export function buildNominatimUrl(placeQuery: string): string {
  const q = encodeURIComponent(String(placeQuery || '').trim())
  const params = [
    'format=jsonv2',
    'q=' + q,
    'countrycodes=th',
    'limit=1',
    'accept-language=th',
    'viewbox=101.9,13.1,102.6,12.2',
    'bounded=0',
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

/** Geocoding ชื่อสถานที่ภาษาไทยผ่าน Nominatim OSM — คืน null เมื่อหาไม่เจอ/เน็ตล้ม (ZERO-FAKE) */
export async function geocodePlaceTh(
  placeQuery: string,
  fetchFn: typeof fetch = fetch,
): Promise<GeocodePoint | null> {
  const q = String(placeQuery ?? '').trim()
  if (q.length < 3) return null
  try {
    const res = await fetchFn(buildNominatimUrl(q), {
      headers: {
        // นโยบายใช้งาน Nominatim: ระบุ UA ที่ติดต่อได้ (ใช้โดเมนร้านตามจริง)
        'User-Agent': 'biteme-baby.com/1.0 (contact: admin@biteme-baby.com)',
        Accept: 'application/json',
      },
    })
    if (!res.ok) return null
    const j: unknown = await res.json().catch(() => null)
    return parseNominatimResponse(j)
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
  /** เกณฑ์ส่งฟรีจาก business_settings.delivery_policy — enforced=false = ห้ามสัญญาส่งฟรี */
  freeShipping: { enforced: boolean; threshold: number | null } | null
  /** ตารางโซนดึงไม่ได้ (shopContext zones = null) — บอกตามจริง */
  zonesUnavailable?: boolean
}

/** pure — บล็อก DATA สำหรับยัดเข้า context AI (Messenger worker) — โทน/กติกาเดียวกับ
 *  REPLY_GROUNDING_RULES: AI ตอบจากบล็อกนี้เท่านั้น ห้ามเดา ห้ามบอก "ต้องถามทีมงานก่อน"
 *  เมื่อมีข้อมูล · ทุกตัวเลขมาจากค่าที่ผู้เรียกได้จาก DB/RPC จริง */
export function buildDeliveryCheckLines(d: DeliveryCheckData): string[] {
  const lines: string[] = []
  lines.push('--- DELIVERY CHECK (DATA — ตอบค่าส่ง/ระยะจากบล็อกนี้เท่านั้น ห้ามเดา ห้ามบอกว่าต้องถามทีมงานก่อน) ---')
  if (d.point) {
    if (d.placeText) lines.push(`สถานที่ที่ลูกค้าพิมพ์: "${d.placeText}" → พิกัดจากระบบแผนที่: ${d.point.formattedAddress}`)
    else lines.push(`พิกัดลูกค้า: ${d.point.formattedAddress}`)
  } else {
    lines.push('ยังแปลงชื่อสถานที่เป็นพิกัดไม่ได้ (ลูกค้ายังไม่ได้พิมพ์ชื่อสถานที่หรือระบบหาไม่เจอ)')
  }
  if (d.distanceKm !== null) lines.push(`ระยะทางจากร้าน (โดยประมาณ): ${d.distanceKm.toFixed(1)} กม.`)
  if (d.deliveryFee !== null) {
    lines.push(`ค่าจัดส่งตามโซนที่แอดมินตั้ง (server คำนวณ — ค่าเดียวกับตอนสั่งจริง): ${d.deliveryFee}฿`)
  } else {
    lines.push(
      d.feeSource === 'outside'
        ? 'ค่าจัดส่ง: พิกัดนี้อยู่นอกพื้นที่บริการจัดส่งของร้าน (หรือยังไม่มีโซนครอบคลุม) — บอกลูกค้าตามจริง + แนะนำรับที่ร้าน/ติดต่อร้าน ห้ามเดาค่าส่ง'
        : 'ค่าจัดส่ง: ระบบยังคำนวณไม่ได้ในขณะนี้ (ห้ามเดาค่าส่ง) — ให้ชวนกดลิงก์เช็กระยะท้ายข้อความ หรือติดต่อร้าน',
    )
  }
  if (d.freeShipping) {
    lines.push(
      d.freeShipping.enforced && d.freeShipping.threshold !== null
        ? `กติกาส่งฟรี (แอดมินตั้ง): สั่งครบยอด ${d.freeShipping.threshold}฿ ขึ้นไป = ส่งฟรี`
        : 'กติกาส่งฟรี: ขณะนี้ร้านยังไม่เปิดใช้โปรส่งฟรี (ห้ามสัญญาส่งฟรีกับลูกค้า)',
    )
  }
  if (d.zonesUnavailable) {
    lines.push('ตารางโซนค่าส่ง: ยังดึงไม่ได้ (ห้ามเดาค่าส่ง — ใช้ลิงก์เช็กระยะ/ติดต่อร้าน)')
  }
  lines.push(
    'กติกาการตอบ: ยืนยันสิทธิ์/ค่าส่งให้ลูกค้าได้ทันทีจากบล็อกนี้ (ไม่ต้องรอทีมงาน) · ชวนสั่งต่อผ่านลิงก์ท้ายข้อความที่ระบบแนบให้เสมอ · ห้ามเขียนลิงก์เอง',
  )
  return lines
}

/** pure — footer ลิงก์ท้ายข้อความ (ระบบเขียน — AI ห้ามเขียนลิงก์เอง ตามกติกา R57/พรอมป์เดิม)
 *  token = opaque handoff token ของ migration 245 (ห้ามใส่ PSID ดิบใน URL — F-B3)
 *  R216fix (e2e live 2026-12-20): เว็บถอด ?s= ด้วย decodeSocialContextParam
 *  (b64url JSON {v:1,src,t,h} — fail-closed) → เข้ารหัส token ในรูปแบบเดียวกัน
 *  (h=token) เพื่อให้ Layout จับลง handoff แล้วหน้า /check-delivery อ่าน
 *  readSocialHandoff()?.h ยิง social-location-confirm ได้จริง (ปิดลูปส่งสรุปเข้าแชท)
 *  summary = บริบทที่ระบบเขียน (ไม่มี URL · ≤ 200 ตัวอักษร — เว้นว่าง = ใช้บรรทัดมาตรฐาน) */
export function buildDeliveryFooterLink(site: string, token: string | null, summary?: string): string {
  const base = String(site || 'https://biteme-baby.com').replace(/\/$/, '')
  let sParam = ''
  if (token) {
    const t = String(summary || '').trim().slice(0, 200)
    const safeSummary =
      t && !/https?:\/\//i.test(t)
        ? t
        : 'ระบบแนบลิงก์เช็กระยะจัดส่ง — เปิดแล้วปักหมุด GPS/แผนที่ ระบบคำนวณค่าส่งตามโซนร้านให้ทันที'
    try {
      const json = JSON.stringify({ v: 1, src: 'messenger', t: safeSummary, h: String(token) })
      const bytes = new TextEncoder().encode(json)
      let bin = ''
      for (const b of bytes) bin += String.fromCharCode(b)
      sParam = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    } catch { sParam = '' } // เข้ารหัสไม่ได้ = ลิงก์แบบไม่มี token (ยังเช็คบนหน้าเว็บได้)
  }
  const checkUrl = sParam ? `${base}/check-delivery?s=${sParam}` : `${base}/check-delivery`
  return (
    `📍 เช็กระยะจากพิกัดของคุณเอง (GPS/ปักหมุดบนแผนที่) กดลิงก์นี้เลยครับ: ${checkUrl}\n` +
    `🔗 ลิงก์เปิดเว็บภายนอก Facebook/Messenger — ถ้าแตะแล้วยังค้างในแอป ให้กดคัดลอกลิงก์แล้ววางใน Chrome/Safari\n` +
    `🍽️ สั่งอาหารได้ที่ ${base}/shop`
  )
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
    lines.push(
      d.freeShipping.enforced && d.freeShipping.threshold !== null
        ? `โปรส่งฟรี (ตามที่ร้านตั้ง): สั่งครบยอด ${d.freeShipping.threshold} บาท ขึ้นไป = ส่งฟรีครับ`
        : 'โปรส่งฟรี: ขณะนี้ร้านยังไม่เปิดใช้โปรส่งฟรีครับ',
    )
  }
  lines.push('พิกัดนี้จะติดไปหน้าชำระเงินให้อัตโนมัติ — ไม่ต้องปักหมุดซ้ำครับ')
  return lines.join('\n')
}
