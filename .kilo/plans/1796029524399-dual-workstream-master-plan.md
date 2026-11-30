# MASTER PLAN — BITE ME BABY Dual Workstream (Storefront UI/UX + BITE Intelligence)

> สถานะ: AUDIT + PLANNING ONLY — ยังไม่ริ่ม Implementation ใด ๆ (รอ Owner อนุมัติ)
> วันที่: 2026-11-30 · BASELINE: R154 / migrations 238 / HEAD = origin/main
> เกณฑ์ตรวจงาน (Owner 4 ข้อ): (1) หลักฐานจริง Call Site+Data Flow (2) ความสัมพันธ์ UX–AI (3) รักษาของเดิม (4) ลำดับงาน UI/AI คู่ขนาน
> อัปเดตล่าสุด: Payment=QR เท่านั้น · Category banner=ภาพเมนูจริง+gradient · PSID เลื่อนออก · เจอ defect สร้าง tenant (ambiguous id) · Cry Me Baby จะเพิ่มใน DB

---

## 1. REPOSITORY BASELINE
- สาขา/HEAD: `main` · งาน R154 (Add-on Library, migration 238) · ledger 238/238 (Owner apply 2026-11-30)
- Working tree: ใช้ `git status -sb` ยืนยันก่อนเริ่มทุก Phase (กฎ 15.5)
- Source of Truth hierarchy: Actual Code > DB/Migration > API/EF > Tests > Docs
- Canonical docs: `docs/BMB_MASTER_STATUS.md` (state) · `BMB_WORK_QUEUE.md` (งานค้าง) · `BMB_CHANGELOG.md` (ประวัติ) · `BMB_AI_WORKING_STATE.md` (กติกา) · `BMB_MASTER_PRODUCT_SPEC.md` (ข้อกำหนด)

## 2. BOOTSTRAP RULES CONFIRMATION
1. พบไฟล์กฎ: `AI_ENTRYPOINT.md`, `UNIVERSAL_MASTER_AI_RULES.md`, `docs/BMB_AI_WORKING_STATE.md`, `docs/BMB_MASTER_STATUS.md`, `docs/BMB_WORK_QUEUE.md`, `docs/BMB_MASTER_PRODUCT_SPEC.md`, `README.md` + `.clinerules/.roorules`
2. อ่านแล้ว: ทั้งหมดข้างต้น (bootstrap ครบ)
3. กฎสำคัญ: NO EVIDENCE=NOT DONE · SKIPPED≠PASS · ห้ามลด scope/แก้ข้อกำหนดเอง · Atomic execution (ห้าม macro) · Source of Truth = code · อัปเดตเอกสารทุก session · encoding UTF-8
4. ลำดับความสำคัญ: UNIVERSAL (HOW) > WORK_STATE (WHERE) > PRODUCT_SPEC (WHAT) > Actual Code (truth)
5. กฎขัดแย้ง: ไม่พบการขัดกันที่กระทบงานนี้
6. Current Source of Truth: `docs/BMB_MASTER_STATUS.md` (R154) + Actual Code

## 3. EXECUTIVE SUMMARY
- ระบบหลักพร้อมสูง (R154, 238 migrations, commerce canonical เส้นเดียว, AI มี shared core `ai-proxy` เดี่ยว)
- ช่องว่างหลัก 4 ด้าน:
  1. Storefront (A): หน้า `/` เป็น full-screen AI landing → ขัดเป้าหมาย "ไม่บังคับเริ่มด้วย AI"; category nav ยังเป็น text chip ไม่มี visual banner; Theater เป็น inline อยู่แล้วแต่ยังไม่มีโหมด preview/peek
  2. BITE (B): มี 2 context builder (client 3500 ตัวอักษร/7min vs server 5000/5min) → ความสด/ขนาดข้อมูลไม่เท่ากันตาม channel; persona ซ้ำแต่ถูก sync ด้วย test (ควบคุมได้); memory แบบ local+server + guest ไม่ซิงก์; PSID→customer mapping ยัง NOT VERIFIED (เลื่อนออกนอกรอบนี้)
  3. Shared/Tenant: public storefront reads (business_settings/store_front/products) ไม่มี tenant filter → ความเสี่ยง Cry Me Baby เห็น cross-tenant (P1 isolation)
  4. **Tenant creation defect (NEW 2026-11-30):** สร้าง tenant ขึ้น `column reference "id" is ambiguous` — root cause: RPC ประกาศ `RETURNS TABLE(id ...)` (OUT variable `id`) แต่ยังใช้ `id` แบบไม่มี qualifier ใน SQL (รายละเอียด F-TEN2) → บล็อกการสร้าง Cry Me Baby
- Payment (RESOLVED 2026-11-30): ใช้ QR PromptPay เท่านั้น (ร้านเปิดแล้ว) · Omise = สำรอง รออนุมัติจาก Omise · Bank Transfer ไม่ใช้ · โค้ดมีสายบัตร/bank_transfer แต่ inactive → ปรับ copy ให้แสดงเฉพาะ QR
- Category banner (RESOLVED): ใช้ภาพเมนูจริงที่แอดมินเลือก (`product.image_url`) + gradient
- ผล: ทำ UI ได้ทันทีเป็นส่วนใหญ่; AI ที่ต้องรอ = context parity + tenant scoping + payment copy; งาน UI และ AI Foundation คู่ขนานได้เมื่อไม่มี dependency

## 4. WORKSTREAM A — STOREFRONT AUDIT (หลักฐาน file:line)
- Route map (`src/App.tsx`): `/`=`TalkToBiteHomePage` (full-screen AI, :279) · `/shop`=`HomePage` (:280) · `/menu` (`MenuPage` :286) · `/cart` (:287) · `/checkout` (:288) · `/track(/:n)` (:289-290) · `/talk-to-bite` (:324) · `/ai-chat`→redirect (:325)
- Homepage `/shop` section order (`HomePage.tsx:457-666`): 1) `FoodTheater` (:470) 2) `StoreStatusStrip` (:475) 3) search+category chips (:477-535) 4) `FloatingAdBanners` (:538) 5) Popular carousel (:545) 6) Same-day (:558) 7) Pre-order (:579) 8) `CategorySections` (:615) 9) Review carousel (:621) 10) Promo strip (:640) 11) referral (:642) + FloatingCart/StickyCartBar (:664)
- Dead/ซ้ำ: `BiteHero.tsx` (ไม่ได้ใช้, :4) · `MarketingFeedSection` disabled (`HomePage.tsx:635`) · `VerifiedReviewsSection` ถูก consolidate
- Theater (`FoodTheater.tsx`): เป็น inline section ไม่ใช่ full-screen (CSS `index.css:2312-2325`); ปิด/เปิดได้ (`theaterPreferences.ts:14-31`); CTA ไป Talk to Bite ผ่าน `useBiteAIStore.openChat` (:203-208) — BITE ตัวเดียวกัน; picks จาก `getDailyTheaterPicks` + admin `is_theater_carousel` (:105-116)
- Category nav: single source `buildHeadingGroups` (`catalogStructure.ts:79-94`) ใช้เหมือนกันทั้ง `/shop` และ `/menu`; เรียงตาม `categoryDisplayRank` (alias hardcode :62-77); chip เป็น emoji+ชื่อ (`HomePage.tsx:530`); ไม่มี banner image / full-width (ProductCategory ไม่มีฟิลด์ banner)
- Product discovery: `FoodMenuCard` (`/menu`), `HomeProductCard` (`/shop`), `TheaterHeroCard`/`RecommendationCard` (theater); ข้อมูลจาก `products` + `menu_schedule` + `reviews`; addons จาก `product.addons[]` ใน `OrderBuilderModal.tsx:185-247`
- Commerce (canonical): `runOrderBuilder` (`orderEntry.ts:73-111`) → `cartStore.addItem` (`cartStore.ts:144-193`) → hydrate/deep-link `Layout.tsx:69-211` → `CheckoutPage` → RPC `create_order_with_items_i` (server re-price)
- Responsive/a11y: Header drawer/BottomNav (`Header.tsx`, `BottomNav.tsx`), carousel padding ตาม breakpoint (`index.css:2469-2476`), prefers-reduced-motion, LoadingSpinner/LoadErrorBanner, empty states ครบ

## 5. WORKSTREAM B — BITE INTELLIGENCE AUDIT (หลักฐาน file:line)
- Persona SoT: `BITE_PERSONA_TH` (`bitePersona.ts:12-24`) + `MASCOT_TH/BRAND_TH/BANNED_MASCOT_NAMES/normalizeBrandNames` (`brandName.ts:16-95`); mirror server `BITE_PERSONA_SEGMENT` (`_shared/shopContext.ts:32-48`) sync ด้วย `socialAiContinuity.test.ts`; ฝังใน `aiService.ts:57`, `aiToolCalling.ts:149`, `ai-proxy/index.ts:517`
- Context builders (สำคัญ): client `getDbContextPrompt` (`aiDbContext.ts:230-246`, cap 3500 `:23`, TTL 7min `:26`) vs server `getShopContext` (`_shared/shopContext.ts:421-555`, cap 5000) → ขนาด/ความสดไม่เท่ากัน; table: products/categories/promotions/business_settings/rounds/menu_schedule
- Memory: local `aiMemory.ts` (prefix `bmb_ai_memory_` :33, last 50 msg :69-84, last 20 orders :122-137) + server `aiServerMemory.ts` (`get_ai_memory`/`save_ai_memory` :26-36, merge :54-67, hydrate :70-74); social `socialHandoff.ts` (sessionStorage `bmb:social-handoff` :92-151, `?s=` decode :51-66) + `socialTimelineClient.ts` (`social_timeline_for_web` :21-37)
- Identity: `aiService.ts` session guard :170-191; guest ไม่มี server sync; PSID→customer_id NOT VERIFIED (อยู่ใน EF ไม่ใช่ src)
- Recommendation: AI `getMenuRecommendations` (`aiService.ts:444-516`) · rule `resolveUpsellProducts`/`crossSellDecision` (`upsellConfig.ts:98-132`) · presentation `recommendReason` (`theaterReasons.ts:37-75`, จาก real signals เท่านั้น) · upsell threshold `useBiteAIStore.ts:69-98` — แยกประเภทชัด, ไม่มี hardcoded โปร
- Channel shared-core vs adapter: core = `ai-proxy` + `_shared/aiPolicy.ts` (task→model) + guardrails; adapter = `socialHandoff`/`socialTimelineClient` (FB/Messenger), `VOICE_MODE_DIRECTIVE` (voice), `?s=`/`cartDeepLink` (cart handoff); model routing ต่างตาม task (ห้ามเปลี่ยนในรอบนี้)
- Mascot: `MascotBadge` (24 poses) + `bitePoseForState`/`chatStatusLabel` (`talkToBite.ts:39-91`) — reuse ได้

## 6. UX ↔ AI CONTEXT DEPENDENCY MATRIX
| UX Feature | Required AI/Data | Current Status | Gap | Dependency |
|---|---|---|---|---|
| Theater Preview (inline) | BITE identity (shared store) | READY (`useBiteAIStore`) | ไม่มีโหมด peek | ทำ UI ได้เลย |
| Talk to Bite (full) | AI session + memory | READY | guest memory ไม่ซิงก์ | ทำได้, รอ memory fix เล็กน้อย |
| Category Banner (visual) | Category data + product image | READY (ภาพเมนูจริง+gradient) | ไม่มี component banner | ทำ UI ได้เลย |
| Product Discovery | Product knowledge | READY | — | ทำได้ |
| Product Detail/Variant/Add-on | product.addons + schedule | READY | — | ทำได้ |
| Recommendation | product+cart context | READY (theaterReasons จริง) | — | ทำได้ |
| Promotion display | valid promotion data | READY | ต้อง resolve payment copy | รอ payment copy |
| Add to Cart | canonical cart | READY | — | ห้ามแก้ cart |
| Checkout | existing commerce | READY | — | ห้ามแก้ |
| Facebook handoff | customer/cart context | PARTIAL | PSID mapping NOT VERIFIED | เลื่อนออกนอกรอบนี้ |
| Tenant-safe storefront | tenant-scoped reads | GAP (P1) | public reads ไม่มี tenant filter | ต้องแก้ก่อน UI tenant |

สรุป: UI ทำได้ทันทีเกือบทั้งหมด; AI ที่ต้องรอ = (a) tenant scoping, (b) context parity, (c) payment copy; งาน UI คู่ขนานได้ในส่วนที่ไม่ชน 3 ข้อ

## 7. CURRENT ARCHITECTURE & DEPENDENCY MAP
- Browser(PWA) → `cartStore`/`aiService` → Supabase(PG+RLS) + `ai-proxy`(SSE) + `omise/stripe/create-checkout`
- AI shared core: `ai-proxy` + `_shared/aiPolicy.ts` + `_shared/shopContext.ts` + guardrails
- Commerce canonical: `runOrderBuilder`→`cartStore.addItem`→`CheckoutPage`→RPC `create_order_with_items_i`
- Tenant: `tenants`→`brands`→`branches` (RLS `is_tenant_admin`/`is_branch_admin`); `platformConfig`/`brandResolver`/`BrandProvider` (feature flag OFF)

## 8. CRY ME BABY — LIMITED ISOLATION FINDINGS
- Cry Me Baby ไม่มีในโค้ด (grep src = 0) → เป็น tenant ข้อมูลล้วน (สร้างผ่าน self-register m235) → ดี (ไม่มี code coupling)
- ความเสี่ยง P1: public storefront reads ไม่มี tenant filter: `getBusinessSettings` (`bmbAdminApi_settings.ts:10-18`), `getStoreFront` (`storeFront.ts:57-65`), `getProducts` fallback ทั้งหมด (`bmbAdminApi_products.ts:58-77`) → ถ้า UI ใหม่อ่านผ่านทางนี้ อาจ cross-tenant
- Global vs tenant: GLOBAL = `DEFAULT_PLATFORM_CONFIG` (`platformConfig.ts:112-140`); TENANT = `*Admin` APIs; BRAND = `brandResolver`/`resolvedBrandStore`; `FEATURE_BRAND_ROUTING` default OFF
- Owner จะสร้าง tenant/brand/branch ของ Cry Me Baby ใน DB เอง → ต้องรับ tenant_id/slug เพื่อยืนยัน isolation หลังเพิ่ม
- **อุปสรรคใหม่ (บล็อก):** การสร้าง tenant ล้มเหลว (F-TEN2) → ต้องแก้ RPC ก่อน จึงจะสร้าง Cry Me Baby ได้
- ข้อกำหนด: UI ใหม่ต้องอ่านผ่าน tenant-scoped path; shared component ต้องคง brand/branch-aware; ห้ามให้ BMB UI เปลี่ยน Cry Me Baby

## 9. SHARED COMMERCE PROTECTION
- ห้ามแตะ/ห้ามสร้างซ้ำ: `cartStore.ts`, `cartPersistence.ts`, `cartDeepLink.ts`, `cartSessionSync.ts`, `orderEntry.ts` (`runOrderBuilder`), `CheckoutPage.tsx`, `paymentGateway.ts`, RPC `create_order_with_items_i`, `orderPolicy`/`orderVocabulary`
- Reuse เท่านั้น; UI ใหม่เรียก `runOrderBuilder` เดิม; server-side re-price เป็น authority
- Payment (RESOLVED 2026-11-30): ใช้ QR PromptPay เท่านั้น (ร้านเปิดแล้ว) · Omise = สำรองรออนุมัติ · Bank Transfer ไม่ใช้ · โค้ด `paymentGateway.ts:31-33` มีสายบัตร/bank_transfer แต่ inactive → UI/AI copy แสดงเฉพาะ QR (F-PAY = ปรับ copy เท่านั้น, ไม่ลบโค้ด)

## 10. FINDINGS REGISTER
| ID | Pri | WS | Category | Current | Evidence | Expected | Impact | Recommendation | Dep | Risk | Test | Conf |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F-A1 | P1 | A | UX Gap | `/` = full-screen AI landing | `App.tsx:279` | `/` เป็น storefront, AI เป็น progressive | ขัดเป้าหมายไม่บังคับ AI | ย้าย landing เป็น storefront + preview | — | ต่ำ | route test | HIGH |
| F-A2 | P2 | A | UX Gap | Theater ไม่มีโหมด peek | `FoodTheater.tsx`, `index.css:2312` | preview/collapse + CTA | UX | เพิ่ม collapsed preview | F-A1 | ต่ำ | visual | HIGH |
| F-A3 | P2 | A | UX Gap | category เป็น text chip ไม่มี banner | `HomePage.tsx:530`, `CategorySections.tsx:173` | visual banner (ภาพเมนู+gradient) | discovery | `CategoryBannerNav` (ภาพ product + gradient) | — | ต่ำ | visual | HIGH |
| F-A4 | P3 | A | Duplication | BiteHero/MarketingFeed dead | `BiteHero.tsx:4`, `HomePage.tsx:635` | ลบ/ผูกใช้ | debt | cleanup | — | ต่ำ | — | HIGH |
| F-A5 | P3 | A | Tech debt | category order hardcode alias | `catalogStructure.ts:62-77` | DB display_rank | maintain | deprecate ขั้นยาว | — | ต่ำ | unit | MED |
| F-B1 | P2 | B | Duplication(controlled) | persona ซ้ำ 4 ที่ sync ด้วย test | `bitePersona.ts`, `shopContext.ts:32`, `aiService.ts:57` | SoT เดียว | ความเสี่ยงคลาด | คงไว้+ขยาย test sync | — | ต่ำ | sync test | HIGH |
| F-B2 | P1 | B | AI Context Gap | 2 context builder ขนาด/ความสดต่าง | `aiDbContext.ts:23-26` vs `shopContext.ts:421` | parity เดียวกัน | ตอบต่างตาม channel | รวม/ประสาน context | — | ปานกลาง | parity test | HIGH |
| F-B3 | P1 | B | Identity/Memory | guest ไม่มี server sync; PSID mapping ยังไม่ยืน | `aiMemory.ts`, `aiServerMemory.ts`, `socialHandoff.ts` | cross-channel identity | ข้อมูลลูกค้าปะปน | เลื่อนออกนอกรอบนี้ | — | สูง | e2e | MED |
| F-B4 | P3 | B | Recommendation | แยกประเภทดี | `upsellConfig.ts`, `theaterReasons.ts` | คงไว้ | — | รักษา, ไม่สร้างใหม่ | — | ต่ำ | unit | HIGH |
| F-B5 | P2 | B | Channel | shared core ดี, adapter ชัด | `ai-proxy`, `aiPolicy.ts`, `socialHandoff.ts` | คง core เดียว | — | รักษา, ห้ามแตะ model routing | — | ต่ำ | contract | HIGH |
| F-TEN1 | P1 | Shared | Security/Isolation | public reads ไม่มี tenant filter | `bmbAdminApi_settings.ts:10-18`, `storeFront.ts:57-65`, `bmbAdminApi_products.ts:58-77` | tenant-scoped | Cry Me Baby อาจเห็น cross-tenant | เพิ่ม tenant scoping ก่อน UI | — | สูง | RLS+contract | HIGH |
| F-TEN2 | P1 | Shared | Confirmed Defect (NEW) | สร้าง tenant ขึ้น `column reference "id" is ambiguous` | `235_tenant_self_register.sql:76` (`WHERE id=v_tenant_id`) + `079_tenant_crud_rpc_and_rls.sql:188` (`RETURNING id`) ชนกับ OUT var `id` จาก `RETURNS TABLE(id...)` | สร้าง tenant/brand สำเร็จ | บล็อก Cry Me Baby onboarding | migration ใหม่ (239) CREATE OR REPLACE แก้ `id` ให้มี qualifier (เช่น `WHERE public.tenants.id=...` / ใช้ alias/`#variable_conflict use_column`) — ห้ามแก้ 235/079 ที่ apply แล้ว | — | ปานกลาง | contract (self-register) | HIGH |
| F-PAY | P1 | Shared | Business Mismatch (RESOLVED) | code มีบัตร/bank vs Owner มี QR | `paymentGateway.ts:31-33` | copy ตรงระบบจริง (QR เท่านั้น) | ลูกค้าเข้าใจผิด | ปรับ copy UI/AI (ไม่ลบโค้ด) | — | ต่ำ | manual | HIGH |

## 11. TARGET HOMEPAGE SPEC (รออนุมัติ — ยังไม่สร้าง component)
- Section order เป้าหมาย: 1) Header/Nav 2) Theater Preview (collapsed, 1 hero + "ดูโรงละครเต็ม") 3) Visual Category Banner Nav (ภาพเมนูจริง + gradient + ชื่อ/ไอคอน) 4) Popular 5) Same-day 6) Pre-order 7) Category Sections 8) Reviews 9) Promo 10) Footer/CTA
- User journey: เข้าร้าน → เห็น category ทันที → เลือกหมวด/สินค้า → Theater preview เป็น highlight ไม่ใช่บังคับ → CTA "คุยกับ Bite" เต็มจอเมื่อต้องการ → add-to-cart เดิม → checkout เดิม
- Reuse: `HorizontalCarousel`, `HomeProductCard`, `CategorySections`, `buildHeadingGroups`, `FoodTheater` (ปรับ preview), `OrderBuilderModal`, `runOrderBuilder`, `cartStore`, `MascotBadge`
- ปรับ: `HomePage` (order), `FoodTheater` (preview mode), `CategorySections` (banner ใช้ product.image_url + gradient)
- ใหม่ (จำเป็นจริง): `CategoryBannerNav`, `TheaterPreview` (หรือ prop บน FoodTheater)
- Responsive: mobile-first, banner เป็น horizontal scroll, touch target ≥48px, reduced-motion

## 12. TARGET BITE INTELLIGENCE REQUIREMENTS
- Persona SoT เดียว (`bitePersona.ts`) + server mirror sync test (คงไว้)
- Context parity: ใช้ context เดียวกันทุก channel (หรือแจ้งความต่างที่ต้องการให้ชัด) — ปรับ `aiDbContext`/`shopContext` ให้ข้อมูล/ความสดใกล้เคียง
- Identity/memory: เลื่อน PSID mapping ออกนอกรอบนี้; คง guest sync fix ไว้ Phase ถัดไป
- Recommendation: คง `theaterReasons`/`upsellConfig` (ห้ามสร้าง Sales Agent ใหม่)
- Channel: คง shared core `ai-proxy`; adapter แยก; ห้ามเปลี่ยน model routing
- Mascot: reuse `MascotBadge` + state

## 13. TARGET ARCHITECTURE
- เดิมทั้งหมด; เพิ่มเฉพาะ: (a) tenant-scoped storefront read helper, (b) context parity ปรับเดิม, (c) `CategoryBannerNav`/`TheaterPreview` UI, (d) payment copy ให้ตรงระบบ (QR เท่านั้น), (e) migration 239 แก้ RPC ambiguous id
- ห้าม: cart/order/checkout/memory/AI service ใหม่

## 14. DEPENDENCY GRAPH
```
F-TEN2 (ambiguous id) ──► บล็อกการสร้าง Cry Me Baby (ต้องแก้ก่อน F-TEN1)
F-TEN1 (tenant scoping) ──► UI ที่อ่าน storefront ข้อมูล tenant
F-PAY (payment copy=QR) ──► Promotion/Checkout copy (UI+AI)
F-B2 (context parity) ──► Talk to Bite คุณภาพตอบต่อเนื่อง
F-B3 (identity/PSID) ──► เลื่อนออกนอกรอบนี้
F-A1 (landing) ──► F-A2 (theater preview)
F-A3 (category banner) ──► (อิสระ, ทำได้เลย)
```

## 15. PARALLEL vs SEQUENTIAL
- คู่ขนานได้ทันที: F-A1/A2/A3/A4 (UI) กับ F-B1/B4/B5 (AI รักษา) กับ F-TEN1 (ถ้าแยก branch)
- **ต้องทำก่อน (บล็อก):** F-TEN2 (แก้ RPC ambiguous id ก่อน) เพื่อให้สร้าง Cry Me Baby ได้; F-TEN1 ก่อน UI ที่แตะ tenant data; F-PAY ก่อน copy; F-B2 ก่อน Talk to Bite parity
- **เลื่อนออก (ตัดสิน 2026-11-30):** F-B3 PSID mapping (รอบนี้ไม่ทำ) · F-A5 (debt)
- ไม่จำเป็น/ห้าม: สร้าง cart/order/memory/AI ใหม่; เปลี่ยน model routing

## 16. MASTER ROADMAP (แต่ละ Phase: Objective/Scope/Files/Dep/Changes/Parallel/Blockers/ห้ามแตะ/Risk/Test/Acceptance/DoD/Regression/Rollback/Complexity)
- Phase 0 — Bootstrap & Baseline (DONE ในรอบนี้): อ่านกฎ+state+ตรวจ baseline. Complexity LOW
- Phase 1 — Audit Closure: ปิด NOT VERIFIED สำคัญ (context parity, Cry Me Baby DB state, payment copy). Files: อ่านเท่านั้น. Dep: —. Risk: ต่ำ. Test: evidence. DoD: findings register ครบ. Rollback: N/A. LOW
- Phase 2 — Target Spec & Architecture (DONE ในแผนนี้): spec + acceptance. LOW
- Phase 3 — Foundation Readiness: F-TEN2 (migration 239 แก้ RPC ambiguous id — บล็อกก่อน), F-TEN1 (tenant scoping), F-PAY (payment copy = QR เท่านั้น), F-B2 (context parity). Files: `supabase/migrations/239_*.sql` (ใหม่), `bmbAdminApi_settings.ts`,`storeFront.ts`,`bmbAdminApi_products.ts`,`aiDbContext.ts`,`shopContext.ts`,`paymentGateway`/copy. Dep: Phase1. ห้ามแตะ: cart/order/EF/model routing, migration 235/079 ที่ apply แล้ว. Risk: สูง (isolation). Test: RLS+contract(self-register)+parity. Acceptance: สร้าง tenant/Cry Me Baby สำเร็จ, แยกข้อมูลสมบูรณ์, copy=QR. MED-HIGH
- Phase 4 — Storefront UI/UX: F-A1..A4. Files: `App.tsx`,`HomePage.tsx`,`FoodTheater.tsx`,`CategorySections.tsx`,`catalogStructure.ts`,`types`, ใหม่ `CategoryBannerNav`/`TheaterPreview`. Dep: Phase3 (tenant). ห้ามแตะ: cart/checkout. Risk: ปานกลาง. Test: visual+route+responsive. MED
- Phase 5 — BITE Experience Integration: preview↔full continuity, context integration, mascot state. Files: `useBiteAIStore`,`TalkToBite`,`FoodTheater`. Dep: Phase3(B2). ห้ามแตะ: ai-proxy model routing. MED
- Phase 6 — Cross-Workstream Regression: UI+AI+commerce+tenant. Test: full regression. MED
- Phase 7 — Production Verification: real storefront/journey/AI/cart/tenant isolation. Dep: Owner. HIGH

## 17. MASTER REGRESSION CHECKLIST
- UI: homepage render, nav, category data, product/detail, theater preview, talk-to-bite entry, responsive, a11y, loading/empty/error
- BITE: persona, shop context, product knowledge, memory r/w, recommendation, cart context, channel consistency
- Commerce: pricing, variant/addon, cart add/remove/update, persistence, checkout, order creation, order window, payment(QR), delivery
- Tenant: BMB branding, Cry Me Baby branding, tenant data scope, brand/branch config, shared component, tenant create (self-register)
- Existing tests: vitest (278 files/3,205), contract replay 001→238, tts/ttbFlow e2e

## 18. AI DEV HANDOFF STRUCTURE
- ทุก Phase: อ่าน bootstrap+work-state ก่อน → อัปเดต MASTER_STATUS/WORK_QUEUE/CHANGELOG/AI_WORKING_STATE หลัง → รายงาน changed files/tests/verification/commit → ห้าม `git add .` → atomic
- Plan นี้คือแผนเดียวที่ควบคุมทั้งสองด้าน; ห้ามแตกเป็น 2 รายงาน

## 19. OPEN QUESTIONS / NOT VERIFIED
1. PSID→customer_id mapping (B3) — เลื่อนออกนอกรอบนี้ (ตัดสิน 2026-11-30)
2. Payment — RESOLVED: QR PromptPay เท่านั้น (Omise สำรองรออนุมัติ, Bank Transfer ไม่ใช้)
3. Category banner — RESOLVED: ภาพเมนูจริง (product.image_url) + gradient
4. `get_ai_memory`/`save_ai_memory` RPC contract (อยู่ใน EF ไม่ใช่ src) — NOT VERIFIED (AI Dev เช็ค Phase 1)
5. Cry Me Baby tenant/brand/branch — Owner สร้างใน DB เอง แต่ติด F-TEN2 (ambiguous id) ต้องแก้ก่อน; รอ tenant_id/slug หลังสร้างเพื่อยืนยัน isolation

## 20. NO-CHANGE CONFIRMATION
- รอบนี้: ไม่แก้ source/docs/DB/EF/config, ไม่ deploy, ไม่ commit — เขียนเฉพาะ plan ไฟล์นี้เท่านั้น
- Implementation ทุกขั้นต้องได้รับอนุมัติ Owner + อ่าน bootstrap/ทำตาม atomic + อัปเดต canonical docs