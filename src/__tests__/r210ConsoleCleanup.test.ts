// ============================================
// Bite Me Baby — UXSWEEP P2-1 (R210) ไม่มี console.log debug หลุดขึ้นโปรดักชัน
//   เดิม: RiderPwaPage พิมพ์ log ทุกขั้นการส่งมอบ POD (7 จุด) และ googleMaps.ts
//   พิมพ์คีย์แฝงทุกครั้งที่โหลดแผนที่ — noise ในคอนโซลผู้ใช้จริงและรกการไล่บั๊ก
//   แก้: ลบ log ทั้งหมด คงเฉพาะ console.error ตอน completeDelivery พังจริง (+warn ไม่มีคีย์)
// ============================================
import { describe, it, expect } from 'vitest'
import riderSrc from '../pages/RiderPwaPage.tsx?raw'
import googleMapsSrc from '../lib/googleMaps.ts?raw'

describe('R210 P2-1 — ไม่มี console.log ค้างใน RiderPwaPage / googleMaps', () => {
  it('RiderPwaPage ไม่มี console.log เหลือ แต่ console.error ตอนส่งมอบพังยังอยู่', () => {
    expect(riderSrc).not.toContain('console.log(')
    expect(riderSrc).toContain('console.error(`[completeDelivery] ERROR')
  })

  it('googleMaps ไม่พิมพ์คีย์แฝงอีก แต่คงคำเตือนเมื่อไม่มีคีย์จริง', () => {
    expect(googleMapsSrc).not.toContain('console.log(')
    expect(googleMapsSrc).not.toContain('maskedKey')
    expect(googleMapsSrc).toContain("console.warn('[GoogleMaps] Missing API key")
  })
})
