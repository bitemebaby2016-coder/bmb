// ============================================
// Bite Me Baby — UXSWEEP P2-5 (R210) สถานะผิดพลาดทุกหน้าต้องมีทางออก (ปุ่มลองใหม่)
//   เดิม: OrderTrackPage load ไม่มี catch → โหลดพังแล้วแช่ "กำลังโหลด…" ตลอดกาล
//   (loaded=true แต่ !order ตกเงื่อนไข loading) · ViralPage/RewardsPage โชว์ข้อความ
//   error อย่างเดียว ปุ่มใช้งานปิดตายถาวร ไม่มี retry ในหน้า
//   แก้: catch เก็บ loadError + บล็อก error มีปุ่มลองใหม่ · Viral/Rewards เพิ่ม retryKey
//   (แพทเทิร์นเดียวกับ RandomMenuPage เดิม) · poll/ออเดอร์ที่แสดงอยู่ไม่ถูกซ่อนเพราะ error
// ============================================
import { describe, it, expect } from 'vitest'
import trackSrc from '../pages/OrderTrackPage.tsx?raw'
import viralSrc from '../pages/ViralPage.tsx?raw'
import rewardsSrc from '../pages/RewardsPage.tsx?raw'

describe('R210 P2-5 — error states มี retry ทุกหน้า', () => {
  it('OrderTrack: load มี catch เก็บ loadError และมีบล็อก error+ปุ่มลองใหม่ก่อนเงื่อนไข loading', () => {
    expect(trackSrc).toContain("console.error('[OrderTrack] load failed:', e)")
    expect(trackSrc).toContain('setLoadError(true)')
    expect(trackSrc).toContain('if (loadError && !order) {')
    expect(trackSrc).toContain('data-testid="track-load-error"')
    expect(trackSrc).toContain('data-testid="track-retry"')
    expect(trackSrc.indexOf('if (loadError && !order)')).toBeLessThan(trackSrc.indexOf('if (!loaded || !order)'))
  })

  it('Viral: สถานะล้อสุ่มโหลดไม่สำเร็จมีปุ่มลองใหม่ผูก retryKey', () => {
    expect(viralSrc).toContain('const [retryKey, setRetryKey] = useState(0)')
    expect(viralSrc).toContain('}, [retryKey])')
    expect(viralSrc).toContain('data-testid="viral-spin-retry"')
    expect(viralSrc).toContain('data-testid="viral-spin-load-error"')
  })

  it('Rewards: ทั้งการ์ดแต้มและแคตตาล็อกมีปุ่มลองใหม่ (signed_out ไม่โชว์ปุ่ม)', () => {
    expect(rewardsSrc).toContain('}, [customer, retryKey])')
    expect(rewardsSrc).toContain('data-testid="loyalty-retry"')
    expect(rewardsSrc).toContain('data-testid="catalog-retry"')
    expect(rewardsSrc).toContain('{customer && !status && (')
  })
})
