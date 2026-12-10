# R193 — Printer/Sticker Consolidation: ยุบ 6 ไทร์ + วัดความกว้างพิกเซลจริง + รวมแผงตั้งค่าเครื่องพิมพ์

> Task ID แนะนำ: **R193** (R192 ถูกใช้โดย R192-Marketing ของอีกเซสชันแล้ว — ห้ามชน)
> โหมด: client-only ล้วน (ไม่มี migration / Edge Function) · คีย์ตั้งค่าเดิมทั้งหมด (`business_settings.print_settings` ผ่าน `savePrinterSettings`) · ค่าคาลิเบรตปัจจุบันของร้าน **offset=70px, faceH=670px, density=2** ต้องใช้ต่อได้ทันที ไม่ต้องตั้งใหม่

## 0. หลักฐานที่วินิจฉัยแล้ว (ห้ามเดาซ้ำ — ใช้ตัวเลขนี้เป็นฐานเทส)

ค่าจริงจากหน้าตั้งค่าเครื่องพิมพ์ (ภาพถ่ายหน้าจอ Owner 2026-12-10): `stickerOffsetYPx=70`, `stickerFaceHPx=670`

ความจุ ORDER LIST ที่คำนวณจากสูตรปัจจุบัน (`stickerPageOlCapacities*` ใน `src/lib/stickerPng.ts`) ที่ NOTICE=1 แถว:

| ไทร์ | ที่ 70/670 (เครื่องจริง) | ที่ 0/709 (ที่เทส R186–R191 ใช้ทั้งหมด) |
|---|---|---|
| normal 19px/row30 | **2 แถว** | 6 แถว |
| mid18 18px/row28 | **2 แถว** | 6 แถว |
| compact 17px/row26 | **3 แถว** | 7 แถว |
| mid18n1 / compactn1 | 2 / 3 แถว | 6 / 7 แถว |
| squeeze 15px/row22 (ไม่มี QR) | **5 แถว** | 8 แถว |

ออเดอร์ 312 จริง (NOTICE = "ขอเยอะๆ" 1 แถวจากโน้ตรายเมนู — ไม่ใช่โน้ตยาวที่เทส R191 แต่งขึ้น): จำนวนแถวเมื่อ pack = normal 6 / mid18 6 / compact 5 / squeeze 5 → **ที่ค่าจริงตก squeeze 15px แบบ deterministic** (ลายเซ็นในภาพถ่าย: `Thank You for love ♥` ใต้ [PAID] = โค้ดเฉพาะ squeeze `stickerPng.ts:265`) ส่วนที่ R190/R191 ไม่เปลี่ยนอะไรเลยเพราะเทสทุกตัวรันที่ 0/709 และ fixture NOTICE ยาวไม่มีอยู่จริง

บั๊กที่สอง (เห็นในภาพถ่าย): ข้อความขาดขอบขวาด้วย — การตัดแถวใช้ "จำนวน grapheme cluster" (30/40/60) ไม่ใช่พิกเซลจริง: แถวแรกมีที่จริง x=186→456 = **270px** แต่โควตา 40 คลัสเตอร์ที่ 15px Tahoma ≈ 320px+ → ล้นขอบดวง · ช่อง Add (ที่อยู่) เป็นบรรทัดเดียวไม่มี wrap → ขาดขอบเช่นกัน · เทสเดิมไม่เคยวัดพิกเซล (jsdom ไม่มี canvas)

## 1. เป้าหมาย (Owner อนุมัติ: ฟอนต์ใหญ่สุดก่อน)

แทนบันได 6 ไทร์ตายตัวด้วย **ตัววางแผนเดียว (single planner)** ที่ค้นหาตามลำดับนี้เสมอ:

```
for fontPx in [19, 18, 17, 16, 15]:
  for rowH in [30, 26, 22] ที่ rowH >= fontPx + 4:
    for noticeMode in [เต็ม (ตามจริง 1–2 แถว), ยุบ 1 แถว]:
      for qrMode in [มี QR (ย่อได้ถึง 55px), ตัด QR เหลือ Thank You ♥]:
        pack ด้วยความกว้างพิกเซลจริง → ถ้าส่วนท้ายพอดีในดวง (geometry จริงที่ offset/faceH ที่ส่งมา) = เลือกทันที
ไม่ผ่านเลย → แบ่งดวงที่ค่าตั้งเล็กสุด (15px/row22/ไม่มี QR) ด้วยตรรกะดวงต้น/กลาง/สุดท้ายเดิม
```

ผลลัพธ์ที่ยอมรับได้ของ 312 ที่ 70/670: ฟอนต์ > 15px บน 1 ดวง **หรือ** planner พิสูจน์ด้วยการคำนวณ geometry ในเทสว่าลำดับการค้นหาข้างบนให้ตัวเลขที่ดีที่สุดแล้ว (เทส pin ตัวเลขจริงหลังวัดครั้งแรก ห้ามเดาในเทส)

## 2. งานที่ต้องทำ (เรียงลำดับ — ทำทีละขั้นตามกฎ Atomic ใน AI_ENTRYPOINT)

### ขั้น 1 — Measured wrap (`src/lib/stickerForm.ts`)
- เพิ่ม interface `TextMeasurer { measure(text: string, fontPx: number): number }` (คืนความกว้าง px)
- `packStickerLinesPx(segs, measurer, fontPx, firstAvailPx, contAvailPx)`: ใช้แกน logic เดิมของ `packStickerLines` (ไหลต่อเนื่อง, ตัดที่ตัวคั่นใกล้ขอบสุดภายใน 12% สุดท้ายของแถว) แต่ตัดสินด้วย `measure()` แทนการนับ cluster; ความกว้างเผื่อ stroke ที่ rasterize วาดทับ (`strokeText` lineWidth ≈ size/14 → เผื่อ +2px ต่อแถว)
- Browser measurer: สร้าง canvas ctx ครั้งเดียว ตั้งฟอนต์ `` `${size}px Tahoma, sans-serif` `` แล้ว `measureText` — ใช้ในเส้นทางพิมพ์จริงเท่านั้น (เครื่องที่ rasterize = เครื่องเดียวกันกับที่วัด → ตัวเลขตรงเสมอ)
- Pure fallback measurer (tests / non-DOM): estimator ตัดสินตามคลาสอักขระแบบ conservative (พยัญชนะไทย ≈0.62×font, สระบน/ล่าง/วรรณยุกต์ ≈0, ละติน/ตัวเลข ≈0.58×font, เว้นวรรค ≈0.32×font) — เอกสารกำกับว่าเป็นค่าประมาณ ใช้เฉพาะเทสที่ inject measurer ปลอมแบบรู้ค่าพอดี
- Wrap ช่องอื่น: **NOTICE** วัดที่ 19px ในความกว้าง 270px (max 2 แถว เกินตัด `…` เดิม), **Add** วัดที่ 20px ในความกว้าง `456−90=366px` (max 2 แถว เกินตัด `…`), Attn เกิน → ตัด `…` ตามพิกเซล · เพิ่ม `addLines: string[]` ใน `StickerFormFields`
- ลบค่าคงที่ `ORDER_LIST_PER_LINE*` ทั้ง 8 ตัว (30/33/36/40/44/48/52/60) และ `NOTICE_PER_LINE` ออกจาก `stickerForm.ts`

### ขั้น 2 — Planner + geometry ชุดเดียว (`src/lib/stickerPng.ts`)
- ใหม่: `planStickerLayout(order, offsetY, faceH, measurer, at?)` คืน `StickerPlanPage[]` = `{ lines, fontPx, rowH, noticeLines[], addLines[], qrMode, continuationHeader, withBottom }` ตามลำดับค้นหา §1
- Geometry รวมศูนย์ฟังก์ชันเดียว: `olStartY(continuation)`, `bottomSpan(noticeRows, addRows)`, `maxPaidY(face, off, qrMode)` — ลบ `stickerPageOlCapacities`, `...Compact`, `...Mid18`, `...Squeeze` (4 ฟังก์ชันสูตรซ้ำ) และ `STICKER_TIER_INFO`/`StickerTier` (6 ไทร์) ทิ้ง
- `buildStickerPageOps` รับ plan page แทน `tier` enum: ฟอนต์/ช่องไฟ ORDER LIST จากแผน, NOTICE/Add จากแผน, QR ตาม `qrMode` (เดิม: ย่อ QR ลงไม่ต่ำกว่า 55px ก่อน, ตัดเฉพาะเมื่อแผนสั่ง)
- คงพฤติกรรมเดิมที่ Owner อนุมัติไว้แล้ว: แถวต่อเริ่มติด `:` ที่ x=52 (R189), ดวงต่อไร้โลโก้ `ORDER LIST ต่อ · {ท้าย}` (R187), emoji strip (R186), "(มีต่อดวงหน้า)" ดวงต้น/กลาง, ทุกดวงสูง = face เสมอ, `padToFour` เฉพาะ normal-เดิม → เปลี่ยนเป็น: ดวงที่ลงแผนขั้นแรกสุด (fontPx=19) จองขั้นต่ำ 4 แถวเหมือนเดิม
- `stickerDrawPages` = adapter เรียก planner (คง signature เดิมให้ caller เดิมใช้ต่อได้)

### ขั้น 3 — HTML ใช้แผนเดียวกัน (`src/lib/printService.ts`)
- `buildBmbStickerHtml` เรียก `planStickerLayout` ชุดเดียวกับ PNG (measurer เดียวกัน) — ลบ cascade ไทร์ของ HTML ทิ้งทั้งหมด (`HTML_OL_W_*`, การเช็ก `capsM/capsC` ไล่ขั้น, คลาส `.f.mid18/.compact/.squeeze` แบบตายตัว)
- ต่อหน้า: `font-size` แบบ inline จากตารางเดียว `HTML_FONT_PX = {19:9.5, 18:9, 17:8.5, 16:8, 15:7.5}`, `line-height = rowH/fontPx` (unitless), แถวต่อเริ่มติด `:` เหมือน PNG, NOTICE/Add ตามแผน, ไม่มี QR → `Thank You for love ♥`
- เกณฑ์ parity: PNG กับ HTML ต้องได้ fontPx/จำนวนแถว/qrMode ตรงกันทุก fixture (เทสในขั้น 5 บังคับ)

### ขั้น 4 — รวมแผงตั้งค่าเครื่องพิมพ์ (`src/pages/admin/AdminPrintSettings.tsx`)
สภาพปัจจุบันที่ซ้ำ (ยืนยันจากโค้ดบรรทัด 242–501): ช่อง offset/faceH อยู่แผง ⑤ แล้วมี **วิซาร์ด ⑥ ที่มีช่อง "ค่าทดลอง" แก้ค่าเดียวกันอีกชุด** + ปุ่ม save+print ซ้ำ 3 ปุ่ม, ข้อความ known-good ค้างที่ 80/680 (ค่าจริงตอนนี้ 70/670), ข้อความ preview เขียนว่า `472×{709+off}` ทั้งที่ขนาดจริงคือ `472×faceH`, ปุ่มทดสอบ HTML/QZ กระจาย 3 จุดโดยไม่ใช้ค่าชดเชย

โครงใหม่ 3 การ์ด:
1. **เครื่องพิมพ์ใบเสร็จ/ครัว** (ของเดิม ①+② ยุบเหลือการ์ดเดียว): ชื่ออ้างอิง, auto-print 3 สวิตช์, ทะเบียนเครื่อง (เพิ่ม/ลบ/ผูกบทบาท), ปุ่มทดสอบใบเสร็จ/ครัว 1 ชุดท้ายการ์ด (ติดป้าย "ทาง HTML — ไม่ใช้ค่าชดเชยฟีด")
2. **สติกเกอร์ Bluetooth — Niimbot B1 Pro (ทางหลัก)** (⑤+⑥ ยุบเป็นอันเดียว): สถานะ + preview PNG (แก้ caption เป็น `472×faceHpx`) + **บรรทัดแผนปัจจุบัน** จาก `planStickerLayout(sampleSticker())` โชว์ `ฟอนต์ Npx · M แถว · 1 ดวง · QR มี/ไม่มี` + ช่อง ชดเชยฟีด / หน้าดวง / ความเข้มหัวพิมพ์ (คง testid เดิม `sticker-offset-ypx`, `sticker-face-hpx`, `sticker-density`, `bt-test-print`, `bt-calibration-print`) + ปุ่ม: พิมพ์ทดสอบ / พิมพ์ใบวัดฟีด / พิมพ์ต่อเนื่อง 4 ใบ (`sticker-wiz-x4` ย้ายมา, เปลี่ยนชื่อ testid เป็น `bt-print-x4`) / รีเซ็ตค่า known-good **70/670** — **ทุกปุ่มพิมพ์: บันทึกค่าปัจจุบันลงระบบก่อนยิงพิมพ์เสมอ** (พฤติกรรม save+print ของวิซาร์ดเดิม ย้ายมาไว้ที่นี่ที่เดียว) · ลบแผงวิซาร์ด ⑥, ช่องค่าทดลอง (`sticker-wiz-value`/`sticker-wiz-offset`/`sticker-wiz-face`), ข้อความ known-good เก่า และคำอธิบายซ้ำทั้ง 3 ย่อหน้า (เหลือคำอธิบายสั้นใต้แต่ละช่องแทน)
3. **ทางสำรอง (QZ Tray / dialog)** เป็น `<details>` พับไว้: สถานะ QZ, เลือกเครื่อง, ทดสอบ QZ, ทดสอบ dialog — ป้ายชัดว่าไม่ใช้ค่าชดเชย/หน้าดวง · เนื้อ howto เดิมยุบเหลือบล็อกเดียวใต้การ์ดนี้

คง testid ที่เทส/ผู้ใช้พึ่งอยู่: `print-flow-steps` (แก้ข้อความลำดับใหม่), `auto-print-stickers`, `printer-registry`, `qz-tray-panel`, `bt-panel`, `bt-preview`, `sticker-live-values`, `print-known-good`, `print-howto`

### ขั้น 5 — Diagnostic กันตาบอดซ้ำ
- `describeStickerPlan(plan)`: ข้อความสั้น `ฟอนต์ 18px · 6 แถว · 1 ดวง · QR มี`
- `printStickerRoll` (`stickerQueue.ts`): `console.info` แผนทุกครั้งที่พิมพ์
- ปุ่มพิมพ์เองใน `AdminOrders.tsx`: toast แนบท้ายแผน (ห้ามแก้ข้อความเดิมจนเทสพัง — ต่อท้ายหลังข้อความเดิม)
- หน้า <?> ทดสอบใน AdminPrintSettings: toast ของ `btPrintWith` แนบแผนของ sample

### ขั้น 6 — เทส (เขียนใหม่เป็นชุด r192→ตั้งชื่อ r193StickerPlanner.test.ts; ปรับเทสเดิม ไม่ลบ scope)
- Geometry ที่ **ค่าจริง 70/670** และดีฟอลต์ 0/709: pin ผล planner ของ fixture ต่อไปนี้ (ค่าที่คาดหวังให้วัดจาก planner รอบแรกแล้วตรวจความถูกต้องด้วย geometry มือในคอมเมนต์เทส ก่อน pin):
  1. 312 จริง (NOTICE "ขอเยอะๆ" จาก `special_request`) → 1 ดวง, ฟอนต์ต้อง > 15px, ไม่มีแถวใดกว้างเกินพื้นที่ (วัดด้วย measurer ปลอมที่รู้ค่าพอดี)
  2. ออเดอร์สั้น 1 เมนู (ขั้นแรกสุด: 19px/row30/QR, pad 4 แถวคงเดิม)
  3. ออเดอร์ยาวเกินทุกขั้น → แบ่งดวง (ดวงต้นมี "(มีต่อดวงหน้า)", ดวงต่อหัว `ORDER LIST ต่อ · …`, ส่วนท้าย+QR/♥ เฉพาะดวงสุดท้าย)
  4. ขอบเขตพอดี: fixture ที่ลง 19px/row22/ไม่มี QR ได้ 1 ดวงพอดี (พิสูจน์ขั้นค้นหาถึง QR=false)
- Measured wrap: measurer ปลอม (ไทยตัวละ 10px, ละตินตัวละ 6px) → ทุกแถว ≤ พื้นที่ที่ให้, จุดตัดเลือกตัวคั่นใกล้ขอบสุด, Add wrap 2 แถว + `…` เมื่อเกิน, NOTICE 2 แถว + `…`
- Parity PNG↔HTML: fixture ชุดเดียวกัน → `stickerDrawPages` กับ `buildBmbStickerHtml` ได้ fontPx/แถว/qrMode ตรงกัน (อ่าน `font-size` inline ใน HTML)
- Source contracts: อัปเดต `bmbSticker.test.ts`, `stickerPng.test.ts`, `stickerQueueR31.test.ts`, `r35Contracts.test.ts`, เทสที่แตะ AdminPrintSettings — เงื่อนไขใหม่: ไม่มี `STICKER_TIER_INFO`, ไม่มี `sticker-wiz-*`, มี testid แผง BT ครบ, แถวต่อ x=52 (ค่า ops เดิม `M+36`) ยังอยู่, `renderStickerPng(sampleSticker(), off, faceH)` contract เดิมยังอยู่
- ยุบเทส R186–R191: fixture เดิม (859, 312, squeeze-boundary, seam-split) ย้ายมา pin กับ planner ใหม่ในไฟล์เดียว — ตัวเลขคาดหวังใหม่ทุกตัวมาจากการวัดจริงรอบนี้ ห้ามคัดลอกตัวเลขไทร์เก่า

### ขั้น 7 — Gates + เอกสาร (บังคับตาม AI_ENTRYPOINT §18)
- `npx tsc --noEmit --skipLibCheck` · `npm run lint` · `npx vitest run` · `npm run build` — ผ่านหมดก่อน commit (เก็บ log ใต้ `docs/*_r193*.log`)
- `docs/BMB_CHANGELOG.md`: บันทึก R193 (รวมหลักฐานภาพ 312 = squeeze ที่ 70/670 + บั๊กความกว้างคลัสเตอร์)
- `docs/BMB_WORK_QUEUE.md`: R189/R190/R191 เปลี่ยนสถานะเป็น **ถูกแทนที่โดย R193 (LIVE_TEST เดิมเป็นโมฆะด้วยหลักฐานภาพถ่าย)** + เพิ่ม R193 LIVE_TEST_PENDING
- เขียนไฟล์ด้วย Write/Edit tool เท่านั้น (UTF-8 no BOM — ห้าม PowerShell redirection)

## 3. ขอบเขตที่ห้ามแตะ / คงเดิม
- ไม่มี migration, ไม่มี Edge Function, ไม่เปลี่ยน schema หรือคีย์ `print_settings` — เครื่องอื่นที่ยังใช้ 0/709 ต้องยังพิมพ์ได้ (planner รับค่าใด ๆ ในช่วง clamp เดิม)
- ไม่แตะ: ตรรกะ warm-connect/auto-print (R187/R188), state machine `print_jobs` (R185), `stickerQueueState`/ตัวกรองค้างพิมพ์, ทะเบียนเครื่องพิมพ์/การผูกบทบาท, QZ routing (`printViaTransport` ลำดับ BT→QZ→dialog คงเดิม), ค่า density
- งานขนานของอีกเซสชัน (Marketing `AdminMarketing.tsx`, `ContentTab.tsx`, `unifiedImageGeneration.ts`, EF `image-gen`, เทส r182) — ห้ามแตะและห้าม stage ใน commit นี้ (commit แบบ pathspec เฉพาะไฟล์ R193)
- ห้ามลด scope เงียบ ๆ: ถ้าขั้นค้นหา §1 ยังให้ 312 ออกมา 15px ที่ 70/670 ให้หยุดรายงานตัวเลข geometry จริงแทนการปรับสูตรเอง

## 4. ความเสี่ยงและวิธีกัน
| ความเสี่ยง | กัน |
|---|---|
| `measureText` ให้ค่าต่างกันตาม OS/ฟอนต์ที่เครื่องแอดมิน | วัดและ rasterize ในเบราว์เซอร์เดียวกันเสมอ ผลลัพธ์ self-consistent; เทสใช้ measurer ปลอมตัดสินเชิงโครงสร้าง ไม่พึ่งฟอนต์เครื่อง |
| rowH ต่ำ (22px) กับฟอนต์ 19px ทับสระบน/ล่างไทย | floor `rowH ≥ fontPx+4` ในขั้นค้นหา + Owner ตรวจภาพจริงใน LIVE_TEST |
| HTML สเกลเพี้ยนจาก PNG | ตาราง HTML_FONT_PX ที่เดียว + เทส parity บังคับ |
| แผงตั้งค่ารวมแล้วเทสเดิมพังจาก testid หาย | รายชื่อ testid ที่คงไว้ระบุในขั้น 4 — เทสใหม่เช็กก่อนลบ |

## 5. LIVE_TEST (Owner) หลัง deploy (CF Pages ~2–3 นาที)
1. Hard-refresh (Ctrl+Shift+R) หน้าแอดมิน → กดพิมพ์สติกเกอร์ออเดอร์ 312 เอง: ต้องเห็น **ฟอนต์ใหญ่กว่าเดิมชัดเจน, ข้อความไม่ขาดขอบขวา, ที่อยู่ไม่ขาด**, toast บอกแผนตรงกับใบจริง
2. รับออเดอร์ใหม่ 1 ใบ (1 เมนู): 1 ดวง 19px มี QR ครบเหมือนเดิม · ออเดอร์ยาว (แอดออนเยอะ): ตามแผนที่ toast บอก (1 ดวงถ้าลงได้ / 2 ดวงไร้รอยต่อถ้าไม่ลง)
3. หน้าตั้งค่าเครื่องพิมพ์: เหลือ 3 การ์ด อ่านจบในจอเดียว, ค่า 70/670/2 ยังอยู่, ปุ่มพิมพ์ทดสอบใช้ค่าที่เห็นบนจอ

## 6. Rollback
Commit เดียว revert ได้ทันที (client-only) — ค่า 70/670 ในฐานข้อมูลไม่ถูกแตะโดยโค้ดไม่ว่าจะ rollback หรือไม่
