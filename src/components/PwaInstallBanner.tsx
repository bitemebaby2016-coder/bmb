// ============================================
// Bite Me Baby — PWA install banner (Phase 5, in-web prompt)
// Shown in real browsers only (FB/LINE/IG WebViews keep their own banner):
//   * Chromium: when the early capture holds a deferred prompt AND the user
//     has interacted (tap/click/key) — Chrome's own engagement gate + ours.
//   * iOS Safari (no beforeinstallprompt exists): after engagement
//     (>=30 s in session OR >=2 distinct pages) — button opens the
//     Add-to-Home-Screen guide (shared steps with the FB banner).
// Hidden when: standalone/installed, in-app browser, denylisted routes
// (admin/rider/auth/checkout/payment), dismissed <14 days, kill-switch off,
// or while the push-permission prompt is on screen (never stack-cover it).
// กติกาถาวร (R90): hooks ทุกตัวต้องอยู่ก่อน return ทุก branch
// ============================================

import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { usePwaInstallPrompt } from '@/hooks/usePwaInstallPrompt'
import { isHiddenInstallRoute, isIosSafariUA, isInstallBannerEnabled } from '@/lib/pwaInstall'
import { usePlatformConfig } from '@/config/platformConfig'
import { PwaInstallGuideSteps } from '@/components/InAppBrowserBanner'

const BANNER_ENABLED = isInstallBannerEnabled(import.meta.env.VITE_PWA_INSTALL_BANNER as string | undefined)

export function PwaInstallBanner() {
  const location = useLocation()
  const { captured, interacted, installed, standalone, inApp, dismissed, promptInstall, dismiss } =
    usePwaInstallPrompt()
  const brandLogoUrl = usePlatformConfig().brandLogoUrl
  const [showGuide, setShowGuide] = useState(false)
  const [iosEngaged, setIosEngaged] = useState(false)
  const [pushVisible, setPushVisible] = useState(false)
  const seenPathsRef = useRef<Set<string>>(new Set())

  const isIosSafari =
    typeof navigator !== 'undefined' && isIosSafariUA(navigator.userAgent)
  const hiddenRoute = isHiddenInstallRoute(location.pathname)

  // iOS engagement: 30 s in-session OR second distinct page
  useEffect(() => {
    seenPathsRef.current.add(location.pathname)
    if (seenPathsRef.current.size >= 2) setIosEngaged(true)
  }, [location.pathname])
  useEffect(() => {
    const t = window.setTimeout(() => setIosEngaged(true), 30_000)
    return () => window.clearTimeout(t)
  }, [])

  // Never stack over the push-permission prompt
  useEffect(() => {
    if (!captured && !isIosSafari) return
    const probe = () => {
      setPushVisible(Boolean(document.querySelector('[data-testid="push-permission-prompt"]')))
    }
    probe()
    const id = window.setInterval(probe, 1000)
    return () => window.clearInterval(id)
  }, [captured, isIosSafari])

  if (!BANNER_ENABLED) return null
  if (standalone || installed || inApp || dismissed || hiddenRoute || pushVisible) return null

  const chromiumReady = captured && interacted
  const iosReady = isIosSafari && iosEngaged
  if (!chromiumReady && !iosReady) return null

  const iconSrc = brandLogoUrl || '/pwa-192x192.png'

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 pointer-events-none"
      style={{ paddingBottom: 'calc(var(--bmb-bottom-nav-h, 0px) + var(--bmb-sticky-h, 0px) + 16px)' }}
    >
      <div className="mx-auto w-[min(94vw,430px)] px-3">
        <section
          role="region"
          aria-label="ติดตั้งแอป Bite Me Baby"
          data-testid="pwa-install-banner"
          className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-brand-border bg-brand-surface p-3 shadow-xl"
        >
          <img
            src={iconSrc}
            alt=""
            className="h-12 w-12 shrink-0 rounded-xl object-cover"
            onError={(e) => {
              const img = e.currentTarget
              if (!img.src.endsWith('/pwa-192x192.png')) img.src = '/pwa-192x192.png'
            }}
          />
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold text-sm leading-snug">ติดตั้งแอป Bite Me Baby</p>
            <p className="text-xs text-brand-muted leading-snug">
              เปิดไว ใช้เน็ตน้อย และสั่งซ้ำได้ในแตะเดียวจากหน้าจอโฮม
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              data-testid="pwa-install-dismiss"
              onClick={dismiss}
              className="btn btn-outline btn-sm min-h-[44px]"
            >
              ทีหลัง
            </button>
            <button
              type="button"
              data-testid="pwa-install-button"
              onClick={() => {
                if (chromiumReady) promptInstall()
                else setShowGuide(true)
              }}
              className="btn btn-primary btn-sm min-h-[44px]"
            >
              ติดตั้งเลย
            </button>
          </div>
        </section>
        {showGuide && iosReady && !chromiumReady && (
          <div
            data-testid="pwa-install-ios-guide"
            className="pointer-events-auto mt-2 rounded-2xl border border-brand-border bg-brand-surface p-3 shadow-xl"
          >
            <p className="font-semibold text-sm mb-2">ติดตั้ง Bite Me Baby เป็นแอป (PWA)</p>
            <ol className="list-decimal pl-5 text-xs space-y-1">
              <PwaInstallGuideSteps isIOS />
            </ol>
            <button
              type="button"
              data-testid="pwa-install-guide-close"
              className="text-xs text-blue-600 underline mt-2 min-h-[44px]"
              onClick={() => setShowGuide(false)}
            >
              ปิด
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
