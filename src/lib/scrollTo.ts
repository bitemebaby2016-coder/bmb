// ============================================
// Bite Me Baby — scroll anchors (L-3 / N-4 #3 · Owner 2026-10-26)
// ============================================
// เกณฑ์: "จิ้มแล้วต้องเลื่อน/กระโดดไปที่ทำงานจริง (ส่วนใหญ่ = ด้านบนของหน้า)
// ห้ามจิ้มแล้วนิ่ง · ทำให้เหมือนกันทุกหน้า (หน้าแรก/เมนู/ฟุตเตอร์/nav ล่าง)"
// - หน้าแรกเลื่อนไป section เป้าหมาย (ถ้ามีจริง) ไม่งั้น = ด้านบนของหน้า
// - แท็บ/ลิงก์ที่เปลี่ยน query บนหน้าเดิม (?) = Layout scroll-to-top (pathname+search)
// - จิ้มลิงก์ที่เป็นหน้าปัจจุบันอยู่แล้ว (ไม่มีการ navigate) = ต้องเลื่อนขึ้นบนเอง
// UXSWEEP P1-1 (2026-12-15): ตัวเลื่อนจริงวันนี้คือ window — Layout ไม่มี definite-height
// ancestor (root เป็น min-h-screen) ทำให้ <main class="overflow-y-auto"> โตตามเนื้อหา
// และไม่เคยเลื่อนเอง · scrollMainToTop จึงเลื่อนทั้ง <main> และ window ให้ทำงานใต้โมเดลใดก็ได้
// ============================================

/** scroller ใน Layout = <main> (เลื่อนควบคู่ window เสมอ ดู scrollMainToTop) */
export function getMainScroller(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  return document.querySelector('main')
}

/**
 * เลื่อนขึ้นด้านบนของหน้า — jsdom ไม่implement Element.scrollTo → guard + fallback
 * (รูปแบบเดียวกับ Layout scroll-to-top ที่ adminNavFeedback test คุมไว้)
 */
export function scrollMainToTop(): void {
  const el = getMainScroller()
  if (el) {
    if (typeof el.scrollTo === 'function') el.scrollTo({ top: 0 })
    else el.scrollTop = 0
  }
  // UXSWEEP P1-1: เลื่อน window ด้วยเสมอ — เป็นตัวเลื่อนจริงของแอปวันนี้ ไม่งั้นจิ้มลิงก์
  // หน้าเดิมจาก BottomNav/Header/Footer แล้วนิ่งสนิท (ผิดเกณฑ์ L-3 "จิ้มแล้วต้องเลื่อน")
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    try { window.scrollTo({ top: 0 }) } catch { /* สภาพแวดล้อมพิเศษ (jsdom บางตัว) — <main> ดูแลไปก่อน */ }
  }
}

/**
 * เลื่อนไป section เป้าหมาย — ถ้า element ไม่มีจริง (หัวข้อถูกซ่อน/ยังไม่โหลด)
 * ต้อง "ไม่นิ่ง" → fallback = ด้านบนของหน้า (เกณฑ์ L-3: ส่วนใหญ่ = ด้านบนของหน้า)
 */
export function scrollToSectionOrTop(id: string): void {
  if (typeof document === 'undefined') return
  const el = document.getElementById(id)
  if (el && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    return
  }
  scrollMainToTop()
}
