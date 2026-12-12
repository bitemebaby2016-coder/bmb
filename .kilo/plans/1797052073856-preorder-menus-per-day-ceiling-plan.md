# แผน R206 — เพดานเมนูพรีออเดอร์ต่อวัน ตั้งค่าได้ 1–7 (เดิมบังคับ 2/วัน)

> วางแผน 2026-12-12 หลัง bootstrap ครบตาม `AI_ENTRYPOINT.md`: `UNIVERSAL_MASTER_AI_RULES.md` + canonical 5 ไฟล์
> (`BMB_AI_WORKING_STATE.md` §0 Protocol, `BMB_MASTER_STATUS.md`, `BMB_WORK_QUEUE.md`, `BMB_MASTER_PRODUCT_SPEC.md`, `BMB_CHANGELOG.md`) + `BMB_MIGRATION_RULES.md`
> สถานะงานนี้: **PLANNED** (ยังไม่แตะโค้ด) · งานถัดไปในสาย Dec = R206 (ตรวจซ้ำตอนเริ่มงาน)

---

## 1. คำสั่ง Owner + การตัดสินใจที่อนุมัติแล้ว (2026-12-12, ในแชทนี้)

โจทย์เดิม: "พรีออเดอร์จองล่วงหน้าที่ลงปฏิทิน เดิมบังคับ 2 รายการเมนู → เปลี่ยนเป็นตั้งได้ 1–7 สูงสุดต่อวัน ถ้าเลยให้ขึ้นเตือน"

| # | ประเด็น | มติ Owner |
|---|---|---|
| 1 | ความหมายค่า 1–7 | **เพดานสูงสุดต่อวัน** · Publish ได้เมื่อมี **1–เพดาน** รายการ · เกินเพดาน = เตือน + Publish ไม่ผ่าน (ไม่ใช่จำนวนตรงเป๊ะ, ไม่ใช่เตือนอย่างเดียว) |
| 2 | ที่อยู่ค่าตั้ง | **คีย์เดียวใน `business_settings.order_policy`** (ชื่อเสนอ `preorder_menus_per_day`) มีผลทุกวัน · ตั้งในแผง "นโยบายสั่งซื้อ & จัดส่ง" (`OrderPolicyPanel`) · ค่าเริ่มต้น/missing = **2** (เท่าเดิมเป๊ะจนกว่าจะเปลี่ยน) |
| 3 | ตอนติ๊กเกินในหน้า Schedule | **เลือกเกินได้** (draft เก็บได้ตามปรัชญา migration 123) · แถบนับขึ้นแดงทันที + ปุ่ม Publish กดไม่ได้พร้อมเหตุผล · server บล็อกซ้ำ |
| 4 | ลดเพดานต่ำกว่าวันที่ publish แล้ว | **คงสถานะ published เดิม + เตือนในปฏิทิน** (week strip แดง+tooltip) · ห้ามถอดเผยแพร่เงียบ ๆ |

นอกขอบเขต: เพดานแยกรายวัน/รายวันในสัปดาห์, หน้า customer/cart/checkout, RPC สั่งซื้อ, capacity ของรอบส่ง — ไม่แก้

---

## 2. หลักฐานปัจจุบัน (ตรวจจากโค้ดจริง ไม่ใช่เอกสาร)

กฎ "2 เมนู/วัน" อยู่ครบ 5 จุดเท่านั้น (grep `exactly 2|rows === 2|length !== 2` ทั่ว `src/` + migrations):

1. **Server authority** — `supabase/migrations/123_menu_publish_enforcement.sql:67-83`: `publish_menu_schedule` บังคับ `v_total <> 2 → ERR_MENU_COUNT_INVALID` และ `v_valid <> 2 → ERR_PRODUCT_INVALID` (unpublish ไม่เช็กเงื่อนไข)
2. **Client mirror** — `src/lib/bmbMenuSchedule.ts:115-126` `checkPublishReady`: `rows.length !== 2 → ready:false`
3. **Admin UI** — `src/pages/admin/AdminMenuSchedule.tsx:150,161` week strip เขียวเมื่อ `rows === 2` + ป้าย `{rows}/2`; `:217` หัวข้อ "เลือก 2 เมนู…Publish ต้อง exactly 2"; `:249-253` ข้อความอ้าง migration 123
4. **Test mirror** — `src/__tests__/helpers/supabaseMock.ts:1527-1536` สำเนากฎ 123 ใน mock
5. **Tests/contracts** — `src/__tests__/menuSchedule.test.ts:122-239` (PHASE 1) + `e2e/contracts_123_menu_publish.sql` (P1: publish 1 รายการต้องโดนปฏิเสธ)

ข้อเท็จจริงที่ทำให้งานเล็กและไม่ต้องสร้างระบบใหม่:

- หน้า Schedule **อ่าน `order_policy` อยู่แล้ว** (`AdminMenuSchedule.tsx:36-40` อ่าน `preorder_max_days` แบบเดียวกับที่แผนนี้จะอ่าน) และ `orderSetting` ฝั่ง server อ่านคีย์เดียวกันผ่าน `order_setting()` (`145_two_cutoffs.sql:385-403` — ค่าพัง/non-numeric = fallback default ไม่ crash)
- แผงตั้งค่า `OrderPolicyPanel.tsx` render จาก `ORDER_POLICY_FIELDS` อัตโนมัติ (`orderPolicy.ts:43-50`) — เพิ่ม 1 field = ได้ช่องกรอก+validate+normalize ทันที **ไม่ต้องแก้ `AdminSettings.tsx`**
- `set_menu_schedule` (draft) ไม่จำกัดจำนวนอยู่แล้ว (migration 123 ออกแบบไว้) — ไม่แตะ
- ตาราง `menu_schedule` มี UNIQUE(date, product) อยู่แล้ว — "จำนวนรายการ" = จำนวนแถวตามธรรมชาติ ไม่ต้องแก้ schema
- migration ล่าสุดใน repo = **255** (`255_free_shipping_enforced.sql`) → เลขถัดไปคือ **256** (ตรวจซ้ำตอนเริ่มงาน)
- `BMB_MASTER_PRODUCT_SPEC.md` ไม่ได้เขียนกฎ 2/วันไว้ (มีแค่ BR-ORD-02 เรื่อง round capacity) → งานนี้เพิ่ม BR ใหม่ได้โดยไม่ขัดสเปกเดิม

⚠️ **DOC DRIFT ที่พบระหว่างวางแผน (ไม่เกี่ยวกับงานนี้ ห้ามแก้ในงานนี้):** `BMB_MASTER_PRODUCT_SPEC.md` §5.2 เขียน migrations "213 ไฟล์ (001–213)" ทั้งที่จริงถึง 255 — บันทึกไว้เฉย ๆ

---

## 3. กันชนงานอีกแชท (บังคับทำก่อนแตะไฟล์ทุกครั้ง)

ณ เวลาวางแผน อีกแชทเพิ่งปิด **R205 เฟส 2** (`eba91ba8`) — working tree สะอาด, `git status -sb` = `main...origin/main` ตรงเป๊ะ
แต่แชทอื่นอาจเริ่มงานใหม่ได้ทุกเมื่อ ให้เช็กก่อนเริ่มทุก session ตาม `UNIVERSAL_MASTER_AI_RULES §15.5 + §8.3`:

1. `git status -sb` + `git diff --stat` — เห็นไฟล์ dirty ของคนอื่น = **ห้ามแตะ/ห้าม stage** ไฟล์เหล่านั้น (รอบนี้เห็นมาแล้ว: `pushService.ts`, `PushPermissionPrompt.tsx`, `NotificationCenterPage.tsx`, `AdminSettings.tsx`)
2. งานนี้**ไม่ต้องแก้ `AdminSettings.tsx` เลย**โดยออกแบบ (field โผล่ใน OrderPolicyPanel อัตโนมัติ) — ถ้าต้องแก้จริง ๆ ให้หยุดถาม Owner ก่อน
3. เลข R / เลข migration: ตรวจ `BMB_CHANGELOG.md` หัวล่าสุด + `git log --oneline -5` + รายชื่อไฟล์ใน `supabase/migrations/` ซ้ำก่อนจองเลข (กันชนแบบ R192-Marketing ที่เคยเกิด)
4. ห้าม `git add -A` — stage เฉพาะไฟล์ของงานนี้ และตรวจ staged diff ก่อน commit (§8.3), docs ที่แก้ร่วมไฟล์กับอีกแชทให้ stage แบบแยกส่วนที่เกี่ยวข้องเท่านั้น
5. ห้ามแก้ไฟล์ที่เห็นว่า modified ค้างอยู่แม้งานจะ "เกี่ยวพัน" — ให้ถือว่าเจ้าของไฟล์คืออีกแชทจนกว่า tree จะสะอาด/committed แล้ว

---

## 4. ขั้นตอนทำทีละไฟล์ (Atomic — ตามกฎ §1.0 ห้ามรวบยอด, ห้าม placeholder)

ทำเรียงลำดับนี้ ทีละไฟล์ แล้วหยุดตรวจก่อนไปไฟล์ถัดไป · กฎ 2-attempt ต่อ bug (§1.1) · คำสั่ง verify แยกเทิร์นจาก editor (§15.3 — ในสภาพแวดล้อม Kilo ให้รัน verify เป็นขั้นแยกหลัง edit เสร็จ ไม่ใช่ปนในคำสั่งเดียวกัน)

### ขั้น 0 — Preflight (ไม่แก้ไฟล์)
- [ ] `git status -sb`, `git log --oneline -5` — ยืนยัน HEAD/tree และเลข R ถัดไป (คาด R206) + migration ถัดไป (คาด 256)
- [ ] อ่าน `src/lib/orderPolicy.ts`, `src/lib/bmbMenuSchedule.ts`, `src/pages/admin/AdminMenuSchedule.tsx` ฉบับปัจจุบันอีกครั้ง (เผื่ออีกแชทแก้ไปแล้ว)

### ขั้น 1 — `src/lib/orderPolicy.ts` (แหล่งตั้งค่ากลางฝั่ง client)
- [ ] เพิ่ม field ใน `OrderPolicy` interface: `preorder_menus_per_day: number` (คอมเมนต์: เพดานเมนูปฏิทินพรีออเดอร์ต่อวัน, migration 256)
- [ ] `ORDER_POLICY_DEFAULTS.preorder_menus_per_day = 2`
- [ ] เพิ่มใน `ORDER_POLICY_FIELDS`: `{ key:'preorder_menus_per_day', label:'เมนูพรีออเดอร์สูงสุดต่อวัน (รายการ)', hint:'วันลงปฏิทินจองล่วงหน้า Publish ได้ 1–ค่านี้รายการ (เกิน = เตือนและ Publish ไม่ผ่าน)', min:1, max:7, step:1 }`
- [ ] `normalizeOrderPolicy`/`validateOrderPolicy` ทำงานผ่าน loop เดิม — **ตรวจพฤติกรรมค่าเศษส่วน** (เช่น 2.5): ถ้าจะ normalize ให้ปัดเป็นจำนวนเต็มเฉพาะคีย์นี้ ให้ทำใน helper ขั้น 2 ไม่ใช่ดัด loop รวม (กันกระทบ field อื่น เช่น `cutoff_hours` step 0.5)
- เขียนโค้ดเต็ม ไม่ตัดทอน · ไม่แตะ field เดิม

### ขั้น 2 — `src/lib/bmbMenuSchedule.ts` (mirror + ตัวช่วยกลาง)
- [ ] Export ค่าคงที่แหล่งเดียว: `PREORDER_MENUS_PER_DAY_MIN = 1`, `..._MAX = 7`, `..._DEFAULT = 2` และ helper `clampMenusPerDay(v: unknown): number` (NaN/ไม่ใช่ตัวเลข → 2, ปัดเศษ → clamp 1–7)
- [ ] `checkPublishReady(rows, isProductValid, maxPerDay = PREORDER_MENUS_PER_DAY_DEFAULT)`:
  - `rows.length === 0` → คงข้อความเดิม ('ยังไม่มี schedule — Save ก่อน')
  - `rows.length > clampMenusPerDay(maxPerDay)` → `{ ready:false, reason: 'เกินเพดาน X เมนู/วัน (ตอนนี้ N รายการ) — ลดรายการก่อน Publish' }`
  - ผ่านเกณฑ์จำนวน 1..เพดาน แต่มีสินค้า invalid → คงข้อความเดิม
  - อื่น ๆ → ready:true (publish 1 รายการได้แล้ว — พฤติกรรมเปลี่ยนจากเดิมตามมติข้อ 1)
- [ ] อัปเดตคอมเมนต์หัวข้อ `Weekly view` (บรรทัด 55) และ doc ของ `checkPublishReady` (บรรทัด 110-114) ให้ตรงกฎใหม่ + อ้าง migration 256 แทน 123

### ขั้น 3 — `src/pages/admin/AdminMenuSchedule.tsx` (UI เตือน)
- [ ] อ่านค่าตั้งจาก `order_policy` คู่กับ `preorder_max_days` เดิม (บรรทัด 36-40): `setMenusPerDay(clampMenusPerDay(policy.preorder_menus_per_day))` — ใช้ helper จากขั้น 2 ห้ามเขียน clamp ซ้ำ
- [ ] หัวข้อบรรทัด 217 เปลี่ยนเป็นข้อความไดนามิก: `เลือกเมนู PRE_ORDER ของวันนี้ สูงสุด {menusPerDay} รายการ/วัน (round key; ว่าง = ทุกรอบ) — draft เกินได้ แต่ Publish ต้องไม่เกินเพดานและทุกรายการ valid`
- [ ] **แถบนับสดจาก draft** (ติ๊กแล้วเห็นทันที ยังไม่ต้อง Save): นับ `Object.values(draft).filter(v => v !== '__off__').length` แสดง `เลือกอยู่ X/{menusPerDay}` (`data-testid="schedule-draft-count"`) · ถ้า X > เพดาน → กล่องเตือนสีแดง (`data-testid="schedule-over-ceiling"`, role="alert") ข้อความ `⚠️ เกินเพดาน {menusPerDay} เมนู/วัน (เลือกอยู่ {X}) — บันทึก draft ได้ แต่ Publish ไม่ผ่านจนกว่าจะลดเหลือ ≤ {menusPerDay}`
- [ ] ปุ่ม Publish: ใช้ `checkPublishReady(rows, isProductValid, menusPerDay)` กับแถวที่ Save แล้วเหมือนเดิม (บรรทัด 70, 244, 249-253) — อัปเดตข้อความใต้ปุ่มให้อ้างเพดานปัจจุบัน + migration 256 แทน "exactly 2 (migration 123)"
- [ ] Week strip (บรรทัด 149-161): ป้าย `{rows}/{menusPerDay}` แทน `{rows}/2` · สี: published + 1≤rows≤เพดาน = เขียว · published + rows>เพดาน = แดง (กรณีลดเพดานทีหลัง — มติข้อ 4, tooltip ระบุ "เกินเพดานปัจจุบัน {menusPerDay} — คงเผยแพร่เดิมไว้") · draft + rows>เพดาน = แดงอ่อน/ส้มพร้อม ⚠️ ใน tooltip · นอกนั้นคงเดิม
- [ ] **ไม่เพิ่มปุ่ม/ช่องตั้งค่าใหม่ในหน้านี้** — ค่าตั้งอยู่ที่ OrderPolicyPanel (AdminSettings) เท่านั้น พร้อมลิงก์ข้อความสั้น ๆ ชี้ไปที่นั่นถ้าต้องการ (ห้ามสร้างฟอร์มตั้งค่าซ้ำ)

### ขั้น 4 — `src/__tests__/helpers/supabaseMock.ts` (mirror ของ mock)
- [ ] ใน nhánh `publish_menu_schedule` (บรรทัด 1517-1541): อ่านเพดานจาก `(tables['business_settings']||[]).find(s => s.key==='order_policy')?.value?.preorder_menus_per_day` → clamp 1–7 default 2 (เขียน logic ให้ตรง server ขั้น 5 เป๊ะ)
- [ ] เงื่อนไขจำนวน: `rows.length > ceiling` → `ERR_MENU_COUNT_INVALID: N entries for DATE (max C per day)` (คง error code เดิม)
- [ ] เงื่อนไข valid: `validCount !== rows.length` (เดิม `!== 2`) → `ERR_PRODUCT_INVALID` คงข้อความเดิม
- [ ] unpublish ไม่เช็กเงื่อนไข (คงเดิม)

### ขั้น 5 — เทสต์ฝั่ง client
- [ ] แก้ `src/__tests__/menuSchedule.test.ts` ชุด PHASE 1 (บรรทัด 122-239) ให้ตรงกฎใหม่:
  - publish 1 รายการ (default เพดาน 2) → **ok** (เดิม expect ปฏิเสธ — เปลี่ยนตามมติข้อ 1 ระบุคอมเมนต์กำกับว่าเหตุผลคือกฎใหม่ ไม่ใช่ลด assertion)
  - publish 3 รายการที่เพดาน default 2 → ยัง `ERR_MENU_COUNT_INVALID`
  - **เคสใหม่**: seed `business_settings order_policy.preorder_menus_per_day = 4` ใน mock tables → publish 3–4 รายการ ok, 5 รายการ `ERR_MENU_COUNT_INVALID`, ค่า 99 → clamp 7, ค่า 0/ข้อความ → clamp/default ตามขั้น 2
  - สินค้าถูกปิดหลังจัดตาราง → `ERR_PRODUCT_INVALID` ทั้งกรณี 1 และ 2 รายการ (พิสูจน์ `valid !== total` ไม่ใช่ `!== 2`)
  - `checkPublishReady`: 1 แถว valid → ready:true (default), 3 แถวที่เพดาน 2 → ไม่พร้อม+reason เกินเพดาน, 3 แถวที่เพดาน 4 → ready:true
  - เคสเดิมที่ยังต้องผ่าน: exactly-2 control, duplicate collapse, no-schedule `ERR_MENU_NOT_FOUND`, non-admin `ERR_FORBIDDEN`, unpublish ไม่เช็ก
- [ ] ตรวจเทสต์ข้างเคียงที่ publish 2 รายการอยู่แล้ว (`menuScheduleGate.test.ts`, `menuScheduleRoundLink.test.ts`) ต้องยังเขียวโดยไม่แก้ (default 2 = พฤติกรรมเดิม)
- [ ] พิจารณาไฟล์เทสต์ใหม่ `src/__tests__/r206PreorderCeiling.test.ts` แบบ source-contract สำหรับ UI (ข้อความหัวข้อมีเพดานไดนามิก, มี `schedule-over-ceiling`, week strip ไม่เหลือ `/2` ตายตัว) — ตามแพทเทิร์น R-series เดิม

### ขั้น 6 — Migration ใหม่ (server authority)
- [ ] สร้าง `supabase/migrations/256_preorder_menus_per_day_ceiling.sql` (ตรวจเลขว่างก่อน — กันชน §3 ข้อ 3):
  - `CREATE OR REPLACE FUNCTION public.publish_menu_schedule(date, boolean)` — โครงเดิมจาก 123 เป๊ะ (auth/is_admin/audit/UPDATE) เปลี่ยนเฉพาะเงื่อนไขจำนวน:
    - `v_ceiling := LEAST(7, GREATEST(1, ROUND(public.order_setting('preorder_menus_per_day', 2))))::int` (order_setting คืน numeric และ fallback 2 ให้แล้วเมื่อค่าพัง — migration 145)
    - `v_total = 0` → `ERR_MENU_NOT_FOUND` (คงเดิม)
    - `v_total > v_ceiling` → `ERR_MENU_COUNT_INVALID: % entries for % (max % per day)`
    - `v_valid <> v_total` → `ERR_PRODUCT_INVALID` (คงข้อความเดิม)
  - audit metadata เพิ่ม `'ceiling', v_ceiling` (jsonb_build_object เดิม + คีย์ใหม่ — backward compatible)
  - `REVOKE EXECUTE ... FROM PUBLIC, anon; GRANT ... TO authenticated;` ซ้ำแบบ migration 152 เพื่อ idempotent ชัดเจน (CREATE OR REPLACE ไม่เปลี่ยน grants เดิมอยู่แล้ว)
  - หัวไฟล์ระบุ: Owner directive 2026-12-12, supersedes เงื่อนไขจำนวนของ 123, rollback = รัน body ของ 123 ทับกลับ, ไม่แตะ schema/data ใด ๆ, **ไม่ seed ค่า** (ไม่มีคีย์ = 2 ทั้ง server/client โดยออกแบบ)
  - `BEGIN; … COMMIT;` ตามแบบ 123
- [ ] `e2e/contracts_256_preorder_menus_per_day.sql` ตามกฎ §17.6 (BEGIN…ROLLBACK, รันบน DB ว่างเปล่าได้):
  - ไม่มีคีย์ใน order_policy: publish 1 ok, 2 ok, 3 → `ERR_MENU_COUNT_INVALID` (ข้อความมี max 2)
  - ใส่คีย์ = 4 ใน transaction: publish 4 ok, 5 → invalid
  - ใส่คีย์ = 99: publish 8 แถว → invalid และข้อความระบุ max 7 (ตรวจ clamp ฝั่งสูงโดยไม่ต้องสร้างสินค้า valid 8 ตัว เพราะเช็กจำนวนก่อน valid)
  - ใส่คีย์ = 0: publish 2 → invalid แบบ max 1 (ตรวจ clamp ฝั่งต่ำ)
  - สินค้าปิดใช้งานปนใน schedule (จำนวนไม่เกินเพดาน) → `ERR_PRODUCT_INVALID`
  - วันที่เกินเพดานแต่ถูกบังคับ published ด้วย raw UPDATE → unpublish ผ่าน (ไม่มีเงื่อนไข)
  - non-admin → `ERR_FORBIDDEN`
  - marker สำหรับตรวจ ledger/probe: คำใน body ฟังก์ชัน `preorder_menus_per_day`
- [ ] แก้ `e2e/contracts_123_menu_publish.sql` ให้ตรงกฎใหม่ (P1 "publish 1 → invalid" ต้องกลับเป็น ok ที่ default 2 + หมายเหตุว่า superseded by 256) — **ตรวจก่อนว่า contract นี้ถูกเรียกใน fresh replay จริง** (ดู `e2e/ci/w2_fresh_replay_full.sh` ตาม BMB_MIGRATION_RULES ข้อ 4) แล้วแก้ assertion ให้ไฟล์ยังเป็นจริงเมื่อรันหลัง 256

### ขั้น 7 — Gates (รันแยกขั้นหลังแก้ครบ ไม่ปนกับ editor)
- [ ] Targeted: `menuSchedule`, `menuScheduleGate`, `menuScheduleRoundLink`, เทสต์ใหม่ r206, `platformConfigBootstrap`, `socialAiContinuity` (แตะ order_policy) — โหมด single-run เท่านั้น (`npx vitest run <files>`) ห้าม watch mode (§12.1), เขียน log ลงไฟล์ครั้งเดียวแล้วอ่านหลังจบ ห้าม poll
- [ ] ชุดเต็มตาม `package.json` scripts จริง (ตรวจชื่อสคริปต์ก่อนรัน): test เต็ม + typecheck (tsc) + lint + build — บันทึกตัวเลขจริงเป็นหลักฐาน
- ถ้า gate ตกเกิน 2 attempts ต่อประเด็นเดียว → หยุดทำ Halt Report (§1.2) ห้ามลด assertion เพื่อให้ผ่าน

### ขั้น 8 — Apply migration + deploy (ต้องได้คำอนุญาต Owner แยกก่อน — ห้ามทำเอง)
- [ ] Backup gate ตาม `BMB_MIGRATION_RULES` (PITR/pg_dump verified) → `supabase db push` ด้วย postgres role (รหัสผ่าน Owner พิมพ์เอง ห้ามอยู่ในแชท/repo) ทีละ migration
- [ ] ทันทีหลัง apply: `supabase migration list --linked` ต้องไม่มี Remote ว่าง (§18) + probe marker: body ของ `publish_menu_schedule` มี `preorder_menus_per_day` (schema จริง ไม่ใช่คำบอกเล่า)
- [ ] Push โค้ดขึ้น `main` เฉพาะไฟล์งานนี้ (CF Pages auto-deploy) หลัง Owner อนุมัติเท่านั้น — สถานะก่อน apply ต้องรายงานว่า `MIGRATION_PENDING` ห้ามเคลมว่า deploy แล้ว

### ขั้น 9 — Documentation sync (Protocol §0.3 — งานไม่ปิดถ้าไม่ทำ)
- [ ] `docs/BMB_MASTER_STATUS.md` — entry บนสุด: implemented + gates + migration status ตามจริง (แยก IMPLEMENTED/TESTED_LOCAL/APPLIED/DEPLOYED ห้ามรวมเป็น "เสร็จ")
- [ ] `docs/BMB_WORK_QUEUE.md` — เพิ่มหัวข้อ R206 สถานะ `LIVE_TEST_PENDING` + ขั้นทดสอบสดด้านล่าง
- [ ] `docs/BMB_CHANGELOG.md` — entry R206 (ที่มา/แก้/เทส/gates/ไฟล์/LIVE_TEST)
- [ ] `docs/BMB_AI_WORKING_STATE.md` — handoff line บนสุดสั้น ๆ (งานนี้แตะกฎ publish เดิมของ 123 จึงเข้าเกณฑ์ "architecture/rules changes")
- [ ] `docs/BMB_MASTER_PRODUCT_SPEC.md` — เพิ่ม **BR-ORD-08** ใน §3.2: "Pre-order calendar: เมนูต่อวัน Publish ได้ 1–เพดาน (order_policy.preorder_menus_per_day, 1–7, default 2); server `publish_menu_schedule` เป็น authority" — อ้างมติ Owner 2026-12-12 (แก้ spec ได้เพราะ Owner ตัดสินใจเองในงานนี้ §0.3.8)
- [ ] ไฟล์เอกสารทั้งหมดเขียน UTF-8 no BOM ผ่าน Write/Edit tool เท่านั้น ห้าม PowerShell redirection (§19)

### ขั้น 10 — LIVE_TEST_PENDING (Owner ทดสอบสดหลัง deploy)
1. AdminSettings → แผงนโยบายสั่งซื้อฯ ตั้ง "เมนูพรีออเดอร์สูงสุดต่อวัน" = 3 → บันทึก → refresh ต้องคงค่า 3
2. หน้า Menu Schedule (AdminHubs แท็บตารางเมนูรอบพิเศษ) เลือกวันพรุ่งนี้ ติ๊ก 4 รายการ → แถบแดง "เกินเพดาน 3 เมนู/วัน" ขึ้นทันที, Save (draft) ผ่าน, ปุ่ม Publish กดไม่ได้+เหตุผลตรง
3. ลดเหลือ 3 → Publish ผ่าน, week strip วันนั้นเขียว `3/3`, หน้า `/menu` ฝั่งลูกค้าเห็นป้ายวันครบ 3 เมนู
4. กลับไปตั้งเพดาน = 7 → ลงเพิ่มเป็น 5 รายการ Publish ผ่าน
5. ตั้งเพดานกลับ = 2 → วันที่มี 5 รายการยัง published อยู่ (ลูกค้ายังเห็น) แต่ week strip แดง+tooltip บอกเกินเพดาน (มติข้อ 4)

---

## 5. ความเสี่ยงและจุดที่ต้องระวังตอนลงมือ

- **`validCount !== 2` → `!== v_total`** คือจุดที่พลาดง่ายสุด: ถ้าลืมเปลี่ยน ฝั่ง server จะปฏิเสธทุกวันที่ไม่ใช่ 2 รายการที่ valid แม้จำนวนผ่านเพดาน — contract/mirror ต้องครอบเคสนี้ (ขั้น 5, 6)
- ค่าจาก JSON ดิบใน `business_settings` อาจเป็น string/เศษส่วนได้ (เคยเกิดเหตุ `pre_order_lead_days = "มี7"` พังทั้งระบบ — orderPolicy.ts หัวไฟล์): server พึ่ง `order_setting` fallback (145) + clamp, client พึ่ง `clampMenusPerDay` — ห้าม cast ตรง ๆ
- `order_setting` อ่านแถว `order_policy` แบบไม่กรอง tenant/branch (SELECT INTO แถวแรก) — เป็นกลไกเดียวกับ `preorder_max_days`/`cutoff_hours` ที่ใช้อยู่เดิม ยอมรับตาม precedent นี้ อย่าสร้างกลไกใหม่ในงานนี้
- draft (ในหน้า) กับ rows (Save แล้วใน DB) เป็นคนละตัวเลข: คำเตือนสดใช้ draft, ปุ่ม Publish ใช้ rows — ถ้าสลับกันจะเกิดอาการ "เตือนแดงแต่ Publish ได้" ต้องเทสต์ทั้งสองจังหวะ
- ห้ามแตะ `src/pages/admin/AdminSettings.tsx`, `pushService.ts` ฯลฯ หากยัง dirty อยู่ (§3) และห้ามแก้ migration 123 ในไฟล์เดิม (กฎเหล็ก: migration ที่ apply แล้วแก้ตรง ๆ ไม่ได้ — ต้อง forward migration เท่านั้น)
- งานนี้ไม่มี EF ใหม่/ไม่ต้อง deploy Edge Function, ไม่มี schema ใหม่, ไม่มีข้อมูลลูกค้าแตะต้อง

## 6. คำถามค้าง

ไม่มี — ตัดสินใจครบ 4 ประเด็นแล้ว (ตาราง §1) ค่า default ชื่อคีย์ `preorder_menus_per_day` และ error code คงเดิม `ERR_MENU_COUNT_INVALID` เป็นค่าที่แผนกำหนดและสอดคล้อง precedent เดิม ผู้ลงมือไม่ต้องถามเพิ่ม เว้นแต่ preflight พบว่าไฟล์เป้าหมายถูกแก้โดยอีกแชทจนแผนไม่ตรงสภาพจริง
