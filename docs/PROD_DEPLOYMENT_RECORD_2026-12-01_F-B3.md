# PROD DEPLOYMENT RECORD — 2026-12-01 — R166-P8 (F-B3 PSID Auto-Link)

> Rule §18.4: บันทึกหลักฐานการ implement/deploy ลง docs ทุกครั้ง
> สถานะ: CODE_CLOSED + GATES PASS · **MIGRATION_APPLIED (245)** · **DEPLOYED (EF social-ai-worker 112kB + web build)** · LIVE_TEST_PENDING

## 1. งาน
F-B3 — ผูก PSID กับลูกค้าอัตโนมัติเมื่อสั่งผ่านลิงก์ตะกร้าโซเชียล (opaque token, ไม่ใส่ PSID ดิบใน URL)

## 2. คำตัดสิน Owner (3 ข้อ)
1. PSID ใน `?s=` (PII) = ❌ ไม่อนุมัติ → ✅ ใช้ opaque handoff token `?h=<token>` (server map token→PSID · TTL 15 นาที · single-use · ห้าม log · Referrer-Policy: no-referrer)
2. Hook timing = ✅ หลัก "สร้างออเดอร์สำเร็จ" (checkout) · fallback "ล็อกอินครั้งแรกหลัง handoff" (upsert ON CONFLICT)
3. FB comments → channel = ✅ map เป็น 'messenger' + is_comment=true (ยืนยัน m179: `channel_identities.channel` CHECK IN ('messenger','line') — ไม่มี 'comment')

## 3. ไฟล์ที่แตะ (atomic)
| ไฟล์ | การแก้ |
|---|---|
| `supabase/migrations/245_social_handoff_tokens.sql` | ใหม่ — ตาราง token + RPC consume (single-use/TTL/RLS deny) |
| `supabase/functions/_shared/socialOrderIntake.ts` | `CartLinkContext.h` + `encodeContextParam` เขียน h |
| `supabase/functions/social-ai-worker/index.ts` | สร้าง token + insert + ส่ง h |
| `src/lib/socialHandoff.ts` | decode h + `saveSocialHandoff` เก็บ h + validate |
| `src/components/layout/Layout.tsx` | ส่ง `socialCtx?.h` |
| `src/lib/notifications/notificationManager.ts` | `consumeSocialHandoffToken` + `linkSocialHandoffAfterOrder` |
| `src/lib/bmbAdminApi_orders.ts` | hook `linkSocialHandoffAfterOrder` ก่อน success return |
| `src/__tests__/f-b3PsidAutolink.test.ts` | ใหม่ — 10 tests |

## 4. Gates (จริง)
- tsc **0** · lint **0** · vitest **289 ไฟล์/3,283 ผ่าน** · build OK (PWA v1.3.0)
- migration 245 **APPLIED** (DB ยืนยัน social_handoff_tokens 7 คอลัมน์ + RPC consume + channel_identities.source) · ledger **245/245**

## 5. คงเหลือ (Owner)
1. ✅ Apply migration 245 แล้ว
2. ✅ Deploy EF `social-ai-worker` (112kB) + web build แล้ว (2026-12-01)
3. **Live test:** คอมเมนต์เพจ → ลิงก์ `?h=` → สั่งบนเว็บ → ผูก PSID → คอมเมนต์/แชทรอบถัดไป AI จำได้ (ไม่ถามซ้ำ)
4. ตรวจ `channel_identities` มีแถว source='order_link' หลัง live test
5. Fallback login hook (เล็กน้อย — ผูกตอน login ครั้งแรกหลัง handoff ถ้ายังไม่มี registration)

## 6. Evidence refs
- Commit: (รอ commit hash)
- CHANGELOG: R166-P8
- WORK_QUEUE: R166-P8
- Plan: `.kilo/plans/1796118282486-f-b3-psid-autolink-plan.md` (ปรับเป็น opaque token แล้ว)