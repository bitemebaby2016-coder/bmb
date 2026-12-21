// R220 (Owner 2026-12-21 "บาร์ด้านบน — โลโก้/ปุ่มเสียง/ปุ่มธีม — กระพริบตอนเลื่อนจอ
// ทุกหน้าทุกอุปกรณ์"): ต้นเหตุ = backdrop-filter บน sticky glass header (wrapper
// sticky + overflow-hidden + ยุบ height ตอน scroll) ทับภาพพื้นหลัง fixed ที่มี transform
// — บั๊ก compositing ที่ prefers-reduced-motion (R217) ปิดไม่ได้ จึงยังวูบแม้ปิด motion แล้ว
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '../..', p), 'utf8')
const css = read('src/index.css')
const layoutSrc = read('src/components/layout/Layout.tsx')
const headerSrc = read('src/components/layout/Header.tsx')

describe('R220 · แก้บาร์ด้านบนกระพริบตอนเลื่อนจอ (backdrop-filter compositing)', () => {
  it('แผ่น glass ถูกดันขึ้น GPU layer ของตัวเอง (translateZ(0)) — วิธีมาตรฐานกัน backdrop วูบตอนเลื่อน', () => {
    expect(css).toMatch(
      /html\[data-theme='dark'\] \.glass-surface[^{]*\{[^}]*transform:\s*translateZ\(0\)/,
    )
  })

  it('ภาพพื้นหลัง fixed ไม่มี transform อีก (scale ถูกแทนด้วย inset) — ตัวจุดวูบถูกถอด', () => {
    const rule = css.match(/\.site-background__img\s*\{[^}]*\}/)
    expect(rule).not.toBeNull()
    // เช็ค declaration จริง (ไม่นับคำในคอมเมนต์)
    expect(rule![0]).not.toMatch(/transform\s*:/)
    expect(rule![0]).toContain('inset: -48px')
    // กฎ reduce-motion ตัวเก่า (transform: none) ต้องถูกลบไปด้วย — ไม่มี transform ค้างในกฎใดของภาพนี้
    expect(css).not.toMatch(/\.site-background__img\s*\{\s*transform:/)
  })

  it('ฟีเจอร์ header ยุบตอนเลื่อนลงยังอยู่ครบ — แก้เฉพาะการ render ไม่แตะพฤติกรรม', () => {
    expect(layoutSrc).toContain('className="sticky top-0 z-50 overflow-hidden transition-[height] duration-300"')
    expect(layoutSrc).toContain('height: headerHidden && headerH > 0 ? 0 : undefined')
    expect(headerSrc).toContain('glass-surface')
  })

  it('R217 ยังอยู่ครบ — prefers-reduced-motion ยังปิด animation/transition ทั้งระบบ', () => {
    expect(css).toContain('animation: none !important')
    expect(css).toContain('transition: none !important')
  })
})
