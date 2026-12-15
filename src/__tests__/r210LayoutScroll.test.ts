// ============================================
// Bite Me Baby — UXSWEEP P1-1 (R210) โมเดลเลื่อนหน้าจริง + header hide + footer clearance
//   ปัญหาเดิมที่พิสูจน์จากโค้ด:
//   1. ไม่มี definite-height ancestor → <main> overflow-y-auto ไม่เคยเลื่อนเอง ตัวเลื่อนจริงคือ
//      window แต่ scrollMainToTop เลื่อนแค่ <main> และ listener ของ header ผูกแค่ <main>
//      → จิ้มลิงก์หน้าเดิมแล้วนิ่ง (ผิด L-3) และ header ไม่เคยยุบ
//   2. nav-visible ถูกใส่ตอน showBottomNav=false (กลับด้าน) → บรรทัดลิขสิทธิ์ท้าย Footer
//      จมหายหลัง BottomNav บนหน้า public
//   3. header ยุบด้วย -translate-y-full ทั้งที่อยู่ใน flow → ทิ้งแถบว่างค้างใน layout
//   แก้: scrollMainToTop เลื่อนทั้ง <main>+window · listener ฟัง window+main · header เป็น
//   sticky ยุบด้วย negative margin ตามความสูงจริง · nav-visible ติดเมื่อมี BottomNav
// ============================================
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { scrollMainToTop } from '@/lib/scrollTo'
import layoutSrc from '../components/layout/Layout.tsx?raw'
import scrollToSrc from '../lib/scrollTo.ts?raw'
import indexCssSrc from '../index.css?raw'

describe('R210 P1-1 — scrollMainToTop เลื่อน window จริงด้วย (จิ้มหน้าเดิมต้องขยับ)', () => {
  beforeEach(() => { document.body.innerHTML = '' })
  afterEach(() => { vi.restoreAllMocks() })

  it('behavior: stub window.scrollTo แล้วต้องถูกเรียก {top:0} พร้อมกับ <main> เป็น 0', () => {
    const main = document.createElement('main')
    document.body.appendChild(main)
    Object.defineProperty(main, 'scrollTop', { value: 500, writable: true, configurable: true })
    const spy = vi.fn()
    ;(window as unknown as { scrollTo: typeof spy }).scrollTo = spy
    scrollMainToTop()
    expect(main.scrollTop).toBe(0)
    expect(spy).toHaveBeenCalledWith({ top: 0 })
  })

  it('source: scrollMainToTop เลื่อน <main> แล้วเลื่อน window ต่อเสมอ', () => {
    const at = scrollToSrc.indexOf('export function scrollMainToTop')
    const body = scrollToSrc.slice(at, scrollToSrc.indexOf('export function scrollToSectionOrTop', at))
    expect(body).toContain('window.scrollTo({ top: 0 })')
    expect(body.indexOf('el.scrollTo({ top: 0 })')).toBeLessThan(body.indexOf('window.scrollTo({ top: 0 })'))
  })
})

describe('R210 P1-1 — Layout: listener ฟัง window จริง + header sticky ยุบไม่ทิ้งช่องว่าง', () => {
  it('scroll listener ผูก window (ตัวเลื่อนจริง) ควบคู่ <main>', () => {
    expect(layoutSrc).toContain("window.addEventListener('scroll', handleScroll, { passive: true })")
    expect(layoutSrc).toContain("el?.addEventListener('scroll', handleScroll, { passive: true })")
    expect(layoutSrc).toContain('window.scrollY')
  })

  it('header เป็น sticky + ยุบด้วยความสูง wrapper 0 (พิสูจน์ runtime แล้วว่า margin/translate ใช้ไม่ได้กับ sticky)', () => {
    expect(layoutSrc).toContain('className="sticky top-0 z-50 overflow-hidden transition-[height] duration-300"')
    expect(layoutSrc).toContain('height: headerHidden && headerH > 0 ? 0 : undefined')
    expect(layoutSrc).toContain('ref={headerWrapRef}')
    expect(layoutSrc).not.toContain('-translate-y-full')
    expect(layoutSrc).not.toContain('marginTop: headerHidden')
  })

  it('nav-visible ติดเมื่อ showBottomNav=true เท่านั้น (เดิมกลับด้าน)', () => {
    expect(layoutSrc).toContain("${showBottomNav ? ' nav-visible' : ''}")
    expect(layoutSrc).not.toContain("${showBottomNav ? '' : ' nav-visible'}")
  })

  it('CSS: .main-scroll ไม่สร้างแถบว่างเหนือ Footer อีก แต่ footer clearance ยังอยู่ครบ', () => {
    expect(indexCssSrc).toMatch(/\.main-scroll\s*\{[^}]*padding-bottom:\s*0;/)
    expect(indexCssSrc).toMatch(/\.nav-visible > footer\s*\{[^}]*--bmb-bottom-nav-h/)
  })
})
