import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import App from './App'
import './index.css'
// W-4 / L-9: ต้อง import "หลัง" index.css เสมอ — เฟรมเมนู/การ์ด 1:1 ทั้งเว็บทับค่าเดิม
import './styles/frameCanonical.css'
import { useAuthStore } from './store/authStore'
import { installGlobalErrorReporter } from './lib/errorReporter'
import { hydratePlatformConfigFromServer } from './lib/platformConfigBootstrap'
import { getSeoSettings } from './lib/seoSettings'
import { getSocialLinks } from './lib/socialLinks'
import { initCartPersistence } from './lib/cartPersistence'
import { initCartSessionSync } from './lib/cartSessionSync'
import { initMarketingTracking } from './lib/marketingTracking'
import { isInAppBrowser } from './components/layout/InAppBrowserNotice'
import { registerSW } from 'virtual:pwa-register'

// R92 (Owner 2026-11-11 "เว็บในเฟสโหลด build เก่า/พฤติกรรมแปลก ๆ"): ห้าม register SW
// ใน in-app browser (FB/IG/LINE) — FB WebView อัปเดต SW ไม่เสถียร = ลูกค้าค้าง build เก่า
// (OWNER FIX 2026-10-26 "เห็น UI เก่าค้างถาวร") → ที่นั่น = unregister + ล้าง caches ทั้งหมด
// ให้เฟสโหลดจาก network เสมอ · PWA จริงบน Chrome/Safari = register ตามปกติ (คง offline/push)
if (isInAppBrowser(navigator.userAgent)) {
  void (async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations()
        for (const r of regs) await r.unregister()
      }
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys()
        for (const k of keys) await caches.delete(k)
      }
    } catch { /* ล้างไม่ได้ = โหลดตามปกติ (ไม่บล็อก render) */ }
  })()
} else {
  registerSW({ immediate: true })
}

// ⚡ PERF (2026-09-17): admin seeding hashes a bcrypt password at boot, which is
// heavy on the main thread. Defer it until after first paint / idle so LCP and
// TBT for the landing page are not blocked.
function afterFirstPaint(cb: () => void): void {
  const run = () => setTimeout(cb, 1500)
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    window.requestIdleCallback(() => run(), { timeout: 4000 })
  } else {
    run()
  }
}

afterFirstPaint(() => {
  // ADM-01: report uncaught errors to the server-side feed.
  if (typeof window !== 'undefined') installGlobalErrorReporter()
})

// W-1.4b: ดึงค่าปกครอง (delivery_policy/brand) จาก server ทับ bootstrap fallback
// (fire-and-forget — ถ้า fail คงค่า default ไว้ ดู platformConfigBootstrap.ts)
void hydratePlatformConfigFromServer()

// R12 (Owner 2026-10-28): SEO copy + social ใช้ค่าจริงจาก business_settings —
// fire-and-forget (default = ค่าจริงที่ยืนยันแล้ว · โหลดเสร็จ → App re-render → meta จริง)
void Promise.all([getSeoSettings(true), getSocialLinks(true)])

// F-02 FIX (Wave 1): restore the Supabase Auth session BEFORE first render.
// ก่อนหน้า: checkAuth ถูก defer 1.5s → บน reload ของ /admin/* ทุก route guard
// เห็น isAuthenticated=false ช่วงแรกแล้ว redirect ไป /login ทันที (16/16 routes)
// ตอนนี้: checkAuth เริ่มตรงนี้ (sync ตอน module load) และ guards รอผ่าน
// authStore.isInitializing จนกว่า session restore เสร็จจริง
void useAuthStore.getState().checkAuth()

// D01: restore the customer's persisted cart (minimal data, catalog-validated,
// canonical addItem path) — fire-and-forget async; never blocks first paint
// and never mutates orders / payments / stock.
void initCartPersistence(() => import('./lib/bmbAdminApi_products').then((m) => m.getProducts()))
// R49: sync ตะกร้าเบา ๆ ลง cart_sessions (telemetry → abandoned-cart แจ้งเตือน 15-30 นาที)
initCartSessionSync()
initMarketingTracking()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </HelmetProvider>
  </React.StrictMode>
)