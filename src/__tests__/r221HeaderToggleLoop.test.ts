// R221 (Owner 2026-12-21 "บาร์ด้านบนกระพริบ — เห็นบาร์ซ้อน/หายสลับกันเอง ทุกหน้าทุกอุปกรณ์"):
// ภาพหน้าจอจับได้ทั้งสถานะ "บาร์หายไป" และ "บาร์ทับเนื้อหา" ในเวลาใกล้กัน = วงวน toggle
// ของฟีเจอร์ hide-on-scroll: ยุบบาร์ → layout สูงหาย 64px → browser clamp scrollY เอง
// → scroll event ที่ y ลดลงถูกเข้าใจเป็น "เลื่อนขึ้น" → เปิดบาร์ → วนไม่รู้จบ
// แก้ = cooldown 350ms หลัง toggle (เมิน event ที่ layout เองจุดชนวน แต่ยัง sync lastScroll)
// + deadzone 2px + headerHiddenRef กัน state เก่าใน closure
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '../..', p), 'utf8')
const layoutSrc = read('src/components/layout/Layout.tsx')

describe('R221 · แก้บาร์ด้านบนกระพริบ (วงวน toggle ของ hide-on-scroll)', () => {
  it('มี cooldown หลัง toggle — scroll event ที่ layout เองจุดชนวน (350ms) ต้องไม่ถูกใช้ตัดสินทิศทาง', () => {
    expect(layoutSrc).toContain('let settleUntil = 0')
    expect(layoutSrc).toContain('if (now < settleUntil) {')
    expect(layoutSrc).toContain('settleUntil = now + 350')
  })

  it('ช่วง cooldown ยังต้อง sync lastScrollRef ทุกเฟรม (ห้ามข้าม — ค่าที่ browser clamp แล้วคือ baseline จริง)', () => {
    const cooldownBlock = layoutSrc.match(/if \(now < settleUntil\) \{[\s\S]*?\n[ ]{8}\}/)
    expect(cooldownBlock).not.toBeNull()
    expect(cooldownBlock![0]).toContain('lastScrollRef.current = y')
    expect(cooldownBlock![0]).toContain('return')
  })

  it('deadzone 2px + toggle ผ่าน headerHiddenRef (กัน state เก่าใน closure — set ทั้ง ref และ state พร้อมกัน)', () => {
    expect(layoutSrc).toContain('y > lastScrollRef.current + 2 && y > threshold')
    expect(layoutSrc).toContain('y < lastScrollRef.current - 2')
    expect(layoutSrc).toContain('headerHiddenRef.current = true')
    expect(layoutSrc).toContain('headerHiddenRef.current = false')
    expect(layoutSrc).toContain('const headerHiddenRef = useRef(false)')
  })

  it('ฟีเจอร์ hide-on-scroll ยังครบเหมือนเดิม (ยุบที่ >100px · เปิดกลับเมื่อเลื่อนขึ้น · wrapper ยุบด้วย height 0)', () => {
    expect(layoutSrc).toContain('const threshold = 100')
    expect(layoutSrc).toContain('setHeaderHidden(true)')
    expect(layoutSrc).toContain('setHeaderHidden(false)')
    expect(layoutSrc).toContain('height: headerHidden && headerH > 0 ? 0 : undefined')
    expect(layoutSrc).toContain('className="sticky top-0 z-50 overflow-hidden transition-[height] duration-300"')
  })
})
