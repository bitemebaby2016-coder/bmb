# BMB — EXISTING SYSTEM VERIFICATION (WP0)

> สถานะ: WP0 verification report
> วันที่: 2026-12-03
> ขอบเขต: read-only audit; ไม่มีการโพสต์จริง ไม่มีการใช้เงิน ไม่มี production write
> Source of truth: actual code + migration files + git state

## 1. Git / Migration baseline

| รายการ | ค่า | สถานะ |
|---|---|---|
| Branch | `main` | VERIFIED |
| HEAD | `aec37117f2b0b6e70511c5c81bbbf2a6e1a8fe8` | VERIFIED |
| origin/main | `aec37117f2b0b6e70511c5c81bbbf2a6e1a8fe8` | VERIFIED |
| Working tree | `README.md` แก้ไข, `.kilo/plans/*` และ `docs/GAP_ANALYSIS_MARKETING_DECEMBER_2026.md` ใหม่ | VERIFIED |
| Migration numbered ล่าสุด | `246_unified_media_ingest_repair.sql` | VERIFIED |
| PROPOSED migrations | 3 ไฟล์ | NOT APPLIED |
| Production ledger | เอกสาร claim `246/246/246` | NOT PRODUCTION VERIFIED |

## 2. Integration Readiness Matrix

| Integration | Code evidence | Local code | API validated | Production verified | Gap |
|---|---|---|---|---|---|
| Marketing Hub | `src/pages/admin/AdminMarketing.tsx` | PRESENT | NOT TESTED | NOT VERIFIED | ต้องขยาย pillars/campaigns/manager |
| Approval workflow | `src/lib/contentApproval.ts`; `supabase/migrations/022_phases_5_7.sql`; `126_admin_content_and_queue.sql` | PRESENT | NOT TESTED | NOT VERIFIED | reuse เดิม; ห้ามสร้างซ้ำ |
| Scheduler | `src/lib/marketingAutoSchedule.ts`; `supabase/migrations/137_marketing_posts_rules.sql` | PRESENT | NOT TESTED | NOT VERIFIED | reuse เดิม |
| Publisher | `supabase/functions/social-publish-worker/index.ts` | PRESENT | NOT TESTED | NOT VERIFIED | Graph token ต้องตรวจ read-only |
| Automation queue | `supabase/functions/automation-worker/index.ts` | PRESENT | NOT TESTED | NOT VERIFIED | เพิ่ม job ใหม่ได้ |
| Cron bridge | `supabase/functions/cron-tick/index.ts` | PRESENT | NOT TESTED | NOT VERIFIED | reuse scheduler เดิม |
| Media library | `src/lib/bmbAdminApi_media.ts`; `src/lib/mediaIngest.ts`; `media_assets` | PRESENT | NOT TESTED | NOT VERIFIED | ต้องขยาย metadata |
| AI text/image | `supabase/functions/ai-proxy/index.ts`; `image-gen/index.ts` | PRESENT | NOT TESTED | NOT VERIFIED | reuse; เพิ่ม manager task |
| Video | ไม่พบ `video-gen` หรือ provider adapter | MISSING | NOT TESTED | NOT VERIFIED | WP4 |
| UTM/Pixel/CAPI | ไม่พบในโค้ด | MISSING | NOT TESTED | NOT VERIFIED | WP3 |
| Meta Ads | ไม่พบ | MISSING | NOT TESTED | NOT VERIFIED | WP5 |
| Tenant/brand scoping | `src/lib/tenantScopedReads.ts`; `products.brand_id`; `customer_channel_identities.brand_id` | PRESENT | NOT TESTED | NOT VERIFIED | ต้องรักษา RLS |

## 3. Credential / secret name matrix

| ชื่อ | ประเภท | สถานะใน session นี้ |
|---|---|---|
| `BMB_openrouter_api_key` | OpenRouter key ที่ Owner ระบุ | NOT READ; NOT PRINTED |
| `BMB_OPENROUTER_API_KEY` | ชื่อ secret ที่โค้ดเดิมใช้ | NOT READ; NOT PRINTED |
| `OPENROUTER_API_KEY` | legacy fallback | NOT READ; NOT PRINTED |
| `META_PAGE_ACCESS_TOKEN` | Meta page token | NOT READ; NOT PRINTED |
| `META_PAGE_ID` | Meta page id | NOT READ; NOT PRINTED |
| `AUTOMATION_TOKEN` | worker shared token | NOT READ; NOT PRINTED |
| `BMB_TICK_TOKEN` | cron tick token | NOT READ; NOT PRINTED |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_ANON_KEY` | Supabase runtime | NOT READ; NOT PRINTED |

หลักการ: local configured ไม่แปลว่า production configured; API validated ไม่แปลว่า production verified; ห้าม log value

## 4. Existing reusable workflow

1. `AdminMarketing` สร้าง post ผ่าน `createMarketingPost`
2. `submit_content_for_approval` สร้าง `content_approvals` pending
3. `review_content` เปลี่ยนเป็น approved/rejected (คนเท่านั้น)
4. `marketing_schedule_post` บังคับ approval='approved'
5. `automation-worker.marketing_publish` เรียก `social-publish-worker`
6. `social-publish-worker` โพสต์ Facebook Page feed/photos แบบ idempotent
7. `cron-tick` เรียก automation-worker ผ่าน pg_cron bridge

## 5. Known issues / risks

- ไม่มี production DB/secret access ใน session นี้
- Meta token/page permissions ยังไม่ยืนยัน
- Video provider contract และต้นทุนยังไม่ยืนยัน
- UTM/Pixel/CAPI ยังไม่มี
- Content Pillars/Campaign entity ยังไม่มี
- Media metadata ยังไม่รองรับ AI selection
- ต้องรักษา regression ของ cart/checkout/payment/order tracking

## 6. WP0 conclusion

- ระบบเดิมมี approval → scheduler → publishing ครบและต้อง reuse
- AI Marketing Manager ต้องเป็นเครื่องมือที่สร้าง draft และแผนเข้าคิวเดิม
- ไม่มีหลักฐาน production มากพอที่จะสรุปว่า production ready
- WP1 สามารถเริ่มต่อได้โดยไม่ต้องรอ production access เพราะเป็น additive schema/UI