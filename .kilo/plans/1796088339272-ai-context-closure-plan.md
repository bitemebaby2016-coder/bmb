# AI Context Closure Plan — BiteMeBaby First, Tenant Later

> **สถานะ: CLOSED (2026-12-01)** — R159–R165 CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING (Owner)
> - Phase 0–6 (G1–G8) ✅ ปิดครบ: R159 (G5 parity) · R160 (G7 upsell) · R161 (G8 prompt) · R162 (G2 order memory) · R163 (G3/G6 memory) · R164 (G1/G4 persona) · R165 (fix order-window split)
> - gates ล่าสุด: tsc 0 · lint OK · vitest 285/3,243 · build OK (PWA v1.3.0) · ledger 242/242 (ไม่มี migration ใหม่)
> - commit: `2688fe04` (R159–R164) · `6b5a5721` (R165) · `928d5fc7` (docs)
> - **Phase 7 (tenant F-TEN1) = GATED / DEFERRED** → แยกไปยังแผนใหม่ (ยังไม่ปิด: brand flag OFF + `brand_id` cols unconfirmed)
> - **งานต่อเนื่อง:** R166 Cross-AI Consistency → `.kilo/plans/1796112882486-cross-ai-consistency-plan.md`
>
> วันที่: 2026-12-01 · BASELINE: R158 / migrations 242 / HEAD = origin/main
> Plan เดิมที่เกี่ยวข้อง: `.kilo/plans/1796029524399-dual-workstream-master-plan.md` (F-B2/F-B3/F-TEN1)
> เกณฑ์ Owner 4 ข้อ: (1) หลักฐานจริง Call Site+Data Flow (2) UX–AI dependency (3) รักษาของเดิม (4) UI/AI คู่ขนาน

---

## 0. บทสรุปผู้บริหาร (อ่านก่อน)

**รากปัญหา (Owner ยืนยัน):** context ของ BiteMeBaby เอง **ยังไม่สมบูรณ์** ตาม 8 จุด → จึงพ่วงไปทำให้ tenant isolation (Cry Me Baby) แก้ยาก/ผิด
**หลักการ:** ปิดช่องว่าง context ให้ **สมบูรณ์ก่อน** แล้วค่อย layer tenant บนพื้นฐานที่สมบูรณ์ — ห้ามแก้ tenant ก่อน context ครบ

**กฎเหล็กที่ห้ามแตะ (ตลอดแผนนี้):**
- `cartStore.ts`, `cartPersistence.ts`, `cartDeepLink.ts`, `cartSessionSync.ts`, `orderEntry.ts`, `CheckoutPage.tsx`, `paymentGateway.ts`, RPC `create_order_with_items*`
- `supabase/functions/*` model routing (`aiPolicy.ts` TASK_POLICY, `ai-proxy` model selection)
- migration ที่ apply แล้ว (แก้เฉพาะ migration ใหม่เท่านั้น)
- `orderVocabulary`, RLS policies เดิม

**กฎการทำงาน (จาก UNIVERSAL_MASTER_AI_RULES + AI_ENTRYPOINT):**
1. **อ่าน bootstrap ทุกครั้งก่อนเริ่ม session:** `AI_ENTRYPOINT.md` → `UNIVERSAL_MASTER_AI_RULES.md` → `docs/BMB_AI_WORKING_STATE.md` → `docs/BMB_MASTER_STATUS.md` → `docs/BMB_WORK_QUEUE.md` → `docs/BMB_MASTER_PRODUCT_SPEC.md`
2. **Atomic** — ทีละไฟล์/ทีละฟังก์ชัน ห้าม macro-prompt
3. **No Evidence = Not Done** · **SKIPPED ≠ PASS** · อย่าแก้เอกสารเพื่อให้ PASS
4. ทุก Phase: code → test (tsc/lint/vitest) → ledger เท่ากับ production → อัปเดตเอกสาร → commit/push → Owner live test
5. **อย่าให้ล้นคอนเท็ก** — แต่ละ Phase จบแล้วรายงาน สรุป แล้วค่อย Phase ถัดไป

---

## 1. หลักฐาน 8 จุดค้าง (file:line จริง)

| # | จุดค้าง | หลักฐาน | สถานะ |
|---|----------|---------|--------|
| G1 | AI Brain & BITE personality | `bitePersona.ts:12-24` (SoT) · `aiService.ts:57` · `aiToolCalling.ts:149` · `shopContext.ts:39-48` (mirror) · test `socialAiContinuity.test.ts:174` | ✅ ควบคุมแล้ว (มี test) |
| G2 | Facebook AI & order handling | `social-ai-worker/index.ts:955-1044` โหลด orderHistory แต่ **ไม่ inject** เข้า `draftSystem` (1065-1077) | ❌ ขาด injection |
| G3 | Customer memory cross-channel | `aiMemory.ts` (local) · `aiServerMemory.ts` (RPC) · `socialTimelineClient.ts` · `TalkToBite.tsx:816-833` | ⚠️ guest ไม่มี server sync |
| G4 | Duplicate prompt copies | `BITE_PERSONA_SEGMENT` (`shopContext.ts:39`) + `GUARDRAIL_SEGMENT` (`ai-proxy/index.ts:60`) + `VOICE_MODE_DIRECTIVE` (`aiService.ts:88`) | ⚠️ ควบคุมด้วย test (ต่ำ) |
| G5 | Two context builders (same tables) | Client `aiDbContext.ts:141-155` (cap 3500/TTL 7m) vs Server `shopContext.ts:428-446` (cap 5000/TTL 5m + rounds + schedule + STORE STATUS) | ❌ parity ไม่ตรง |
| G6 | Memory not fully continuous | `TalkToBite.tsx:816-833` (server timeline เฉพาะ authenticated) | ⚠️ guest/cross-device |
| G7 | Upsell only cross-sell | `upsellConfig.ts` + `orderBuilderStore.ts:57` (ใช้แล้ว) แต่ AI `composeRealContext()` (`TalkToBite.tsx:792-836`) **ไม่ inject** upsell | ❌ ขาด wiring |
| G8 | Prompt data outdated | `aiService.ts:64` ("Omise","morning/midday/evening","5km radius") · `shopContext.ts:22-29` (SHOP_FACTS static "07:00-20:00") | ❌ ข้อมูลเก่า |

**API จริงที่ต้องใช้ (ยืนยันแล้ว):**
- อ่าน upsell: `const s = await getBusinessSettings(); const cfg = parseUpsellConfig(s?.[UPSELL_CONFIG_KEY])`
- คำนวณ upsell: `resolveUpsellProducts(product, catalog, cfg, max)` หรือ `pickRecommendations(product, catalog, max, cfg)` (`orderBuilderStore.ts:51`)
- round/schedule ฝั่ง client: มี `getActiveDeliveryRounds()` (`bmbAdminApi_products.ts`) + `getProductScheduleMap()` (`productSchedule.ts`)

---

## 2. FIRST PRINCIPLES ของแผนนี้

- **Context ต้องมาจากแหล่งเดียวกัน (DB จริง) ทุกช่องทาง** — client กับ server อ่านตารางเดียวกัน แต่ต้องได้ **ข้อมูล/ความสดที่เท่ากัน**
- **ห้ามมโน** — ถ้าดึงไม่ได้ = บอกตามจริง (ZERO-FAKE) เหมือนเดิม
- **Guest ต้องได้ continuity เท่าที่เป็นไปได้** — ไม่ใช่แค่ authenticated
- **Tenant จะถูกทำเป็น Phase แยกท้าย** บนพื้นฐาน context ที่สมบูรณ์แล้ว

---

## 3. แผนทำงาน (Phased by Urgency — ทำตามลำดับ)

### ▶ Phase 0 — Bootstrap & Baseline (ก่อนทุก Phase)
- [ ] อ่าน bootstrap 6 ไฟล์ (ข้อ 0.1)
- [ ] `git status -sb` + `git log --oneline -5` ยืนยัน HEAD = origin/main, working tree สะอาด
- [ ] อ่าน `docs/BMB_MASTER_STATUS.md` R158 + plan เดิม `1796029524399` (F-B2/F-B3)
- [ ] **ห้ามแก้อะไร** — รายงาน baseline แล้วจบ Phase 0

---

### ▶ Phase 1 (P0) — Client↔Server Context Parity (G5)
**เป้าหมาย:** `aiDbContext.ts` (client) ได้ข้อมูลเท่า `shopContext.ts` (server)
**ไฟล์:** `src/lib/aiDbContext.ts` เท่านั้น (+ helper ใหม่ถ้าจำเป็น)
**การเปลี่ยนแปลง:**
1. เพิ่มใน `fetchDbContext()` (หลัง `settings` บรรทัด ~155): query `delivery_rounds` (วันนี้→อนาคต, active/open) + `menu_schedule` (published, วันนี้→)
2. นำ `buildStoreStatusLines()` + `buildMenuCalendarLines()` ตรรกะจาก `shopContext.ts` มาสร้างเป็น pure helper ในไฟล์ใหม่ `src/lib/storeStatusLines.ts` (client-safe, ไม่มี Deno/EF import) แล้ว `shopContext.ts` กับ `aiDbContext.ts` ใช้ร่วมกัน
3. cap `MAX_CONTEXT_CHARS` พิจารณายก 3500→4500 (รองรับ rounds+schedule) แต่ต้องเผื่อคำตอบ — ตรวจ handoff
4. คง cache TTL 7 นาที + `invalidateDbContext()` เดิม
**ห้ามแตะ:** cart/order/checkout, EF, model routing
**Test:** เพิ่ม `src/__tests__/aiDbContextParity.test.ts` (rounds/schedule ปรากฏใน context, cap ≤ เพดาน, fail = '' เมื่อดึงไม่ได้) · รัน `npm run typecheck` + `npm run lint` + `npm run test`
**Ledger:** ไม่มี migration → ยืนยัน `migration list` ยัง 242/242 (read-only)
**เอกสาร:** `BMB_MASTER_STATUS.md` (R159) + `BMB_WORK_QUEUE.md` (เพิ่ม R159) + `BMB_CHANGELOG.md` (append R159)
**Commit/Push:** atomic `git add <files>` → commit `R159: client AI context parity (rounds+schedule+status)` → push
**Owner live test:** เปิด `/talk-to-bite` → ถาม "รอบส่งวันนี้" / "พรีออเดอร์วันไหนได้" → ต้องได้ข้อมูลรอบ/ปฏิทินจริง (ตรงกับ server)

---

### ▶ Phase 2 (P0) — Upsell Config → AI Context (G7)
**เป้าหมาย:** AI เห็น upsell products ที่แอดมินตั้ง (ไม่ใช่แค่ cross-sell coupon)
**ไฟล์:** `src/components/ai/TalkToBite.tsx` (`composeRealContext` บรรทัด 792-836) + helper ใหม่ `src/lib/aiUpsellContext.ts` (pure)
**การเปลี่ยนแปลง:**
1. สร้าง `aiUpsellContext.ts`: `buildUpsellContext(cartProducts, catalog, cfg)` → คืนบรรทัด "เมนูที่แนะนำเพิ่ม (จาก upsell_config): ชื่อ x ราคา" (ดึงจาก `resolveUpsellProducts`)
2. ใน `composeRealContext()`: อ่าน `getBusinessSettings()[UPSELL_CONFIG_KEY]` (async — เปลี่ยน compose ให้ async หรือ cache ที่ useBiteAIStore) → inject บรรทัด upsell
3. คง `buildCrossSellPrompt()` (PRE_ORDER↔SAME_DAY) ไว้ตามเดิม — upsell เป็น layer เพิ่ม
**ห้ามแตะ:** cart/order/checkout, `upsellConfig.ts` logic, EF
**Test:** `src/__tests__/aiUpsellContext.test.ts` (config auto/manual/perProduct → บรรทัดถูกต้อง, ว่าง = '' ) · typecheck/lint/test
**Ledger:** ไม่มี migration
**เอกสาร:** 3 ไฟล์ canonical (R160)
**Commit/Push:** `R160: wire upsell_config into AI context`
**Owner live test:** ตั้ง upsell ใน `/admin/products` → แท็บ แอดออน&อัพเซล → เปิด `/talk-to-bite` → AI แนะนำเมนูตาม config

---

### ▶ Phase 3 (P0) — Fix Outdated Prompt Data (G8)
**เป้าหมาย:** ลบข้อมูลเก่าออกจาก prompt ใช้ dynamic จาก DB
**ไฟล์:** `src/lib/aiService.ts` (SYSTEM_PROMPT บรรทัด 47-78) + `supabase/functions/_shared/shopContext.ts` (SHOP_FACTS บรรทัด 22-29)
**การเปลี่ยนแปลง:**
1. `aiService.ts`: ลบ "Omise" → ใช้ `payment_methods` จาก settings (QR เท่านั้นจนกว่า Omise approved); ลบ "morning/midday/evening" + "5km radius" ให้มาจาก context แทน
2. `shopContext.ts`: SHOP_FACTS ให้คง "07:00-20:00" เป็น fallback แต่ STORE STATUS (สด) ชนะเสมอ (มีอยู่แล้ว) — เพิ่มหมายเหตุให้ชัดว่า status สด = authority
3. `aiToolCalling.ts`: tool descriptions อ้าง schema จริง (ตรวจ `getProducts`/`getOrder` signature)
**ห้ามแตะ:** model routing, cart/order
**Test:** อัปเดต `aiGuardrails.test.ts` / `aiDbContext.test.ts` ถ้ามี assert เก่า · typecheck/lint/test
**Ledger:** ไม่มี migration (client) — EF `shopContext` เปลี่ยน → **deploy `social-ai-worker`** (รอ Owner อนุมัติ deploy)
**เอกสาร:** 3 ไฟล์ canonical (R161)
**Commit/Push:** `R161: remove outdated prompt data, use DB-driven context`
**Owner live test:** ถาม AI เรื่องการชำระเงิน/รอบส่ง → ต้องไม่พูดถึง Omise/รอบตายตัว

---

### ▶ Phase 4 (P1) — Order Memory Injection in Social AI Worker (G2)
**เป้าหมาย:** AI ตอบ Facebook/Messenger ได้จาก order history จริง + cancel/modify
**ไฟล์:** `supabase/functions/social-ai-worker/index.ts` (`processEvent` บรรทัด 955-1077)
**การเปลี่ยนแปลง:**
1. หลัง `orderHistoryPrompt` (บรรทัด 965) — inject เข้า `draftSystem` (บรรทัด 1065-1077) ด้วย `orderHistoryPrompt` (มีอยู่แล้วแต่ยังไม่ได้ใส่ใน template ตรวจให้แน่)
2. ยืนยัน `runModifyIntake` (511-593) + cancel path (1029-1036) ถูกเรียกใน `processEvent` (มีอยู่แล้ว — ตรวจ wiring ครบ)
3. เพิ่ม CLASSIFY enum `order_cancel`/`order_modify` (มีใน `CLASSIFY_SCHEMA` บรรทัด 243 แล้ว — ยืนยัน)
**ห้ามแตะ:** model routing, cart/order RPC, identity spine
**Test:** `src/__tests__/r97SocialOrderMemory.test.ts` (มีอยู่ — อัปเดตถ้าจำเป็น) + source-contract · typecheck:functions/lint/test
**Ledger:** ไม่มี migration ใหม่ (ใช้ 205 เดิม)
**Deploy:** `social-ai-worker` (รอ Owner)
**เอกสาร:** 3 ไฟล์ canonical (R162)
**Owner live test:** Messenger "ยกเลิกออเดอร์ #BMB-xxx" → ระบบยกเลิกผ่าน canonical · "แก้เป็น..." → ถามยืนยันก่อน

---

### ▶ Phase 5 (P1) — Memory Continuity: Guest + Cross-device (G3, G6)
**เป้าหมาย:** guest มี continuity บ้าง + cross-device ดีขึ้น
**ไฟล์:** `src/lib/aiServerMemory.ts` + `src/components/ai/TalkToBite.tsx` (guest path)
**การเปลี่ยนแปลง:**
1. ตรวจ guest: guest ไม่มี server sync (ถูกต้องตาม R63) — แต่ให้ local `aiMemory` + sessionStorage handoff ทำงานเต็ม (มีอยู่แล้ว)
2. authenticated: ยืนยัน `hydrateMemoryFromServer` + `fetchSocialTimelineForWeb` ทำงานครบ (มีอยู่แล้ว)
3. เพิ่ม fallback: server timeline ไม่มี → ใช้ sessionStorage timeline (มีอยู่แล้ว 816-833)
**หมายเหตุ:** PSID→customer_id (F-B3) **เลื่อนออก** ตาม plan เดิม — บันทึกใน out-of-scope
**Test:** `aiServerMemory.test.ts` + `contracts_203_204_ai_memory.test.ts` (มีอยู่) · typecheck/lint/test
**Ledger:** ไม่มี migration
**เอกสาร:** 3 ไฟล์ canonical (R163)
**Owner live test:** ล็อกอินบัญชีเดียวกัน� 2 เครื่อง → แชท → เครื่องที่ 2 เห็นบริบทต่อเนื่อง

---

### ▶ Phase 6 (P2) — Persona Dedup Hardening (G4)
**เป้าหมาย:** ลดความเสี่ยง drift ของ persona/ guardrail ที่ก๊อปไว้ 3 ที่
**ไฟล์:** `src/lib/bitePersona.ts` (SoT) + test `socialAiContinuity.test.ts`
**การเปลี่ยนแปลง:**
1. คง SoT ไว้ที่ `bitePersona.ts` (web) — EF mirror ยังเป็นคำแยก (จำเป็น: EF bundle)
2. ขยาย `socialAiContinuity.test.ts` ให้ครอบ `VOICE_MODE_DIRECTIVE` ด้วย (ตอนนี้เช็ค persona เท่านั้น)
3. เพิ่ม comment cross-reference ให้ชัด (web ↔ EF mirror)
**ห้ามแตะ:** EF logic, model routing
**Test:** อัปเดต `socialAiContinuity.test.ts` · typecheck/lint/test
**Ledger:** ไม่มี migration
**เอกสาร:** 3 ไฟล์ canonical (R164)
**Owner live test:** เสียง/แชทตอบคำลงท้าย "ครับ" ทุกช่องทาง

---

### ▶ Phase 7 (P2) — Tenant Scoping (F-TEN1) — บนพื้นฐาน context ที่สมบูรณ์
**เป้าหมาย:** public storefront reads + AI context กรองด้วย tenant/brand
**สำคัญ:** ทำ **หลัง** Phase 1-6 เสร็จเท่านั้น (context ต้อง complete ก่อน)
**ไฟล์:** helper ใหม่ `src/lib/tenantScopedReads.ts` + แก้ `bmbAdminApi_products.ts`/`bmbAdminApi_settings.ts`/`storeFront.ts` ใช้ helper + `aiDbContext.ts`/`shopContext.ts` รับ brandId
**การเปลี่ยนแปลง:**
1. สร้าง tenant-scoped read helpers (อ่าน brand_id จาก `resolvedBrandStore`/`platformConfig`)
2. แทน fallback reads ทั้งหมดให้ใช้ helper
3. `aiDbContext.ts` + `shopContext.ts` รับ `brandId` → filter ทุก query
4. migration ใหม่: `social_events.brand_id` + `customer_channel_identities.brand_id` (ถ้าทำ social tenant)
**ห้ามแตะ:** cart/order/checkout, model routing, migration เดิม
**Test:** RLS + contract (self-register) + parity · typecheck:functions/lint/test
**Ledger:** migration ใหม่ → apply + `migration list` ยืนยัน + backup
**เอกสาร:** 3 ไฟล์ canonical (R165)
**Owner live test:** สร้าง Cry Me Baby tenant → `?brand=crymebaby` → เห็นเมนู/ราคา/AI ของ Cry Me Baby แยกจาก BMB สนิท

---

### ▶ Phase 8 — Cross-Workstream Regression & Closure
- [ ] รัน full: `npm run typecheck` · `npm run lint` · `npm run test` · `npm run build`
- [ ] ledger verify เท่ากับ production
- [ ] อัปเดต `BMB_MASTER_STATUS.md` (สถานะรวม) + `BMB_WORK_QUEUE.md` (ลบงานที่ปิด) + `BMB_CHANGELOG.md` (สรุป R159-165)
- [ ] รายงาน changed files / tests / evidence / commit
- [ ] Owner live test สุดท้าย

---

## 4. DEPENDENCY GRAPH

```
Phase 0 (bootstrap) ──► Phase 1 (context parity) ──► Phase 2 (upsell) ──► Phase 3 (prompt data)
                                                              │
                                                              ▼
Phase 4 (order memory) ──► Phase 5 (memory continuity) ──► Phase 6 (persona) ──► Phase 7 (TENANT)
                                                                                      │
                                                                                      ▼
                                                                              Phase 8 (regression)
```

**บล็อก:** Phase 7 ต้อง�อ Phase 1-6 (context ต้องสมบูรณ์ก่อน tenant)

---

## 5. VALIDATION PLAN (ทุก Phase)
1. `npm run typecheck` = 0 errors
2. `npm run lint` = pass
3. `npm run test` (vitest) = 0 fail (เทสใหม่/อัปเดตครบ)
4. `npm run build` = pass
5. ledger: `supabase migration list --linked` เท่ากับ production (ถ้ามี migration)
6. commit atomic + push
7. อัปเดต 3 เอกสาร canonical
8. Owner live test → LIVE_VERIFIED

---

## 6. OUT OF SCOPE (บันทึกไว้ ไม่แก้ในแผนนี้)
- PSID→customer_id mapping (F-B3) — เลื่อนตาม plan เดิม
- Model routing / TASK_POLICY — ห้ามแตะ
- cart/order/checkout/payment — ห้ามแตะ
- LINE/IG native support
- Coupon stacking (C-3), multi-branch zone conflict (C-2)

---

## 7. OPEN QUESTIONS (ต้องตอบก่อนเริ่ม Phase 7 เท่านั้น)
1. `social_events`/`customer_channel_identities` มี `brand_id` column อยู่แล้วหรือยัง (ต้อง probe DB จริง) — ถ้าไม่มี ต้องสร้าง migration ใหม่ใน Phase 7
2. `get_ai_memory`/`save_ai_memory` RPC contract รองรับ tenant อยู่แล้วหรือไม่ (อยู่ใน EF ไม่ใช่ src — ต้อง probe)

---

## 8. หมายเหตุการอัปเดตเอกสาร (สำคัญ)
แผนนี้จะ **ถูก implement โดย agent ที่มีสิทธิ์เขียนไฟล์** — เมื่อทำแต่ละ Phase ให้:
- เพิ่มรายการ R159..R165 ลง `docs/BMB_WORK_QUEUE.md` (สถานะ LIVE_TEST_PENDING)
- อัปเดต `docs/BMB_MASTER_STATUS.md` ด้วย gate result จริง
- append `docs/BMB_CHANGELOG.md` ทุกครั้งที่ CODE_CLOSED + GATES PASS
- อัปเดต `docs/BMB_AI_WORKING_STATE.md` เมื่อ architecture/rules เปลี่ยน (Phase 7 tenant)