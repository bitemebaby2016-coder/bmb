import { ReactNode, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Header } from './Header'
import { BottomNav } from './BottomNav'
import { Footer } from './Footer'
import { ToastContainer } from '../ui/ToastContainer'
import { OrderBuilderModal } from '../order/OrderBuilderModal'
import { OrderModeNoticeModal } from '../order/OrderModeNoticeModal'
import { BiteMascot } from '../ai/BiteMascot'
import { BackgroundLayer } from './BackgroundLayer'
import { AmbientMusicToggle } from '../audio/AmbientMusicToggle'
import { PushPermissionPrompt } from '../notification/PushPermissionPrompt'
import { useCartStore } from '@/store/cartStore'
// R214 (Owner): พื้นที่แสดงผลของไรเดอร์ไม่มีโฟลตติ้ง Talk to Bite — บัญชี role='rider'
// ไม่เห็นมาสคอตลอย/ปุ่มเปิดแชท AI ทุกหน้า (กติกาเดิม /admin* + /rider* ซ่อนอยู่แล้ว — R210)
import { useAuthStore } from '@/store/authStore'
import { referralCodeFromSearch } from '@/lib/referralClient'
import { affiliateCodeFromSearch, saveAffiliateClaimCode } from '@/lib/engagementClient'
import { normalizeCartParam, cartParamFingerprint, type CartDeepItemV2 } from '@/lib/cartDeepLink'
import { normalizeQrParam, resolveQrLanding, findQrExistingLine } from '@/lib/qrCartLink'
import { useOrderBuilderStore } from '@/store/orderBuilderStore'
import { showModeNotice } from '@/lib/orderNotice'
import { QrDuplicateConfirm } from '../cart/QrDuplicateConfirm'
import { decodeSocialContextParam, detectSocialSource, saveSocialHandoff, saveSocialHandoffContext } from '@/lib/socialHandoff'
import type { Product } from '@/types'
import { showToast } from '../ui/ToastContainer'

interface LayoutProps {
  children?: ReactNode
  hideBottomNav?: boolean
  /** Set to 'pre-order' on pre-order-heavy views to arm the Stage 3 micro-hook. */
  activeSection?: string
}

export function Layout({ children, hideBottomNav = false, activeSection = 'home' }: LayoutProps) {
  const [headerHidden, setHeaderHidden] = useState(false)
  // UXSWEEP P1-1: header เป็น sticky + ยุบด้วย negative margin ตามความสูงจริง (วัดด้วย ResizeObserver)
  // แทน translate เดิมที่ทิ้งแถบว่างค้างไว้ใน layout · lastY เก็บใน ref ไม่ใช่ state
  // (เดิม effect depend [lastScrollY] → ถอด/ต่อ scroll listener ทุกครั้งที่เลื่อน)
  const lastScrollRef = useRef(0)
  const headerWrapRef = useRef<HTMLDivElement>(null)
  const [headerH, setHeaderH] = useState(0)
  // R221 (Owner 2026-12-21 "บาร์ด้านบนกระพริบ — เห็นบาร์ซ้อน/หายสลับกันเอง ทุกหน้าทุกอุปกรณ์"):
  // ต้นเหตุจริง = วงวน toggle ของฟีเจอร์ hide-on-scroll: ยุบบาร์ (height 64→0) →
  // ความสูงเอกสาร/พื้นที่ main หายไป 64px → browser ปรับ scrollY/scrollTop เอง (clamp)
  // → เกิด scroll event ที่ y "ลดลง" → โค้ดเข้าใจว่าผู้ใช้เลื่อนขึ้น → เปิดบาร์ →
  // ผู้ใช้ยังเลื่อนลงอยู่ → ยุบอีก … วนไม่รู้จบ = บาร์กระพริบทั้งแถบ (เห็นชัดบนหน้าที่
  // เนื้อหาสูงใกล้ความสูงจอ เช่น หน้าแอดมิน — ภาพหน้าจอจับได้ทั้งสถานะบาร์หายและทับเนื้อหา)
  // → แก้ด้วย cooldown + deadzone: หลัง toggle ครั้งใด ให้เมิน "การตัดสินทิศทาง" จาก
  // scroll event ที่ layout ของเราเองจุดชนวน 350ms (ยัง sync lastScroll ตลอด —
  // ห้ามข้ามการอัพเดตค่า ไม่งั้นรอบถัดไปตัดสินผิด) + deadzone 2px กัน noise
  const headerHiddenRef = useRef(false)
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const el = headerWrapRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    // วัดความสูงของ Header ตัวใน (คงที่แม้ wrapper ยุบเป็น 0 แล้ว) — วัด wrapper ตรง ๆ
    // จะอ่านได้ 0 ตอนยุบแล้วเปิดไม่กลับ
    const measure = () => {
      const inner = el.firstElementChild as HTMLElement | null
      setHeaderH(inner?.offsetHeight || el.offsetHeight)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const location = useLocation()
  const navigate = useNavigate()
  // [QR-to-Cart] รายการรอยืนยันสแกนซ้ำ (Owner: ถามก่อน +qty ห้ามบวกเงียบ)
  const [qrDup, setQrDup] = useState<{ product: Product; qty: number; existingQty: number; customizations: Record<string, any>; mode: 'SAME_DAY' | 'PRE_ORDER'; recommended: Product[] } | null>(null)
  const qrRawRef = useRef<string | null>(null)
  const qrRunRef = useRef(0)
  // Single-nav discipline: admin area uses the AdminNav sidebar/drawer only —
  // the customer BottomNav must never render there (structural gate, not CSS).
  const isAdminArea = location.pathname.startsWith('/admin')
  const showBottomNav = !hideBottomNav && !isAdminArea
  // Mascot + chat bubble แสดงหลังเข้าร้าน — ซ่อนบนหน้า login/register
  const isLoginArea = location.pathname === '/login' || location.pathname === '/register'
  // UXSWEEP P1-2: ห้ามมาสคอตลอยทับพื้นที่ทำงานปฏิบัติการ — เดิมโชว์ทุกหน้านอกจากสองหน้า auth
  // ทำให้บับเบิ้ล/ปุ่มลอย (z-95) ทับ drawer แอดมิน (z-50) และปุ่มกดงานของไรเดอร์
  const isOpsArea = isAdminArea || location.pathname.startsWith('/rider')
  // R214 (Owner): บัญชีไรเดอร์ (role='rider') ไม่มีโฟลตติ้ง Talk to Bite ทุกหน้า —
  // ไรเดอร์ใช้แชตต่อออเดอร์ใน /rider เท่านั้น ไม่ใช่ลูกค้าที่ต้องการ AI เสิร์ฟ
  const isRiderRole = useAuthStore((s) => s.role) === 'rider'
  // R252 (Owner 2027-01-01 "ส่งไปหน้าที่มีป๊อบอัพอะไรไม่รู้เต็มไปหมด ให้มีแต่เฉพาะป๊อบอัพเตือนส่งออกอย่างเดียวพอ"):
  // หน้าแชท Talk to Bite = เหลือแค่แบนเนอร์เตือนออกแอพภายนอก (InAppBrowserBanner) ตัวเดียว
  // → ซ่อนมาสคอตลอย (แชตซ้อนแชต) + ป๊อปอัปขอเปิดแจ้งเตือน บนหน้านี้
  const isChatPage = location.pathname === '/talk-to-bite'

  // [G&R 154] Deep-link แชร์: `/?ref=CODE` → เก็บโค้ดแนะนำเพื่อนเข้าตะกร้า (ครั้งเดียว
  // ตอนเข้าหน้า) แล้ว strip พารามิเตอร์ออกจาก address bar — ใช้ได้ทุก path
  useEffect(() => {
    if (typeof window === 'undefined') return
    const code = referralCodeFromSearch(window.location.search)
    if (!code) return
    if (!useCartStore.getState().referralCode) {
      useCartStore.getState().setReferralCode(code)
      showToast('บันทึกโค้ดแนะนำเพื่อนแล้ว — ใช้ตอนสั่งซื้อเพื่อรับรางวัลคู่กัน', 'success')
    }
    try {
      const url = new URL(window.location.href)
      url.searchParams.delete('ref')
      window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    } catch { /* URL แปลก ๆ = ปล่อยตามเดิม */ }
  }, [])

  // [G&R 156] Deep-link ครีเอเตอร์: `/?aff=CODE` → เก็บลง sessionStorage รอ Checkout
  // ผูกกับออเดอร์ (affiliate_claim) — แล้ว strip พารามิเตอร์ออกจาก address bar
  useEffect(() => {
    if (typeof window === 'undefined') return
    const aff = affiliateCodeFromSearch(window.location.search)
    if (!aff) return
    saveAffiliateClaimCode(aff)
    try {
      const url = new URL(window.location.href)
      url.searchParams.delete('aff')
      window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    } catch { /* URL แปลก ๆ = ปล่อยตามเดิม */ }
  }, [])

  // [R27 · Owner 2026-10-30] Deep-link ตะกร้าจากโซเชียล: /shop?cart=<b64url>
  // → รอ persistence hydration ให้เสร็จ (กัน restore ทับ) → เติมรายการลงตะกร้า
  // → เปิดแผงตะกร้าให้เช็คเอาท์ต่อหรือเพิ่มเมนูเอง · strip พารามิเตอร์หลังเพิ่มสำเร็จ (กัน reload ซ้ำ)
  // R96 Fix (2026-11-12): localStorage fallback สำหรับ Facebook IAB — IAB strip ?cart= param เมื่อเปิด external browser
  // R102 (2026-11-24): IAB replaceState fail → ?cart= ค้าง → double-add → guard ด้วย sessionStorage key
  useEffect(() => {
    if (typeof window === 'undefined') return
    // R92 (Owner 2026-11-11): จับ `?s=` (บริบทต่อเนื่อง "ระบบเขียน" จากแชท FB/Messenger)
    // ก่อน strip ใด ๆ — decode fail = ไม่มีบริบท ไม่บล็อก flow ตะกร้า
    const socialCtx = decodeSocialContextParam(new URLSearchParams(window.location.search).get('s'))
    // R61 fix (§T-1): raw = "ค่า" ของ ?cart= — ถอดด้วยฟังก์ชัน decode ตรง ๆ
    // (เดิมส่งเข้า readCartParam ที่รอ query string เต็ม → ทำ decodeCartParam(null) ทุกครั้ง
    //  → ลิงก์ตะกร้าจากโซเชียลฟ้อง "ลิงก์ไม่สมบูรณ์" + ตะกร้าว่าง 100% · evidence e2e/tProdProbe_results_T-A4cart.json)
    // R101-fix (Owner 2026-11-15 A-4): normalizeCartParam = ถอด % มั่วที่ติดมาจาก
    // copy/paste ข้าม WebView→address bar ได้ด้วย (ค่าปกติไม่มี % = เหมือนเดิมเป๊ะ)
    const searchParams = new URLSearchParams(window.location.search)
    const norm = normalizeCartParam(searchParams.get('cart'))

    // R216fix (e2e live 2026-12-20): ลิงก์ ?s= แบบไม่มี ?cart= (เช่น ลิงก์เช็กระยะ
    // /check-delivery?s=<token>) — เดิม socialCtx ถูกใช้เฉพาะในกิ่ง cart → token F-B3
    // ไม่ถูกจับลง handoff → หน้าเช็กระยะอ่าน readSocialHandoff()?.h ไม่เจอ = ยิง
    // social-location-confirm ไม่ได้ · จับเก็บแยกต่างหาก + strip ?s= ทันที (ใช้ครั้งเดียว)
    if (socialCtx && !searchParams.has('cart')) {
      saveSocialHandoffContext(socialCtx.src, socialCtx.summary, socialCtx.h)
      try {
        const url = new URL(window.location.href)
        url.searchParams.delete('s')
        window.history.replaceState(null, '', url.pathname + url.search + url.hash)
      } catch { /* IAB strip fail = ปล่อย URL ตามเดิม */ }
    }
    if (!norm) {
      // R43 B6 (Owner 2026-10-31): decode-fail เคย return เงียบ → ลูกค้าเห็นตะกร้าว่าง
      // ไม่ทราบสาเหตุ (ภาพ 7-8) → ห้ามเงียบ ต้องบอกสาเหตุ + ทางออกเสมอ
      if (searchParams.has('cart')) {
        showToast('ลิงก์รายการในแชทไม่สมบูรณ์หรือเสียหาย — เปิดรายการให้ไม่ได้ เลือกเมนูใหม่ที่หน้าร้านได้เลย', 'warning')
      }
      return
    }
    const raw = norm.raw
    const items = norm.items

    // R102: Guard กัน double-process เดียวกับ ?cart= นี้ — key จาก fingerprint เต็ม payload
    // (ห้าม prefix slice: b64url ของ JSON ต่างกันแต่ prefix เดียวกัน = key เดิม → บล็อกลิงก์ใหม่ผิด)
    const processedKey = 'bmb:cart-processed-' + cartParamFingerprint(raw)
    let alreadyProcessed = false
    try { alreadyProcessed = sessionStorage.getItem(processedKey) === '1' } catch { /* storage ถูกบล็อก = ไม่มี guard */ }
    if (alreadyProcessed) {
      return // เคย process แล้ว ข้ามทั้งหมด
    }

    // R96 Fix → R100d (Owner 2026-11-14 "copy ไป Chrome แล้วไม่มีสินค้า"): เดิมเก็บ sessionStorage
    // แต่ไม่มีจุดอ่านเลย + sessionStorage ข้ามแอป (FB IAB ↔ Chrome) ไม่แชร์กัน = ของตาย
    // → เก็บ localStorage (อยู่ข้าม reload ในแอป/เครื่องเดียวกัน) และมีจุดอ่านจริงที่ effect ถัดไป
    const CART_STORAGE_KEY = 'bmb:cart-from-link'
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ items, at: Date.now() }))
    } catch { /* ignore */ }
    // R91 (Owner 2026-11-11): บันทึบริบท "มาจาก Facebook/Messenger" ต่อให้ Bite AI บนเว็บ
    // (ลิงก์ ?cart= ถูกสร้างเฉพาะโดย AI บนแพลตฟอร์ม Meta → referrer เว้นว่างใน WebView ก็รู้ที่มา
    //  ผสม UA: Messenger in-app มี token FB_IAB/MESSENGER ซึ่งแยกจากแอป Facebook ธรรมดา)
    const hints = `${typeof document !== 'undefined' ? document.referrer : ''} ${typeof navigator !== 'undefined' ? navigator.userAgent : ''}`
    const socialSrc = detectSocialSource(hints)
    saveSocialHandoff(socialSrc === 'other' ? 'facebook' : socialSrc, items, socialCtx?.summary, undefined, undefined, undefined, socialCtx?.h)
    let cancelled = false
    let addedTotal = 0
    let toasted = false // กัน toast ซ้ำตอน retry
    const runAdd = async (isRetry: boolean) => {
      try {
        const t0 = Date.now()
        while (!useCartStore.getState().isHydrated && Date.now() - t0 < 4000) {
          await new Promise((r) => setTimeout(r, 100))
        }
        const { getProducts } = await import('@/lib/bmbAdminApi_products')
        const catalog = await getProducts()
        const byId = new Map(catalog.map((p) => [p.id, p]))
        let missing = 0
        // R104: resolve ก่อนแตะตะกร้า — ถ้ารายการในลิงก์ไม่เหลืออะไรใช้ได้เลย ห้ามทำลายตะกร้าเดิม
        const resolvable: Array<{ p: Product; it: (typeof items)[number] }> = []
        for (const it of items) {
          const p = byId.get(it.id)
          if (!p || (p as { is_available?: boolean }).is_available === false) { missing++; continue }
          resolvable.push({ p, it })
        }
        if (resolvable.length === 0) {
          if (!cancelled && missing > 0 && !toasted) {
            toasted = true
            showToast('รายการจากลิงก์หาไม่เจอในเมนูปัจจุบัน — เลือกเมนูใหม่ได้ที่หน้าร้าน', 'warning')
          }
          return
        }
        // R104 (2026-11-24 live "กดลิงก์ AI หลายครั้ง ตะกร้าโตขึ้นเรื่อย ๆ +6 ชิ้น × ฿79"):
        // เปลี่ยนความหมายลิงก์ ?cart= จาก "เติม" เป็น "ตั้งตะกร้าตามลิงก์" — AI สัญญาว่า
        // "ใส่ตะกร้าให้แล้ว กดลิงก์เพื่อดูตะกร้า" → เปิดต้องเห็นตะกร้าตามสรุปเสมอ
        // เดิม addItem บวกทับรายการเดิม (cartStore merge เมนูเดิม+ตัวเลือกเดิม) →
        // คลิกลิงก์จากหลาย reply (payload คนละ fingerprint) = กองซ้ำไม่รู้จบ
        // · guard R102 ยังคงกันลิงก์เดิมซ้ำ → กดลิงก์เดิมซ้ำ = ไม่แตะตะกร้า
        //   (ของที่ลูกค้าเพิ่มเองหลังจากลิงก์นั้นไม่หาย)
        useCartStore.getState().clearCart()
        let added = 0
        for (const { p, it } of resolvable) {
          // Phase 1: ใช้ v2 mods + lm (ถ้ามี) แทน hardcode {}/'SAME_DAY'
          const mods = (it as CartDeepItemV2).mods
          const lm = (it as CartDeepItemV2).lm
          const res = useCartStore.getState().addItem(
            p,
            it.q,
            mods ?? {},
            lm === 1 ? 'PRE_ORDER' : 'SAME_DAY',
          )
          if (res === 'added') added++
        }
        if (cancelled) return
        if (added > 0) {
          addedTotal += added
          // R102: mark processed ก่อน strip URL (กัน race กับ replaceState fail)
          try { sessionStorage.setItem(processedKey, '1') } catch { /* storage ถูกบล็อก */ }
          showToast('เปิดรายการที่สรุปไว้ให้แล้ว 🛒 ' + added + ' รายการ — เช็คเอาท์หรือเพิ่มเมนูต่อได้เลย', 'success')
          useCartStore.getState().setCheckoutOpen(true)
          // §T-A: strip ?cart= param AFTER successful cart restoration
          // so that the copied link from InAppBrowserBanner still has the cart param
          // R92: strip ?s= ด้วย — บริบทใช้ครั้งเดียวตอนเข้า (จับไว้ใน handoff แล้ว)
          try {
            const url = new URL(window.location.href)
            url.searchParams.delete('cart')
            url.searchParams.delete('s')
            window.history.replaceState(null, '', url.pathname + url.search + url.hash)
          } catch {
            // R102: replaceState fail (IAB) → flag ยังคงอยู่ใน sessionStorage กัน double-add
            /* URL แปลก ๆ = ปล่อยตามเดิม */
          }
          // Phase 1: เคลียร์ bmb:cart-resume หลัง restore สำเร็จ (กันสแนปชอตเก่า)
          try { localStorage.removeItem('bmb:cart-resume') } catch {}
        } else if (!toasted) {
          toasted = true
          showToast('รายการจากลิงก์ใช้ไม่ได้ชั่วขณะ — เลือกเมนูใหม่ได้ที่หน้าร้าน', 'warning')
        }
      } catch {
        if (!cancelled && !toasted) {
          toasted = true
          showToast('เปิดรายการจากลิงก์ไม่สำเร็จ — สั่งใหม่ได้ที่หน้าร้าน', 'warning')
        }
      }
    }
    void runAdd(false)
    // R57 (Owner 2026-11-02): เคส FB in-app เปิดหน้าก่อน hydration/catalog ทัน = ตะกร้าว่าง
    // → ลองซ้ำ 1 ครั้งหลัง 700ms ถ้ายังไม่มีรายการไหนถูกเพิ่ม (มีแล้ว = ไม่ทับของเดิม)
    // §T-A Attempt 1 (Owner 2026-11-09: "?cart= ยังไม่มีสินค้าใส่ตะกร้า"): in-app cold-start ช้ากว่า 700ms
    // → เพิ่มชั้นซ้ำที่ 2.5s (จำกัด 2 ครั้ง — ถ้ายังว่างแสดงว่าต้นทางไม่ได้ส่ง ?cart= มา ดู toast แจ้ง)
    const cartRetryTimer = setTimeout(() => {
      if (!cancelled && addedTotal === 0) void runAdd(true)
    }, 700)
    const cartRetryTimer2 = setTimeout(() => {
      if (!cancelled && addedTotal === 0) void runAdd(true)
    }, 2500)
    return () => { cancelled = true; clearTimeout(cartRetryTimer); clearTimeout(cartRetryTimer2) }
  }, [])

  // R100d (Owner 2026-11-14 "คัดลอกลิงก์ไปวางใน Chrome แล้วไม่มีสินค้าในตะกร้า"):
  // จุดอ่าน snapshot สำรองจริง ๆ — เคสที่ลิงก์คัดลอกไปไม่มี ?cart= (จุดจับแบนเนอร์พลาด
  // ณ  mount แรก เช่น FB redirect หน้าแรก) เดิม = เปิด /shop เปล่าเงียบ ๆ หายไปเลย
  // → ถ้าเปิดหน้าโดยไม่มี ?cart= และไม่มี ?s= · localStorage มี snapshot ที่ลิงก์ตะกร้า
  //   เคยมาถึงเครื่องนี้แล้ว (อายุ < 30 นาที · ตะกร้าว่าง) → เติมจาก snapshot + แจ้งเหตุผล
  // · one-shot: เติมแล้วลบ snapshot ทันที (กันเติมซ้ำทุกครั้งที่เปิดหน้าร้าน)
  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const sp = new URLSearchParams(window.location.search)
      if (sp.get('cart') || sp.get('s')) return // ลิงก์เต็มอยู่แล้ว = effect ตะกร้าหลักรับผิดชอบ
      const CART_STORAGE_KEY = 'bmb:cart-from-link'
      const snap = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || 'null') as
        { items?: Array<{ id: string; q: number; mods?: Record<string, any>; lm?: 0 | 1 }>; at?: number } | null
      if (!snap || !Array.isArray(snap.items) || snap.items.length === 0) return
      if (typeof snap.at !== 'number' || Date.now() - snap.at > 30 * 60_000) {
        localStorage.removeItem(CART_STORAGE_KEY) // เก่าเกิน 30 นาที = ลบทิ้ง ไม่กินพื้นที่
        return
      }
      if (useCartStore.getState().items.length > 0) return // ตะกร้ามีของ = ห้ามทับ
      const items = snap.items.filter((i) => i && typeof i.id === 'string' && i.id.length > 0)
      if (items.length === 0) return
      localStorage.removeItem(CART_STORAGE_KEY) // one-shot
      void (async () => {
        try {
          const { getProducts } = await import('@/lib/bmbAdminApi_products')
          const catalog = await getProducts()
          const byId = new Map(catalog.map((p) => [p.id, p]))
          let added = 0
          for (const it of items) {
            const p = byId.get(it.id)
            if (!p || (p as { is_available?: boolean }).is_available === false) continue
            // Phase 1: ใช้ v2 mods + lm (ถ้ามี) แทน hardcode {}/'SAME_DAY'
            const mods = (it as CartDeepItemV2).mods
            const lm = (it as CartDeepItemV2).lm
            const res = useCartStore.getState().addItem(
              p,
              Math.max(1, Math.trunc(Number(it.q)) || 1),
              mods ?? {},
              lm === 1 ? 'PRE_ORDER' : 'SAME_DAY',
            )
            if (res === 'added') added++
          }
          if (added > 0) {
            showToast('เติมรายการจากลิงก์ที่เปิดครั้งก่อน 🛒 ' + added + ' รายการ — เช็คเอาท์หรือเพิ่มเมนูต่อได้เลย', 'success')
            useCartStore.getState().setCheckoutOpen(true)
          }
        } catch { /* snapshot fail = ปล่อยเงียบ (ไม่มีของให้เติมจริง) */ }
      })()
    } catch { /* ignore */ }
  }, [])

  // [QR-to-Cart · Owner-approved 2026-12-12] Product QR landing (?add=<b64 {v:1,id}>) —
  // ADDITIVE แยกจาก ?cart= เดิมโดยสิ้นเชิง: เพิ่มรายการเดียวลงตะกร้าเดิมผ่าน addItem()
  // ห้าม clearCart และห้ามแก้พฤติกรรม effect ?cart= ด้านบน · strip param ทันทีที่ถอดได้
  // (กัน reload/back-forward เพิ่มซ้ำ) + ref guard กัน effect รันซ้ำใน mount เดียวกัน ·
  // เมนูมีแอดออน → เปิด OrderBuilderModal ตัวเดิม ยืนยันตัวเลือกแล้วจึงลงตะกร้า ·
  // บรรทัดเดียวกันมีในตะกร้าแล้ว → ถามยืนยันก่อน +qty (QrDuplicateConfirm)
  useEffect(() => {
    if (typeof window === 'undefined') return
    // StrictMode double-effect (dev): run แรกอาจถูก cancel หลัง strip param ไปแล้ว —
    // เก็บ raw ไว้ใน ref + generation counter กัน run เก่าทำงานซ้ำ (mount ใหม่ใช้ raw จาก ref)
    // reload จริง = ref หาย + URL ไม่มี param แล้ว → ไม่ process ซ้ำ ✓ / สแกนใหม่ = โหลดหน้าใหม่ ✓
    const runId = ++qrRunRef.current
    const isCurrent = () => qrRunRef.current === runId
    let rawAdd: string | null
    if (qrRawRef.current !== null) {
      rawAdd = qrRawRef.current
    } else {
      const sp = new URLSearchParams(window.location.search)
      if (!sp.has('add')) return
      rawAdd = sp.get('add')
      qrRawRef.current = rawAdd
      try {
        const url = new URL(window.location.href)
        url.searchParams.delete('add')
        window.history.replaceState(null, '', url.pathname + url.search + url.hash)
      } catch { /* strip fail = duplicate-confirm รับช่วงต่อ */ }
    }
    const productId = normalizeQrParam(rawAdd)
    if (!productId) {
      showToast('QR ไม่ถูกต้องหรือเสียหาย — เปิดรายการให้ไม่ได้ เลือกเมนูใหม่ที่หน้าร้านได้เลย', 'warning')
      return
    }
    void (async () => {
      try {
        const t0 = Date.now()
        while (!useCartStore.getState().isHydrated && Date.now() - t0 < 4000 && isCurrent()) {
          await new Promise((r) => setTimeout(r, 100))
        }
        const { getProducts } = await import('@/lib/bmbAdminApi_products')
        const catalog = await getProducts()
        if (!isCurrent()) return
        const product = catalog.find((p) => p.id === productId)
        const action = resolveQrLanding(product, useCartStore.getState().items)
        if (action.kind === 'unavailable' || !product) {
          if (isCurrent()) showToast('เมนูจาก QR นี้ใช้ไม่ได้แล้ว (หมด/ถูกถอดออกจากเมนู) — เลือกเมนูใหม่ที่หน้าร้านได้เลย', 'warning')
          return
        }
        if (action.kind === 'confirm-duplicate') {
          setQrDup({ product, qty: 1, existingQty: action.existingQty, customizations: {}, mode: action.mode, recommended: [] })
          return
        }
        if (action.kind === 'open-builder') {
          await showModeNotice(action.mode)
          if (!isCurrent()) return
          useOrderBuilderStore.getState().openBuilder(product, catalog, (result) => {
            const customizations: Record<string, any> = {}
            if (result.addOns.length > 0) {
              customizations['addOns'] = result.addOns.map((a) => ({
                addonId: a.addonId,
                addonName: a.addonName,
                selections: a.selections,
                note: a.note ?? '',
              }))
            }
            if (result.notice && result.notice.trim()) customizations['notice'] = result.notice.trim()
            const existing = findQrExistingLine(useCartStore.getState().items, result.product.id, action.mode, customizations)
            if (existing) {
              setQrDup({ product: result.product, qty: result.quantity, existingQty: existing.quantity, customizations, mode: action.mode, recommended: result.recommended })
              return
            }
            doQrAdd(result.product, result.quantity, customizations, action.mode, result.recommended)
          })
          return
        }
        doQrAdd(product, 1, {}, action.mode)
      } catch {
        if (isCurrent()) showToast('เปิดรายการจาก QR ไม่สำเร็จ — สั่งใหม่ได้ที่หน้าร้าน', 'warning')
      }
    })()
    return () => { if (qrRunRef.current === runId) qrRunRef.current++ }
  }, [])

  /** ลงตะกร้าแบบ additive สำหรับ QR เท่านั้น (ห้ามเรียกจาก flow ?cart=) */
  function doQrAdd(product: Product, qty: number, customizations: Record<string, any>, mode: 'SAME_DAY' | 'PRE_ORDER', recommended: Product[] = []) {
    const res = useCartStore.getState().addItem(product, qty, customizations, mode)
    if (res !== 'added') {
      showToast(res === 'context_blocked' ? 'ตะกร้าปัจจุบันเป็นของร้าน/สาขาอื่น — ล้างตะกร้าเดิมก่อนสแกน QR ใหม่' : 'เพิ่มรายการจาก QR ไม่สำเร็จ — เลือกเมนูใหม่ที่หน้าร้านได้เลย', 'warning')
      return
    }
    for (const rec of recommended) useCartStore.getState().addItem(rec, 1, {}, mode)
    showToast(`เพิ่ม ${product.name} ลงตะกร้าแล้ว 🛒 — ${mode === 'PRE_ORDER' ? 'จองล่วงหน้า' : 'ส่งวันนี้'}`, 'success')
    useCartStore.getState().setCheckoutOpen(true)
    navigate('/cart')
  }

  const confirmQrDuplicate = () => {
    if (!qrDup) return
    const pending = qrDup
    setQrDup(null)
    doQrAdd(pending.product, pending.qty, pending.customizations, pending.mode, pending.recommended)
  }
  const cancelQrDuplicate = () => {
    setQrDup(null)
    showToast('ยกเลิกการเพิ่มรายการจาก QR แล้ว — ตะกร้าไม่เปลี่ยนแปลง', 'info')
  }

  // Header hide-on-scroll — UXSWEEP P1-1: ตัวเลื่อนจริงคือ window (Layout ไม่มี
  // definite-height ancestor ให้ <main> overflow-y-auto เลื่อนได้จริง · เดิม listener
  // ผูกแค่ <main> ซึ่ง scrollTop ไม่เคยขยับ ฟีเจอร์นี้จึงไม่ทำงานมาตลอด) → ฟังทั้ง window
  // และ <main> (เผื่อโมเดล definite-height ในอนาคต) ใช้ค่า max ของทั้งคู่
  useEffect(() => {
    const el = mainRef.current
    let ticking = false
    let settleUntil = 0 // R221: cooldown หลัง toggle — scroll event แรกหลังยุบ/ขยาย = ของ layout เอง ห้ามใช้ตัดสินทิศทาง

    const handleScroll = () => {
      if (ticking) return
      ticking = true
      window.requestAnimationFrame(() => {
        ticking = false
        const y = Math.max(el?.scrollTop ?? 0, typeof window !== 'undefined' ? window.scrollY : 0)
        const threshold = 100
        const now = Date.now()
        if (now < settleUntil) {
          // R221: ช่วง layout ยังขยับจากการยุบ/ขยายบาร์ — sync ค่าล่าสุดแล้วเมินตัดสินทิศทาง
          // (sync ตลอดสำคัญ: ค่า y ที่ browser clamp แล้วคือ baseline จริงของรอบถัดไป)
          lastScrollRef.current = y
          return
        }
        // Hide header when scrolling down past threshold; show again on scroll up
        // (R221: deadzone 2px — ขยับน้อยกว่านี้ไม่นับว่าเปลี่ยนทิศ กัน jitter ของ trackpad/max())
        if (y > lastScrollRef.current + 2 && y > threshold) {
          if (!headerHiddenRef.current) {
            headerHiddenRef.current = true
            setHeaderHidden(true)
            settleUntil = now + 350
          }
        } else if (y < lastScrollRef.current - 2) {
          if (headerHiddenRef.current) {
            headerHiddenRef.current = false
            setHeaderHidden(false)
            settleUntil = now + 350
          }
        }
        lastScrollRef.current = y
      })
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    el?.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
      el?.removeEventListener('scroll', handleScroll)
    }
  }, [])

  // R12 (Owner 2026-10-27): ทุกหน้าขึ้นจากด้านบนเส เว้นแต่ติดเงื่อนไข deep-link —
  // `#hash` ที่มี element จริงบนหน้า = ลิ้งไป section นั้น (ความลึกใช้ได้จริง) ·
  // ไม่มี/หาไม่เจอ = ขึ้นบน (<main> + window fallback) · fire ทุกครั้งเมื่อ
  // pathname/search/hash เปลี่ยน (จิ้มลิงก์ URL เดิมเป๊ะ = Header/BottomNav/Footer scroll เอง)
  // (jsdom ไม่ implement Element.scrollTo/scrollIntoView — guard + fallback ให้ test render ได้)
  useEffect(() => {
    const hashId = location.hash && location.hash.length > 1 ? location.hash.slice(1) : ''
    const target = hashId && typeof document !== 'undefined' ? document.getElementById(hashId) : null
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    const el = mainRef.current
    if (el) {
      if (typeof el.scrollTo === 'function') el.scrollTo({ top: 0 })
      else el.scrollTop = 0
    }
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo({ top: 0 })
  }, [location.pathname, location.search, location.hash])

  return (
    <div className="flex flex-col min-h-screen">
      {/* Site background layer — Stage C: z-0 fixed, pointer-events none,
          content/overlays below stay above it via the relative z-10 wrapper */}
      <BackgroundLayer />
      {/* UXSWEEP P1-1: nav-visible ต้องติดเมื่อ BottomNav แสดง (เดิมกลับด้าน: ติดตอนไม่มี BottomNav
          ทำให้ padding ท้าย Footer ไม่เคยทำงานบนหน้า public และบรรทัดลิขสิทธิ์จมหายหลัง BottomNav) */}
      <div className={`relative z-10 flex flex-col flex-1 min-h-0${showBottomNav ? ' nav-visible' : ''}`}>
        {/* Header: sticky ปักบนจอ + ยุบเมื่อเลื่อนลงด้วยการยุบความสูง wrapper เป็น 0
            (พิสูจน์ runtime: negative margin บน sticky ถูก sticky constraint ดึงกลับขอบบนเสมอ
            และ translate เดิมทิ้งแถบว่างค้างใน layout — ยุบ height + overflow-hidden คือทางที่ทำงานจริง) */}
        <div ref={headerWrapRef} className="sticky top-0 z-50 overflow-hidden transition-[height] duration-300" style={{ height: headerHidden && headerH > 0 ? 0 : undefined }}>
          <Header />
        </div>

        {/* Main content — window เป็นตัวเลื่อนจริงวันนี้ (ดู scrollTo.ts)
            D02 clearance อยู่ท้าย Footer ผ่านกฎ .nav-visible > footer (index.css)
            = measured BottomNav + StickyCartBar heights (--bmb-bottom-nav-h / --bmb-sticky-h) */}
        <main ref={mainRef} className="flex-1 min-h-0 overflow-y-auto main-scroll">
          {children}
        </main>

        {/* Footer - always visible at bottom */}
        <Footer />

        {showBottomNav && <BottomNav />}
        <ToastContainer />
        {!isChatPage && <PushPermissionPrompt />}
        <OrderBuilderModal />
        {qrDup && (
          <QrDuplicateConfirm
            productName={qrDup.product.name}
            existingQty={qrDup.existingQty}
            addQty={qrDup.qty}
            onConfirm={confirmQrDuplicate}
            onCancel={cancelQrDuplicate}
          />
        )}
        <OrderModeNoticeModal />
        {/* Decorative + floating AI mascot (pointer-events guarded) — ไม่โชว์บนหน้า login/register/พื้นที่ปฏิบัติการ (admin/rider)/บัญชีไรเดอร์ (R214) */}
        {!isLoginArea && !isOpsArea && !isRiderRole && !isChatPage && <BiteMascot activeSection={activeSection} />}
      </div>
    </div>
  )
}