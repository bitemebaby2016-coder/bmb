// ============================================
// Bite Me Baby — R243: ดรอปดาวน์ "ที่จำไว้" ชุดกลาง (หนังสือเบอร์ 262 + ที่จำเครื่อง R228)
// กติกา Owner 2026-12-28 (2B): พิกัด POD จากไรเดอร์เป็นที่จำหลัก — ขึ้นก่อนเสมอในดรอปดาวน์
// ทุกจุดใช้ชุดนี้: POS (AdminPos) / Checkout (เว็บ) / TalkToBite — เลือกหลายที่ได้ (ดรอปดาวน์)
// ค่าส่งไม่เคยจำ: เลือกที่แล้วคำนวณใหม่จากศูนย์ขนส่งเสมอ (compute_delivery_fee ฝั่งเดิม)
// ============================================
import type { DeliveryPlaceRow } from '@/lib/deliveryPlaceBook'

/** แถวที่จำแบบรวม (server book + device-local) — id ต้องไม่ชนข้ามแหล่ง */
export interface SavedPlaceOption {
  id: string
  label: string
  addressText: string
  latitude: number | null
  longitude: number | null
  /** rider_pod = ที่จำหลัก (2B) · customer_checkout/pos_home/admin_manual = ลูกค้า/POS/แอดมิน · device = ที่จำในเครื่อง (R228) */
  source: string
  badge: string
  lastSeenAt?: string | null
}

function placeLabel(row: DeliveryPlaceRow): string {
  const t = (row.address_text ?? '').trim()
  if (t) return t.length > 48 ? t.slice(0, 48) + '…' : t
  if (row.latitude != null && row.longitude != null) return `${Number(row.latitude).toFixed(4)}, ${Number(row.longitude).toFixed(4)}`
  // R245: แถว "รอพิกัด" (บันทึกตั้งแต่สร้างออเดอร์) — โชว์ชื่อลูกค้าที่จำไว้ก่อนป้ายกลาง
  const n = (row.customer_name ?? '').trim()
  if (n) return n
  return 'ที่จำไว้ (ไม่มีพิกัด)'
}

/** R245: แถวยังไม่มีพิกัด = "รอพิกัดไรเดอร์" (สร้างตั้งแต่สร้างออเดอร์ · ไรเดอร์ปัก POD แล้วประกอบอัตโนมัติ) */
export function isPendingPlaceRow(row: { latitude: number | null | undefined; longitude: number | null | undefined }): boolean {
  return row.latitude == null || row.longitude == null
}

export function sourceBadge(source: string): string {
  if (source === 'rider_pod') return '📍 ไรเดอร์ส่งถึง'
  if (source === 'customer_checkout') return 'สั่งเอง'
  if (source === 'pos_home') return 'จาก POS'
  if (source === 'admin_manual') return 'แอดมินบันทึก'
  if (source === 'device') return 'ในเครื่องนี้'
  return source
}

/** pure — รวมแถวเซิร์ฟเวอร์ให้ขึ้นก่อน (POD เป็นหลักสุดแล้วเรียงล่าสุดก่อนตาม last_seen_at จาก query) */
export function toSavedPlaceOptions(rows: DeliveryPlaceRow[]): SavedPlaceOption[] {
  return rows.map((r) => ({
    id: `srv:${r.id}`,
    label: placeLabel(r),
    addressText: (r.address_text ?? '').trim(),
    latitude: r.latitude != null ? Number(r.latitude) : null,
    longitude: r.longitude != null ? Number(r.longitude) : null,
    source: r.source,
    badge: isPendingPlaceRow(r) ? `${sourceBadge(r.source)} · รอพิกัดไรเดอร์` : sourceBadge(r.source),
    lastSeenAt: r.last_seen_at ?? null,
  }))
}

export interface SavedPlacesDropdownProps {
  options: SavedPlaceOption[]
  /** ค่าที่กำลังใช้อยู่ (id ของ option) — ว่าง = ยังไม่เลือกจากดรอปดาวน์ */
  value: string
  onSelect: (opt: SavedPlaceOption) => void
  testId?: string
  labelTestId?: string
}

export function SavedPlacesDropdown({ options, value, onSelect, testId, labelTestId }: SavedPlacesDropdownProps) {
  if (options.length === 0) return null
  return (
    <label className="block text-xs text-brand-muted" data-testid={labelTestId}>
      ที่จำไว้ (เบอร์นี้)
      <select
        className="input mt-1"
        data-testid={testId}
        value={value}
        onChange={(e) => {
          const opt = options.find((o) => o.id === e.target.value)
          if (opt) onSelect(opt)
        }}
      >
        <option value="">— เลือกที่จำไว้ —</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.badge ? `[${o.badge}] ` : ''}{o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
