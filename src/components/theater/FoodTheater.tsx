// ============================================
// Bite Me Baby — BITE FOOD THEATER (/shop hero stage)
// ============================================
// Replaces the duplicated full-screen Talk-to-Bite landing on /shop (§4 of
// the Visual Theater command) with a food-first stage:
//   AI Waiter Stage (Bite mascot + line)  ×  Menu Theater (2.5D food cards)
// REUSE ONLY — no second ordering engine:
//   - picks        → pickTheaterStage / getDailyTheaterPicks (pure helpers, real catalog)
//   - reason chip  → recommendReason  (real memory/cart/product signals)
//   - quick add    → canonical cartStore.addItem (mode + isolation)
//   - customize    → OrderBuilder (existing detail/add-ons surface)
//   - pose/state   → bitePoseForState + useBiteAIStore (visual only)
// Carousel = native CSS scroll-snap (touch swipe on mobile) + buttons + dots,
// same accessibility pattern as HorizontalCarousel. No new dependencies.
// Theater Carousel (Admin-curated): auto-play, scroll-snap, dots, arrows.
// Priority: Admin items (is_theater_carousel=true) → Daily random from available products.
// ============================================

import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Product, SameDayOrderPayload, PreOrderPayload } from '@/types'
import { useCartStore } from '@/store/cartStore'
import { useAuthStore } from '@/store/authStore'
import { useBiteAIStore } from '@/stores/useBiteAIStore'
import { MascotBadge } from '@/components/MascotBadge'
import { deriveOrderMode } from '@/lib/talkToBite'
import { showModeNotice } from '@/lib/orderNotice'
import { recommendReason } from '@/lib/theaterReasons'
import { theaterPosFor, clampIndex } from '@/lib/theaterGeometry'
import { readTheaterOpen, writeTheaterOpen } from '@/lib/theaterPreferences'
import { hydrateMemoryFromServer } from '@/lib/aiServerMemory'
import { bangkokTodayISO } from '@/lib/productSchedule'
import { usePlatformConfig } from '@/config/platformConfig'
import { showToast } from '@/components/ui/ToastContainer'
import { TheaterHeroCard, RecommendationCard } from './TheaterCards'
import { ReloadChannel } from '@/lib/reloadChannel'
import { buildNameIndex, nameMatchKey, findByMatchKey } from '@/lib/normalizeName'
import { diversifyByCategory } from '@/lib/categoryDiversity'

const PICK_COUNT = 7

interface TheaterCarouselItem {
  id: string
  title: string
  description: string | null
  image_url: string
  display_order: number
  product_id: string | null
  theater_caption: string | null
}

interface FoodTheaterProps {
  products: Product[]
  schedule?: Record<string, string>
  onCustomize: (payload: SameDayOrderPayload) => void
  onPreOrder: (payload: PreOrderPayload) => void
  reloadKey?: number // R150: parent reload trigger
}

function simpleHash(str: string): number {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash |= 0
  }
  return Math.abs(hash)
}

function shuffleWithSeed<T>(array: T[], seed: number): T[] {
  const arr = [...array]
  let state = seed
  for (let i = arr.length - 1; i > 0; i--) {
    state = (state * 1664525 + 1013904223) >>> 0
    const j = state % (i + 1)
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function getDailyTheaterPicks(products: Product[], schedule: Record<string, string>, count: number): Product[] {
  // ใช้วันปัจจุบันตามเวลากรุงเทพ (bangkokTodayISO) เป็น seed — deterministic
  // ทุก timezone และสอดคล้องกับ menu_schedule / productSchedule ทั่วแอป
  // (ห้ามใช้ new Date().toISOString() — เวลาฝั่งลูกค้าอาจต่างจากกรุงเทพ
  //  ทำให้ seed ต่างกันและแสดงเมนูคนละชุดกับที่แอดมินตั้งไว้)
  const today = bangkokTodayISO()
  const seed = simpleHash(today)
  const eligible = products.filter((p) => {
    if (!p.is_available) return false
    if (p.available_preorder && !schedule[p.id]) return false
    return true
  })
  return shuffleWithSeed(eligible, seed).slice(0, count)
}

export function FoodTheater({ products, schedule = {}, onCustomize, onPreOrder, reloadKey = 0 }: FoodTheaterProps) {
  const navigate = useNavigate()
  const { hero } = usePlatformConfig()
  const customer = useAuthStore((s) => s.customer)
  const cartItems = useCartStore((s) => s.items)
  const setBiteState = useBiteAIStore((s) => s.setBiteState)
  const openChat = useBiteAIStore((s) => s.openChat)
  const [favoriteCats, setFavoriteCats] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const [theaterOpen, setTheaterOpen] = useState(() => readTheaterOpen())
  const [theaterItems, setTheaterItems] = useState<TheaterCarouselItem[]>([])
  const [autoplayEnabled, setAutoplayEnabled] = useState(true)
  const autoplayTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // R174-fix: autoScrolling=true = scroll จาก autoplay (ไม่ใช่ลูกค้า) — ใช้แยก manual scroll
  const autoScrollingRef = useRef(false)
  // R174-fix: เล่น autoplay ตลอดจนกว่าลูกค้าจะเลื่อนหลุดเซ็กชั่น (IntersectionObserver)
  const stageRef = useRef<HTMLElement>(null)
  const inViewRef = useRef(true)
  // R174-fix2: indexRef — interval อ่านค่าล่าสุดทุกครั้ง (แก้ stale closure ทำให้ไม่วน)
  const indexRef = useRef(0)

  // R150: Cross-tab reload — refetch portfolio items when parent reloads
  const reloadChannel = new ReloadChannel('bmb-reload')
  reloadChannel.onmessage = (e) => {
    if (e.data?.type === 'reload') {
      // Force refetch portfolio items by triggering the effect via reloadKey
      setTheaterItems([]) // Clear to trigger fetchTheaterItems on next render
    }
  }
  // Cleanup channel on unmount
  useEffect(() => () => reloadChannel.close(), [])

  // ดึงรายการโชว์ในเธียเตอร์จาก admin_portfolio_items (is_theater_carousel + is_active)
  // โหลดครั้งเดียวตอน mount + ทุกครั้งที่แท็บกลับมาโฟกัส (มองเห็นอีกครั้ง)
  // เพราะโปรเจกต์ปิด realtime — freshness ใช้ focus/visibility เหมือน AdminOrders/AdminRounds
  function fetchTheaterItems() {
    let active = true
    void import('@/lib/bmbAdminApi_portfolio')
      .then(({ getAllPortfolioItems }) => getAllPortfolioItems())
      .then((items) => {
        if (!active) return
        const theaterCarouselItems = items
          .filter((i) => i.is_theater_carousel && i.is_active)
          .sort((a, b) => a.display_order - b.display_order)
        setTheaterItems(theaterCarouselItems)
      })
      .catch(() => undefined)
    return () => { active = false }
  }

  useEffect(() => {
    let cancelMount: (() => void) | null = null

    function refresh() {
      // ยกเลิก fetch ครั้งก่อน (ถ้ายังค้างอยู่) ก่อนเริ่มใหม่
      cancelMount?.()
      cancelMount = fetchTheaterItems()
    }

    refresh() // ครั้งแรกตอน mount

    // Refetch whenever this tab becomes visible again — admin อาจแก้รายการเธียเตอร์
    // จากแท็บอื่น (AdminProducts) แล้วกลับมาที่ /shop ต้องเห็นข้อมูลล่าสุดทันที
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)

    // R150: Cross-tab reload — refetch when admin broadcasts
    const onReload = () => refresh()
    reloadChannel.addEventListener('message', onReload)

    return () => {
      cancelMount?.()
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
      reloadChannel.removeEventListener('message', onReload)
    }
  }, [reloadKey]) // R150: include reloadKey to trigger refetch on parent reload

  useEffect(() => {
    if (!customer?.id) return
    let active = true
    void hydrateMemoryFromServer(customer.id)
      .then((mem) => {
        if (active && mem?.favorite_categories) setFavoriteCats(mem.favorite_categories)
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [customer?.id])

  // R173: Name index (normalized) — tier-2 resolution when product_id is null/stale.
  // buildNameIndex uses nameMatchKey so "ยำเนื้อย่าง" matches "ยำเนื้อ ย่าง".
  const nameIndex = useMemo(() => buildNameIndex(products), [products])

  // R173: name → schedule date map, keyed by normalized name (not raw name),
  // so schedule lookup survives spacing/punctuation differences across sources.
  const nameToScheduleMap = useMemo(() => {
    const map: Record<string, string> = {}
    for (const product of products) {
      const date = schedule[product.id]
      if (date) {
        const key = nameMatchKey(product.name)
        if (key) map[key] = date
      }
    }
    return map
  }, [schedule, products])

  const picks = useMemo(() => {
    if (theaterItems.length > 0) {
      // R173: 3-tier resolution per theater item:
      //   tier 1 = product_id exact match
      //   tier 2 = normalized name match (item.title against products)
      //   tier 3 = unresolved → hide the item (don't show a broken snapshot)
      return diversifyByCategory(theaterItems
        .map((item) => {
          const byId = item.product_id ? products.find((p) => p.id === item.product_id) : undefined
          const byName = findByMatchKey(nameIndex, item.title)
          const real = byId ?? byName
          if (!real) return null // tier 3: hide items with no resolvable product
          return {
            id: item.id,
            // ใช้ชื่อสินค้าจริงจาก catalog เสมอ (ห้ามใช้ snapshot เก่าจาก portfolio)
            name: real.name,
            description: item.theater_caption || real.description || item.description || '',
            image_url: real.image_url ?? item.image_url,
            // R131: ราคา/หมวด/สถานะ = ของจริงจากเมนูที่ผูก
            price: real.price ?? 0,
            category_id: real.category_id ?? '',
            is_available: real.is_available ?? false,
            available_preorder: real.available_preorder,
            available_same_day: real.available_same_day,
            is_preorder: real.is_preorder,
            _theaterItem: item,
            _realProduct: real,
          }
        })
        .filter((x): x is NonNullable<typeof x> => x !== null) as (Product & {
        _theaterItem: TheaterCarouselItem
        _realProduct?: Product
      })[], (p) => p.category_id)
    }
    // R179 (Owner 2026-12-06): ห้ามสินค้าจากหมวดเดียวกันขึ้นอยู่ติดกันบนเวทีเธียเตอร์
    return diversifyByCategory(
      getDailyTheaterPicks(products, schedule, PICK_COUNT) as (Product & { _theaterItem?: TheaterCarouselItem; _realProduct?: Product })[],
      (p) => p.category_id,
    )
  }, [theaterItems, products, schedule, nameIndex, nameToScheduleMap])

  // Hero copy/image comes from platform config (business_settings.hero_config via
  // admin "ฮีโร่หน้าแรก" tab) — never hardcoded here.
  const stage = useMemo(() => ({
    headline: hero.headline,
    subheadline: hero.subheadline,
    ctaLabel: hero.ctaLabel,
    kicker: hero.kicker,
    recommendationLabel: '',
  }), [hero.headline, hero.subheadline, hero.ctaLabel, hero.kicker])

  const cartCategoryIds = useMemo(
    () => cartItems.map((i) => i.product.category_id).filter(Boolean),
    [cartItems],
  )

  function reasonFor(p: Product & { _theaterItem?: TheaterCarouselItem }) {
    if (p._theaterItem) return null
    return recommendReason(p, { favoriteCats, cartCategoryIds })
  }

  function toggleTheater() {
    setTheaterOpen((prev) => {
      writeTheaterOpen(!prev)
      if (!prev) {
        // R174-fix: เปิดโรงละครใหม่ = เริ่ม autoplay ใหม่
        autoScrollingRef.current = false
      }
      return !prev
    })
  }

  function startAutoplay() {
    if (autoplayTimer.current) clearInterval(autoplayTimer.current)
    // R174-fix: หยุดเมื่อลูกค้าเลื่อนหลุดเซ็กชั่นไปแล้ว
    if (!inViewRef.current) return
    autoplayTimer.current = setInterval(() => {
      // R174-fix2: อ่าน index ล่าสุดจาก ref (ไม่ใช้ index แบบ stale closure)
      const cur = indexRef.current
      const next = cur + 1 >= picks.length ? 0 : cur + 1
      autoScrollingRef.current = true // ระบุว่า scroll นี้มาจาก autoplay (ไม่ใช่ลูกค้า)
      go(next)
    }, 1000) // R172: Auto-slide every 1 second (loop)
  }

  function stopAutoplay() {
    if (autoplayTimer.current) clearInterval(autoplayTimer.current)
    autoplayTimer.current = null
  }

  // R174-fix: manual interaction = รีเซ็ตตัวจับเวลา (ไม่ให้เด้งกลับทันที) แต่ autoplay ยังเล่นต่อ
  function resetAutoplayTimer() {
    if (!autoplayEnabled || picks.length <= 1) return
    stopAutoplay()
    startAutoplay()
  }

  // R174-fix2: sync indexRef ทุกครั้งที่ index เปลี่ยน (handleScroll/userGo/go ทั้งหมด)
  useEffect(() => { indexRef.current = index }, [index])

  useEffect(() => {
    if (autoplayEnabled && picks.length > 1) { startAutoplay() } else { stopAutoplay() }
    return () => stopAutoplay()
  }, [autoplayEnabled, picks.length])

  // R174-fix: เล่น autoplay ตลอดจนกว่าลูกค้าจะเลื่อนหลุดเซ็กชั่น (section ออกจาก viewport)
  useEffect(() => {
    const el = stageRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true
        inViewRef.current = visible
        if (visible) {
          if (autoplayEnabled && picks.length > 1) startAutoplay()
        } else {
          stopAutoplay()
        }
      },
      { threshold: 0.1 },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [autoplayEnabled, picks.length])

  function chatWithBite() {
    const count = cartItems.reduce((s, i) => s + i.quantity, 0)
    const context = 'ลูกค้าอยู่หน้า /shop (Bite Food Theater) · มีของในตะกร้า ' + count + ' รายการ'
    openChat(context)
    setBiteState('WELCOME')
  }

  function stepWidth(el: HTMLElement): number {
    const slide = el.querySelector('[data-slide]') as HTMLElement | null
    if (!slide) return 1
    const gap = Number.parseFloat(window.getComputedStyle(el).gap) || 0
    return slide.offsetWidth + gap
  }

  function scrollTo(i: number) {
    const el = trackRef.current
    if (!el) return
    el.scrollTo({ left: stepWidth(el) * i, behavior: 'smooth' })
  }

  function go(i: number) {
    const next = Math.max(0, Math.min(picks.length - 1, i))
    setIndex(next)
    scrollTo(next)
  }

  // R174-fix: user-initiated navigation (ปุ่ม/จุด/คีย์บอร์ด) — รีเซ็ตตัวจับเวลา ไม่กระเด้งกลับทันที
  function userGo(i: number) {
    go(i)
    resetAutoplayTimer()
  }

  function handleScroll() {
    const el = trackRef.current
    if (!el) return
    if (scrollTimer.current) clearTimeout(scrollTimer.current)
    scrollTimer.current = setTimeout(() => {
      const step = stepWidth(el)
      const desired = Math.round(el.scrollLeft / step) * step
      if (Math.abs(el.scrollLeft - desired) > 1) el.scrollLeft = desired
      setIndex(Math.max(0, Math.min(picks.length - 1, Math.round(el.scrollLeft / step))))
      // R174-fix: scroll ที่ไม่ได้มาจาก autoplay = ลูกค้าเลื่อนเอง → รีเซ็ตตัวจับเวลา
      if (!autoScrollingRef.current) {
        resetAutoplayTimer()
      }
      autoScrollingRef.current = false
    }, 90)
  }

  useEffect(() => () => {
    if (scrollTimer.current) clearTimeout(scrollTimer.current)
    if (autoplayTimer.current) clearInterval(autoplayTimer.current)
  }, [])

  useEffect(() => {
    setIndex((prev) => clampIndex(prev, picks.length))
  }, [picks.length])

  async function add(p: Product & { _theaterItem?: TheaterCarouselItem }, quantity: number) {
    resetAutoplayTimer() // R174-fix: จิ้มเพิ่มลงตะกร้า = รีเซ็ตตัวจับเวลา
    const productToAdd = p._theaterItem?.product_id
      ? products.find((prod) => prod.id === p._theaterItem!.product_id)
      : p
    if (!productToAdd) { showToast('ไม่พบสินค้าในระบบ', 'warning'); return }
    const mode = deriveOrderMode(productToAdd)
    if (!mode) { showToast('สินค้านี้ยังไม่เปิดให้สั่งในขณะนี้ค่ะ', 'warning'); return }
    if (mode === 'PRE_ORDER' && !schedule[productToAdd.id]) { showToast('เมนูนี้ยังไม่ลงปฏิทินรอบถัดไป — ยังจองไม่ได้', 'warning'); return }
    // R132: show order-mode notice as blocking gate before add-to-cart (direct add — no add-on sheet on this path).
    await showModeNotice(mode)
    const res = useCartStore.getState().addItem(productToAdd, quantity, {}, mode)
    if (res === 'added') {
      showToast('เพิ่ม ' + productToAdd.name + ' ลงตะกร้าแล้ว 🛒')
      setBiteState('SUCCESS')
      window.setTimeout(() => setBiteState('IDLE'), 800)
    } else { showToast('เพิ่มไม่ได้ในตอนนี้ กรุณาลองใหม่ครับ', 'warning') }
  }

  async function customize(p: Product & { _theaterItem?: TheaterCarouselItem }) {
    resetAutoplayTimer() // R174-fix: จิ้มปรับแต่ง = รีเซ็ตตัวจับเวลา
    const productToAdd = p._theaterItem?.product_id
      ? products.find((prod) => prod.id === p._theaterItem!.product_id)
      : p
    if (!productToAdd) { showToast('ไม่พบสินค้าในระบบ', 'warning'); return }
    const mode = deriveOrderMode(productToAdd)
    if (!mode) { showToast('สินค้านี้ยังไม่เปิดให้สั่งในขณะนี้ค่ะ', 'warning'); return }
    if (mode === 'PRE_ORDER') {
      if (!schedule[productToAdd.id]) { showToast('เมนูนี้ยังไม่ลงปฏิทินรอบถัดไป — ยังจองไม่ได้', 'warning'); return }
      // R132: show order-mode notice as blocking gate before OrderBuilder opens.
      await showModeNotice(mode)
      onPreOrder({ productId: productToAdd.id, quantity: 1, deliveryRoundId: '', scheduledDate: '' })
      return
    }
    // R132: show order-mode notice as blocking gate before OrderBuilder opens.
    await showModeNotice(mode)
    onCustomize({
      productId: productToAdd.id,
      quantity: 1,
      timestamp: new Date().toISOString(),
      availabilitySnapshot: {
        isAvailable: productToAdd.is_available,
        engineState: productToAdd.is_available ? 'available' : 'sold_out',
        source: 'live_availability_engine',
        snapshotAt: new Date().toISOString(),
      },
    })
  }

  const others = picks.filter((_, i) => i !== index)
  const cartCount = cartItems.reduce((sum, i) => sum + i.quantity, 0)

  return (
    <section ref={stageRef} className='theater-stage' aria-label='Bite Food Theater' data-testid='food-theater'>
      {hero.heroImageUrl && (
        <img
          src={hero.heroImageUrl}
          alt=''
          className='theater-hero-image'
          data-testid='theater-hero-image'
          loading='eager'
          decoding='async'
        />
      )}
      <div className='theater-head'>
        <div className='min-w-0 flex-1'>
          <p className='theater-kicker'>{stage.kicker}</p>
          <h2 className='theater-title' data-testid='theater-title'>{stage.headline}</h2>
          {stage.recommendationLabel && <p className='theater-daily-rec' data-testid='theater-daily-rec'>{stage.recommendationLabel}</p>}
        </div>
        <button type='button' onClick={() => navigate('/cart')} className='theater-cart-btn' aria-label={'ดูตะกร้า' + (cartCount > 0 ? ' (' + cartCount + ' รายการ)' : '')} data-testid='theater-cart'>🛒{cartCount > 0 ? ' ' + cartCount : ''}</button>
        <button type='button' onClick={toggleTheater} className='theater-cart-btn' aria-expanded={theaterOpen} aria-label={theaterOpen ? 'ปิดโรงละคร' : 'เปิดโรงละคร'} data-testid='theater-toggle'>{theaterOpen ? '✕' : '🎭'}</button>
      </div>

      {!theaterOpen ? (
        <div className='theater-empty' data-testid='theater-closed'>
          <p className='text-sm text-[var(--theater-fg-muted)]'>ปิดโรงละครอยู่ — เลือกซื้อผ่านหน้าร้านปกติได้เลยครับ</p>
          <div className='flex flex-wrap items-center justify-center gap-2'>
            <button type='button' className='btn btn-primary' onClick={toggleTheater} data-testid='theater-reopen'>🎭 เปิดโรงละคร</button>
            <button type='button' className='btn btn-outline' onClick={() => navigate('/menu')} data-testid='theater-closed-menu'>{stage.ctaLabel}</button>
          </div>
        </div>
      ) : picks.length === 0 ? (
        <div className='theater-empty' data-testid='theater-empty'>
          <button type='button' onClick={chatWithBite} className='theater-greeting-mascot-btn' aria-label='คุยกับน้อง Bite' data-testid='theater-mascot-chat'><MascotBadge pose='cooking' size='lg' alt='Bite กำลังเตรียมเมนู — แตะเพื่อคุย' /></button>
          <p className='text-sm text-[var(--theater-fg-muted)]'>ยังไม่มีเมนูให้แสดงในขณะนี้</p>
          <button type='button' className='btn btn-primary' onClick={() => navigate('/menu')}>{stage.ctaLabel}</button>
        </div>
      ) : (
        <>
          <div ref={trackRef} className='theater-track' role='list' tabIndex={0} aria-label='เมนูที่ Bite เลือกมาให้ เลื่อนได้' onScroll={handleScroll} onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); userGo(index + 1) } if (e.key === 'ArrowLeft') { e.preventDefault(); userGo(index - 1) } }} data-testid='theater-track'>
            {picks.map((p, i) => (
              <div key={p.id} data-slide data-pos={theaterPosFor(i, index, picks.length)} role='listitem' className={'theater-slide' + (i === index ? ' theater-slide--active' : '')} aria-hidden={i === index ? undefined : true}>
                {i === index ? (
                  // R173: schedule lookup — product_id exact, then normalized-name fallback
                  <TheaterHeroCard product={p} reason={reasonFor(p)} scheduledDate={schedule[p._realProduct?.id ?? p._theaterItem?.product_id ?? ''] || nameToScheduleMap[nameMatchKey(p.name)] || nameToScheduleMap[nameMatchKey(p._theaterItem?.title)]} onAdd={add} onCustomize={customize} />
                ) : (
                  <RecommendationCard product={p} reason={reasonFor(p)} scheduledDate={schedule[p._realProduct?.id ?? p._theaterItem?.product_id ?? ''] || nameToScheduleMap[nameMatchKey(p.name)] || nameToScheduleMap[nameMatchKey(p._theaterItem?.title)]} onAdd={(prod) => add(prod, 1)} />
                )}
              </div>
            ))}
          </div>

          <div className='theater-controls'>
            <button type='button' className='theater-nav' onClick={() => userGo(index - 1)} disabled={index === 0} aria-label='เมนูก่อนหน้า' data-testid='theater-prev'>‹</button>
            <div className='theater-dots' role='tablist' aria-label='สไลด์เมนู'>
              {picks.map((p, i) => (
                <button key={p.id} type='button' role='tab' aria-selected={i === index} aria-label={'ไปเมนูที่ ' + (i + 1) + ': ' + p.name} className={'theater-dot' + (i === index ? ' theater-dot--active' : '')} onClick={() => userGo(i)} data-testid={'theater-dot-' + i} />
              ))}
            </div>
            <button type='button' className='theater-nav' onClick={() => userGo(index + 1)} disabled={index >= picks.length - 1} aria-label='เมนูถัดไป' data-testid='theater-next'>›</button>
          </div>

          <div className='theater-greeting' data-testid='theater-greeting'>
            <button type='button' onClick={chatWithBite} className='theater-greeting-mascot-btn' aria-label='คุยกับน้อง Bite' data-testid='theater-mascot-chat'>
              <MascotBadge pose='recommend' size='md' alt='Bite กำลังแนะนำเมนู — แตะเพื่อคุย' loading='eager' className='theater-greeting-mascot' />
            </button>
            <p className='theater-greeting-bubble' data-testid='theater-subheadline'>{stage.subheadline}</p>
          </div>

          <button type='button' className='btn btn-outline theater-menu-cta' onClick={() => navigate('/menu')} data-testid='theater-menu-cta'>{stage.ctaLabel}</button>

          {others.length > 0 && (
            <div className='theater-others' role='list' aria-label='อื่นที่ Bite เลือกมาให้'>
              {others.slice(0, 3).map((p) => (
                <button key={p.id} type='button' role='listitem' className='theater-other-chip' onClick={() => go(picks.indexOf(p))} data-testid='theater-other-chip'>
                  {p.image_url ? <img src={p.image_url} alt='' loading='lazy' decoding='async' /> : <span className='theater-other-fallback' aria-hidden='true'>🍽️</span>}
                  <span className='min-w-0 text-left'>
                    <span className='block text-xs font-bold text-[var(--theater-fg)] truncate'>{p.name}</span>
                    <span className='block text-[11px] text-[var(--theater-price)]'>฿{Number(p.price) || 0}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}