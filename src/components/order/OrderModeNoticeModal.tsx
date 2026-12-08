// ============================================
// Bite Me Baby — OrderModeNoticeModal (R132)
// ============================================
// Global blocking notice shown BEFORE add-to-cart (mounted by Layout).
// Subscribes to ORDER_MODE_NOTICE_SHOW_EVENT (fired by showModeNotice),
// and shows a one-time-per-mode notice while the per-subject+mode count is
// < NOTICE_MAX. Blocks until user clicks "เข้าใจแล้ว" / presses ESC / clicks backdrop.
// Address the customer by the name the AI uses (server memory → auth name).
// z-[60] so it sits above OrderBuilderModal (z-50).
// ============================================

import { useEffect, useRef, useState } from 'react'
import type { OrderMode } from '@/config/platformConfig'
import { useAuthStore } from '@/store/authStore'
import { hydrateMemoryFromServer } from '@/lib/aiServerMemory'
import {
  ORDER_MODE_NOTICE_SHOW_EVENT,
  noticeSubject,
  shouldShowNotice,
  bumpNoticeCount,
  noticeWho,
  noticeContent,
} from '@/lib/orderNotice'

interface PendingRequest {
  requestId: string
  mode: OrderMode
}

export function OrderModeNoticeModal() {
  const customer = useAuthStore((s) => s.customer)
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<OrderMode>('SAME_DAY')
  const [who, setWho] = useState('คุณ')
  // Queue of pending show requests (for rapid multi-clicks)
  const pendingQueue = useRef<PendingRequest[]>([])
  // Ref mirrors `open` so rapid multi-adds are ignored synchronously
  const openRef = useRef(false)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const onShow = (e: CustomEvent<{ mode: OrderMode; requestId: string }>) => {
      const { mode: incomingMode, requestId } = e.detail
      const incoming: OrderMode = incomingMode === 'PRE_ORDER' ? 'PRE_ORDER' : 'SAME_DAY'
      const subject = noticeSubject(customer?.id)

      // If notice already shown max times, resolve immediately
      if (!shouldShowNotice(subject, incoming)) {
        window.dispatchEvent(new CustomEvent(ORDER_MODE_NOTICE_SHOW_EVENT + ':resolve', { detail: { requestId } }))
        return
      }

      // Avoid duplicate entries for the same requestId
      const alreadyQueued = pendingQueue.current.some((r) => r.requestId === requestId)
      if (!alreadyQueued) {
        pendingQueue.current.push({ requestId, mode: incoming })
      }

      // If already open, just queue — current modal will resolve all when dismissed
      if (openRef.current) return

      // Open the modal
      openRef.current = true
      setMode(incoming)
      setOpen(true)

      // Resolve the AI-address name: server memory first, else auth name, else guest.
      void (async () => {
        let name = customer?.name ?? ''
        if (customer?.id) {
          try {
            const mem = await hydrateMemoryFromServer(customer.id)
            if (mem?.name) name = mem.name
          } catch {
            /* offline / no memory = keep auth-name fallback */
          }
        }
        setWho(noticeWho(name))
      })()
    }

    window.addEventListener(ORDER_MODE_NOTICE_SHOW_EVENT, onShow as EventListener)
    return () => window.removeEventListener(ORDER_MODE_NOTICE_SHOW_EVENT, onShow as EventListener)
  }, [customer?.id, customer?.name, open])

  // Keyboard ESC handler — must be registered before early return to keep hook count stable
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        bumpNoticeCount(noticeSubject(customer?.id), mode)
        openRef.current = false
        resolveAllPending()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, customer?.id])

  if (!open) return null

  const content = noticeContent(mode, who)

  const resolveAllPending = () => {
    const queue = pendingQueue.current
    pendingQueue.current = []
    for (const req of queue) {
      window.dispatchEvent(new CustomEvent(ORDER_MODE_NOTICE_SHOW_EVENT + ':resolve', { detail: { requestId: req.requestId } }))
    }
  }

  const accept = () => {
    bumpNoticeCount(noticeSubject(customer?.id), mode)
    openRef.current = false
    resolveAllPending()
    setOpen(false)
  }

  // Close on backdrop click or ESC — treat as acceptance
  const handleBackdropClick = () => {
    bumpNoticeCount(noticeSubject(customer?.id), mode)
    openRef.current = false
    resolveAllPending()
    setOpen(false)
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label={content.title}
      data-testid="order-mode-notice"
      onClick={handleBackdropClick}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-brand-accent">{content.title}</h3>
        <p className="mt-3 text-sm text-brand-muted whitespace-pre-line">{content.body}</p>
        <button
          type="button"
          className="btn btn-primary mt-5 w-full flex flex-col items-center gap-1 py-3"
          onClick={accept}
          data-testid="order-mode-notice-accept"
        >
          <span>{content.button}</span>
          <span className="text-[11px] font-normal opacity-80">{content.hint}</span>
        </button>
      </div>
    </div>
  )
}