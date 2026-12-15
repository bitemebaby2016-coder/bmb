// ============================================
// Bite Me Baby — usePwaInstallPrompt (Phase 5)
// Reads the early-captured deferred install prompt (index.html inline
// script stores it on window.__bmbDeferredInstallPrompt and dispatches
// bmb:install-prompt / bmb:app-installed). prompt() is always invoked
// synchronously inside the click handler — never after an await — because
// Chrome requires a user gesture and short-lived activation.
// ============================================

import { useCallback, useEffect, useState } from 'react'
import {
  PWA_INSTALL_DISMISS_KEY,
  PWA_INSTALLED_KEY,
  detectStandalone,
  isInAppBrowserUA,
  isInstallDismissed,
} from '@/lib/pwaInstall'

function readDismissed(): boolean {
  try {
    return isInstallDismissed(localStorage.getItem(PWA_INSTALL_DISMISS_KEY), Date.now())
  } catch {
    return false
  }
}

function readInstalled(): boolean {
  try {
    return localStorage.getItem(PWA_INSTALLED_KEY) === '1'
  } catch {
    return false
  }
}

export function usePwaInstallPrompt() {
  const [captured, setCaptured] = useState<boolean>(
    () => typeof window !== 'undefined' && Boolean(window.__bmbDeferredInstallPrompt),
  )
  const [interacted, setInteracted] = useState(false)
  const [installed, setInstalled] = useState(readInstalled)
  const [dismissed, setDismissed] = useState(readDismissed)
  const [standalone] = useState(() =>
    detectStandalone({
      displayModeStandalone:
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(display-mode: standalone)').matches,
      navigatorStandalone:
        typeof navigator !== 'undefined' &&
        (navigator as Navigator & { standalone?: boolean }).standalone === true,
    }),
  )
  const [inApp] = useState(() =>
    typeof navigator === 'undefined' ? false : isInAppBrowserUA(navigator.userAgent),
  )

  useEffect(() => {
    const onCapture = () => setCaptured(Boolean(window.__bmbDeferredInstallPrompt))
    const onInstalled = () => {
      setCaptured(false)
      setInstalled(true)
    }
    const onInteract = () => setInteracted(true)
    window.addEventListener('bmb:install-prompt', onCapture)
    window.addEventListener('bmb:app-installed', onInstalled)
    window.addEventListener('pointerdown', onInteract, { passive: true })
    window.addEventListener('keydown', onInteract)
    return () => {
      window.removeEventListener('bmb:install-prompt', onCapture)
      window.removeEventListener('bmb:app-installed', onInstalled)
      window.removeEventListener('pointerdown', onInteract)
      window.removeEventListener('keydown', onInteract)
    }
  }, [])

  const dismiss = useCallback(() => {
    try {
      localStorage.setItem(PWA_INSTALL_DISMISS_KEY, JSON.stringify({ at: Date.now() }))
    } catch {
      /* private mode: hide for this session only */
    }
    setDismissed(true)
  }, [])

  /** ติดตั้งเลย — prompt() ต้องถูกเรียก sync ใน click handler (ห้าม await ก่อน) */
  const promptInstall = useCallback(() => {
    const deferred = typeof window !== 'undefined' ? window.__bmbDeferredInstallPrompt : null
    if (!deferred || typeof deferred.prompt !== 'function') return
    void (async () => {
      try {
        await deferred.prompt()
      } catch {
        return
      }
      try {
        const choice = await deferred.userChoice
        if (choice.outcome === 'accepted') {
          window.__bmbDeferredInstallPrompt = null
          setCaptured(false)
          setInstalled(true)
          try {
            localStorage.setItem(PWA_INSTALLED_KEY, '1')
          } catch {
            /* เพิกเฉย — appinstalled event จะบันทึกให้อีกทาง */
          }
        } else {
          dismiss()
        }
      } catch {
        /* userChoice ใช้ไม่ได้ในบางเบราว์เซอร์ — คง banner ไว้ตามเดิม */
      }
    })()
  }, [dismiss])

  return {
    captured,
    interacted,
    installed,
    standalone,
    inApp,
    dismissed,
    promptInstall,
    dismiss,
  }
}
