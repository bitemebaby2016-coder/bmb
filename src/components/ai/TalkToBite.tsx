// ============================================
// Bite Me Baby — Talk to Bite (Unified AI Waiter — full screen)
// ============================================
// ONE experience with two full-screen phases:
//   - "Talk to Bite Home" (landing) — brand + mascot + 7-day greeting + a big
//     "🎙 พูดกับ Bite" CTA + quick actions + เข้าสู่ร้าน
//   - Conversation — the actual chat (header, messages, product cards, mic bar)
// The SAME component drives both phases (not two projects).
//   - mode="hero"  → landing renders inline on the app Home; the conversation
//                    becomes a full-screen layer on top.
//   - mode="overlay" (default) → the whole component is always a full-screen
//                    layer (Floating Bite, /talk-to-bite page) and starts at the
//                    landing unless initialPhase="conversation".
//
// Data & authority rules (unchanged):
//   - Menu / price / availability  → real catalog (`getProducts`, DB-backed)
//   - Order history / status        → real customer orders (`getOrdersByCustomer`, RLS-own)
//   - Free-text answers             → `chatWithAI` (ai-proxy, server-side key) with DB context
//   - Add-to-cart                   → canonical `cartStore.addItem` ONLY (mode + isolation)
// The AI never fabricates prices/products, never generates images, and never
// mutates privileged state.
// ============================================

import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { useRiderIdentity } from '@/hooks/useRiderIdentity'
import { useCartStore } from '@/store/cartStore'
import { showModeNotice } from '@/lib/orderNotice'
import { useBiteAIStore } from '@/stores/useBiteAIStore'
import { MascotBadge } from '@/components/MascotBadge'
import { RecommendationCard } from '@/components/theater/TheaterCards'
import { recommendReason } from '@/lib/theaterReasons'
import { showToast } from '@/components/ui/ToastContainer'
import { chatWithAI } from '@/lib/aiService'
import { buildSocialHandoffContext, readSocialHandoffTimeline } from '@/lib/socialHandoff'
// R216 (Owner 2026-12-20): เช็คระยะ/ค่าส่งในแชทได้เลย (ไม่ต้องพาไป /checkout ก่อน) —
// (a) ปุ่มแชร์พิกัด GPS ในแชท → locationStore (checkout ใช้ต่ออัตโนมัติ) → AI ตอบด้วย
//     DELIVERY QUOTE (R213) (b) พิมพ์ชื่อสถานที่ → geocode แปลงเป็นพิกัดก่อนส่ง AI
import { useLocationStore, isTrustedSource } from '@/store/locationStore'
// R228 (ขั้น 1-2, Owner 2026-12-25): พิกัดสดทุกครั้ง + จำหลายที่เลือกใช้ได้ + ตอบระยะจากโค้ด
import { rememberPlace, loadSavedPlaces, removeSavedPlace, type SavedPlace } from '@/store/locationBook'
// R243: ดรอปดาวน์ที่จำรวมหนังสือเบอร์ (POD ขึ้นก่อน) — เบอร์จากบัญชีผู้ใช้ (customer.phone) เป็นหลัก
import { lookupDeliveryPlacesByPhone, type DeliveryPlaceRow } from '@/lib/deliveryPlaceBook'
import { SavedPlacesDropdown, toSavedPlaceOptions, type SavedPlaceOption } from '@/components/delivery/SavedPlacesDropdown'
import { answerDeliveryForPoint } from '@/lib/locationQuote'
import { geocodeAddress } from '@/lib/googleMaps'
// R251: ค้นหาชื่อสถานที่ต้องอยู่ในเขตร้าน (พิกัดร้าน + รัศมียอมรับจาก platformConfig)
import { usePlatformConfigStore } from '@/config/platformConfig'
import { extractPlaceQuery, extractMapUrls, parseMapCoordsFromUrl, parseBareCoordsFromText } from '../../../supabase/functions/_shared/geocodePlace.ts'
// R96 Phase 2 (fix 2026-11-15): ประวัติคุยข้ามช่องทาง "จาก server" — เครื่องใหม่/แท็บใหม่
// ก็รับต่อเนื่องได้ (เดิมมีแค่ sessionStorage ของเครื่องเดียว = บริบทหายข้ามเครื่อง)
import { buildServerTimelineContext, fetchSocialTimelineForWeb, type SocialTimelineRow } from '@/lib/socialTimelineClient'
import { pageContextLine, sectionFromPath } from '@/lib/bitePageContext'
import {
  getAIVoiceService,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  setVoiceReplyEnabled,
  speakableText,
  type AIVoiceService,
} from '@/lib/aiVoice'
import { getOrdersByCustomer } from '@/lib/bmbAdminApi_orders'
import { cancelOrder, createOrder, createOrderDetailed, type OrderInput, type OrderResult } from '@/lib/bmbAdminApi_orders'
import { getActiveDeliveryRounds } from '@/lib/bmbAdminApi_products'
import { getRuntimeAssetUrl } from '@/lib/bmbAdminApi_media'
import { defaultBackground } from '@/lib/backgrounds'
import { applyTheme, cycleTheme, getTheme, THEME_LABELS, type ThemeName } from '@/lib/theme'
import { getServerStatusLabel } from '@/lib/orderVocabulary'
import { hydrateMemoryFromServer } from '@/lib/aiServerMemory'
import { normalizeBrandNames } from '@/lib/brandName'
// R160: upsell_config → AI context (ปิดช่องว่าง G7 — AI เห็น upsell ที่แอดมินตั้ง)
import { getBusinessSettings } from '@/lib/bmbAdminApi_settings'
import { UPSELL_CONFIG_KEY, parseUpsellConfig } from '@/lib/upsellConfig'
import { buildUpsellContext } from '@/lib/aiUpsellContext'
import type { Product } from '@/types'

/** Strip markdown for chat display (keep plain text only) */
function stripMarkdown(text: string): string {
  if (!text) return text
  return text
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```[a-z]*\n?/gi, '').replace(/```/g, ' '))
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/^\s*\|.*\|\s*$/gm, (m) => m.replace(/\|/g, ' '))
    .replace(/^>\s?/gm, '')
    .replace(/[*_~`#>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Apply brand normalization + markdown stripping for chat display */
function sanitizeForDisplay(text: string): string {
  return normalizeBrandNames(stripMarkdown(text))
}

import {
  applyOrderModify,
  attachCustomizersToDraft,
  bitePoseForState,
  buildBiteGreeting,
  chatStatusLabel,
  deriveOrderMode,
  getGreetingIndex,
  parseOrderIntent,
  matchHelpTopic,
  pickFavoriteProducts,
  pickTopAvailable,
  pickTrendingProducts,
  resolveOrderAgainFromOrder,
  type Customizer,
  type DraftLine,
  type OrderModify,
  type UnavailableLine,
} from '@/lib/talkToBite'
import type { OrderMode } from '@/config/platformConfig'

interface TalkToBiteProps {
  /**
   * 'overlay' (default): always a full-screen layer (Floating Bite / /talk-to-bite).
   * 'hero': landing inline on the store Home. 'home': full-screen Landing for the "/" page.
   */
  mode?: 'overlay' | 'hero' | 'home'
  /** Which phase to open in ('landing' = Talk to Bite Home, 'conversation' = straight to chat). */
  initialPhase?: 'landing' | 'conversation'
  /** R252 (Owner 2027-01-01): มาจากลิงก์/ปุ่ม "เช็คระยะทาง" ใน Messenger — ทักทายด้วยการชี้ปุ่ม
   *  "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ด้านล่าง และไม่ยัดเมนูวันนี้เข้ามาเอง (ลูกค้าถามเรื่องเดียว) */
  distanceCheck?: boolean
  /** Hide the close (✕) affordance on the landing phase (used on the full-screen Home page). */
  landingClose?: boolean
  onClose?: () => void
}

type ChatMsg =
  | { kind: 'text'; id: string; role: 'user' | 'assistant'; content: string }
  | { kind: 'products'; id: string; intro: string; products: Product[] }
  | { kind: 'draft'; id: string; intro: string; draft: DraftLine[]; unavailable: UnavailableLine[]; total: number; applied: boolean }
  | { kind: 'cta'; id: string; label: string; to: string }

let uid = 0
function nextId(): string {
  uid += 1
  return `ttb-${Date.now()}-${uid}`
}

const FALLBACK_GREETING =
  'สวัสดีครับ ผมBite พนักงานเสิร์ฟของBite Me Baby 🍊 วันนี้อยากกินอะไรดีครับ?'

/** R252 (Owner 2027-01-01 "Bite ทักทายบอกให้กดปุ่มหมุดด้านล่างได้เลย"):
 *  ทักทายเมื่อลูกค้าเข้ามาจากปุ่ม "📍 เช็คระยะทาง" ใน Messenger — ชี้ปุ่มแชร์ตำแหน่งที่อยู่ด้านล่างจอ */
const DISTANCE_CHECK_GREETING =
  'สวัสดีครับ 🍊 กดปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ด้านล่างได้เลยครับ เดี๋ยว Bite เช็คระยะทางกับค่าส่งให้ทันที'

/** R96 Phase 2: Extract current product ID from URL if on product page */
function getCurrentProductIdFromURL(): string | null {
  if (typeof window === 'undefined') return null
  const path = window.location.pathname
  // Check for product detail page patterns
  const match = path.match(/\/menu\/([a-z0-9-]+)/) || path.match(/\/product\/([a-z0-9-]+)/)
  if (match) return match[1]
  // Check URL search params for product ID
  const params = new URLSearchParams(window.location.search)
  return params.get('product') || params.get('product_id')
}

// R67 Chat-hang close (README §10.4): ทุก query ในเส้นทางส่งข้อความต้อง time-box —
// เน็ตค้าง = promise ไม่ settle = typing ติดถาวร (ปุ่มส่ง disable ตลอดกาล).
// เกินเวลานี้ reject เข้า catch/finally เดิมทันที (ข้อความไทยเดิม + typing รีเซ็ต)
const CHAT_QUERY_TIMEOUT_MS = 15000
function withDeadline<T>(promise: PromiseLike<T>, ms: number = CHAT_QUERY_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('chat_query_timeout')), ms)
    promise.then(
      (value) => { clearTimeout(timer); resolve(value) },
      (err) => { clearTimeout(timer); reject(err) },
    )
  })
}
export function TalkToBite({ mode = 'overlay', initialPhase = 'landing', landingClose = true, distanceCheck = false, onClose }: TalkToBiteProps) {
  const navigate = useNavigate()
  const customer = useAuthStore((s) => s.customer)
  // ปุ่มทางเข้าไรเดอร์ — แสดงเฉพาะบัญชีที่เซิร์ฟเวอร์ยืนยันว่าผูก drivers.user_id แล้ว (F-06)
  const riderIdentity = useRiderIdentity()
  const biteState = useBiteAIStore((s) => s.biteState)
  const setBiteState = useBiteAIStore((s) => s.setBiteState)

  const [realm, setRealm] = useState<'landing' | 'conversation'>(initialPhase)
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const [listening, setListening] = useState(false)
  const [voiceReply, setVoiceReply] = useState(true)
  const [greeting, setGreeting] = useState('')
  const [favoriteCats, setFavoriteCats] = useState<string[]>([])
  // R228: รายการที่จำ (หลายที่ในเครื่องเดียวกัน) — เลือกใช้ครั้งต่อไปได้ ไม่ลบจุดอื่น
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(() => loadSavedPlaces())
  // R243: แถวหนังสือเบอร์ (262) ของเบอร์บัญชี — รวมกับที่จำในเครื่องในดรอปดาวน์เดียว (POD เป็นหลัก)
  const [bookPlaces, setBookPlaces] = useState<DeliveryPlaceRow[]>([])
  const [savedPick, setSavedPick] = useState('')
  const [quickOpen, setQuickOpen] = useState(false)
  const micSupported = isSpeechRecognitionSupported()
  const ttsSupported = isSpeechSynthesisSupported()
  const voiceRef = useRef<AIVoiceService | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const seededRef = useRef(false)
  // Custom chat backdrop — admin can register asset_key `ai.chat_background`
  // via Media Library; no asset → the built-in gradient (ttb-backdrop) shows.
  const [bgUrl, setBgUrl] = useState<string | null>(null)
  // ธีม — ปุ่มสลับอยู่ในแชทเองด้วย เพราะบน "/" Header ถูก full-screen layer ทับ
  const [theme, setTheme] = useState<ThemeName>(() => getTheme())

  function handleCycleTheme() {
    const next = cycleTheme(theme)
    setTheme(next)
    applyTheme(next)
  }

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const url = await getRuntimeAssetUrl('ai.chat_background')
        if (active && url) setBgUrl(url)
      } catch {
        // registry unavailable → keep the gradient fallback
      }
    })()
    return () => { active = false }
  }, [])

  // R96 Phase 2 (fix 2026-11-15): โหลดประวัติคุยข้ามช่องทางจาก server (RPC
  // social_timeline_for_web — migration 205) เมื่อลูกค้าล็อกอิน — best-effort
  // (fail = [] ไม่กระทบแชต) · ให้เครื่องใหม่ก็รับบริบทต่อเนื่องจาก FB/Messenger ได้
  const [serverTimeline, setServerTimeline] = useState<SocialTimelineRow[]>([])
  useEffect(() => {
    let active = true
    if (!customer?.id) { setServerTimeline([]); return }
    void (async () => {
      const rows = await fetchSocialTimelineForWeb()
      if (active) setServerTimeline(rows)
    })()
    return () => { active = false }
  }, [customer?.id])

  // Greeting — deterministic 7-day rotation personalised ONLY with verified
  // server memory for the signed-in customer (name + favorite category); guests
  // get the same rotation without a name. Re-runs cleanly if identity loads.
  useEffect(() => {
    let active = true
    void (async () => {
      const index = getGreetingIndex()
      let text: string
      if (customer?.id) {
        const mem = await hydrateMemoryFromServer(customer.id).catch(() => null)
        if (!active) return
        setFavoriteCats(mem?.favorite_categories ?? [])
        text = buildBiteGreeting({
          index,
          name: mem?.name ?? customer?.name ?? null,
          favoriteCategory: mem?.favorite_categories?.[0] ?? null,
          returning: (mem?.total_orders ?? 0) > 0,
        })
      } else {
        text = buildBiteGreeting({ index })
      }
      if (!active) return
      setGreeting(text)
    })()
    return () => {
      active = false
    }
  }, [customer?.id])

  // Voice engine — the same shared singleton as the rest of Bite. Autoplay-safe:
  // subtitles/text are ALWAYS shown; speech only happens after a user gesture.
  useEffect(() => {
    if (!micSupported && !ttsSupported) return
    const service = getAIVoiceService()
    voiceRef.current = service
    service.setCallbacks({
      onTranscript: (text) => setInput(text),
      onResponse: () => {},
      onError: () => setListening(false),
    })
    return () => {
      service.stopListening()
      service.stopSpeaking()
      voiceRef.current = null
    }
  }, [micSupported])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, typing])

  const push = (msg: ChatMsg) => setMessages((prev) => [...prev, msg])

  function pushAssistant(content: string) {
    push({ kind: 'text', id: nextId(), role: 'assistant', content })
    // Auto-TTS full voice loop: every Bite reply is voiced when voice is on.
    // Content is ALWAYS also shown as text (subtitles) — never voice-only.
    // Entry greeting is seeded via setMessages (not this) so there is NO autoplay.
    if (voiceReply && ttsSupported && content) void voiceRef.current?.speak(speakableText(content))
  }

  function pushUser(content: string) {
    push({ kind: 'text', id: nextId(), role: 'user', content })
  }

  function requireAuth(): boolean {
    if (customer?.id) return true
    pushAssistant('เรื่องนี้ต้องเข้าสู่ระบบก่อนนะครับ เพื่อให้ Bite จำออเดอร์เดิมของคุณได้อย่างปลอดภัย 🍊 กด "เข้าสู่ระบบ" เพื่อดำเนินการต่อ')
    setBiteState('IDLE')
    return false
  }

  // Enter the conversation (seeding the greeting once) and optionally run a flow.
  function openConversation(fn?: () => void) {
    setRealm('conversation')
    if (!seededRef.current) {
      seededRef.current = true
      setMessages([{ kind: 'text', id: nextId(), role: 'assistant', content: greeting || FALLBACK_GREETING }])
      setBiteState('WELCOME')
      // เข้าแชทครั้งแรก → ยกเมนูวันนี้ขึ้นมาให้เลือก/เพิ่มลงตะกร้าได้ทันที
      void showMenu(true)
    }
    if (fn) fn()
  }

  // R252 (Owner 2027-01-01): เข้ามาจากปุ่ม "📍 เช็คระยะทาง" ใน Messenger →
  // เปิดโหมดแชททันที (initialPhase='conversation' ส่งมาจาก TalkToBitePage) + ทักทายชี้ปุ่มหมุดด้านล่าง
  // — ไม่ auto-ยัดเมนูวันนี้เข้ามา (ลูกค้าถามเรื่องระยะทางอย่างเดียว: "อย่ายัดทุกอย่างถ้าลูกค้าไม่ได้ถาม")
  useEffect(() => {
    if (initialPhase !== 'conversation' || !distanceCheck) return
    if (seededRef.current) return
    seededRef.current = true
    setMessages([{ kind: 'text', id: nextId(), role: 'assistant', content: DISTANCE_CHECK_GREETING }])
    setBiteState('WELCOME')
    // ตั้งใจรันครั้งเดียวตอน mount (ค่า initial ส่งมาจาก props/URL)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function startListen() {
    const service = voiceRef.current
    if (service && service.startListening()) {
      setBiteState('LISTENING')
      setListening(true)
    } else {
      setBiteState('IDLE')
    }
  }

  async function handleRecommend() {
    setBiteState('RECOMMENDING')
    pushAssistant('เดี๋ยวครับ Bite เลือกจากเมนูจริงของวันนี้ให้เลย 🍊')
    setTyping(true)
    try {
      const { getProducts: load } = await import('@/lib/bmbAdminApi_products')
      const products = pickTopAvailable(await withDeadline(load()), 3)
      if (products.length === 0) {
        pushAssistant('วันนี้ยังไม่มีเมนูที่สั่งได้ครับ แนะนำลองแวะมาอีกที หรือดูที่หน้าเมนูแทนครับ 🙏')
      } else {
        push({ kind: 'products', id: nextId(), intro: 'เมนูที่ Bite แนะนำจากของจริงวันนี้ครับ:', products })
      }
      setBiteState('IDLE')
    } catch {
      pushAssistant('ขอโทษครับ ดึงเมนูไม่สำเร็จ กรุณาลองใหม่นะครับ 🙏')
      setBiteState('ERROR')
    } finally {
      setTyping(false)
    }
  }

  // 🔥 เมนูขายดีช่วงนี้ — real sales ranking (m192 menu_sales_stats จากออเดอร์จริง)
  //    ถ้า RPC ยังไม่พร้อม/พัง = fallback featured picks แบบเดิม (ไม่ปลอมข้อมูล)
  async function handleBestSellers() {
    setBiteState('RECOMMENDING')
    setTyping(true)
    try {
      const { getProducts: load, getMenuSalesStats } = await import('@/lib/bmbAdminApi_products')
      const [catalog, sales] = await withDeadline(Promise.all([load(), getMenuSalesStats(30)]))
      const real = (sales || []).length > 0
      const products = real ? pickTrendingProducts(catalog, sales, 3) : pickTopAvailable(catalog, 3)
      pushAssistant(real ? 'ขายดีช่วงนี้จากออเดอร์จริงครับ Bite เอามาให้เลย 🔥' : 'ขายดีวันนี้จากของจริงครับ Bite เอามาให้เลย 🔥')
      if (products.length === 0) {
        pushAssistant('วันนี้ยังไม่มีเมนูขายได้ครับ เดี๋ยวแวะมาอีกทีนะครับ 🙏')
      } else {
        push({ kind: 'products', id: nextId(), intro: real ? 'เมนูที่คนสั่งเยอะช่วงนี้ครับ:' : 'เมนูขายดีวันนี้ รีบจองกันก่อนหมด:', products })
      }
      setBiteState('IDLE')
    } catch {
      pushAssistant('ขอโทษครับ ดึงเมนูไม่สำเร็จ ลองใหม่นะครับ 🙏')
      setBiteState('ERROR')
    } finally {
      setTyping(false)
    }
  }

  // ❤️ ของโปรด — pick from VERIFIED favorite categories
  async function handleFavorites() {
    setBiteState('RECOMMENDING')
    pushAssistant('เดี๋ยวครับ Bite หยิบเมนูที่คุณชอบมาให้เลย ❤️')
    if (!requireAuth()) return
    setTyping(true)
    try {
      const { getProducts: load } = await import('@/lib/bmbAdminApi_products')
      const products = pickFavoriteProducts(await withDeadline(load()), favoriteCats, 3)
      if (products.length === 0) {
        pushAssistant('ยังไม่เจอหมวดของโปรดเลยครับ ขอแนะนำเมนูขายดีแทนนะครับ 🙏')
      } else {
        push({ kind: 'products', id: nextId(), intro: 'เมนูในแนวที่คุณชอบครับ:', products })
      }
      setBiteState('IDLE')
    } catch {
      pushAssistant('ขอโทษครับ ดึงเมนูไม่สำเร็จ ลองใหม่นะครับ 🙏')
      setBiteState('ERROR')
    } finally {
      setTyping(false)
    }
  }

  // 🍽️ เมนูทั้งหมดในแชท — real catalog presented as add-to-cart cards
  // (quiet = seed อัตโนมัติตอนเปิดแชท ไม่พูด/ไม่ autoplay เสียง)
  async function showMenu(quiet = false) {
    const say = (text: string) => {
      if (quiet) push({ kind: 'text', id: nextId(), role: 'assistant', content: text })
      else pushAssistant(text)
    }
    setBiteState('RECOMMENDING')
    say('นี่คือเมนูทั้งหมดที่สั่งได้วันนี้ครับ กดปุ่ม 🛒 บนเมนูเพื่อเพิ่มลงตะกร้าได้เลย:')
    setTyping(true)
    try {
      const { getProducts: load } = await import('@/lib/bmbAdminApi_products')
      const products = pickTopAvailable(await withDeadline(load()), 12)
      if (products.length === 0) {
        say('วันนี้ยังไม่มีเมนูที่สั่งได้ครับ แนะนำลองแวะมาอีกที หรือดูที่หน้าเมนูแทนครับ 🙏')
      } else {
        push({ kind: 'products', id: nextId(), intro: 'เมนูวันนี้ — กดเพิ่มลงตะกร้าได้เลย:', products })
      }
      setBiteState('IDLE')
    } catch {
      say('ขอโทษครับ ดึงเมนูไม่สำเร็จ กรุณาลองใหม่นะครับ 🙏')
      setBiteState('ERROR')
    } finally {
      setTyping(false)
    }
  }

  function handleViewOrders() {
    navigate('/orders')
  }

  async function handleOrderAgain() {
    setBiteState('THINKING')
    pushAssistant('เดี๋ยวครับ Bite เช็กออเดอร์เดิมของคุณให้ก่อน…')
    if (!requireAuth()) return
    setTyping(true)
    try {
      const [orders, catalog] = await withDeadline(Promise.all([
        getOrdersByCustomer(customer!.id),
        (await import('@/lib/bmbAdminApi_products')).getProducts(),
      ]))
      if (!orders || orders.length === 0) {
        pushAssistant('ยังไม่มีประวัติออเดอร์ที่ร้านนี้เลยครับ อยากให้ Bite แนะนำเมนูแทนไหมครับ? 🍊')
        setBiteState('IDLE')
        return
      }
      const res = resolveOrderAgainFromOrder(orders[0], catalog)
      if (res.draft.length === 0) {
        pushAssistant('ออเดอร์เดิมส่วนใหญ่หมดแล้วครับ เลยยังสั่งซ้ำไม่ได้ ขอแนะนำเมนูอื่นที่ยังมีนะครับ 🙏')
        setBiteState('IDLE')
        return
      }
      setBiteState('ORDER_DRAFT')
      push({
        kind: 'draft',
        id: nextId(),
        intro: `นี่คือรายการออเดอร์ล่าสุด #${orders[0].order_number || '-'} ที่ยังขายได้อยู่ครับ ตรวจทานแล้วกดเพิ่มลงตะกร้าได้เลย:`,
        draft: res.draft,
        unavailable: res.unavailable,
        total: res.total,
        applied: false,
      })
      if (res.unavailable.length > 0) {
        pushAssistant(`หมายเหตุ: ${res.unavailable.map((u) => `${u.name} (${u.requested})`).join(', ')} หมด/เปลี่ยนไปแล้ว จึงไม่รวมในรายการนี้ครับ`)
      }
      setBiteState('ORDER_DRAFT')
    } catch {
      pushAssistant('ขอโทษครับ อ่านออเดอร์ไม่สำเร็จ กรุณาลองใหม่นะครับ 🙏')
      setBiteState('ERROR')
    } finally {
      setTyping(false)
    }
  }

  async function handleCheckOrders() {
    setBiteState('THINKING')
    pushAssistant('เดี๋ยวครับ Bite เช็กออเดอร์ของคุณให้ก่อน…')
    if (!requireAuth()) return
    setTyping(true)
    try {
      const orders = await withDeadline(getOrdersByCustomer(customer!.id))
      if (!orders || orders.length === 0) {
        pushAssistant('ยังไม่มีออเดอร์ที่ร้านนี้เลยครับ อยากให้ Bite แนะนำเมนูแทนไหมครับ? 🍊')
        setBiteState('IDLE')
        return
      }
      const recent = [...orders].slice(0, 5)
      const lines = recent.map((o) => `• ${o.order_number} — ${getServerStatusLabel(String(o.status), (o.order_mode ?? 'SAME_DAY') as OrderMode, o.delivery_method === 'pickup' ? 'pickup' : 'delivery')}`)
pushAssistant(`ออเดอร์ล่าสุดของคุณ (${Math.min(orders.length, 5)}/${orders.length}) ที่ยังเข้าถึงได้:\n${lines.join('\n')}`)
      setBiteState('IDLE')
    } catch {
      pushAssistant('ขอโทษครับ อ่านสถานะออเดอร์ไม่สำเร็จครับ 🙏')
      setBiteState('ERROR')
    } finally {
      setTyping(false)
    }
  }

  // --- Web Chat Order RPCs (R97: create/cancel/modify order via Talk to Bite) ---

  /** Create order from current cart — uses canonical create_order_with_items_i RPC */
  async function handleCreateOrderFromCart() {
    if (!requireAuth()) return
    const items = useCartStore.getState().items
    if (items.length === 0) {
      pushAssistant('ตะกร้าว่างเปล่าครับ กดเลือกเมนูก่อนได้เลย 🍊')
      return
    }
    setBiteState('THINKING')
    pushAssistant('เดี๋ยวครับ Bite สร้างออเดอร์จากตะกร้าของคุณให้…')
    setTyping(true)
    try {
      // Determine order mode from cart items
      const hasPreorderOnly = items.some((i) => i.product.available_preorder && !i.product.available_same_day)
      const hasSameDay = items.some((i) => i.product.available_same_day)
      const orderMode = hasPreorderOnly && !hasSameDay ? 'PRE_ORDER' : 'SAME_DAY'

      // Get active delivery rounds — server validates order_mode matches round
      const rounds = await withDeadline(getActiveDeliveryRounds())
      const round = rounds[0]
      if (!round) {
        pushAssistant(orderMode === 'PRE_ORDER'
          ? 'ยังไม่มีรอบจัดส่งพรีออเดอร์เปิดรับครับ ลองดูเมนูส่งวันนี้แทนได้ 🍊'
          : 'ยังไม่มีรอบจัดส่งวันนี้เปิดรับครับ ลองดูเมนูพรีออเดอร์แทนได้ 🍊')
        setBiteState('IDLE')
        return
      }

      // Build order input from cart
      const orderInput: OrderInput = {
        items: items.map((i) => ({
          product_id: i.product.id,
          quantity: i.quantity,
          options: i.customizations ?? {},
          special_request: '', // CartItem doesn't have note property
        })),
        delivery_round_id: round.id,
        delivery_method: 'self_delivery',
        customer_name: customer!.name || 'ลูกค้า',
        customer_phone: customer!.phone || '',
        payment_method: 'promptpay_qr',
        order_mode: orderMode,
        source_channel: 'WEB_CHAT',
      }

      const outcome = await withDeadline(createOrderDetailed(orderInput))
      if (!outcome.result) {
        const errMsg = outcome.errorCode
          ? `สร้างออเดอร์ไม่สำเร็จ: ${outcome.errorCode}`
          : 'สร้างออเดอร์ไม่สำเร็จครับ ลองใหม่อีกครั้ง 🙏'
        pushAssistant(errMsg)
        setBiteState('ERROR')
        return
      }

      // Success — clear cart and show confirmation
      useCartStore.getState().clearCart()
      const res = outcome.result
      pushAssistant(
        `✅ สร้างออเดอร์ #${res.order_number} เรียบร้อยแล้วครับ (ยอด ${res.total_amount}฿)\n` +
        `รอบจัดส่ง: ${round.display_name || round.round_key || '-'}\n` +
        `สถานะ: ${res.status} — ชำระเงินเพื่อยืนยันได้เลยครับ 🍊`
      )
      push({ kind: 'cta', id: nextId(), label: 'ชำระเงิน →', to: '/checkout' })
      setBiteState('SUCCESS')
    } catch {
      pushAssistant('ขอโทษครับ สร้างออเดอร์ไม่สำเร็จ กรุณาลองใหม่นะครับ 🙏')
      setBiteState('ERROR')
    } finally {
      setTyping(false)
    }
  }

  /** Cancel most recent order — uses canonical cancel_order RPC */
  async function handleCancelOrder() {
    if (!requireAuth()) return
    setBiteState('THINKING')
    pushAssistant('เดี๋ยวครับ Bite เช็กออเดอร์ล่าสุดของคุณให้…')
    setTyping(true)
    try {
      const orders = await withDeadline(getOrdersByCustomer(customer!.id))
      if (!orders || orders.length === 0) {
        pushAssistant('ยังไม่มีออเดอร์ที่ยกเลิกได้ครับ อยากให้ Bite แนะนำเมนูแทนไหมครับ? 🍊')
        setBiteState('IDLE')
        return
      }
      const latestOrder = orders[0]
      // Only allow cancel if not already delivered/cancelled
      const nonCancellable = ['delivered', 'cancelled']
      if (nonCancellable.includes(latestOrder.status)) {
        pushAssistant(`ออเดอร์ #${latestOrder.order_number} สถานะ "${latestOrder.status}" ยกเลิกไม่ได้แล้วครับ`)
        setBiteState('IDLE')
        return
      }
      // Confirm before cancel
      const confirmed = window.confirm(`ยกเลิกออเดอร์ #${latestOrder.order_number} จริงหรือครับ? (ไม่สามารถย้อนกลับได้)`)
      if (!confirmed) {
        pushAssistant('ยกเลิกการยกเลิกครับ 😄')
        setBiteState('IDLE')
        return
      }
      const result = await withDeadline(cancelOrder(latestOrder.order_number, 'cancelled_by_customer_via_chat'))
      if (!result.success) {
        pushAssistant(`ยกเลิกออเดอร์ไม่สำเร็จ: ${result.error || 'สาเหตุไม่ทราบ'} ลองใหม่อีกครั้ง 🙏`)
        setBiteState('ERROR')
        return
      }
      pushAssistant(
        `✅ ยกเลิกออเดอร์ #${result.order_number} เรียบร้อยแล้วครับ\n` +
        `สถานะใหม่: ${result.status} — ต้องการสั่งใหม่กด "เมนูทั้งหมด" ได้เลย 🍊`
      )
      setBiteState('SUCCESS')
    } catch {
      pushAssistant('ขอโทษครับ ยกเลิกออเดอร์ไม่สำเร็จ กรุณาลองใหม่นะครับ 🙏')
      setBiteState('ERROR')
    } finally {
      setTyping(false)
    }
  }

  /** Modify existing order — swap items in most recent order */
  async function handleModifyOrder() {
    if (!requireAuth()) return
    setBiteState('THINKING')
    pushAssistant('เดี๋ยวครับ Bite ดึงออเดอร์ล่าสุดของคุณมาให้ก่อน…')
    setTyping(true)
    try {
      const [orders, catalog] = await withDeadline(Promise.all([
        getOrdersByCustomer(customer!.id),
        (await import('@/lib/bmbAdminApi_products')).getProducts(),
      ]))
      if (!orders || orders.length === 0) {
        pushAssistant('ยังไม่มีออเดอร์ที่แก้ไขได้ครับ อยากให้ Bite แนะนำเมนูแทนไหมครับ? 🍊')
        setBiteState('IDLE')
        return
      }
      const latestOrder = orders[0]
      const nonModifiable = ['delivered', 'cancelled']
      if (nonModifiable.includes(latestOrder.status)) {
        pushAssistant(`ออเดอร์ #${latestOrder.order_number} สถานะ "${latestOrder.status}" แก้ไขไม่ได้แล้วครับ`)
        setBiteState('IDLE')
        return
      }
      // Build draft from current order (like order-again)
      const res = resolveOrderAgainFromOrder(latestOrder, catalog)
      if (res.draft.length === 0) {
        pushAssistant('ออเดอร์เดิมหมดแล้วครับ เลยแก้ไขไม่ได้ ขอแนะนำเมนูอื่นที่ยังมีนะครับ 🙏')
        setBiteState('IDLE')
        return
      }
      setBiteState('ORDER_DRAFT')
      push({
        kind: 'draft',
        id: nextId(),
        intro: `นี่คือรายการออเดอร์ #${latestOrder.order_number || '-'} ที่แก้ไขได้ครับ เลือกเมนู/จำนวนที่ต้องการเปลี่ยน:`,
        draft: res.draft,
        unavailable: res.unavailable,
        total: res.total,
        applied: false,
      })
      if (res.unavailable.length > 0) {
        pushAssistant(`หมายเหตุ: ${res.unavailable.map((u) => `${u.name} (${u.requested})`).join(', ')} หมด/เปลี่ยนไปแล้ว จึงไม่รวมในรายการนี้ครับ`)
      }
      // Store order number for confirmModifyOrder to use
      window.localStorage.setItem('bmb:modifying_order', latestOrder.order_number || '')
      setBiteState('ORDER_DRAFT')
    } catch {
      pushAssistant('ขอโทษครับ อ่านออเดอร์ไม่สำเร็จ กรุณาลองใหม่นะครับ 🙏')
      setBiteState('ERROR')
    } finally {
      setTyping(false)
    }
  }

  /** Confirm modified order draft — cancel old + create new (atomic) */
  async function confirmModifyOrder(draft: DraftLine[]) {
    if (!requireAuth()) return
    const orderNumber = window.localStorage.getItem('bmb:modifying_order')
    if (!orderNumber) {
      pushAssistant('ไม่พบออเดอร์ที่กำลังแก้ไขครับ ลองใหม่อีกครั้ง 🙏')
      setBiteState('IDLE')
      return
    }
    setBiteState('THINKING')
    pushAssistant('เดี๋ยวครับ Bite ส่งการแก้ไขออเดอร์ให้…')
    setTyping(true)
    try {
      // For now: cancel old order + create new one (simpler, atomic)
      // In future: could call a dedicated modify_order RPC if available
      const cancelResult = await withDeadline(cancelOrder(orderNumber, 'modified_via_chat'))
      if (!cancelResult.success) {
        pushAssistant(`ยกเลิกออเดอร์เก่าไม่สำเร็จ: ${cancelResult.error} — แก้ไขไม่ได้ 🙏`)
        setBiteState('ERROR')
        return
      }
      // Create new order from draft
      const items = draft.map((d) => ({
        product_id: d.product.id,
        quantity: d.quantity,
        options: d.customizations ?? {},
        special_request: d.note ?? '',
      }))
      const hasPreorderOnly = draft.some((d) => d.product.available_preorder && !d.product.available_same_day)
      const hasSameDay = draft.some((d) => d.product.available_same_day)
      const orderMode = hasPreorderOnly && !hasSameDay ? 'PRE_ORDER' : 'SAME_DAY'
      const rounds = await withDeadline(getActiveDeliveryRounds())
      const round = rounds[0]
      if (!round) {
        pushAssistant('ไม่มีรอบจัดส่งเปิดรับสำหรับโหมดนี้ครับ ลองใหม่อีกที 🙏')
        setBiteState('ERROR')
        return
      }
      const orderInput: OrderInput = {
        items,
        delivery_round_id: round.id,
        delivery_method: 'self_delivery',
        customer_name: customer!.name || 'ลูกค้า',
        customer_phone: customer!.phone || '',
        payment_method: 'promptpay_qr',
        order_mode: orderMode,
        source_channel: 'WEB_CHAT',
      }
      const outcome = await withDeadline(createOrderDetailed(orderInput))
      if (!outcome.result) {
        pushAssistant(`สร้างออเดอร์ใหม่ไม่สำเร็จ: ${outcome.errorCode || 'unknown'} 🙏`)
        setBiteState('ERROR')
        return
      }
      window.localStorage.removeItem('bmb:modifying_order')
      const res = outcome.result
      pushAssistant(
        `✅ แก้ไขออเดอร์ #${orderNumber} → ใหม่ #${res.order_number} เรียบร้อยแล้วครับ (ยอด ${res.total_amount}฿)\n` +
        `รอบจัดส่ง: ${round.display_name || round.round_key || '-'}\n` +
        `สถานะ: ${res.status} — ชำระเงินเพื่อยืนยันได้เลยครับ 🍊`
      )
      push({ kind: 'cta', id: nextId(), label: 'ชำระเงิน →', to: '/checkout' })
      setBiteState('SUCCESS')
    } catch {
      pushAssistant('ขอโทษครับ แก้ไขออเดอร์ไม่สำเร็จ กรุณาลองใหม่นะครับ 🙏')
      setBiteState('ERROR')
    } finally {
      setTyping(false)
    }
  }


  // --- Commerce actions (via the canonical cart path only) ---

  async function addToCart(product: Product) {
    const mode: OrderMode = product.available_preorder && !product.available_same_day ? 'PRE_ORDER' : 'SAME_DAY'
    // L-8 (N-4 #8): pre-order-only ที่ยังไม่ลงปฏิทิน/เลยรอบ → ห้ามกดเพิ่มจากแชตด้วย
    if (mode === 'PRE_ORDER') {
      const { getProductScheduleMap } = await import('@/lib/productSchedule')
      const scheduleMap = await getProductScheduleMap()
      if (!scheduleMap[product.id]) {
        showToast('เมนูนี้ยังไม่ลงปฏิทินรอบถัดไป — ยังจองไม่ได้', 'warning')
        return
      }
      // R132: show order-mode notice as blocking gate before add-to-cart (direct add — no add-on sheet on this path).
      await showModeNotice(mode)
      const gated = useCartStore.getState().addItem(product, 1, {}, mode)
      if (gated === 'added') {
        showToast(`เพิ่ม ${product.name} ลงตะกร้าแล้ว 🛒`)
        setBiteState('SUCCESS')
        window.setTimeout(() => setBiteState('IDLE'), 800)
      } else {
        showToast('เพิ่มไม่ได้ในตอนนี้ กรุณาลองใหม่ครับ', 'warning')
      }
      return
    }
    // R132: show order-mode notice as blocking gate before add-to-cart (direct add — no add-on sheet on this path).
    await showModeNotice(mode)
    const res = useCartStore.getState().addItem(product, 1, {}, mode)
    if (res === 'added') {
      showToast(`เพิ่ม ${product.name} ลงตะกร้าแล้ว 🛒`)
      setBiteState('SUCCESS')
      window.setTimeout(() => setBiteState('IDLE'), 800)
    } else {
      showToast('เพิ่มไม่ได้ในตอนนี้ กรุณาลองใหม่ครับ', 'warning')
    }
  }

  async function confirmDraft(draft: DraftLine[]) {
    // Check if this is a modify-order draft (stored in localStorage)
    const modifyingOrder = window.localStorage.getItem('bmb:modifying_order')
    if (modifyingOrder) {
      confirmModifyOrder(draft)
      return
    }
    // P0 WS4: handle every AddToCartResult per line — never claim success for
    // lines that were not actually added (before: results were ignored and the
    // assistant always reported success).
    let addedCount = 0
    const failedNames: string[] = []
    for (const line of draft) {
      const p = line.product
      const mode: OrderMode = p.available_preorder && !p.available_same_day ? 'PRE_ORDER' : 'SAME_DAY'
      // R132: show order-mode notice as blocking gate before each add-to-cart.
      await showModeNotice(mode)
      const res = useCartStore.getState().addItem(p, line.quantity, line.customizations ?? {}, mode)
      if (res === 'added') addedCount += 1
      else failedNames.push(p.name)
    }
    if (failedNames.length > 0) {
      showToast(
        addedCount > 0
          ? `เพิ่มลงตะกร้าได้ ${addedCount} รายการ — เพิ่มไม่ได้: ${failedNames.join(', ')}`
          : `เพิ่มลงตะกร้าไม่ได้ (${failedNames.join(', ')}) — กรุณาลองใหม่อีกครั้ง`,
        addedCount > 0 ? 'warning' : 'error',
      )
      if (addedCount === 0) {
        setBiteState('IDLE')
        return
      }
      setMessages((prev) => prev.map((m) => (m.kind === 'draft' ? { ...m, applied: true } : m)))
      return
    }
    setMessages((prev) => prev.map((m) => (m.kind === 'draft' ? { ...m, applied: true } : m)))
    setBiteState('SUCCESS')
    pushAssistant('เรียบร้อยครับ เอารายการเจ้าออเดอร์เดิมใส่ตะกร้าแล้ว 😎 ราคาจริงยืนยันตอนชำระเงินเท่านั้นครับ')
    push({ kind: 'cta', id: nextId(), label: 'ดูออเดอร์ →', to: '/orders' })
    window.setTimeout(() => setBiteState('IDLE'), 900)
  }

  function goLogin() {
    setBiteState('IDLE')
    navigate('/login')
  }

  // --- Free-text send (real AI via chatWithAI) ---

  // R216 (Owner 2026-12-20): จับคำถาม "ระยะ/ค่าส่ง/จัดส่ง/พิกัด" เพื่อรัน geocode ชื่อสถานที่
  // เป็นพิกัดก่อนส่ง AI (AI ได้ DELIVERY QUOTE ตามพิกัดจริงจาก R213 เสมอ — ห้ามเดา)
  const DELIVERY_INTENT_RE =
    /(ค่าส่ง|ระยะทาง|ระยะส่ง|เช็กระยะ|เช็กค่าส่ง|เช็คระยะ|เช็คค่าส่ง|จัดส่ง|ส่งถึง|ส่งฟรี|โลเคชั่น|ล็อเคชั่น|พิกัด|ปักหมุด)/

  /** R216: ปัจจุบันมีพิกัดที่ระบบไว้ใจ (gps/manual — CR-2 P0) อยู่แล้วหรือยัง */
  function hasTrustedPointNow(): boolean {
    const loc = useLocationStore.getState().location
    if (!loc) return false
    return isTrustedSource(loc.provenance ?? loc.source) && !(loc.latitude === 0 && loc.longitude === 0)
  }

  /** R216: ลูกค้ากด "📍 แชร์ตำแหน่งปัจจุบันของฉัน" — ขอพิกัด GPS ในหน้าแชทโดยตรง
   *  (ไม่บังคับไป /checkout ไม่ต้องมีตะกร้า) → เซฟลง locationStore (trusted 'gps' —
   *  checkout ดึงค่านี้ใช้ต่ออัตโนมัติ) → ส่งข้อความให้ Bite เช็คค่าส่งตามพิกัดทันที */
  // R228: ตอบระยะ/ค่าส่งจากโค้ดทันทีที่ได้พิกัด trusted (ไม่ฝาก LLM — ตัดวงวน "ยังไม่เห็นพิกัด")
  async function answerFreshPoint(lat: number, lng: number, label: string): Promise<void> {
    const text = await answerDeliveryForPoint({ latitude: lat, longitude: lng, addressDetail: label }, useLocationStore.getState().lastUpdatedAt)
    pushAssistant(text)
  }

  // R243: โหลดที่จำด้วยเบอร์บัญชี (หนังสือเบอร์) มารวมในดรอปดาวน์ — POD ขึ้นก่อนโดยลำดับ query (ล่าสุดก่อน)
  // guest/ไม่มีเบอร์/หนังสือยังไม่ใช้ = [] เงียบ ๆ (ที่จำในเครื่องยังใช้ต่อได้ตามเดิม)
  useEffect(() => {
    const phone = customer?.phone ?? ''
    if (!phone) { setBookPlaces([]); return }
    let alive = true
    void lookupDeliveryPlacesByPhone(phone).then((rows) => { if (alive) setBookPlaces(rows) })
    return () => { alive = false }
  }, [customer?.phone])

  function savedPlaceOptionsR243(): SavedPlaceOption[] {
    const serverOpts = toSavedPlaceOptions(bookPlaces)
    const deviceOpts: SavedPlaceOption[] = savedPlaces.map((pl) => ({
      id: `dev:${pl.id}`, label: pl.addressDetail || `${pl.latitude.toFixed(4)}, ${pl.longitude.toFixed(4)}`, addressText: pl.addressDetail || '', latitude: pl.latitude, longitude: pl.longitude, source: 'device', badge: 'ในเครื่องนี้',
    }))
    return [...serverOpts, ...deviceOpts]
  }

  function handleSelectSavedPlaceR243(opt: SavedPlaceOption) {
    setSavedPick(opt.id)
    if (opt.latitude != null && opt.longitude != null) {
      const src = opt.source === 'device' ? ('manual' as const) : ('manual' as const)
      useLocationStore.getState().setLocation({ latitude: opt.latitude, longitude: opt.longitude, addressDetail: opt.addressText || opt.label, source: src })
      rememberPlace(useLocationStore.getState().location)
      setSavedPlaces(loadSavedPlaces())
      pushAssistant(`📍 ใช้ที่จำไว้: ${opt.addressText || opt.label} ครับ`)
      void answerFreshPoint(opt.latitude, opt.longitude, opt.addressText || opt.label)
    }
  }
  function handleShareGps(): void {
    if (!('geolocation' in navigator)) {
      pushAssistant('เบราว์เซอร์นี้ขอตำแหน่งไม่ได้ครับ — พิมพ์ชื่อหมู่บ้าน/ซอย/จุดสังเกตให้ผมเช็คให้ก็ได้นะครับ')
      return
    }
    pushAssistant('รอผมขอพิกัดจากเครื่องคุณนะครับ…')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos?.coords?.latitude
        const lng = pos?.coords?.longitude
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
          pushAssistant('พิกัดที่ได้ไม่ถูกต้องครับ — พิมพ์ชื่อหมู่บ้าน/จุดสังเกตให้ผมเช็คให้ก็ได้นะครับ')
          return
        }
        useLocationStore.getState().setLocation({
          latitude: lat,
          longitude: lng,
          addressDetail: 'พิกัด GPS ปัจจุบันของฉัน',
          source: 'gps',
        })
        // R228: จำจุดนี้ไว้ในรายการที่จำ (เลือกใช้ครั้งต่อไปได้ โดยไม่ลบจุดอื่น)
        rememberPlace(useLocationStore.getState().location)
        setSavedPlaces(loadSavedPlaces())
        void answerFreshPoint(lat, lng, 'พิกัด GPS ปัจจุบัน')
      },
      () => {
        // R222 ข้อ 2: ปฏิเสธ GPS ใน In-App Browser = ชี้ทางที่กดได้จริงในแชทนี้ (ปุ่มอยู่ถาวรด้านล่าง)
        pushAssistant('ดึงตำแหน่งไม่สำเร็จครับ (สิทธิ์ถูกปิด/ใช้ใน In-App Browser) — กดปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ด้านล่างอีกครั้งหลังอนุญาตสิทธิ์ในเบราว์เซอร์ภายนอก หรือพิมพ์ชื่อหมู่บ้าน/ซอย/จุดสังเกตให้ผมเช็คให้ก็ได้ครับ')
      },
      { timeout: 10000, maximumAge: 0, enableHighAccuracy: true },
    )
  }

  /**
   * R216: ก่อนส่ง AI — ถ้าลูกค้าถามเรื่องระยะ/ค่าส่งและยังไม่มีพิกัด trusted แต่พิมพ์
   * ชื่อสถานที่มาด้วย → geocode แปลงเป็นพิกัด (Google Geocoding ที่ระบบมีอยู่แล้ว
   * ตาม R81-B5) แล้วเซฟ locationStore (trusted 'manual' เหมือนปักหมุดบนแผนที่) —
   * AI จะได้ DELIVERY QUOTE ตามพิกัดจริง · geocode ไม่เจอ = ปล่อยผ่าน (AI ถามต่อ
   * ตามกฎ SYSTEM_PROMPT — ห้ามเดาพิกัด)
   */
  /** R219 (ต่อเนื่องข้ามช่องทาง): พินที่ลูกค้าส่งไว้ทาง Messenger/Facebook (server
   *  timeline R96 Phase 2) เว็บต้องใช้ต่อได้ — สแกนหา "ลิงก์/พิกัดล้วน" จากข้อความ
   *  ล่าสุดย้อนหลัง → เจอ = เซฟเป็น trusted 'manual' (เหมือนปักหมุดเอง) ·
   *  ZERO-FAKE: ไม่เจอ = ไม่ตั้งค่า (ห้ามเดาพิกัดแทน) */
  async function maybeRestorePinFromTimeline(): Promise<void> {
    if (hasTrustedPointNow() || serverTimeline.length === 0) return
    for (let i = serverTimeline.length - 1; i >= 0; i--) {
      const content = serverTimeline[i]?.content ?? ''
      const c = parseMapCoordsFromUrl(content) ?? parseBareCoordsFromText(content)
      if (!c) continue
      useLocationStore.getState().setLocation({
        latitude: c.latitude,
        longitude: c.longitude,
        addressDetail: `หมุด Google Maps (${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)})`,
        source: 'manual',
      })
      rememberPlace(useLocationStore.getState().location)
      setSavedPlaces(loadSavedPlaces())
      pushAssistant('📍 รับพิกัดจากพินที่คุณส่งไว้ในแชทก่อนหน้าแล้วครับ')
      void answerFreshPoint(c.latitude, c.longitude, 'พินจากแชทก่อนหน้า')
      return
    }
  }

  async function maybeGeocodeDeliveryPlace(text: string): Promise<void> {
    // R219 (Owner 2026-12-21): ลูกค้าวาง "ลิงก์ Google Maps" — ลิงก์เต็ม parse พิกัดได้
    // ในเบราว์เซอร์เลย (ลิงก์ย่อ maps.app.goo.gl ขยายได้เฉพาะฝั่ง server เพราะ CORS —
    // บอกทางที่ถูกต้องแทนการตอบเงียบ) · พิกัดใหม่ชัดเจน = ทับพิกัดเดิมได้
    const mapUrls = extractMapUrls(text)
    for (const u of mapUrls) {
      const c = parseMapCoordsFromUrl(u)
      if (!c) continue
      useLocationStore.getState().setLocation({
        latitude: c.latitude,
        longitude: c.longitude,
        addressDetail: `หมุด Google Maps (${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)})`,
        source: 'manual',
      })
      rememberPlace(useLocationStore.getState().location)
      setSavedPlaces(loadSavedPlaces())
      pushAssistant(`📍 รับพิกัดจากลิงก์ Google Maps แล้วครับ (${c.latitude.toFixed(4)}, ${c.longitude.toFixed(4)})`)
      void answerFreshPoint(c.latitude, c.longitude, 'หมุด Google Maps')
      return
    }
    if (mapUrls.length > 0) {
      pushAssistant('ลิงก์ Google Maps แบบย่ออ่านพิกัดตรง ๆ จากเบราว์เซอร์ไม่ได้ครับ — กดปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ด้านล่าง หรือเปิดลิงก์แล้วคัดลอก URL เต็มจากแถบที่อยู่มาวางให้ผม ก็เช็คค่าส่งให้ได้เลยครับ')
      return
    }
    // R228: พิมพ์ชื่อที่ใหม่ = ทับพิกัดเดิมเสมอ (เลิก "ล็อกตาย" เดิมที่ return ทิ้งเมื่อมีพิกัด trusted)
    if (!DELIVERY_INTENT_RE.test(text)) return
    const placeQuery = extractPlaceQuery(text)
    if (placeQuery) {
      try {
        // R251: ส่งพิกัดร้าน + รัศมียอมรับจาก config → ผลนอกเขตร้าน = null (ไม่ปักหมุดข้ามจังหวัด)
        const cfg = usePlatformConfigStore.getState().config
        const g = await geocodeAddress(placeQuery, undefined, { shop: cfg.kitchen, acceptKm: cfg.delivery.geocodeAcceptKm })
        if (!g) {
          await maybeRestorePinFromTimeline()
          return
        }
        useLocationStore.getState().setLocation({
          latitude: g.lat,
          longitude: g.lng,
          addressDetail: g.formattedAddress,
          source: 'manual',
        })
        rememberPlace(useLocationStore.getState().location)
        setSavedPlaces(loadSavedPlaces())
        pushAssistant(`📍 รับที่อยู่แล้วครับ: ${g.formattedAddress}`)
        void answerFreshPoint(g.lat, g.lng, g.formattedAddress)
      } catch {
        await maybeRestorePinFromTimeline()
        /* geocode ล้ม = ส่งข้อความเดิมให้ AI ต่อ (AI ขอพิกัดเพิ่มตามกฎ) */
      }
      return
    }
    // R219 ต่อเนื่องข้ามช่องทาง: ยังไม่มีพิกัด = หา "พินที่เคยส่ง" จากประวัติข้ามช่องทาง
    await maybeRestorePinFromTimeline()
  }

  // §5 (Owner 2026-10-17): Bite จำบริบทจาก "สถานะจริง" เท่านั้น — รายการ/จำนวนใน
  // Cart จาก cart store (ยืนยันแล้วตอนกดเพิ่ม), route จริง, ช่องทางต้นทาง —
  // ไม่ใช้ memory ของ AI แทนข้อมูล Cart/Order (fresh ทุกครั้งที่ส่ง, แยกตาม session)
  // R160: async เพื่ออ่าน upsell_config จาก DB (business_settings) ก่อน compose
  async function composeRealContext(): Promise<string> {
    const parts: string[] = ['ช่องทาง: เว็บไซต์ (Talk to Bite)']
    const items = useCartStore.getState().items
    const cartCount = items.reduce((s, i) => s + i.quantity, 0)
    const cartTotal = items.reduce((s, i) => s + i.subtotal, 0)
    const line = pageContextLine(sectionFromPath(window.location.pathname), { cartCount, cartTotal })
    if (line) parts.push(line)
    if (items.length > 0) {
      parts.push('รายการในตะกร้า (ที่ลูกค้ายืนยันแล้ว): ' + items.map((i) => `${i.product.name} x${i.quantity}`).join(', '))
    }
    // R91 (Owner 2026-11-11): ต่อบริบทจาก Facebook/Messenger — Bite เว็บต้องรู้
    // ว่าลูกค้าคุย/สรุปอะไรไว้ก่อนกดลิงก์เข้ามา และสนทนาต่อทันที (sessionStorage ล้างเมื่อปิดแท็บ)
    const handoff = buildSocialHandoffContext(items)
    if (handoff) parts.push(handoff)
    
    // R96 Phase 2: Inject product grounding — show currently viewed product
    const currentProductId = getCurrentProductIdFromURL()
    if (currentProductId) {
      parts.push(`กำลังดูผลิตภัณฑ์ ID=${currentProductId} — กรุณาตอบข้อมูลจริงเท่านั้น (ชื่อ/ราคา/สถานะจาก DB เท่านั้น)`)
    }
    
    // R96 Phase 2 (fix 2026-11-15): ประวัติข้ามช่องทาง — server ก่อนเสมอ (social_events
    // จริง ทุกเครื่องเห็นเหมือนกัน) · ถ้า server ไม่มี (ยังไม่ผูก identity/ยังไม่ล็อกอิน)
    // ใช้ sessionStorage timeline ของเครื่องนี้ต่อ (ของเดิม R91/R92)
    if (serverTimeline.length > 0) {
      const serverCtx = buildServerTimelineContext(serverTimeline)
      if (serverCtx) parts.push(serverCtx)
    } else {
      const timeline = readSocialHandoffTimeline()
      if (timeline.length > 0) {
        const recentTimeline = timeline.slice(-3)
        const timelineStr = recentTimeline.map(e => {
          const timeStr = new Date(e.time).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
          const channelLabel = e.channel === 'facebook_post' ? 'โพสต์ FB' :
                              e.channel === 'facebook_comment' ? 'คอมเมนต์ FB' :
                              e.channel === 'messenger' ? 'Messenger' : 'เว็บ'
          const topicStr = e.topic ? ` "${e.topic}"` : ''
          return `${channelLabel} @ ${timeStr}${topicStr}`
        }).join(' → ')
        parts.push(`ประวัติข้ามช่องทาง (เครื่องนี้): ${timelineStr}`)
      }
    }

    // R160: upsell ที่แอดมินตั้ง (business_settings.upsell_config) — AI เห็นเหมือนหน้าร้าน
    // (orderBuilderStore → resolveUpsellProducts) ปิดช่องว่าง G7 ที่ AI เคยเห็นแค่ cross-sell coupon
    try {
      const settings = await getBusinessSettings().catch(() => ({}) as Record<string, unknown>)
      const upsellCfg = parseUpsellConfig((settings as Record<string, unknown>)?.[UPSELL_CONFIG_KEY])
      // catalog จาก session cache (ชุดเดียวกับ aiDbContext/productCache — ไม่ยิง DB ซ้ำ)
      const { getCachedProducts } = await import('@/lib/productCache')
      const catalog = await getCachedProducts()
      const cartProducts = items.map((i) => i.product).filter(Boolean) as Product[]
      // R183: cross-date upsell guard — คำนวณ orderMode จากตะกร้า (first item with mode)
      let orderMode: 'SAME_DAY' | 'PRE_ORDER' | null = null
      for (const p of cartProducts) {
        const m = deriveOrderMode(p)
        if (m) { orderMode = m; break }
      }
      const upsellLine = buildUpsellContext(cartProducts, catalog, upsellCfg, 6, orderMode)
      if (upsellLine) parts.push(upsellLine)
    } catch { /* upsell เป็น layer เสริม — ล้มเหลวได้ ห้ามทำให้ทั้ง context พัง */ }

    return parts.join(' | ')
  }

  // R216: แยกส่วนส่งออกมาเป็น sendText(text) — handleSend (กล่องพิมพ์) กับ
  // ปุ่มแชร์พิกัด GPS เรียกใช้เส้นทาง AI เดียวกัน (timeout guard/บริบทเดิมครบ)
  async function sendText(text: string): Promise<void> {
    if (!text || typing) return
    pushUser(text)
    setBiteState('THINKING')
    setTyping(true)
    // 2026-10-17: ทุกอย่างหลัง setTyping(true) ต้องอยู่ใน try/finally — ก่อนหน้านี้
    // ถ้า voice/TTS โยน error ก่อนเข้า try (เช่น stopSpeaking) typing จะค้าง true
    // ตลอดกาล = แชต "หายไปเลย" แบบที่ Owner เจอ — ตอนนี้ปุ่มส่งกลับมาใช้ได้เสมอ
    try {
      try {
        voiceRef.current?.stopSpeaking()
      } catch {
        // เสียงพัง ต้องไม่พังแชต
      }
      // R216: พิมพ์ชื่อสถานที่มาด้วย → แปลงเป็นพิกัดก่อน (AI ได้ QUOTE จริง)
      await maybeGeocodeDeliveryPlace(text)
      // NL order intent first ("เอาของเมื่อวาน แต่เปลี่ยนน้ำเป็นชาเขียว") — if handled,
      // we stay in Talk to Bite and show a real order-again/modified draft.
      if (await tryOrderIntent(text)) return
      // R73g: contextual help (deterministic · จากเนื้อหาคู่มือ/หน้าเว็บจริง) — ตอบตรง ไม่ต้องรอ LLM
      const help = matchHelpTopic(text)
      if (help) {
        pushAssistant(help.answer)
        setBiteState('IDLE')
        return
      }
      // Context pipe — the Floating Bite / page context stored by openChat()
      // rides along as runtimeContext (existing aiService parameter, no new engine).
      const uiContext = useBiteAIStore.getState().fullContext
      const reply = (await chatWithAI(text, [uiContext, await composeRealContext()].filter(Boolean).join(' | ') || undefined, { voiceMode: voiceReply })).trim()
      setBiteState('SPEAKING')
      pushAssistant(reply || 'ขอโทษครับ ผมตอบไม่ครบในรอบนี้ ลองถามใหม่อีกครั้งนะครับ 🙏')
      setBiteState('IDLE')
    } catch {
      pushAssistant('ขอโทษครับ เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้งนะ 🙏')
      setBiteState('ERROR')
    } finally {
      setTyping(false)
    }
  }

  function handleSend() {
    const text = input.trim()
    if (!text || typing) return
    setInput('')
    void sendText(text)
  }

  // Understand free-text order intent from real data (never fabricated). Only
  // fires when the customer clearly asks to re-order/cancel/modify; otherwise passes through.
  async function tryOrderIntent(text: string): Promise<boolean> {
    const intent = parseOrderIntent(text)
    if (!customer?.id) return false
    
    // Handle cancel order intent
    if (intent.cancelOrder) {
      await handleCancelOrder()
      return true
    }
    
    // Handle modify order intent
    if (intent.modifyOrder) {
      await handleModifyOrder()
      return true
    }
    
    // Handle like-before (re-order) intent
    if (!intent.likeBefore) return false
    
    try {
      const [orders, catalog] = await withDeadline(Promise.all([
        getOrdersByCustomer(customer.id),
        (await import('@/lib/bmbAdminApi_products')).getProducts(),
      ]))
      if (!orders || orders.length === 0) {
        pushAssistant('ยังไม่มีออเดอร์เก่าเลยครับ อยากให้แนะนำเมนูแทนไหมครับ? 🍊')
        setBiteState('IDLE')
        return true
      }
      const res: OrderModify =
        intent.modifyFrom && intent.modifyTo
          ? applyOrderModify(orders[0], catalog, { modifyFrom: intent.modifyFrom, modifyTo: intent.modifyTo })
          : ({ ...resolveOrderAgainFromOrder(orders[0], catalog) })
      // Attach NL customization flags to the draft line — real user requests that
      // persist into cart customizations (extra_egg / spicy / free-text note). Never fabricated.
      const customizers: Customizer[] = intent.customizers || []
      let targetId: string | undefined
      if (customizers.length && res.replacedTo && intent.modifyTo) {
        const m2 = intent.modifyTo.toLowerCase()
        const toP = (catalog || []).find(
          (p) => p.is_available && !p.archived && (p.name.toLowerCase().includes(m2) || m2.includes(p.name.toLowerCase())),
        )
        targetId = toP?.id
      }
      const draft = customizers.length ? attachCustomizersToDraft(res.draft, customizers, targetId) : res.draft
      if (res.draft.length === 0) {
        pushAssistant('ออเดอร์เดิมส่วนใหญ่หมดแล้วครับ ขอแนะนำเมนูอื่นที่ยังมีแทนนะครับ 🙏')
        setBiteState('IDLE')
        return true
      }
      setBiteState('ORDER_DRAFT')
      const intro =
        res.replacedFrom && res.replacedTo
          ? `ได้ครับ 😎 เมื่อวานคุณสั่ง ${res.replacedFrom} ผมเปลี่ยนเป็น ${res.replacedTo} ให้แล้ว ตรวจทานได้เลย:`
          : `ได้ครับ 😎 นี่คือรายการออเดอร์ล่าสุดของคุณ (#${orders[0].order_number || '-'}) ที่ยังขายได้ ตรวจทานแล้วกดเพิ่มได้เลย:`
      push({ kind: 'draft', id: nextId(), intro, draft, unavailable: res.unavailable, total: res.total, applied: false })
      if (res.unavailable.length > 0) {
        pushAssistant(`หมายเหตุ: ${res.unavailable.map((u) => `${u.name} (${u.requested})`).join(', ')} หมด/เปลี่ยนไปแล้ว จึงไม่รวมในรายการนี้ครับ`)
      }
      setBiteState('ORDER_DRAFT')
      return true
    } catch {
      return false // never fake — fall through to normal chat
    }
  }

  function toggleMic() {
    const service = voiceRef.current
    if (!service) return
    if (listening) {
      service.stopListening()
      setListening(false)
      // R149: พูดจบแล้วแตะหยุด = ส่งทันที (ไม่ต้องสลับไปแป้นพิมพ์เพื่อกดส่ง)
      // handleSend กัน typing อยู่แล้ว + เคลียร์ input หลังส่ง (กันส่งซ้ำ)
      const text = input.trim()
      if (text && !typing) void handleSend()
    } else if (service.startListening()) {
      setBiteState('LISTENING')
      setListening(true)
    }
  }

  function toggleVoiceReply() {
    const next = !voiceReply
    setVoiceReply(next)
    setVoiceReplyEnabled(next)
    if (!next) voiceRef.current?.stopSpeaking()
  }

  function goLanding() {
    voiceRef.current?.stopSpeaking()
    setBiteState('IDLE')
    setRealm('landing')
  }

  function handleClose() {
    voiceRef.current?.stopSpeaking()
    voiceRef.current?.stopListening()
    if (onClose) {
      onClose()
      return
    }
    if (mode === 'hero') {
      setRealm('landing')
      return
    }
    navigate('/')
  }

  const cartItems = useCartStore((s) => s.items)
  const cartCount = cartItems.reduce((sum, i) => sum + i.quantity, 0)

  const liveGreeting = greeting || FALLBACK_GREETING
  // Fixed full-screen layer unless we are the inline hero landing on the Home page.
  const fixed = realm === 'conversation' || mode === 'overlay' || mode === 'home'

  // ---------------------------------------------------------------------------
  // Landing — "Talk to Bite Home"
  // ---------------------------------------------------------------------------
  const landingView = (
    <div className="flex flex-col h-full relative">
      {/* Theater language accent — subtle stage light, layout untouched */}
      <div className="ttb-stage-glow" aria-hidden="true" />
      {/* Brand row */}
      <div className="flex items-center justify-between px-5 pt-4">
        <div className="flex items-center gap-2">
          {/* โลโก้จริงของแบรนด์ (แทนโลโก้ตัว B แบบเดิม) */}
          <img
            src="/Head Logo.webp"
            alt="Bite Me Baby"
            className="h-10 w-auto"
            data-testid="ttb-logo"
            onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/Logo_Sticker_Circle.webp' }}
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCycleTheme}
            className="w-11 h-11 rounded-full border border-brand-border text-brand-muted hover:text-brand-primary hover:bg-brand-bg transition-colors"
            aria-label={`เปลี่ยนธีม (ปัจจุบัน: ${THEME_LABELS[theme]})`}
            title={`ธีมปัจจุบัน: ${THEME_LABELS[theme]} — แตะเพื่อเปลี่ยน`}
            data-testid="ttb-theme-toggle"
          >
            {theme === 'light' ? '☀️' : '🌙'}
          </button>
          {fixed && landingClose && (
            <button
              type="button"
              onClick={handleClose}
              className="btn btn-outline btn-sm"
              aria-label="ปิด Talk to Bite"
              data-testid="ttb-close"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Bite alive — mascot pose follows state */}
      <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-4">
        <MascotBadge
          pose={bitePoseForState(biteState)}
          size="fluid"
          alt="Bite"
          className="animate-float w-44 h-44 sm:w-48 sm:h-48 md:w-56 md:h-56"
          loading="eager"
        />
        <p className="mt-3 text-lg md:text-xl text-brand-text font-medium max-w-md" data-testid="ttb-greeting">
          “{liveGreeting}”
        </p>

        <button
          type="button"
          onClick={() => openConversation(micSupported ? startListen : undefined)}
          className="mt-4 btn btn-primary text-base px-8 py-3 rounded-full gap-2 shadow-lg"
          data-testid="ttb-talk"
        >
          🎙 สั่งอาหารกับ BITE
        </button>
        <p className="text-xs text-brand-muted mt-1.5">แตะแล้วพูด ฟัง → คิด → ตอบเสียง</p>

        {/* Quick actions dropdown — hidden behind button to save space */}
        <div className="mt-3 relative">
          <button
            type="button"
            onClick={() => setQuickOpen(!quickOpen)}
            className="text-sm text-brand-muted hover:text-brand-accent transition-colors flex items-center gap-1"
            aria-expanded={quickOpen}
            data-testid="ttb-quick-toggle"
          >
            หรือ ทางลัดสำหรับคนขี้เกียจพิมพ์
            <span className={`transition-transform ${quickOpen ? 'rotate-180' : ''}`}>▾</span>
          </button>
          {quickOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setQuickOpen(false)} />
              <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-50 bg-brand-surface rounded-xl shadow-lg border border-brand-border p-2 flex flex-col gap-1.5 min-w-[200px] max-h-[55vh] overflow-y-auto">
                <button type="button" onClick={() => { setQuickOpen(false); openConversation(() => void handleOrderAgain()) }} className="px-4 py-1.5 text-brand-accent border border-brand-border bg-white hover:bg-brand-bg rounded-full text-sm font-medium text-left" data-testid="ttb-again">
                  🔄 สั่งเหมือนเดิม
                </button>
                <button type="button" onClick={() => { setQuickOpen(false); openConversation(() => void handleRecommend()) }} className="px-4 py-1.5 text-brand-accent border border-brand-border bg-white hover:bg-brand-bg rounded-full text-sm font-medium text-left" data-testid="ttb-recommend">
                  ✨ แนะนำให้หน่อย
                </button>
                <button type="button" onClick={() => { setQuickOpen(false); openConversation(() => void showMenu()) }} className="px-4 py-1.5 text-brand-accent border border-brand-border bg-white hover:bg-brand-bg rounded-full text-sm font-medium text-left" data-testid="ttb-menu">
                  🍽️ เมนูทั้งหมด
                </button>
                <button type="button" onClick={() => { setQuickOpen(false); openConversation(() => void handleBestSellers()) }} className="px-4 py-1.5 text-brand-accent border border-brand-border bg-white hover:bg-brand-bg rounded-full text-sm font-medium text-left" data-testid="ttb-bestsell">
                  🔥 ขายดีวันนี้
                </button>
                {customer && (
                  <button type="button" onClick={() => { setQuickOpen(false); openConversation(() => void handleFavorites()) }} className="px-4 py-1.5 text-brand-primary border border-brand-primary bg-brand-bg rounded-full text-sm font-medium text-left" data-testid="ttb-fav">
                    ❤️ ของโปรด
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* into the store + login + rider entry — Owner 2026-10-20: ปุ่มต้องเห็นชัดจากหน้าแรก
          (เดิม "เข้าสู่ร้าน" เป็นลิงก์ตัวหนังสือจาง และไม่มีปุ่มล็อกอิน/ปุ่มไรเดอร์เลย)
          ปุ่มไรเดอร์แสดงเฉพาะบัญชีที่เซิร์ฟเวอร์ยืนยันแล้ว (useRiderIdentity) */}
      <div className="px-6 pb-6 pt-2 flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={() => navigate('/shop')} className="btn btn-primary px-6 py-2.5 rounded-full text-sm font-medium shadow" data-testid="ttb-enter-store">
          🛍️ เข้าสู่ร้าน →
        </button>
        {!customer && (
          <button type="button" onClick={goLogin} className="btn btn-outline px-6 py-2.5 rounded-full text-sm font-medium" data-testid="ttb-login-landing">
            🔐 เข้าสู่ระบบ
          </button>
        )}
        {!!riderIdentity.driver && (
          <button type="button" onClick={() => navigate('/rider')} className="btn btn-outline px-6 py-2.5 rounded-full text-sm font-medium" data-testid="ttb-rider-entry">
            🛵 งานจัดส่งของฉัน (ไรเดอร์)
          </button>
        )}
      </div>
    </div>
  )

  // ---------------------------------------------------------------------------
  // Conversation
  // ---------------------------------------------------------------------------
  const conversationView = (
    <div className="flex flex-col h-full max-w-3xl mx-auto w-full overflow-hidden">
      {/* Header — back to landing + identity + cart */}
      <header className="flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-brand-bg to-white border-b border-brand-border shrink-0">
        <button
          type="button"
          onClick={goLanding}
          className="btn btn-outline btn-sm"
          aria-label="กลับไปหน้าแรกของ Talk to Bite"
          data-testid="ttb-back"
        >
          ←
        </button>
        <div className="flex-1" />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCycleTheme}
            className="w-11 h-11 rounded-full border border-brand-border text-brand-muted hover:text-brand-primary hover:bg-brand-bg transition-colors text-sm"
            aria-label={`เปลี่ยนธีม (ปัจจุบัน: ${THEME_LABELS[theme]})`}
            title={`ธีม: ${THEME_LABELS[theme]}`}
            data-testid="ttb-theme-toggle-2"
          >
            {theme === 'light' ? '☀️' : '🌙'}
          </button>
          <span className="text-xs font-semibold text-brand-primary bg-brand-bg rounded-full px-2 py-1" title="สินค้าในตะกร้า">
            🛒 {cartCount}
          </span>
          <button type="button" onClick={handleClose} className="btn btn-outline btn-sm" aria-label="ปิด Talk to Bite" data-testid="ttb-close-2">
            ✕
          </button>
        </div>
      </header>

      {/* Bite Hero Area — visual focal point; pose follows the live state */}
      <div className="flex items-center gap-4 px-4 py-4 shrink-0">
        <MascotBadge
          pose={bitePoseForState(biteState)}
          size="lg"
          alt="Bite"
          className="animate-float w-20 h-20 md:w-24 md:h-24"
          loading="eager"
        />
        <div className="min-w-0">
          <p className="font-display font-bold text-brand-accent text-lg">Bite</p>
          <p className="text-sm text-brand-muted leading-snug" data-testid="ttb-status-2">
            {chatStatusLabel(biteState)}
          </p>
          {listening && (
            <p className="text-xs text-brand-primary animate-pulse mt-0.5" data-testid="ttb-listening-status">● ● ● กำลังฟัง…</p>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3" role="log" aria-live="polite" aria-relevant="additions text">
        {messages.map((m) => {
          if (m.kind === 'text') {
            return (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-brand-primary text-white'
                      : 'bg-brand-bg border border-brand-border text-brand-text'
                  }`}
                >
                  {sanitizeForDisplay(m.content)}
                </div>
              </div>
            )
          }
          if (m.kind === 'products') {
            // Visual food response — Bite speaks (intro above) then PRESENTS the
            // food as a theater strip (LEVEL 2 cards + real-data reason chips),
            // not a generic chat transcript. Same canonical add path.
            return (
              <div key={m.id} className="space-y-2" data-testid="ttb-products">
                <p className="text-xs text-brand-muted">{sanitizeForDisplay(m.intro)}</p>
                <div className="theater-strip" role="list" aria-label="เมนูที่ Bite นำเสนอ">
                  {m.products.map((p) => (
                    <div key={p.id} role="listitem">
                      <RecommendationCard
                        product={p}
                        reason={recommendReason(p, {
                          favoriteCats,
                          cartCategoryIds: cartItems.map((i) => i.product.category_id).filter(Boolean),
                        })}
                        onAdd={addToCart}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )
          }
          if (m.kind === 'cta') {
            return (
              <div key={m.id} className="flex justify-start">
                <button type="button" onClick={() => navigate(m.to)} className="btn btn-primary btn-sm" data-testid="ttb-cta">
                  {m.label}
                </button>
              </div>
            )
          }
          return (
            <div key={m.id} className="card bg-brand-surface p-3 space-y-2">
              <p className="text-sm text-brand-text">{sanitizeForDisplay(m.intro)}</p>
              <ul className="space-y-1">
                {m.draft.map((d) => (
                  <li key={d.product.id} className="flex flex-col gap-0.5 text-sm">
                    <span className="flex items-center justify-between">
                      <span className="text-brand-text truncate">{d.quantity} × {d.product.name}</span>
                      <span className="text-brand-muted whitespace-nowrap">฿{Number(d.product.price) * d.quantity}</span>
                    </span>
                    {d.note && (
                      <span className="text-[11px] text-brand-accent truncate" data-testid="ttb-draft-note">· {d.note}</span>
                    )}
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between border-t border-brand-border pt-2">
                <span className="font-bold text-brand-accent">รวม (ราคาจริงปิดตอนจ่าย)</span>
                <span className="font-bold text-brand-primary">฿{m.total}</span>
              </div>
              {m.unavailable.length > 0 && (
                <p className="text-[11px] text-brand-primary">หมด/มีเฉพาะออเดอร์เก่า: {m.unavailable.map((u) => u.name).join(', ')}</p>
              )}
              <button
                type="button"
                disabled={m.applied}
                onClick={() => confirmDraft(m.draft)}
                className="btn btn-primary w-full"
                data-testid="ttb-confirm-draft"
              >
                {m.applied ? '✓ เพิ่มลงตะกร้าแล้ว' : `เพิ่มลงตะกร้า · ฿${m.total}`}
              </button>
            </div>
          )
        })}
        {typing && (
          <div className="flex justify-start">
            <div className="card bg-brand-bg border border-brand-border flex items-center gap-2 px-3 py-2">
              <span className="text-xs text-brand-muted">Bite กำลัง…</span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Quick actions — real interactions, not placeholder input */}
      <div className="flex gap-2 px-4 pb-2 overflow-x-auto no-scrollbar shrink-0">
        {[
          // R216 (Owner): ปุ่มขอพิกัด GPS ในหน้าแชทโดยตรง (ไม่ต้องพาไป /checkout ไม่ต้องมีตะกร้า)
          // R222 ข้อ 2 (Owner 2026-12-23 "ปุ่มแชร์ตำแหน่งกดแล้วหายไป"): เดิมซ่อนเมื่อมีพิกัด trusted →
          // ลูกค้ากดแล้วปุ่มหาย เปลี่ยนพิกัด/เช็คซ้ำไม่ได้เลย — ปุ่มอยู่ถาวรเสมอ (กดซ้ำ = ขอพิกัดใหม่ทับ)
          { label: '📍 แชร์ตำแหน่งปัจจุบันของฉัน', fn: handleShareGps, id: 'ttb-share-gps' },
          { label: '🔄 สั่งเหมือนเดิม', fn: () => void handleOrderAgain(), id: 'ttb-again' },
          { label: '🍊 ช่วยเลือกให้หน่อย', fn: () => void handleRecommend(), id: 'ttb-recommend' },
          { label: '🍽️ ดูเมนู', fn: () => void showMenu(), id: 'ttb-menu' },
          { label: '📦 เช็กออเดอร์', fn: () => void handleCheckOrders(), id: 'ttb-orders' },
          { label: '✅ สั่งตะกร้านี้', fn: () => void handleCreateOrderFromCart(), id: 'ttb-create-order' },
          { label: '🚫 ยกเลิกออเดอร์', fn: () => void handleCancelOrder(), id: 'ttb-cancel-order' },
          { label: '✏️ แก้ไขออเดอร์', fn: () => void handleModifyOrder(), id: 'ttb-modify-order' },
          ...(riderIdentity.driver ? [{ label: '🛵 งานส่งของฉัน', fn: () => navigate('/rider'), id: 'ttb-rider' }] : []),
          ...(customer ? [] : [{ label: '🔐 เข้าสู่ระบบ', fn: goLogin, id: 'ttb-login' }]),
        ].map((qa) => (
          <button
            key={qa.id}
            type="button"
            onClick={qa.fn}
            data-testid={qa.id}
            disabled={typing}
            className="px-3 py-1.5 bg-brand-bg text-brand-accent rounded-full text-xs whitespace-nowrap hover:bg-brand-primary-dark hover:text-white transition-colors disabled:opacity-50"
          >
            {qa.label}
          </button>
        ))}
      </div>

      {/* R243: ที่จำไว้เป็นดรอปดาวน์รวมหนังสือเบอร์ (POD ขึ้นก่อน) + ที่จำในเครื่อง — หลายที่ใต้เบอร์เดียว */}
      {(bookPlaces.length > 0 || savedPlaces.length > 0) && (
        <div className="px-4 pb-2 shrink-0" data-testid="ttb-saved-places">
          <SavedPlacesDropdown
            options={savedPlaceOptionsR243()}
            value={savedPick}
            onSelect={handleSelectSavedPlaceR243}
            testId="ttb-saved-places-select"
          />
          {savedPlaces.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
              {savedPlaces.map((pl) => (
                <span key={pl.id} className="flex items-center gap-1 text-xs shrink-0">
                  <span className="opacity-80">{pl.addressDetail ? pl.addressDetail.slice(0, 28) : `${pl.latitude.toFixed(3)},${pl.longitude.toFixed(3)}`}</span>
                  <button type="button" aria-label="ลบที่จำนี้" data-testid={`ttb-saved-place-del-${pl.id}`} className="shrink-0 opacity-60 hover:opacity-100 px-1" onClick={() => setSavedPlaces(removeSavedPlace(pl.id))}>✕</button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {/* Input + voice — R149: unified bar (ไมค์ + input + ส่ง อยู่ชุดเดียว ไม่ต้องสลับโหมด) */}
      <div className="border-t border-brand-border bg-white shrink-0">
        <div className="flex items-center gap-2 px-4 py-3">
          {micSupported && (
            <button
              type="button"
              onClick={toggleMic}
              className={`shrink-0 rounded-full h-11 w-11 flex items-center justify-center text-lg transition-colors ${
                listening
                  ? 'btn btn-primary shadow-lg'
                  : 'bg-brand-bg text-brand-accent border border-brand-border hover:bg-brand-primary-dark hover:text-white'
              }`}
              aria-label={listening ? 'หยุดฟัง' : 'พูดกับ Bite'}
              title={listening ? 'หยุดฟัง (ส่งทันที)' : 'พูดกับ Bite'}
              data-testid="ttb-mic"
            >
              {listening ? '●' : '🎙'}
            </button>
          )}
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder={listening ? 'กำลังฟัง... พูดได้เลย' : 'พิมพ์ข้อความ แล้วกดส่ง…'}
            disabled={typing}
            className="input flex-1"
            data-testid="ttb-input"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={!input.trim() || typing}
            className="btn btn-primary shrink-0"
            data-testid="ttb-send"
          >
            ส่ง
          </button>
          {ttsSupported && (
            <button
              type="button"
              onClick={toggleVoiceReply}
              className={voiceReply ? 'btn btn-primary shrink-0' : 'btn btn-outline shrink-0'}
              aria-label={voiceReply ? 'ปิดเสียงตอบ' : 'เปิดเสียงตอบ'}
              title={voiceReply ? 'ปิดเสียงตอบ' : 'เปิดเสียงตอบ'}
            >
              {voiceReply ? '🔊' : '🔇'}
            </button>
          )}
        </div>
        {listening && micSupported && (
          <p className="px-5 pb-3 -mt-1 text-xs text-brand-muted truncate" data-testid="ttb-listening-hint">
            {input || 'กำลังฟัง... พูดได้เลยครับ'}
          </p>
        )}
      </div>
    </div>
  )

  return (
    <div
      data-testid="talk-to-bite"
      role={fixed ? 'dialog' : undefined}
      aria-modal={fixed ? true : undefined}
      aria-label="Talk to Bite"
      className={fixed ? 'fixed inset-0 z-[96] overflow-hidden flex flex-col' : 'relative w-full'}
    >
      {/* Blurred restaurant backdrop — gradient ไล่ระดับตามภาพตั้งต้น
          หรือภาพที่แอดมินลงทะเบียนเป็น asset_key `ai.chat_background` */}
      <div className="ttb-backdrop" aria-hidden="true">
        <div
          className="ttb-backdrop__img"
          style={{ backgroundImage: `url("${bgUrl ?? defaultBackground(theme)}")` }}
        />
        <div className="ttb-backdrop__tint" />
      </div>
      <div className="relative z-10 flex-1 flex flex-col overflow-hidden">
        {realm === 'landing' ? landingView : conversationView}
      </div>
    </div>
  )
}
