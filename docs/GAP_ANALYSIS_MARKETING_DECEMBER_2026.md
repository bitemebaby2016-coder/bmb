# BMB — GAP ANALYSIS: Marketing System Readiness for December 2026

> วันที่ตรวจ: 2026-12-03  
> ขอบเขต: GAP ANALYSIS เท่านั้น — ไม่แก้ไขโค้ด ไม่ deploy ไม่แก้ production database และไม่ส่งโพสต์จริง  
> วิธีตรวจ: อ่าน implementation จริงจาก local repository ที่ HEAD ปัจจุบัน, ตรวจ migrations, Edge Functions, UI, tests และเอกสารสถานะล่าสุด

## 0. Repository Verification

| รายการ | ผลที่ตรวจได้ | หลักฐาน |
|---|---|---|
| GitHub remote | เข้าถึงได้ผ่าน `git ls-remote --heads origin` | remote query สำเร็จ |
| Branch ที่ใช้งาน | `main` | `git status --short --branch` |
| HEAD | `aec37117f2b0b6e70511c5c81bbbf2a6e1a8fe8` | `git rev-parse HEAD` |
| origin/main | เท่ากับ HEAD | `git rev-parse origin/main` |
| จำนวน commits | 1,311 | `git rev-list --count HEAD` |
| Working tree | dirty: `README.md` แก้ไข และ `.kilo/plans/*` ใหม่ | `git status --short` |
| Migrations | 249 ไฟล์ `.sql` รวม 3 ไฟล์ `PROPOSED`; ไฟล์ numbered 001–246 = 246 ไฟล์ | `Get-ChildItem supabase/migrations` |
| สถานะ migration ตามเอกสาร | ledger 246/246/246 และ migration 246 APPLIED | `docs/BMB_MASTER_STATUS.md:22-27`, `docs/BMB_AI_WORKING_STATE.md:5` |
| สถานะ migration ตาม DB จริง | **NEEDS VERIFICATION** — ไม่มี DB credential/production access ในงานนี้ | ข้อจำกัดการเข้าถึง |

**ข้อจำกัดที่ต้องรายงานตรงไปตรงมา**

- ไม่สามารถเชื่อมต่อ Supabase production เพื่อตรวจ ledger, RLS, secrets หรือ live data ได้โดยตรง
- ไม่สามารถยืนยันว่า `META_PAGE_ACCESS_TOKEN`, `META_PAGE_ID`, `AUTOMATION_TOKEN`, `BMB_TICK_TOKEN` ถูก set และยังไม่หมดอายุใน production
- ไม่มีการทดสอบโพสต์จริง แคมเปญใช้เงิน หรือ Pixel/CAPI events ใน session นี้
- สถานะ “ทำงานจริง” ในรายงานนี้ = มี implementation และเส้นทางเชื่อมต่อครบในโค้ด; ยังไม่ใช่การยืนยัน live production

---

## 1. Executive Summary

**สถานะโดยรวม: พร้อมทำ Organic Marketing แบบพื้นฐาน แต่ไม่พร้อมทำ AI Marketing Manager แบบครบวงจรในเดือนธันวาคม 2026**

BMB มีระบบฐานที่มั่นคงกว่าที่หลายโปรเจกต์ทั่วไปไป ได้แก่ PWA, เมนู/ราคา/โปรโมชั่นจริง, checkout และการติดตามออเดอร์, คิวอนุมัติเนื้อหา, ตารางเผยแพร่, ระบบเผยแพร่ Facebook แบบ organic, ระบบตอบคอมเมนต์/Messenger และคลังสื่อ. อย่างไรก็ตาม **ยังขาดชิ้นส่วนสำคัญที่ทำให้ AI สามารถวางแผน ผลิต วัดผล และปรับแผนได้อย่างเป็นระบบ**:

1. ไม่มี Content Pillars 7 ประเภทตามที่ Owner กำหนด
2. ไม่มีระบบผลิตวิดีโอ (image-to-video/text-to-video/9:16/voiceover/subtitle)
3. ไม่มี Meta Pixel / Conversions API / UTM / purchase attribution
4. ไม่มี Meta Ads / Marketing API / campaign management
5. ไม่มี Marketing Analytics ที่ดึง reach/engagement/video views/clicks/website traffic/menu views/add-to-cart/checkout/purchase มาเชื่อมกับแคมเปญ
6. ไม่มี AI Marketing Manager orchestrator ที่ทำหน้าที่เป็นสมองกลางและใช้ Hub เดิมเป็นเครื่องมือ
7. ไม่มี AI asset search/selection ที่ดึงภาพ/รีวิว/วิดีโอจากคลังเดิมไปใช้สร้างคอนเทนต์อัตโนมัติ
8. Facebook Page connection ยังไม่มี UI/การยืนยัน token ในโค้ด; พึ่ง env secret และ DB binding เท่านั้น

**สรุปการพร้อมใช้เดือนธันวาคม 2026**

- **พร้อมใช้ได้ทันที:** PWA, เมนู/ราคา, โปรโมชั่น, checkout พื้นฐาน, order tracking, คิวอนุมัติ, organic Facebook publishing ข้อความ/ภาพ, ตอบคอมเมนต์/Messenger
- **ใช้ได้แต่ต้องปรับปรุง:** คลังสื่อ, AI content generator, scheduler UX, automation reliability, Facebook token/page binding verification
- **ต้องพัฒนาก่อนใช้:** video production, Pixel/CAPI, UTM, Ads, Marketing Analytics, Content Pillars, AI Marketing Manager
- **ต้องรอ Owner:** งบโฆษณา, โปรโมชั่นธันวาคม, อนุมัติเชื่อมต่อ external services, สิทธิ์การใช้สื่อ, brand voice, page access

---

## 2. Verified Existing Capabilities

| ความสามารถ | สถานะ | หลักฐานในโค้ด |
|---|---|---|
| Marketing Hub โครงสร้างหลัก | EXISTING & WORKING | `src/pages/admin/AdminMarketing.tsx:39-49` แท็บ Overview/Planner/Studio/Approval/Schedule/Rules/Analytics/Floating Ad; route `src/App.tsx:342-344` |
| สร้าง/แก้ไข/ลบโพสต์ | EXISTING & WORKING | `src/pages/admin/AdminMarketing.tsx:250-266, 347-397`; `src/lib/adminMarketing.ts` |
| AI เจนข้อความโพสต์ | EXISTING BUT INCOMPLETE | `src/lib/marketingPostText.ts:150-181`; `supabase/functions/ai-proxy/index.ts:262-273`; UI `AdminMarketing.tsx:268-293` |
| อ่านราคา/สต็อกจริงจากแคตตาลอก | EXISTING & WORKING | `src/lib/marketingPostText.ts:50-61`; `AdminMarketing.tsx:273-275` |
| อ่านโปรโมชั่นจริงในหน้า Promotions | EXISTING & WORKING | `src/pages/admin/AdminPromotions.tsx:51-60,105-157`; `src/lib/bmbAdminApi_promotions.ts:42-164` |
| คลังสื่อ/อัปโหลดภาพ/วิดีโอ/เสียง | EXISTING BUT INCOMPLETE | `src/pages/admin/AdminMedia.tsx:31-274`; `src/pages/admin/AdminMediaPortfolio.tsx:38-430`; `src/lib/bmbAdminApi_media.ts:18-180` |
| Media registry + runtime selection | EXISTING & WORKING | `supabase/migrations/105_asset_registry_media_assets.sql:28-60`; `src/lib/bmbAdminApi_media.ts:506-552` |
| รีวิว/Social proof | EXISTING & WORKING | `src/lib/socialProofReviews.ts:1-110`; `src/components/home/ReviewCarouselSection.tsx` |
| Content approval workflow | EXISTING & WORKING | `src/lib/contentApproval.ts:29-90`; `supabase/migrations/232_sync_approval_to_marketing_post.sql:15-56` |
| Schedule + auto-schedule | EXISTING BUT INCOMPLETE | `src/lib/marketingAutoSchedule.ts`; `src/components/admin/SocialTab.tsx:23-92`; `src/pages/admin/AdminMarketing.tsx:410-469` |
| Publish due + cron | EXISTING & WORKING | `supabase/migrations/177_marketing_publish_due.sql:15-64`; `supabase/migrations/178_cron_publish_tick.sql:23-56`; `supabase/functions/cron-tick/index.ts:31-56` |
| Organic Facebook publishing | EXISTING BUT INCOMPLETE | `supabase/functions/social-publish-worker/index.ts:69-193` (text + up to 5 photos; no video) |
| Comment polling + AI reply | EXISTING & WORKING | `social-publish-worker/index.ts:208-276`; `supabase/functions/social-ai-worker/index.ts:1-30` |
| Messenger/social order intake | EXISTING & WORKING | `supabase/migrations/205_social_order_actions.sql`; `supabase/migrations/245_social_handoff_tokens.sql`; `social-ai-worker` |
| Automation queue + retry | EXISTING & WORKING | `supabase/functions/queue-dispatcher/index.ts:1-161`; `supabase/functions/automation-worker/index.ts:1-72,734-778` |
| Notification outbox | EXISTING & WORKING | `supabase/migrations/179_notification_hub.sql:53-89,133-220` |
| PWA | EXISTING & WORKING | `vite.config.ts:20-71`; `package.json:42` |
| Menu/product/pricing | EXISTING & WORKING | `src/lib/bmbAdminApi_products.ts:59-130`; `src/pages/admin/AdminProducts.tsx` |
| Promotions | EXISTING & WORKING | `src/lib/bmbAdminApi_promotions.ts`; `AdminPromotions.tsx` |
| Checkout/payment | EXISTING BUT INCOMPLETE | `src/pages/CheckoutPage.tsx:1-11,97-169`; `src/lib/paymentGateway.ts:1-180`; Omise test-mode caveat |
| Order tracking | EXISTING & WORKING | `src/pages/OrderTrackPage.tsx:1-169` |
| Best-seller data | EXISTING & WORKING | `src/lib/adminMarketing.ts:150-155`; `src/lib/bmbAdminApi_products.ts:137-150`; migration 192 `menu_sales_stats` |
| Marketing rules storage | EXISTING & WORKING | `supabase/migrations/137_marketing_posts_rules.sql:39-52,131-173` |

---

## 3. Incomplete / Disconnected Capabilities

| ความสามารถ | สถานะ | หลักฐานและช่องว่าง |
|---|---|---|
| AI Content Generator | EXISTING BUT INCOMPLETE | prompt มีแค่ brand voice + ห้ามแต่งราคา/สต็อก/URL (`ai-proxy/index.ts:262-273`); ไม่มี content pillar, ไม่ดึง promotion/campaign, ไม่มี fact-check อัตโนมัติ, ไม่มี multi-format |
| Media assets → AI | EXISTING BUT DISCONNECTED | `ContentTab.tsx` มี catalog/manual picker และ AI album แต่ไม่มี semantic search/auto-select; `AdminMediaPortfolio.tsx` เลือกภาพด้วยมือ; `media_assets` มี registry แต่ AI ไม่ query ตาม asset_key/category อัตโนมัติ |
| Content Calendar | EXISTING BUT INCOMPLETE | `SocialTab.tsx` เป็น list/queue ไม่ใช่ calendar view; `AdminMarketing.tsx` มี schedule tab แต่ไม่มี weekly/monthly planning |
| Scheduler | EXISTING BUT INCOMPLETE | auto-schedule ยึด `marketing_rules` เดิม; ไม่มี content pillar mix, ไม่มี approval SLA, ไม่มี edit/cancel ที่สมบูรณ์สำหรับ scheduled (ลบ/แก้ได้เฉพาะไม่ใช่ published) |
| Organic Facebook | EXISTING BUT DISCONNECTED | `social-publish-worker` เผยแพร่ text/photo ได้ แต่ไม่มีการบันทึก insights/metrics; ไม่มีลิงก์ UTM; ไม่มี video |
| Automation | EXISTING BUT INCOMPLETE | `automation-worker` มี marketing_publish + comment poll; ไม่มี retry policy ที่มองเห็นจาก UI, ไม่มี dead-letter UI, ไม่มี notification สำหรับ publish failure โดยตรง |
| Facebook Page connection | EXISTING BUT INCOMPLETE | มี `META_PAGE_ACCESS_TOKEN`/`META_PAGE_ID` เป็น env เท่านั้น (`social-publish-worker/index.ts:31-37`); `channel_page_bindings` เป็น DB table (`109:24-45`) แต่ไม่พบ UI จัดการใน `src` |
| Analytics | EXISTING BUT DISCONNECTED | `AdminMarketing.tsx:1284-1306` แสดง title/status/published_at/provider_post_id/attempts/error เท่านั้น; ไม่มี reach/engagement/clicks/website/sales attribution |
| Payment | EXISTING BUT INCOMPLETE | `paymentGateway.ts` มี Omise/Stripe/PromptPay/COD logic จริง; ต้องยืนยัน production key และ webhook secret; ไม่ใช่ blocker ของ organic marketing |
| Media storage | EXISTING BUT INCOMPLETE | รองรับ image/video/audio ใน `media_assets` และ bucket `bmb-images` แต่ไม่มี video production; ไฟล์เก่า/รีวิว/วิดีโอเก่ายังไม่ถูก classify เป็น campaign-ready assets |

---

## 4. Missing Capabilities

| ความสามารถ | สถานะ | หลักฐานว่าไม่มี |
|---|---|---|
| Content Pillars 7 ประเภท | MISSING | ไม่พบ `Food Desire`/`Behind the Kitchen`/`Entertainment`/`Social Proof`/`Product Story`/`Brand Story` ใน `src` หรือ `supabase`; `content_mix` เดิมมี 4 เมนู (`137:44`) |
| Video generation/production | MISSING | ไม่พบ `image-to-video`/`text-to-video`/`ffmpeg`/9:16/voiceover/subtitle ใน `src`, `supabase/functions`, `supabase/migrations`; `package.json:30-43` ไม่มี video dependency |
| Meta Pixel | MISSING | ไม่พบ `pixel`/`fbq`/`connect.facebook.net` ใน `src`/`supabase` |
| Conversions API | MISSING | ไม่พบ `conversions`/`capi`/`graph.facebook.com/.../events` |
| UTM tracking | MISSING | ไม่พบ `utm_source`/`utm_medium`/`utm_campaign`/`utm_content`/`utm_term` |
| Meta Ads / Marketing API | MISSING | ไม่พบ Ads campaign/adset/ad creation ในโค้ด |
| Marketing Analytics | MISSING | ไม่มี RPC/EF/table สำหรับ reach, engagement, video views, clicks, website traffic, menu views, add-to-cart, checkout, purchase attribution |
| AI Marketing Manager | MISSING | ไม่มี orchestrator/agent ที่อ่านแผน → สร้าง → ตรวจ → ส่ง calendar → วิเคราะห์ → ปรับแผน |
| AI asset search | MISSING | ไม่มี query/semantic search บน `media_assets`; UI เลือกด้วยมือ |
| Campaign performance | MISSING | ไม่มี campaign entity/performance table |
| Purchase attribution | MISSING | ไม่มี `utm`/Pixel/CAPI/ referral link ที่เชื่อม FB → order |
| Video reuse library | MISSING | มี storage ทั่วไป แต่ไม่มี video-specific metadata/usage/reuse workflow |

---

## 5. December Marketing Readiness

| รายการ | ประเภท | เหตุผล |
|---|---|---|
| Facebook Page | D — ต้องรอ Owner ยืนยัน/อนุมัติ | ต้องยืนยัน page token, page ID, permissions และ page binding ใน production |
| Website / PWA | A — พร้อมใช้ | PWA config ครบ, responsive, offline precache |
| Menu / Product / Pricing | A — พร้อมใช้ | ดึงจาก `products` จริง, มี category/schedule |
| Promotion | A — พร้อมใช้ | CRUD + validation + approval + budget/kill switch |
| Checkout / Payment | B — ใช้ได้แต่ต้องปรับปรุง | code ครบ แต่ต้องยืนยัน production payment key/webhook; Omise test mode |
| Order tracking | A — พร้อมใช้ | read-only canonical order state + guest phone gate |
| Pixel / CAPI | C — ต้องพัฒนา | ไม่มีในโค้ด |
| Purchase events | C — ต้องพัฒนา | ไม่มี event tracking |
| UTM | C — ต้องพัฒนา | ไม่มี |
| Media assets | B — ใช้ได้แต่ต้องปรับปรุง | คลังมี แต่ไม่มี AI search/auto-select และไม่มี video |
| Content approval | A — พร้อมใช้ | approval gate บังคับใน RPC/UI |
| Publishing automation | B — ใช้ได้แต่ต้องปรับปรุง | organic text/photo พร้อม; ต้องยืนยัน token/cron; ไม่มี video/ads/analytics |

**สรุป:** สามารถเริ่ม organic campaign ได้ทันทีหาก Owner อนุมัติเนื้อหาและยืนยัน page token แต่ยังไม่สามารถวัดผลจาก Facebook ไปสู่ยอดขายได้อย่างเป็นระบบ และยังไม่สามารถผลิตวิดีโอหรือทำ paid ads ได้

---

## 6. Recommended Architecture

**หลักการ: ต่อยอด Marketing Hub เดิม ไม่สร้างแอปใหม่หรือโมดูลซ้ำ**

1. **Marketing Hub (existing)** = control center เดิม
2. **AI Marketing Manager (new orchestration layer เท่านั้น)** = วางแผน/เรียก generator/ตรวจ/ส่ง calendar/วิเคราะห์
3. **Content Pillar Config (data, not new module)** = เพิ่มใน `marketing_rules` หรือ `business_settings`
4. **Asset Retrieval (extend existing `media_assets`)** = เพิ่ม category/asset_key/campaign tags และ query helper
5. **Video Production (new EF + storage)** = `video-gen` EF, `bmb-videos` bucket, `video_assets` table
6. **Publishing (existing)** = organic ผ่าน `social-publish-worker`; paid ผ่าน Meta Marketing API EF ใหม่แยก workflow
7. **Analytics (new read-only EF + tables)** = `marketing_insights`, `website_events`, `purchase_attribution`
8. **Tracking (new client + server)** = UTM capture, Pixel, CAPI, order attribution

**ไม่สร้างใหม่:** approval, scheduler, organic publish, comment reply, media storage, promotions, checkout, order tracking

---

## 7. Prioritized Implementation Plan

### P0 — Blocker ที่ทำให้เริ่ม Marketing ไม่ได้

| งาน | Dependencies | Acceptance Criteria | ทดสอบ |
|---|---|---|---|
| P0-1 ยืนยัน/ตั้ง `META_PAGE_ACCESS_TOKEN`, `META_PAGE_ID`, page binding | Owner page access | organic post ขึ้น Page จริง; ไม่มี secret ใน log | manual post + worker dry-run + audit log |
| P0-2 เพิ่ม UTM capture + order attribution | P0-1 | ทุก FB link มี UTM; order เก็บ utm_source/medium/campaign | unit test + create test order |
| P0-3 เพิ่ม Meta Pixel + CAPI purchase event | P0-1, website event layer | Pixel/CAPI เห็น PageView/AddToCart/Checkout/Purchase | Events Manager test + test order |
| P0-4 Owner approval December campaign scope | Owner | อนุมัติ pillars, budget, promo, asset rights | signed decision record |

### P1 — จำเป็นสำหรับแคมเปญธันวาคม

| งาน | Dependencies | Acceptance Criteria | ทดสอบ |
|---|---|---|---|
| P1-1 Content Pillars 7 ประเภท + mix | P0-4 | `marketing_rules` มี 7 pillars และสัดส่วน; AI planner ใช้ mix | unit test + planner snapshot |
| P1-2 AI Marketing Manager MVP | P1-1, existing Hub | AI สร้าง weekly plan → draft → approval → schedule ได้; ไม่ auto-publish | E2E plan-to-approval |
| P1-3 Asset retrieval helper | media registry | AI ค้น/เลือกภาพตาม category/asset_key/product | unit test + manual verify |
| P1-4 Marketing Analytics read model | P0-2/P0-3 | Dashboard แสดง reach/engagement/clicks/website/menu/cart/checkout/purchase | contract test + seed data |
| P1-5 Video MVP | P1-3, storage | image-to-video 9:16 + subtitle + CTA; ผลิตจาก asset ที่ BMB มีสิทธิ์ | sample render + manual review |
| P1-6 Scheduler calendar view | existing schedule | weekly/monthly view; edit/cancel; approval status | UI test |

### P2 — เพิ่มประสิทธิภาพ

| งาน | Dependencies | Acceptance Criteria | ทดสอบ |
|---|---|---|---|
| P2-1 Meta Ads campaign management | P0-1, P0-3 | create/read/pause campaign ผ่าน Hub; แยก organic/paid | sandbox Ads test |
| P2-2 Advanced video (voiceover/music/scene) | P1-5 | template + voiceover + music + multi-scene | render QA |
| P2-3 A/B content testing | P1-4 | เปรียบเทียบ pillar/format/time | experiment report |
| P2-4 Automation reliability UI | existing queue | retry/dead-letter visibility | fault injection test |

### P3 — Future

- AI trend prediction
- Cross-channel repurposing
- Automated budget optimization
- Full attribution MMM
- Multi-brand campaign isolation

---

## 8. Owner Decisions

1. งบโฆษณา Facebook เดือนธันวาคม
2. โปรโมชั่นที่ต้องการใช้ในแคมเปญ
3. อนุมัติเชื่อมต่อ Meta Pixel/CAPI/Ads
4. อนุมัติ page access และ token rotation
5. สิทธิ์การใช้ภาพ/วิดีโอ/รีวิวลูกค้า
6. Brand voice ฉบับยืนยัน
7. ขอบเขต organic vs paid
8. เป้าหมาย/ KPI ธันวาคม
9. งบและผู้ให้บริการ video generation
10. นโยบายความเป็นส่วนตัว/การเก็บ UTM/purchase data

---

## 9. Risks & Technical Debt

| ความเสี่ยง | รายละเอียด |
|---|---|
| Security | Token อยู่ใน env; ต้องหมุนเวียนและไม่เปิดเผยใน log |
| Token expiry | Page token อาจหมดอายุ; ต้องมี monitoring/alert |
| API limits | Graph API rate limit; comment poll/publish ต้องมี backoff |
| Reliability | cron/GH scheduler เคยพลาด; ต้องมี pg_cron + queue + alert |
| Data accuracy | AI ห้ามแต่งราคา/สต็อก; ต้องมี validation และ human approval |
| Attribution | ไม่มี UTM/Pixel/CAPI ทำให้โยงยอดขายไม่ได้ |
| Cost | Video generation และ Ads มีค่าใช้จ่าย; ต้องมี budget guard |
| Asset rights | ห้ามใช้คลิปผู้อื่นซ้ำ; ต้องใช้ asset ที่ BMB มีสิทธิ์ |
| Migration drift | เอกสารบอก 246/246 แต่ตรวจ DB ไม่ได้; ต้อง verify ก่อน deploy |

---

## 10. Recommended Next Steps

**ทำได้ทันที (ไม่ต้องพัฒนาโค้ดใหม่)**

1. Owner ยืนยัน December campaign scope, pillars, promo, budget
2. ตรวจ/ตั้ง Meta page token และ page binding ใน production
3. เลือก asset ที่ BMB มีสิทธิ์และจัดเตรียม campaign asset pack
4. อนุมัติเนื้อหาและโพสต์ organic ผ่าน Hub เดิม

**ต้องพัฒนาก่อน**

1. UTM + Pixel/CAPI + purchase attribution
2. Content Pillars + AI Marketing Manager MVP
3. Marketing Analytics read model
4. Video MVP
5. Meta Ads integration แยก paid workflow

**ห้ามทำในขั้นนี้**

- ห้ามแก้โค้ดหรือ deploy
- ห้ามสร้างระบบใหม่ก่อนตรวจระบบเดิม
- ห้ามสร้าง AI Agent/Generator/Scheduler ซ้ำ
- ห้ามส่งโพสต์จริงหรือใช้งบโฆษณาจริง
- ห้ามเริ่ม implementation ก่อน Owner อนุมัติ GAP Analysis

---

## Appendix — Evidence Index

- `src/pages/admin/AdminMarketing.tsx:39-49, 250-266, 410-469, 1195-1307`
- `src/lib/marketingPostText.ts:50-61, 150-181`
- `supabase/functions/ai-proxy/index.ts:262-319`
- `src/lib/bmbAdminApi_media.ts:18-180, 506-552`
- `src/pages/admin/AdminMedia.tsx:31-274`
- `src/pages/admin/AdminMediaPortfolio.tsx:38-430`
- `supabase/migrations/105_asset_registry_media_assets.sql:28-60`
- `supabase/migrations/246_unified_media_ingest_repair.sql:1-42`
- `src/lib/contentApproval.ts:29-90`
- `supabase/migrations/232_sync_approval_to_marketing_post.sql:15-56`
- `supabase/migrations/137_marketing_posts_rules.sql:14-52, 77-173`
- `supabase/migrations/177_marketing_publish_due.sql:15-64`
- `supabase/migrations/178_cron_publish_tick.sql:23-56`
- `supabase/functions/cron-tick/index.ts:31-56`
- `supabase/functions/queue-dispatcher/index.ts:1-161`
- `supabase/functions/automation-worker/index.ts:1-72, 620-778`
- `supabase/functions/social-publish-worker/index.ts:31-37, 69-193, 208-311`
- `supabase/functions/social-ai-worker/index.ts:1-30, 99-110`
- `supabase/migrations/109_g3_social_events_foundation.sql:24-114`
- `supabase/migrations/179_notification_hub.sql:53-220`
- `supabase/migrations/205_social_order_actions.sql:1-119`
- `supabase/migrations/245_social_handoff_tokens.sql:1-71`
- `src/pages/CheckoutPage.tsx:1-11, 97-169`
- `src/lib/paymentGateway.ts:1-180`
- `src/pages/OrderTrackPage.tsx:1-169`
- `vite.config.ts:20-71`
- `package.json:6-45`
- `docs/BMB_MASTER_STATUS.md:1-27`
- `docs/BMB_AI_WORKING_STATE.md:1-5`