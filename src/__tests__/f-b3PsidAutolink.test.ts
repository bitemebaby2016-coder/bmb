// ============================================
// BMB — F-B3 PSID Auto-Link (opaque handoff token) tests (R166-P8)
// ยืนยัน (Owner 2026-12-01):
//   - ?s= พา opaque token (h) ไม่ใช่ PSID ดิบ · decode ถอด h ได้ (fail-closed)
//   - migration 245: social_handoff_tokens + consume RPC (single-use, TTL, RLS deny)
//   - worker สร้าง token + insert + ส่ง h · createOrder hook linkSocialHandoffAfterOrder
// ============================================

import { describe, it, expect } from 'vitest'
import { decodeSocialContextParam } from '../lib/socialHandoff'
import intakeSrc from '../../supabase/functions/_shared/socialOrderIntake.ts?raw'
import workerSrc from '../../supabase/functions/social-ai-worker/index.ts?raw'
import ordersSrc from '../lib/bmbAdminApi_orders.ts?raw'
import notifSrc from '../lib/notifications/notificationManager.ts?raw'
import mig245Src from '../../supabase/migrations/245_social_handoff_tokens.sql?raw'

function toB64Url(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj))
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

describe('F-B3 ?s= opaque token round-trip', () => {
  it('decode ถอด h (opaque token) ได้', () => {
    const dec = decodeSocialContextParam(toB64Url({ v: 1, src: 'messenger', t: 'สรุป', h: 'tok-abc12345' }))
    expect(dec).toEqual({ src: 'messenger', summary: 'สรุป', h: 'tok-abc12345' })
  })
  it('ไม่มี h = คืน {src, summary} (ไม่มี field h)', () => {
    const dec = decodeSocialContextParam(toB64Url({ v: 1, src: 'facebook', t: 'สรุป' }))
    expect(dec).toEqual({ src: 'facebook', summary: 'สรุป' })
    expect((dec as { h?: string }).h).toBeUndefined()
  })
  it('h ผิดรูป (สั้น/มี URL) = ตัดออก (ยังใช้ src/t)', () => {
    const short = decodeSocialContextParam(toB64Url({ v: 1, src: 'facebook', t: 'x', h: 'abc' }))
    expect(short).toEqual({ src: 'facebook', summary: 'x' })
    const url = decodeSocialContextParam(toB64Url({ v: 1, src: 'facebook', t: 'x', h: 'http://evil' }))
    expect(url).toEqual({ src: 'facebook', summary: 'x' })
  })
  it('v ไม่ใช่ 1 = null (fail-closed)', () => {
    expect(decodeSocialContextParam(toB64Url({ v: 2, src: 'facebook', t: 'x', h: 'tok-abc12345' }))).toBeNull()
  })
})

describe('F-B3 server encode + worker', () => {
  it('encodeContextParam เขียน h (opaque) ลง payload', () => {
    expect(intakeSrc).toMatch(/hOk \? \{ v: 1, src, t, h \} : \{ v: 1, src, t \}/)
    expect(intakeSrc).toMatch(/h\?: string/)
  })
  it('worker สร้าง token + insert social_handoff_tokens + ส่ง h', () => {
    expect(workerSrc).toMatch(/crypto\.randomUUID\(\)/)
    expect(workerSrc).toMatch(/\/rest\/v1\/social_handoff_tokens/)
    expect(workerSrc).toMatch(/expires_at: new Date\(Date\.now\(\) \+ 15 \* 60_000\)/)
    expect(workerSrc).toMatch(/\.\.\.\(tokenRes\.status === 201 \? \{ h: handoffToken \} : \{\}\)/)
  })
})

describe('F-B3 migration 245 (token table + consume RPC)', () => {
  it('social_handoff_tokens table + RLS deny client', () => {
    expect(mig245Src).toMatch(/CREATE TABLE IF NOT EXISTS public\.social_handoff_tokens/)
    expect(mig245Src).toMatch(/token\s+TEXT PRIMARY KEY/)
    expect(mig245Src).toMatch(/channel\s+TEXT NOT NULL CHECK \(channel IN \('messenger', 'line'\)\)/)
    expect(mig245Src).toMatch(/sht_deny_all_client ON public\.social_handoff_tokens FOR ALL TO anon, authenticated USING \(false\)/)
  })
  it('consume_social_handoff_token: single-use + TTL + source order_link', () => {
    expect(mig245Src).toMatch(/CREATE OR REPLACE FUNCTION public\.consume_social_handoff_token\(p_token text\)/)
    expect(mig245Src).toMatch(/ERR_TOKEN_USED/)
    expect(mig245Src).toMatch(/ERR_TOKEN_EXPIRED/)
    expect(mig245Src).toMatch(/UPDATE public\.social_handoff_tokens SET used_at = NOW\(\)/)
    expect(mig245Src).toMatch(/'order_link'\)/)
    expect(mig245Src).toMatch(/GRANT EXECUTE ON FUNCTION public\.consume_social_handoff_token\(text\) TO authenticated/)
  })
})

describe('F-B3 client hook', () => {
  it('notificationManager consume + linkSocialHandoffAfterOrder', () => {
    expect(notifSrc).toMatch(/export async function consumeSocialHandoffToken/)
    expect(notifSrc).toMatch(/consume_social_handoff_token/)
    expect(notifSrc).toMatch(/export async function linkSocialHandoffAfterOrder/)
    expect(notifSrc).toMatch(/readSocialHandoff/)
  })
  it('createOrderDetailed เรียก linkSocialHandoffAfterOrder ก่อน success return', () => {
    expect(ordersSrc).toMatch(/import \{ linkSocialHandoffAfterOrder \} from '\.\/notifications\/notificationManager'/)
    const count = (ordersSrc.match(/void linkSocialHandoffAfterOrder\(\)/g) || []).length
    expect(count).toBeGreaterThanOrEqual(2)
  })
})