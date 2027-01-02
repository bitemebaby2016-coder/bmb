// ============================================
// Bite Me Baby — Talk to Bite (full screen)
// The "/talk-to-bite" route renders the SAME full-screen Talk to Bite experience
// (landing → conversation) as the Floating Bite and the Homepage — one experience,
// no separate chat engine. Public route: guests get the safe capabilities
// (chat + menu + recommend), while personal actions (order history / order-again)
// prompt auth inside the conversation.
// ============================================

import { useSearchParams } from 'react-router-dom'
import { TalkToBite } from '@/components/ai/TalkToBite'

// R252 (Owner 2027-01-01 "ทำลิงก์เป็นปุ่มให้ลูกค้ากดแล้วไดเร็กไปที่หน้าแชท … Bite ทักทายบอกให้กดปุ่มหมุดด้านล่างได้เลย"):
// ลิงก์จาก Messenger = /talk-to-bite?s=<token>&chat=check
//   chat=check → เปิดเข้าโหมดแชททันที (ข้ามหน้า landing ที่ต้องกด "เข้าสู่ร้าน/เข้าแชท" เอง)
//               + Bite ทักทายบอกให้กดปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ด้านล่าง
//   chat=<อื่น> → เปิดเข้าโหมดแชททันที (ทักทายปกติ)
// ไม่มี chat → พฤติกรรมเดิม (หน้า landing ของ Talk to Bite)
export function TalkToBitePage() {
  const [params] = useSearchParams()
  const chat = params.get('chat')
  const openChat = chat != null && chat !== '' && chat !== '0' && chat !== 'false'
  return (
    <TalkToBite
      initialPhase={openChat ? 'conversation' : 'landing'}
      distanceCheck={chat === 'check'}
    />
  )
}
