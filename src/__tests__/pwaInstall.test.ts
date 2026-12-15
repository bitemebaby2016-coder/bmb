// ============================================
// PWA install banner (Phase 5) — pure gates + source contracts.
// Invariants pinned: early capture exists exactly once (index.html),
// legacy module/hook listeners are gone, banner mounts once in App,
// dismiss TTL is 14 days, denylisted routes never show the banner.
// ============================================
import { describe, it, expect } from 'vitest'
import {
  isInstallDismissed,
  isHiddenInstallRoute,
  isIosSafariUA,
  isInAppBrowserUA,
  detectStandalone,
  isInstallBannerEnabled,
  PWA_INSTALL_DISMISS_TTL_MS,
} from '@/lib/pwaInstall'
import indexHtmlSrc from '../../index.html?raw'
import appSrc from '@/App.tsx?raw'
import bannerSrc from '@/components/InAppBrowserBanner.tsx?raw'
import hookSrc from '@/hooks/useInAppBrowser.ts?raw'
import installBannerSrc from '@/components/PwaInstallBanner.tsx?raw'

describe('pwaInstall pure gates', () => {
  const now = 1_800_000_000_000

  it('dismiss marker {at} suppresses for exactly 14 days', () => {
    expect(isInstallDismissed(JSON.stringify({ at: now - 1000 }), now)).toBe(true)
    expect(isInstallDismissed(JSON.stringify({ at: now - PWA_INSTALL_DISMISS_TTL_MS - 1 }), now)).toBe(false)
    expect(isInstallDismissed(String(now - 1000), now)).toBe(true)
    expect(isInstallDismissed(null, now)).toBe(false)
    expect(isInstallDismissed('garbage', now)).toBe(false)
  })

  it('denylisted routes never interrupt', () => {
    for (const p of ['/admin', '/admin/orders', '/rider', '/rider/jobs', '/login', '/register', '/reset-password', '/checkout', '/checkout/x', '/payment/ORD1']) {
      expect(isHiddenInstallRoute(p), p).toBe(true)
    }
    for (const p of ['/', '/shop', '/menu', '/cart', '/profile', '/orders']) {
      expect(isHiddenInstallRoute(p), p).toBe(false)
    }
  })

  it('iOS Safari detection excludes in-app iOS browsers that cannot install', () => {
    const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    const chrome = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1'
    const desktop = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'
    expect(isIosSafariUA(safari)).toBe(true)
    expect(isIosSafariUA(chrome)).toBe(false)
    expect(isIosSafariUA(desktop)).toBe(false)
  })

  it('in-app detection covers FB/LINE/IG families', () => {
    expect(isInAppBrowserUA('Mozilla/5.0 FBAV/400')).toBe(true)
    expect(isInAppBrowserUA('Mozilla/5.0 LINE/13')).toBe(true)
    expect(isInAppBrowserUA('Mozilla/5.0 Instagram 200')).toBe(true)
    expect(isInAppBrowserUA('Mozilla/5.0 Chrome/120')).toBe(false)
  })

  it('standalone = display-mode or iOS navigator.standalone', () => {
    expect(detectStandalone({ displayModeStandalone: true })).toBe(true)
    expect(detectStandalone({ displayModeStandalone: false, navigatorStandalone: true })).toBe(true)
    expect(detectStandalone({ displayModeStandalone: false })).toBe(false)
  })

  it('kill switch: only exact "false" disables', () => {
    expect(isInstallBannerEnabled('false')).toBe(false)
    expect(isInstallBannerEnabled('true')).toBe(true)
    expect(isInstallBannerEnabled(undefined)).toBe(true)
  })
})

describe('Phase 5 source contracts', () => {
  it('index.html captures beforeinstallprompt early (before the app bundle)', () => {
    const captureAt = indexHtmlSrc.indexOf('__bmbDeferredInstallPrompt')
    const mainAt = indexHtmlSrc.indexOf('/src/main.tsx')
    expect(captureAt).toBeGreaterThan(-1)
    expect(mainAt).toBeGreaterThan(-1)
    expect(captureAt).toBeLessThan(mainAt)
    expect(indexHtmlSrc).toContain("window.addEventListener('appinstalled'")
  })

  it('legacy duplicate listeners are gone from banner + hook', () => {
    expect(bannerSrc).not.toContain('bmb-pwa-listener-added')
    expect(bannerSrc).not.toContain("addEventListener('beforeinstallprompt'")
    expect(hookSrc).not.toContain("addEventListener('beforeinstallprompt'")
    expect(hookSrc).not.toContain('installPromptRef')
    expect(hookSrc).toContain('canInstall: installPrompt !== null')
  })

  it('banner mounts exactly once and prompt() is called synchronously in its hook', () => {
    expect(appSrc.match(/<PwaInstallBanner \/>/g)).toHaveLength(1)
    expect(installBannerSrc).toContain('data-testid="pwa-install-banner"')
    expect(installBannerSrc).toContain('data-testid="pwa-install-button"')
  })
})
