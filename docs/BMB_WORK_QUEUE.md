# BMB — WORK QUEUE (งานค้างทั้งหมดที่ยังไม่ปิด)

> **Canonical work queue** ตาม protocol §2.3 — เอกสารนี้คือแหล่งข้อมูลเดียวสำหรับงานค้าง
> - รวม: Remaining Live Tests + Blocked Tasks + Tasks Requiring Owner Decisions
> - ไม่มีงานที่ CODE_CLOSED อยู่ในนี้ (งานที่ปิดแล้วไปอยู่ CHANGELOG)
> - สถานะใช้: PLANNED / IN_PROGRESS / BLOCKED / LIVE_TEST_PENDING / LIVE_VERIFIED
> - อัปเดตจาก `docs/BMB_REMAIN_TESTS_LIVE_2026-11-23.md` (source) + `docs/BMB_MASTER_STATUS.md` + `docs/BMB_REQUIREMENT_RECONCILIATION.md`

---

## 🔍 RECONCILIATION 2026-12-14 — ป้ายคิวเทียบความจริง (ตรวจจาก ledger + EF list + secrets + โค้ด)

> วิธีตรวจ: `supabase migration list --linked` (Remote **001–257 ต่อเนื่อง**), `supabase functions list` (เวอร์ชัน deployed จริงวันนี้), รายชื่อ secret (เฉพาะชื่อ ไม่เปิดค่า), อ่านโค้ด worker แต่ละตัว · ข้อความเดิมในไฟล์ข้างล่างคือประวัติ ณ วันเขียน — ถ้าขัดกับสรุปนี้ ให้ถือสรุปนี้

**ป้ายที่แก้แล้ววันนี้ (3 จุด MIGRATION_PENDING ทั้งหมด stale):**
- **R154:** หัวข้อ `MIGRATION_PENDING` → **MIGRATION_APPLIED (238)** — เนื้อความเดิมในบล็อกก็เขียนเองว่า apply 238 แล้วตั้งแต่ 2026-11-30 + ledger 238 อยู่จริง · เหลือแค่ LIVE_TEST + ขั้น “นำเข้าจาก products.addons เข้าคลัง” ที่ยังไม่ยืนยันว่า Owner กดไปแล้วหรือยัง
- **R74:** `migration 236 PENDING APPLY` → **APPLIED (236 ใน ledger ต่อเนื่อง)** · เหลือ LIVE_TEST พิมพ์สติกเกอร์จริงเท่านั้น
- **R199:** `(รอ db push)` → **255 APPLIED แล้ว** (เนื้อความเดิมระบุ Owner apply ผ่านดี + ledger มี 255) · เหลือ LIVE_TEST สั่งจริงยอดถึงเกณฑ์ค่าส่ง 0฿
- **R206 หมายเหตุเดิม** "(251 ไม่ repair — schema ไม่อยู่ใน prod)" เป็นสถานะ ณ 2026-12-12 — **ภายหลัง 251 APPLIED แล้ว** (ledger Remote มี 251 · MASTER_STATUS บันทึก apply + repair ไว้แล้ว) อ่านข้อความประวัติประกอบหมายเหตุนี๊
- **ตารางสรุปเดิม (2026-11-26)** และแถว `DONE/READY_FOR_TEST` ในตาราง Roadmap ด้านล่างเป็น snapshot ณ วันนั้น — เวอร์ชัน EF จริงวันนี้: automation-worker **v83** · cron-tick **v16** · ai-proxy **v91** · marketing-manager-worker **v7** · social-ai-worker **v94** · social-post-worker **v77** · image-gen **v35** · video-gen **v4** · marketing-measurement-worker **v2** · meta-ads-worker **v1** · video-compose-worker **v1** · social-publish-worker **v43** (ทุกตัว ACTIVE)

**ตรวจรายบล็อก PARTIAL/BLOCKED (งานอะไร / เสร็จแค่ไหน / ทำไมยังไม่ปิด / ปลดบล็อกยังไง):**

| รหัส | งานอะไร | เสร็จแค่ไหน (หลักฐาน) | ทำไมยังไม่ปิดสนิท | ปลดบล็อกโดย |
|---|---|---|---|---|
| **AM-WP0-04** | เช็ก Meta Page/token แบบ read-only (เพจไหน/token ใช้ได้ไหม) | **DONE (Owner ยืนยัน 2026-12-14): token เป็น long-lived ใช้อยู่ตลอด ทุกอย่างอยู่ใน env local** (`.env.local` มี META_APP_ID/APP_SECRET/USER_ACCESS_TOKEN/PAGE_ID/PAGE_ACCESS_TOKEN ครบ — AI ตรวจรายชื่อคีย์แล้ว) · secret production มีครบชุดเดียวกัน · `social-publish-worker` v43 deployed ยิง Graph `/feed` จริง · เคยเช็กใช้ได้จริงมาตลอดตาม Owner | — (ปลดบล็อกแล้ว: เหตุเดิม “ไม่มี secret access” ไม่ตรงความจริง) | — ปิดรายการได้เลย |
| **AM-WP4-TMPL-01** | วิดีโอโปรโมชันจากเทมเพลต (storyboard + ffmpeg ตัดต่อ) | **UNBLOCKED (Owner ยืนยัน 2026-12-14): ใช้จากเครื่องเราเองได้และเคยเจนได้แล้ว** — `poll.ts` เป็น standalone poller ออกแบบให้รันบนเครื่องที่มี ffmpeg เอง (ตั้ง `FFMPEG_PATH`/`FFPROBE_PATH`/`THAI_FONT_PATH` + `SUPABASE_SERVICE_ROLE_KEY`) · บนเครื่อง dev นี้มีไบนารี ffmpeg อยู่จริง · EF `video-compose-worker` v1 deployed เป็นประตูเรียกงานฝั่ง Supabase | ไม่มีบล็อกการใช้งานอีกต่อไป — VPS/`bmb-video` container เหลือเป็นทางเลือกเฉพาะเมื่ออยากให้เจนอัตโนมัติถาวร 24 ชม. โดยไม่เปิดเครื่องเรา | ไม่ต้องทำอะไรเพื่อปลดบล็อก · (ทางเลือกระยะยาว: โฮสต์คอนเทนเนอร์ถาวร) |
| **AM-WP3-01..07** | UTM/Pixel/CAPI + ผูกผลลัพธ์ออเดอร์/รายได้ | schema 250 applied · `marketing-measurement-worker` deployed v2 · tenant isolation ปิดแล้ว (AM-REC-04) | **ขอบเขตงานที่เหลือยังไม่ได้ทำ:** ไม่มี attribution เชื่อม UTM→order/revenue (วัดได้แค่ landing) — เป็นงานสร้างใหม่ ไม่ใช่ของพัง | อนุมัติสโคป attribution (เก็บ utm ลงออเดอร์ + รายงาน) แล้วทำเป็นงานแยก |
| **AM-WP5-01..06** | Meta Ads (สร้างแคมเปญ/งบผ่าน Meta) | `meta-ads-worker` deployed v1 · โหมดปัจจุบัน **DRAFT_ONLY** โดยตั้งใจ (สร้างดราฟต์ รอคนอนุมัติ ไม่ยิงเงินเอง) | การเปิดยิงโฆษณาจริงต้องใช้เงินโฆษณาและการอนุมัติแยก — ยังไม่ได้รับอนุมัติ งานจึงหมิ่นอยู่ชั้นดราฟต์ | Owner อนุมัติเปิดเส้นทาง Ads จริง (งบ/เพจ/สิทธิ์) เป็นงานแยก |
| **AM-WP4-02..07** | งานวิดีโอที่เหลือต่อจาก WP4-01 (chain+worker เสร็จแล้วที่ R175/video-gen v4) | WP4-01 เสร็จ: model chain seedance→hailuo + menu refs + overlay 9:16 ใช้ได้ | ข้อ 02–07 เป็นสโคปที่ยังไม่เคยแตกงาน/อนุมัติรายข้อ (ไม่ใช่โค้ดพัง) | แตกสโคปทีละข้อแล้วอนุมัติเป็นงาน ๆ ไป |
| **§T: T-A/T-D/T-E** | เทสต์รันไทม์บน production: เดินออเดอร์ครบวงจร / ไรเดอร์ POD+GPS จริง / แอดมินปิดวงจรครบ | โค้ดทุกเส้นทางมีจริงและเคยผ่านบางส่วนแล้ว (กลุ่ม E/H ไรเดอร์+แผนที่+สติกเกอร์ LIVE_VERIFIED) | ขาด **คน+อุปกรณ์+ข้อมูลจริง** (มือถือ/บัญชีไรเดอร์/GPS จริง) — เป็นงานลงมือทดสอบ ไม่ใช่งานโค้ด | Owner นัดรันตามแพ็กเทสต์ด้วยอุปกรณ์จริง (ระบุใน Test Execution Log ด้านล่าง) |
| **§T: CAP-10/11/13/14/18** | โหลด/ความจุ (concurrency, stress) | ไม่เคยรัน | นโยบายปัจจุบันคือ **production-first ไม่มี staging** — ยิงโหลดใส่ production เสี่ยงกระทบร้านจริง จึงไม่มีสภาพแวดล้อมให้ทดสอบ | Owner ตัดสิน: สร้าง staging ครั้งเดียวแล้วรัน CAP ที่นั่น หรือยอมรับว่าไม่รัน CAP (บันทึกเป็น accepted risk) |

**กลุ่ม LIVE_TEST_PENDING ที่เหลือทั้งไฟล์ (~50 บล็อก R-xxx + กลุ่ม E/F/G/H/I)** = โค้ดปิดแล้ว (CODE_CLOSED + gates ผ่าน ณ วันนั้น) ไม่ใช่งานโค้ดค้าง · **Owner แจ้ง 2026-12-14: มีการทดสอบและแก้ต่อเนื่องอยู่โดยตลอด จึงยังไม่ได้ประกาศปิด — Owner จะแจ้งปิดรวมหลายรายการทีเดียว** ป้าย LIVE_TEST_PENDING ในแต่ละบล็อกจึงคงไว้จนกว่า Owner ประกาศปิดชุดนั้น (ห้ามตีความว่า “ขาดคนทดสอบ”) — ยกเว้นที่ระบุในตารางด้านบนว่าเป็น PARTIAL จริง (WP3 attribution / WP5 โหมดดราฟต์ / WP4-02..07)

---

## R209 — PWA Logo + Install Banner (2026-12-15) — CODE_CLOSED · MIGRATION_APPLIED (258–260) + LEDGER_REPAIRED · DEPLOYED · LIVE_TEST_PENDING (อุปกรณ์จริง)

| Task ID | งาน | สถานะ | Evidence |
|---|---|---|---|
| R209-CODE | โลโก้ PWA ฝั่งเซิร์ฟเวอร์ (ไอคอนเจน 192/512/maskable/apple-touch จากแอดมินอัปโหลด + manifest จริง) + banner ติดตั้งในเว็บเอง (engagement-gated, dismiss 14 วัน, iOS guide) + ยุบ capture เป็น early script เดียว + Push icon ตามโลโก้ | CODE_CLOSED (local gates) | vitest เต็ม **328 ไฟล์/3,665 ผ่าน** (ใหม่ brandIconGen 7 + pwaManifest 8 + pwaInstall 9) · tsc 0 · lint OK · build OK · worker dry-run bundle OK (7.24 KiB) · Phase 0 evidence: โลโก้ BMB ปัจจุบันใน DB เป็น WebP **160×160** (ตัวต้นเหตุไอคอนไม่ติด), default brand มีตัวเดียว (`brand-bmb-main`) |
| R209-APPLY | migration 258 (Owner apply ผ่าน SQL Editor) + 259/260 (AI apply ผ่าน Management API หลัง contract บน prod จับบั๊ก RPC) + repair ledger + backfill ไอคอน `brand-bmb-main` | **APPLIED 258–260 + LEDGER_REPAIRED (001–260 ต่อเนื่อง) + BACKFILLED** | Owner apply 258 → AI probe schema ครบ (4 คอลัมน์ + index + RPC) → `migration list` Remote ขาด 258 → `repair --status applied 258` · contract 258 รันบน prod (ROLLBACK) จับบั๊กจริง 2 ชั้น: fixture FK + RPC 42702 ambiguity (แฝงตั้งแต่ m080) → **259** (`#variable_conflict use_column`) → เจอ RETURN `t.tenant_id` ไม่มีจริง (PK คือ `id`, เดิมคืน NULL เงียบ) → **260** (`t.id AS tenant_id`) · apply+repair ทั้งคู่ · contract รันซ้ำ **PASS บน production** + ยืนยัน fixture ตกค้าง 0 · backfill จาก `Logo/Head Logo.png` (500×500): อัปโหลด `icons/1797320719666-*.png` 4 ไฟล์ (curl public 200 image/png) + คอลัมน์ครบ 4 · **DEPLOYED 2026-12-15:** เว็บ auto-deploy จาก push `9c7ed696` (Pages env `SUPABASE_ANON_KEY`/`SUPABASE_URL` ตั้งผ่าน CF API + trigger redeploy) · EF `push-send` deploy แล้ว (`supabase functions deploy`) · Worker `bmb-tenant-proxy` deploy แล้ว (Version `6623708b`, vars SUPABASE_URL/ANON_KEY ใน wrangler.toml) · พิสูจน์สด: `/manifest.webmanifest` ที่ URL จริงคืนไอคอน Storage ชุด backfill (1797320719666) + `/apple-touch-icon.png` 200 image/png + ledger 260/260 |
| R209-LIVE | พิสูจน์สด: (1) PC Chrome **โปรไฟล์ปกติใหม่ (ห้ามใช้ Incognito — Chromium ไม่ยิง beforeinstallprompt ใน off-the-record เลย)** ถอนแอปเก่าใน `chrome://apps` → แตะ/คลิก → banner ขึ้น → ติดตั้ง → ไอคอนใหม่ · (2) Android เครื่องจริงติดตั้งใหม่ → ไอคอนหน้าจอโฮม + maskable ไม่โดนตัด · (3) iOS Safari → guide → Add to Home Screen ไอคอนเจน 180 · (4) แอดมินอัปโหลดโลโก้ใหม่ (≥192px, ห้าม SVG) → DevTools Manifest ไม่มี warning ขนาดไอคอนผิด, `/manifest.webmanifest` เป็น `application/manifest+json` · (5) FB WebView ยังใช้ banner เดิมได้ · (6) Push แจ้งเตือนโชว์ไอคอนแบรนด์ | LIVE_TEST_PENDING (เฉพาะอุปกรณ์จริง) | endpoint พิสูจน์สดแล้ว (manifest ไดนามิก URL จริง + apple-touch 200) เหลือทดสอบติดตั้งบนเครื่องจริงตามข้อ (1)-(6) · Owner อัปโหลดโลโก้ใหม่แล้ว (WebP 1000×1000 `logo-1797320759552.webp`) และชุดไอคอนเจนซิงก์ใหม่จากไฟล์นี้แล้ว (`1797322823367-*`, manifest URL จริงชี้ชุดนี้) — หมายเหตุ: อัปโหลดครั้งแรกชุดไอคอนยังไม่ตาม (น่าจะหน้า AdminBrands ที่แคชเก่า) ครั้งต่อไปให้ hard-reload (Ctrl+Shift+R) ก่อนอัปโหลดเพื่อให้ฟอร์มใหม่เจนไอคอนให้เอง · **CI: contract-tests แดงค้างตั้งแต่ 2026-12-14 (runs 864–871, ต้นเหตุ contract 020 probe 4 กม. ไม่ตรงสเปก 257 รัศมี 3.5 กม. — เกิดก่อน R209 แต่รอบ R209 ไม่ได้เช็ก CI หลัง push) → แก้ใน `e984b410` (contract 020 ใช้ 2 กม. ในรัศมี + assert raise ที่ 4 กม. และเติม step Contract 258 ใน workflow ซึ่งเดิมต่อสายแค่ w2 script ท้องถิ่น) → runs 872 (contract-tests) + 1298 (ci) SUCCESS = fresh replay 001–260 ผ่าน CI ครั้งแรก** · ไอคอนที่ติดตั้งไปแล้ว (รวมเครื่องในภาพต้นเรื่อง) **จะไม่เปลี่ยนเอง** ต้องถอน+ติดตั้งใหม่ — เป็นพฤติกรรมแพลตฟอร์ม ไม่ใช่บั๊ก |

---

## R208 — Delivery Tiers (2026-12-13) — MIGRATION_APPLIED (257) + LEDGER_REPAIRED · LIVE_TEST_PENDING (ทดสอบฟังก์ชัน)

| Task ID | งาน | สถานะ | Evidence |
|---|---|---|---|
| R208-CODE | ไทร์ 3.5/10 + ศูนย์ขนส่งหน้าเดียว + Checkout ป๊อบอัพ + Tier2 record (client + migration 257 เขียนไฟล์) | CODE_CLOSED | vitest เต็ม 325/3,640 · tsc 0 · lint OK · build OK |
| R208-APPLY | Owner apply migration 257 บน production + ledger repair | APPLIED + LEDGER_REPAIRED 2026-12-14 | Owner apply ผ่านดี → AI probe production: `compute_delivery_fee` มี `max_service_km`, core มี `third_party_rider`, มี `record_external_dispatch` (true ทั้งสาม) → `migration repair --status applied 257 --linked` → `migration list --linked` Remote **001–257 ต่อเนื่อง** |
| R208-LIVE | ทดสอบไลฟ์หลัง apply: (1) ศูนย์ขนส่งตั้ง radius 3.5/เพดาน 10/ราคาโซน (เปิดตรวจว่าโซนช่วง 3.5–10 เปิดใช้งานอยู่และราคาตรงที่ตั้งใจ) (2) สั่งที่พิกัดขอบ 3.4 (ไรเดอร์ร้าน+ส่งฟรีได้), 3.6 และ 5 กม. (ป๊อบอัพ→เลือกเรียกไรเดอร์ให้→ค่าส่ง=ราคาโซนเป๊ะ ไม่ส่งฟรีแม้ครบยอด), 10 กม. (ส่งได้), เกิน 10 (ส่งไม่ได้ ต้องรับที่ร้าน) (3) คิว dispatch เห็นป้าย Tier2•เรียกเอง + บันทึกผู้ให้บริการ/เลขงาน/ค่าจ้างจริงได้ | LIVE_TEST_PENDING | schema พร้อมแล้ว เหลือพิสูจน์พฤติกรรมจริงด้วยออเดอร์ทดสอบ |

---

## AI Marketing Manager Roadmap (2026-12-03) — RECOVERY PHASE 1 IN PROGRESS

> Recovery directive: `docs/RECOVERY_VERIFICATION_MATRIX_2026-12-04.md`
> WP0 report: `docs/EXISTING_SYSTEM_VERIFICATION_WP0.md`
> Status rule: old DONE/READY_FOR_TEST rows below are historical implementation claims, not acceptance evidence.

| Task ID | งาน | สถานะ | Evidence |
|---|---|---|---|
| AM-WP0-01 | Bootstrap 6 เอกสาร + Git/HEAD | DONE | WP0 report §1 |
| AM-WP0-02 | Audit Marketing Hub/approval/scheduler/publisher/media/AI | DONE | WP0 report §2 |
| AM-WP0-03 | Credential name matrix (ไม่มี value) | DONE | WP0 report §3 |
| AM-WP0-04 | Meta page/token read-only check | **DONE · UNBLOCKED 2026-12-14** | Owner ยืนยัน: token เป็น **long-lived** ใช้อยู่ตลอด + ทุกอย่างอยู่ใน env local (`.env.local` มี META_APP_ID/SECRET/USER_TOKEN/PAGE_ID/PAGE_ACCESS_TOKEN ครบ) + เคยเช็กใช้ได้จริงมาก่อน · AI ตรวจเสริม: secret ครบทั้ง local และ production (Supabase) · `social-publish-worker` v43 deployed ยิง Graph จริง — เหตุบล็อกเดิม "ไม่มี secret access" ไม่จริงแล้ว ปิดรายการนี้ |
| AM-WP0-05 | Scheduler/cron/publish code check | DONE | WP0 report §4 |
| AM-WP0-06 | WP0 verification report | DONE | `docs/EXISTING_SYSTEM_VERIFICATION_WP0.md` |
| AM-WP0-07 | Update work queue | DONE | ตารางนี้ |
| AM-WP1-01 | Migration 247 pillars/campaigns | APPLIED · REMOTE VERIFIED | `supabase/migrations/247_marketing_foundation.sql` |
| AM-WP1-02 | Migration 248 media metadata | APPLIED · REMOTE VERIFIED | `supabase/migrations/248_media_ai_metadata.sql` |
| AM-WP1-03 | Admin API foundation | DONE | `src/lib/bmbAdminApi_marketingFoundation.ts` |
| AM-WP1-04 | AdminMarketing UI | DONE | `MarketingFoundationPanel` + tab `foundation` |
| AM-WP1-05 | AdminMedia metadata UI | DONE | `MediaAiMetadataPanel` |
| AM-WP1-06 | Seed 7 pillars | DONE | migration 247 seed |
| AM-WP1-07 | Tests/lint/build | DONE | vitest 291/3299 · lint OK · build OK |
| AM-WP2-01 | aiPolicy manager task | DONE | `supabase/functions/_shared/aiPolicy.ts` |
| AM-WP2-02 | ai-proxy manager prompt/branch | DONE | `ai-proxy` + `_shared/marketingManagerPrompt.ts` |
| AM-WP2-03 | marketing-manager-worker | DONE | `supabase/functions/marketing-manager-worker/index.ts` |
| AM-WP2-04 | fact check | DONE | `src/lib/marketingFactCheck.ts` |
| AM-WP2-05 | draft RPC 249 | APPLIED · REMOTE VERIFIED | `supabase/migrations/249_marketing_manager_draft_rpc.sql` |
| AM-WP2-06 | automation/cron job | DONE · EFs DEPLOYED | เวอร์ชันปัจจุบัน (ตรวจ 2026-12-14): `automation-worker` v83 · `cron-tick` v16 · `ai-proxy` v91 · `marketing-manager-worker` v7 |
| AM-WP2-07 | Admin gap/status UI | DONE | `MarketingFoundationPanel` |
| AM-WP2-08 | Tests/lint/build | DONE | vitest 292/3306 · lint OK · build OK |
| AM-WP3-01 | UTM/Pixel/CAPI/analytics schema + API + UI | IMPLEMENTED · PARTIAL | `migration 250` · `MarketingGrowthPanel` · no order/revenue linkage |
| AM-WP3-02 | measurement worker + CAPI flush | IMPLEMENTED · PARTIAL | `marketing-measurement-worker` · tenant isolation open |
| AM-WP4-01 | video model chain + job worker | IMPLEMENTED · READY_FOR_TEST | R175 · `video-gen` (deployed) · seedance → hailuo · + menu refs/video upload/brand overlay 9:16 · migration 252 APPLIED · mode model/overlay · LIVE_TEST_PENDING |
| AM-WP5-01 | Meta Ads draft/budget governance | IMPLEMENTED · DRAFT_ONLY | `meta-ads-worker` · UI path fixed in Phase 1 |
| AM-WP35-01 | WP3–WP5 gates | IMPLEMENTED · PARTIAL | tsc 0 · lint OK · vitest 293/3314 · build OK |
| AM-DOC-01 | คู่มือภาษาไทยระบบการตลาด/โปรโมชั่น | DONE | `docs/BMB_MARKETING_MANUAL_TH.md` |
| AM-UI-01 | ยุบแท็บ AdminMarketing เหลือ 4 แท็บ รวม การตลาด AI + วางแผน & สร้าง | DONE · READY_FOR_TEST | `AdminMarketing.tsx` · legacy deep-link mapping |
| AM-UI-02 | เพิ่ม 5 inner tabs + แก้ Content Pillars ให้รวม 100% | DONE · READY_FOR_TEST | `AdminMarketing.tsx` · `MarketingFoundationPanel.tsx` · tenant-scoped pillars |
| AM-REC-01 | Recovery verification matrix | DONE | `docs/RECOVERY_VERIFICATION_MATRIX_2026-12-04.md` |
| AM-REC-02 | P0-1/P0-2 AI Manager schema recovery | **SET B DEPLOYED + LIVE_VERIFIED 2026-12-13** (manager v7 / automation v83 / cron v16) · LIVE_TEST โดย Owner: ตรวจดราฟต์ 6 ในคิวอนุมัติ | ชุด A เสร็จ: v2 อยู่ prod + repair ledger 251 (001–256 ต่อเนื่อง) · ชุด B เสร็จ: `invokeWorker` จริง + weekly gate/dedupe + tenant-scope P0-4 (เส้นทาง manager) + LIVE tick 00:45 UTC สร้าง pending 6 (tenant-bmb-001; crymebaby 0/skipped 2) ไม่ publish · เหลือ: Owner รีวิวดราฟต์บนไลฟ์ (follow-up ทั้งหมดปิดแล้ว ดู AM-REC-04) |
| AM-REC-03 | P0-3 Meta Ads authorized path | IMPLEMENTED · TESTED_LOCAL | UI calls `meta-ads-worker` |
| AM-REC-04 | P0-4 tenant isolation | CLOSED 2026-12-13 (DEPLOYED + LIVE_PROBED) | manager (Set B) + measurement (ตรวจ tenant/brand/campaign จริง, allowlist, ทิ้ง pixel จาก body) + video-gen (scope ตาม profiles.tenant_id, fail-closed) + MODEL_FB_PRIMARY slug เสียเงินซ่อมทุกงาน FB — พิสูจน์สดครบ (spoof→400, video cached, ai-proxy 200); residual เดียวที่บันทึก: tenant id ถูกเดาได้บน anonymous measurement endpoint (ผลกระทบจำกัดเมตริก landing) |
| AM-REC-05 | Phase 1 gates | DONE | tsc 0 · lint OK · vitest 294/3319 · build OK |
| AM-WP3-01..07 | UTM/Pixel/CAPI/analytics | PARTIAL | WP3 recovery pending |
| AM-WP4-01..07 | Video integration | PARTIAL | R175: WP4-01 (chain+worker+refs/overlay) READY_FOR_TEST · WP4-02..07 pending |
| AM-WP4-TMPL-01 | Template-based promo (storyboard + ffmpeg) | IMPLEMENTED · EF_DEPLOYED_v1 · **UNBLOCKED — เจนจากเครื่องเราเองได้** | แก้ไข 2026-12-14 ตาม Owner: **เคยเจนได้แล้วจากเครื่องเราเอง** — `poll.ts` เป็น standalone poller รันบนเครื่องไหนก็ได้ที่มี ffmpeg (ตั้ง `FFMPEG_PATH` ชี้ไบนารีในเครื่อง) ไม่จำเป็นต้องมี VPS · EF `video-compose-worker` ACTIVE v1 (ตัว HTTP เรียกเฉพาะตอนมี FFMPEG_PATH บนโฮสต์) · migration 253 APPLIED · VPS/`bmb-video` container เป็นเพียงทางเลือกถ้าต้องการรันถาวร 24 ชม. ไม่ใช่เงื่อนไขปลดบล็อก |
| AM-WP5-01..06 | Meta Ads governance | DRAFT_ONLY | WP5 integration pending approval |

> **การตัดสินใจ 2026-12-12 (Gate 0 — ชุด A-only):** Owner อนุมัติเฉพาะ **ชุด A** = ปิดช่องว่าง migration 251 ให้ ledger ต่อเนื่อง 001–256 ตามกฎ `BMB_MIGRATION_RULES.md` ทุกขั้น (Gate 1 contract/CI → Gate 2 fresh replay → Gate 3 backup สด+restore test → Gate 4 probe → Gate 5 Owner `db push` → Gate 6 verify → Gate 7 บันทึก) โดยห้ามข้ามด่านและหยุดทันทีถ้าด่านใดไม่ผ่าน · **ชุด B** (แก้ `invokeWorker` ที่ไม่มีนิยามใน `automation-worker/index.ts:771` + แก้ความถี่ cron ทุก 5 นาที + ปิด P0-4 tenant isolation + deploy `marketing-manager-worker`/`automation-worker` ตัวแก้) **ยังไม่ได้รับอนุมัติ ต้องขออนุมัติแยก** — ระหว่างชุด A ห้าม deploy worker และห้ามเรียก RPC บน Production

---

## R207 — QR-to-Checkout Ordering รายเมนู — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
- **งาน:** สแกน QR รายเมนู (`/shop?add=<b64url {v:1,id}>` — additive แยกขาดจาก `?cart=` REPLACE ของ Social AI) → เมนูลงตะกร้าเดิมผ่าน `cartStore.addItem()` → `/cart` → Checkout เดิม · เมนูมีแอดออนเปิด `OrderBuilderModal` ก่อน · สแกนซ้ำถามยืนยันก่อน +qty · Admin `ProductQrPanel` สร้าง/พรีวิว/ดาวน์โหลด PNG/พิมพ์ QR จาก catalog จริง (client-only ไม่มี migration/analytics)
- **หลักฐานเครื่อง:** unit `qrCartLink.test.ts` 23 · Playwright `e2e/qr-order.spec.ts` 7/7 (mobile viewport, catalog mock ที่ network layer) · vitest เต็ม 322/3,612 · tsc 0 · lint OK · build OK — **ยังไม่ใช่หลักฐานเครื่องจริง/production**
- **LIVE_TEST_PENDING (Owner):** (ก) Admin Products → ดาวน์โหลด QR เมนูไม่มีแอดออน → สแกนกล้อง iPhone + Android จริง ต้องไป `/cart` เห็นเมนูนั้น · (ข) สแกนซ้ำต้องขึ้นถามยืนยัน (ยกเลิก=จำนวนเดิม/ยืนยัน=+1) · (ค) เมนูมีแอดออนต้องเปิดตัวเลือกก่อนลงตะกร้า · (ง) สแกนเมนูที่สองต้องมีทั้งสองรายการในตะกร้าเดียวกัน · (จ) ไป Checkout ต้องสั่งต่อได้ (guest OTP / logged-in ตามเดิม) และปุ่ม "เพิ่มเมนูอื่น" กลับหน้าร้านได้โดยตะกร้าไม่หาย

## R206 — เพดานเมนูพรีออเดอร์ต่อวัน ตั้งค่าได้ 1–7 (order_policy.preorder_menus_per_day) — **CODE_CLOSED · MIGRATION_APPLIED (256) + LEDGER RECONCILED · LIVE_TEST_PENDING**
> Owner อนุมัติแทนกฎ 123 "เป๊ะ 2/วัน": เพดานสูงสุด 1–7 (default 2) ตั้งที่ AdminSettings นโยบายสั่งซื้อฯ · migration 256 `publish_menu_schedule` (Publish 1–เพดาน, เกิน→ERR_MENU_COUNT_INVALID, valid ครบทุกแถว) · **APPLIED production แล้ว (Owner apply ผ่าน) + ledger เท่า production:** AI probe marker ยืนยัน schema 252–256 อยู่จริงแต่ ledger ว่าง (DRIFT) → `migration repair --status applied 252 253 254 255 256` → `migration list --linked` Remote 252–256 ครบ (251 ไม่ repair — schema ไม่อยู่ใน prod ยังไม่ apply) · targeted R206 ที่ HEAD `774b32a9` ผ่าน 46/46 · **LIVE_TEST_PENDING (Owner รอทดสอบบนไลฟ์):** ตั้งเพดาน 3 ที่นโยบายสั่งซื้อฯ → Menu Schedule ติ๊ก 4 ต้องเตือนแดงทันที+Publish กดไม่ได้ ลดเหลือ 3 Publish ผ่าน (strip `3/3`, ลูกค้าเห็นครบ) → ตั้ง 7 ลง 5 ได้ → ตั้งกลับ 2 วัน 5 รายการยังเผยแพร่เดิมแต่ strip แดงเตือน (ไม่ถอดเอง)

## R195 — แอดมินไม่แสดงผลบนมือถือ/แท็บเลต — Shell flex-col stacking + HubShell padding — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
> ต้นเหตุ: AdminNav Shell เป็น flex แถวเดียวทุกจอ แถบเมนูมือถือ `w-full` อยู่ข้างเนื้อหา `flex-1` (basis 0%) บนจอ <1024px เนื้อหากว้าง 0px หายทั้งจอ (มือถือ+แท็บเลตแนวตั้ง) · แก้เป็น `flex-col lg:flex-row` + เนื้อหา `lg:flex-1` และ HubShell `px-4 lg:px-0` (หัวข้อ Hub ถูกตัดขอบจอ) · QA จริง 23 หน้า `/admin` × 6 ขนาดจอ 138/138 + Playwright spec `e2e/admin-shell-mobile.spec.ts` 3/3 · gates บน HEAD 2053f3b8: vitest 310/3,506 · build/lint ผ่าน · commits `2a2937ba` `7909b2e9` `856f8722` `165f0788` · **LIVE_TEST_PENDING:** Owner เปิด /admin บนมือถือจริง (hard-refresh ล้าง SW) → เนื้อหาเต็มจอใต้แถบ ☰ เมนู, drawer นำทางได้, ≥1024px sidebar ปกติ

## R181 — Structured error logging + Admin API helpers + Apply to 3 admin APIs — **CLOSED (internal refactor · ไม่มี LIVE_TEST_PENDING)** (เก็บไว้เป็นหลักฐานอ้างอิง ไม่ใช่งานค้าง)
> ใหม่ `src/lib/structuredError.ts` (`createStructuredError`, `handleAdminApiError`, `handleRpcError`, `logAndReturn`, `logAndThrow`) แทน `console.error` ด้วย `auditLog` + structured error object · ใหม่ `src/lib/adminApiHelpers.ts` (`singleQuery`, `maybeSingleQuery`, `rpcCall`, `paginatedQuery`, `storageUpload/Delete/GetSignedUrl`, `createAdminApiWrapper`) boilerplate ลดซ้ำ error handling ใน 20+ admin API · นำไปใช้ `bmbAdminApi_branches.ts`, `bmbAdminApi_ocr.ts`, `bmbAdminApi_inventory.ts` — ลบ `console.error` ~50 จุด · gates: tsc 0 / lint OK 742 ไฟล์ / vitest 300/3,414 / build OK (PWA v1.3.0) · **ไม่มี LIVE_TEST_PENDING** (refactor internal, ไม่มี UI/UX/DB change)

## R180 — ลากเรียงกลุ่มแอดออนไม่เคยบันทึก (drop ไม่ยิง) + ช่วงราคากลุ่ม +10-15 — **CODE_CLOSED + GATES PASS · DATA_REPAIR_DONE · LIVE_TEST_PENDING**
> Owner รายงาน "ลากเรียงแล้วฝั่งลูกค้าไม่เปลี่ยน + สงสัยสองการสั่งงาน" · พิสูจน์จาก DB: ทุกลิงก์ `sort_order=0` (ลากไม่เคยเขียน — `handleDragStart` ไม่มี `dataTransfer.setData` → เบราว์เซอร์ไม่ยิง drop) + tie-break popover (ลำดับแถว SQL) ≠ compose (localeCompare group_id) → popover โชว์ #1/#2 หลอกว่าบันทึกแล้ว · แก้ `ProductAddonChips` (setData + toast ล้มเหลว + container drop + ลำดับโชว์=กติกาเดียวกัน) · `linkGroup` INSERT auto max+1 · compose tie รองด้วย `group.sort_order` · **DATA_REPAIR:** ลิงก์ 3 เมนู (น่อง/สะโพก/อกไก่) = น้ำจิ้มฟรี 0 / Add-On 1 + recompose — อ่านกลับยืนยัน sort [0,1] + price_range [10,15] · รวมงานเช้าวันนี้: upsell maxItems · ราคาต่อตัวเลือก · ช่วงราคากลุ่ม (commits `0fae109d`→R180) · เทส +3 · gates: tsc 0 / lint OK / vitest 300/3,414 / build OK · **LIVE_TEST_PENDING:** Owner ลากเรียงกลุ่มใน popover → ไม่มี toast error → รีเฟรชหน้าลูกค้าเห็นลำดับใหม่ · ผูกกลุ่มใหม่ต้องต่อท้ายลำดับ (ไม่ tie 0) · หัวกลุ่มโชว์ `+฿10-15` จากราคาตัวเลือกจริง

## R179 — ห้ามสินค้าหมวดเดียวกันขึ้นอยู่ติดกัน (เธียเตอร์ + เซกชันเมนูแนะนำ) — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
> เมนูหมวดเดียวกันขึ้นเวที/ในช่องแนะนำติดกันเป็นคู่ · เพิ่ม pure helper `src/lib/categoryDiversity.ts` (`diversifyByCategory` round-robin greedy กระจายหมวด, best-effort) + ประยุกต์ `resolvePopularItems` (เมนูแนะนำ), `pickTheaterStage`, `FoodTheater.picks` (admin + daily) · เทส `r179CategoryDiversity.test.ts`(7) · gates: tsc 0 / lint OK / vitest 300/3,409 / build OK · **LIVE_TEST_PENDING:** Owner visual `/shop` เธียเตอร์ + เซกชันเมนูแนะนำ ไม่มีหมวดเดียวกันติดกัน

## R178 — Food-card อยู่ทรงเท่ากัน (แก้ "แสดงไม่เท่ากัน") — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
> การ์ดอาหารแต่ละใบสูง/สัดส่วนรูปไม่ตรงกัน · ต้นเหตุ (1) `.theater-rec-media` เคย 16/9 ต่างจากการ์ดอื่น 4/3 (2) ไม่มี uniform height/CTA ไม่ชิดล่าง/description ไม่สงวนช่อง · แก้ `src/index.css` เท่านั้น (aspect-ratio 4/3 ทุกการ์ด + CTA ชิดล่าง + `/menu` grid สูงเต็มแถว + สงวนช่อง description; เธียเตอร์ ring 3D ไม่ยืด) + เทส `r178CardConsistency.test.ts`(6) · gates: tsc 0 / lint OK / vitest 299/3,402 / build OK · **LIVE_TEST_PENDING:** Owner visual `/shop` (ส่งวันนี้/พรีออเดอร์/หมวดเมนู/เธียเตอร์ สูงเท่ากัน รูป 4/3 เท่าทุกใบ CTA ชิดล่าง) + `/menu` (การ์ดแถวเดียวกันสูงเท่ากัน ปุ่มชิดล่าง)

## R174 — Auto-slide ทุก 1 วินาที + หมุนวนตลอด, หยุดเมื่อเลื่อนหลุดเซ็กชั่น (IntersectionObserver) — **CODE_CLOSED + GATES PASS · DEPLOYED · LIVE_TEST_PENDING**
> เลื่อนอัตโนมัติแล้วไม่วน (ค้างไฟล์ 1) เพราะ setInterval เกิด stale closure (index ค้าง) · แก้ `FoodTheater.tsx` เพิ่ม `indexRef` + sync effect → interval อ่านค่าล่าสุด → ถึงไฟล์สุดท้าย wrap กลับไฟล์แรก (วน) ทุก 1 วินาที; manual = resetAutoplayTimer; เลื่อนหลุดเซ็กชั่น (IntersectionObserver) = หยุด · gates: tsc 0 / vitest 290/3,294 / build OK · **LIVE_TEST_PENDING:** Owner ทดสอบว่าcarousel เลื่อนอัตโนมัติทุก 1 วินาที + วน (ถึงไฟล์สุดท้ายกลับไฟล์แรก) ตลอด, เลื่อนหลุดเซ็กชั่นแล้วหยุด

## R173 — Unified Media Ingestion Layer + normalizeName + Theater 3-tier + data repair — **CODE_CLOSED + GATES PASS · MIGRATION_APPLIED (246) · DEPLOYED · LIVE_TEST_PENDING**
> เมนูที่ "ยังไม่ลงปฏิทิน" ไม่ได้อยู่ใน `menu_schedule` เลย เพราะไฟล์/เมนูมาจากหลาย bucket ไม่จัดไฟล์ถูกหมวด · แก้ `normalizeName.ts` (nameMatchKey) + `mediaIngest.ts` (ingestFromBucket/File/Url → bmb-images/<หมวด>/) + `FoodTheater.tsx` 3-tier (product_id→name→ซ่อน) + migration 246 (ผูก portfolio NULL product_id + v_theater_orphans) · gates: tsc 0 / vitest 290/3,294 / build OK · **MIGRATION_APPLIED (246 — ledger 246/246/246)** · **LIVE_TEST_PENDING:** Owner ทดสอบว่าทุกเมนูที่ product_id ไม่ตรงแต่ชื่อตรง → โชว์วันปฏิทินถูกต้อง + ไฟล์ bucket อื่นจัดเข้าหมวดอัตโนมัติ

## R172 — Food Theater name fallback ครอบคลุมทุกเมนู + auto-slide 1 วินาที — **CODE_CLOSED + GATES PASS · DEPLOYED · LIVE_TEST_PENDING**
> (1) R171 แก้ได้แค่เมนูเดียว เมนูพรีออเดอร์/เซมเดย์อื่นๆที่ตั้งก็ต้องทำให้เหมือนกัน (2) เพิ่มงานใหม่: เมนูในเธียเตอร์สลับอัตโนมัติทุก 1 วินาทีและหมุนวนด้วย · แก้ `FoodTheater.tsx` name map build จาก products ทั้งหมด + fallback `nameToScheduleMap[item.title]` + autoplay 5000ms→1000ms · gates: tsc 0 / vitest 289/3,285 / build OK · **LIVE_TEST_PENDING:** Owner ทดสอบว่าทุกเมนูที่ product_id ไม่ตรงแต่ชื่อตรง → โชว์วันปฏิทินถูกต้อง + เธียเตอร์สลับอัตโนมัติทุก 1 วินาที

## R171 — Food Theater schedule lookup ด้วย name fallback (ไม่ขึ้นกับ product_id ที่ตรงกัน) — **CODE_CLOSED + GATES PASS · DEPLOYED · LIVE_TEST_PENDING**
> เมนู "ปลา nilนึ่งสมุนไพร" ใน FoodTheater ยังโชว์ "ยังไม่ลงปฏิทิน" ทั้งที่แอดมินตั้งลงปฏิทินแล้ว · ต้นเหตุ `product_id` ใน 3 ตารางไม่สอดคล้องกัน · แก้ `FoodTheater.tsx` เพิ่ม `nameToScheduleMap` + fallback lookup โดยชื่อเมนู · gates: tsc 0 / vitest 289/3,285 / build OK · **LIVE_TEST_PENDING:** Owner ทดสอบว่าเมนูที่ product_id ไม่ตรงแต่ชื่อตรง → ยังโชว์วันปฏิทินถูกต้อง

## R169 — Food Theater picks ดึงข้อมูลปัจจุบัน (ชื่อ/รูป/ปฏิทิน) ไม่ฮาร์ดโค้ด — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
> แอดมินอัพเดทแล้วชื่อผิด + ตั้งปฏิทินแล้วแต่บอก "ยังไม่ลงปฏิทิน" · ต้นเหตุ picks ใช้ `item.title`/`item.image_url` (snapshot เก่า) + `schedule[p.id]` (portfolio ID ไม่อยู่ใน map) · แก้ `FoodTheater.tsx` ใช้ `real?.name`/`real?.image_url` + `schedule[p._realProduct?.id ?? p._theaterItem?.product_id ?? '']` · อัปเดต `r128TheaterModeBadges.test.ts` source-contract · gates: tsc 0 / vitest 66/66 · **LIVE_TEST_PENDING:** Owner ทดสอบบน `/shop` ว่าชื่อ/รูป/ปฏิทินตรงกับที่แอดมินตั้ง

## R168 — Food Theater ซิ้งรายการ + seed วันที่เป็นเวลากรุงเทพ — **CODE_CLOSED + GATES PASS · DEPLOYED · LIVE_TEST_PENDING**
> เพิ่ม focus/visibility handler ใน `FoodTheater.tsx` + เปลี่ยน seed เป็น `bangkokTodayISO()` · gates: tsc 0 / vitest 66/66 · **LIVE_TEST_PENDING:** Owner ทดสอบว่ารายการเธียเตอร์อัพเดทเมื่อแอดมินเปลี่ยน

## R150 — Cross-Tab Sync + Schedule Cache Invalidation — **CODE_CLOSED + GATES PASS · DEPLOYED · LIVE_TEST_PENDING**
> แอดมินแก้เมนู/schedule/theater แล้วลูกค้าไม่เห็นทันที (ต้องสลับ tab หรือรอ 60s) · แก้ `reloadChannel.ts` (BroadcastChannel wrapper) + `resetProductScheduleCache()` หลัง publish + broadcast reload signal หลังทุก CRUD operation · gates: tsc 0 / vitest 289/3,285 / build OK · **LIVE_TEST_PENDING:** Owner ทดสอบว่าแอดมินแก้เมนู/schedule/theater → ลูกค้าเห็นทันทีไม่ต้องสลับ tab

---

## R167 — LINE login (provider → `custom:line` custom OIDC key) + ledger repair 243–245 — **CODE_CLOSED + GATES PASS · LEDGER_REPAIRED · DEPLOYED · LIVE_TEST_PENDING**
> LINE login ได้ 400 `Unsupported provider: Provider line could not be found` — Custom OIDC Provider key จริง = `custom:line` (ชื่อแสดง `line`) · แก้ `src/lib/socialLogin.ts` ส่ง `custom:line` เมื่อ provider เป็น line · regression +2 tests (14 ผ่าน) · ledger repair 243/244/245 → **245/245** · gates: tsc 0 / lint OK / vitest 3,285 / build PWA v1.3.0 · **LIVE_TEST_PENDING:** Owner ทดสอบ LINE login บนไลฟ์

---

## R166-P8 — F-B3 (PSID Auto-Link ผ่าน opaque handoff token) — **CODE_CLOSED + GATES PASS · MIGRATION_APPLIED · DEPLOYED · LIVE_TEST_PENDING**
> Owner 3 คำตัดสิน: opaque token (ไม่ใช่ PSID ดิบ) · hook=checkout (+fallback login) · comment→messenger+is_comment
- **1:** **migration 245** `social_handoff_tokens` (token→PSID, TTL 15 นาที, single-use) + RPC `consume_social_handoff_token` (JWT, source='order_link')
- **2:** `socialOrderIntake` `CartLinkContext.h` + `encodeContextParam` เขียน h
- **3:** `social-ai-worker` สร้าง token + insert + ส่ง h
- **4:** `socialHandoff` decode h + `saveSocialHandoff` เก็บ h + `Layout` ส่ง h
- **5:** `notificationManager` `consumeSocialHandoffToken`/`linkSocialHandoffAfterOrder` + hook `createOrderDetailed`
- **ตรวจ:** tsc 0 · lint OK · vitest **289/3,283** · build OK (PWA v1.3.0) · **migration 245 APPLIED** · ledger **245/245**
- **ต้องทำ:** ✅ apply 245 แล้ว · ✅ deploy EF+web แล้ว (2026-12-01) · เหลือ Owner live test (คอมเมนต์→ลิงก์→สั่ง→AI จำ PSID) + fallback login hook (เล็กน้อย)
- **Evidence:** `docs/BMB_CHANGELOG.md` R166-P8 · `docs/PROD_DEPLOYMENT_RECORD_2026-12-01_F-B3.md`

## R166-P7 — F-TEN1 (Brand-scoped menu + social scoping + slug robustness) — **CODE_CLOSED + GATES PASS · MIGRATION_APPLIED · DEPLOYED · LIVE_TEST_PENDING**
> Owner: (1) slug อนาคต (2) ทุก brand เห็นเมนูตัวเอง (3) social scoping ครบ · `brand_id` nullable (NULL = shared)
- **1:** `brandResolver.ts` — `resolveTenantIdBySlug` + fallback 1b (tenant slug→default/first active)
- **2:** **migration 243** `products.brand_id` nullable + index · **244** `customer_channel_identities.brand_id` nullable + index
- **3:** ใหม่ `src/lib/tenantScopedReads.ts` (`brandScopeOr`/`scopeByBrand`)
- **4:** wire `getProducts`/`getSameDay`/`getPreorder`/`getFeatured`/`aiDbContext`/`shopContext`(+brandId+cache key)/`social-ai-worker`/`social-post-worker`
- **5:** `resolveOrCreateChannelIdentity` บันทึก brand_id
- **6:** เทส `contracts_243_244` (9) + `phase7BrandScoping` (9)
- **ตรวจ:** tsc 0 · lint OK · vitest **288/3,273** · build OK (PWA v1.3.0) · **migration 243/244 APPLIED** · ledger **244/244**
- **ต้องทำ:** ✅ apply migration 243/244 แล้ว · ✅ deploy EF แล้ว (2026-12-01) · เหลือ Owner live test (`?brand=cry-me-baby`)
- **Evidence:** `docs/BMB_CHANGELOG.md` R166-P7

## R166 — Cross-AI Consistency (upsell_config ครบทุกช่องทาง + single-source) — **CODE_CLOSED + GATES PASS · DEPLOYED · LIVE_TEST_PENDING**
> Owner: "ข้อมูลตรงกันทุกช่องทาง (โพส/คอมเมนต์/ข้อความ/สรุปออเดอร์→ตะกร้า/เว็บ)" · audit พบ divergence เดียว = upsell_config มีแต่เว็บ ไม่มี server
- **A:** ย้าย pure `upsellConfig` → `_shared/upsellConfig.ts` (generic) · `src/lib/upsellConfig.ts`=re-export+collectAddonGroups
- **B:** ย้าย `buildUpsellContext` → `_shared/aiUpsellContext.ts` · `src/lib/aiUpsellContext.ts`=re-export
- **C:** ใหม่ `_shared/upsellServer.ts` — `loadUpsellContext` (cart-based) + `loadUpsellPromoLine` (config-based)
- **D:** wire `social-ai-worker` (คอมเมนต์/Messenger) + `social-post-worker` (โพสต์)
- **E:** เทส `crossAiConsistency.test.ts` (13)
- **ตรวจ:** tsc 0 · lint OK · vitest **286/3,256** · build OK (PWA v1.3.0) · ไม่มี migration (ledger 242/242)
- **ต้องทำ:** ✅ deploy `social-ai-worker` + `social-post-worker` แล้ว (2026-12-01, exit=0) · เหลือ Owner live test
- **Owner live test:** เทียบ 4 ช่องทาง (เว็บ / คอมเมนต์โพสต์ / Messenger / โพสต์เจน) → ข้อมูลเมนู/ราคา/รอบ/upsell ตรงกัน
- **Evidence:** `docs/BMB_CHANGELOG.md` R166

## R159–R165 — AI Context Closure (BiteMeBaby context สมบูรณ์ก่อน tenant) — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
> Owner: "context ของ BiteMeBaby เองยังไม่สมบูรณ์ → พ่วงไปถึง tenant" · ปิดช่องว่าง 8 จุด (G1-G8) แบบ atomic ทีละไฟล์ · ห้ามแตะ cart/order/checkout/model routing
- **R159 (G5 context parity):** ใหม่ `supabase/functions/_shared/storeStatusLines.ts` (pure) · `aiDbContext.ts` เพิ่ม `delivery_rounds`+`menu_schedule`+STORE STATUS+MENU CALENDAR (cap 3,500→4,500) ให้เท่า server `shopContext.ts` · เทส `aiDbContext.test.ts` (13)
- **R160 (G7 upsell):** ใหม่ `src/lib/aiUpsellContext.ts` · `TalkToBite.composeRealContext()` async inject `upsell_config`→`resolveUpsellProducts` · เทส `aiUpsellContext.test.ts` (7)
- **R161 (G8 prompt data):** `aiService.ts` Omise→QR PromptPay, ลบรอบ/โซนตายตัว · `shopContext.ts` SHOP_FACTS=fallback, STORE STATUS=authority
- **R162 (G2 order memory — VERIFIED):** social-ai-worker inject orderHistory (1068) + cancel/modify canonical (1012-1044) ครบแล้ว · เทส `r97SocialOrderMemory.test.ts` (19)
- **R163 (G3/G6 memory continuity — VERIFIED as-designed):** guest=local+sessionStorage, auth=server timeline+hydrate (R63)
- **R164 (G1/G4 persona test):** ขยาย `socialAiContinuity.test.ts` ครอบ VOICE_MODE_DIRECTIVE (ห้าม "ค่ะ") (24)
- **R165 (fix — เมนูยังไม่ลงปฏิทินโผล่ "ขายได้วันนี้"):** wire `assessProductWindows` เข้า `aiDbContext.ts` แยก MENU เป็น Same-Day / Pre-Order / ผ่านรอบ (mirror server R100) · เทส `aiDbContext.test.ts` (14)
- **ตรวจ:** tsc 0 · lint OK · vitest **285/3,242** · build OK (PWA v1.3.0) · ไม่มี migration ใหม่ (ledger คง 242/242)
- **Owner live test:** ① `/talk-to-bite` ถาม "รอบส่งวันนี้" → ได้ข้อมูลรอบจริง ② ตั้ง upsell แล้ว AI แนะนำเพิ่ม ③ ถามชำระเงิน → ไม่พูด Omise
- **Phase 7 (TENANT F-TEN1) — ✅ ปิดแล้ว R166-P7:** brand-scoped menu + social scoping + slug robustness · migration 243/244 applied · EF deployed (ดูบล็อก R166-P7 ด้านบน)

---

## R154 — Add-on Library (relational) + ชิปผูกแอดออนเข้าเมนู — **CODE_CLOSED + GATES PASS · MIGRATION_APPLIED (238) · LIVE_TEST_PENDING** (ป้ายแก้ 2026-12-14: เดิมเขียน MIGRATION_PENDING ทั้งที่ 238 apply แล้วตั้งแต่ 2026-11-30)
- **Owner test:** ① `/admin/products` การ์ด “➕ จิ้มแอดออน” → popover ชิปกลุ่มจากคลัง กดผูก/ถอดได้ (มี ✓ เมื่อผูก) ② แท็บ “➕ แอดออน & อัพเซล” → เลือกเมนู → ชิปกลุ่มจากคลัง + “สร้างกลุ่มใหม่ในคลัง” + “นำเข้าจาก products.addons” ③ ส่วน “คลังแอดออน” สร้าง/แก้/ทำซ้ำ/ลบ (ลบแบบ soft เมื่อมีลิงก์) ④ หลังผูก/แก้กลุ่ม ราคาหน้าร้าน (OrderBuilder/Cross-sell) ตรงกับ products.addons ที่ compose เขียน (237 snapshot) ⑤ kitchen/inventory = อ่านอย่างเดียว (ชิป/บันทึกปิด)
- **ต้องทำ:** migration 238 **apply แล้ว (Owner 2026-11-30)** · backup daily-backup #48 OK · apply แล้วกด “นำเข้าจาก products.addons” ครั้งเดียวเพื่อย้าย JSON เดิมเข้าคลัง
- **Evidence:** `docs/BMB_CHANGELOG.md` R154 · gates 4/4 (vitest 278 ไฟล์/3,205) · fresh replay 001→238 ALL GREEN · เทส `r154AddonCompose.test.ts` (9) · `r154AddonLibrary.test.ts` (7)

## R153 — คำว่า “แอดออน” + ไอคอน ➕ + ปุ่มคืนค่าเริ่มต้น — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
- **Owner test:** ① เปิด `/admin/products` → แท็บ “➕ แอดออน & อัพเซล” ทุกข้อความเป็น “แอดออน” ไม่มี “ท็อปปิ้ง/🧁” ② การ์ดเมนูป้าย “+N แอดออน” ③ โซนอัพเซล → “↺ คืนค่าเริ่มต้น” → ค่ากลับเป็นค่าเริ่มต้น (ยังไม่บันทึกจนกดบันทึก) ④ หน้าร้าน/ตะกร้า/ครัวใช้คำ “แอดออน” เช่นกัน ⑤ แก้รายการที่โค้ด seed ไว้ได้ที่โซน A ตามปกติ
- **ต้องทำ:** ไม่มี migration ใหม่ · ledger 237/237 ยืนยันแล้ว
- **Evidence:** `docs/BMB_CHANGELOG.md` R153 · gates 4/4 (vitest 276 ไฟล์/3,189) · เทส `r152AddonUpsellTab.test.ts` ข้อ R153

## R152 — แท็บ "➕ แอดออน & อัพเซล" รวมจัดการ + อัพเซลที่แอดมินคุมได้ — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
- **Owner test:** ① `/admin/products` → แท็บ “🧁 แอดออน & อัพเซล” เลือกเมนู → เพิ่ม/แก้/ลบท็อปปิ้ง + บันทึก (มีผลในรอบโหลดถัดไป) ② ตั้งอัพเซล: เปิด/ปิด, auto/manual, หัวข้อ, จำนวนสูงสุด, เพิ่ม/ลบสินค้า, ผูกกับเมนูหลัก, allowlist cross-sell → บันทึกแล้วหน้าร้าน (OrderBuilder) เห็นหัวข้อ/รายการตามค่า ③ ปุ่ม “ไปที่การ์ดเมนูนี้” เปิดฟอร์มเมนูที่ถูกต้อง ④ เพิ่มสินค้าใหม่แล้วโหมด auto ขึ้นเองโดยไม่ต้องแก้อะไร ⑤ บัญชี kitchen/inventory = อ่านอย่างเดียว (ปุ่มบันทึกปิด)
- **ต้องทำ:** ไม่มี migration ใหม่ (ใช้ `business_settings` เดิม) · ledger 237/237 ยืนยันแล้ว
- **Evidence:** `docs/BMB_CHANGELOG.md` R152 · gates 4/4 (vitest 276 ไฟล์/3,188) · เทส `r152AddonUpsellTab.test.ts` (15)

## R151 — Add-on / Topping / Upsell closure (ราคาตรงทุกเส้นทาง + ครัว/สติกเกอร์เห็นท็อปปิ้ง + แอดมินตั้งเอง) — **CODE_CLOSED + GATES PASS · APPLIED PROD + LEDGER 237/237 · LIVE_TEST_PENDING**
- **Owner test:** ① ตะกร้า/เช็คเอาท์: ราคาท็อปปิ้งต้องตรงกับบิลจริง (ตั้ง promo_price แล้วต้องเห็นโปร + คูณจำนวนสินค้า) ② ครัว (`/admin/kitchen`): เห็นชื่อท็อปปิ้ง/ตัวเลือก/โน้ต ไม่ใช่ `[object Object]` ③ สติกเกอร์: ORDER LIST 4 บรรทัดมีรายละเอียดท็อปปิ้ง (ยาวเกินตัด …) ④ `/track/<order>`: เห็นบรรทัดท็อปปิ้ง ⑤ `/admin/products` → Toppings: ตั้งราคาต่อตัวเลือก/ปิดกลุ่ม/ซ่อน cross-sell ได้เอง (ไม่ต้องแก้โค้ด) ⑥ cross-sell: กดชิปแล้วตะกร้ามีท็อปปิ้งนั้นแล้วทันที
- **ต้องทำ:** ✅ migration 237 applied ผ่าน `supabase db push` (2026-11-30) + `migration list --linked` = 237/237 (ไม่มี gap/dup) · รัน `e2e/contracts_237_addon_pricing.sql` บน DB เป้าหมายเมื่อมี ephemeral DB (CI replay)
- **Evidence:** `docs/BMB_CHANGELOG.md` R151 · gates 4/4 (vitest 275 ไฟล์/3,174) · เทสใหม่ `r151AddonClosure.test.ts` (12) · contract `e2e/contracts_237_addon_pricing.sql` (9 เคส)

## R74 — Sticker: บรรทัดสถานะรอบ + NOTICE 2 บรรทัด + คิวพิมพ์เรียงตัว + สถานะสติกเกอร์ในหน้าสรุป — **CODE_CLOSED + GATES PASS · MIGRATION_APPLIED (236) · LIVE_TEST_PENDING** (ป้ายแก้ 2026-12-14: 236 อยู่ใน ledger ต่อเนื่อง 001–257 แล้ว เหลือพิมพ์จริงเท่านั้น)
- **Owner test:** ① รับออเดอร์ที่มีรอบจัดส่ง → สติกเกอร์ต้องติ๊ก ● ตรงรอบ (รอบเช้า/กลางวัน/เย็น) และ NOTICE พิมพ์ได้ 2 บรรทัด (ยาวเกินตัด …) ② รับออเดอร์/พิมพ์หลายใดต่อเนื่องพร้อมกัน → สติกเกอร์พิมพ์ทีละใบ ไม่ค้าง/ไม่เอ๋อ (คิวเรียงตัว) ③ `/admin/orders` การ์ดออเดอร์โชว์ป้าย "🖨 พิมพ์สติกเกอร์แล้ว / ⏳ ส่งไปยังเครื่อง / ❌ ล้มเหลว / — ยังไม่พิมพ์"
- **ยืนยัน:** QR เหลือพื้นที่ ~94px (จาก 150) ยังสแกนได้ · POS ออเดอร์ pickup ไม่มีรอบ = ไม่ติ๊กรอบ · สถานะสติกเกอร์บันทึกใน `print_jobs` (job_type='sticker') แบบถาวร ข้ามเครื่อง
- **ต้องทำ:** ✅ migration 236 อยู่ใน ledger production แล้ว (ยืนยัน 2026-12-14) · เหลือ Owner พิมพ์สติกเกอร์จริงตามหัวข้อ Owner test ด้านบน
- **Evidence:** `docs/BMB_CHANGELOG.md` R74 · gates 4/4 (vitest 274 ไฟล์/3,162) · เทสใหม่ `r74StickerShiftStatus.test.ts` (7)

## R205 — จัดระเบียบสถานะโปรให้ตรงกันทุกหน้า (เฟส 0-1) + Floating หมวดเฉพาะ (เฟส F) + Push UI (เฟส 2) — **เฟส 0-1 CODE_CLOSED · LIVE_TEST_PENDING**

> Owner อนุมัติแผนรวม 2026-12-12 (ทำครบ · Floating เป็นแท็บใหม่ใน /admin/marketing · Push ไม่แตะ backend) หลังพิสูจน์สถานะตีกัน 3 ต้นตอ: ป้ายรอตรวจ unconditional ใน PromotionsTab / ตัวเลขนับ ApprovalHistoryTab 0 หลอก (นับจากรายการกรองตามแท็บ) / ไม่มีสถานะกลาง (อนุมัติ+เปิดใช้+วันที่แยกสามป้าย ไม่มีขั้นถัดไป) → **เฟส 0:** `promoStatus.ts` สถานะเดียว (กลุ่ม 0-5 + ขั้นถัดไป) · **เฟส 1:** PromotionsTab โหลด approvals เอง ป้ายตามจริง เรียงตามกลุ่มความสำคัญ หัวกลุ่ม + confirm เปิดใช้โปรนอกช่วงเวลา/รหัสมีวรรค · ApprovalHistoryTab โหลด all 500 นับจริง · gates: 318/3,569 ผ่าน (flaky Errors 1 รอบแรกรันซ้ำหาย) · tsc 0 · lint OK · build OK · **เฟส F เสร็จ:** Floating เป็นแท็บ 🪧 โฆษณาลอยเฉพาะใน /admin/marketing (ย้ายจากท้าย report_settings) · pool ทุกแหล่งโปร่งใส+เหตุผล+ค้นหา · auto-save ทุกการแตะการ์ด · Preview/สรุปสด=resolver จริง+เหตุผลรายใบ · ตัดสวิตช์แหล่งที่ไม่อ่าน · gates 319/3,575 · **เฟส 2 เสร็จ — R205 ครบทุกเฟส:** pushErrorCopyThai แหล่งเดียว (prompt+ศูนย์แจ้งเตือน) · ศูนย์แจ้งเตือนโชว์อุปกรณ์ตัวเองที่ลงทะเบียน Push · เช็กลิสต์ใน AdminSettings (คีย์/สวิตช์/ขั้นทดสอบ/คีย์ตรงคู่ EF) · หมายเหตุ: สวิตช์ Web Push ในศูนย์แจ้งเตือนมีอยู่เดิม (R49) เติมเฉพาะที่ขาด · gates 320/3,579 · **LIVE_TEST_PENDING รวม R205:** ป้ายโปรตรงคิว · แท็บ 🪧 ตรงหน้าแรก · Push ตั้งคีย์+เปิดสวิตช์บนมือถือลูกค้าแล้วรับแจ้งเตือนได้ · (อนาคตถ้าต้องการ: ปุ่มทดสอบส่ง+จำนวนอุปกรณ์รวม = migration/EF ใหม่ รออนุมัติแยก) · **FIX ต่อเฟส F 2026-12-13 (R205-FIX · CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING):** แท็บ 🪧 พังเป็น ErrorBoundary บนไลฟ์ด้วย React #310 — ต้นเหตุ `useMemo approvedApprovalIds` (R205 F) อยู่หลัง `if (isLoading) return` ใน `FloatingAdTab` ทำให้ hook เพิ่ม 1 ตัวใน render รอบโหลดเสร็จ → ย้ายขึ้นก่อน early return + regression test `floatingAdTabHooksOrder` mount จริงผ่าน loading→loaded (พิสูจน์ย้อนกลับว่าแดงตรงจุดเมื่อคืนลำดับเดิม) · gates: vitest เต็ม 323/3,615 · tsc 0 · lint OK · build OK · **LIVE_TEST_PENDING เพิ่มเติม:** หลัง deploy เปิดแท็บ 🪧 โฆษณาลอยต้องผ่านข้อความกำลังโหลดแล้วเห็นสรุป “แสดงจริงตอนนี้ N ใบ” ไม่ขึ้น ErrorBoundary (รวมกับ LIVE_TEST ของเฟส F เดิม)

## R204 — Floating อนุมัติแล้วไม่ขึ้น (gate เทียบ URL รูป) + Push ตั้งค่าไม่ได้ (ไม่มี UI) — **CODE_CLOSED · LIVE_TEST_PENDING**

> Floating: resolver เช็กอนุมัติด้วย URL รูปในคิว แต่คิว pre-R203 ไม่มี image_url → อนุมัติแล้วถูกตัดถาวร → gate ใหม่ด้วย `approvedApprovalIds` (ผูก promotion.approval_id) + HomePage โหลด ids ส่งเข้า resolver (fallback เดิมคงไว้) · เงื่อนไขครบ: การ์ดใน FloatingAdTab enable + is_banner/active + ช่วงวันที่ + อนุมัติ · Push: เพิ่มการ์ดตั้งค่า push_config ใน AdminSettings (คีย์สาธารณะ VAPID ตั้งจาก UI ได้ + เตือนเมื่อว่าง · คีย์ส่วนตัวอยู่ EF secret ต้องตรงคู่) · SW/pushService/notification-dispatcher→push-send ตรวจโค้ดแล้วปกติ ไม่มีโค้ดพังฝั่งส่ง · gates: vitest เต็ม 316/3,556 ผ่าน · tsc 0 · lint OK · build OK · **LIVE_TEST_PENDING:** (ก) หน้าแรกเห็นการ์ดโปรที่อนุมัติ+เพิ่มใน Floating Ad แล้ว (ข) ตั้งคีย์สาธารณะใน AdminSettings ถ้ายังว่าง → ล็อกอินลูกค้ามือถือเปิดแจ้งเตือน → รับ push ทดสอบได้

## R203 — คิวอนุมัติแบนเนอร์หาเจอ (pending ไม่ถูกกรองวันที่ซ่อน + ส่งรูปเข้าคิว) — **CODE_CLOSED · LIVE_TEST_PENDING**

> Owner หาคิวอนุมัติโค้ดแบนเนอร์ไม่เจอบนไลฟ์: ตัวกรองเริ่มต้น "วันนี้" ซ่อน pending ที่สร้างเมื่อวาน + submit ไม่แนบรูปแบนเนอร์ → แก้ `shouldShowApproval` ให้ pending โชว์เสมอ + ส่ง banner_image/mascot เข้า `submitContentForApproval` + การ์ดคิวมีรูปตัวอย่าง + toast/แผงบอกที่ตรวจ (แท็บ ☑️ อนุมัติ & ตั้งเวลา / `?tab=approvals`) · หมายเหตุ: โค้ดที่ไม่ติ๊กแบนเนอร์ = ใช้ทันทีไม่เข้าคิว (เดิมถูกสเปก) · gates: vitest เต็ม 315/3,550 ผ่าน · tsc 0 · lint OK · build OK · **LIVE_TEST_PENDING:** เปิดแท็บ ☑️ อนุมัติ & ตั้งเวลา เห็นแถวแบนเนอร์เมื่อวานพร้อมรูป → อนุมัติ → แบนเนอร์ขึ้นหน้าแรกเมื่อ Floating Ad ตั้งรายการไว้

## R202 — ช่องลิงก์รูปแบนเนอร์ในฟอร์มโค้ดโปร วาง URL ได้ — **CODE_CLOSED · LIVE_TEST_PENDING**

> Owner ทดสอบไลฟ์ R201: ช่อง "ลิงก์รูปแบนเนอร์" (testid `promo-banner-image-url`) วางลิงก์ไม่ได้ เพราะ input มี `readOnly` ทั้งที่ผูก onChange → ปลด readOnly ใน `PromotionsTab` (วาง URL/พิมพ์เองได้) + placeholder "วาง URL รูปที่นี่ได้เลย" + พรีวิวรูปเมื่อมีลิงก์ (`promo-banner-preview`) · gates: vitest เต็ม 314/3,545 ผ่าน · tsc 0 · lint OK · build OK · **LIVE_TEST_PENDING:** วาง URL รูปในช่อง → ตัวอย่างรูปโผล่ → บันทึก → รูปขึ้นแบนเนอร์

## R201 — จุดสร้างโค้ดโปรกลับมาในแท็บ 📈 รายงาน & ตั้งค่า + ยุบตารางเผยแพร่เป็น dropdown — **CODE_CLOSED · LIVE_TEST_PENDING**

> Owner หาที่สร้างโค้ดโปรไม่เจอบนไลฟ์ (จุดเดิม `/admin/promotions` redirect ไป `/admin/marketing-promotions?tab=promotions` และหลุดจากเมนูหลัก) → ฝัง `PromotionsTab` ตัวเดิมแบบ embedded ใน `/admin/marketing` แท็บ `report_settings` ต่อจากแผงงบ/Kill Switch (`PromotionCodesPanel`, testid `mk-promo-codes-panel`) สร้าง/แก้/พักใช้/ลบโค้ดได้ในหน้านี้เลย ไม่สร้าง CRUD ซ้ำ · ตารางเผยแพร่เปลี่ยนจากตารางกว้างเป็น dropdown รายแถว (`<details>` testid `mk-publish-row-*`) ปิด = เห็นชื่อ+สถานะ เปิด = เวลาเผยแพร่/Provider ID/ครั้งที่ยิง/ข้อผิดพลาด · gates: vitest เต็ม 313/3,542 ผ่าน · tsc 0 · lint OK · build OK · **LIVE_TEST_PENDING:** เปิดแท็บ 📈 รายงาน & ตั้งค่า → สร้างโค้ดทดสอบแล้วใช้ที่ตะกร้า + กางแถวรายละเอียดการเผยแพร่ตรวจ Provider ID/ข้อผิดพลาด

## R200 — จัดระเบียบ UI เจนภาพใหม่ (ImageStudioPanel ขั้น ①-⑤ รวม 2 หน้า) — **CODE_CLOSED · LIVE_TEST_PENDING**

> Owner สั่งกลับมาเรื่องเจนภาพ+พรอมป์ล็อก UI ที่สับสน (แพกเกจอยู่แค่สตูดิโอ/ตำแหน่งวางคืออะไร/โพสต์สื่ออะไรขนาดเท่าไร) · ตรวจ taxonomy จริงจาก engine (`unifiedImageGeneration`) แล้วรวมฟอร์มเจนภาพซ้ำ 2 สำเนา (AdminMarketing + ContentTab) เป็น `ImageStudioPanel` ตัวเดียวเรียงขั้น ① ประเภทภาพ+ทางลัดวิดีโอ ② ต้นแบบจากเมนูทั้งหมด+ไฟล์เครื่อง+ชุดภาพ ③ รายละเอียดเฉพาะประเภท (แพกเกจเฉพาะตัดพื้นหลัง/ตำแหน่งวาง=คำบอก AI พร้อมที่เปิดใช้จริง) ④ ฉาก/ขนาด px จริง ⑤ พรีวิวพรอมป์ล็อก→เจน→อัลบั้ม→โพสต์ · แก้บั๊ก Studio extra ซ้ำ 2 จุดเหลือ 1 · engine/EF/migration ไม่แตะ · vitest เต็ม 312/3,537 ผ่าน · tsc 0 · lint OK · build OK · **LIVE_TEST_PENDING:** เปิด `/admin/marketing` แท็บ 🎨 สร้างภาพ และ `/admin/marketing-promotions?tab=content` ไล่ขั้น ①-⑤ (เลือกเมนูต้นแบบ → โหมดตัดพื้นหลังเห็นแพกเกจ+โน้ต 1024 โปร่งใส → พรีวิวพรอมป์ตรงที่ส่ง → เจนโปรไม่กรอกเงื่อนไขถูก guard → สร้างโพสต์เข้าคิวอนุมัติ) + คำถามค้างข้อ 9 ในแผน (ปุ่มตั้งเป็นโฆษณาลอยเขียน legacy key vs canonical / ตัดตัวเลือกแบนเนอร์เมนูที่ไม่มีกลไกจริงไหม — รอ Owner ตัดสิน ไม่บล็อก R200)

## R199 — ส่งฟรีครบยอดบังคับใช้จริง + ศูนย์ขนส่งรวมตั้งค่า + ไบท์เชียร์เมนูจริง — **CODE_CLOSED · MIGRATION_APPLIED (255) · LIVE_TEST_PENDING** (ป้ายแก้ 2026-12-14: 255 apply แล้วตามเนื้อความเดิมในบล็อกนี้)
> Owner สั่ง 3 ก้อน: ไบท์ Stage2 เปิดตลอดเชียร์เมนูจริงห้ามคิดเอง · กฎ 199 ส่งฟรีบังคับใช้จริง+แอดมินตั้งได้ (บอกตำแหน่ง UI) · รวมตั้งค่าขนส่งไว้ศูนย์ขนส่งผูกกัน · ทำครบ: migration 255 (waiver ใน compute_delivery_fee + create_order ส่งยอดรวม) · แท็บ "ตั้งค่าขนส่ง" แรกใน DeliveryHub (threshold/enforced/Bite Drive ฟอร์มเดียว merge delivery_policy) · ไบท์เลือกเมนูจริงจากแคตตาล็อกเท่านั้น · targeted ผ่านหมด · **Owner apply 255 แล้วผ่านดี + gate ชุดเต็มเทียบโปรดักชั่นผ่านครบ (vitest 311/3,529 · lint+brandNameGuard · build)** · **LIVE_TEST_PENDING:** ศูนย์ขนส่งตั้ง 199+เปิดสวิตช์ → สั่งจริงยอดถึงเกณฑ์ค่าส่งต้อง 0฿ + ไบท์เชียร์ชื่อเมนูจริง · **FIX ต่อ R199 2026-12-14 (R199-FIX · CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING):** Owner พบ bubble อัพเซลมุมจอพูดผิด/ซ้ำ 3 ชั้น — บรรทัดเล็ก “ส่งฟรีเมื่อครบ ฿{remaining}” เอายอดขาดไปติดป้ายเกณฑ์ (เกณฑ์จริง 199 ไม่ใช่ 120) และ bubble เชียร์เมนู ฿100 ทั้งที่ยอดขาด ฿120 ด้วยถ้อยคำส่งฟรีทันที · แก้: ลบบรรทัดเล็กใต้ bubble ออกทั้งหมด + `evaluateUpsell` พูดส่งฟรีเฉพาะเมื่อเมนูเชียร์ปิดยอดได้จริง ไม่งั้น bubble เงียบโดยแถบตะกร้าบอกยอดขาดที่เดียว (client-only กฎ `delivery_policy`→255 ไม่กระทบ) · gates: vitest เต็ม 325/3,641 · tsc 0 · lint OK · build OK · **LIVE_TEST_PENDING เพิ่มเติม:** หน้าร้านจริงต้องไม่มีบรรทัดเล็กใต้ bubble, bubble เงียบเมื่อเมนูเชียร์ไม่ปิดยอด, โชว์ “เพิ่ม X ฿Z ก็ส่งฟรีเลยครับ” เฉพาะเมนูปิดยอดจริง · follow-up แยกที่ยังไม่ทำ: กัน bubble ทับ CTA เธียเตอร์

## R198 — แถบ cross-sell ในตะกร้าไม่ชวนซื้อของฟรี (กลุ่ม 0฿) — **CODE_CLOSED · LIVE_TEST_PENDING**
> Owner ทดสอบสด R197 ผ่านแล้วแต่แถบ "ทานคู่กันอร่อยกว่า" ยังชวนซื้อกลุ่มน้ำจิ้มฟรี ฿0 (ของแถมในเมนู ไม่ใช่อัพเซล) · แก้: strip ข้ามกลุ่มที่ effectiveAddonPrice ≤ 0 ก่อนเช็ก allowlist (เลือกในหน้าต่างเมนูหลักยังได้ตามเดิม) · targeted 34 ผ่าน · **LIVE_TEST_PENDING:** เปิดตะกร้าเมนูอกไก่ฯ ชิปน้ำจิ้มฟรีต้องหาย ชิปขายจริงยังอยู่

## R197 — อัพเซลต้องไม่แนะนำเมนูที่ยังไม่ลงปฏิทิน — **CODE_CLOSED · LIVE_TEST_PENDING**
> Owner พบซ้ำว่า upsell แนะนำเมนูยังไม่ลงปฏิทินและสั่งได้ (เคยสั่งแก้ R165/R183 แล้ว) — ต้นตอ: หน้าต่างเลือกท็อปปิ้งไม่เคยส่ง orderMode ให้ตัวกรองข้ามโหมด (R183 ไม่ทำงานบนเส้นทางนี้) และไม่มีเช็ก menu_schedule เลยในสายอัพเซล · แก้: shared core เพิ่ม calendar guard (PRE_ORDER ต้องมีวัน published ≥ วันนี้) ครอบ auto/manual/perProduct + modal ส่ง deriveOrderMode + getProductScheduleMap ทุกครั้งที่เปิด · targeted ผ่านหมด · **LIVE_TEST_PENDING:** เปิดเมนูจองล่วงหน้ามีวัน → แนะนำต้องเฉพาะเมนูมีวันโหมดเดียวกัน เมนูไม่ลงปฏิทินไม่โผล่

## R196 — ช่องไฟ ORDER LIST 24px (ทางเลือก A): 312 จบใบเดียวที่ค่าตั้งร้าน 70/670 — **CODE_CLOSED · LIVE_TEST_PENDING**
> Owner พิมพ์สด R195 เหมือนเดิม 2 ดวง (deploy+hard-refresh แล้ว) — สาเหตุ: โควตา planner ที่ค่าตั้งร้านจริง 70/670 เหลือเปล่า 5 บรรทัด (เทสเดิมใช้ 709/0 กันหมด = จุดบอด) · Owner เลือก A ลดช่องไฟ OL 30→24 (ฟอนต์คง 20 ไม่แตะเครื่อง) → โควตาเปล่า 7 พอดี 312 จบใบเดียว · เพิ่มเทส 70/670+70/690 กันซ้ำ · หน้าดวง 690: ช่วย +1 บรรทัด (เปล่า 8) แต่เสี่ยง alignment (R41) ต้องใบวัดเทียบก่อน · **LIVE_TEST_PENDING:** Owner พิมพ์ 312 ที่ 70/670 ต้องจบใบเดียว (จบ [PAID] ไม่มี QR/ThankYou) + ตัดสินความแน่นช่องไฟ 24

## R195 — หลักเลือกสติกเกอร์ 2 แบบ: จบใบเดียวก่อน (QR→Thank You→เปล่า) ค่อยแบ่งดวง — **CODE_CLOSED · LIVE_TEST_PENDING**
> Owner ส่งรูป R194: 312 แบ่ง 2 ดวงดวงแรกว่างครึ่งใบ เสียสติกเกอร์ ("ดวงหลายบาท ลองเป็นม้วนแล้ว") เคลียร์หลัก: ฟอนต์ 20px ไม่ลดอีก พยายามจบในดวงเดียวมากที่สุด · planner ladder ใหม่: ใบเดียวมี QR → ตัด QR เหลือ Thank You ♥ → ตัด Thank You จบที่ [PAID] → ไม่ไหวจริงแบ่งดวง (ท้าย QR ก่อน ตัดเมื่อลดจำนวนดวงได้) · 312 = ใบเดียว Thank You (เดิม 2 ดวง) · targeted 16 ไฟล์ 130 ผ่าน · **LIVE_TEST_PENDING:** Owner พิมพ์ 312 ซ้ำต้องจบใบเดียวไม่มี QR · สั้นยังมี QR

## R194 — ฟอนต์ ORDER LIST ล็อก 20px เท่า ORDER ID (ไม่ลดขนาด) — **CODE_CLOSED · LIVE_TEST_PENDING (ทดลองตามคำสั่ง Owner)**
> Owner พิมพ์สด R193 แล้วขนาดเท่าเดิม (19px) สั่งลอง OL = ฟอนต์ ORDER ID (20px) ไม่ต้องลดขนาด · `STICKER_PLAN_CANDIDATES` = สเกลเดียว 20px/30px/QR · ผล: สั้น/ทดสอบ = 20px ใบเดียว · 312 = 7 บรรทัดแบ่ง 2 ดวง QR ท้าย · NOTICE ยังยุบแถวได้ · targeted 18 ไฟล์ผ่าน · **LIVE_TEST_PENDING:** Owner พิมพ์จริงเทียบความรำคาญ "แบ่งดวง" vs "ตัวเล็ก" — ถ้าแบ่งดวงแย่กว่าสั่งกลับบันไดลดสเกลได้ (แก้ candidates จุดเดียว) · R193 ส่วนบันไดสเกลถูก supersede โดยรายการนี้ (planner/wrap/แผงรวมยังใช้ต่อทั้งหมด)

## R193 — Printer/Sticker Consolidation: planner วัดจริงชุดเดียว PNG+HTML + รวมแผงตั้งค่าเครื่องพิมพ์ — **CODE_CLOSED · LIVE_TEST_PENDING**
> Owner ส่งภาพแผง 3 การ์ดซ้อน + ทดสอบสด 312 (R189-R191 ไล่แก้ปลายเหตุ) · อนุมัติแผนรวม planner: `planStickerLayout`+`TextMeasurer` วัดความกว้างจริง เลือกสเกลใหญ่สุด (ลอง NOTICE เต็มก่อนยุบ 1 แถว) PNG+HTML ชุดเดียว ลบ 6 tiers/4 capacities/HTML ladder · แผงตั้งค่าเครื่องพิมพ์รวมใบเดียว 3 ส่วน (testid เดิมครบ) + diagnostic `[sticker-plan]`/toast · ผล 312+โน้ตยาว: PNG 18px→**19px+QR** · HTML บีบสุดตัด QR→**17px+QR** · gates: vitest เต็ม 309/310 ไฟล์ (ตก shopRoute = AdminNav:143 พังอยู่ก่อนที่ HEAD งานขนาน ไม่เกี่ยว) · eslint/tsc ไฟล์งานสะอาด · **LIVE_TEST_PENDING:** Owner hard-refresh → พิมพ์ทดสอบ Bluetooth ค่าเดิม 80/680 → 312 ใหญ่สุดลงดวงเดียว+QR · โน้ตยาวครบ · ยาวมากแบ่งดวงไร้รอยต่อ · แผงใบเดียว 3 ส่วน

## R186 — สติกเกอร์เต็มบรรทัด (28) + ห้ามล้นดวง fit-or-split + ตัด emoji + NOTICE แถวเดียว — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
> Owner: รูปจริงบรรทัดสั้นกุด+ล้นดวงแถบเทา+R184 ยืดหน้าผิดกับกระดาษตัดดวง · "ใช้เต็มบรรทัดที่สุด ห้ามล้นดวง" อนุมัติแบ่ง 2 ดวง/ตัด emoji/NOTICE ยุบเมื่อสั้น · **Form:** perLine 24→28 (export) + `stripEmojiForPrint` ทุกช่องพิมพ์ · **PNG:** ยกเลิก page-growth · `stickerPageOlCapacities` (single 6/5 · first 14 · cont 10/9 · middle 18) + `stickerDrawPages` (ดวงเดียวจบ=layout เดิม · เกิน=ต้น/กลางมี "(มีต่อดวงหน้า)" → สุดท้าย ORDER LIST + ส่วนท้าย/QR) + NOTICE ไดนามิก · **Transport:** BT batch ทุกดวง (printService/stickerQueue) + HTML หลายใบ · printed นับเมื่อครบชุด (R185 เดิม) · gates: tsc 0 / lint OK / vitest **304/3,457** / build OK · **LIVE_TEST_PENDING:** Owner พิมพ์ออเดอร์ยาวแบบรูป → เต็มบรรทัด ไม่ล้นดวง ไม่มีกล่องดำ emoji

## R191 — สติกเกอร์ยุบ NOTICE แลกฟอนต์ใหญ่ (ขั้น notice1) — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
> Owner พิมพ์ 312 ซ้ำฟอนต์ไม่เปลี่ยน · วัดจริง 238 คลัสเตอร์: ชั้นปกติ 6 บรรทัดผ่านเฉพาะ NOTICE 1 แถว (โน้ตแชททำ NOTICE 2 แถว → ร่วง 17px) + แท็บค้างอาจถือ bundle เก่า · เพิ่มขั้น `mid18n1`/`compactn1` (NOTICE ยุบ 1 แถวแลกฟอนต์เดิม) ในตาราง `STICKER_TIER_INFO` ทั้ง PNG+HTML · 312+โน้ตยาวลงดวงเดียว **18px+QR** · gates: tsc 0 / lint OK / vitest **309/3,487** / build OK · **LIVE_TEST_PENDING:** Owner **hard-refresh (Ctrl+Shift+R)** แล้วพิมพ์ 312 ซ้ำ — ฟอนต์ต้องใหญ่ขึ้นชัด ลงดวงเดียว · **R193 (2026-12-10): implementation ถูก supersede ด้วย planner วัดจริง — ขั้น notice1 ถูกรวมเป็นกฎ "ยุบ NOTICE ที่สเกลเดิมก่อนลดตัว" ใน `planStickerLayout` (312+โน้ตยาวได้ 19px) · LIVE_TEST ของ R193 คือตัวตัดสินแทนรายการนี้**

## R190 — สติกเกอร์ชั้นกลาง 18px (ฟอนต์รายการใหญ่สุดที่ลงดวงเดียว) — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
> Owner รูปจริง 312: เลย์เอาต์ดีขึ้นมากแต่ฟอนต์ ORDER LIST อ่านไม่ออกเล็กมาก · สาเหตุบันไดหยาบ 19→17→15 ร่วงสุดทันที · เพิ่ม tier `mid18` (18px/ช่องไฟ 28/33+48 คลัสเตอร์ · QR ยังอยู่ · HTML 7.2px) คั่นก่อนชั้นบีบทั้ง PNG+HTML · gates: tsc 0 / lint OK / vitest **307/3,485** / build OK · **LIVE_TEST_PENDING:** Owner พิมพ์ออเดอร์ยาวแบบ 312 เช็กขนาดตัวรายการ (ใหญ่สุดที่ลงดวงเดียว)

## R189 — สติกเกอร์แถวต่อติด ":" เต็มใบ · ยาวมากเท่านั้นตัด QR เหลือ Thank You ♥ — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
> Owner ทดสอบ R188: ยังข้ามดวง/บรรทัดไม่เต็ม/เว้นหน้าแถวต่อ · สั่งใช้เต็มบรรทัดหน้าถึงหลังก่อน NOTICE + NOTICE 2→1 ถ้าต้อง + ตัด QR "ถ้ายาวมาก" + Thank You ขนาด SCAN FOR MORE · **Form:** pack แถวแรก/แถวต่อแยกกว้าง (30/44 · 36/52 · 40/60 คลัสเตอร์) · **PNG:** ค่าแถวต่อ x=52 ติด ':' · squeeze ตัด QR ทั้งก้อนเหลือ `Thank You for love ♥` 24px (♥ วาดได้จริง แทน emoji 💕) + caps squeeze ใหม่ (single 10) · **HTML:** สะท้อนเดียวกัน (20/27 · 24/32 · 27/36) · ผล: 312 ลง 1 ดวงชั้นปกติมี QR ฟอนต์เดิม · dedupe เชื่อมต่อมีตั้งแต่ R188 (ตรวจซ้ำแล้ว) · gates: tsc 0 / lint OK / vitest **307/3,483** / build OK · **LIVE_TEST_PENDING:** Owner กดรับออเดอร์ใหม่สด ๆ (อัตโนมัติต้องพิมพ์เอง) + พิมพ์ออเดอร์ยาวแบบ 312 (1 ดวงเต็มบรรทัด ไม่มีดวงว่าง)

## R188 — สติกเกอร์วัดตามตัวอักษรจริง (cluster 30/36/40) + บีบสุดลงดวงเดียว (NOTICE 1 แถว) · เชื่อม Bluetooth ก้อนเดียว — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
> Owner ทดสอบ R187: ยังข้ามดวง/ดวงว่างกลางใบ/บรรทัดจบกลางทาง · สืบสวน: นับ code unit ทำให้ไทยจบ ~⅔ แถว + printBatch แยกรายดวงของเฟิร์มแวร์ทิ้งดวงว่างเมื่อแบ่งดวง + warm ชนหน้าต่างเลือกเครื่องซ้อน (312 audit พังวินาทีเดียวกัน) · **Form/PNG/HTML:** ตัดบรรทัดตาม grapheme (30/36/40 · HTML 20/24/27) + ขั้นบีบสุด (ตัว 15/ช่องไฟ 22/NOTICE 1 แถว) → 312 ลง 1 ดวง · **niimbotBt:** `ensureConnected` promise เดียวทุกเส้นทาง · gates: tsc 0 / lint OK / vitest **306/3,475** / build OK · ข้อจำกัด: ยาวเกินบีบสุดยังมีความเสี่ยงดวงว่างจากเฟิร์มแวร์ (หายาก) · **LIVE_TEST_PENDING:** Owner กดรับออเดอร์ (เลือก B1 Pro ครั้งเดียว→อัตโนมัติทำงาน) + พิมพ์ออเดอร์แบบ 312 (1 ดวงเต็มบรรทัด)

## R187 — สติกเกอร์เต็มบรรทัดสตรีม+บีบลงดวงเดียว+แบ่งดวงไร้รอยต่อ · warm-connect แก้อัตโนมัติพัง · ตัวนับแยก stuck/nojob — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING** (docs entries อยู่ working tree รอ commit รวมกับอีกแชท — ดู BMB_CHANGELOG R187)
> Owner ทดสอบแล้วสั่ง 3 เรื่อง + อนุมัติ 5 ข้อ · หลักฐาน DB: 859 audit sent→failed ใน 1 วิ (auto) · พิมพ์เองสำเร็จ (attempts=3) = gesture หมดอายุก่อนเชื่อม Bluetooth · **Form:** stream pack เต็มบรรทัด (ตัดที่ตัวคั่นใกล้ขอบสุด) + compact 32 + orderListSegs · **PNG:** 3 ขั้น (ปกติ→บีบ 17px/26px ลงดวงเดียว→แบ่งดวงไร้โลโก้ "ORDER LIST ต่อ · {ท้าย}") · **HTML:** สะท้อนเดียวกัน · **Warm:** `niimbotWarmConnection` เตะในจังหวะคลิก (Orders 2 ทาง + POS) ใช้ reuse การเชื่อมต่อของไลบรารี · **Filter v2:** `stickerQueueState` แยก ❌ stuck / 🏷 nojob + ระบุสโคปวันที่ในแถบเตือน · gates: tsc 0 / lint OK / vitest **305/3,469** / build OK · **LIVE_TEST_PENDING:** Owner กดรับออเดอร์ (เลือก B1 Pro ครั้งเดียว) → อัตโนมัติต้องพิมพ์เองได้ · 859 = 1 ดวงเต็มบรรทัด · ยาวสุด = 2 ดวงไร้รอยต่อ

## R185 — สัญลักษณ์สถานะพิมพ์สติกเกอร์ + ตัวกรอง/ตัวนับ "ค้างพิมพ์สติกเกอร์" + ปุ่มพิมพ์เอง — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
> Owner: "ออเดอร์ไหนปริ้นสติ้กเกอร์ไปแล้วได้ไหม บางครั้งไม่ได้ปริ้นอัตโนมัติ กลัวหลงออเดอร์" · เดิมมีป้าย R74 แต่จืด+ไม่มีปุ่มพิมพ์เองต่อการ์ด+ไม่มีตัวกรอง · **printService:** `stickerStatusBadge` (✅พิมพ์แล้ว/🖨รอยืนยัน/❌ไม่สำเร็จ/⏳รอพิมพ์/🏷ยังไม่พิมพ์ — outstanding ชัด) + `isStickerOutstanding` (pending/cancelled/failed ไม่นับ) + `begin/finishStickerPrintJob` เคารพ state machine m128 (failed→requested→sent · ack ข้าม · printed พิมพ์ซ้ำไม่แตะสถานะ) · **AdminOrders:** chip กรอง+ตัวนับ "(หน้านี้)" + แถบเตือนเหลือง + ปุ่ม 🖨 พิมพ์สติกเกอร์/พิมพ์ซ้ำ ทุกการ์ด (ข้ามสวิตช์ auto) + ป้ายรีเฟรชทันทีหลังพิมพ์ · gates: tsc 0 / lint OK / vitest **303/3,446** / build OK · **LIVE_TEST_PENDING:** Owner เช็กตัวนับค้าง+กรอง+กดพิมพ์ออเดอร์ค้างแล้วป้ายพลิก ✅ ทันที

## R184 — UI: เอาวงเล็บกำไรออกจากหัวข้อ cross-sell + สติกเกอร์ ORDER LIST ไม่ตัด ใช้ทุกบรรทัด/ทุกรายการ+แอดออน — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
> Owner: ฝั่งลูกค้า "ไม่ต้องแสดง (เรียงจากกำไรสูงสุดที่ร้านตั้งค่า)" + สติกเกอร์ "มีบรรทัดทำไมไม่ใช้ทั้งหมด ตัดข้อความทิ้งทำไม ต้องมีทุกรายการรวมถึงแอดออน" · **UI (`AddonCrossSellStrip.tsx`):** หัวข้อเหลือ "✨ ทานคู่กันอร่อยกว่า" · **Form (`stickerForm.ts`):** `packStickerLines` ใหม่ (segment สั้นไม่ตัดกลางคำ · segment ยาว wrap grapheme ครบทุกตัวอักษร · เลิก 4 บรรทัด/8 รายการ/'…') + ทุก item · **PNG (`stickerPng.ts`):** แถว = max(4, บรรทัดจริง) · QR ย่อในหน้าดวงก่อน ล้นจริงยืดหน้า + `stickerContentPageHeight()` · **Transport:** `pageH` ผูก PNG ↔ SetPageSize ทุกเส้นทาง BT (printService/stickerQueue/AdminPrintSettings) + HTML แถวไดนามิก/ใบยืด · gates: tsc 0 / lint OK / vitest **302/3,435** / build OK · ข้อจำกัด: QZ/dialog @page ตายตัว (BT ครบ) · NOTICE เดิม 2 บรรทัด · **LIVE_TEST_PENDING:** Owner เช็กหน้าตะกร้า (ไม่มีวงเล็บ) + พิมพ์สติกเกอร์ออเดอร์แอดออนยาว (ครบทุกบรรทัด)

## R183 — Cross-Date Upsell Guard + AI Warning (Talk to Bite) — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
> Owner: "ห้ามแนะนำอัพเซลข้ามวันที่สั่งไม่ได้ในรอบส่งเดียวกัน และถ้าไบท์ในทอล์คทูไบท์แนะนำให้ไบท์เตือนเรื่องวันด้วย" · **A (`_shared/upsellConfig.ts`):** `OrderMode` type + eligibility fields + `getProductOrderMode()` + `resolveUpsellProducts(orderMode?)` กรองโหมดตรงตะกร้า · **B (`_shared/aiUpsellContext.ts`):** `buildUpsellContext(orderMode?)` + **AI Warning** รันทีสองครั้งเปรียบเทียบ → inject `⚠️ BITE_WARNING:` พร้อมชื่อเมนูซ่อน + คำเตือนไทยให้ AI อ่าน · **C (`TalkToBite.tsx`):** `composeRealContext` คำนวณ `orderMode` จากตะกร้า (first item) ส่งเข้า context · gates: tsc 0 / lint OK / vitest **301/3,429** / build OK (PWA v1.3.0) · shared core ครอบ client + server EF · **LIVE_TEST_PENDING:** Owner ทดสอบ Talk to Bite — สั่ง same-day แล้วถาม AI "แนะนำเพิ่ม" → ต้องไม่มีเมนู pre-order + ถ้ามีใน config ต้องได้ยินเตือน

## R192-Marketing — Catalog menu detail + promo CTA — **CODE_CLOSED · LIVE_TEST_PENDING**
- **Owner test:** สร้างภาพโปรโมชั่น → เลือกเมนูจากแคตตาล็อก + กรอก CTA (เช่น สั่งเลย) → เจน: ภาพต้องสื่อถึงเมนูที่เลือก (รูปอ้างอิง + รายละเอียดเมนูใน prompt) และมีข้อความ CTA ตามที่กรอก · เทศกาล/เว็บ เลือกเมนูเดียวกันต้องได้รายละเอียดเมนูในพรีวิวเช่นกัน
- **Evidence:** docs/BMB_CHANGELOG.md R192-Marketing · เทส r182UnifiedImageGeneration (21)


## R188-Marketing — Reference honesty (สั่งใช้รูปอ้างอิงทุกประเภท + ฟ้องเมื่อโมเดลไม่ใช้รูป) — **CODE_CLOSED · EF DEPLOYED · LIVE_TEST_PENDING**
- **Owner test:** สร้างภาพ → เลือกเมนูจากแคตตาล็อก (รูปจริงแนบ) → เจนโปรโมชั่น/อาหาร: ภาพต้องใช้อาหารจากรูปจริงใบนั้น · ถ้าโมเดลไม่ใช้รูป ต้องขึ้นคำเตือน "โมเดลไม่ได้ใช้รูปอ้างอิงที่แนบ" ทันทีหลังเจน (ห้ามเงียบ)
- **Evidence:** docs/BMB_CHANGELOG.md R188-Marketing · เทส r182UnifiedImageGeneration (19) · EF image-gen DEPLOYED


## R187-Marketing — ธีมแบรนด์ + catalog reference + ย้ายพรีวิว (Marketing) — **CODE_CLOSED · EF DEPLOYED · LIVE_TEST_PENDING**
- **Owner test:** ① สร้างภาพ → เลือกเมนูจากแคตตาล็อก → เจน: ภาพต้องใช้รูปเมนูจริงใบนั้นเป็นต้นแบบ ② ไม่เลือกพื้นหลัง: ภาพต้องมีโทนแบรนด์ส้มอุ่น ③ พรีวิวพรอมป์อยู่ใต้ปุ่มพรีวิว เหนือปุ่มสร้างภาพ อ่านง่าย เปิดแสดงทันทีหลังกด ④ promo แบบเดียวกับรอบก่อน (ส่งฟรี ไม่มี %) ยังเจนผ่าน
- **Evidence:** docs/BMB_CHANGELOG.md R187-Marketing · เทส r182UnifiedImageGeneration (17) · EF image-gen DEPLOYED · หมายเหตุ: ชุดเต็ม fail 2 ตัวเป็นงานสติกเกอร์ขนาน ไม่เกี่ยวกับงานนี้


## R185 — แก้ console warning เหลือง (meta deprecated + manifest icon) — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
- **Owner test:** เปิด bite:​me-baby.com กด F12 → Console: warning เหลือง 2 กลุ่ม (apple-mobile-web-app-capable deprecated / Manifest src ignored) ต้องหายไป (error แดง driver_login 400 อาจยังอยู่ — คนละระบบ)
- **Evidence:** docs/BMB_CHANGELOG.md R185 · เทส runtimeBrandIcons.test.ts (4) · gates 4/4 (vitest 303 ไฟล์/3,447) · client-only


## R184 — Prompt rework (พรีวิว=ของจริง + prompt สั้นตามที่กรอก + ยุบ food purpose + แก้พรอมป์เอง + overlay) — **CODE_CLOSED + GATES PASS · EF DEPLOYED · LIVE_TEST_PENDING**
- **Owner test:** ① เจนครบ 4 purposes (ภาพอาหาร 2 โหมด/โปรโมชั่น/เทศกาล/เว็บ) — ส่วนที่ไม่กรอก (พื้นหลัง/มุม/แสง) ต้องไม่ถูกบังคับ ② พรีวิวพรอมป์ต้องตรงกับ "ดูพรอมป์ที่ส่งไปให้โมเดล" หลังเจน (system rules + user prompt) ③ เปิด "แก้พรอมป์เอง" แก้ถ้อยคำแล้วเจน → ภาพเปลี่ยนตามฉบับแก้ ④ โปรโมชั่นกรอกเงื่อนไขส่งฟรี (ไม่มี %) → เจนผ่าน ไม่มี "ส่วนลด 0%" และไม่แต่งเงื่อนไขเพิ่ม ⑤ เปิด overlay → ข้อความแถบล่างเป๊ะตามที่กรอก (วันที่เป็นข้อความไทย) ⑥ เปลี่ยนสัดส่วน 4:5 + มุมลายน้ำ → ภาพและลายน้ำย้ายจริง
- **ยืนยัน:** menu=สแควร์ 1:1, promo/festival/floating=4:5 เป็นค่าเริ่มต้น (Facebook) · EF image-gen รุ่นใหม่ DEPLOYED แล้ว (custom_prompt/aspect/system_rules)
- **Evidence:** `docs/BMB_CHANGELOG.md` R184 · เทส `r182UnifiedImageGeneration.test.ts` (15) · gates 4/4 (vitest 303 ไฟล์/3,446) · client + EF (ไม่มี migration)


## R182 — Marketing Creative Unification (unified image gen service + 5 creative purposes + prompt preview) — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
- **Owner test:** ① `/admin/marketing` (สร้างภาพ) หรือ `/admin/marketing-promotions` → เลือก "วัตถุประสงค์การสร้าง" ทั้ง 5 (เมนูสินค้า / มาร์เก็ตติ้งอาหาร / โปรโมชั่น / เทศกาล / เว็บ-โฆษณาลอย) → เจนได้ทุกแบบ ภาพเข้าอัลบั้มหมวดเดิม (menu/studio/promo/festival) ② กด "👁️ พรีวิวพรอมป์" → เห็น 7 องค์ประกอบ + สรุป prompt ตรงกับที่โมเดลได้รับ (เปิด details หลังเจนเทียบได้) ③ เลือกวัตถุประสงค์ "โปรโมชั่น" โดยไม่ระบุส่วนลดในช่อง "เพิ่มเติม" → ต้องถูกบล็อกพร้อมข้อความแนะนำ (ห้าม AI เรียกส่วนลดเอง) ④ พิมพ์เนื้อหาโพสต์ยาว ๆ แล้วเปิดพรีวิวพรอมป์ → เนื้อหาโพสต์ต้องไม่ปรากฏใน prompt ภาพ (§5.2) ⑤ แนบรูปต้นแบบ + มีแพกเกจ → วัตถุดิบสกัดอัตโนมัติ + แก้ได้ก่อนเจน (R143–R145 คงเดิม)
- **ยืนยัน:** default 1 รูป/กดสร้าง · ลายน้ำ/QA ทุกภาพเหมือนเดิม · Video Generation แยกจากภาพสมบูรณ์ (ไม่แตะ)
- **Evidence:** `docs/BMB_CHANGELOG.md` R182 · เทส `r182UnifiedImageGeneration.test.ts` (15) + source-contract 6 ไฟล์อัปเดต · gates 4/4 (vitest 301 ไฟล์/3,429) · client-only (ไม่ deploy EF · ไม่มี migration)


## R146 — Floating Ad เลือกภาพที่ AI เจนทุกหมวดใส่การ์ดได้ (คงกฏหมุนสลับเดิม) — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
- **Owner test:** `/admin` → Floating Ad → "รายการว่าง" ต้องมี 🖼️ **ภาพ AI เจน** (menu/studio/promo/festival/รูต) → กดเพิ่มหลายใบ → **บันทึกการตั้งค่าทั้งหมด** → `/shop` เห็นโฆษณาลอย 1 อันแนวตั้งกลางจอ → รีเฟรช/โหลดใหม่ = สลับอันถัดไป (หมุนวน) → กดปิด = หายจนจบ session
- **ยืนยัน:** การ์ดประเภท "ภาพ AI" มี badge สีเทา · ลิงก์ปลายทาง: รูปเมนู/สตูดิโอ → `/menu`, โปร/เทศกาล/รูต → `/promotions` · ภาพที่ `_disabled` ไม่ขึ้น · การ์ดเมนูเดิม (`menu`) ยังใช้ได้ (backward compatible) · หมุนสลับต่อ user เหมือนเดิม (R142)
- **Evidence:** `docs/BMB_CHANGELOG.md` R146 · gates 4/4 (vitest 273 ไฟล์/3,155) · client-only (ไม่ deploy EF · ไม่มี migration)

## R145 — Auto Reference Ingredients (สกัดวัตถุดิบ/ลักษณะอัตโนมัติ + แยกแพกเกจ) — **CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING**
- **Owner test:** `/admin/marketing` (Studio) + `/admin/marketing-promotions` → เลือก kind=studio/menu + แนบรูปเมนู (ทุกเมนู ไม่ใช่แค่ชะอม) → **ต้องเห็นสถานะ "กำลังสกัด…" แล้วเติม ingredients/appearance อัตโนมัติ** → แก้ได้ → ตั้งแพกเกจเอง → สร้างภาพ → ภาพให้วัตถุดิบจากจานจริงในแพกเกจที่ระบุ
- **ยืนยัน:** ไม่ต้องกดปุ่มสกัดก่อน · package ไม่โดน copy จาก appearance · เปลี่ยน kind=promo/festival หรือ refMode=style = ไม่สกัด (คงค่าเดิม)
- **Evidence:** `docs/BMB_CHANGELOG.md` R145 · gates 4/4 (vitest 273 ไฟล์) · client-only (ไม่ deploy EF · ไม่มี migration)

## R144 — Image-Gen สกัดวัตถุดิบจากรูปต้นแบบ (vision) ก่อนเจน — **CODE_CLOSED + DEPLOYED · LIVE_TEST_PENDING**
- **Owner test:** `/admin/marketing` Studio → แนบรูปเมนู + `reference_mode=ingredients` → กด `🔍 สกัดวัตถุดิบจากรูปต้นแบบ` → ตรวจ/แก้วัตถุดิบ+ลักษณะ → สร้างภาพ → ต้องให้วัตถุดิบจากจานจริง (เช่น ชะอม/ไข่เป็ด/กุ้ง) ในกล่องที่ระบุ
- **Evidence:** `docs/BMB_CHANGELOG.md` R144 · gates 4/4 (vitest 272/3,144) · deploy ai-proxy + image-gen exit=0

## R143 — Image-Gen prompt แยกประเภท + reference_mode + ห้ามโทนพาสเทล — **CODE_CLOSED + DEPLOYED · LIVE_TEST_PENDING**
- **Owner test:** `/admin/marketing` (Studio) + `/admin/marketing-promotions` → `แกงคั่วชะอมไข่เป็ด` + แพกเกจ `กล่องพลาสติกPP สีเหลี่ยม ฝาปิดสีดำ` + ขนาด `750 ml` + แนบรูปเมนู → ตรวจว่าภาพให้วัตถุดิบแกงชะอม/ไข่เป็ดในกล่อง PP ฝาดำ พื้นขาวสตูดิโอ มุม 45° หนึ่งสินค้าหนึ่งชุด · เปิด "ดูพรอมป์ที่ส่งไป" ได้ · ตั้งค่า `reference_mode` ได้ (auto/ingredients/style)
- **Evidence:** `docs/BMB_CHANGELOG.md` R143 · gates 4/4 (vitest 271/3,137) · deploy image-gen exit=0 · probe NEW_DEPLOYED · smoke status 200 promptOk=true cleanup DELETED

## 📊 สรุปสถานะ Work Queue (2026-11-26 r5 — WP2 CODE_CLOSED + PUSHED)

| กลุ่ม | จำนวนข้อ | สถานะ | รายละเอียด |
|------|----------|-------|-----------|
| **Phase 2 WP1 (Schema 219-223)** | 5 migration | ✅ **ACCEPTED + PUSHED** | 1cd696a — RLS org/branch + 33 integration IDs ALL PASS |
| **Phase 2 WP2 (PO RPC 224 + API)** | 1 migration + API | ✅ **CODE_CLOSED + PUSHED** | R111 — `contracts_wp2_224.sql` 10 cases ALL PASS · replay 228 OK |
| **Phase 2 WP3 (PO UI / E2E)** | UI + E2E spec | ✅ **CODE_CLOSED + PUSHED** | R112 — PurchaseOrderPage in PurchaseHub (real API) · API 5 tests · E2E spec LIVE_TEST_PENDING |
| **Phase 2 WP4 (GRN DB/RPC/API)** | 1 migration + API | ✅ **CODE_CLOSED + PUSHED** | R113 — `contracts_wp4_225.sql` 8 cases ALL PASS · replay 229 OK |
| **Phase 2 WP5 (GRN UI / E2E)** | UI + E2E spec | ✅ **CODE_CLOSED + PUSHED** | R114 — GoodsReceivingPage · E2E LIVE_TEST_PENDING |
| **Phase 2 WP6 (WAVG posting/reversal)** | 1 migration + DB tests | ✅ **CODE_CLOSED + PUSHED** | R115 — `contracts_wp6_226.sql` 9 cases ALL PASS · replay 230 OK |
| **Phase 2 WP7+WP8 (Read APIs + Dashboard)** | 2 migrations + API + UI | ✅ **CODE_CLOSED + PUSHED** | R116 — `contracts_wp7_wp8_227_228.sql` 6 cases ALL PASS · replay 232 OK · Dashboard tab |
| **Phase 2 WP9-10** | 2 WP | ✅ **COMPLETE** | R117 — regression ALL GREEN + PHASE2_READINESS_WP10.md |
| **Staging Verification (WP3/WP5 E2E)** | E2E + workflow | ⏸️ **NOT PROVEN (Production-First)** | No staging (by policy). E2E NOT run. Will run on production ONLY after Owner deploy approval + test-data authorization. Specs ready (purchaseOrder/goodsReceiving). |
| **Production Deploy 219-228 + 233** | migration deploy | ✅ **DEPLOYED** | Applied by Owner + ledger repaired (`migration list` 001–233 all applied, no gaps/dups). Schema verified via fresh dump. Backup created+restore-tested. PITR still disabled (Owner). Live OCR/PO/GRN + regression = LIVE_TEST_PENDING. |
| **Contract Audit Closure** | 28 migration | ✅ **COMPLETE** | 311 tests PASS |
| **Phase 1 Contract Tests (214-218)** | 5 migration | ✅ **COMPLETE** | ALL GREEN in CI |
| **Live Tests E** | 7 | ✅ **LIVE_VERIFIED** | E-1..E-6 ผ่านหมด (E-7 diagnostic) |
| **Live Tests F** | 7 | ✅ **LIVE_VERIFIED** | F-1..F-4, F-7 ผ่านหมด (F-5, F-6 legacy) |
| **Live Tests G** | 7 | ⏸️ PARTIAL | G-1..G-5 ผ่าน · G-6, G-7 รอทดสอบ |
| **Live Tests H** | 6 | ⏸️ PARTIAL | H-3..H-6 ผ่าน · H-1, H-2 รอทดสอบ |
| **Live Tests I** | 8 | ⏸️ PAUSED | รอ Owner ทดสอบ (critical path) |
| **C-1..C-6** | 6 | ✅ **RESOLVED** | Owner decisions recorded |
| **Runtime Tests §T** | 13+ | ⚠️ BLOCKED | Production test pack — รออุปกรณ์/บัญชีจริง |
| **รวม** | **90+** | | |
| **R142 (Floating Ad — ทีละ 1 อัน หมุนสลับ 3 อันต่อ user + การ์ดแนวตั้งกลางจอ)** | 1 | ✅ **CODE_CLOSED + GATES PASS** | แสดงครั้งละ 1 อัน หมุนสลับทุกล็อกอิน/โหลดหน้า (localStorage counter `bmb_floating_ad_rot:<userId|guest>`) · การ์ดแนวตั้งกลางจอ `width:min(90vw,460px)` ไม่เต็มจอ · รูป `object-fit:contain` ไม่ครอป (แก้ CSS ไม่ใช่ระบบเจนรูป) · เทสใหม่ `r142FloatingAdRotation` (7) · gates 4/4 (tsc 0 · lint 667 · vitest 7/7+regression 30/30 · build 0) · LIVE_TEST_PENDING: Owner เปิด `/shop` เห็น 1 อันแนวตั้ง → รีเฟรชสลับ 3 อัน → ปิดหายจนจบ session |
| **R141 (AI เจนข้อความโพสต์ Studio — จากภาพ + ชื่อเมนู + รายละเอียด)** | 1 | ✅ **CODE_CLOSED + DEPLOYED + PUSHED** | ปุ่ม "✨ เอไอเจนข้อความโพสต์" (`mk-ai-post-text`) อ่านรูป+ชื่อเมนู+รายละเอียด → เจนหัวข้อ+เนื้อหา+CTA+แฮชแท็ก เติมฟอร์ม (แก้ต่อได้) → `createMarketingPost` เดิม · ใช้ร่วมทั้ง `/admin/marketing` + `/admin/marketing-promotions` · `aiPolicy` task `marketing_post_draft` ACTIVE (vision GLM/Qwen · ไม่ block proxy) · `ai-proxy` ยก `visionExtract` (ocr คงเดิม) + `MARKETING_POST_PROMPT` + สาขา task (รูปไม่บังคับ·context·temp 0.7) · helper ใหม่ `marketingPostText.ts` (fail-closed + grounding ราคา/สต็อก) · `ai-proxy` deploy exit=0 · gates 4/4 (vitest 269/3,120) · เทสใหม่ `r141AiPostText` (15) · LIVE_TEST_PENDING: Owner กด AI เจนข้อความ → แก้ได้ → สร้างโพสต์เข้าคิวอนุมัติ |
| **R140 (IMG Studio — แก้ สองแพกเกจ/สองสินค้าในรูปเดียว)** | 1 | ✅ **CODE_CLOSED + DEPLOYED + PUSHED** | studio: `package` แทน `container_type` (เหลือคำสั่งเดียว) + `singleProductRule` (1 ชิ้น/1 ชุด ห้ามซ้ำ) + reference=สไตล์/มุมกล้อง ไม่คงสินค้าเดิม · `image-gen` deploy exit=0 · gates 4/4 (vitest 268/3,105) · LIVE_TEST_PENDING: Owner เจน Studio + ระบุแพกเกจ → 1 สินค้า 1 แพกเกจ |
| **R132 (Order-Mode Notice Popup — Preorder/Same-day หลังกดเพิ่มสินค้า)** | 1 | ✅ **CODE_CLOSED + GATES PASS** | modal ข้อมูลครั้งเดียวต่อโหมด เรียกชื่อตามที่ AI ใช้ · หายอัตโนมัติหลังกดยอมรับ 2 ครั้ง/โหมด/ผู้ใช้ (localStorage `bmb:order-notice:v1:<subject>:<mode>`) · single funnel `cartStore.addItem` dispatch `bmb:order-mode-add` · ใหม่ `lib/orderNotice.ts` + `OrderModeNoticeModal.tsx` (z-[60]) mount ใน Layout · เทสใหม่ `r132OrderModeNotice.test.ts` (13) · gates 4/4 (vitest 3,095) · ledger 234/234 no drift (read-only) · **แก้ลำดับ: ยิง event ณ จุดกดเพิ่มก่อนหน้า add-on/add-to-cart sheet (ถอดออกจาก addItem)** · LIVE_TEST_PENDING: Owner กดเพิ่ม→เตือนก่อน sheet→accept 2 ครั้ง→หาย (guest→"คุณ") |
| **R137 (ไอคอน "B" สีส้ม → โลโก้จริง)** | 1 | ✅ **CODE_CLOSED + PUSHED** | favicon/apple-touch/PWA ตาม `brandLogoUrl` (runtime blob manifest) · index.html default `/Head Logo.webp` · gates 4/4 (vitest 3,060) · LIVE_TEST_PENDING: Owner ดูไอคอนแท็บ/หน้าโฮม/PWA บนไลฟ์แชท |
| **R139 (Multi-Tenant Self Registration + แก้ "+ สร้าง Tenant เงียบ")** | 1 | ✅ **CODE_CLOSED + PUSHED · APPLIED PROD (ledger 235/235)** | อ่าน `is_platform` เข้า client ผ่าน `probeProfileRole`→`setPlatformAdminScope` (ปุ่ม +Tenant กดได้เมื่อ platform) · self-register ผ่าน `tenant_self_register` (m235) + route `/open-store` + AdminOnboarding dual-use + refreshRole · AdminTenants hint ชัด + ป้ายแท็บชัด · gates 4/4 (vitest 268/3,105) · เทสใหม่ `contracts_235` (6) · 235 APPLIED + ledger repaired 235/235 · LIVE_TEST_PENDING: Owner login admin → `/admin/tenants` ปุ่มกดได้ + `/open-store` เปิดร้านใหม่ |
| **R138 (IMG Studio Pipeline — System Prompt + JSON + ลบพื้นหลัง BEN2 + alpha WebP + กฎลายน้ำ)** | 1 | ✅ **CODE_CLOSED + DEPLOYED + GATES PASS** | system rules (#FFFFFF/45°/100mm macro/ห้ามเจนโลโก้/ห้ามร้านขนมหวาน) · JSON payload (menu_name/category/container_type/texture_keywords) · BEN2 removeBackground fallback manual (TODO secret) · trim→pad 1024→webp โปร่งใส ≤500KB · mascot=none=ไม่มีลายน้ำ · กล่องเสริมเฉพาะ studio · EF deploy v28 · ledger 001–234 match · smoke ALL_PASS · gates 4/4 (vitest 3,073) · LIVE_TEST_PENDING: Owner ทดสอบ Studio |
| **R131 (Theater — ราคาจริง + ปุ่มพรีออเดอร์/ปฏิทินตรง HomeProductCard)** | 1 | ✅ **CODE_CLOSED + GATES PASS** | ตัด hack `price:0` ใน FoodTheater (ใช้ real.price/category/is_available) · การ์ดเธียเตอร์พรีออเดอร์ไม่ลงปฏิทิน = ปุ่มเทา `btn-locked` "ยังไม่ลงปฏิทินรอบถัดไป" · มีปฏิทิน = "จองล่วงหน้า" · เซมเดย์ = "เพิ่มลงตะกร้า" · gates 4/4 (vitest 3,082) · LIVE_TEST_PENDING: Owner ดู `/shop` |
| **R136 (Header โลโก้/ชื่อ + ฮีโร่หน้าแรก + แก้แท็บแบรนด์ stuck)** | 1 | ✅ **CODE_CLOSED + PUSHED** | Header อ่าน brandLogoUrl/brandName · hero text+รูป จาก business_settings.hero_config (ตัดฮาร์ดโค้ด) · AdminBrands mount effect · HeroSettingsPage · gates 4/4 (vitest 3,057) · LIVE_TEST_PENDING: Owner ทดสอบแท็บแบรนด์/ฮีโร่ |
| **R135 (คืน standard + ทดสอบ 082)** | 1 | ✅ **CODE_CLOSED + SECRET SET (201) + PUSHED (`96a289c`)** | เปลี่ยนเบอร์แล้วถึง = ปัญหาที่เบอร์ 081 (2 ยูซเซอร์) · คืน 1 เครดิต · sms-send 082 = 200 queued · LIVE_TEST_PENDING: Owner ยืนยัน 082 ได้รับ |
| **R134 (SMS_MESSAGE_TYPE → superfast)** | 1 | ✅ **CODE_CLOSED + SECRET SET (201) + PUSHED (`5ec618e`)** | `standard` ไม่มีหลักฐานว่าส่งถึง → เปลี่ยนเป็น `superfast` (3 เครดิต) · otp-send 200 ok · LIVE_TEST_PENDING: Owner ยืนยันว่าได้ SMS |
| **R133 (OTP SMS 1 ท่อน — ย่อ 89→56 ตัว)** | 1 | ✅ **CODE_CLOSED + DEPLOYED + PUSHED (`1c590e5`)** | ข้อความ 2 ท่อน = carrier ตัด → ย่อ 1 ท่อน + regression test · gates 4/4 (vitest 3,051) · LIVE_TEST_PENDING: Owner ขอ OTP แล้วดูว่าถึง |
| **R132 (OTP UX — ปุ่มส่งซ้ำ + ตัวนับ + error จริง)** | 1 | ✅ **CODE_CLOSED + PUSHED (`8c228c3`)** | ปุ่ม "ส่งรหัสใหม่" + นับ 30 วินาที · โชว์เบอร์ปลายทาง · error code จริง · gates 4/4 (vitest 3,050) · LIVE_TEST_PENDING: Owner ทดสอบส่งซ้ำ |
| **R131 (Migration 234 — otp_challenges รับ phone_login)** | 1 | ✅ **CODE_CLOSED + APPLIED PROD + LEDGER 234/234 + PUSHED (`a4498a0`)** | ปิดปัญหา OTP ไม่ส่ง + ไม่มีช่องกรอก (23514 → 503) · probe 503→502 · gates 4/4 (vitest 3,050) · LIVE_TEST_PENDING: Owner ทดสอบ OTP ด้วยเบอร์จริง |
| **R130 (Phone management + OTP login — เพิ่มเบอร์ในโปรไฟล์/แอดมิน + OTP เข้าสู่ระบบ)** | 1 | ✅ **CODE_CLOSED + DEPLOYED + PUSHED (`ac32e42`)** | ProfilePage เพิ่มเบอร์ (E.164) · AdminCustomers แก้เบอร์ · tab เบอร์เดิมมี OTP ก่อน login · gates 4/4 (vitest 3,050) · ledger MATCH 233/233 · LIVE_TEST_PENDING: Owner ทดสอบ 3 ทาง (เพิ่มเบอร์/แก้เบอร์/OTP login) |
| **R158 (Phase 1 diagnostic — tenant list error จริงขึ้นหน้า)** | 1 | ✅ **CODE_CLOSED + PUSHED + MIGRATION 242 APPLIED + LIVE PASSED** | **สาเหตุ: AdminTenants ขาด `useEffect` เรียก `loadAll()` on mount → หน้าว่างเปล่า (ไม่ใช่ RLS) · แก้ add useEffect + listTenantsStrict** · create CONFLICT = slug ซ้ำ (ปกติ) · gates 4/4 (vitest 284/3,232) · migration 242 applied ✅ · live test PASSED ✅ (list ขึ้น crymebaby, bmb · edit/toggle works) · Cry Me Baby published ✅ · **PENDING:** run create_tenant_owner.sql + set VITE_FEATURE_BRAND_ROUTING=true |
| **R157 (Tenant UX + default brand + crymebaby owner + brand flag)** | 1 | ✅ **CODE_CLOSED + PUSHED · MIGRATION 241 APPLIED** | migration 241 (default brand อัตโนมัติ, unpublished) · AdminTenants อยู่ BMB + ปุ่มกลับ BMB · TenantSelector default BMB · `scripts/create_tenant_owner.sql` (selfprint.pwa→crymebaby) · `.env` เปิด `VITE_FEATURE_BRAND_ROUTING` · gates 4/4 (vitest 283/3,226) · **PENDING Owner:** รันสคริปต์บัญชี + ตั้ง env flag ในโฮสติ้ง + ทดสอบ `?brand=crymebaby` |
| **R156 (แก้ defect สร้าง tenant ต่อ — migration 240)** | 1 | ✅ **CODE_CLOSED + PUSHED** | `tenant_create_admin` ใช้ `RETURN QUERY INSERT ... RETURNING` แก้ `query has no destination for result data` + contracts_240(5) · gates 4/4 (vitest 281/3,218) · PENDING Owner apply 240 + LIVE_TEST สร้าง tenant/Cry Me Baby |
| **R155 (Dual Workstream — F-TEN2/F-PAY/F-A1/F-A3)** | 1 | ✅ **CODE_CLOSED + PUSHED** | migration 239 (ambiguous id fix) · Checkout ซ่อนบัตร=QR เท่านั้น · `/`→storefront (progressive theater) · CategoryBannerNav (ภาพเมนู+gradient) · gates 4/4 (vitest 280/3,213) · PENDING Owner apply 239 + LIVE_TEST (สร้าง tenant/Cry Me Baby) · เลื่อน F-TEN1/F-B2/F-B3 |
| **R129 (Deploy EF image-gen 4 kinds — แก้ ERR_INVALID_KIND + ledger ตรง prod)** | 1 | ✅ **CODE_CLOSED + DEPLOYED + PUSHED (`ab388db`)** | deploy `image-gen` exit=0 · probe ก่อน/หลัง + smoke จริง kind=studio (qwen · cleanup แล้ว) · gates 4/4 (vitest 3,050) · ledger MATCH 233/233 · LIVE_TEST_PENDING: Owner สร้างภาพหมวด Studio บน /admin/marketing |
| **R128 (Theater mode badges — ประเภท/ปฏิทิน/ยังไม่ลงปฏิทิน)** | 1 | ✅ **CODE_CLOSED + PUSHED** | FoodTheater สืบทอดสิทธิ์โหมดจากเมนูจริง + ModeCornerBadge ทั้งสองการ์ด · เทสใหม่ 7 tests · gates green (tsc/lint/vitest 3,050/build) |
| **R127 (Toggle track 14→20px)** | 1 | ✅ **CODE_CLOSED + PUSHED** | Owner visual tune หลัง R126 — track 40×20 / knob 10×10 · gates green (tsc/lint/vitest 3,043/build) |
| **R126 (Toggle height fix — exempt 48px touch target)** | 1 | ✅ **CODE_CLOSED + PUSHED** | carve-out `min-height:0` + track 40×14 / knob 10×10 / translateX 26 · root-cause lock ใน test · gates green (tsc/lint/vitest 3,043/build) |
| **R125 (Toggle knob +50% / track สูง −50%)** | 1 | ✅ **CODE_CLOSED + PUSHED** | knob 5→7.5px · track 9→4.5px · translateX 31→28.5 · gates green (tsc/lint/vitest 3,043/build) |
| **R124 (Theater control → /admin/products + toggle −50%)** | 1 | ✅ **CODE_CLOSED + PUSHED** | `1124b2f` — ย้ายออกจาก /shop ไป /admin/products เหนือ 🔥 · toggle 9px · gates green (tsc/lint/vitest 3,043/build) |

---



## 🔨 กลุ่มใหม่ — Phase 2 WP1 Remediation (2026-11-26 — PENDING OWNER ACCEPTANCE)

> คำสั่ง Owner: "WP1 REMEDIATION & SCOPE CORRECTION" — แก้ DEFECT-1..5 + จัดขอบเขต WP ใหม่
> สถานะ: ✅ ACCEPTED + COMMITTED/PUSHED (1cd696a) — WP2 STARTED (Master Directive 2026-11-26)

| งาน | สถานะ | หลักฐาน |
|---|---|---|
| DEFECT-1..5 แก้ครบ (m219-223 + staged) | ✅ DONE | Defect Matrix §15.1 ใน `docs/PHASE2_DESIGN_REPORT.md` |
| จัดขอบเขต WP: ย้าย RPCs → staged_workflows (WP2/WP4/WP6/WP7/WP8) | ✅ DONE | `supabase/staged_workflows/` 5 ไฟล์ + README |
| RLS org/branch isolation (has_org_row_scope) ทั้ง 5 ตาราง | ✅ DONE | m223 + integration T223 (11 เคส) PASS |
| PostgreSQL replay: apply 001→223 | ✅ ALL GREEN 227/0 FAIL | `e2e/w2-replay-full-2026-11-25.log` |
| Phase 2 integration contracts (33 test IDs) | ✅ ALL PASS | `e2e/contracts_phase2_219_223.sql` |
| WP1 ACCEPTED + COMMIT/PUSH | ✅ DONE (1cd696a) | HEAD=origin/main ตรวจแล้ว |
| **WP2 (PO Workflow RPC 224 + API + tests)** | ✅ CODE_CLOSED + PUSHED | R111 · `e2e/contracts_wp2_224.sql` 10 cases ALL PASS · migration 224 |

**งาน staged ที่รอ WP เจ้าของ (ห้าม apply ก่อน WP นั้น):**

| ไฟล์ staged | WP | หมายเหตุ |
|---|---|---|
| ~~`wp2_po_workflow_rpc.sql`~~ | ~~WP2~~ | ✅ PROMOTED → migration 224 (R111) |
| `supabase/staged_workflows/wp4_grn_workflow_rpc.sql` | WP4 | GRN workflow RPC (สืบทอด org จาก PO) — งานถัดไปหลัง WP3 |
| `supabase/staged_workflows/wp6_wavg_posting_reversal.sql` | WP6 | WAVG post + reversal ใหม่ (DEFECT-2/3/4 แก้แล้ว) |
| `supabase/staged_workflows/wp7_price_history_read_api.sql` | WP7 | Read API — SECURITY INVOKER |
| `supabase/staged_workflows/wp8_po_dashboard_read_api.sql` | WP8 | Read API — SECURITY INVOKER |

**ลำดับถัดไป (Master Directive):** WP3 (PO UI/E2E) → WP4 (GRN DB) → WP5 (GRN UI) → WP6 (WAVG) → WP7 (Price History) → WP8 (PurchaseHub) → WP9 (Regression) → WP10 (Readiness)

---

**DONE 2026-11-25 r3 - Contract Audit Closure 124-213 COMPLETE: 67 files ALL GREEN (0 FAIL) in Docker replay (bmb_replay_w2, migrations 001-218 applied). 15 new contract files for 28 migrations (179-213) written + fixed until every case passes (311 tests). See BMB_MASTER_STATUS.md for the full fix list. Next: Owner audit review -> Live Test Groups E, F, G, H, I (35 cases).**

## 🔨 กลุ่มปัจจุบัน — Contract Audit Closure 124-213 (COMPLETE — 2026-11-25 r3)

**พื้นที่ที่พิสูจน์แล้ว (ห้ามทำซ้ำ):** suite 124-180 ALL GREEN บน fresh DB — replay 3 รอบ · commits `47a8860`, `5b33cd3`, `0785f36` · หลักฐาน `e2e/w2-replay-full-2026-11-25.log`

**งาน 28 migration → 15 ไฟล์เทส เสร็จสมบูรณ์ (311 tests PASS):**

| # | ไฟล์เทสใหม่ | ครอบ migration | หมายเหตุ |
|---|------------|----------------|----------|
| 1 | contracts_179_notification_hub | 179 | channel_identities + notification_outbox (แยกไฟล์เดี่ยว) |
| 2 | contracts_181_186_promotions | 181, 186 | addon margin + promotions BKK date |
| 3 | contracts_182_188_messages | 182, 183, 187, 188 | order messages + rider notify + dedup |
| 4 | contracts_189_197_rider_fallback | 189, 197 | claim fallback + rider loop fix |
| 5 | contracts_191_kitchen_bkk | 191 | kitchen BKK dates |
| 6 | contracts_192_193_crm | 192, 193 | CRM automation + consent |
| 7 | contracts_194_195_payment | 194, 195 | payment void enum + close-on-cancel |
| 8 | contracts_196_206_media_buckets | 196, 206 | music/mascot bucket policies |
| 9 | contracts_198_200_reviews | 198, 199, 200 | moderation + verified rules + anon read behavior |
| 10 | contracts_201_202_theater | 201, 202 | theater/carousel + approval_id |
| 11 | contracts_203_204_ai_memory | 203, 204 | AI grounding + user_post_context + order memory |
| 12 | contracts_205_social_actions | 205 | cancel_order_as_customer + social_timeline |
| 13 | contracts_207_211_rider_history | 207, 211 | my_deliveries dates + v4 return fix |
| 14 | contracts_212_delivery_sync_hop | 212 | preparing hop + admin_advance |
| 15 | contracts_213_cart_payload | 213 | cart_sessions payload + helpers |

**กติกา:** ทุกไฟล์ BEGIN...ROLLBACK · ห้าม shim ใหม่ · อ่าน migration จริงก่อนเขียนทุกครั้ง · replay ตรวจทุกกลุ่ม (`e2e/ci/w2_run_replay_full.bat`) · เพิ่ม CI step ต่อไฟล์ · จบด้วย replay สุดท้าย ALL GREEN ครบ 124-218 แล้วส่ง Owner

---

## ✅ Phase 1 — Smart Ingredient & Cost Management Foundation (2026-11-25)

**Owner Decision:** `OWNER DECISION — APPROVED WITH CONDITIONS` (2026-11-24)  
**Phase 1 Authorized:** 2026-11-24 | **Completed:** 2026-11-25 | **Gate Review:** Pending Owner

| Migration | Description | Owner Decision | Status |
|-----------|-------------|----------------|--------|
| **214** | `suppliers` table + RLS (is_inventory/is_kitchen/is_pos/is_finance from m146) | B5 (Supplier First) | ✅ APPLIED PROD |
| **215** | `inventory.supplier_id` FK + backfill from denormalized data (dry-run report) | B5 | ✅ APPLIED PROD |
| **216** | Inventory enriched: `prep_yield_factor`, `prep_waste_pct`, `purchase_unit`, `use_unit`, `conversion_factor`, `package_size`, `gross_weight`, `net_weight`, `wavg_cost`, `last_purchase_price`, `last_approved_price` | B1 (Cost Model), B2 (Unit Conversion), B3 (Yield/Waste) | ✅ APPLIED PROD |
| **217** | `supplier_products` mapping — 3 price states: committed (PO), realized (GRN), approved (policy) | B4 (Price States) | ✅ APPLIED PROD |
| **218** | `recipes` batch yield — `batch_yield_factor`, `batch_waste_pct`, `cost_per_unit`, `last_cost_calculated_at` | B3 | ✅ APPLIED PROD |

**API Layer:**
- `src/lib/bmbAdminApi_suppliers.ts` — Supplier CRUD (create/read/update/soft-delete/hard-delete)
- `src/lib/bmbAdminApi_supplierProducts.ts` — Mapping CRUD + 3 price state updates (`updateSupplierProductPrice`)

**Types Extended:**
- New: `Supplier`, `SupplierForm`, `SupplierProduct`, `SupplierProductForm`
- Extended `Ingredient`: `supplier_id`, `prep_yield_factor`, `prep_waste_pct`, `purchase_unit`, `use_unit`, `conversion_factor`, `package_size`, `gross_weight`, `net_weight`, `wavg_cost`, `last_purchase_price`, `last_approved_price`
- Extended `RecipeRow`: `batch_yield_factor`, `batch_waste_pct`, `cost_per_unit`, `last_cost_calculated_at`

**Contract Tests Fixed (CI):**
- `contract-tests.yml` now runs ALL migrations 001→latest (not stopping at 123)
- Removed skip for 214-218; added shims for Phase 1 migrations
- Migration 146 (Role Foundation) runs before 214 → `is_inventory()`/`is_kitchen()`/`is_pos()`/`is_finance()` available for RLS

**Local Gates (All Pass):**
- `tsc --noEmit` 0 errors
- `npm run lint` OK (598 files)
- `vitest run` 230 files / 2,521 tests PASS
- `npm run build` PASS (PWA v1.3.0)

**Next:** Owner Phase 1 Gate Review → Phase 2 Authorization

---

## ✅ Phase 2 — Design & Dependency Audit (2026-11-25)

**Owner Authorization:** Stage 1 (Design) authorized 2026-11-25 | **Status:** DESIGN COMPLETE — Report delivered

| Deliverable | Status | Notes |
|-------------|--------|-------|
| Existing Data Flow Analysis | ✅ Complete | Verified from code: order flow, inventory deductions, Phase 1 schema |
| Database Schema Proposal | ✅ Complete | 4 new tables (PO, PO Lines, GRN, Price History) + inventory_tx extensions |
| PO/GRN State Machine | ✅ Complete | 8 PO states, 7 GRN states, transition rules, role matrix |
| Cost Calculation Specification | ✅ Complete | 5 price types, landed cost formula, allocation methods |
| Unit Conversion Specification | ✅ Complete | Conversion factor rules, GRN-time snapshot, edge cases |
| Stock Valuation Impact (WAVG) | ✅ Complete | Atomic GRN post, WAVG formula, race condition prevention |
| API/RPC Design | ✅ Complete | 9 new RPCs, TypeScript API layer |
| RLS/Permission Matrix | ✅ Complete | 10 policies using existing role functions (m146) |
| UI Screen/Workflow Spec | ✅ Complete | 6 PurchaseHub tabs with detailed screen specs |
| Test Matrix (J1/J2/J3) | ✅ Complete | 30+ DB tests, 18 E2E tests, 10 regression tests |
| Migration Plan | ✅ Complete | 7 migrations in sequence (219-225) |
| Rollback/Recovery Plan | ✅ Complete | Per-failure-point procedures + emergency scripts |

**Report File:** `docs/PHASE2_DESIGN_REPORT.md`

**Open Questions for Owner Decision:** 7 items (PO number format, approval workflow, variance tolerance, allocation method, WAVG correction, reversal window, backorder handling)

**Next:** Owner reviews Design Report → Approves/Requests Changes → Authorizes Stage 2 Implementation

---

## 🆕 กลุ่ม I — R102+R103+R104 (Server-side Cart Sync + FB IAB Guard + 1 Reply 1 Link)

**เงื่อนไขก่อนเริ่ม:** migration 213 APPLIED PROD ✓ · push `43121c3` + `d6f0a7b` + `47d2043` รอ Cloudflare deploy 2-3 นาที · hard reload (Ctrl+Shift+R) 1 ครั้ง · ล็อกอินลูกค้า/ไรเดอร์ตามต้องการ
**Gates โค้ด:** lint ✅ · vitest 229 ไฟล์ / 2501 tests PASS · build ✅ (PWA v1.3.1)
**EF Deployed:** ✅ `social-ai-worker` DEPLOYED (2026-11-24 · Owner deploy เอง exit=ok)

| Task ID | Test Case | Description | Pass Criteria | Status |
|---------|-----------|-------------|---------------|--------|
| **I-1** | Server-side cart sync — login cross-device (R103) | 1) ล็อกอินบัญชีเดียวกันบนอุปกรณ์ 2 เครื่อง 2) เพิ่มเมนูบนเครื่องแรก (≥2 รายการ รวม addOns/pre-order) 3) รอ 5-10 วินาที 4) รีเฟรชเครื่องที่ 2 → ดูตะกร้า | ตะกร้าบนเครื่องที่ 2 = **ตรงชนิดทุกตัวเลขกับเครื่องแรก** (บรรทัด/จำนวนชิ้น/ราคา/addOns/line_mode) · ไม่มีของซ้ำ/หาย · ไม่มี toast error | LIVE_TEST_PENDING |
| **I-2** | Server-side cart sync — server cart persists after logout/login (R103) | 1) ทำ I-1 สำเร็จ → เครื่องที่ 2 มีตะกร้า 2) ล็อกเอาท์เครื่องที่ 2 → ล็อกอินใหม่บัญชีเดียวกัน | ตะกร้ายังคงของเดิมครบ (ไม่หาย/ไม่ว่าง) · ไม่มี toast "ตะกร้าว่าง" · ไม่ต้องกดคัดลอกลิงก์ | LIVE_TEST_PENDING |
| **I-3** | Server-side cart sync — guest NOT synced (R103) | 1) เปิดเบราว์เซอร์ incognito (ไม่ล็อกอิน) → เพิ่มเมนู ≥2 รายการ 2) เปิดเบราว์เซอร์ incognito ใบใหม่ / เครื่องอื่น → เปิด biteme-baby.com | ตะกร้าว่าง (guest ไม่มี server sync · รักษา R63 posture) · deep-link `?cart=` ยังใช้ได้ตามปกติ | LIVE_TEST_PENDING |
| **I-4** | IAB double-add guard — กดลิงก์ซ้ำไม่เพิ่มของ (R102) | 1) เข้าแชท FB → สั่งเมนู 1-2 รายการ → ตะกร้ามีของ 2) กดลิงก์ AI เดียวกัน 5 ครั้ง / navigate กลับ `/shop` 5 ครั้ง | ตะกร้า **ไม่เพิ่มของ** ทุกครั้ง · toast แสดงครั้งเดียวครั้งแรก ("เปิดรายการที่สรุปไว้ให้แล้ว 🛒 N รายการ") · ไม่มี toast วาร์นซ้ำ | LIVE_TEST_PENDING |
| **I-5** | External copy live cart — IAB → Chrome (R102) | 1) ใน FB WebView เปิดลิงก์ AI → ตะกร้ามี ≥4 บรรทัด 2) กด "📋 คัดลอกลิงก์" (กล่องลิงก์เต็มโผล่ = กด "เลือกทั้งหมด" แล้วกดค้าง/Ctrl+C) 3) วางใน Chrome/Safari | ตะกร้าใน Chrome = **ตรงทุกตัวเลขกับ WebView** (บรรทัด/จำนวน/ราคา/addOns/line_mode) · ไม่มีของหาย/เพิ่มเอง | LIVE_TEST_PENDING |
| **I-6** | External copy payload integrity — double-encoded guard (R102) | 1) ทำ I-5 สำเร็จ → ตะกร้าใน Chrome ถูกต้อง 2) ตรวจ console / network ว่า URL ที่คัดลอกมี `?cart=` payload v2 (มี mods/line_mode) ไม่มี `fbclid` | URL ไม่มี `fbclid` · payload ถอดได้ผ่าน `normalizeCartParam` (v2 mods/lm รอด) · ไม่มี double-encode residue | LIVE_TEST_PENDING |
| **I-7** | กดลิงก์ AI หลายลิงก์ → ตะกร้า "ตั้งตามลิงก์" ไม่กอง (R104) | 1) ทัก AI ให้สรุปรายการ 2 รอบแตกต่างกัน (reply A = เมนู X, reply B = เมนู Y) 2) เปิดลิงก์ reply A → ตรวจตะกร้า 3) เปิดลิงก์ reply B → ตรวจตะกร้า 4) กดลิงก์ reply A ซ้ำ | ตะกร้าหลังเปิดลิงก์ A = **รายการของ A พอดี** (ไม่รวมของเดิม) · เปิดลิงก์ B = **รายการของ B พอดี** (ไม่กองกับ A) · **กดลิงก์ A ซ้ำ = ตะกร้าคงเดิม** (guard — ของที่เพิ่มเองหลังจาก A ไม่หาย) · toast "เปิดรายการที่สรุปไว้ให้แล้ว 🛒" | LIVE_TEST_PENDING |
| **I-8** | 1 reply = 1 ลิงก์ของระบบ (R104 — แก้ลิงก์เปล่า) | 1) ทัก AI ให้สรุปออเดอร์ → ดู reply (คอมเมนต์/ข้อความ) 2) ทักคุยทั่วไป (ไม่สั่งอะไร) → ดู reply | reply ออเดอร์ = **ลิงก์เดียว = ลิงก์ตะกร้าจริง (`?cart=`)** — ไม่มี `biteme-baby.com/shop` เปล่าปนมา · ไม่มีลิงก์ `?cart=<encoded>` template · reply คุยทั่วไป = มี CTA ร้าน "🛍️ เมนูทั้งหมดและสั่งซื้อ" ลิงก์เดียว · **กดลิงก์ที่ reply มี = ได้ของจริงทุกครั้ง** | LIVE_TEST_PENDING |

---

## 🆕 กลุ่ม H — R63 (FB Cart Bridge Live — สะพานตะกร้าสดข้ามช่องทาง) — ⏸️ PARTIAL

**เงื่อนไขก่อนเริ่ม:** push `9b913c9` รอ Cloudflare deploy 2-3 นาที · hard reload (Ctrl+Shift+R) 1 ครั้ง · ล็อกอินลูกค้า · เข้าแชท FB/Messenger ของเพจ Bite Me Baby
**Gates โค้ด:** lint ✅ · vitest 226 ไฟล์ / 2446 tests PASS (+1) · build ✅ (PWA v1.3.0)
**ผลทดสอบ (2026-11-25): H-3, H-4, H-5, H-6 ผ่าน · H-1, H-2 รอทดสอบ**

| Task ID | Test Case | Description | Pass Criteria | Status |
|---------|-----------|-------------|---------------|--------|
| **H-1** | ปุ่มคัดลอกพาตะกร้าสด (แก้ 17↔1 · R63b hotfix) | 1) เข้าแชท FB → สั่งเมนูหลายรายการจนตะกร้ามี ≥4 บรรทัด / ≥17 ชิ้น 2) ใน FB WebView เปิดลิงก์ AI ใหม่ → ตะกร้าเพิ่มขึ้น 3) กด "📋 คัดลอกลิงก์" (ถ้ากล่องลิงก์เต็มโผล่ = กด "เลือกทั้งหมด" แล้วกดค้าง/Ctrl+C) 4) วางใน Chrome/Safari เครื่องเดียวกัน | ตะกร้าใน Chrome = **ตรงชนิดทุกตัวเลขกับ WebView** (บรรทัด/จำนวนชิ้น/ราคา/addOns/line_mode) · toast "เปิดรายการที่สรุปไว้ให้แล้ว 🛒 N รายการ" | ⏸️ LIVE_TEST_PENDING |
| **H-2** | Snapshot หมดอายุ 30 นาที | ทำ H-1 สำเร็จ → ทิ้งแชทค้าง >30 นาที → เปิดเว็บเครื่องเดียวกัน (ไม่มี `?cart=`) | ไม่เติมตะกร้าเองจากของเก่า (one-shot + อายุ) | ⏸️ LIVE_TEST_PENDING |
| **H-3** | Cart page UX — ลบคูปอง/สรุปราคา เหลือปุ่มเดียว | เปิด /cart (มีของ ≥1 รายการ) → hard reload | **ไม่มี** card "🎟️ คูปอง/โปรโมชั่น" · **ไม่มี** card "💰 สรุปราคา" · **มี** ปุ่ม "ยืนยันสั่งซื้อ →" เดียวไป /checkout (gated stale pre-order) | ✅ LIVE_VERIFIED |
| **H-4** | Checkout PRE_ORDER — รอบปิด status=closed โชว์เทา/กดไม่ได้ | 1) แอดมินปิด 1 รอบ (เช่น "เย็น" status='closed') 2) เข้า checkout PRE_ORDER (มีเมนูปฏิทิน) | รายการรอบโชว์ **ทุกรอบ** · รอบปิด = radio disabled + opacity-60 + badge "ปิดรับ (แอดมิน)" · รอบเปิด = เลือกได้ปกติ · SAME_DAY auto-select คงเดิม | ✅ LIVE_VERIFIED |
| **H-5** | Sticker consolidation — 1 sticker/order (R63d) | 1) สั่งออเดอร์: เมนู A x2 + เมนู B x1 (รวม 3 กล่อง) 2) แอดมินกด "รับออเดอร์" → auto-print sticker | **พิมพ์ 1 ดวงเดียว** · ORDER LIST โชว์ "เมนู A x2 · เมนู B x1" (1-4 บรรทัดต่อเนื่อง) · QR/ราคา/ชื่อลูกค้าถูกต้อง · toast "สติกเกอร์ 1 ใบ — เครื่องยืนยันครบแล้ว" | ✅ LIVE_VERIFIED |
| **H-6** | Sticker — single item order | 1) สั่ง 1 เมนู qty 1 2) แอดมินรับออเดอร์ | พิมพ์ 1 ดวง · ORDER LIST โชว์ item เดียว · toast "สติกเกอร์ 1 ใบ — เครื่องยืนยันครบแล้ว" | ✅ LIVE_VERIFIED |

---

## 🆕 กลุ่ม G — R78/R79/R80 (Marketing Posts 5 Images + Studio Picker Tabs + Floating Ad Exact Clone) — ⏸️ PARTIAL

**เงื่อนไขก่อนเริ่ม:** m209 APPLIED PROD ✓ · push `4fc13a2` รอ Cloudflare deploy 2-3 นาที · hard reload (Ctrl+Shift+R) 1 ครั้ง · ล็อกอินแอดมิน
**Gates โค้ด:** lint ✅ · vitest 226 ไฟล์ / 2431 tests PASS (+9 จาก R78-R80) · build ✅ · CI 2/2 success (commit `71667e8`, `9d43386`, `4fc13a2`)
**ผลทดสอบ (2026-11-25): G-1..G-5 ผ่าน · G-6, G-7 รอทดสอบ**

| Task ID | Test Case | Description | Pass Criteria | Status |
|---------|-----------|-------------|---------------|--------|
| **G-1** | โพสต์การตลาดแนบได้ 5 รูป (R78) | /admin/marketing → แท็บสร้างโพสต์ → เลือกรูปจากอัลบั้ม AI 5 รูป (ปุ่ม "ใช้") → กดรูปที่ 6 | ตัวนับ "แนบรูปแล้ว 5/5 รูป" · กดรูปที่ 6 = toast "เลือกได้สูงสุด 5 รูป" + ปุ่ม disable · กด "เลิก" รูปที่เลือกแล้ว = หลุดจากชุด (toggle) · อัลบั้มไฮไลต์รูปที่เลือก (ขอบสี + ✓) | ✅ LIVE_VERIFIED |
| **G-2** | อัปโหลดหลายไฟล์จากเครื่อง ≤500KB (R78) | แท็บสร้างโพสต์ → "เลือกไฟล์สูงสุดจากเครื่อง" → เลือก 3-5 ไฟล์รูปใหญ่พร้อมกัน | อัปโหลดสำเร็จ + toast "ย่ออัตโนมัติ (ยาวสุด 1080px / ≤500KB)" · รูปเข้าชุด (ตัวนับเพิ่ม) · ไฟล์เกิน 5 = toast แจ้งข้าม · เช็ค Supabase → bucket `bmb-images` → `uploads/mk-<timestamp>-...` (ไฟล์ webp ≤500KB) | ✅ LIVE_VERIFIED |
| **G-3** | Studio picker แท็บตามหัวข้อครบทุกเมนู (R79) | แท็บสร้างโพสต์ → การ์ด "🍽️ เลือกจากเมนูทั้งหมด (แท็บตามหัวข้อ)" → กดสลับทุกแท็บ | แท็บ = หัวข้อเมนูจริง (ชื่อ + icon + จำนวน) **ตรงกับหน้า /shop** · แต่ละแท็บโชว์ **ครบทุกเมนูในหัวข้อ (ไม่มี "แสดง 20 รายการแรก")** · 🚫 = เมนูไม่มีรูป (กดไม่ได้) · ✓ = อยู่ในชุดแล้ว (disabled) · เมนูใหม่ที่เพิ่มในอนาคตเข้าแท็บเอง | ✅ LIVE_VERIFIED |
| **G-4** | Planner จิ้มเมนู = append รูป (R78) | แท็บวางแผน → จิ้มเมนู 2-3 ตัวติดกัน → กลับมาแท็บสร้างโพสต์ | หัวข้อ/เนื้อหาเติมตามเมนูสุดท้าย · รูปเมนู **เพิ่มเข้าชุดทีละรูป (ไม่ทับของเดิม)** จนครบ 5 · ลบเตือน "มีภาพเจน = ใช้ภาพเจนรูปเดียว" (R44 ยกเลิก — ภาพเจน+เมนู+อัปโหลดผสมกันได้) | ✅ LIVE_VERIFIED |
| **G-5** | Floating Ad ตั้งจากแอดมิน = โคลนข้อมูลตรง (R80 — เมนู) | /admin/products → แก้เมนู 1 ตัว → เปิด toggle "📌 Floating Ad" → บันทึก → hard reload /shop | การ์ดโฆษณาลอยโชว์ **เมนูที่เลือกพอดี** (badge "🍽️ เมนูแนะนำ") · title = ชื่อเมนู **ตรงๆ ไม่มี 🔥 นำหน้า** · description = คำอธิบายเมนู **เต็ม ไม่ตัด** · รูป = รูปเมนูจริง · ปุ่มบัตรในการ์ดมี badge "📌 Floating Ad" | ✅ LIVE_VERIFIED |
| **G-6** | Floating Ad ตั้งจากโพสต์ (R80 — โพสต์) | โพสต์การตลาดที่ published แล้ว 1 ใบ → /admin/marketing คิวอนุมัติ (แถว linked) → เปิด toggle "📌 Floating Ad" → hard reload /shop | การ์ดโฆษณาลอยโชว์ **โพสต์นั้นพอดี** (badge "📝 โพสต์") · title = หัวข้อโพสต์ **ตรงๆ ไม่มี 📣 นำหน้า ไม่มี "ประกาศจากร้าน"** · description = เนื้อหาโพสต์ **เต็ม** · รูป = รูปแรกของโพสต์ · ปิด toggle = การ์ดหาย | ⏸️ LIVE_TEST_PENDING |
| **G-7** | Floating Ad โปรโมชั่น (เดิม) ไม่พัง + สลับ 3 แหล่ง (R80) | ตั้ง is_banner=true ให้โปร 1 ตัว (มีรูป+มาสคอต) + เมนู 1 ตัว + โพสต์ 1 ใบ → ดู /shop | โชว์สูงสุด 3 การ์ด สลับชนิด โปร→เมนู→โพสต์ (R64) · การ์ดโปร = badge "🎁 โปรโมชั่น" + รูป banner + มาสคอต banner_mascot (R61 คงเดิม) · โค้ดคูปองแสดง + ปุ่ม "ดูดีลเลย" ไป /menu?coupon= · /admin/marketing → Floating Ad tab toggle "เปิด/ปิด โฆษณาลอยทั้งหมด" (R123i: single source `floating_ad_config.enabled` — ตัด kill switch `floating_ad_enabled` ซ้ำซ้อนออกแล้ว) ปิด = ทุกการ์ดหาย · checkbox sources (3 แบบใหม่) บันทึกได้ | ⏸️ LIVE_TEST_PENDING |

---

## 🔄 กลุ่ม F — R55 (Background Music + Mascot Badge Fix + OAuth/Passkey ALL READY) — ✅ LIVE_VERIFIED

**เงื่อนไขก่อนเริ่ม:** push R55 รอ Cloudflare deploy 2-3 นาที · hard reload (Ctrl+Shift+R) 1 ครั้ง · ทำบน https://biteme-baby.com
**Gates โค้ด:** lint ✅ 591 ไฟล์ · vitest 226 ไฟล์ / 2422 tests PASS (+42) · build ✅
**ผลทดสอบ (2026-11-25): F-1, F-2, F-3, F-4, F-7 ผ่านหมด · F-5, F-6 legacy verified (not re-tested)**

| Task ID | Test Case | Description | Pass Criteria | Status |
|---------|-----------|-------------|---------------|--------|
| **F-1** | มาสคอตลอยจริง + hover ไม่หลุดเฟรม (R55) | เปิดหน้าไหนก็ได้ → ดูน้อง Bite มุมขวาล่าง (light แล้ว dark) → เอาเมาส์ชี้/ชี้ค้างบนตัวมาสคอต → ลากไปวางที่อื่น → รีเฟรช | มาสคอตลอยขึ้นลงนุ่ม ๆ ตลอดเวลา · hover ขยาย 5% นุ่มไม่กระตุก ไม่หลุดกรอบ · ลากวางแล้วค้างตำแหน่งใหม่หลังรีเฟรช (ไม่สะดุ้งกลับที่เดิม) | ✅ LIVE_VERIFIED |
| **F-2** | ออกจากระบบจริง (R55) | ล็อกอิน → กด "ออก" มุมขวาบน (เดสก์ท็อป) → ทำซ้ำกับเมนูมือถือ "🚪 ออกจากระบบ" | ไปที่ /login ทันที · กดเข้าสู่ระบบใหม่ = เปิดฟอร์มให้กรอก (ไม่ดีดไป /shop เอง) · ล็อกอินด้วยบัญชีเดิมได้ | ✅ LIVE_VERIFIED |
| **F-3** | anon กดโหวต = UX ตรงสาเหตุ (R55) | **ไม่ล็อกอิน** → เปิด /vote → กดเลือกเมนูโหวต | toast "กรุณาเข้าสู่ระบบก่อนโหวตเมนูค่ะ" — **ห้ามขึ้น "ระบบโหวตขัดข้องชั่วคราว"** | ✅ LIVE_VERIFIED |
| **F-4** | โหวตจริงหลังล็อกอิน (ยืนยันคงเดิม) | ล็อกอิน → /vote → โหวตเมนูที่ยังไม่เคยโหวต | โหวตสำเร็จ · ตัวเลข/เปอร์เซ็นต์เปลี่ยนจริง · ป้าย "โหวตแล้ว ✓" ขึ้น · โหวตเมนูเดิมซ้ำ = "คุณโหวตเมนูนี้ไว้แล้วค่ะ" | ✅ LIVE_VERIFIED |
| **F-5** | ล็อกอินด้วยเบอร์โทร (R55 — ของเก่าเปิดใช้จริง) | /login → แท็บ "📱 เบอร์โทร" → กรอกเบอร์+รหัสผ่าน (บัญชีที่เคยตั้งรหัสผ่าน) | เข้าสู่ระบบได้ ไป /shop · เบอร์/รหัสผิด = "เบอร์โทรศัพท์หรือรหัสผ่านไม่ถูกต้อง…" | ✅ LEGACY VERIFIED (not re-tested) |
| **F-6** | OAuth ทั้ง 4 + Passkey (Owner ตั้งค่า Dashboard เสร็จแล้ว) | /login → hard reload → กดทีละปุ่ม: Google / Facebook / LINE / Passkey | เด้งไปหน้า provider → กลับมาล็อกอินสำเร็จ · LINE = Custom OIDC (Channel ID/Secret + Attribute Mapping sub/email/name/picture) · Passkey = RP ID + Origin | ✅ LEGACY VERIFIED (not re-tested) |
| **F-7** | เล่นเพลงพื้นหลัง (Background Music R55 + R105) | /admin/settings?tab=music → อัปโหลด 2-3 เพลง (MP3/WAV/OGG/WebM/AAC ≤20MB) → Enable toggle ON → กลับหน้าร้าน → กดปุ่ม ♪ (AmbientMusicToggle) | เพลงเล่นสุ่ม (shuffle queue) · กด ♪ อีกครั้ง = หยุด · Bite พูด (VoiceInterface) → เสียงลด 25% (ducking) → Bite จบพูด → คืนเสียง 0.6s · volume slider ปรับได้ · **bucket ว่าง/ปิด = UI แสดง "ไม่มีเพลงใน bucket" ไม่เล่น ไม่มี fallback synthetic** · Migration 196 APPLIED PROD ✓ · Master flag enabled ✓ · CORS OK ✓ | ✅ LIVE_VERIFIED |

---

## 🔄 กลุ่ม E — R44–R48b (Rider History Tabs + Maps 3 Sides) — ✅ LIVE_VERIFIED

**เงื่อนไขก่อนเริ่ม:** m180 + m207 APPLIED PROD แล้ว (Owner ยืนยัน) · push `15b5fc0` รอ Cloudflare deploy 2-3 นาที · hard reload (Ctrl+Shift+R) หรือล้าง storage PWA 1 ครั้ง
**หมายเหตุ:** Google Maps key ยังถูกปฏิเสธในเบราว์เซอร์ (รอเช็ค Google Cloud Console) — แผนที่ควรโชว์ผ่าน **OpenStreetMap (Leaflet)** ซึ่งถือว่า PASS ตามดีไซน์ · เมื่อแก้ key ผ่านแผนที่จะกลับเป็น Google เอง ไม่ต้อง retest
**ผลทดสอบ (2026-11-25): E-1..E-6 ผ่านหมด · E-7 diagnostic only**

| Task ID | Test Case | Description | Pass Criteria | Status |
|---------|-----------|-------------|---------------|--------|
| **E-1** | แท็บวันนี้/ย้อนหลัง (ไรเดอร์) | เปิด `/rider` (ล็อกอินไรเดอร์ พอล ไมท์ไดร์) → ดูแถบแท็บเหนือรายการงาน | แท็บ "📅 วันนี้" โชว์งานวันนี้เท่านั้น · กดแท็บเดือน (เช่น พฤศจิกายน 2569) = งานเดือนนั้นโผล่ · สลับ "วันส่ง/วันมอบหมาย" ผลเปลี่ยนตาม | ✅ LIVE_VERIFIED |
| **E-2** | งานมอบหมายล่วงหน้าไม่ปนวันนี้ | มีงาน scheduled วันพรุ่งนี้ (แอดมินมอบหมายล่วงหน้า) → เปิด /rider แท็บวันนี้ | งานพรุ่งนี้ไม่โชว์ในแท็บ "วันนี้" · โผล่เมื่อสลับ anchor เป็น "วันมอบหมาย" (ถ้า assigned วันนี้) หรือในแท็บเดือนของวันส่ง | ✅ LIVE_VERIFIED |
| **E-3** | แผนที่หน้าไรเดอร์ (งาน active) | เปิดงาน → ยืนยันส่ง (geo+POD) → ดูแผนที่จุดปัก | แผนที่โชว์ (OSM = มี © OpenStreetMap มุมล่าง) · จุดปลายทาง/GPS คุณ/ครัวครบ · ห้ามจอขาว + ข้อความเตือนค้าง | ✅ LIVE_VERIFIED |
| **E-4** | แผนที่หน้าลูกค้า /track | เปิด `/track/BMB-...` ที่มีไรเดอร์กำลังส่ง | แผนที่โชว์ · จุดไรเดอร์ + ป้าย "ล่าสุด HH:MM" · ถ้าไรเดอร์ปิดหน้า >10 นาที = จุดจาง + ป้าย "ตำแหน่งเก่า — รอไรเดอร์เปิดหน้าส่งพิกัดใหม่" | ✅ LIVE_VERIFIED |
| **E-5** | แผนที่ Dispatch หน้าแอดมิน | เปิด `/admin/delivery` | แผนที่โชว์ (OSM) · จุดไรเดอร์จริงเท่านั้น (ไม่มีจุด กทม. ปลอม) · จุดเก่าเทา/จาง + tooltip "ตำแหน่งเก่า" · polyline งานที่เลือกดูโชว์ | ✅ LIVE_VERIFIED |
| **E-6** | ปุ่มนำทาง + เว็บแผนที่ (PWA) | ใน /rider กด "🧭 เปิดนำทาง" และ "🌐 เปิดเว็บแผนที่" | นำทางเปิด Google Maps app ตรง (มี app) · เว็บแผนที่เปิดแผนที่จริงในแท็บเดียว — **ไม่โดนหน้า "ติดตั้งแอป"** | ✅ LIVE_VERIFIED |
| **E-7** | (diagnostic — ทำเฉพาะเมื่อแผนที่ไม่โชว์) | F12 → Console → คัดลอกบรรทัด `[GoogleMaps] loadGoogleMapsJS called, MAPS_KEY: …` + error แดงของ Google (ถ้ามี) | ส่งภาพ console กลับมา = ใช้ตัดสินว่าต้องแก้ที่ Google Cloud (Referer/Billing/Activated) จุดไหน — ไม่ใช่ FAIL ของระบบ | ✅ DIAGNOSTIC ONLY |

---

## ⚠️ RESOLVED: Requirement Conflicts (C-1..C-6) — Owner Decisions 2026-11-25

**Source:** `docs/BMB_REQUIREMENT_RECONCILIATION.md` §3

| Task ID | Conflict | Description | Decision | Implementation Note |
|---------|----------|-------------|----------|---------------------|
| **C-1** | Pre-order cutoff vs Same-day overlap | กติกา cutoff pre-order ชน same-day window | **ร้านเปิดรับออเดอร์ได้ 24 ชม** ใช้ร่วมได้ ร้านปิดรับออเดอร์ได้แค่ส่งไม่ได้ | Same-day = 24h ordering window; Pre-order cutoff applies only to delivery scheduling |
| **C-2** | Multi-branch delivery zone overlap | โซนจัดส่งสาขาต่างกันทับกัน | **สาขาที่ลงทะเบียนก่อนรับ** (first-registered wins) | Deterministic assignment via branch registration timestamp |
| **C-3** | Coupon stacking rules | `stackable` flag มีแต่ business rule ไม่ชัด | **อนุมัติ** — แนะนำ implement stacking policy | min-order / max-discount / per-user limit เพิ่มใน promotion schema |
| **C-4** | Points ledger vs Vote rewards | m208 `preorder_vote_cast` ไม่แตะ points_ledger | **Vote ให้แต้ม** — update m208 to write points_ledger | Points awarded per vote event |
| **C-5** | CRM consent granularity | `customers.crm_consent` boolean เดียว | **เพิ่ม granularity** — แยก winback/birthday/ช่องทาง | Schema migration needed for consent sub-fields |
| **C-6** | Floating ad priority vs Mascot | Floating ad (R80) + Mascot badge (R52) z-index conflict | **แก้ไปแล้ว** — layout adjusted | Mascot repositioned; Floating ad z-index managed |

---

## ⚠️ BLOCKED: Production Runtime Tests (§T)

**Source:** `docs/BMB_PRODUCTION_TEST_PACK.md` §RG/§16/§R67–R74-OMNI

| Task ID | Test Area | Description | Status | Blocker |
|---------|-----------|-------------|--------|---------|
| **T-A1..A6** | Order Journey (12/12 done, 6 remain) | Full order flow with real devices/accounts | BLOCKED | ต้องการอุปกรณ์/บัญชีจริง + production data |
| **T-D** | Rider POD + Delivery Sync | Real GPS + rider device + customer tracking | BLOCKED | ต้องการไรเดอร์จริง + GPS matrix |
| **T-E** | Admin Close Cycle | Full admin dispatch → rider → customer → admin close | BLOCKED | ต้องการข้อมูล production ครบวงจร |
| **CAP-10/11/13/14/18** | Capacity/Concurrency | Load/stress tests on production | BLOCKED | ต้องการ staging/production environment |

---

## ✅ RESOLVED: Omise TEST Card — Role Changed

| Task ID | Description | Status | Resolution |
|---------|-------------|--------|------------|
| **OMISE-TEST** | บัตร Omise TEST card บนเบราว์เซอร์จริง | **RESOLVED** | ไม่ถือเป็นบล็อกอีกต่อไป — QR code (Stripe) ใช้ได้เป็น primary, Omise เปลี่ยนเป็น fallback |

---

## 📋 บันทึกการทดสอบ Live (Test Execution Log)

> กรอกเมื่อทดสอบจริง — ใช้ร่วมกับ `docs/BMB_REMAIN_TESTS_LIVE_2026-11-23.md` ตารางบันทึกผล

| Task ID | Date | Device | Tester | PASS/FAIL | Evidence | Notes |
|---------|------|--------|--------|-----------|----------|-------|
| E-1..E-6 | 2026-11-25 | Desktop/Mobile | Owner | PASS | OSM maps verified, tabs working | E-7 diagnostic only |
| F-1..F-4, F-7 | 2026-11-25 | Desktop/Mobile | Owner | PASS | Mascot, logout, vote, music all working | F-5, F-6 legacy verified |
| G-1..G-5 | 2026-11-25 | Desktop | Owner | PASS | Marketing posts, studio, floating ad menu | G-6, G-7 pending |
| H-3..H-6 | 2026-11-25 | Desktop | Owner | PASS | Cart UX, checkout, stickers | H-1, H-2 pending |
| C-1..C-6 | 2026-11-25 | — | Owner | DECIDED | Decisions recorded in Work Queue | All resolved |
| OMISE-TEST | 2026-11-25 | — | Owner | RESOLVED | Stripe QR primary, Omise fallback | Not a blocker |

---

## 🔄 กติกา Work Queue (Enforced by Protocol)

1. **ไม่มีงาน CODE_CLOSED อยู่ใน Work Queue** — งานที่ปิดแล้วไป CHANGELOG
2. **LIVE_TEST_PENDING ≠ CODE_CLOSED** — ต้องมี Owner live test ผ่านจริง (evidence: ภาพ/copy verbatim) ถึงจะเป็น LIVE_VERIFIED
3. **BLOCKED tasks** ต้องระบุ blocker ชัดเจน + Owner decision ที่ต้องการ
4. **SKIPPED ≠ PASS** — ห้ามตัดข้อทิ้ง ห้ามเปลี่ยนสถานะโดยไม่มีหลักฐาน
5. **FAIL = จด defect ใหม่ลง AI_WORK_STATE + two-try rule** (UNIVERSAL_MASTER_AI_RULES §1.1)
6. **Work Queue อัปเดตทุก session** — ตาม protocol §3.5: "Update WORK_QUEUE: Remove completed tasks. Retain unfinished tasks. Record remaining Live Tests."

---

## 🧹 R210 (2026-12-15) — สวีป UX/UI+บั๊กปิดแล้ว · เช็กลิสต์ LIVE_TEST แยกชุดอุปกรณ์ · Decision Gate

> งานโค้ด R210 ปิดแล้ว (ดู BMB_CHANGELOG R210) — ส่วนนี้คือ **เช็กลิสต์ทดสอบเครื่องจริงที่เหลือ** จัดกลุ่มตามอุปกรณ์ที่ต้องใช้ ให้ Owner ติ๊กปิดทีละชุด · หมายเหตุตาม CORRECTION 2026-12-14: LIVE_TEST_PENDING ~90 บล็อกเดิม Owner ทดสอบ+แก้ต่อเนื่องตลอดและจะประกาศปิดรวมเอง — เช็กลิสต์นี้เป็นตัวจัดกลุ่มเท่านั้น **ไม่ใช่**การตีความว่างานไม่มีคนทดสอบ และไม่ใช่ CODE_CLOSED

### ชุด A — มือถือลูกค้า (จอ ~390px / เครื่องจริง)
- [ ] **R210 ใหม่:** Checkout แถบยืนยันล่างจอ (ยอดรวม+ปุ่มกดได้เหนือ BottomNav · มาสคอตไม่ทับปุ่ม) · แผงกระดิ่งแจ้งเตือนเปิดแล้วอยู่ในจอ อ่าน/ปิดได้ · header ยุบเมื่อเลื่อนลง กางเมื่อเลื่อนขึ้น · floating ไม่เกยกัน (ตะกร้า/มาสคอต/แถบติดตั้ง)
- [ ] R209 ติดตั้ง PWA บน Android/iOS เครื่องจริง (ไอคอนโลโก้แอดมิน · ไม่ใช่ Incognito)
- [ ] R207 สแกน QR รายเมนูด้วยกล้องจริง → ลงตะกร้า/เปิดตัวเลือกแอดออน/ถามยืนยันซ้ำ/ไป Checkout ต่อ
- [ ] R205 Push: มือถือลูกค้าเปิดแจ้งเตือนแล้วรับ test push จริง (คีย์คู่ EF)
- [ ] R199-FIX หน้าร้านจริง: bubble ไม่พูดส่งฟรีผิดเงื่อนไข/ไม่ซ้อน 3 ชั้น
- [ ] R205-FIX/R204/R203: แท็บ 🪧 โฆษณาลอยไม่พัง · โปรอนุมัติแล้วขึ้นหน้าแรกจริง · ป้ายสถานะโปรตรงคิว

### ชุด B — แท็บเล็ต/แอดมิน (iPad 1032px + เดสก์ท็อป)
- [ ] **R210 ใหม่ (ภาพ Owner เดิม):** `/admin/products` ที่ iPad Pro 13 — ปุ่ม QR/แก้ไข/จัดเก็บ/ลบ อยู่ในใบ ไม่เกยข้ามใบ แตะได้ทุกปุ่ม · แถวหัวข้อเมนูบนมือถือไม่ล้น · AdminSettings เวลาเปิด-ปิดพิมพ์ JSON ไม่หาย บันทึกแล้วเปิดอ่านค่าเดิมได้ · BannersTab ป้ายตรงสถานะคิวจริง (ไม่ค้าง "รอตรวจ" ตลอด) · เมนูแอดมิน/select สาขาแตะง่าย · ตาราง PO/GR modal เลื่อนแนวนอนได้บนจอแคบ
- [ ] R206 เพดานพรีออเดอร์/วัน ตั้ง 1–7 บนไลฟ์ตามบล็อกเดิม
- [ ] การตลาดไลฟ์ (ตาม handoff เดิม): ดราฟต์ Social AI ในคิวอนุมัติ · R192/R188/R187 (prompt/รูปอ้างอิง/CTA) บนไลฟ์จริง

### ชุด C — เครื่องพิมพ์/สติกเกอร์จริง
- [ ] R193–R196 ชุดพิมพ์ทดสอบเดิม (312 จบใบเดียวที่ 70/670 ฯลฯ) — R210 ไม่แตะโค้ดพิมพ์ ยืนยันพิมพ์สั่งซื้อปกติหลัง deploy

### ชุด D — ไรเดอร์ (GPS/POD)
- [ ] งานส่งมอบจริง: แนบ POD/ยืนยันส่งสำเร็จ (R210 ลบเฉพาะ console.log debug ไม่แตะเส้นทางนี้) · ตำแหน่งเรียลไทม์บนหน้าติดตามลูกค้า
- [ ] R208 ไทร์ขนส่งพฤติกรรมจริง (พิกัดขอบ 3.4/3.6/5/10/เกิน 10 + บันทึก Tier2) ตามบล็อกเดิม

### ชุด E — FB/LINE WebView
- [ ] **R210 ใหม่:** เปิดลิงก์จาก Facebook/Messenger — แถบเตือนไม่ทับหัวเว็บ ปุ่มคัดลอก/ติดตั้งใช้ได้จริงบนเครื่องนั้น
- [ ] R101/R209 cart handoff ข้าม WebView→Chrome ตามบล็อกเดิม

### 🚦 Decision Gate — รอ Owner ตัดสิน (เฟสโค้ด R210 ไม่แตะต้องจนกว่าจะเลือก)

| งาน | สถานะจริงวันนี้ | ต้องการอะไรจาก Owner |
|---|---|---|
| AM-WP3 attribution (UTM→ออเดอร์/รายได้) | โค้ดรับ UTM บางส่วนแล้ว ขาด attribution ปลายทาง = งานสร้างใหม่ | อนุมัติ/ไม่อนุมัติสโคปสร้างใหม่ |
| AM-WP5 เปิดโฆษณา Meta จริง | ตั้งใจ `DRAFT_ONLY` (ดราฟต์เข้าคิว ไม่ publish) | อนุมัติเปิด Ads จริงเป็นรายครั้ง |
| AM-WP4-02..07 วิดีโอ | สโคปยังไม่แตก/ยังไม่อนุมัติ | แตกสโคป+อนุมัติทีละข้อ |
| §T CAP โหลดทดสอบ | ไม่มี staging ตามนโยบาย production-first | ตัดสินแล้วโดย Owner — ไม่ใช่ blocker โค้ด (คงตามเดิม) |
| Omise ตัดช่องทางชำระ (แทน Stripe fallback) | โค้ดพร้อม รัน Stripe ปัจจุบัน · README: ต้องเทสต์บัตร TEST ของ Omise ก่อน go-live | Owner รัน TEST card + วางคีย์ใน Pages Functions env เมื่อพร้อมตัด |
| PITR / SMS (คงตามที่บันทึกเดิมในคิว §T) | Decision retained | ไม่เปลี่ยนแปลงในรอบนี้ |

---

## 📌 Related Documents

- `docs/BMB_MASTER_STATUS.md` — Current verified state (Source of Truth)
- `docs/BMB_CHANGELOG.md` — Historical development records
- `docs/BMB_REMAIN_TESTS_LIVE_2026-11-23.md` — Detailed test procedures (point-in-time reference)
- `docs/BMB_REQUIREMENT_RECONCILIATION.md` — C-1..C-6 conflicts detail
- `docs/BMB_PRODUCTION_TEST_PACK.md` — Production test pack §T detail
- `AI_WORK_STATE.md` — Operational ledger (current session state)
