// ============================================
// Bite Me Baby — Bite AI 4-Stage Store tests
// ============================================

import { describe, it, expect, beforeEach } from 'vitest'
import { useBiteAIStore, pickFreeShippingSuggestion } from '@/stores/useBiteAIStore'

beforeEach(() => {
  // Reset to a pristine stage for each test.
  useBiteAIStore.setState({
    stage: 'ambient',
    greetingPlayed: false,
    bubble: null,
    upsell: null,
    chatOpen: false,
    fullContext: '',
  })
})

describe('useBiteAIStore — 4-Stage Mascot Service', () => {
  it('starts in the ambient stage, not greeted', () => {
    const s = useBiteAIStore.getState()
    expect(s.stage).toBe('ambient')
    expect(s.greetingPlayed).toBe(false)
  })

  it('Stage 1: firstInteraction enables the greeting flag once', () => {
    useBiteAIStore.getState().firstInteraction()
    expect(useBiteAIStore.getState().greetingPlayed).toBe(true)
    useBiteAIStore.getState().firstInteraction()
    expect(useBiteAIStore.getState().greetingPlayed).toBe(true)
  })

  it('Stage 2 (Owner 2026-12-14): below margin without closing suggestion = bubble เงียบ (แถบตะกร้าบอกยอดขาด)', () => {
    useBiteAIStore.getState().evaluateUpsell(250, 300)
    const s = useBiteAIStore.getState()
    expect(s.stage).toBe('personalization')
    expect(s.upsell?.remaining).toBe(50)
    expect(s.bubble).toBeNull()
  })

  it('Stage 2: congrats when the cart already meets the free-shipping margin', () => {
    useBiteAIStore.getState().evaluateUpsell(300, 300)
    const s = useBiteAIStore.getState()
    expect(s.upsell?.remaining).toBe(0)
    expect(s.bubble).toContain('ส่งฟรี')
  })

  // R199 (Owner 2026-12-11): ไบ๊ต้องเชียร์เมนูจริงจากร้านเท่านั้น ห้ามคิดชื่อเมนูเอง
  it('Stage 2 R199: ข้อความเชียร์ใช้ชื่อเมนูจริงจากแคตตาล็อกที่ส่งมา ไม่แต่งชื่อเอง', () => {
    const sug = pickFreeShippingSuggestion(
      [
        { id: 'egg', name: 'ไข่ต้มยางมะตูม', price: 25 },
        { id: 'tea', name: 'น้ำชา', price: 15 },
      ],
      new Set<string>(),
      20,
    )
    expect(sug).toEqual({ id: 'egg', name: 'ไข่ต้มยางมะตูม', price: 25 })
    useBiteAIStore.getState().evaluateUpsell(180, 199, sug)
    const s = useBiteAIStore.getState()
    expect(s.upsell?.suggestion?.name).toBe('ไข่ต้มยางมะตูม')
    // Owner 2026-12-14: เมนูเชียร์ปิดยอดได้จริง (25 >= ยอดขาด 19) → bubble พูดตรงว่าเติมชิ้นนี้แล้วส่งฟรี
    expect(s.bubble).toContain('ไข่ต้มยางมะตูม')
    expect(s.bubble).toContain('25')
    expect(s.bubble).toContain('ส่งฟรี')
    expect(s.bubble).not.toContain('ขนมหวาน')
  })

  it('Stage 2 R199 (Owner 2026-12-14): ไม่มีเมนูแนะนำได้ = bubble เงียบ ไม่แต่งชื่อเมนู (แถบตะกร้าบอกยอดขาด)', () => {
    useBiteAIStore.getState().evaluateUpsell(180, 199, null)
    const s = useBiteAIStore.getState()
    expect(s.upsell?.suggestion).toBeNull()
    expect(s.bubble).toBeNull()
  })

  it('Stage 2 (Owner 2026-12-14): เมนูเชียร์ไม่ปิดยอด (100 < ยอดขาด 120) = bubble เงียบ ไม่สัญญาส่งฟรีจากเมนูนั้น', () => {
    const sug = pickFreeShippingSuggestion(
      [{ id: 'curry', name: 'แกงคั่วทะเลชะอม', price: 100 }],
      new Set<string>(),
      120,
    )
    expect(sug?.name).toBe('แกงคั่วทะเลชะอม')
    useBiteAIStore.getState().evaluateUpsell(79, 199, sug)
    const s = useBiteAIStore.getState()
    expect(s.upsell?.remaining).toBe(120)
    expect(s.upsell?.suggestion?.name).toBe('แกงคั่วทะเลชะอม')
    expect(s.bubble).toBeNull()
  })

  it('Stage 3: triggerMicroHook switches stage and sets a quota warning bubble', () => {
    useBiteAIStore.getState().triggerMicroHook('เหลือ 2 กล่อง')
    const s = useBiteAIStore.getState()
    expect(s.stage).toBe('microhook')
    expect(s.bubble).toContain('เหลือ 2 กล่อง')
  })

  it('Stage 4: openChat enters full-screen mode and pipes the UI context', () => {
    const context = 'ลูกค้าชื่อคุณเอ มีข้าวคลุกพริกเกลือในตะกร้า 1 กล่อง'
    useBiteAIStore.getState().openChat(context)
    const s = useBiteAIStore.getState()
    expect(s.stage).toBe('fullchat')
    expect(s.chatOpen).toBe(true)
    expect(s.fullContext).toBe(context)
  })

  it('closeChat returns to ambient with a friendly bubble', () => {
    useBiteAIStore.getState().openChat('ctx')
    useBiteAIStore.getState().closeChat()
    const s = useBiteAIStore.getState()
    expect(s.chatOpen).toBe(false)
    expect(s.stage).toBe('ambient')
    expect(s.bubble).toContain('Bite')
  })

  it('Security boundary: the ONLY transactional hook is EXECUTE_ADD_TO_CART', () => {
    expect(useBiteAIStore.getState().emitAction()).toBe('EXECUTE_ADD_TO_CART')
  })
})

// R199: ตัวเลือกเมนูจริงสำหรับเชียร์ดันยอดส่งฟรี (pure — เลือกจากแคตตาล็อกเท่านั้น)
describe('R199 · pickFreeShippingSuggestion', () => {
  const cat = [
    { id: 'a', name: 'ไข่ดาว', price: 15 },
    { id: 'b', name: 'ข้าวเหนียว', price: 10 },
    { id: 'c', name: 'ไก่ทอด', price: 45 },
    { id: 'd', name: 'น้ำเปล่า', price: 10, is_available: false },
    { id: 'e', name: 'ของเก่าเก็บ', price: 99, archived: true },
    { id: 'f', name: 'ฟรีแถม', price: 0 },
    { id: 'g', name: 'โปรโมชันพิเศษ', price: 100, promo_price: 30 },
  ]

  it('ชิ้นถูกสุดที่ปิดยอดขาดได้ในชิ้นเดียวมาก่อน', () => {
    // ขาด 20: ผู้สมัครปิดได้ = c(45) และ g(โปร 30) → เอาถูกสุด = g(30)
    expect(pickFreeShippingSuggestion(cat, new Set(), 20)).toEqual({ id: 'g', name: 'โปรโมชันพิเศษ', price: 30 })
  })

  it('ไม่มีชิ้นเดียวปิดยอดได้ → เอาชิ้นแพงสุดที่ดันยอดได้มากสุด', () => {
    expect(pickFreeShippingSuggestion(cat, new Set(), 500)?.id).toBe('c')
  })

  it('ข้ามสินค้าในตะกร้า/หมดอายุขาย/เก็บถาวร/ราคา 0', () => {
    const inCart = new Set(['g', 'c'])
    // เหลือ a(15)/b(10) — ขาด 20 ปิดไม่ได้สักชิ้น → แพงสุด = a
    expect(pickFreeShippingSuggestion(cat, inCart, 20)?.id).toBe('a')
    expect(pickFreeShippingSuggestion(cat, new Set(['a', 'b', 'c', 'g']), 5)).toBeNull()
  })

  it('แคตตาล็อกว่าง = null (ไบ๊จะไม่คิดชื่อเมนูเอง)', () => {
    expect(pickFreeShippingSuggestion([], new Set(), 10)).toBeNull()
  })
})
