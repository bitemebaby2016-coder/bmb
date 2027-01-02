// ============================================
// Bite Me Baby — R252 tests (Owner 2027-01-01 live หลัง R251)
// "แต่อินเทนท์ของแมสเสนเจอร์เวลาลูกค้าถามเช็คระยะ เราทำลิ้งเป็นปุ่มให้ลูกค้ากดแล้วก็ไดเร็กไปที่หน้าแชท
//  Talk to Bite (ตอนนี้ต้องไปกดเข้าร้านหรือเข้าแชทอยู่) แล้ว Bite ทักทายบอกให้กดปุ่มหมุดด้านล่างได้เลย
//  ตอนนี้ส่งไปหน้าที่มีป๊อบอัพอะไรไม่รู้เต็มไปหมด ให้มีแต่เฉพาะป๊อบอัพเตือนส่งออกอย่างเดียวพอ
//  อย่ายัดทุกอย่างทุกลิ้งลงไปในการตอบให้ลูกค้าถ้าไม่ได้ถามเรื่องนั้นๆ"
// ============================================
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  buildDeliveryChatUrl,
  buildDeliveryFooterLink,
  buildDeliveryCheckLines,
} from '../../supabase/functions/_shared/geocodePlace.ts'
import { isHiddenInstallRoute } from '../lib/pwaInstall'

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8')
const worker = read('supabase/functions/social-ai-worker/index.ts')

describe('R252 · ลิงก์เช็คระยะ = ปุ่มใน Messenger ชี้หน้าแชท Talk to Bite (เปิดเข้าแชททันที)', () => {
  it('buildDeliveryChatUrl: ?s=<token>&chat=check · ไม่มี/ผิดรูปแบบ token = ?chat=check', () => {
    expect(buildDeliveryChatUrl('https://biteme-baby.com', 'tok-r252-12345678'))
      .toBe('https://biteme-baby.com/talk-to-bite?s=tok-r252-12345678&chat=check')
    expect(buildDeliveryChatUrl('https://biteme-baby.com/', null))
      .toBe('https://biteme-baby.com/talk-to-bite?chat=check')
    expect(buildDeliveryChatUrl('https://biteme-baby.com', 'x'))
      .toBe('https://biteme-baby.com/talk-to-bite?chat=check')
  })

  it('footer ข้อความ (คอมเมนต์/fallback) = บรรทัดเดียว ไม่มี /shop', () => {
    const f = buildDeliveryFooterLink('https://biteme-baby.com', 'tok-r252-12345678')
    expect(f).toBe('📍 เช็คระยะในแชท: https://biteme-baby.com/talk-to-bite?s=tok-r252-12345678&chat=check')
    expect(f).not.toContain('/shop')
  })

  it('worker ส่งปุ่มจริง: Messenger button template (web_url) เฉพาะแชทส่วนตัว + เก็บหลักฐาน', () => {
    expect(worker).toContain('sendMessengerButton')
    expect(worker).toContain("template_type: 'button'")
    expect(worker).toContain("type: 'web_url'")
    expect(worker).toContain("if (ev.platform !== 'MESSENGER' || ev.event_type !== 'message' || !ev.sender_id)")
    expect(worker).toContain('buildDeliveryChatUrl')
    expect(worker).toContain('delivery_button_id')
    expect(worker).toContain('delivery_button_error')
    // ปุ่มยอมเฉพาะ https (กัน url เสีย/host แปลก)
    expect(worker).toContain("if (!/^https:\\/\\//.test(url)) return { ok: false, reason: 'bad_url' }")
  })

  it('แชทส่วนตัว Messenger: ข้อความตอบไม่ยัดลิงก์เช็คระยะซ้ำ (ส่งเป็นปุ่มแทน)', () => {
    expect(worker).toContain("const deliveryFooterText = deliveryButton ? '' : deliveryFooter")
    expect(worker).toContain('[draftTextClean, intakeFooter, orderActionFooter, deliveryFooterText, defaultShopFooter]')
    expect(worker).toContain('const deliveryButtonRes = deliveryButton')
  })
})

describe('R252 · หน้าแชทเปิดตรงจากปุ่ม (ข้าม landing) + Bite ชี้ปุ่มหมุดด้านล่าง', () => {
  it('TalkToBitePage: ?chat= → initialPhase=conversation · chat=check → distanceCheck', () => {
    const page = read('src/pages/TalkToBitePage.tsx')
    expect(page).toContain('useSearchParams')
    expect(page).toContain("params.get('chat')")
    expect(page).toContain("initialPhase={openChat ? 'conversation' : 'landing'}")
    expect(page).toContain("distanceCheck={chat === 'check'}")
  })

  it('TalkToBite: prop distanceCheck + ทักทายชี้ปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ด้านล่าง', () => {
    const src = read('src/components/ai/TalkToBite.tsx')
    expect(src).toContain('distanceCheck?: boolean')
    expect(src).toContain('DISTANCE_CHECK_GREETING')
    expect(src).toContain('กดปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ด้านล่างได้เลยครับ')
    expect(src).toContain("if (initialPhase !== 'conversation' || !distanceCheck) return")
    // ปุ่มแชร์ GPS ถาวรอยู่ในแถบปุ่มล่าง (quick actions) — id เดิม
    expect(src).toContain("id: 'ttb-share-gps'")
  })
})

describe('R252 · หน้าแชทเหลือป๊อบอัพเดียว = เตือนออกแอพภายนอก', () => {
  it('PwaInstallBanner: ซ่อนบน /talk-to-bite (isHiddenInstallRoute)', () => {
    expect(isHiddenInstallRoute('/talk-to-bite')).toBe(true)
    expect(isHiddenInstallRoute('/shop')).toBe(false)
  })

  it('Layout: ซ่อน PushPermissionPrompt + BiteMascot บนหน้าแชท · InAppBrowserBanner ยังอยู่ทุกหน้า', () => {
    const layout = read('src/components/layout/Layout.tsx')
    expect(layout).toContain("const isChatPage = location.pathname === '/talk-to-bite'")
    expect(layout).toContain('{!isChatPage && <PushPermissionPrompt />}')
    expect(layout).toContain('!isRiderRole && !isChatPage && <BiteMascot activeSection={activeSection} />')
    expect(read('src/App.tsx')).toContain('<InAppBrowserBanner>')
    expect(read('src/components/InAppBrowserBanner.tsx')).toContain('กำลังออกสู่แอพภายนอก')
  })
})

describe('R252 · ไม่ยัดเรื่องที่ลูกค้าไม่ได้ถาม', () => {
  it('DATA: เลิกบังคับ "ชวนสั่งต่อผ่านลิงก์ท้ายข้อความเสมอ"', () => {
    const text = buildDeliveryCheckLines({
      placeText: null, point: null, distanceKm: null, deliveryFee: null,
      feeSource: 'unavailable', freeShipping: null,
    } as never).join('\n')
    expect(text).not.toContain('ชวนสั่งต่อผ่านลิงก์ท้ายข้อความที่ระบบแนบให้เสมอ')
    expect(text).toContain('ตอบเฉพาะเรื่องที่ลูกค้าถามในรอบนี้')
    expect(text).toContain('ไม่ต้องยัดเรื่องเมนู/สั่งซื้อ/โปร')
    expect(text).toContain('📍 เช็คระยะทาง')
  })
})
