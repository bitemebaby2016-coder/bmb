// ============================================
// Bite Me Baby — Bite AI Service Mascot (4-Stage)
// Stage 1 Ambient    : floating overlay + looping bubble + Web-Audio greeting
//                      on the user's first click (bypasses autoplay policy).
// Stage 2 Upsell     : cart vs free-shipping config → sweetener prompt.
// Stage 3 Micro-Hook : scroll-stall monitor (>5s) on the pre-order grid.
// Stage 4 Full-Chat  : mascot tap → full-screen unified Talk to Bite.
// Guard: wrapper is fixed pointer-events-none; only the tap target has
// pointer-events-auto so order CTAs are never blocked.
// ============================================
// Mascot Asset System — ใช้ GIF จาก Admin Override (bucket Bite_Mascot) เท่านั้น
// - ไม่มี local asset fallback (public/assets/mascot/ ไม่ได้ใช้)
// - ไม่มี vector fallback
// - ถ้า override ว่าง = ไม่โชว์อะไรเลย (admin จะอัปโหลด GIF ครบทุกท่า)
// ============================================

import { useEffect, useRef, useState, useCallback, useMemo, lazy, Suspense, type PointerEvent as ReactPointerEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { MascotWrapper } from '@/components/ui/MascotWrapper'
import { GlassCard } from '@/components/ui/GlassCard'
import { useBiteAIStore, pickFreeShippingSuggestion } from '@/stores/useBiteAIStore'
import { useCartStore } from '@/store/cartStore'
import { usePlatformConfig } from '@/config/platformConfig'
// R199: แคตตาล็อกจริงสำหรับ Stage 2 — ไบ๊เชียร์เฉพาะเมนูที่มีอยู่จริงในร้าน ห้ามคิดชื่อเมนูเอง
import { getCachedProducts } from '@/lib/productCache'
import type { Product } from '@/types'
import { loadMascotOverrides, getOverrideUrl, MASCOT_OVERRIDES_CHANGED_EVENT } from '@/lib/mascotService'
import { sectionFromPath, pageContextLine } from '@/lib/bitePageContext'
import { useStoreClosed } from '@/lib/storeStatus'
import { enforceClosedFloatingPose, floatingPosePool } from '@/lib/mascotClosed'
// R222: ระยะลูกค้าจริงจาก locationStore → bubble เชียร์เฉพาะชั้นส่งฟรีที่แตะต้องได้
import { useLocationStore, isTrustedSource } from '@/store/locationStore'
import { haversineDistanceKm } from '@/lib/deliveryRouter'
import { freeShippingTiersFromConfig, nextFreeShippingTier } from '@/lib/freeShippingTiers'

// ⚡ PERF: the unified Talk to Bite UI + aiService/OpenRouter chain is only needed
// when the user taps the mascot — load it on demand instead of at boot (TBT).
const TalkToBite = lazy(() => import('@/components/ai/TalkToBite').then(m => ({ default: m.TalkToBite })))

export interface BiteMascotProps {
  userName?: string
  activeSection?: string
}

// All 24 mascot poses (keys matching mascot_overrides table)
const MASCOT_POSES = [
  'ready',
  'menu',
  'cooking',
  'recommend',
  'greeting',
  'thinking',
  'shopping',
  'pointing',
  'waiting',
  'success',
  'eating',
  'delivery_run',
  'goodbye',
] as const

type MascotPose = (typeof MASCOT_POSES)[number]

// ไม่มี getMascotUrl แล้ว — ใช้ getOverrideUrl จาก mascotService เท่านั้น

/** ท่าเริ่มต้นตามบริบทหน้าที่ลูกค้ากำลังดู (สลับมาสคอตให้เข้ากับสถานการณ์) */
function contextPose(activeSection: string): MascotPose {
  switch (activeSection) {
    case 'menu': return 'menu'
    case 'cart': case 'checkout': return 'shopping'
    case 'pre-order': return 'shopping'
    case 'orders': case 'rider': return 'delivery_run'
    case 'ai-chat': return 'recommend'
    case 'account': return 'ready'
    default: return 'ready'
  }
}

function playGreetingSound() {
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctor()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.type = 'sine'
    osc.frequency.setValueAtTime(523.25, ctx.currentTime)
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5)
    osc.start()
    osc.stop(ctx.currentTime + 0.55)
    osc.onended = () => ctx.close().catch(() => undefined)
  } catch {
    /* audio unavailable — greet silently */
  }
}

export function BiteMascot({ userName, activeSection = 'home' }: BiteMascotProps) {
  const { bubble, stage, greetingPlayed, chatOpen } = useBiteAIStore()
  const firstInteraction = useBiteAIStore((s) => s.firstInteraction)
  const evaluateUpsell = useBiteAIStore((s) => s.evaluateUpsell)
  const triggerMicroHook = useBiteAIStore((s) => s.triggerMicroHook)
  const openChat = useBiteAIStore((s) => s.openChat)
  const closeChat = useBiteAIStore((s) => s.closeChat)
  const setBubble = useBiteAIStore((s) => s.setBubble)

  // Context-aware: derive the REAL page section from the router (routes do not
  // pass activeSection) — drives the pose + the conversation context line.
  const location = useLocation()
  const routeSection = sectionFromPath(location.pathname)
  const section = activeSection !== 'home' ? activeSection : routeSection

  const cartCount = useCartStore((s) => s.items.length)
  const cartTotal = useCartStore((s) => s.cartTotal)
  const cartItems = useCartStore((s) => s.items)
  const { delivery, kitchen } = usePlatformConfig()
  // R222: ระยะลูกค้าจากพิกัด trusted เท่านั้น (ไม่มี = null → bubble ใช้เกณฑ์กว้างแบบเดิม)
  const trustedLoc = useLocationStore((s) => s.location)
  const customerKm = useMemo(() => {
    if (!trustedLoc || !isTrustedSource(trustedLoc.provenance ?? trustedLoc.source)) return null
    if (trustedLoc.latitude === 0 && trustedLoc.longitude === 0) return null
    // R251: พิกัดร้านจาก platformConfig.kitchen (hydrate business_settings.kitchen_location)
    return haversineDistanceKm(kitchen.latitude, kitchen.longitude, trustedLoc.latitude, trustedLoc.longitude)
  }, [trustedLoc, kitchen])
  const freeTiers = useMemo(() => freeShippingTiersFromConfig(delivery), [delivery])
  // R199: แคตตาล็อกสำหรับ Stage 2 (โหลดครั้งเดียวผ่าน cache เดียวกับ AI — ไม่ยิงซ้ำทุก render)
  const [catalog, setCatalog] = useState<Product[]>([])

  const stallTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const [chatVisible, setChatVisible] = useState(false)
  // ท่าเริ่มต้น = บริบทหน้าจริง (route-derived)
  const [currentPoseIndex, setCurrentPoseIndex] = useState(() =>
    Math.max(0, MASCOT_POSES.indexOf(contextPose(section)))
  )
  const [overrideUrl, setOverrideUrl] = useState<string | undefined>(undefined)
  // R207b (Owner 2026-11-16): ยังไม่รู้ผล override = ยังไม่วาดภาพนิ่ง — กันภาพนิ่งเก่า
  // (เช่น bite_sad ตอนร้านปิด) โชว์ก่อนแล้วสลับเป็นมาสคอตที่แอดมินตั้ง = กระพริบผิดตา
  const [overrideSettled, setOverrideSettled] = useState(false)

  // --- Persistent Floating Bite ---
  // Draggable, snaps to an edge, remembers position, respects safe area and
  // never overlaps the BottomNav / FloatingCart / order CTAs.
  const EDGE_PAD = 16
  const SAFE_BOTTOM = 96 // above BottomNav (~72px) + margin
  const DRAG_KEY = 'bmb_talk_to_bite_pos'
  const [pos, setPos] = useState<{ x: number; y: number } | null>(() => {
    try {
      const raw = localStorage.getItem(DRAG_KEY)
      if (!raw) return null
      const p = JSON.parse(raw)
      if (p && typeof p.x === 'number' && typeof p.y === 'number') return p
    } catch { /* ignore */ }
    return null
  })
  const dragRef = useRef<{ offX: number; offY: number; moved: boolean } | null>(null)

  useEffect(() => {
    if (pos) {
      try { localStorage.setItem(DRAG_KEY, JSON.stringify(pos)) } catch { /* ignore */ }
    }
  }, [pos])

  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))

  const onBtnPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    dragRef.current = { offX: e.clientX - rect.left, offY: e.clientY - rect.top, moved: false }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
  }

  const onBtnPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current
    if (!d) return
    const rect = e.currentTarget.getBoundingClientRect()
    const startX = e.clientX - rect.left
    const startY = e.clientY - rect.top
    if (Math.abs(startX - d.offX) > 4 || Math.abs(startY - d.offY) > 4) d.moved = true
    if (!d.moved) return
    const w = e.currentTarget.offsetWidth
    const h = e.currentTarget.offsetHeight
    const x = clamp(e.clientX - d.offX, EDGE_PAD, window.innerWidth - w - EDGE_PAD)
    const y = clamp(e.clientY - d.offY, EDGE_PAD, window.innerHeight - h - SAFE_BOTTOM)
    setPos({ x, y })
  }

  const onBtnPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current
    dragRef.current = null
    if (!d || !d.moved) return
    try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* ignore */ }
    const w = e.currentTarget.offsetWidth
    const h = e.currentTarget.offsetHeight
    const rect = e.currentTarget.getBoundingClientRect()
    // Snap to the nearest horizontal edge; keep above the BottomNav.
    const centerX = rect.left + rect.width / 2
    const x = centerX < window.innerWidth / 2 ? EDGE_PAD : window.innerWidth - w - EDGE_PAD
    const y = clamp(rect.top, EDGE_PAD, window.innerHeight - h - SAFE_BOTTOM)
    setPos({ x, y })
  }

  // AI-UI: pose follows the REAL page context (route-derived) + admin override
  // ร้านปิด → จำกัดชุดท่าเป็น bite_closed / bite_empty_sad / bite_sad เท่านั้น
  const storeClosed = useStoreClosed()
  const posePool = floatingPosePool(storeClosed, MASCOT_POSES)
  useEffect(() => {
    const target = enforceClosedFloatingPose(contextPose(section), storeClosed)
    const idx = posePool.indexOf(target as (typeof MASCOT_POSES)[number])
    setCurrentPoseIndex(Math.max(0, idx))
  }, [section, storeClosed, posePool])

  useEffect(() => {
    let active = true
    void loadMascotOverrides().then(() => {
      if (!active) return
      const pool = floatingPosePool(storeClosed, MASCOT_POSES)
      const p = pool[Math.min(currentPoseIndex, pool.length - 1)]
      // R123d: เก็บรูปล่าสุดที่มีอยู่ — ห้าม clear เป็น undefined (pose ใหม่ไม่มี override = มาสคอตหาย = กระพริบ)
      const url = getOverrideUrl(p)
      if (url) setOverrideUrl(url)
      setOverrideSettled(true)
    })
    return () => { active = false }
  }, [currentPoseIndex, storeClosed])

  // R206: admin บันทึก override ใหม่ → mascot ลอยที่แสดงอยู่เปลี่ยนทันที (ไม่ต้อง deploy)
    useEffect(() => {
      let active = true
      const onChanged = () => {
        void loadMascotOverrides(true).then(() => {
          if (!active) return
          const pool = floatingPosePool(storeClosed, MASCOT_POSES)
          const p = pool[Math.min(currentPoseIndex, pool.length - 1)]
          // R123d: เก็บรูปล่าสุด — ห้าม clear เป็น undefined
          const url = getOverrideUrl(p)
          if (url) setOverrideUrl(url)
          setOverrideSettled(true)
        })
      }
      window.addEventListener(MASCOT_OVERRIDES_CHANGED_EVENT, onChanged)
      return () => {
        active = false
        window.removeEventListener(MASCOT_OVERRIDES_CHANGED_EVENT, onChanged)
      }
    }, [currentPoseIndex, storeClosed])

  // Cycle to next pose on each tap/interaction (ภายในชุดท่าที่อนุญาตเท่านั้น)
  const cyclePose = useCallback(() => {
    setCurrentPoseIndex((prev) => (prev + 1) % posePool.length)
  }, [posePool.length])

  // Stage 1 — greet via Web Audio on the user's first click anywhere (once).
  useEffect(() => {
    if (greetingPlayed) return
    const playFirst = () => {
      firstInteraction()
      playGreetingSound()
    }
    document.addEventListener('click', playFirst, { once: true })
    return () => document.removeEventListener('click', playFirst)
  }, [greetingPlayed, firstInteraction])

  // Stage 2 — free-shipping upsell recomputed whenever the cart total changes.
  // ZERO-FAKE (closure 2026-10-18): แสดงเฉพาะเมื่อ server บังคับใช้กฎ free-shipping
  // จริงเท่านั้น (delivery.freeShippingEnforced) — ห้ามมั่วว่า "ส่งฟรี" ทั้งที่
  // compute_delivery_fee ยังคิดค่าส่งตาม zone เสมอ
  // R199: เปิดตลอดเมื่อกฎเปิดใช้อยู่ + ตะกร้ามีของ (ครบยอด/ว่าง = ปิดตัวเองใน evaluateUpsell)
  // และเชียร์เฉพาะเมนูจริงจากแคตตาล็อก (pickFreeShippingSuggestion) — ห้ามคิดชื่อเมนูเอง
  useEffect(() => {
    if (!delivery.freeShippingEnforced) return
    if (cartTotal <= 0) {
      evaluateUpsell(cartTotal, delivery.freeShippingThreshold, null)
      return
    }
    if (catalog.length === 0) {
      let alive = true
      void getCachedProducts()
        .then((prods) => { if (alive) setCatalog(prods) })
        .catch(() => undefined)
      // ระหว่างรอแคตตาล็อก = เชียร์ยอดขาดอย่างเดียว (ไม่แต่งชื่อเมนู)
      evaluateUpsell(cartTotal, delivery.freeShippingThreshold, null)
      return () => { alive = false }
    }
    // R222: เลือกเมนูเชียร์ตามเกณฑ์ถัดไปที่ระยะลูกค้าแตะต้องได้ (ไม่มีพิกัด = ชั้นกว้างเดิม)
    const nextTier = nextFreeShippingTier(freeTiers, customerKm, cartTotal)
    const remaining = nextTier ? nextTier.remaining : delivery.freeShippingThreshold - cartTotal
    const suggestion = remaining > 0
      ? pickFreeShippingSuggestion(catalog, new Set(cartItems.map((i) => i.product.id)), remaining)
      : null
    evaluateUpsell(cartTotal, delivery.freeShippingThreshold, suggestion, { customerKm, tiers: freeTiers })
  }, [cartTotal, cartItems, catalog, delivery.freeShippingThreshold, delivery.freeShippingEnforced, evaluateUpsell, customerKm, freeTiers])

  // Stage 3 — scroll-stall micro-hook: >5s without scrolling on the pre-order grid.
  useEffect(() => {
    if (chatOpen) return
    let lastMove = Date.now()
    const onScroll = () => (lastMove = Date.now())
    window.addEventListener('scroll', onScroll, { passive: true })
    stallTimer.current = setInterval(() => {
      if (section === 'pre-order' && Date.now() - lastMove > 5000) {
        triggerMicroHook('เหลือน้อย')
      }
    }, 1000)
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (stallTimer.current) clearInterval(stallTimer.current)
    }
  }, [section, chatOpen, triggerMicroHook])

  // Context-aware bubble — a Thai line derived ONLY from real route + cart
  // state (bitePageContext). Skipped while an upsell/full-chat is active so it
  // never overwrites the Stage-2 upsell message.
  useEffect(() => {
    if (chatOpen || stage === 'fullchat') return
    const line = pageContextLine(section, { cartCount, cartTotal })
    if (line) setBubble(line)
  }, [section, cartCount, cartTotal, chatOpen, stage, setBubble])

  // Stage 4 — clicking (not dragging) the mascot opens the unified Talk to Bite
  // DIRECTLY into the conversation (existing initialPhase="conversation" path).
  function handleTap() {
    if (dragRef.current?.moved) { dragRef.current.moved = false; return }
    const name = userName ?? readHistoryName()
    const line = pageContextLine(section, { cartCount, cartTotal })
    const context = name
      ? `ลูกค้าชื่อ ${name} อยู่หน้า ${section} (${location.pathname})${line ? ` · ${line}` : ''}`
      : `ลูกค้าอยู่หน้า ${section} (${location.pathname})${line ? ` · ${line}` : ` มีของในตะกร้า ${cartCount} รายการ รวม ${cartTotal} บาท`}`
    openChat(context)
    setChatVisible(true)
    cyclePose() // Cycle to next pose on tap
  }

  useEffect(() => setChatVisible(chatOpen), [chatOpen])

  // R123: ยังไม่ settle = ไม่วาดอะไรเลย (กัน empty span → ภาพ → empty span = กระพริบ)
  if (!overrideSettled) return null

  const currentPose = posePool[Math.min(currentPoseIndex, posePool.length - 1)] as (typeof MASCOT_POSES)[number]
  const mascotUrl: string | null = overrideUrl ?? (getOverrideUrl(currentPose) ?? null)
  // R44: คำนวณเงื่อนไขรอบเดียว (กัน TS narrowing error จากการเช็ค stage ซ้ำใน JSX)
  const showBubble = Boolean(bubble) && stage !== 'fullchat' && section !== 'checkout'

  return (
    <>
      <MascotWrapper
        position="bottom-right"
        className="z-[95]"
        ariaHidden={false}
        // Persistent Floating Bite: pinned by absolute viewport coords after the
        // customer drags it; otherwise rests above the BottomNav / cart.
        style={pos
          ? { left: pos.x, top: pos.y }
          : { bottom: `calc(var(--bmb-bottom-nav-h, 72px) + var(--bmb-sticky-h, 0px) + 32px)` }}
      >
        <div className="relative w-16 animate-float">
          {/* Owner 2026-10-17: bubble ต้องไม่ทับฟอร์มหน้า checkout และปิดได้ด้วยการแตะ
              (เดิมลอยค้าง animate-bounce บัง input/ปุ่มบนมือถือ)
              R44 (Owner 2026-11-01): bubble/upsell = anchor absolute ด้านบน "เบนเข้าหาจอกลาง"
              (right-0 + ความกว้างคอนเทนเนอร์ = ปุ่ม 64px เท่านั้น) — เดิม wrapper กว้างเท่า bubble
              แล้ว positioned ด้วย left ของปุ่ม → ล้นขอบขวาจอ โดนตัดเหลือคอลัมน์ตั้ง + ทับ ♪ music
              (พิสูจน์จากภาพ Owner) */}
          {/* Owner 2026-12-14: ลบบรรทัดเล็ก "ส่งฟรีเมื่อครบ ฿{remaining}" ใต้ bubble —
              ค่านั้นคือยอดขาด ไม่ใช่เกณฑ์ (พิมพ์ป้ายครบยอดด้วยยอดขาดทำให้เข้าใจผิดว่าเกณฑ์คือยอดนั้น)
              เรื่องยอดขาดให้แถบตะกร้าบอกที่เดียว (FloatingCart) ส่วนกฎใช้ delivery_policy ชุดเดิม */}
          {showBubble ? (
            <div
              className="absolute right-full top-1/2 -translate-y-1/2 mr-1 flex flex-col items-end gap-1 w-max max-w-[min(220px,calc(100vw-56px))]"
              data-testid="bite-bubble-stack"
            >
              <GlassCard
                className="px-3 py-1.5 text-xs animate-bounce cursor-pointer"
                role="button"
                title="แตะเพื่อซ่อนข้อความ"
                aria-label="ซ่อนข้อความจากน้อง Bite"
                onClick={() => setBubble(null)}
              >
                {bubble}
              </GlassCard>
            </div>
          ) : null}
          <button
            type="button"
            onPointerDown={onBtnPointerDown}
            onPointerMove={onBtnPointerMove}
            onPointerUp={onBtnPointerUp}
            onClick={handleTap}
            aria-label="คุยกับน้อง Bite (ลากเพื่อย้ายตำแหน่ง)"
            className="pointer-events-auto touch-none flex h-16 w-16 items-center justify-center rounded-full shadow-lg hover:scale-105 active:scale-95 transition-transform overflow-hidden cursor-grab active:cursor-grabbing bg-transparent"
            data-testid="bite-mascot"
          >
            {mascotUrl ? (
              <img
                src={mascotUrl}
                alt={`Bite mascot - ${currentPose}`}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : (
              // ช่องว่างขนาดเดิมระหว่างรอผล override (~นับส่วนพันวินาที) — ปุ่มแตะยังอยู่ครบ
              <span className="h-full w-full" aria-hidden="true" />
            )}
          </button>
        </div>
      </MascotWrapper>

      {chatVisible && (
        <Suspense fallback={null}>
          {/* Full-screen unified Talk to Bite — starts in conversation on tap */}
          <TalkToBite initialPhase="conversation" onClose={closeChat} />
        </Suspense>
      )}
    </>
  )
}

/** Read the blueprint's user-history marker from localStorage if present. */
function readHistoryName(): string | null {
  try {
    const raw = localStorage.getItem('bmb_user_history')
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return typeof parsed?.name === 'string' ? parsed.name : null
  } catch {
    return null
  }
}