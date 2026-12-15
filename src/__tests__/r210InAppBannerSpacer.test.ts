// ============================================
// Bite Me Baby — UXSWEEP P2-4 (R210) แบนเนอร์ FB WebView ไม่ทับเนื้อหาด้านล่าง
//   เดิม: spacer ค่าตาย h-20 (80px) ขณะความสูงจริงบนมือถือ ≈150px+ (ข้อความหลายบรรทัด
//   + ปุ่มคัดลอก/ติดตั้งวางซ้อน) → หัวข้อ/แถบแรกของหน้าจอจมหายใต้แบนเนอร์ fixed
//   แก้: วัดความสูงจริงด้วย ResizeObserver เป็น spacer พอดี (ค่าตายคงไว้เฉพาะก่อนวัดครั้งแรก)
//   หมายเหตุ: hooks วัดต้องอยู่ก่อน early return — กฎ R90-hotfix ในไฟล์นี้ห้ามละเมิด
// ============================================
import { describe, it, expect } from 'vitest'
import inappSrc from '../components/InAppBrowserBanner.tsx?raw'

describe('R210 P2-4 — InAppBrowserBanner: spacer เท่าความสูงจริง + hooks ก่อน early return', () => {
  it('banner มี ref วัดความสูง + ResizeObserver และ spacer ใช้ค่าที่วัดได้', () => {
    expect(inappSrc).toContain('ref={bannerRef}')
    expect(inappSrc).toContain('const measure = () => setBannerH(el.offsetHeight)')
    expect(inappSrc).toContain('new ResizeObserver(measure)')
    expect(inappSrc).toContain('data-testid="inapp-banner-spacer"')
    expect(inappSrc).toContain('style={bannerH > 0 ? { height: bannerH } : undefined}')
  })

  it('hooks วัดความสูงอยู่ก่อน early return (กฎ R90 ของไฟล์นี้)', () => {
    const hookAt = inappSrc.indexOf('const bannerRef = useRef<HTMLDivElement>(null)')
    const returnAt = inappSrc.indexOf('if (!isFB || dismissed) return')
    expect(hookAt).toBeGreaterThan(-1)
    expect(returnAt).toBeGreaterThan(hookAt)
  })

  it('ปุ่ม "เข้าใจแล้ว" (dismiss) แตะง่ายขั้นต่ำ 44px', () => {
    expect(inappSrc).toContain('text-sm underline min-h-[44px] px-3')
  })
})
