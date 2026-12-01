// ============================================
// BMB — Cross-AI consistency parity (R166, 2026-12-01)
// ============================================
// Owner: "ข้อมูลต้องตรงกันทุก AI ที่ตอบลูกค้าทั้งระบบ ... ตั้งแต่โพส ตอบถามในโพส ในข้อความ
//   สรุปออเดอร์ส่งต่อตะกร้า และเว็บ ทำงานต่อเนื่องกัน"
//
// เทสนี้คุมว่า AI ทุกช่องทาง (เว็บแชท / คอมเมนต์ FB / Messenger / โพสต์เจน) ใช้
//   ข้อมูล + กติกาชุดเดียวกัน:
//   1) order-window (assessProductWindows) ทุกช่องทาง
//   2) upsell_config ทุกช่องทาง (web buildUpsellContext · server loadUpsellContext/loadUpsellPromoLine)
//   3) single-source: src/lib/{upsellConfig,aiUpsellContext}.ts = re-export จาก _shared
//   4) persona "ครับ" ตรงกัน (web bitePersona + EF BITE_PERSONA_SEGMENT)
//   5) cart link v1/v2 + ?s= {v:1,src,t} round-trip
//   6) ไม่มี prompt ไหน hardcode "Omise" (ชำระเงิน = QR PromptPay จาก DB)
// ============================================

import { describe, it, expect } from 'vitest'

import aiDbContextSrc from '../lib/aiDbContext.ts?raw'
import shopCtxSrc from '../../supabase/functions/_shared/shopContext.ts?raw'
import talkToBiteSrc from '../components/ai/TalkToBite.tsx?raw'
import workerSrc from '../../supabase/functions/social-ai-worker/index.ts?raw'
import postWorkerSrc from '../../supabase/functions/social-post-worker/index.ts?raw'
import srcUpsellCfgSrc from '../lib/upsellConfig.ts?raw'
import srcUpsellCtxSrc from '../lib/aiUpsellContext.ts?raw'
import sharedUpsellCfgSrc from '../../supabase/functions/_shared/upsellConfig.ts?raw'
import sharedUpsellCtxSrc from '../../supabase/functions/_shared/aiUpsellContext.ts?raw'
import sharedUpsellServerSrc from '../../supabase/functions/_shared/upsellServer.ts?raw'
import intakeSharedSrc from '../../supabase/functions/_shared/socialOrderIntake.ts?raw'
import aiServiceSrc from '../lib/aiService.ts?raw'
import personaSrc from '../lib/bitePersona.ts?raw'
import cartDeepLinkSrc from '../lib/cartDeepLink.ts?raw'
import socialHandoffSrc from '../lib/socialHandoff.ts?raw'

import { encodeCartParam, decodeCartParam } from '../lib/cartDeepLink'
import { decodeSocialContextParam } from '../lib/socialHandoff'

/** b64url ของ object แบบ UTF-8 safe (btoa ไม่รองรับอักษรไทยโดยตรง) */
function toB64Url(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj))
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

describe('R166 order-window parity — AI ทุกช่องทางกรองเมนูตามรอบด้วยตรรกะเดียวกัน', () => {
  it('client (aiDbContext) ใช้ assessProductWindows (R165)', () => {
    expect(aiDbContextSrc).toMatch(/assessProductWindows/)
  })
  it('server (shopContext) ใช้ assessProductWindows ผ่าน filterCatalogByOrderWindow (R100)', () => {
    expect(shopCtxSrc).toMatch(/assessProductWindows/)
    expect(shopCtxSrc).toMatch(/filterCatalogByOrderWindow/)
  })
})

describe('R166 upsell parity — upsell_config ครบทุกช่องทาง (เว็บ + คอมเมนต์ + Messenger + โพสต์)', () => {
  it('web (TalkToBite.composeRealContext) inject buildUpsellContext (R160)', () => {
    expect(talkToBiteSrc).toMatch(/buildUpsellContext/)
    expect(talkToBiteSrc).toMatch(/composeRealContext/)
  })
  it('social-ai-worker (คอมเมนต์/Messenger) inject loadUpsellContext จาก _shared', () => {
    expect(workerSrc).toMatch(/loadUpsellContext/)
    expect(workerSrc).toMatch(/_shared\/upsellServer\.ts/)
    // upsell ต่อท้าย crossSell ใน draftSystem
    expect(workerSrc).toMatch(/crossSellPrompt \+/)
    expect(workerSrc).toMatch(/upsellLine/)
  })
  it('social-post-worker (โพสต์เจน) inject loadUpsellPromoLine จาก _shared', () => {
    expect(postWorkerSrc).toMatch(/loadUpsellPromoLine/)
    expect(postWorkerSrc).toMatch(/_shared\/upsellServer\.ts/)
    expect(postWorkerSrc).toMatch(/upsellPromo/)
  })
})

describe('R166 single-source — pure core อยู่ _shared เดียว, src เป็น re-export', () => {
  it('src/lib/upsellConfig.ts re-export จาก _shared/upsellConfig.ts', () => {
    expect(srcUpsellCfgSrc).toMatch(/export \* from '\.\.\/\.\.\/supabase\/functions\/_shared\/upsellConfig\.ts'/)
    // core ย้ายไป _shared จริง (มี resolveUpsellProducts + parseUpsellConfig ที่นั่น)
    expect(sharedUpsellCfgSrc).toMatch(/export function resolveUpsellProducts/)
    expect(sharedUpsellCfgSrc).toMatch(/export function parseUpsellConfig/)
  })
  it('src/lib/aiUpsellContext.ts re-export จาก _shared/aiUpsellContext.ts', () => {
    expect(srcUpsellCtxSrc).toMatch(/export \* from '\.\.\/\.\.\/supabase\/functions\/_shared\/aiUpsellContext\.ts'/)
    expect(sharedUpsellCtxSrc).toMatch(/export function buildUpsellContext/)
  })
  it('server loader (upsellServer) ใช้ buildUpsellContext + parseUpsellConfig จากแหล่งเดียว', () => {
    expect(sharedUpsellServerSrc).toMatch(/from '\.\/aiUpsellContext(\.ts)?'/)
    expect(sharedUpsellServerSrc).toMatch(/from '\.\/upsellConfig(\.ts)?'/)
    expect(sharedUpsellServerSrc).toMatch(/buildUpsellContext/)
    expect(sharedUpsellServerSrc).toMatch(/parseUpsellConfig/)
  })
})

describe('R166 persona parity — "ครับ" ห้าม "ค่ะ" ทุกช่องทาง', () => {
  it('web bitePersona + EF BITE_PERSONA_SEGMENT ตรงกัน', () => {
    expect(personaSrc).toMatch(/ห้ามใช้ "ค่ะ"/)
    expect(shopCtxSrc).toMatch(/ห้ามใช้ "ค่ะ"/)
    expect(workerSrc).toMatch(/BITE_PERSONA_SEGMENT/)
  })
})

describe('R166 cart link + ?s= context round-trip (server เขียน ↔ web อ่าน)', () => {
  it('cartDeepLink: encode v1 → decode ได้ตรงต้นฉบับ', () => {
    const items = [
      { id: 'prod-1', q: 2 },
      { id: 'prod-2', q: 1 },
    ]
    const param = encodeCartParam(items)
    const decoded = decodeCartParam(param)
    expect(decoded).not.toBeNull()
    expect(decoded!.map((d) => ({ id: d.id, q: d.q }))).toEqual(items)
  })
  it('server socialOrderIntake เขียน cart v1 {id,q} + context {v:1,src,t}', () => {
    expect(intakeSharedSrc).toMatch(/shop\?cart=/)
    expect(intakeSharedSrc).toMatch(/JSON\.stringify\(\{ v: 1, items: clean \}\)/)
    // encodeContextParam: {v:1, src, t}
    expect(intakeSharedSrc).toMatch(/v: 1, src, t/)
  })
  it('web socialHandoff ถอด ?s= {v:1,src,t} ได้ (fail-closed)', () => {
    const b64 = toB64Url({ v: 1, src: 'facebook', t: 'สรุปรายการ' })
    const dec = decodeSocialContextParam(b64)
    expect(dec).toEqual({ src: 'facebook', summary: 'สรุปรายการ' })
    // v ไม่ใช่ 1 = null
    expect(decodeSocialContextParam(toB64Url({ v: 2, src: 'facebook', t: 'x' }))).toBeNull()
    expect(socialHandoffSrc).toMatch(/decodeSocialContextParam/)
    expect(cartDeepLinkSrc).toMatch(/decodeCartParam/)
  })
})

describe('R166 prompt data — ห้าม hardcode "Omise" (ชำระเงิน = QR PromptPay จาก DB)', () => {
  it('aiService ไม่พูดถึง Omise และใช้ QR PromptPay', () => {
    expect(aiServiceSrc).not.toMatch(/Omise/)
    expect(aiServiceSrc).toMatch(/PromptPay/)
  })
})