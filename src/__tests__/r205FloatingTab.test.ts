// ============================================
// Bite Me Baby — R205 (เฟส F) Floating เป็นหมวดเฉพาะใน /admin/marketing
//   Owner อนุมัติ: แยกออกมาเป็นหมวดจัดการเฉพาะ เลือกจากทุกแหล่งได้ง่ายแบบเดิม
//   เดิม: FloatingAdTab ฝังท้ายแท็บ 📈 รายงาน & ตั้งค่า (หาไม่เจอ), pool กรองเงียบหาย,
//   ต้องเลื่อนขึ้นไปกดบันทึกเอง (ลืม = การ์ดหาย), Preview ไม่ผ่านเงื่อนไขจริง,
//   สวิตช์แยกแหล่งถูกตั้งได้แต่ตัวตัดสินหน้าร้านไม่อ่าน
// ============================================
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'
import floatingSrc from '../components/admin/FloatingAdTab.tsx?raw'

describe('R205 เฟส F — ที่อยู่หมวด Floating', () => {
  it('/admin/marketing มีแท็บ 🪧 โฆษณาลอย แยกเฉพาะ และ FloatingAdTab อยู่ใต้แท็บนี้แท็บเดียว', () => {
    expect(marketingSrc).toContain("{ id: 'floating_ad', label: '🪧 โฆษณาลอย' }")
    expect(marketingSrc).toContain("floating_ad: 'floating_ad'")
    expect(marketingSrc).toContain("{tab === 'floating_ad' && (")
    expect(marketingSrc.match(/<FloatingAdTab load=\{load\} \/>/g)).toHaveLength(1)
    expect(marketingSrc).not.toContain("{tab === 'report_settings' && (\n        <FloatingAdTab load={load} />")
  })

  it('ทางลัดทุกจุดชี้เข้าหมวดใหม่: ปุ่มในหน้าสร้างภาพ (R246: เหลือหน้าเดียว — ContentTab ถูกยุบ)', () => {
    expect(marketingSrc).toContain("onGoFloatingAd={() => setTab('floating_ad')}")
    // R246: ไม่มีสำเนาที่ 2 ของหน้าสร้างภาพอีก (ContentTab ถูกลบ)
    expect(fs.existsSync(path.resolve(__dirname, '../components/admin/ContentTab.tsx'))).toBe(false)
  })
})

describe('R205 เฟส F — เลือกจากทุกแหล่งแบบโปร่งใส + บันทึกอัตโนมัติ + Preview จริง', () => {
  it('pool ไม่กรองเงียบอีก: ทุกแหล่งเห็นครบพร้อมเหตุผลรายตัวและค้นหาได้', () => {
    expect(floatingSrc).toContain('function promoPoolInfo')
    expect(floatingSrc).toContain('รออนุมัติ — เพิ่มไว้ก่อนได้ จะแสดงเมื่ออนุมัติ')
    expect(floatingSrc).toContain('data-testid="floating-pool-search"')
    expect(floatingSrc).toContain("src.canAdd === false ? '—' : '+ เพิ่ม'")
    expect(floatingSrc).toContain('disabled={src.canAdd === false}')
    // pool เดิมที่กรองทิ้งแบบเงียบต้องหายไป
    expect(floatingSrc).not.toContain('promos.filter((p) => p.is_banner && p.is_active !== false && p.banner_image)')
  })

  it('การ์ดบันทึกอัตโนมัติทุกการแตะ (persist) ไม่ต้องเลื่อนไปกดบันทึก', () => {
    expect(floatingSrc).toContain('const persist = useCallback(async (next: FloatingAdConfig) => {')
    expect(floatingSrc).toContain('void persist({ ...config, items: [...(config.items ?? []), newItem] })')
    expect(floatingSrc).toContain('บันทึกล่าสุดไม่สำเร็จ — กดปุ่มบันทึกการตั้งค่าทั้งหมดด้านบนอีกครั้ง')
  })

  it('Preview และสรุปสดใช้ resolver ตัวเดียวกับหน้าร้าน + เหตุผลรายใบที่ยังไม่ขึ้น', () => {
    expect(floatingSrc).toContain('resolveFloatingAdCards({')
    expect(floatingSrc).toContain('approvedApprovalIds,')
    expect(floatingSrc).toContain('data-testid="floating-live-count"')
    expect(floatingSrc).toContain('const itemBlockReason')
    expect(floatingSrc).toContain('ยังไม่แสดง: {itemBlockReason(item)}')
    expect(floatingSrc).not.toContain('const previewPromos: FloatingBannerPromo[] = displayItems')
  })

  it('ตัดสวิตช์แยกแหล่งที่ตัวตัดสินไม่อ่านออก (เหลือเพดานรวมตัวเดียวตามความจริง)', () => {
    expect(floatingSrc).not.toContain('updateSourceConfig')
    expect(floatingSrc).not.toContain('sourceKeyOf')
    expect(floatingSrc).toContain('จำนวนสูงสุดด้านบนคือเพดานรวมทุกแหล่ง')
  })
})
