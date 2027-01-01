// ============================================
// Bite Me Baby — Google Maps Platform Integration
// Production-ready wrappers for:
//   - Google Routes API   (driving distance/duration + polyline)
//   - Geocoding API       (address ↔ lat/lng)
//   - Places Autocomplete (address search)
//   - Maps JavaScript SDK (interactive maps)
// ============================================

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? ''
// R21e cosmetic (Owner "รวม haversine"): canonical = deliveryRouter.haversineDistanceKm
// (สูตรเดียวกันทุกตัวอักษร — เดิม copy ซ้ำ 3 ฉบับ) — deliveryRouter ไม่ import ไฟล์นี้ → ไม่มี cycle
import { haversineDistanceKm } from './deliveryRouter'
// R251: กรอบค้นหาที่อยู่รอบร้าน + ตรวจขอบเขต (กัน geocode ข้ามจังหวัด → ระยะ/ค่าส่งมั่ว)
import {
  buildBoundsParam,
  buildViewboxFromCenter,
  isWithinAcceptRadius,
  GEOCODE_ACCEPT_KM_DEFAULT,
  type GeocodeAreaOptions,
} from './geoBounds'
const ROUTES_KEY = import.meta.env.VITE_GOOGLE_ROUTES_API_KEY ?? MAPS_KEY
const MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID ?? ''

/** Returns true when at least one Google key is set. */
export function isGoogleMapsConfigured(): boolean {
  return MAPS_KEY.length >= 10 || ROUTES_KEY.length >= 10
}

// ---------------------------------------------------------------------------
// Google Routes API  — driving distance & duration
// https://developers.google.com/maps/documentation/routes-overview
// ---------------------------------------------------------------------------

export interface GoogleRouteResult {
  origin: { latitude: number; longitude: number }
  destination: { latitude: number; longitude: number }
  distanceKm: number
  durationSec: number
  polyline?: string           // decoded polyline of the route
  providerId?: string         // which route was chosen
  travelMode?: 'DRIVE' | 'WALK' | 'BIKE' | 'TRANSIT'
}

export interface GoogleRoutesRequest {
  origin: { latitude: number; longitude: number }
  destination: { latitude: number; longitude: number }
  travelMode?: 'DRIVE' | 'WALK' | 'BIKE' | 'TRANSIT'
  routingPreference?: 'TRAFFIC_AWARE' | 'TRAFFIC_AWARE_OPTIMAL'
  languageCode?: string
  regionCode?: string
}

/** Compute a route via Google Cloud Routes API (v1). */
export async function computeGoogleRoute(
  params: GoogleRoutesRequest,
  apiKey: string = ROUTES_KEY || MAPS_KEY,
): Promise<GoogleRouteResult | null> {
  if (!apiKey || apiKey.length < 10) {
    console.warn('[GoogleMaps] No API key configured, returning null')
    return null
  }

  const url = `https://routes.googleapis.com/directions/v2/calculations/driving`
  const body = {
    originLocation: {
      latitude: params.origin.latitude,
      longitude: params.origin.longitude,
    },
    destinationLocation: {
      latitude: params.destination.latitude,
      longitude: params.destination.longitude,
    },
    travelingSalespersonOptions: {},
    computationLanguage: 'BILINGUAL',
    fields: ['distanceMeters', 'duration'],
    languageCode: params.languageCode ?? 'th',
    regionCode: params.regionCode ?? 'TH',
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'distanceMeters,duration,routeLatLngPairs,providers,travelModes',
      },
      body: JSON.stringify(body),
    })

    if (!res.ok) {
      const errText = await res.text()
      console.error('[GoogleMaps] Routes API error:', res.status, errText)
      return null
    }

    const data = await res.json()
    const routes = data.routes?.[0]
    if (!routes) return null

    const distanceM = routes.distanceMeters ?? 0
    const duration = routes.duration ?? 0

    let polyline: string | undefined
    if (routes.routeLatLngPairs?.polylineEncoded) {
      polyline = routes.routeLatLngPairs.polylineEncoded
    }

    return {
      origin: params.origin,
      destination: params.destination,
      distanceKm: Math.round(distanceM / 100) / 10,
      durationSec: Number(duration) || 0,
      polyline,
      providerId: routes.providers?.[0]?.providerId,
      travelMode: 'DRIVE',
    }
  } catch (e) {
    console.error('[GoogleMaps] computeGoogleRoute failed:', e)
    return null
  }
}

export interface GeocodeResult {
  lat: number
  lng: number
  formattedAddress: string
  placeId?: string
}

export async function reverseGeocode(lat: number, lng: number, apiKey: string = MAPS_KEY): Promise<GeocodeResult | null> {
  // Google first (R9 เดิม) — คีย์ปกติ = ผลจาก Google
  if (apiKey || apiKey.length >= 10) {
    const url = 'https://maps.googleapis.com/maps/api/geocode/json'
    try {
      const res = await fetch(`${url}?latlng=${lat},${lng}&key=${apiKey}&language=th`)
      if (res.ok) {
        const json = await res.json()
        if (json.status === 'OK' && json.results?.[0]) {
          const r = json.results[0]
          return { lat: r.geometry.location.lat, lng: r.geometry.location.lng, formattedAddress: r.formatted_address, placeId: r.place_id }
        }
      }
    } catch { /* ตกไป fallback ด้านล่าง */ }
  }
  // R48 (Owner: "กด use location แล้วให้เติมที่อยู่อัตโนมัติ") — Google ติด
  // restriction/โควตา/คีย์ยังไม่นิ่ง = fallback Nominatim (OSM · ไม่ใช้คีย์ · CORS เปิด)
  // ใช้ทั้งลูกค้า (handleConfirmLocation/handleUseGps) และจุดอื่นที่เรียก reverseGeocode
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}&accept-language=th&zoom=18`,
    )
    if (!res.ok) return null
    const j = await res.json()
    if (!j?.display_name) return null
    return {
      lat: Number(j.lat) || lat,
      lng: Number(j.lon) || lng,
      formattedAddress: String(j.display_name),
    }
  } catch { return null }
}

export async function geocodeAddress(address: string, apiKey: string = MAPS_KEY, opts?: GeocodeAreaOptions): Promise<GeocodeResult | null> {
  const shop = opts?.shop && Number.isFinite(opts.shop.latitude) && Number.isFinite(opts.shop.longitude) ? opts.shop : null
  const acceptKm = opts?.acceptKm != null && Number.isFinite(Number(opts.acceptKm)) && Number(opts.acceptKm) > 0 ? Number(opts.acceptKm) : GEOCODE_ACCEPT_KM_DEFAULT
  // R232: Google first when a key exists — but Google may be present yet restricted/
  // limited (no result, non-OK status, network error). Names must not silently dead-end
  // in “not found” when OpenStreetMap/Nominatim can answer without a key (country=th).
  if (apiKey && apiKey.length >= 10) {
    const url = 'https://maps.googleapis.com/maps/api/geocode/json'
    // R251: ใส่ bounds รอบพิกัดร้าน (bias ให้ผลในพื้นที่ก่อน) — ยังต้องตรวจระยะซ้ำด้านล่าง
    const bounds = shop ? `&bounds=${encodeURIComponent(buildBoundsParam(shop, acceptKm))}` : ''
    try {
      const res = await fetch(`${url}?address=${encodeURIComponent(address)}&key=${apiKey}&language=th&components=country:th${bounds}`)
      if (res.ok) {
        const json = await res.json()
        if (json.status === 'OK' && json.results?.[0]) {
          const r = json.results[0]
          const hit = { lat: r.geometry.location.lat, lng: r.geometry.location.lng, formattedAddress: r.formatted_address, placeId: r.place_id }
          // R251: ผลนอกเขตร้าน = ไม่ใช้ (กันพิกัดข้ามจังหวัด → ระยะ/ค่าส่งมั่ว)
          if (!isWithinAcceptRadius(shop, { latitude: hit.lat, longitude: hit.lng }, acceptKm)) return null
          return hit
        }
      }
    } catch { /* Google unavailable → Nominatim below */ }
  }
  // R232 fallback (mirror reverseGeocode R48): address text → coords via Nominatim.
  // No key, CORS-open, Thailand-bounded. ZERO-FAKE: any failure / no hit = null.
  // R251: มีพิกัดร้าน = จำกัดกรอบค้นหา (viewbox + bounded=1) + ตรวจระยะก่อนใช้
  const box = shop ? `&viewbox=${buildViewboxFromCenter(shop, acceptKm)}&bounded=1` : ''
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=th&accept-language=th${box}&q=${encodeURIComponent(address)}`,
    )
    if (!res.ok) return null
    const j = await res.json()
    const hit = Array.isArray(j) ? j[0] : null
    if (!hit?.lat || !hit?.lon || !hit?.display_name) return null
    const lat = Number(hit.lat)
    const lng = Number(hit.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null
    if (!isWithinAcceptRadius(shop, { latitude: lat, longitude: lng }, acceptKm)) return null
    return { lat, lng, formattedAddress: String(hit.display_name) }
  } catch { return null }
}

export interface PlacePrediction {
  description: string
  placeId: string
}

export async function getPlaceAutocomplete(input: string, apiKey: string = MAPS_KEY, location?: { lat: number; lng: number }): Promise<PlacePrediction[]> {
  if (!apiKey || apiKey.length < 10 || !input || input.length < 2) return []
  const url = 'https://maps.googleapis.com/maps/api/place/queryautocomplete/json'
  let qs = `input=${encodeURIComponent(input)}&key=${apiKey}&language=th`
  if (location) qs += `&location=${location.lat},${location.lng}&radius=50000`
  try {
    const res = await fetch(`${url}?${qs}`)
    if (!res.ok) return []
    const json = await res.json()
    if (json.status !== 'OK' || !json.predictions) return []
    return json.predictions.map((p: any) => ({ description: p.description, placeId: p.place_id }))
  } catch { return [] }
}

export async function getPlaceDetails(placeId: string, apiKey: string = MAPS_KEY): Promise<{ lat: number; lng: number; name: string; formattedAddress: string } | null> {
  if (!apiKey || apiKey.length < 10) return null
  const url = 'https://maps.googleapis.com/maps/api/place/details/json'
  try {
    const res = await fetch(`${url}?place_id=${placeId}&key=${apiKey}&language=th`)
    if (!res.ok) return null
    const json = await res.json()
    if (json.status !== 'OK' || !json.result) return null
    const r = json.result
    return { lat: r.geometry?.location?.lat ?? 0, lng: r.geometry?.location?.lng ?? 0, name: r.name ?? r.formatted_address ?? '', formattedAddress: r.formatted_address ?? '' }
  } catch { return null }
}

let googleMapsLoaded = false
let googleMapsPromise: Promise<void> | null = null
// PHASE 2 (2026-10-20): เหตุผลที่ SDK โหลดไม่สำเร็จ — UI แสดงได้ตรงจริง
// (missing_key / script_error / no_maps_object) แทนที่จะ "แผนที่ว่างเงียบ ๆ"
let googleMapsLoadError: string | null = null

export function getGoogleMapsLoadError(): string | null {
  return googleMapsLoadError
}

export function loadGoogleMapsJS(): Promise<void> {
  if (googleMapsLoaded) return Promise.resolve()
  if (googleMapsPromise) return googleMapsPromise
  // UXSWEEP P2-1 (R210): เลิก console.log คีย์แฝงทุกครั้งที่โหลดแผนที่ (noise บนโปรดักชัน)
  // เหลือเฉพาะ console.warn ตอนไม่มีคีย์จริงด้านล่าง + getGoogleMapsLoadError() ให้ UI อ่าน
  // Owner 2026-10-18: MAP_ID ต้องไม่บังคับ — ใช้แค่ key ก็โหลดแผนที่ได้ (Map ID เป็นคนละเรื่อง
  // กับการโหลด SDK เดิมบังคับทั้งคู่ → ถ้า env ฝั่ง prod ไม่ได้ตั้ง MAP_ID แผนที่จะว่างเงียบ ๆ)
  if (!MAPS_KEY || MAPS_KEY.length < 10) {
    console.warn('[GoogleMaps] Missing API key, MAPS_KEY length:', MAPS_KEY.length)
    googleMapsLoadError = 'ไม่พบ VITE_GOOGLE_MAPS_API_KEY ในการ build นี้'
    googleMapsLoaded = true
    return Promise.resolve()
  }
  googleMapsPromise = new Promise<void>((resolve) => {
    if ((window as any).google?.maps) { googleMapsLoaded = true; resolve(); return }
    // PHASE 3 (2026-10-20): จับ auth failure ของ Google Maps แบบเงียบ (key ถูกปฏิเสธ /
    // Referer ไม่ผ่าน restriction / Maps JavaScript API ไม่ได้เปิดใน key) — เดิม
    // โหลดได้แต่แผนที่ว่างและไม่รู้สาเหตุ → เก็บเหตุผล + แจ้ง UI ผ่าน event
    const w = window as unknown as { gm_authFailure?: () => void }
    w.gm_authFailure = () => {
      googleMapsLoadError = 'Google Maps ปฏิเสธ key — ตรวจ API restrictions บน key (ต้องมี Maps JavaScript API), Website restrictions (ต้องครอบคลุม https://biteme-baby.com/*) และ billing'
      window.dispatchEvent(new Event('bmb-maps-error'))
    }
    const s = document.createElement('script')
    s.src = `https://maps.googleapis.com/maps/api/js?key=${MAPS_KEY}&loading=async&libraries=maps,places`
    s.async = true; s.defer = true
    s.onload = () => {
      if ((window as any).google?.maps) {
        googleMapsLoaded = true
        googleMapsLoadError = null
      } else {
        // key ถูกปฏิเสธ / API ยังไม่เปิด / billing — script โหลดได้แต่ไม่มี object
        googleMapsLoadError = 'Google Maps ถูกปฏิเสธ — ตรวจ API key restrictions, การเปิด API และ billing'
        googleMapsLoaded = true
      }
      resolve()
    }
    s.onerror = () => {
      console.error('[GoogleMaps] Failed to load SDK')
      googleMapsLoadError = 'โหลด Google Maps SDK ไม่สำเร็จ (เครือข่ายหรือ key ถูกบล็อก)'
      googleMapsLoaded = true
      resolve()
    }
    document.head.appendChild(s)
  })
  return googleMapsPromise
}

/** Map ID (ถ้ามี) — ใช้ตอนสร้าง google.maps.Map เพื่อเปิด cloud styling/AdvancedMarker ได้ */
export function getGoogleMapId(): string {
  // รับเฉพาะค่าที่เป็น Map ID จริง (a-z0-9_- ไม่มีช่องว่าง/เครื่องหมาย =) —
  // เคยเจอค่า "BmB web Map=fe097b..." (ชื่อแผนที่ติดมากับ ID) แล้ว Map ไม่ยอมใช้ mapId นั้น
  return /^[A-Za-z0-9_-]{6,}$/.test(MAP_ID) ? MAP_ID : ''
}

export function isGoogleMapsJSReady(): boolean { return googleMapsLoaded && !!(window as any).google?.maps }

// R21e cosmetic: delegate ไป canonical haversine (deliveryRouter) — เดิมเป็นสูตร copy ซ้ำกัน
export function haversineDistanceSimple(lat1: number, lon1: number, lat2: number, lon2: number): number {
  return haversineDistanceKm(lat1, lon1, lat2, lon2)
}