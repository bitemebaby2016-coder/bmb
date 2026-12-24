// ============================================
// Bite Me Baby — Bite AI Store (4-Stage Mascot Service)
// ============================================
// Stage manager:
//   ambient           — idle floating mascot + looping CSS bubble
//   personalization   — upsell pushed when cart is below the free-shipping margin
//   microhook         — scroll-stall engagement on the pre-order grid
//   fullchat          — mascot grows into a full-screen contextual chat
// Frontend/AI prompt layer may ONLY emit `EXECUTE_ADD_TO_CART`; stock balancing
// and financial layers are off-limits to the chat bot (security boundary).

import { create } from 'zustand'
import type { BiteState } from '@/lib/talkToBite'

export type BiteStage = 'ambient' | 'personalization' | 'microhook' | 'fullchat'

export type BiteAction = 'EXECUTE_ADD_TO_CART' | 'NONE'

export interface UpsellInfo {
  remaining: number
  message: string
  /** R199: เมนูจริงจากแคตตาล็อกที่ไบ๊เชียร์ (ไม่มีสินค้าแนะนำได้ = ไม่มีฟิลด์นี้ — ห้ามคิดชื่อเมนูเองเด็ดขาด) */
  suggestion?: FreeShippingSuggestion | null
}

/** R199: เมนูจริงที่ไบ๊เชียร์ดันยอดให้ถึงเกณฑ์ส่งฟรี (จากแคตตาล็อกเท่านั้น) */
export interface FreeShippingSuggestion {
  id: string
  name: string
  price: number
}

interface SuggestionCandidate {
  id: string
  name: string
  price?: number | null
  promo_price?: number | null
  is_available?: boolean | null
  archived?: boolean | null
}

function effectivePrice(p: SuggestionCandidate): number {
  const promo = Number(p.promo_price)
  if (Number.isFinite(promo) && promo > 0) return promo
  const base = Number(p.price)
  return Number.isFinite(base) ? base : 0
}

/**
 * R199 (Owner 2026-12-11): เลือกเมนูจริงจากแคตตาล็อกมาเชียร์ให้ถึงเกณฑ์ส่งฟรี — ห้ามคิดเอง
 * กติกา: ขายอยู่ (is_available, ไม่ archived) · ยังไม่อยู่ในตะกร้า · ราคา > 0 ·
 * ลำดับ: ชิ้นที่ราคาถูกที่สุดที่ปิดยอดขาดได้ในชิ้นเดียว (price >= remaining) ก่อน ·
 * ไม่มีชิ้นเดียวปิดได้ → ชิ้นราคาสูงสุด (ดันยอดเข้าใกล้เกณฑ์ที่สุด) · ไม่มีผู้สมัครเลย = null
 */
export function pickFreeShippingSuggestion(
  products: ReadonlyArray<SuggestionCandidate>,
  cartIds: ReadonlySet<string>,
  remaining: number,
): FreeShippingSuggestion | null {
  const cands = (products || [])
    .filter((p) => p && p.id && !cartIds.has(p.id) && p.is_available !== false && !p.archived)
    .map((p) => ({ id: p.id, name: p.name, price: effectivePrice(p) }))
    .filter((p) => p.price > 0 && p.name.trim().length > 0)
  if (cands.length === 0) return null
  const closes = cands.filter((p) => p.price >= remaining).sort((a, b) => a.price - b.price)
  if (closes.length > 0) return closes[0]
  return [...cands].sort((a, b) => b.price - a.price)[0]
}

function fmtBaht(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2)
}

interface BiteAIStore {
  stage: BiteStage
  greetingPlayed: boolean
  /** Looping ambient bubble text (CSS animate-bounce). */
  bubble: string | null
  upsell: UpsellInfo | null
  chatOpen: boolean
  fullContext: string
  /**
   * Talk-to-Bite fine-grained state (unified across Homepage / Floating Bite /
   * Conversation). Drives the mascot pose + header status label. This is a
   * *view* state only — no business authority.
   */
  biteState: BiteState

  /** Fire on the user's first click/interaction (enables Web Audio greeting). */
  firstInteraction: () => void
  /** Stage 2 — compute an upsell prompt when cartTotal > 0 AND cartTotal < freeShippingThreshold.
   *  R199: suggestion = เมนูจริงจากแคตตาล็อกที่ไบ๊เชียร์ (pickFreeShippingSuggestion) — ไม่มี = ข้อความบอกยอดขาดอย่างเดียว */
  evaluateUpsell: (cartTotal: number, freeShippingThreshold: number, suggestion?: FreeShippingSuggestion | null, opts?: { customerKm?: number | null; tiers?: ReadonlyArray<{ threshold: number; maxDistanceKm: number }> }) => void
  /** Stage 3 — micro-hook fired when the user stalls on the pre-order grid. */
  triggerMicroHook: (quotaLabel: string) => void
  /** Stage 4 — open full-screen chat with a piped UI-context prompt. */
  openChat: (context: string) => void
  closeChat: () => void
  setBubble: (bubble: string | null) => void
  /** Set the unified Talk-to-Bite view state (visual only). */
  setBiteState: (state: BiteState) => void
  /** Reset to a clean IDLE state (no greeting/overflow). */
  resetBite: () => void
  /** The ONLY transactional hook the AI layer may emit. */
  emitAction: () => BiteAction
}

export const useBiteAIStore = create<BiteAIStore>((set) => ({
  stage: 'ambient',
  greetingPlayed: false,
  bubble: 'สวัสดีครับ Biteอยู่นี่แล้ว 🍊 มีอะไรให้ช่วยไหมครับ',
  upsell: null,
  chatOpen: false,
  fullContext: '',
  biteState: 'IDLE',

  firstInteraction: () =>
    set((state) => (state.greetingPlayed ? state : { greetingPlayed: true })),

  evaluateUpsell: (cartTotal, freeShippingThreshold, suggestion, opts) => {
    // R222: 2 ชั้น — เชียร์เฉพาะชั้นที่ระยะลูกค้าเข้าถึงได้ (customerKm + tiers ส่งมา)
    // ไม่ส่ง opts = พฤติกรรมเดิม (เกณฑ์เดียว) · ส่ง opts = ใช้เกณฑ์ถัดไปที่ระยะนี้แตะต้องได้
    const tiers = opts?.tiers
    const km = opts?.customerKm
    let effectiveThreshold = freeShippingThreshold
    if (tiers && tiers.length > 0 && typeof km === 'number' && Number.isFinite(km)) {
      const reachable = tiers.filter((t) => km <= t.maxDistanceKm).sort((a, b) => a.threshold - b.threshold)
      const next = reachable.find((t) => cartTotal < t.threshold)
      effectiveThreshold = next ? next.threshold : freeShippingThreshold
      if (!next && reachable.length > 0) effectiveThreshold = reachable[reachable.length - 1].threshold
    }
    // Only show upsell when customer has items in cart
    if (cartTotal > 0) {
      if (cartTotal < effectiveThreshold) {
        const remaining = effectiveThreshold - cartTotal
        // R199: เชียร์เมนูจริงจากแคตตาล็อกเท่านั้น (ห้ามคิดชื่อเมนูเอง)
        // Owner 2026-12-14: bubble พูดเรื่องส่งฟรีเฉพาะเมื่อเมนูที่เชียร์ปิดยอดได้จริง
        // (ราคา >= ยอดขาด) — ถ้าไม่ปิดยอดหรือไม่มีเมนูเชียร์ ให้ bubble เงียบ (null)
        // เพราะแถบตะกร้า (FloatingCart) บอกยอดขาดอยู่แล้ว ไม่พูดซ้ำและไม่สัญญาเกินจริง
        if (suggestion && suggestion.price >= remaining) {
          const message = `เพิ่ม ${suggestion.name} ฿${fmtBaht(suggestion.price)} ก็ส่งฟรีเลยครับ 🍊`
          set({
            stage: 'personalization',
            upsell: {
              remaining,
              message,
              suggestion,
            },
            bubble: message,
          })
        } else {
          set({
            stage: 'personalization',
            upsell: {
              remaining,
              message: '',
              suggestion: suggestion ?? null,
            },
            bubble: null,
          })
        }
      } else {
        // Cart meets or exceeds free shipping threshold
        set({
          stage: 'personalization',
          upsell: { remaining: 0, message: 'ได้สิทธิ์ส่งฟรีแล้วครับ! 🎉' },
          bubble: 'ได้สิทธิ์ส่งฟรีแล้วครับ! 🎉',
        })
      }
    } else {
      // Cart is empty - no upsell
      set({
        stage: 'personalization',
        upsell: null,
        bubble: null,
      })
    }
  },

  triggerMicroHook: (quotaLabel) =>
    set({
      stage: 'microhook',
      bubble: `ออเดอร์รอบนี้ quota เหลือไม่เยอะแล้วครับ (${quotaLabel}) รีบกดจองด่วนเลย 🕒`,
    }),

  openChat: (context) =>
    set({
      stage: 'fullchat',
      chatOpen: true,
      fullContext: context,
      bubble: null,
    }),

  closeChat: () =>
    set({ chatOpen: false, stage: 'ambient', bubble: 'กลับมาหาBiteได้เสมอครับ 😊', biteState: 'IDLE' }),

  setBubble: (bubble) => set({ bubble }),

  setBiteState: (biteState) => set({ biteState }),

  resetBite: () =>
    set({ biteState: 'IDLE', bubble: null, upsell: null, fullContext: '' }),

  emitAction: () => 'EXECUTE_ADD_TO_CART',
}))
