// ============================================
// Bite Me Baby — PWA install banner gates (pure helpers, Phase 5)
// Early capture lives in index.html (window.__bmbDeferredInstallPrompt +
// bmb:install-prompt / bmb:app-installed events); this module owns the
// pure decision logic so it is unit-testable without a browser.
// Kill switch: VITE_PWA_INSTALL_BANNER=false hides the banner (rollback to
// the pre-feature behaviour: native prompt stays suppressed by design and
// only the FB in-app guide remains — the inline capture always runs).
// ============================================

export const PWA_INSTALL_DISMISS_KEY = 'bmb:pwa-install-dismissed'
export const PWA_INSTALLED_KEY = 'bmb:pwa-installed'
export const PWA_INSTALL_DISMISS_TTL_MS = 14 * 24 * 60 * 60 * 1000

export interface DeferredInstallPromptLike {
  readonly platforms?: string[]
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>
  prompt(): Promise<void>
}

declare global {
  interface Window {
    __bmbDeferredInstallPrompt?: DeferredInstallPromptLike | null
  }
}

/** Parse a stored dismiss marker ({at} JSON or legacy bare number). Pure. */
export function isInstallDismissed(raw: string | null, now: number): boolean {
  if (!raw) return false
  let at = Number.NaN
  try {
    const parsed = JSON.parse(raw) as { at?: unknown } | number
    at = typeof parsed === 'number' ? parsed : Number(parsed?.at)
  } catch {
    at = Number(raw)
  }
  return Number.isFinite(at) && at > 0 && now - at < PWA_INSTALL_DISMISS_TTL_MS
}

/** Routes where the install banner must never interrupt (auth/admin/rider/payment/chat). Pure. */
export function isHiddenInstallRoute(pathname: string): boolean {
  const p = pathname || '/'
  return (
    p === '/admin' ||
    p.startsWith('/admin/') ||
    p === '/rider' ||
    p.startsWith('/rider/') ||
    p === '/login' ||
    p === '/register' ||
    p === '/reset-password' ||
    p === '/checkout' ||
    p.startsWith('/checkout/') ||
    p.startsWith('/payment/') ||
    // R252 (Owner 2027-01-01): หน้าแชท Talk to Bite (ลิงก์/ปุ่ม "เช็คระยะทาง" จาก Messenger)
    // ต้องมีแค่แบนเนอร์เตือนออกแอพภายนอก — ห้ามมีป๊อปอัป/แบนเนอร์ติดตั้งทับ
    p === '/talk-to-bite'
  )
}

/** iOS Safari only: iPhone/iPad + Safari, excluding browsers that cannot install (CriOS/FxiOS/EdgiOS). Pure. */
export function isIosSafariUA(ua: string): boolean {
  if (!/iPhone|iPad|iPod/i.test(ua)) return false
  if (/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua)) return false
  return /Safari\//i.test(ua)
}

/** FB/LINE/IG in-app browsers. IG ships "Instagram 283.x" (space, no slash) — legacy hook regex missed it. Pure. */
export function isInAppBrowserUA(ua: string): boolean {
  return /FBAV|FB_IAB|FBAN|FBBV|LINE\/|Instagram[\s/]/i.test(ua)
}

/** Already-running-as-installed-app detection. Pure. */
export function detectStandalone(input: {
  displayModeStandalone: boolean
  navigatorStandalone?: boolean
}): boolean {
  return Boolean(input.displayModeStandalone || input.navigatorStandalone)
}

/** Build-time kill switch read. Pure. */
export function isInstallBannerEnabled(flag: string | undefined): boolean {
  return flag !== 'false'
}
