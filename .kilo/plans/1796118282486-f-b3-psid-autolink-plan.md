# F-B3 — PSID Auto-Link Plan (ปิดงาน PSID ที่ค้าง)

> **อัปเดต 2026-12-01 (Owner Decision):** ไม่ใช้ PSID ดิบใน `?s=` → ใช้ **opaque handoff token `?h=`** (server map token→PSID · TTL 15 นาที · single-use · ห้าม log · Referrer-Policy: no-referrer) · hook=checkout (+fallback login) · comment→messenger+is_comment · **IMPLEMENTED (R166-P8)** — ดู `docs/PROD_DEPLOYMENT_RECORD_2026-12-01_F-B3.md`
>
> สถานะ: PLANNING — พร้อม implement
> วันที่: 2026-12-01 · BASELINE: HEAD = origin/main (R166-P7) · ledger 244/244
> ที่มา: Owner "เรื่อง PSID / F-B3 ที่ค้างอยู่ วางแผนจัดการปิดทั้งหมดให้ครบสมบูรณ์"

---

## 0. ปัญหา (หลักฐาน file:line)

**เป้าหมาย F-B3:** เมื่อลูกค้าที่คอมเมนต์/แชทกับเพจ (มี PSID) แล้วกดลิงก์ตะกร้ามาเว็บสั่ง → ผูก PSID กับบัญชีลูกค้าอัตโนมัติ เพื่อให้ AI จำได้ในรอบถัดไป (ตอบต่อเนื่อง ไม่ถามซ้ำ)

**ของที่พร้อมแล้ว:**
- RPC `register_channel_identity(p_channel, p_external_id, p_source)` — `supabase/migrations/179_notification_hub.sql:95-131` (ผูก JWT customer ↔ PSID, source เขียนได้ถึง 32 ตัวอักษร)
- Client helper `registerChannelIdentity(channel, externalId, source)` — `src/lib/notifications/notificationManager.ts:55-72`
- ตาราง `channel_identities` (m179) + `customer_channel_identities` (m046, มี brand_id หลัง 244)

**ของที่ขาด (ช่องว่าง F-B3):**
1. **ลิงก์ตะกร้าไม่พา PSID** — `CartLinkContext = {src?, t?}` (`socialOrderIntake.ts:494-498`) · `encodeContextParam` เขียน `{v:1, src, t}` (`:517-527`) — ไม่มี PSID
2. **ไม่มี hook ตอน checkout** — `saveSocialHandoff` (`socialHandoff.ts:92`) เก็บ handoff ใน `Layout.tsx:118` แต่ไม่ผูก identity
3. **worker ไม่ส่ง PSID ต่อลิงก์** — `cartFooterForMatch`/`buildCartLink` (`:531-586`) ไม่มี psid

---

## 1. แผนปิด (atomic 5 Phase)

### ▶ Phase 1 — พา PSID ในลิงก์ (server)
**ไฟล์:** `supabase/functions/_shared/socialOrderIntake.ts`
- เพิ่ม `psid?: string` ใน `CartLinkContext`
- `encodeContextParam`: รับ `ctx.psid` (trim, 4–128 ตัวอักษร, ห้ามมี URL) → เขียน `{v:1, src, t, p}` (p = PSID)
- `buildCartLink`/`cartFooterForMatch`: คง ctx เดิม (มี psid แล้ว encode เอง)
- **ห้ามแตะ** cart/order RPC, model routing
**Test:** `socialHandoff.test.ts` เพิ่ม round-trip psid · typecheck
**Privacy:** PSID เป็น PII — อยู่ในลิงก์ของลูกค้าคนเดียว, `Layout` strip `?s=` หลังอ่าน (บันทึกในแผน)

### ▶ Phase 2 — worker ส่ง PSID (server)
**ไฟล์:** `supabase/functions/social-ai-worker/index.ts`
- จุด build `cartCtx` (�.current ~628): เพิ่ม `psid: ev.sender_id` (เฉพาะ event ที่มี sender = comment/message)
**Test:** source-contract ยืนยัน worker ส่ง psid · typecheck
**Deploy:** `social-ai-worker` (รอ Owner)

### ▶ Phase 3 — web อ่าน PSID + เก็บ handoff (client)
**ไฟล์:** `src/lib/socialHandoff.ts` + `src/components/layout/Layout.tsx`
- `decodeSocialContextParam`: คืน `{src, summary, psid?}` (ถอด `p` จาก `{v:1,src,t,p}`)
- `saveSocialHandoff`: รับ/เก็บ psid (ใน handoff object สำหรับใช้ ตอน checkout)
**Test:** `socialHandoff.test.ts` อัปเดต (psid round-trip + fail-closed)

### ▶ Phase 4 — hook ตอน checkout (client)
**ไฟล์:** จุด submit order บนเว็บ (ต้องหา: `CheckoutPage`/`orderBuilderStore` submit)
- หลัง order สำเร็จ + มี handoff.psid → เรียก `registerChannelIdentity(src==='messenger'?'messenger':'messenger', psid, 'order_link')`
  - หมายเหตุ: `register_channel_identity` รับ channel 'messenger'|'line' เท่านั้น (comment = messenger ของเพจ)
- idempotent (RPC เป็น upsert) · พัง = เงียบ ไม่บล็อก order
**Test:** `r97SocialOrderMemory`/`notificationManager` test ยืนยัน hook · typecheck

### ▶ Phase 5 — regression + docs + commit
- gates 4/4 (tsc/lint/vitest/build) · ledger verify 244/244 (ไม่มี migration ใหม่)
- อัปเดต `BMB_MASTER_STATUS`/`BMB_WORK_QUEUE`/`BMB_CHANGELOG`/`BMB_AI_WORKING_STATE` (F-B3 CLOSED)
- commit/push atomic

---

## 2. DEPENDENCY
```
Phase 1 → Phase 2 (worker) → Phase 3 (web decode) → Phase 4 (checkout hook) → Phase 5
```

## 3. OPEN QUESTIONS (ต้องยืนยันก่อน implement)
1. **PSID ในลิงก์ = PII** — เห็นด้วยให้พา PSID ใน `?s=` (ลิงก์เฉพาะของลูกค้า) ไหม? หรือจะใช้ `?psid=` แยก param?
2. **Hook ตอนไหน** — ผูกตอน "สร้างออเดอร์สำเร็จ" หรือ "ล็อกอินครั้งแรกหลัง handoff"?
3. **Comment → channel** — คอมเมนต์ (facebook) จะ map เป็น 'messenger' (เพจ) ตาม RPC ที่รองรับเฉพาะ messenger/line ใช่ไหม?

## 4. OUT OF SCOPE
- LINE live (ยังไม่อนุมัติ), model routing, cart/order/payment, migration ใหม่ (RPC พร้อมอยู่แล้ว)
- `customer_channel_identities` (m046) แยกจาก `channel_identities` (m179) — F-B3 ใช้ m179 (register_channel_identity)

---

## 5. หมายเหตุ
แผนนี้ถูก implement โดย code agent — ทำแต่ละ Phase atomic + gates จริง + อัปเดตเอกสาร + commit/push ตามกฎ