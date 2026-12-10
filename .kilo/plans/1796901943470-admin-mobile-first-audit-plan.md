# รายงานตรวจ Mobile-First + แผนแก้แอดมินไม่แสดงผลบนมือถือ/แท็บเลต

> ตรวจจากโค้ดจริง ณ 2026-12-10 · ขอบเขตที่อนุมัติแล้ว: **แก้ Shell + QA ทุกหน้าแอดมิน แก้เฉพาะจุดที่พังจริง**
> สถานะ repo ณ เวลาตรวจ: `git status` สะอาด (มีเฉพาะ untracked plan ของอีกแชท `.kilo/plans/1796180135008-printer-sticker-consolidation-plan.md`) — แต่มีงานอีกแชททำงานคู่ขนาน ดูมาตรการกันชนใน §5 ซึ่งบังคับใช้ก่อนลงมือทุกครั้ง

---

## 1. คำตอบสรุป: โปรแกรมเป็น Mobile-First ไหม?

| ส่วน | สถานะ | หมายเหตุ |
|---|---|---|
| ระบบพื้นฐาน (Tailwind/CSS/viewport) | ✅ Mobile-First | Tailwind v4 ค่าเริ่มต้นเป็น min-width cascade, ไม่มี config ทับ |
| ฝั่งลูกค้า (Header/carousel/หน้าเว็บ) | ✅ Mobile-First (ส่วนใหญ่) | base = มือถือ, `md:`/`lg:` ขยายขึ้น |
| CSS ที่เขียนเองใน `index.css` | ⚠️ ผสม | min-width 7 จุด vs max-width 2 จุด (ผลกระทบเล็ก) |
| หน้าแอดมินชั้นใน (Dashboard/Orders/ฯลฯ) | ✅ Mobile-First (ส่วนใหญ่) | grid เริ่ม 1–2 คอลัมน์บนมือถือ ขยายด้วย `sm:/md:/lg:` |
| **Shell แอดมิน (`AdminNav`)** | ❌ **พังบนจอ <1024px** | ต้นเหตุที่แอดมิน "ไม่แสดงผลเลย" บนมือถือ/แท็บเลตแนวตั้ง |

## 2. หลักฐานฝั่ง Mobile-First (ใช้ได้จริง ไม่ใช่แค่คำกล่าวอ้าง)

- Tailwind v4 ผ่าน `@import "tailwindcss"` (`src/index.css:1`) + plugin `@tailwindcss/vite` (`vite.config.ts:19`, `postcss.config.js:3`); ไม่มี `tailwind.config.*` และไม่มี `--breakpoint-*` override ใน `src/` → ใช้ค่าเริ่มต้นของ Tailwind v4 (`node_modules/tailwindcss/theme.css:327-331`: sm 40rem/640, md 48rem/768, lg 64rem/1024, xl 80rem/1280, 2xl 96rem/1536) ซึ่งเป็น min-width ทั้งหมด = นิยามของ mobile-first
- `<meta name="viewport" content="width=device-width, initial-scale=1.0">` ถูกต้อง (`index.html:7`)
- Header ฝั่งลูกค้า: nav เดสก์ท็อป `hidden md:flex` (`src/components/layout/Header.tsx:78`) สลับปุ่มแฮมเบอร์เกอร์ `md:hidden` (`Header.tsx:129`) และ drawer `md:hidden` (`Header.tsx:146`)
- Carousel หน้าแรก: base `width: min(78vw, 250px)` แล้ว `@media (min-width: 768px)` → 250px (`src/index.css:1017-1026`, คอมเมนต์ระบุ mobile first ไว้ชัด)
- หน้าแอดมินชั้นใน: เช่น KPI `grid-cols-2 lg:grid-cols-4` (`AdminDashboard.tsx:66,87`), quick actions `grid-cols-2 sm:grid-cols-3 lg:grid-cols-5` (`AdminDashboard.tsx:162`), หัวข้อ `text-2xl sm:text-3xl` (`AdminDashboard.tsx:53`), คอนเทนเนอร์ `max-w-7xl mx-auto px-4` เต็มจอบนมือถือ (`AdminDashboard.tsx:51`); ตารางทุกหน้าห่อด้วย `overflow-x-auto` 21 จุด (เช่น `AdminOrders.tsx:555`, `InventoryPage.tsx:543`) เลื่อนข้างในกรอบได้ ไม่ดันหน้าเว็บ
- ไม่พบ JS gate ตามขนาดจอในฝั่งแอดมินเลย: ไม่มี `useMediaQuery`/`matchMedia` เช็กความกว้างสำหรับ render (พบ `innerWidth` เฉพาะจัดตำแหน่งมาสคอต `MascotWrapper.tsx:73`, `BiteMascot.tsx:166`)

ส่วนที่ไม่ใช่ mobile-first แท้ (ผลกระทบเล็ก ไม่เกี่ยวกับอาการแอดมินหาย):

- `@media (max-width: 768px)` ย่อหัวข้อ/`.card`/`.btn` จากขนาดเดสก์ท็อปฐาน (`src/index.css:280-286` เทียบฐานที่ `:93-96`) และ `@media (max-width: 480px)` ปรับ theater (`src/index.css:2734-2739`) — เป็น desktop-first remnant 2 จุด

## 3. สาเหตุรากที่แอดมินไม่แสดงผลบนมือถือ/แท็บเลต (บั๊กเดียว ปิดทุกหน้า /admin)

โครงสร้างปัจจุบันใน `src/components/admin/AdminNav.tsx`:

- บรรทัด 141: `<div className="flex min-h-0">` — **flex แถวแนวนอนตลอดทุกขนาดจอ** ไม่มี `flex-col` ฝั่งมือถือ
- บรรทัด 144: sidebar `hidden lg:flex ... w-64` (ซ่อนต่ำกว่า 1024px ถูกต้อง)
- บรรทัด 168: แถบเมนูมือถือ `lg:hidden ... w-full` (แสดงต่ำกว่า 1024px ถูกต้อง **แต่เป็นสมาชิกในแถว flex เดียวกับเนื้อหา**)
- บรรทัด 226: เนื้อหา `<div className="min-w-0 flex-1">`

กลไกพัง (คำนวณ flex): ในแถวเดียวกัน แถบเมนูมือถือมี basis = `w-full` = 100% ของความกว้างจอ ส่วนเนื้อหา `flex-1` = `flex: 1 1 0%` → พื้นที่เหลือ = 0 → **กล่องเนื้อหากว้าง 0px** เนื้อหาภายในล้นออกทางขวานอกจอและถูกตัดโดย `body { overflow-x: clip }` (`src/index.css:81`) ผลที่เห็นบนจอ: เห็นเพียงแถบ "☰ เมนู" ด้านบน (และถูกยืดสูงเต็มแถว) ส่วนเนื้อหาแอดมินหายไปทั้งหมด — ตรงอาการที่รายงาน

- กระทบทุก route `/admin/*` เพราะทุกหน้าใช้ wrapper เดียว `AdminPage` (Suspense + AdminRoute + Layout + AdminNav) ที่ `src/App.tsx:112-122`
- ≥1024px ปกติ เพราะแถบเมนูมือถือเป็น `display:none` เหลือ sidebar + เนื้อหาในแถวถูกต้อง → แท็บเลตแนวนอน (iPad 1024/1180/1366) ใช้ได้ แต่แท็บเลตแนวตั้ง 768–1023 และมือถือทุกขนาดพัง
- ประวัติ: บั๊กมาจาก commit `6a105d90` (11 ต.ค. 2026) ที่สร้าง AdminNav Shell ใหม่ (sidebar + drawer) — รุ่นก่อนเป็น fragment `<nav>` แล้ว `{children}` วางซ้อนกันตามแนวตั้งจึงใช้ได้บนมือถือ

## 4. ทำไมเทสต์เดิมจับไม่ได้

- `src/__tests__/adminShell.test.ts:22-31` ตรวจเฉพาะข้อความในซอร์ส (data-testid, ไม่มี `overflow-x-auto` ฯลฯ) ไม่มีการเรนเดอร์หรือวัดขนาดจริง
- E2E แอดมินถ่ายภาพที่ 1280px (เดสก์ท็อป) ล้วน เช่น `e2e/prodAuditPhase4.cjs:14`; ค้น `admin-shell/admin-drawer-trigger` ใน `e2e/` ไม่พบเลย — ไม่มีเคสมือถือสำหรับแอดมิน

---

## 5. ⚠️ มาตรการกันชนงานอีกแชท (บังคับทำก่อนลงมือแก้ทุกครั้ง)

งานนี้แก้ไฟล์กลางที่อีกแชทอาจแตะได้ (`AdminNav.tsx` และไฟล์หน้าแอดมินตอน QA) จึงห้ามเริ่มแก้โดยไม่อ่านสถานะล่าสุด:

1. **Pre-flight ทุกครั้งก่อนแก้ไฟล์ใด ๆ**: รัน `git status --short` และ `git log --oneline -5` ที่ root `D:\A PROJECT\Bite Me Baby` แล้ว **อ่านไฟล์เป้าหมายฉบับปัจจุบันจากดิสก์ใหม่** (อย่าเชื่อหมายเลขบรรทัดในแผนนี้ถ้าไฟล์เปลี่ยนไปแล้ว)
2. **ถ้าพบงานค้างของอีกแชทในไฟล์เป้าหมาย** (modified, ยังไม่ commit โดยเฉพาะ `AdminNav.tsx`/`Layout.tsx`/`index.css`): **หยุดทันที ห้ามแก้ทับ ห้าม stash/commit/revert งานของอีกแชท** — แจ้งเจ้าของงานให้จัดลำดับคิวแชท (แชทไหนจบไฟล์นั้นก่อน) แล้วค่อยเริ่ม
3. **ถ้าอีกแชทแก้ Shell ไปแล้ว**: ตรวจว่าคลาส shell ปัจจุบันเป็น `flex-col lg:flex-row` (หรือเทียบเท่า) และเนื้อหาไม่กว้าง 0 บนจอ 390px แล้ว → ข้ามขั้นแก้โค้ด เหลือเพียง QA (§6 ขั้น 2) + regression guard (§6 ขั้น 4)
4. **ลดพื้นที่ชนให้เล็กที่สุด**: รอบ Shell แก้เฉพาะ `AdminNav.tsx` (2 บรรทัดคลาส) + ไฟล์เทสต์เท่านั้น — ไม่แตะ `Layout.tsx`, `App.tsx`, `index.css` ในรอบนี้; งาน QA แต่ละหน้าทำทีละไฟล์
5. **ปิดหน้าต่างชนให้สั้น**: หลังแก้และเทสต์ผ่านให้ commit แยกประเด็นทันที (Shell fix เป็น commit เดี่ยวก่อน) และก่อนแก้ไฟล์ถัดไปให้ `git status` ซ้ำทุกครั้งว่ามีงานค้างโผล่มาระหว่างทางหรือไม่
6. **ประสานงานในแชทนี้**: โพสต์ board `INFO` แจ้งไฟล์ที่จะแตะก่อนเริ่มแก้ Shell; ถ้ามี peer `HOLD` บนไฟล์เดียวกันให้หยุดรอเจ้าของงานเคลียร์คิว
7. ช่วงนี้อีกแชทเด่นเรื่อง printer/sticker/marketing (จาก `git log` ล่าสุด R187–R192) — หลีกเลี่ยงไฟล์กลุ่มนั้นในช่วง QA เว้นแต่ QA พบ blocker จริงในหน้านั้น

## 6. แผนดำเนินการ (ตามลำดับ)

### ขั้น 0 — Pre-flight กันชน (ตาม §5 ข้อ 1–3, 6)

- เช็ก `git status`/`git log` + อ่าน `AdminNav.tsx` ปัจจุบัน + โพสต์ board `INFO` แจ้งขอบเขตไฟล์
- ยืนยันว่าบั๊กยังอยู่ (shell ยังเป็น `flex` แถวเดียว + เนื้อหา `flex-1`) หรืออีกแชทแก้ไปแล้ว

### ขั้น 1 — แก้ Shell จุดเดียวใน `src/components/admin/AdminNav.tsx`

- บรรทัด 141: `flex min-h-0` → `flex flex-col lg:flex-row min-h-0` (มือถือ: แถบเมนูบน, เนื้อหาล่างเต็มจอ · เดสก์ท็อป: แถวเดิมเป๊ะ)
- บรรทัด 226: `min-w-0 flex-1` → `min-w-0 lg:flex-1` (มือถือ: สูงตามเนื้อหา ไม่ใช้ flex-basis 0% ในแนวตั้ง · เดสก์ท็อป: กินพื้นที่ที่เหลือเหมือนเดิม)
- ไม่แตะ aside (บรรทัด 143–165), แถบ trigger (168–189), drawer (192–223), `BranchSwitcher`, logic drawer/collapse และ **ไม่เปลี่ยน breakpoint `lg` (1024)** — แท็บเลตแนวตั้งใช้ drawer ต่อไป (เหมาะกับตารางแอดมินที่แน่น) แก้เฉพาะการวางซ้อน
- ทางเลือกสำรอง (ใช้เมื่อ QA ขั้น 2 พบอาการแถบ sticky ไม่ติดหรือความสูงเพี้ยนเท่านั้น): ย้ายแถบ trigger + drawer ออกนอก flex row ให้เป็น sibling แบบ block flow เหนือกล่อง `<div class="flex">` ที่มีเฉพาะ aside + เนื้อหา

### ขั้น 2 — QA ภาพทุกหน้าแอดมินบนจอเล็ก (แก้เฉพาะจุดที่พังจริง)

- เปิดที่ความกว้าง **390 (มือถือ), 768, 820 (แท็บเลตแนวตั้ง), 1023 (ใต้ lg), 1024 (ขอบ lg), 1280 (ถดถอยเดสก์ท็อป)** ด้วย DevTools device toolbar หรือ Playwright `isMobile` context
- ไล่ทุกหน้า `/admin` ตาม route ใน `src/App.tsx:332-377` (Dashboard, Orders, Products/MenuHub, Kitchen, Inventory, Purchase, Customers, Delivery, Marketing, Media-Portfolio, Notifications, Settings, POS, Reports, Tenants, Reviews, AuditLog, Errors, Billing, OCR ฯลฯ)
- เกณฑ์ต่อหน้า: เนื้อหาเต็มจอแนวตั้งอ่านได้, ไม่มี horizontal scroll ระดับหน้า (ตารางเลื่อนในกรอบ `overflow-x-auto` ของตัวเองได้), ปุ่ม/ฟอร์มกดถึงและไม่ถูกตัด, แถบ "☰ เมนู" อยู่บนสุดและ sticky ขณะเลื่อน (`main` ใน `Layout.tsx:334` เป็นตัวเลื่อน), เปิด drawer ได้ ปิดด้วย backdrop/✕/Esc/นำทางแล้วปิดเอง, ห้องแถวบนมือถือไม่มี BottomNav ลูกค้า (gate เดิมที่ `Layout.tsx:35-36` ต้องยังทำงาน)
- จับภาพ before/after เก็บเป็นหลักฐาน โดยเฉพาะ 390px และ 768px

### ขั้น 3 — แก้เฉพาะ blocker ที่ QA พบ (ถ้ามี)

- ทีละไฟล์ เล็กที่สุด เช็ก `git status` ก่อนแก้ทุกไฟล์ (§5 ข้อ 5) commit แยกประเด็น
- จุดต้องจับตาจากโค้ด (แก้เมื่อภาพ QA ฟ้องเท่านั้น ไม่แก้ล่วงหน้า): KPI 2 คอลัมน์บนจอ ~360px (`AdminDashboard.tsx:66,87`), ฟอร์ม `min-w-[260px]` (`AdminReviews.tsx:171`), ช่องค้นหา `min-w-[200px]` (`AuditLogPage.tsx:71`, `AdminKitchen.tsx:178`)

### ขั้น 4 — Regression guard กันบั๊กกลับมา

- ขยาย `src/__tests__/adminShell.test.ts`: เพิ่ม assertion โครงสร้างว่า shell ต้องมีทั้ง `flex-col` และ `lg:flex-row` และกล่องเนื้อหาต้องไม่เป็น `flex-1` แบบลอยบนมือถือ (ต้องเป็น `lg:flex-1`)
- เพิ่ม Playwright spec ใหม่วัดขนาดจริง (ไม่เช็กแค่ข้อความ): ที่ 390×844 → sidebar ซ่อน, trigger เห็น, กล่องเนื้อหากว้าง ≈ ความกว้างจอและอยู่ใต้แถบเมนู, เปิด/ปิด drawer ได้; ที่ 1280×800 → sidebar เห็น, trigger ไม่เห็น — ใช้วิธี login แอดมินแบบเดียวกับ `e2e/ct-admin-check.cjs` (ไม่ฮาร์ดโค้ด credential ใหม่)

### ขั้น 5 — ตรวจสอบและปล่อย

- รัน `npm run test`, `npm run build`, `npm run lint` ให้เขียว
- ทดสอบซ้ำบน Chrome มือถือจริง/อีมูเลเตอร์แบบ hard-refresh (ล้าง Service Worker cache ของ PWA — `src/main.tsx:24-39` ลงทะเบียน SW บน Chrome/Safari) เพื่อไม่ให้ build เก่าค้างหน้าจอจนเข้าใจว่ายังพัง
- สรุปภาพ QA + ผลเทสต์ส่งเจ้าของงาน พร้อมระบุ commit ที่แก้

## 7. ไม่ทำในรอบนี้ (Out of scope)

- เปลี่ยน breakpoint ของ AdminNav จาก `lg` (1024) หรือจัดแนวให้ตรง Header (`md` 768)
- ปรับความหนาแน่น/ดีไซน์หน้าแอดมินทุกหน้า (ทำเฉพาะ blocker จากภาพ QA ในขั้น 3)
- แก้ BottomNav ที่แสดงทุกขนาดจอรวมเดสก์ท็อป (`BottomNav.tsx:47` ไม่มีเงื่อนไขซ่อนตามขนาดจอ — เป็นประเด็นดีไซน์แยกต่างหาก)
- แก้ CSS แบบ desktop-first 2 จุด (`index.css:280-286`, `2734-2739`)

## 8. เกณฑ์ผ่าน (Acceptance)

1. บนมือถือ 390px และแท็บเลตแนวตั้ง 768/820px: ทุกหน้า `/admin` แสดงเนื้อหาเต็มจอ อ่าน/กดใช้งานได้ แถบเมนูอยู่บนสุด เปิด drawer นำทางได้
2. บน 1024px ขึ้นไป: sidebar แสดงเหมือนเดิม ใช้ collapse ได้ ไม่มีการเปลี่ยนแปลงเชิงพฤติกรรม
3. ไม่มี horizontal scroll ระดับหน้าเว็บจากเนื้อหาแอดมิน (นอกจากตารางในกรอบเลื่อนของตัวเอง)
4. เทสต์เดิมเขียว + regression guard ใหม่ (ขั้น 4) จับบั๊ก flex-row นี้ได้ถ้ากลับมาอีก
5. งานอีกแชทไม่ถูกทับ/ชน — มีหลักฐาน pre-flight `git status` ก่อนแก้แต่ละไฟล์
