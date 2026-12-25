// ============================================
// Bite Me Baby — Saved places book (R228)
// ============================================
// ลูกค้าเครื่องเดียวกันสั่งได้หลายที่: เก็บ "รายการพิกัดที่ยืนยันแล้ว" ไว้เลือกใช้ซ้ำ
// (device-local localStorage) โดยไม่ลบจุดปัจจุบัน — เพิ่มเติมจาก locationStore
// (locationStore ยังคงเป็น "จุดที่ใช้ตอนนี้" ชุดเดียวกับ checkout เดิมทุกสัญญา)
// กฎเดิม CR-2 คงอยู่: บันทึกเฉพาะพิกัด trusted (gps/manual) เท่านั้น
// ============================================

import type { CustomerLocation } from './locationStore'
import { isTrustedSource } from './locationStore'

export interface SavedPlace {
  id: string
  latitude: number
  longitude: number
  addressDetail: string
  source: 'gps' | 'manual'
  savedAt: number
}

const BOOK_KEY = 'bmb_saved_places'
export const MAX_SAVED_PLACES = 8

/** pure — พิกัดเข้าเกณฑ์บันทึกเป็น "ที่จำ" ไหม (trusted + ไม่ใช่ 0,0) */
export function isSavablePlace(loc: { latitude: number; longitude: number; source?: string; provenance?: string } | null | undefined): boolean {
  if (!loc) return false
  if (!Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude)) return false
  if (loc.latitude === 0 && loc.longitude === 0) return false
  return isTrustedSource(loc.provenance ?? loc.source)
}

function uid(): string {
  return 'sp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
}

/** pure — เพิ่ม/อัปเดตที่จำ (พิกัดเดียวกัน ~แม่น 4 ทศนิยม = อัปเดตแถวเดิม ไม่ซ้ำ) · ตัดท้ายสุดเกิน MAX */
export function upsertSavedPlace(list: SavedPlace[], loc: CustomerLocation, now: number = Date.now()): SavedPlace[] {
  if (!isSavablePlace(loc)) return list
  const src = (loc.provenance ?? loc.source) as 'gps' | 'manual'
  const key = (p: SavedPlace) => `${p.latitude.toFixed(4)},${p.longitude.toFixed(4)}`
  const mine = `${loc.latitude.toFixed(4)},${loc.longitude.toFixed(4)}`
  const existing = list.find((p) => key(p) === mine)
  const entry: SavedPlace = existing
    ? { ...existing, addressDetail: loc.addressDetail || existing.addressDetail, source: src, savedAt: now }
    : { id: uid(), latitude: loc.latitude, longitude: loc.longitude, addressDetail: loc.addressDetail || '', source: src, savedAt: now }
  const next = existing ? list.map((p) => (p.id === existing.id ? entry : p)) : [entry, ...list]
  return next.slice(0, MAX_SAVED_PLACES)
}

export function loadSavedPlaces(): SavedPlace[] {
  try {
    const raw = localStorage.getItem(BOOK_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((p): p is SavedPlace =>
      !!p && typeof p === 'object' &&
      Number.isFinite((p as SavedPlace).latitude) && Number.isFinite((p as SavedPlace).longitude) &&
      !((p as SavedPlace).latitude === 0 && (p as SavedPlace).longitude === 0) &&
      isTrustedSource((p as SavedPlace).source),
    ).slice(0, MAX_SAVED_PLACES)
  } catch { return [] }
}

export function persistSavedPlaces(list: SavedPlace[]): void {
  try { localStorage.setItem(BOOK_KEY, JSON.stringify(list)) } catch { /* storage unavailable */ }
}

/** บันทึกจุดปัจจุบันลงรายการที่จำ (เรียกหลัง setLocation ที่ยืนยันแล้วเท่านั้น) */
export function rememberPlace(loc: CustomerLocation): SavedPlace[] {
  const next = upsertSavedPlace(loadSavedPlaces(), loc)
  persistSavedPlaces(next)
  return next
}

export function removeSavedPlace(id: string): SavedPlace[] {
  const next = loadSavedPlaces().filter((p) => p.id !== id)
  persistSavedPlaces(next)
  return next
}
