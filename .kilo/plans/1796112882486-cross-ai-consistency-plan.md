# Cross-AI Consistency Closure Plan (R166) — ข้อมูลตรงกันทุก AI ทุกช่องทาง

> สถานะ: PLANNING — พร้อม implement (implementation-capable agent รัน)
> วันที่: 2026-12-01 · BASELINE: HEAD = origin/main (R165) · ledger 242/242
> ต่อเนื่องจาก: R159–R165 (AI context closure) · plan เดิม `1796088339272-ai-context-closure-plan.md`
> เกณฑ์ Owner 4 ข้อ + UNIVERSAL_MASTER_AI_RULES (อ่าน bootstrap 6 ไฟล์ก่อนเริ่ม session ทุกครั้ง)

---

## 0. บทสรุป (อ่านก่อน)

**คำสั่ง Owner:** "ข้อมูลต้องตรงกันทุก AI ที่ตอบลูกค้าทั้งระบบออโตโมชั่น ตั้งแต่โพส ตอบถามในโพส ในข้อความ สรุปออเดอร์ส่งต่อตะกร้า และเว็บ ทำงานต่อเนื่องกัน"
**ผลตรวจ (audit) พบว่า order-window / cart link / `?s=` context / persona ตรงกันแล้ว — ขาดเพียง `upsell_config` ที่ client (เว็บ) มี (R160) แต่ server (social-ai-worker, social-post-worker) ไม่มี → ต่างกันตาม channel**
**Owner ยืนยัน:** inject upsell_config ทุกช่องทาง (รวมโพสต์สาธารณะ)

**กฎเหล็ก:** ห้ามแตะ cart/order/checkout/payment RPC, model routing (`aiPolicy.ts`/`ai-proxy`), migration เดิม, RLS, `orderVocabulary`
**Atomic:** ทีละไฟล์/ทีละ Phase · ทุก Phase: code → test (tsc/lint/vitest) → ledger เท่ากับ production → อัปเดตเอกสาร → commit/push → Owner live test

---

## 1. หลักฐาน Consistency Audit (file:line)

| ช่องทาง | ไฟล์ | Context | Order-window | Upsell | Persona |
|---|---|---|---|---|---|
| เว็บแชท | `aiService.ts`→`aiDbContext.ts` | aiDbContext | ✅ R165 `assessProductWindows` | ✅ R160 | `bitePersona.ts` |
| คอมเมนต์ FB / Messenger | `social-ai-worker/index.ts:1057` | `shopContext.ts` | ✅ R100 `filterCatalogByOrderWindow` | ❌ ขาด | `BITE_PERSONA_SEGMENT` |
| โพสต์เจน | `social-post-worker/index.ts:348` | `shopContext.ts` | ✅ R100 | ❌ ขาด | `BITE_PERSONA_SEGMENT` |
| ลิงก์ตะกร้า | `socialOrderIntake.encodeCartParam` ↔ `cartDeepLink.decodeCartParam` | v1 `{id,q}` / v2 `{id,q,mods,lm}` | — | — | MATCH |
| `?s=` context | `encodeContextParam {v:1,src,t}` ↔ `socialHandoff.decodeSocialContextParam` | — | — | MATCH |

**สรุป:** divergence เดียว = **upsell_config ไม่มีใน server** (`grep upsell_config` ใน `supabase/functions` = 0 ผล)

---

## 2. แผนทำงาน (Phased, atomic)

### ▶ Phase 0 — Bootstrap & baseline
- [ ] อ่าน bootstrap 6 ไฟล์ (AI_ENTRYPOINT → UNIVERSAL_MASTER_AI_RULES → 4 เอกสาร docs)
- [ ] `git status -sb` + `git log --oneline -3` ยืนยัน HEAD = origin/main, tree สะอาด (มีแค่ plan files untracked)
- [ ] รายงาน baseline แล้วจบ Phase 0

### ▶ Phase 1 (P0) — Single-source upsell pure logic (ย้ายไป _shared)
**เป้าหมาย:** pure logic อยู่แหล่งเดียว ใช้ได้ทั้ง client/EF (เหมือน `storeStatusLines.ts`)
**ไฟล์:**
1. ใหม่ `supabase/functions/_shared/upsellConfig.ts` — ย้าย pure จาก `src/lib/upsellConfig.ts` ทั้งหมด (DEFAULT_UPSELL_CONFIG, UPSELL_CONFIG_KEY, parseUpsellConfig, getPerProduct, resolveUpsellProducts, crossSellDecision, types) — ไม่มี Deno/DOM API
2. `src/lib/upsellConfig.ts` → เปลี่ยนเป็น `export * from '../../supabase/functions/_shared/upsellConfig.ts'` (คง import path เดิมทุกไฟล์ที่ใช้ `@/lib/upsellConfig` ได้ครบ)
3. ใหม่ `supabase/functions/_shared/aiUpsellContext.ts` — ย้าย `buildUpsellContext` จาก `src/lib/aiUpsellContext.ts` มาไว้ที่นี่ (import resolveUpsellProducts จาก `./upsellConfig.ts`)
4. `src/lib/aiUpsellContext.ts` → `export * from '../../supabase/functions/_shared/aiUpsellContext.ts'`
**ห้ามแตะ:** logic ใน `orderBuilderStore.ts`/`AddonCrossSellStrip.tsx`/ฯลฯ (ยัง import จาก `@/lib/upsellConfig` เดิม = re-export)
**Test:** รัน `r152AddonUpsellTab.test.ts` + `aiUpsellContext.test.ts` (ต้อง 0 fail เพราะ re-export เหมือนเดิม) · typecheck/lint
**Ledger:** ไม่มี migration
**เอกสาร:** 3 ไฟล์ canonical (R166)
**Commit/Push:** `R166a: single-source upsell pure logic (_shared) + src re-export`
**Owner live test:** ยังไม่เห็นผล (Phase 3 ที่เห็นผล) — ตรวจแค่เว็บยังแนะนำ upsell เหมือนเดิม

### ▶ Phase 2 (P0) — Wire upsell เข้า server AI (social-ai-worker + social-post-worker)
**เป้าหมาย:** server inject upsell_config เหมือนเว็บ (ทุกช่องทาง)
**ไฟล์:** `supabase/functions/social-ai-worker/index.ts` + `supabase/functions/social-post-worker/index.ts`
**การเปลี่ยนแปลง:**
1. social-ai-worker: หลัง `shopCtx` (บรรทัด 1057) — อ่าน `upsell_config` จาก settings ที่ `getShopContext` เคย fetch (หรือ fetch `business_settings?key=eq.upsell_config` แยก) → `parseUpsellConfig` → catalog จาก `shopCtx` (มี `products`) → `buildUpsellContext(cartProducts, catalog, cfg)` → inject เข้า `draftSystem` (หลัง `crossSellPrompt` บรรทัด 1077)
   - cartProducts: จาก `intakeSummaryNames`/matched products ของ event (ถ้ามี) — ถ้าไม่มีตะกร้า (คอมเมนต์ใหม่) = ใช้ featured หรือ ไม่ inject (แล้วแต่ config)
2. social-post-worker: inject เข้า prompt เดียวกัน (โพสต์เจนไม่มีตะกร้า → ใช้ featured/manual ตาม config)
**ห้ามแตะ:** model routing, cart/order RPC, identity spine, `filterCatalogByOrderWindow`
**Test:** เพิ่ม source-contract ใน `socialAiContinuity.test.ts` (ยืนยัน worker โหลด `upsell_config` + เรียก `buildUpsellContext`) · typecheck:functions/lint/test
**Ledger:** ไม่มี migration
**Deploy:** `social-ai-worker` + `social-post-worker` (รอ Owner อนุมัติ deploy)
**เอกสาร:** 3 ไฟล์ canonical (R166)
**Commit/Push:** `R166b: inject upsell_config into social-ai-worker + social-post-worker`
**Owner live test:** Messenger "มีอะไรแนะนำเพิ่ม" → AI แนะนำตาม upsell_config (ตรงเว็บ)

### ▶ Phase 3 (P0) — Cross-AI parity test + regression + closure
**เป้าหมาย:** มี test คุมว่า AI ทุกช่องทางใช้ข้อมูล/กติกาชุดเดียวกัน
**ไฟล์:** ใหม่ `src/__tests__/crossAiConsistency.test.ts`
**Test cases:**
1. ทุก surface อ้าง `assessProductWindows` (order-window) — web `aiDbContext` + server `shopContext`
2. ทุก surface inject `buildUpsellContext` — `TalkToBite.tsx` + `social-ai-worker` + `social-post-worker`
3. persona ตรง (`BITE_PERSONA_TH` web + `BITE_PERSONA_SEGMENT` EF) — reuse socialAiContinuity
4. cart link v1/v2 + `?s=` {v:1,src,t} round-trip (reuse)
5. ไม่มี surface ใด hardcode "Omise"/รอบตายตัว (กวาด prompt)
**Regression:** `npm run typecheck` · `npm run lint` · `npm run test` (เต็ม) · `npm run build`
**Ledger:** verify 242/242 (ไม่มี migration)
**เอกสาร:** อัปเดต `BMB_MASTER_STATUS.md`/`BMB_WORK_QUEUE.md`/`BMB_CHANGELOG.md`/`BMB_AI_WORKING_STATE.md` (R166)
**Commit/Push:** `R166c: cross-AI consistency parity test + regression`
**Owner live test สุดท้าย:** เทียบ 4 ช่องทาง (เว็บ / คอมเมนต์โพสต์ / Messenger / โพสต์เจน) → ข้อมูลเมนู/ราคา/รอบ/upsell ตรงกัน

---

## 3. DEPENDENCY GRAPH
```
Phase 0 → Phase 1 (single-source) → Phase 2 (server wire) → Phase 3 (parity test + regression)
```
**บล็อก:** Phase 2 ต้อง Phase 1 (ต้อง�ี _shared helper ก่อน wire)

---

## 4. VALIDATION (ทุก Phase)
tsc 0 · lint pass · vitest 0 fail · build pass · ledger 242/242 · commit atomic + push · อัปเดต 3 เอกสาร · Owner live test

## 5. OUT OF SCOPE
- Model routing / TASK_POLICY, cart/order/checkout/payment, migration เดิม, RLS
- Tenant F-TEN1 (ยัง GATED — brand flag OFF)
- aiToolCalling.ts (legacy tool-calling path ไม่ใช่เส้นทางหลักของ TalkToBite — บันทึกไว้ ห้ามแตะในแผนนี้)

## 6. OPEN QUESTIONS
1. ค่าเริ่มต้น upsell เมื่อไม่มีตะกร้า (คอมเมนต์/โพสต์ใหม่) = ใช้ featured หรือไม่ inject? (ข้อ 2 ระบุ: featured/manual ตาม config — ยืนยันได้ ถ้า Owner ต้องการ)
2. ต้อง deploy `social-ai-worker`+`social-post-worker` (EF) — รอ Owner อนุมัติ deploy ตามแผน

---

## 7. หมายเหตุ
แผนนี้ถูก implement โดย agent ที่มีสิทธิ์เขียนไฟล์ — ทำแต่ละ Phase แล้วอัปเดต `BMB_WORK_QUEUE.md`/`BMB_MASTER_STATUS.md`/`BMB_CHANGELOG.md`/`BMB_AI_WORKING_STATE.md` ด้วย gate result จริง