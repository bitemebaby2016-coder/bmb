# BITE ME BABY — AI MARKETING MANAGER ROADMAP (แผนพัฒนา)

> สถานะ: **แผนรออนุมัติ** — ยังไม่มีการแก้โค้ดใน session นี้
> กรอบ: Existing System Enhancement — No Rebuild
> ภาษา UI: ไทย
> เป้าหมาย: AI Marketing Manager ที่วางแผน ลงมือจัดเตรียม ตรวจสอบข้อเท็จจริง ส่งเข้าคิวอนุมัติ ติดตาม workflow วิเคราะห์ผลลัพธ์ และเสนอกลยุทธ์รอบถัดไป โดยไม่ให้ AI เผยแพร่หรือใช้เงินแทน Owner

## 0. Bootstrap และหลักฐานสถานะปัจจุบัน

### 0.1 เอกสารบังคับที่อ่านแล้ว
- `AI_ENTRYPOINT.md`
- `UNIVERSAL_MASTER_AI_RULES.md`
- `docs/BMB_MASTER_STATUS.md`
- `docs/BMB_AI_WORKING_STATE.md`
- `docs/BMB_WORK_QUEUE.md`
- `docs/BMB_CHANGELOG.md`
- เพิ่มเติมตาม entrypoint: `docs/BMB_MASTER_PRODUCT_SPEC.md` (ตรวจเฉพาะเมื่อ Owner เปลี่ยน requirement เท่านั้น)

### 0.2 Git และสถานะไฟล์
- Branch: `main`
- HEAD: `aec37117f2b0b6e70511c5c81bbbf2a6e1a8fe8`
- `origin/main`: `aec37117f2b0b6e70511c5c81bbbf2a6e1a8fe8`
- Working tree:
  - `README.md` แก้ไขอยู่แล้ว (ห้ามเขียนทับ)
  - `.kilo/plans/*` ใหม่ (งานวางแผน/งานค้างเดิม)
  - `docs/GAP_ANALYSIS_MARKETING_DECEMBER_2026.md` ใหม่ (รายงาน GAP ก่อนหน้า)
- ไม่มี migration ใหม่ที่ยังไม่ commit ใน session นี้

### 0.3 Migration baseline
- ไฟล์ numbered ล่าสุด: `246_unified_media_ingest_repair.sql`
- ไฟล์ `PROPOSED_*` 3 ไฟล์: ห้าม apply ก่อน WP เจ้าของ
- สถานะจากเอกสาร: ledger claim `246/246/246` แต่ยังไม่ได้ตรวจ production ใน session นี้

### 0.4 Existing capabilities ที่ต้อง reuse (ไม่สร้างซ้ำ)
- Marketing Hub: `src/pages/admin/AdminMarketing.tsx`
  - แท็บ: overview, planner, studio, approval, schedule, rules, analytics, floating_ad
  - approval queue, schedule, auto-schedule, AI post text, image studio, floating ad
- Marketing API: `src/lib/adminMarketing.ts`
  - `marketing_posts`, `marketing_rules`, `marketing_schedule_post`, `marketing_save_rules`
- Approval: `src/lib/contentApproval.ts`
  - `content_approvals`, `submit_content_for_approval`, `review_content`, `canPublish`
- Scheduler/publisher:
  - `src/lib/marketingAutoSchedule.ts`
  - `supabase/functions/automation-worker/index.ts` (`marketing_publish`)
  - `supabase/functions/social-publish-worker/index.ts` (Graph API feed/photo)
  - `supabase/functions/cron-tick/index.ts` (pg_cron bridge)
- Media:
  - `src/lib/bmbAdminApi_media.ts`
  - `src/lib/mediaIngest.ts`
  - `src/pages/admin/AdminMedia.tsx`
  - `src/pages/admin/AdminMediaPortfolio.tsx`
  - `media_assets` + `bmb-images` bucket
- AI:
  - `supabase/functions/ai-proxy/index.ts`
  - `supabase/functions/image-gen/index.ts`
  - `src/lib/marketingPostText.ts`
  - `src/lib/aiImageStudio.ts`
- Social:
  - `social-ai-worker`, `social-post-worker`, `social-publish-worker`
  - `channel-webhook`, `socialHandoff`, `socialOrderIntake`
- Orders:
  - `src/lib/bmbAdminApi_orders.ts` (`create_order_with_items_i`)
  - `src/pages/CheckoutPage.tsx`
  - `src/pages/OrderTrackPage.tsx`
- Tenant/brand:
  - `src/lib/tenantScopedReads.ts`
  - `src/lib/brandResolver.ts`
  - `products.brand_id`, `customer_channel_identities.brand_id`

### 0.5 Existing gaps ที่ต้องปิด
- Content Pillars 7 ประเภท: ไม่มีในโค้ด/DB
- Campaign planner: มี planner เชิงสินค้าขายดี แต่ไม่มี campaign entity จริง
- Media metadata สำหรับ AI: `media_assets` มี category พื้นฐาน แต่ยังไม่มี pillar/rights/usage/related product
- Video: ไม่มี `video-gen`, ไม่มี provider adapter, ไม่มี job/cost/rights table
- UTM/Pixel/CAPI/attribution: ไม่พบในโค้ด
- Marketing analytics: มี overview จาก `marketing_posts` และ `order_items` เท่านั้น
- Meta Ads: ไม่มี
- AI Marketing Manager orchestrator: ไม่มี
- Workflow controller: มี approval/schedule/publish แต่ไม่มีตัวติดตามงาน withheld/ค้าง/ขาดสื่อแบบรวม

## 1. Operating Model และ Permission Matrix

### 1.1 บทบาท
- **Business Owner**: เป้าหมายธุรกิจ, งบ, โปรโมชั่น, อนุมัติคอนเทนต์, อนุมัติการใช้เงิน, เปลี่ยนแปลงงบ
- **AI Marketing Manager**: อ่านข้อมูล, วางแผน, สร้าง draft, เลือกสื่อ, ตรวจข้อเท็จจริง, จัดเตรียมเข้าคิวอนุมัติ, วิเคราะห์ผล, เสนอกลยุทธ์, สรุปงาน
- **Existing Marketing Hub**: approval → scheduler → Facebook publishing เท่านั้น
- **Performance Loop**: traffic → conversion → orders → revenue → learning → new strategy

### 1.2 สิทธิ์ AI ทำเองได้
- อ่าน/วิเคราะห์ข้อมูลที่ได้รับอนุญาต
- สร้างแผนรายสัปดาห์และ campaign draft
- สร้าง post draft/ภาพ/video draft
- เลือกสื่อและเสนอ template
- ตรวจสอบความถูกต้องของข้อมูล
- จัดงานเข้าสู่ approval queue เดิม
- ติดตามสถานะและแจ้งเตือนงานค้าง
- วิเคราะห์ผลและเสนอแผนรอบถัดไป

### 1.3 ต้องผ่าน Owner Approval
- เผยแพร่คอนเทนต์จริง
- ใช้เงินโฆษณา/เริ่ม/เพิ่ม/เปลี่ยนงบ
- เปลี่ยนข้อจำกัดการใช้เงิน
- Apply migration/write production
- เปลี่ยน production configuration
- เพิ่ม external cost/subscription
- ลบ/เปลี่ยนข้อมูลสำคัญ
- เปลี่ยน business logic เดิม

### 1.4 กฎสำคัญ
- AI ห้าม publish หรือใช้เงินโดยอาศัยเพียง plan/approval ภายใน
- Approval ต้องเกิดใน workflow ระบบเดิม
- ห้ามใช้ mock/stub/hardcoded data แทนระบบจริง
- ห้ามสร้างหน้า dashboard ซ้ำ; ใช้ AdminMarketing/AdminMedia เดิมเป็นฐาน
- ทุก phase ต้องมี acceptance criteria และ test evidence

## 2. Model, Key และ Video Provider

### 2.1 OpenRouter key
- ชื่อ Owner ใช้: `BMB_openrouter_api_key`
- ชื่อ Supabase secret ที่โค้ดเดิมใช้: `BMB_OPENROUTER_API_KEY`
- กฎ: อ่านทั้งสองชื่อ (exact ก่อน แล้ว uppercase) และ fallback เดิม; ห้าม log/ส่ง value ออกจาก server
- ห้ามใส่ key ใน client bundle หรือ `VITE_*`

### 2.2 Image model
- ใช้ `image-gen` เดิม; ไม่ต้องย้าย provider
- คงลำดับ model เดิมที่ใช้อยู่จริง จนกว่าจะมีหลักฐานว่าเปลี่ยนแล้วดีกว่า

### 2.3 Video model
- หลัก: `bytedance/seedance-2.5-flash`
- Fallback: `minimax/hailuo-3`
- Env override: `VIDEO_GEN_MODELS` (comma-separated)
- ห้าม hardcode ชื่อ model ใน UI; อ่านจาก server config
- ต้องรองรับ usage rights/cost/job status ใน DB
- ต้องไม่สร้างวิดีโอจริงโดยไม่ได้รับอนุมัติค่าใช้จ่าย; ให้ทำ capability probe/contract test ก่อน แล้วจึง paid smoke เมื่อ Owner อนุมัติ

## 3. Master Roadmap และ Dependency

### Dependency หลัก
- WP0 → WP1 → WP2 → WP3 → WP4 → WP5
- WP4 ต้องมี WP1 media metadata + WP2 fact validation ก่อน
- WP5 ต้องมี WP3 analytics/attribution + WP2 approval workflow ก่อน
- WP3 organic tracking ทำได้โดยไม่รอ WP4/WP5; paid ads รอ WP5

### Work Package IDs
- `AM-WP0-*` Existing System Verification
- `AM-WP1-*` Marketing Foundation
- `AM-WP2-*` AI Marketing Manager MVP
- `AM-WP3-*` Conversion Tracking & Analytics
- `AM-WP4-*` Video Production Integration
- `AM-WP5-*` Advanced Automation & Meta Ads

## 4. WP0 — Production Readiness & Existing System Verification

### Objective
ยืนยันสถานะระบบเดิมจริงก่อนเขียนโค้ดใหม่; ไม่สร้าง/ไม่รื้อ production

### Atomic tasks
- `AM-WP0-01` Bootstrap 6 เอกสาร + Git/HEAD/worktree (ทำแล้วในแผนนี้)
- `AM-WP0-02` ตรวจ Marketing Hub, approval, scheduler, publisher, cron, media, AI, automation queue, analytics, tenant/brand
- `AM-WP0-03` ทำ credential matrix เฉพาะชื่อ env/secret: `BMB_openrouter_api_key`, `BMB_OPENROUTER_API_KEY`, `META_PAGE_ACCESS_TOKEN`, `META_PAGE_ID`, `AUTOMATION_TOKEN`, `BMB_TICK_TOKEN`, `SUPABASE_*`; ห้ามแสดง value
- `AM-WP0-04` ตรวจ Meta page/token แบบ read-only เช่น Graph `/me?fields=id,name` และ permissions ที่ไม่สร้าง post
- `AM-WP0-05` ตรวจ scheduler/cron/publish จาก code + audit/logs + migration ledger ที่เข้าถึงได้
- `AM-WP0-06` สร้าง `docs/EXISTING_SYSTEM_VERIFICATION_WP0.md` พร้อม Integration Readiness Matrix และ Known Issues/Risks
- `AM-WP0-07` อัปเดต `docs/BMB_WORK_QUEUE.md` ด้วย WP IDs และสถานะ

### Reuse
- ทุกไฟล์ใน §0.4

### Acceptance criteria
- มีรายงานสถานะแบบแยก `Local Configured` / `API Validated` / `Production Verified`
- ไม่มี secret value ใน report/log/commit
- ไม่มีการโพสต์จริง/ใช้เงิน/apply production
- ระบุชัดว่าอะไรพร้อมใช้ ต้องซ่อม หรือตรวจไม่ได้

### Tests
- `npm run lint`
- `npx vitest run`
- `npm run build`
- ไม่มี migration test ใน WP0

## 5. WP1 — Marketing Foundation

### Objective
สร้างโครงสร้างข้อมูล marketing ให้ AI วางแผนและเลือกสื่อได้

### Atomic tasks
- `AM-WP1-01` Migration 247: `marketing_content_pillars`, `marketing_campaigns`, `marketing_campaign_pillars` แบบ additive/idempotent/RLS tenant+brand
- `AM-WP1-02` Migration 248: ขยาย `media_assets` metadata สำหรับ AI (pillar, asset type, rights, usage status, related product ids, tags)
- `AM-WP1-03` Admin API: `src/lib/bmbAdminApi_marketingFoundation.ts` สำหรับ pillars/campaigns/media metadata
- `AM-WP1-04` Admin UI: เพิ่ม/ปรับใน `AdminMarketing.tsx` เดิม (ไม่สร้างหน้าใหม่) — แท็บ/ส่วน “ผู้จัดการการตลาด AI”, “แผนการตลาด”, “Content Pillars”
- `AM-WP1-05` Admin Media: ใช้ `AdminMedia.tsx`/`AdminMediaPortfolio.tsx` เดิม เพิ่ม metadata fields
- `AM-WP1-06` Seed 7 pillars จาก `business_settings`/`marketing_rules` แบบ admin-editable; ห้าม hardcode ใน UI
- `AM-WP1-07` Tests: unit + source-contract + SQL contract 247/248

### Data model
- `marketing_content_pillars`: id, tenant_id, brand_id, key, name_th, target_pct, is_active, sort_order, timestamps
- `marketing_campaigns`: id, tenant_id, brand_id, name, objective, start_date, end_date, status, owner_approval_id, timestamps
- `marketing_campaign_pillars`: campaign_id, pillar_id, target_pct
- `media_assets` เพิ่ม: content_pillar_id, asset_type, rights_status, usage_status, related_product_ids, tags

### Acceptance criteria
- Admin เพิ่ม/แก้/ปิด pillars ได้; ผลรวม target_pct ตรวจได้
- Campaign ผูก pillars และเมนู/โปรโมชั่นได้
- Media ค้นหา/กรองตาม pillar/asset type/rights ได้
- ไม่มีข้อมูล mock; ทั้งหมดอ่านจาก DB
- RLS tenant/brand ไม่รั่ว

### Tests
- `npx vitest run`
- `npm run lint`
- `npm run build`
- SQL contract 247/248 บน ephemeral DB
- RLS/tenant isolation test

## 6. WP2 — AI Marketing Manager MVP

### Objective
AI วางแผนรายสัปดาห์ สร้าง draft หลายรายการ ตรวจข้อเท็จจริง และส่งเข้าคิวอนุมัติเดิม

### Atomic tasks
- `AM-WP2-01` เพิ่ม task policy `marketing_manager_plan` ใน `supabase/functions/_shared/aiPolicy.ts`
- `AM-WP2-02` เพิ่ม prompt/branch ใน `ai-proxy` สำหรับ structured JSON plan
- `AM-WP2-03` สร้าง `supabase/functions/marketing-manager-worker/index.ts` (อ่าน DB → เรียก ai-proxy → fact check → สร้าง draft → record)
- `AM-WP2-04` สร้าง shared `src/lib/marketingFactCheck.ts` (pure) สำหรับตรวจเมนู/ราคา/โปรโมชั่น/สต็อก/ช่องทาง/tenant
- `AM-WP2-05` เพิ่ม RPC `marketing_create_system_draft` (SECURITY DEFINER, service/JWT) สร้าง `content_approvals` pending + `marketing_posts` pending
- `AM-WP2-06` ขยาย `automation-worker` job `marketing_manager` และเพิ่ม invocation ใน `cron-tick` โดยไม่สร้าง scheduler ใหม่
- `AM-WP2-07` Admin UI: แสดงแผนรายสัปดาห์, content gap, งานค้าง, approval queue เดิม
- `AM-WP2-08` Tests: aiPolicy, factCheck, worker, RPC, UI source-contract

### Workflow
1. อ่าน products/promotions/pillars/campaigns/media/approvals/orders
2. สร้าง weekly plan JSON
3. fact check
4. ถ้าไม่ผ่าน → block/แจ้งเตือน
5. ถ้าผ่าน → สร้าง draft เข้าคิว pending
6. Owner อนุมัติใน workflow เดิม
7. scheduler/publisher เดิมทำงานต่อ

### Acceptance criteria
- AI สร้าง draft ชุดได้โดยไม่ต้องสั่งทีละโพสต์
- ไม่มีข้อมูลเท็จใน draft; fact check บล็อกข้อมูลที่ไม่ยืนยัน
- Approval ยังเป็นของคน; AI ไม่ publish
- Plan/gap/งานค้างแสดงในหน้าเดิม
- ไม่มี duplicate approval/scheduler/publisher

### Tests
- `npx vitest run`
- `npm run lint`
- `npm run build`
- EF contract/integration test
- SQL contract สำหรับ RPC ใหม่

## 7. WP3 — Conversion Tracking & Marketing Analytics

### Objective
เชื่อม marketing → orders → revenue โดยไม่นับ event ที่ไม่ใช่คำสั่งซื้อจริงเป็น revenue

### Atomic tasks
- `AM-WP3-01` Migration 249: เพิ่ม UTM/attribution columns ที่ `orders` แบบ nullable/additive
- `AM-WP3-02` Client UTM capture: `src/lib/utm.ts` + wire เข้า `OrderInput`/`createOrderDetailed`
- `AM-WP3-03` Meta Pixel: ใส่ Pixel ใน storefront แบบ consent/privacy-aware
- `AM-WP3-04` Conversion API: `supabase/functions/conversion-events/index.ts` ตรวจ order จริงจาก DB แล้วส่ง Meta CAPI แบบ idempotency
- `AM-WP3-05` Analytics: ขยาย `AdminMarketing` analytics ด้วย traffic/engagement/conversion/revenue attribution ที่ verified
- `AM-WP3-06` Order source of truth: order cancel/refund ต้องลบหรืองอนจากยอด attribution จริง
- `AM-WP3-07` Tests: UTM, Pixel/CAPI idempotency, order mapping, refund/cancel, tenant isolation

### Acceptance criteria
- ทุก FB link มี UTM ที่แตะได้
- Order เก็บ utm_source/medium/campaign/content/term/referrer/landing page
- Pixel/CAPI ไม่เห็น purchase ซ้ำ
- Revenue มาจาก `orders` เท่านั้น
- Dashboard แสดงแคมเปญ/คอนเทนต์ → conversion → revenue ที่เชื่อมโยงได้
- Organic ไม่รอ paid; ระบุข้อจำกัดการวัดผลให้ชัด

### Tests
- `npx vitest run`
- `npm run lint`
- `npm run build`
- SQL contract 249
- EF contract test
- E2E/Playwright เท่าที่เกี่ยวข้อง

## 8. WP4 — Video Production Integration

### Objective
ให้ AI เลือกและผลิตวิดีโอผ่าน provider จริง โดยควบคุมสิทธิ์/ต้นทุน

### Atomic tasks
- `AM-WP4-01` ตรวจ OpenRouter video API contract ของ `bytedance/seedance-2.5-flash` และ `minimax/hailuo-3` แบบ read-only/no-cost ก่อนเขียน adapter
- `AM-WP4-02` Migration 250: `marketing_video_jobs` (provider, model, status, cost, usage_rights, output_url, error, timestamps)
- `AM-WP4-03` สร้าง `supabase/functions/video-gen/index.ts` (admin-only, server key, model fallback, job polling ถ้า provider เป็น async)
- `AM-WP4-04` สร้าง `src/lib/videoGen.ts` + template selection ตาม pillar/campaign/product/media/platform
- `AM-WP4-05` Admin UI: เลือก template, ดู job status, อนุมัติ/override, เห็นต้นทุน
- `AM-WP4-06` อัปเดต `mediaIngest`/media metadata ให้วิดีโอเข้า `bmb-images/ai-generated/video/` และ `media_assets`
- `AM-WP4-07` Tests: provider adapter, fallback, job status, cost, rights, template selection

### Acceptance criteria
- รองรับ image-to-video, vertical 9:16, subtitle/CTA/voiceover ตาม template
- AI เลือก template ได้; Admin override ได้
- วิดีโอสำเร็จเข้า media library เดิมพร้อม metadata
- แยก reference/licensed/original/AI assets
- ไม่มี viral download/repost โดยไม่มีสิทธิ์
- ต้นทุน/ความล้มเหลว/สิทธิ์ถูกเก็บใน DB
- ไม่มี video mock แทน integration จริง

### Tests
- `npx vitest run`
- `npm run lint`
- `npm run build`
- SQL contract 250
- EF contract test
- Paid smoke เฉพาะเมื่อ Owner อนุมัติค่าใช้จ่าย

## 9. WP5 — Advanced Marketing Automation & Meta Ads

### Objective
AI วิเคราะห์และเสนอ paid campaign โดยอยู่ใต้ budget governance และ approval

### Atomic tasks
- `AM-WP5-01` Migration 251: `marketing_ads_campaigns`, `marketing_ads_budget_caps`, `marketing_ads_change_log`, `marketing_ads_anomaly_alerts`
- `AM-WP5-02` Meta Ads API adapter แบบ recommendation mode ก่อน
- `AM-WP5-03` Budget guardrails: daily/monthly/lifetime/campaign cap, KPI, kill switch
- `AM-WP5-04` Admin UI: โฆษณา, งบ, ผลลัพธ์, change history, anomaly alerts
- `AM-WP5-05` Controlled automation เฉพาะหลังมี approval gate และ audit log
- `AM-WP5-06` Tests: budget cap, permission, kill switch, audit, anomaly, A/B

### Acceptance criteria
- AI เสนอ campaign/optimization ได้ แต่ไม่เปลี่ยนงบเอง
- ทุก change ที่มีผลต่อการใช้เงินต้องผ่าน approval
- มี kill switch, audit log, budget guardrail, anomaly alert, permission check, change history
- เริ่มจาก recommendation mode; controlled automation ต้องมี approval gate
- ไม่มีการใช้เงินเกินขอบเขต

### Tests
- `npx vitest run`
- `npm run lint`
- `npm run build`
- SQL contract 251
- EF contract test
- Simulated API test; ไม่ใช้เงินจริงใน CI

## 10. Phase Control และ DoD

### ลำดับทุก phase
1. Audit
2. Architecture & dependency review
3. Implementation atomic
4. Integration
5. Testing
6. Documentation
7. Commit & push (เฉพาะเมื่อได้รับอนุมัติ/ผ่าน gate)

### DoD ต่อ task
- Acceptance criteria ผ่าน
- TypeScript/lint/test/build ผ่าน
- SQL contract ผ่าน (ถ้ามี migration)
- RLS/tenant isolation ผ่าน (ถ้ามีตารางใหม่)
- regression ผ่าน
- documentation sync
- evidence recorded
- ไม่มี secret/ข้อมูล mock
- ไม่มีงานค้างที่ไม่มี ID

### Work Queue discipline
- ห้ามปิด task โดยไม่มี evidence
- ห้ามสร้าง task ซ้ำ; ถ้าพบงานใกล้เคียง ให้ merge กับ `AM-WP*`
- ทุก task ต้องมี: ID, objective, scope, reuse, files/tables, dependencies, risks, acceptance, test plan, status, evidence
- Completed task ย้ายออก work queue; งานค้างยังอยู่

## 11. Test & Production Parity Plan

### Local gate ต่อ phase
- `npx tsc --noEmit`
- `npm run lint`
- `npx vitest run` (ห้าม watch mode)
- `npm run build`
- `npx playwright test` เมื่อเกี่ยวข้อง
- SQL contract บน ephemeral PostgreSQL สำหรับ migration ใหม่
- EF contract/integration test

### Production parity
- ตรวจ schema/migration ledger/EF/env/API contract/RLS/build ตาม evidence ที่ได้รับอนุญาต
- ห้ามอ้าง production pass จาก local/staging
- ก่อน apply migration: backup + ledger check + rollback plan
- หลัง apply: `supabase migration list --linked` และยืนยัน marker schema
- ทุก live test ต้องบันทึกผลใน `BMB_MASTER_STATUS`/`WORK_QUEUE`/`CHANGELOG`

### Regression scope
- Website/PWA, menu/product, cart/checkout, payment, order tracking, promotion, admin navigation, Marketing Hub, approval, scheduler, Facebook publishing, media library

## 12. Documentation Plan

เอกสารที่ต้องอัปเดตหลัง task ผ่าน:
- `docs/BMB_MASTER_STATUS.md`
- `docs/BMB_WORK_QUEUE.md`
- `docs/BMB_CHANGELOG.md`
- `docs/BMB_AI_WORKING_STATE.md` เมื่อ architecture/rules เปลี่ยน
- `docs/BMB_MASTER_PRODUCT_SPEC.md` เฉพาะ Owner เปลี่ยน requirement
- เอกสาร WP0/WP1 ตามที่สร้าง

ห้ามอัปเดตเอกสารให้ Completed ก่อน test gate ผ่านจริง

## 13. Risks และ Mitigations

- **Meta token หมดอายุ/สิทธิ์ไม่พอ** → WP0 ตรวจ read-only; Owner อนุมัติ/ต่ออายุ; ไม่โพสต์จริง
- **Video provider API contract ไม่ชัด/ต้นทุน** → WP4-01 probe ก่อน; paid smoke หลังอนุมัติ; fallback model
- **UTM/CAPI ทำให้ order เสียหาย** → additive nullable columns; order remains source of truth; idempotency
- **Pixel/CAPI ซ้ำ** → event_id/idempotency key; order id mapping
- **Tenant/brand leak** → RLS + tenant_id/brand_id + isolation tests
- **AI สร้างข้อมูลเท็จ** → fact check + block + human approval
- **Scope creep** → WP IDs + phase gate + dependency map
- **Rebuild/duplicate** → reuse existing AdminMarketing/AdminMedia/approval/scheduler/publisher
- **Production drift** → ledger check + Owner approval + evidence

## 14. First Execution After Approval

1. ทำ `AM-WP0-02` ถึง `AM-WP0-06` และสร้าง WP0 report
2. ทำ `AM-WP1-01` ถึง `AM-WP1-07`
3. ทำ `AM-WP2-01` ถึง `AM-WP2-08`
4. ทำ WP3 → WP4 → WP5 ตามลำดับ
5. ทุก phase: test → document → commit/push เมื่อผ่าน gate
6. สรุปผลให้ Owner ทดสอบ live พร้อมระบุสิ่งที่ยังไม่ได้ตรวจ production

## 15. Acceptance Summary

แผนนี้จะถือว่าใช้งานได้จริงเมื่อ:
- WP0 report มี evidence แยกสถานะ local/API/production
- WP1 pillars/campaigns/media metadata ทำงานและ admin แก้ได้
- WP2 AI สร้าง draft เข้าคิวอนุมัติเดิมได้โดยไม่มีข้อมูลเท็จ
- WP3 UTM/Pixel/CAPI/attribution เชื่อม order จริงและ idempotent
- WP4 video ผลิตผ่าน provider จริง มี job/cost/rights metadata
- WP5 ads อยู่ใต้ budget governance/approval
- ทุก phase ผ่าน test gate และ regression
- เอกสารสถานะตรงกับ evidence
- ไม่มี secret/ข้อมูล mock/งานซ้ำ/งานหลุด