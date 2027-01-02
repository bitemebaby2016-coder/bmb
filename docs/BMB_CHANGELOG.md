# BMB — CHANGELOG (การพัฒนาแบบบันทึกทุกข้อที่ CODE_CLOSED + GATES PASS)

> **รูปแบบ:** วันที่ — หัวข้อ — สถานะ/เกต/หลักฐาน/ไฟล์/ทดสอบจริง · ห้ามเพิ่ม entry ที่ไม่ผ่าน gates · Live test สถานะแยกไว้ใน WORK_QUEUE

---

## R252 — 2027-01-02 — Messenger เช็คระยะ: ลิงก์เป็น "ปุ่ม" กดแล้วเข้าแชท Talk to Bite ตรง + Bite ชี้ปุ่มหมุดด้านล่าง + หน้าแชทเหลือป๊อบอัพเดียว + ไม่ยัดเรื่องอื่นในการตอบ

- **สถานะ:** CODE_CLOSED · GATES PASS เต็ม (lint EXIT=0 · vitest เต็ม **378 ไฟล์/4,163 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **EF `social-ai-worker` DEPLOYED = v105 ACTIVE (2027-01-02 14:07:14 UTC · `functions list` ยืนยัน · ก่อนหน้า v104)** · ไม่มี migration · LIVE_TEST_PENDING (WORK_QUEUE R252)
- **Owner live 2027-01-01 (ต่อจาก R251):** "ของ talk to bite ถูกต้องแล้ว หลังแก้ใช้ได้ แต่อินเทนท์ของแมสเสนเจอร์เวลาลูกค้าถามเช็คระยะ เราทำลิ้งเป็นปุ่มให้ลูกค้ากดแล้วก็ไดเร็กไปที่หน้าแชท Talk to Bite (ตอนนี้ต้องไปกดเข้าร้านหรือเข้าแชทอยู่) แล้ว Bite ทักทายบอกให้กดปุ่มหมุดด้านล่างได้เลย ตอนนี้ส่งไปหน้าที่มีป๊อบอัพอะไรไม่รู้เต็มไปหมด ให้มีแต่เฉพาะป๊อบอัพเตือนส่งออกอย่างเดียวพอ เพราะลูกค้าถามเฉพาะระยะทาง อย่ายัดทุกอย่างทุกลิ้งลงไปในการตอบให้ลูกค้าถ้าไม่ได้ถามเรื่องนั้นๆ"
- **ต้นเหตุที่พิสูจน์จากโค้ด:** ① ลิงก์เป็น URL ในเนื้อความ (ไม่ใช่ปุ่มที่กดได้) และมี 2 บรรทัด (ลิงก์เช็คระยะ + บรรทัดสั่งอาหาร `/shop`) ② `/talk-to-bite` เปิดที่ **landing** เสมอ (`initialPhase` default = 'landing' → ต้องกด "เข้าสู่ร้าน/เข้าแชท" เอง) ③ หน้าแชทมีของซ้อน 3 อย่าง: `PwaInstallBanner` (Chrome/Safari หลัง engage) · `PushPermissionPrompt` (ป๊อปอัปขอเปิดแจ้งเตือน) · `BiteMascot` (มาสคอตลอย = แชตซ้อนแชท) ④ DATA สั่ง "ชวนสั่งต่อผ่านลิงก์ท้ายข้อความเสมอ" → บอทเสียบเรื่องสั่งซื้อ/เมนูทุกครั้งแม้ลูกค้าถามแค่ระยะทาง
- **แก้ (worker + shared `geocodePlace.ts`):** `buildDeliveryChatUrl(site,token)` → `/talk-to-bite?s=<token>&chat=check` · `buildDeliveryFooterLink` = **บรรทัดเดียว** (ตัดบรรทัด `/shop`) · **`sendMessengerButton()`** ส่ง Messenger button template (`web_url` · title `📍 เช็คระยะทาง` · text "กดปุ่มด้านล่างเพื่อเช็คระยะทางและค่าส่งได้เลยครับ") — **เฉพาะแชทส่วนตัว** (คอมเมนต์/public reply ทำปุ่มไม่ได้ → ยังใช้ลิงก์ข้อความ) · `deliveryFooterText` = ว่างเมื่อส่งเป็นปุ่ม (ไม่ให้ลิงก์ซ้ำในเนื้อความ) · เก็บหลักฐาน `delivery_button_id` / `delivery_button_error` / `delivery_button_url` ใน `ai_guardrail_flags` · DATA "กติกาการตอบ" → "ตอบเฉพาะเรื่องที่ลูกค้าถามในรอบนี้ … ไม่ต้องยัดเรื่องเมนู/สั่งซื้อ/โปร"
- **แก้ (เว็บ):** `TalkToBitePage` อ่าน `?chat=` → `initialPhase='conversation'` (ข้าม landing) + `distanceCheck` · `TalkToBite` เพิ่ม prop `distanceCheck` + `DISTANCE_CHECK_GREETING` ("สวัสดีครับ 🍊 กดปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ด้านล่างได้เลยครับ เดี๋ยว Bite เช็คระยะทางกับค่าส่งให้ทันที") + **ไม่ auto-ยัดเมนูวันนี้** · `pwaInstall.isHiddenInstallRoute('/talk-to-bite') = true` · `Layout` เพิ่ม `isChatPage` → ซ่อน `PushPermissionPrompt` + `BiteMascot` บนหน้าแชท (เหลือ `InAppBrowserBanner` ตัวเดียว)
- **เทส:** ใหม่ `r252MessengerDistanceButton` **9 เคส** (chat url · footer บรรทัดเดียว · ปุ่ม template web_url + https เท่านั้น · เนื้อความไม่ยัดลิงก์ซ้ำ · TalkToBitePage `?chat=` · prop+tักทาย+pุ่มหมุด · ซ่อน PWA/ป๊อปอัป/มาสคอต · DATA ไม่บังคับชวนสั่งต่อ) · **supersede ตั้งใจ:** `r216`/`r222`/`r251` (footer บรรทัดเดียว ไม่มี `/shop`) · `r104` (`deliveryFooterText`) · `r210`/`r214` (มาสคอตมีเงา `!isChatPage`)
- **ไฟล์:** `supabase/functions/_shared/geocodePlace.ts` · `supabase/functions/social-ai-worker/index.ts` · `src/pages/TalkToBitePage.tsx` · `src/components/ai/TalkToBite.tsx` · `src/components/layout/Layout.tsx` · `src/lib/pwaInstall.ts` · เทส `r252*` (ใหม่) + `r104*`/`r210*`/`r214*`/`r216*`/`r222*`/`r251*`
- **deploy จริง (2027-01-02):** `supabase functions deploy social-ai-worker --project-ref ivkdfognyiwjcmrhcnwz` → exit=0 · `functions list` = **social-ai-worker | ACTIVE | VERSION 105 | 2027-01-02 14:07:14 UTC** (ก่อนหน้า v104) — หลักฐาน `dpl_r252.log` / `fnlist_r252.log` · **commit `1a35a3ce` push แล้ว · GitHub Actions CI (Test + Lint + Build) + Contract Tests = success · Cloudflare Pages = deploy success (2027-01-02 14:10–14:14 UTC)**
- **NEXT:** Owner LIVE_TEST บนไลฟ์ตาม WORK_QUEUE R252 (6 ขั้น) · รายงานผลจริงกลับมา

---

## R251 — 2026-12-31 — เช็คระยะ: ค้นหาที่อยู่ต้องอยู่ในเขตร้าน (กันระยะ 200–600 กม.) + พิกัดร้านแหล่งเดียว (kitchen_location) + Messenger ส่งไปหน้าแชท (ไม่ใช่ /check-delivery + ป๊อบอัพ)

- **สถานะ:** CODE_CLOSED · GATES PASS เต็ม (lint EXIT=0 · vitest เต็ม **377 ไฟล์/4,154 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **EF `social-ai-worker` DEPLOYED = v104 ACTIVE (2027-01-01 14:09:47 UTC · `functions list` ยืนยัน · ก่อนหน้า v101)** · ไม่มี migration · LIVE_TEST_PENDING (WORK_QUEUE R251)
- **Owner live 2026-12-31:** "ในเว็บร้านค้าตั้งอยู่ที่ไหน ทำไมแก้แล้วแก้อีก ที่โลเกชั่นร้านอยู่ที่ไหนไม่รู้ ลูกค้าเช็คทีนึง ห่างไป สองสามร้อยโลล่าสุดหกร้อยกว่าโล" + "ในเฟซ หลังจากแก้ 1.9 ที่จำค้างตอบตลอด หลังจากนั้นกลายเป็นระบบยังไม่มีพิกัด กดตามลิ้งไปเช็คเองก็เน่า มันควรส่งไปหน้าแชท Talk to Bite เลย โดยขึ้นเตือนแค่ออกไปบราวเซอร์ภายนอก" → วิเคราะห์ + เสนอแผน → Owner ตัดสิน 4 ข้อ (ร้านอยู่จันทบุรี 12.615659,102.098063 ✓ · รัศมียอมรับผลค้นหา = ครอบจันทบุรี/อย่างต่ำ 30 กม. (default 60) · พินในเธรดเกิน 5 นาที = เก่า · `kitchen_location` = แหล่งเดียว)
- **ต้นเหตุที่พิสูจน์ (ตรวจจริงกับ production):** ① **ปลายทาง:** geocode ค้นชื่อสถานที่แบบไม่จำกัดพื้นที่ — worker `viewbox … bounded=0` (แค่ bias) · เว็บ Google geocode มีแค่ `components=country:th` (fallback Nominatim ไม่มี viewbox เลย) → ยิงจริงกับจุดเดียวกับระบบ: "หมู่บ้านสวน" → **ลำปาง 687.5 กม.** · "บ้านสวน" → พัทลุง 586.9 กม. (worker viewbox) / ชลบุรี 144.6 · "วัดปากน้ำ" → สุพรรณบุรี 337.1 · "ตลาด" → นครราชสีมา 268.9 · "หมู่บ้านชลลดา" → นนทบุรี 235.8 · "ถนนสุขุมวิท" → กรุงเทพ 207.8 (ส่วน "โรงเรียนอนุบาลจันทบุรี" → 1.4 กม. ถูก) = ตัวเลข 200–300/600+ กม. ที่ Owner เห็นเป๊ะ ② **ต้นทาง:** พิกัดร้านมี 4 แหล่ง — `src/config/kitchenLocation.ts` (env ตอน build; ตรวจ production bundle = `12.615659/102.098063`) · `business_settings.kitchen_location` (= ค่าเดียวกัน อัปเดต 2026-10-24) · `public.kitchen_location()` fallback · `branches.kitchen_lat/lng` (null) — แต่ **เว็บไม่อ่าน DB เลย** และ **ไม่มีหน้าจอตั้งพิกัดร้าน** (มีแค่ JSON ดิบ; StoreFrontSettingsPage อ้างแท็บ "ห้องครัว/ตำแหน่งร้าน" ที่ไม่มีอยู่จริง) → "แก้แล้วแก้อีก" ③ **Messenger:** R244 ตีพินในเธรดเป็น stale ทั้งหมด → ไม่มีพิกัดสดทุกครั้ง → DATA สั่ง "ห้ามพูดเลข" → โมเดลเลยตอบ "ระบบยังไม่มีพิกัด" ทุกครั้ง · ลิงก์ชี้ `/check-delivery?s=` ที่มีป๊อบอัพเต็มจอบังหน้า (ทั้งที่มีแบนเนอร์กลาง "ออกสู่แอพภายนอก" อยู่แล้วทุกหน้า)
- **แก้ (worker `supabase/functions/_shared/geocodePlace.ts` + `social-ai-worker`):** `GEOCODE_ACCEPT_KM_DEFAULT=60` + `buildViewboxFromCenter()` (กรอบจากพิกัดร้าน × รัศมียอมรับ) + `buildNominatimUrl(q,{shop,acceptKm})` → `viewbox=<รอบร้าน>&bounded=1` + `isPointWithinAcceptRadius()` + `geocodePlaceTh(q,fetch,{shop,acceptKm})` → **ผลนอกเขตร้าน = null (ไม่ใช้)** · worker อ่าน `delivery_policy.geocode_accept_km` + `kitchen_location` **ก่อน** ค้นหา แล้วส่งเข้า geocode (พิกัดที่ลูกค้าส่งมาตรง ๆ/ลิงก์ Maps ยังเชื่อถือได้แม้อยู่นอกเขต = ตอบ "นอกพื้นที่" ตามจริง) · **`THREAD_PIN_FRESH_MS = 5 นาที`** — พินในเธรด ≤5 นาที = ใช้เป็นพิกัดปัจจุบันของรอบนี้ (`pointIsFreshThreadPin`) · เกิน 5 นาที = stale (DATA ห้ามพูดเลขเหมือนเดิม) · DATA ไม่มีจุดส่ง: ห้ามตอบ "ระบบยังไม่มีพิกัด" ลอย ๆ + ชวนทำต่อผ่านลิงก์แชท/พิมพ์ชื่อ/วางลิงก์ Maps · `buildDeliveryFooterLink` → **`/talk-to-bite?s=<token>`** · พรอมป์ Messenger/Draft เปลี่ยนเป็น "ลิงก์แชทท้ายข้อความ"
- **แก้ (เว็บ):** ใหม่ `src/lib/geoBounds.ts` (mirror worker: `buildViewboxFromCenter`, `buildBoundsParam` สำหรับ Google `bounds`, `isWithinAcceptRadius`) → `googleMaps.geocodeAddress(addr, key, {shop, acceptKm})` ใส่ `bounds` รอบร้าน + ตรวจระยะก่อนคืนค่า (Nominatim fallback ใส่ viewbox+bounded=1) · `TalkToBite` + `DeliveryMapPicker` ส่ง `{ shop: cfg.kitchen, acceptKm: cfg.delivery.geocodeAcceptKm }` (ค้นหานอกเขต = ข้อความ "ไม่พบในเขตพื้นที่ร้าน" ไม่ปักหมุด) · **พิกัดร้านแหล่งเดียว:** `platformConfig.kitchen` + `delivery.geocodeAcceptKm` hydrate จาก `business_settings.kitchen_location` / `delivery_policy.geocode_accept_km` (bootstrap) · ใหม่ `src/config/kitchenPoint.ts` (`getKitchenPoint()`) · เปลี่ยนผู้ใช้ทั้งหมด: `DistanceChecker` · `CheckoutPage` · `locationQuote` · `aiService` · `BiteMascot` · `FloatingCart` · `AdminPos` · `ContactPage` · `DeliveryMapPicker` · `AdminLiveMap` · **หน้าจอแอดมิน:** ใหม่ `ShopLocationPanel` (แท็บ ตั้งค่าร้าน › หน้าร้าน — กรอก lat/lng + บันทึก `kitchen_location` + hydrate ใหม่ทันที) + ช่อง `geocode-accept-km` ใน `DeliveryPolicyPanel` (ศูนย์ขนส่ง) + แก้ข้อความเท็จใน StoreFrontSettingsPage · **ถอดป๊อบอัพ R244:** ลบ `CheckDeliveryExternalPopup.tsx` + เอาออกจาก `CheckDeliveryPage` (ใช้ `InAppBrowserBanner` ตัวเดิมเป็นคำเตือนออกแอพ)
- **เทส:** ใหม่ `r251DeliveryCheckArea` **13 เคส** (กรอบค้นหา+bounded · ระยะเกิน/ในเขต worker+เว็บสูตรเดียวกัน · geocodePlaceTh นอกเขต=null · mirror viewbox เว็บ=worker · google bounds+ตรวจขอบเขต · ทุกจุดส่ง shop+acceptKm · platformConfig/bootstrap hydrate · ผู้ใช้ทั้งหมดใช้ config.kitchen · หน้าจอแอดมิน · fresh ≤5 นาที · DATA ห้าม "ระบบยังไม่มีพิกัด" · ลิงก์ /talk-to-bite + popup ถูกถอด · ไม่มีเลขระยะ/ค่าส่งตายตัว) · **supersede ตั้งใจ:** `r216CheckDelivery` (footer → talk-to-bite) · `r222FreeShippingTiers` (footer → talk-to-bite) · `r244MessengerDistanceFresh` (ป๊อบอัพถูกถอด + เลิกฝังเลข 1.9 กม. ใน DATA) · **แก้เทสค้างจากปีใหม่ 2570:** `stickerForm.test.ts` (เดิม hardcode '2569' → ใช้ปี พ.ศ. ปัจจุบัน) · `r67Contracts` (+`geocodeAcceptKm` ใน literal)
- **ไฟล์:** `supabase/functions/_shared/geocodePlace.ts` · `supabase/functions/social-ai-worker/index.ts` · `src/lib/geoBounds.ts` (ใหม่) · `src/config/kitchenPoint.ts` (ใหม่) · `src/config/kitchenLocation.ts` · `src/config/platformConfig.ts` · `src/lib/platformConfigBootstrap.ts` · `src/lib/googleMaps.ts` · `src/lib/aiService.ts` · `src/lib/locationQuote.ts` · `src/components/delivery/DistanceChecker.tsx` · `src/components/delivery/DeliveryMapPicker.tsx` · `src/components/delivery/CheckDeliveryExternalPopup.tsx` (ลบ) · `src/components/admin/ShopLocationPanel.tsx` (ใหม่) · `src/components/admin/DeliveryPolicyPanel.tsx` · `src/components/admin/AdminLiveMap.tsx` · `src/components/ai/TalkToBite.tsx` · `src/components/ai/BiteMascot.tsx` · `src/components/home/FloatingCart.tsx` · `src/pages/CheckDeliveryPage.tsx` · `src/pages/CheckoutPage.tsx` · `src/pages/ContactPage.tsx` · `src/pages/admin/AdminPos.tsx` · `src/pages/admin/StoreFrontSettingsPage.tsx` · เทส `r251*` (ใหม่) + `r216*`/`r222*`/`r244*`/`r67*`/`stickerForm*`
- **deploy จริง (2027-01-01):** `supabase functions deploy social-ai-worker --project-ref ivkdfognyiwjcmrhcnwz` → exit=0 · `functions list` = **social-ai-worker | ACTIVE | VERSION 104 | 2027-01-01 14:09:47 UTC** (ก่อนหน้า v101) — หลักฐาน `dpl_r251.log` / `fnlist_r251.log` · **commit `ac6b57ff` push แล้ว · GitHub Actions CI + Contract Tests = success · Cloudflare Pages = deploy success (2027-01-01 14:24–14:27 UTC)**
- **NEXT:** Owner LIVE_TEST บนไลฟ์ตาม WORK_QUEUE R251 (7 ขั้น) · รายงานผลจริงกลับมา

---

## R250 — 2026-12-31 — สัญญาอินพุตต่อประเภทการเจนภาพ: กฎโปสเตอร์ของงานการตลาด + รูปเมนูจริง (PNG) ใช้ถูกบทบาท (ต้นแบบ/ภาพประกอบป้าย) + เลิก MENU_LOCK ลอย

- **สถานะ:** CODE_CLOSED · GATES PASS เต็ม (lint EXIT=0 · vitest เต็ม **376 ไฟล์/4,141 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **EF `image-gen` DEPLOYED = v42 ACTIVE (2026-12-31 15:40:50 UTC · `functions list` ยืนยัน · ก่อนหน้าคือ v41)** · **GitHub Actions CI + Contract Tests = success ที่ commit `890aca3b`** · LIVE_TEST_PENDING (WORK_QUEUE R250)
- **Owner live 2026-12-31 20:25 (ทดสอบ R249 ต่อ):** "เจนโปรเสือกออกมาเป็นเมนูเหี้ยอะไรเนี่ย ตรวจสอบพร้อมและชุดข้อมูลที่ป้อนตามแต่ละประเภท … ต้องแยกตามประเภทที่จะเจนว่าจะใช้รูปเมนูเป็นต้นแบบ หรือเป็นภาพประกอบโปร หรือเอาอะไรประกอบอะไรสำหรับเจนอะไร" → วิเคราะห์ 7 ต้นเหตุจากโค้ด → เสนอแผน 3 เฟส → Owner อนุมัติทั้งหมด
- **ต้นเหตุที่พิสูจน์จากโค้ด (live fail R249):** (A1) `pickMenuAsReference` พ่นชื่อเมนูทับโจทย์หลักทุกประเภท (ImageStudioPanel:524) (A2) `menuName` รับข้อความอิสระ → ส่งเป็น "ชื่อเมนู" ทั้ง payload/พรีวิว ③ (A3) สไตล์ default 'realistic' ทุกประเภท → พรอมป์งานโปรมี "สไตล์: ภาพถ่ายสมจริง" สวนป้าย (A4) MENU_LOCK_RULE ติด system rules งานการตลาดตลอด = กฎบัญชีเมนูลอย + ดันโมเดลไปวาดอาหาร (A5) โจทย์หลักฝั่งการตลาดอ่อน (ไม่บอกว่าคือโปสเตอร์) (A6) ขั้น ② ไม่แยกบทบาทรูปเมนูตามประเภท (A7) URL ปลายทางหลุดเข้าพรอมป์
- **แก้ (client):** `SYSTEM_MARKETING_POSTER_RULE` ใหม่ (งานการตลาด = โปสเตอร์/แบนเนอร์ มีพื้นที่กราฟิก/ป้ายข้อความ ไม่ใช่ภาพอาหารจานเดียว · รูปเมนูแนบ = ภาพเด่นของป้าย) · `systemRulesForKind(kind, refMode, hasMenuAccount)` งานการตลาด = LOGO·POSTER·TEXT (+MENU_LOCK เฉพาะเมื่อมีบัญชีเมนู/รูปแนบ) · `subjectLine` ต่อแคมเปญ: โปร = "โปสเตอร์โฆษณาโปรโมชั่น" · เทศกาล = "ป้ายเทศกาล/กิจกรรม" · เว็บ = "การ์ดโฆษณาบนเว็บ" · `PURPOSE_DEFAULT_STYLE` + `resolveStyle()`: งานการตลาด = poster (งานอาหาร = realistic) + panel sync สไตล์ตามประเภท · `menuName` = ชื่อเมนูจริงเท่านั้น (`genType.kind ? … : undefined`) · จิ้มเมนูเติมโจทย์หลักเฉพาะงานอาหาร · ขั้น ② หัวข้อ/คำอธิบายแยกบทบาทรูปต่อประเภท · ถอด "ลิงก์ปลายทาง" ออกจากพรอมป์ (คงใช้จริงตอนกด "ใช้")
- **แก้ (EF `supabase/functions/image-gen`):** `MARKETING_POSTER_RULE` (mirror ทุกตัวอักษร) · system rules งานการตลาด = `${LOGO_RULE} · ${MARKETING_POSTER_RULE} · ${MARKETING_TEXT_RULE}` + MENU_LOCK เฉพาะเมื่อ `allowed_menu_names` ไม่ว่าง (EF คำนวณเองจาก payload เดิม ไม่เพิ่ม field)
- **เทส:** ใหม่ `r250PerTypeInputContract` **8 เคส** (mirror กฎโปสเตอร์ EF · systemRules งานการตลาด มี/ไม่มีบัญชี · พรีวิวส่งสถานะบัญชีตรงกัน · subjectLine ต่อแคมเปญ · default style ต่อประเภท + เลือกเองชนะ · ถอด URL · menuName เฉพาะงานอาหาร · จิ้มเมนูไม่แตะโจทย์หลัก · หัวข้อขั้น ② ต่อประเภท) · **supersede ตั้งใจ:** `r249` (กฎการตลาด + subjectLine) · `r182` (กฎการตลาด + festival + hasMenuAccount) · `r226` (MENU_LOCK ตอนมีบัญชี) · `r44` (หัวข้อ picker ต่อประเภท)
- **ไฟล์:** `src/lib/unifiedImageGeneration.ts` · `src/components/admin/ImageStudioPanel.tsx` · `supabase/functions/image-gen/index.ts` · เทส `r250*` (ใหม่) + `r249*`/`r182*`/`r226*`/`r44*`
- **deploy จริง (2026-12-31):** `supabase functions deploy image-gen --project-ref ivkdfognyiwjcmrhcnwz` → exit=0 · `functions list` = **image-gen | ACTIVE | VERSION 42 | 2026-12-31 15:40:50 UTC** (ก่อนหน้า v41) — หลักฐาน `dpl_r250.log` / `fnlist_r250.log`
- **NEXT:** Owner LIVE_TEST บนไลฟ์ตาม WORK_QUEUE R250 (6 ขั้น)

---

## R249 — 2026-12-31 — เจนภาพไม่ตรงคำสั่ง/รายละเอียด: ยุบประเภทภาพ 5 → 3 (marketing มี 3 แคมเปญ) + พรอมป์เป็นบล็อกตามความสำคัญ + EF ใช้กฎของ kind เสมอ + เลิกส่งบัญชีเมนูทั้งร้าน

- **สถานะ:** CODE_CLOSED · GATES PASS เต็ม (lint EXIT=0 · vitest เต็ม **375 ไฟล์/4,130 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **EF `image-gen` DEPLOYED = v41 ACTIVE (2026-12-31 12:52:15 UTC · `functions list` ยืนยัน · ก่อนหน้าคือ v40)** · **GitHub Actions CI + Contract Tests = success ที่ commit `dd6bfdb4`** · LIVE_TEST_PENDING (WORK_QUEUE R249)
- **Owner 2026-12-31:** "ยังสร้างภาพไม่ตรงประเด็นคำสั่งหรือรายละเอียดที่ให้ไปนะ" + "วิเคราะห์ปรับปรุงละเอียด ควบรวมที่ทำงานเหมือนกันให้เหลือแต่ประเภทที่ตรงกับเว็บไซต์ … วิเคราะห์และเสนอแผนก่อนอย่าเพิ่งโค้ด" → วิเคราะห์ 6 ต้นเหตุ → เสนอแผน 3 เฟส → Owner อนุมัติเต็มแผน
- **ต้นเหตุที่พิสูจน์จากโค้ด:** ① พรอมป์ 2 ระบบซ้อนกัน — client ส่ง `custom_prompt` ทุกครั้ง ทำให้ EF `KIND_PRESETS` / `STUDIO_SYSTEM_RULES` (Geometry Lock · #FFFFFF · 45° · 100mm) / `STYLE_MODIFIERS` / `payloadBits` (หมวดอาหาร-ภาชนะ-texture) **ไม่เคยถึงโมเดล** ② `allowedMenuNamesNow()` ไม่จิ้ม = ชื่อเมนูทั้งแคตตาล็อก → บรรทัด "บัญชีเมนูที่อนุญาต: …" ถึง 60 ชื่อในพรอมป์ → โมเดลเลือกเมนูมั่ว ③ `customPrompt.slice(0, 4000)` ตัดคำสั่งท้ายพรอมป์ (รายละเอียด/ข้อความบนภาพ/สัดส่วน) ④ `avoidText` default "ข้อความอื่นที่ไม่ได้ระบุ" ชนกับงานที่มีข้อความ ⑤ ประเภท promo/festival/web ทำงานเหมือนกันทุกอย่าง (`promoAiBannerFiles` รับทั้ง 3 · `FloatingAdTab`/`HomePage` ใช้รวม) ต่างแค่โฟลเดอร์/guard/ฟิลด์ ⑥ พรีวิว system rules ฝั่ง client ไม่ตรง EF
- **แก้ (client):** `marketingCreativeTypes` ยุบ 5 → 3 ประเภท (`food_photo` · `food_cutout` · `marketing`) + `CAMPAIGN_KINDS` 3 แคมเปญ (`promotion`/`festival`/`web` → purpose+kind เดิม, guard ผูกแคมเปญ) + `resolveMarketingTarget()` + migrate คีย์รุ่นก่อน (`food_photo:photo` → `food_photo` ฯลฯ) · `ImageStudioPanel`: การ์ด 3 ใบ + แถบ "ลักษณะแคมเปญ" 3 ปุ่ม (`mk-campaign-*`) · ฟิลด์ขั้น ③ ผูกแคมเปญ · `allowedMenuNamesNow()` = **เฉพาะที่จิ้ม (≤5)** + คำใบ้ใหม่ (ถอดคำเตือน 60 ชื่อ) · `avoidText` default แยกตามประเภท (อาหาร = คน/ตัวละคร/มาสคอต · การตลาด = ว่าง)
- **แก้ (พรอมป์):** `assembleUserPrompt()` จัดบล็อกตามลำดับความสำคัญ `PROMPT_BLOCK` ①【คำสั่งหลัก — ต้องทำตามเป๊ะ】(หัวข้อ + รายละเอียด) ②【ข้อความบนภาพ】③【ประเภทงาน/เงื่อนไข】④【ต้นแบบ/วัตถุดิบ】⑤【ฉาก/สไตล์】⑥【ข้อห้าม/เอาต์พุต】+ `capMainCommand` งบ 1,500 ตัวอักษร (ตัดท้ายพร้อมย่อ ไม่ตัดหัวข้อ) + `finalizeUserPrompt` งบรวม 6,000 (ตัด "รายละเอียดเมนู" ก่อน) · `systemRulesForKind()` ครบ 3 กฎใหม่ · `allowedMenuLine()` cap 12 ชื่อ
- **แก้ (EF `supabase/functions/image-gen`):** system rules เลือกตาม kind **เสมอ** (ไม่ผูกกับ custom_prompt) → `${STUDIO_SYSTEM_RULES} · ${singleProductRule} · ${MENU_LOCK_RULE}` / `${LOGO_RULE} · ${FOOD_PHOTO_RULE} · ${MENU_LOCK_RULE}` / `${LOGO_RULE} · ${MENU_LOCK_RULE} · ${MARKETING_TEXT_RULE}` · `STUDIO_GEOMETRY_RULE` แยกเป็นค่าของตัวเอง (mirror client) · **`autoBits`** (หมวดอาหาร/ภาชนะมาตรฐาน/เท็กซ์เจอร์) ต่อท้ายพรอมป์จริงทุกเส้น → `ข้อมูลอาหารจากระบบ (ใช้เป็นแนวทาง)` · `capPrompt(customPrompt, 8000)` ตัดที่ขอบบรรทัด (เดิม slice 4000)
- **เทส:** ใหม่ `r249ImagePromptRelevance` **10 เคส** (registry 3 ประเภท+3 แคมเปญ+guard · migrate คีย์เก่า · mirror กฎ EF ทุกตัวอักษร · systemRules ตาม kind · autoBits + capPrompt 8000 · ลำดับบล็อกพรอมป์ · งบ 1500/6000 · เลิก flooding บัญชีเมนู + cap 12 · panel) · **อัปเดตสัญญาเดิมแบบตั้งใจ (supersede):** `r246` (5→3 ประเภท/แคมเปญ/ถอดคำเตือน 60 ชื่อ/`effectiveKind = target.kind`) · `r226` (ข้อความ "ยังไม่จิ้ม — ไม่ระบุบัญชีเมนู") · `r182` (system rules ใหม่ 3 กฎ) · `r34`/`r47` (คีย์การ์ด `food_photo`/`food_cutout`)
- **ไฟล์:** `src/lib/marketingCreativeTypes.ts` · `src/lib/unifiedImageGeneration.ts` · `src/components/admin/ImageStudioPanel.tsx` · `supabase/functions/image-gen/index.ts` · เทส `r249*` (ใหม่) + `r246*`/`r226*`/`r182*`/`r34*`/`r47*`
- **deploy จริง (2026-12-31):** `supabase functions deploy image-gen --project-ref ivkdfognyiwjcmrhcnwz` → exit=0 · `functions list` = **image-gen | ACTIVE | VERSION 41 | 2026-12-31 12:52:15 UTC** (ก่อนหน้า v40) — หลักฐาน `dpl_r249.log` / `fnlist_r249.log`
- **NEXT:** Owner LIVE_TEST บนไลฟ์ตาม WORK_QUEUE R249 (6 ขั้น)

---

## R248 — 2026-12-31 — เจนภาพแนบรูปแล้วขึ้น "ERR_UNCAUGHT Maximum call stack size exceeded": base64 รูปอ้างอิงแบ่งก้อน (แก้บั๊กที่ค้างจาก R227)

- **สถานะ:** CODE_CLOSED · GATES PASS เต็ม (lint EXIT=0 · vitest เต็ม **374 ไฟล์/4,120 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **EF `image-gen` DEPLOYED = v40 ACTIVE (2026-12-31 10:39:42 UTC · `functions list` ยืนยัน · ก่อนหน้าคือ v39)** · **GitHub Actions CI + Contract Tests = success ที่ commit `1f8a8a3c`** · LIVE_TEST_PENDING (WORK_QUEUE R248)
- **Owner live 2026-12-31:** "❌ สร้างไม่สำเร็จ: ERR_UNCAUGHT Maximum call stack size exceeded" + "นี่อะไรของ Rไหน อ่าน ai entry point แล้ววิเคราะห์"
- **วิเคราะห์งานนี้ (อ่าน AI_ENTRYPOINT → ยึด Source of Truth = โค้ดก่อนเอกสาร):** ข้อความ 2 ก้อนคือ `error` + `detail` ที่ client ต่อกันเอง (`src/lib/unifiedImageGeneration.ts` — `` `${b?.error ?? ''} ${b?.detail ?? ''}`.trim() ``) · `ERR_UNCAUGHT` = รหัสของ wrap ชั้นนอกสุดของ EF (R40 · catch สุดท้ายของ `image-gen`) ⇒ **EF crash เองแล้วตอบ 500** ไม่ใช่ error ฝั่งหน้าเว็บ
- **ต้นเหตุ (บรรทัดเดียว · โค้ดที่ R227 เพิ่มเข้ามา):** `refDataUrls = refPrepared.map((r) => \`data:${r.mime};base64,${btoa(String.fromCharCode(...r.bytes))}\`)` — spread ทุกไบต์ของรูปอ้างอิงเป็น argument ของ `String.fromCharCode` · วัดจริงในรันไทม์นี้: 125,000 ไบต์ = ผ่าน · **150,000 ไบต์ = โยน `Maximum call stack size exceeded`** · รูปอ้างอิงจริงของร้าน 200KB–1.2MB (`REF_MAX_BYTES`) ⇒ เกินลิมิตเกือบทุกใบ
- **ทำไมกลายเป็น ERR_UNCAUGHT และไม่เห็น attempts:** บรรทัดนั้นอยู่นอก `try` ภายใน (try ของลูปโมเดลเริ่มทีหลัง) → หลุดไป outer catch = `ERR_UNCAUGHT` **ก่อนเรียกโมเดลตัวแรก** (attempts ว่าง) · ไม่แนบ/ไม่จิ้มรูป (`refPrepared` ว่าง) = ไม่เข้าเส้นนี้ = ไม่พัง (ตรงกับอาการจริง)
- **แก้:** เพิ่ม `bytesToBase64(bytes)` = แบ่งก้อน `0x8000` + `String.fromCharCode.apply` (แพตเทิร์นเดียวกับ `src/lib/marketingPostText.ts`) · เข้ารหัส base64 **ในวง try ต่อรูป** (รูปใบที่พัง/ใหญ่ผิดปกติถูกข้าม ไม่ลากทั้ง request ไป ERR_UNCAUGHT) · `refDataUrls = refPrepared.map((r) => r.dataUrl)` — ไม่แตะพาธ edit/chat/โมเดล/prompt/URL อื่น
- **เทส:** ใหม่ `src/__tests__/r248RefBase64Chunk.test.ts` **4 เคส** (helper แบ่งก้อน + ห้าม spread ทั้งไฟล์กลับมา · รัน helper จริงบน 300,000 ไบต์: ยืนยันว่าโค้ดเดิมโยน RangeError แต่ตัวใหม่คืน base64 ถูกต้องข้ามเส้นแบ่งก้อน · เข้ารหัสใน try ต่อใบ · สัญญา R227/R40 ไม่เสีย: `input_references`/chat path/`ERR_UNCAUGHT`/การต่อ `error + detail` ฝั่ง client) — ไม่มีเทสเดิมต้องแก้ (ไม่มีตัวใดล็อกสมการ spread เดิม)
- **ไฟล์:** `supabase/functions/image-gen/index.ts` · `src/__tests__/r248RefBase64Chunk.test.ts` (ใหม่)
- **deploy จริง (Owner 2026-12-31 "ดีพอย ef ให้ด้วย"):** `supabase functions deploy image-gen --project-ref ivkdfognyiwjcmrhcnwz` → exit=0 · `Uploading asset (image-gen): supabase/functions/image-gen/index.ts` · `Deployed Functions on project ivkdfognyiwjcmrhcnwz: image-gen` → ตรวจ `functions list` = **image-gen | ACTIVE | VERSION 40 | 2026-12-31 10:39:42 UTC** (ก่อนหน้า v39) — หลักฐาน: `dpl_r248.log` / `fnlist_r248.log`
- **NEXT:** Owner LIVE_TEST บนไลฟ์ตาม WORK_QUEUE R248 (hard-refresh → แนบ PNG โปร่งใสขนาดจริงแล้วเจน ต้องไม่ขึ้น ERR_UNCAUGHT Maximum call stack size exceeded อีก)

---

## R247 — 2026-12-29 — เก็บกวาดหน้าตาย 2 หน้า (AdminPromotions / AdminAiStudio): ย้ายความสามารถเข้าเส้นทางจริงก่อนลบ + บังคับ guard ราคาจริง R32 บนเส้นเจนข้อความโพสต์

- **สถานะ:** CODE_CLOSED · GATES PASS เต็ม (lint EXIT=0 · vitest เต็ม **373 ไฟล์/4,116 ผ่าน** · tsc EXIT=0 · build EXIT=0) · CLIENT-ONLY (ไม่มี migration/EF) · LIVE_TEST_PENDING (WORK_QUEUE R247)
- **Owner 2026-12-29 (อนุมัติงานเก็บกวาดต่อจากหมายเหตุ R246):** “งานเก็บกวาดแยก (อนุมัติทำตามกฏเลย): `AdminPromotions.tsx` / `AdminAiStudio.tsx` ยังไม่มี route แต่มีเทส `?raw` ผูกอยู่”
- **กติกาที่ใช้ (กฎ §6.2/§6.5 — ห้ามลบก่อนพิสูจน์):** ก่อนลบต้องย้าย "ความสามารถ/สัญญาที่ยังต้องมี" ไปพื้นผิวที่ใช้งานจริงก่อน ไม่ใช่ลบแล้วทิ้งสัญญา → พบ 2 อย่างที่ยังไม่ live: ① ตัวเลือกภาพ/มาสคอตแบนเนอร์โปร (เครื่อง/คลังภาพ AI/มาสคอตมาตรฐาน 4 ท่า/ล้าง/พรีวิวประกอบ) มีอยู่เฉพาะใน `AdminPromotions` (PromotionsTab มีแต่ field `banner_mascot` ไม่มี UI เลือก — และข้อความชี้ไปแท็บ “📝 สร้างเนื้อหา” ที่ถูกยุบใน R246) ② guard ราคาจริง `pricesAreReal` (กติกา R32 ของ Owner: แคปชัน AI ห้ามมีราคาที่ไม่มีในสินค้าจริง) มีอยู่เฉพาะใน `AdminAiStudio` — เส้นเจนข้อความจริง (`generateMarketingPostText`) มีแค่คำสั่งใน prompt ยังไม่มีการตรวจ
- **แก้ — ย้ายเข้า `PromotionsTab` (ใช้ทั้ง `/admin/marketing` และ `/admin/marketing-promotions`):** แผง `promo-attach-panel` = อัปโหลดภาพแบนเนอร์จากเครื่อง · เลือกจากคลังภาพ AI (`promo-banner-album`) · มาสคอตมาตรฐาน 4 ท่า (`promo-mascot-std-i` จาก `getOverrideUrl` + `loadMascotOverrides` ตอน mount) · อัปโหลดมาสคอต (`promo-mascot-file`) · เลือกมาสคอตจากคลัง (`promo-mascot-album`) · ล้าง (`promo-mascot-clear`) · พรีวิวประกอบคลาสชุดหน้าแรก (`promo-compose-preview` → `.flad-media` + `flad-mascot-composed flad-mascot-pos-0`) · คลังภาพ panel (`promo-album-panel`/`promo-album-pick-i`) — ใช้ `listAiAlbumFiles()` (delegator → `aiAlbum`) และ `uploadMediaAsset` เดิม · แก้ข้อความชี้แท็บที่ถูกยุบ (2 จุด) + คอมเมนต์หัวไฟล์ `BannersTab`/`FloatingAdTab`
- **แก้ — ย้าย guard ราคาจริงเข้าเส้นทางจริง:** `pricesAreReal()` ย้ายไป `src/lib/marketingPostText.ts` · `generateMarketingPostText` รับ `realPrices?: number[]` → ตรวจ `${title}\n${body}` ด้วย `pricesAreReal` ถ้าไม่ผ่าน = **fail-closed** `{ ok:false, reason:'price_mismatch' }` (ไม่นำข้อความ AI มาใช้) · `AdminMarketing.handleAiPostText` ส่งราคาจริงจาก `catalog` และขึ้น toast เหตุผลชัดเมื่อ `price_mismatch` (ไม่กลืนเงียบ)
- **ลบ:** `src/pages/admin/AdminPromotions.tsx` (513 บรรทัด) · `src/pages/admin/AdminAiStudio.tsx` (245 บรรทัด) — ยืนยันไม่มี route/import ใน `App.tsx` และไม่มีผู้เรียกอื่น (เหลือเฉพาะคอมเมนต์/เทส)
- **เทส:** ใหม่ `r247LegacyCleanup` **8 เคส** (ไฟล์ 2 หน้าถูกลบ + App ไม่มีอ้างถึง · PromotionsTab มีแผง/ปุ่ม/พรีวิวครบ + ไม่มีข้อความชี้แท็บที่ยุบ · `pricesAreReal` อยู่ที่ marketingPostText + `AdminMarketing` ส่ง `realPrices` และจัดการ `price_mismatch` · unit `pricesAreReal` ผ่าน/ไม่ผ่าน/ไม่มีราคาอ้างอิง · `generateMarketingPostText` จับราคาปลอม→`price_mismatch` / ราคาตรง→ok / ไม่ส่ง realPrices=พฤติกรรมเดิม) · **อัปเดตสัญญาเดิมแบบตั้งใจ:** `r61Contracts` (promoSrc → `PromotionsTab.tsx` + เพิ่มการยืนยันว่า AdminPromotions ถูกลบ) · `stickerQueueR31` (import `pricesAreReal` จาก `marketingPostText` + ชี้ว่า guard อยู่บนเส้นจริง แทน assertion ของ AdminAiStudio)
- **ไฟล์:** `src/components/admin/PromotionsTab.tsx` · `src/lib/marketingPostText.ts` · `src/pages/admin/AdminMarketing.tsx` · `src/components/admin/BannersTab.tsx` · `src/components/admin/FloatingAdTab.tsx` (คอมเมนต์) · ลบ `src/pages/admin/AdminPromotions.tsx` · `src/pages/admin/AdminAiStudio.tsx` · เทส `src/__tests__/r247LegacyCleanup.test.ts` (ใหม่) + `r61Contracts.test.ts` + `stickerQueueR31.test.ts`

---

## R246 — 2026-12-29 — ศูนย์การตลาดเดียว: ประเภทภาพ 5 แบบ (แยกโฟลเดอร์ web) · ต้นแบบเลือกเอง · ปุ่มโฆษณาลอยเขียนการ์ดจริง · วิดีโอ 2 โหมดแยกแท็บ

- **สถานะ:** CODE_CLOSED · GATES PASS เต็ม (lint EXIT=0 · vitest เต็ม **372 ไฟล์/4,107 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **EF `image-gen` v39 ACTIVE (deploy 2026-12-29 · รองรับ kind `web`)** · LIVE_TEST_PENDING (WORK_QUEUE R246)
- **Owner 2026-12-29 (คำสั่ง+อนุมัติ 4 ข้อ):** “ตรวจสอบเรื่องโหมดเจนภาพและวิดีโอทั้งหมดที่ผูกกับหมวดมาร์เก็ตติ้ง … มั่วซ้ำซ้อนกันหลายจุด เจนภาพไม่ตรงกับที่ต้องการ ประเภทภาพมั่ว … ต้องสะดวก ใช้ง่าย ไม่ซ้ำซ้อน เจนออกมาตรงตามประเภท … ควบรวมที่เหมือน … เสนอแผนก่อนอนุมัติโค้ด” → อนุมัติ **1A** (เหลือศูนย์เดียว `/admin/marketing`) · **2 ทาง 1** (ภาพเว็บ/โฆษณาลอยแยกโฟลเดอร์ `ai-generated/web/`) · **3 ซ่อม** (ปุ่มโฆษณาลอยต้องเขียนการ์ดจริง) · **4 ทาง 1** (วิดีโอมีแท็บของตัวเอง + ปิดปุ่มเมื่อไม่มี worker)
- **ต้นเหตุที่พิสูจน์จากโค้ด (audit ก่อนแก้):** ① ประเภทภาพกระจาย 3 ที่ ไม่ตรงกัน — การ์ด 5 ประเภทแต่โฟลเดอร์เก็บ 4 (`web_floating_creative → kind 'promo'`) → ภาพเว็บปนกับโปรโมต + โดน promo guard (`ERR_PROMO_DISCOUNT_REQUIRED`) **เจนไม่ได้** ② จำ `bmb:gen-purpose` แต่ไม่จำ `foodMode` → เลือก "ตัดพื้นหลัง" แล้ว F5 กลับเป็น "ภาพถ่าย" ③ ต้นแบบการเจนถูกดึงจากภาพสุดท้าย/ทั้งชุดของชุดภาพโพสต์อัตโนมัติ (รวมภาพเจนเก่าที่มีลายน้ำ) + vision สกัดวัตถุดิบยิงเองทุกครั้ง → ภาพเพี้ยน/ไม่ตรงเมนู ④ คลังภาพมีตัวโหลด 4 สำเนา (panel/ContentTab/FloatingAdTab/AdminProducts) limit 60 ตายตัว ไม่มีโหลดเพิ่ม ⑤ ปุ่ม "📌 ตั้งเป็นโฆษณาลอย" เขียน `business_settings.floating_ad_image` แต่ canonical คือ `floating_ad_config.items` → ปุ่มหลอก (หน้าร้านไม่อ่าน) ⑥ วิดีโอ 2 ระบบ (โมเดลเสียเงิน + เทมเพลต ffmpeg) ยัดท้ายแท็บ "โต & วัดผล" ปน UTM/Pixel/Meta Ads + compose ติดคิวได้แม้ worker ปิด → งานค้าง pending ⑦ แหล่งสร้างเนื้อหา/ภาพซ้ำ: `ContentTab` (ฟอร์มโพสต์+คิวอนุมัติ+ตั้งเวลา+อัลบั้มซ้ำ) และ `AdminMedia` (ไม่มี route — แผง `MediaAiMetadataPanel` เข้าไม่ถึง)
- **แก้ (client — 7 ไฟล์หลัก + ใหม่ 4):** ① ใหม่ `src/lib/marketingCreativeTypes.ts` = registry เดียวของ 5 ประเภท (`key/purpose/foodMode/kind/aspect/requiresPromoDetail/nextStep`) + `marketingTypeKeyOf` (migrate legacy `menu_product_studio`/`food_marketing_creative`) + `parseStoredMarketingType` (คีย์เดียว `bmb:gen-type` เก็บ purpose+foodMode) · `GenKind`/`KIND_PRESETS_KEYS`/`AI_ALBUM_KINDS` += `web` · `PURPOSE_TO_KIND.web_floating_creative = 'web'` ② promo guard เปลี่ยนเป็นผูกกับ **purpose** (`requiresPromoDetailFor`) — ภาพเว็บไม่โดนดัก ส่วนโปรโมชั่นยังเข้มเดิม (R146) ③ `ImageStudioPanel` อ่าน registry + เลือกด้วย `genTypeKey` + บอก "ปลายทางของภาพประเภทนี้" + เตือนเมื่อบัญชีเมนูทั้งแคตตาล็อกยาวเกิน 60 ชื่อ (EF รับ 60 แรก) ④ **ต้นแบบเลือกเอง**: `primaryRefUrl` มาจากเมนูที่จิ้ม/ไฟล์ที่อัปโหลดเอง/หรือติ๊ก "ใช้ภาพในชุดภาพเป็นต้นแบบประกอบด้วย" (ค่าเริ่มต้น **ไม่ใช้**) — vision (`useReferenceIngredients`) ผูกกับต้นแบบที่เลือกเองเท่านั้น ⑤ ใหม่ `src/lib/aiAlbum.ts` + `src/hooks/useAiAlbum.ts` (คลังภาพแหล่งเดียว: แท็บ 8 รวม web · `filterAiAlbumByTab` · offset/limit + ปุ่ม "⬇️ โหลดภาพเพิ่ม") — `bmbAdminApi_media.listAiAlbumFiles` เหลือเป็น delegator ⑥ ปุ่มโฆษณาลอย **เขียนการ์ดจริง**: `getFloatingAdConfig → เพิ่ม/ถอด item {type:'ai', id:path} → setFloatingAdConfig` (ใช้ได้กับ promo/festival/web · ป้าย "✓ อยู่บนการ์ดโฆษณาลอย") + `promoAiBannerFiles` รับ `ai-generated/web/` (ลิงก์การ์ด → /promotions เห็นภาพจริง) ⑦ ใหม่ `VideoStudioPanel` = แท็บ "🎬 วิดีโอ" 2 โหมดชัด (วิดีโอจากโมเดลเสียเงิน / ประกอบจากเทมเพลตฟรี) + ตารางงานโมเดล 10 แถว + `MarketingGrowthPanel` เหลือ UTM/Pixel + Meta Ads · `VideoTemplatePanel` ปิดปุ่มติดคิวเมื่อ `!bridgeOnline || !workerRunning` + ป้ายเตือน offline + ตาราง 10 แถว ⑧ **ศูนย์เดียว**: `AdminMarketingPromotions` ตัดแท็บ `content` + `?tab=content → /admin/marketing?tab=marketing_promotion&inner=image` + ลบ `ContentTab.tsx` (ฟอร์มโพสต์/คิวอนุมัติ/ตั้งเวลาซ้ำของ `AdminMarketing` ทั้งหมด — `createMarketingPost` ส่งตรวจครบทุกประเภทอยู่แล้ว) · `AdminMarketing` ตัด `PostForm` ซ้ำในแท็บ catalog (เหลือชุดเดียวในแท็บ 🎨 สร้างภาพ) ⑨ `MediaAiMetadataPanel` ย้ายเข้าแท็บ "🤖 แท็ก AI ของสื่อ" ของ `AdminMediaPortfolio` + ลบ `AdminMedia.tsx` ที่ไม่มี route
- **แก้ (EF `supabase/functions/image-gen`):** เพิ่ม `webPrompt` + `KIND_PRESETS.web` (ไม่งั้น request kind web ได้ 400 `ERR_INVALID_KIND`) — ไม่แตะ path/prompt เดิมของ menu/studio/promo/festival · **deploy จริง 2026-12-29** (`functions deploy image-gen --project-ref ivkdfognyiwjcmrhcnwz` → Deployed) · ตรวจ `functions list` = **image-gen v39 ACTIVE 2026-12-29 05:35:12 UTC** (ก่อนหน้า v38)
- **เทส:** ใหม่ `r246MarketingStudioConsolidation` **20 เคส** (registry 5 ประเภท+kind ตรงโฟลเดอร์ · legacy migrate · คีย์จำประเภท · guard ผูก purpose · web ไม่โดน ERR_PROMO_DISCOUNT_REQUIRED แต่ promo ยังโดน · EF มี `web: webPrompt` + parity ทุก kind · แท็บ/filter คลังรวม web · panel: registry/คีย์เดียว/ต้นแบบเลือกเอง/useAiAlbum/โหลดเพิ่ม/ปุ่มโฆษณาลอยเขียน config จริง/ไม่มีคีย์ legacy · วิดีโอ: แท็บ `video` + `VideoStudioPanel` 2 โหมด + growth ไม่มีวิดีโอ + bridge gate · ศูนย์เดียว: ไฟล์ ContentTab/AdminMedia ถูกลบ + redirect + PostForm ชุดเดียว + แท็บ AI metadata) · **อัปเดตสัญญาเดิมแบบตั้งใจ (supersede):** `r200`/`r205`/`r130`/`r141`/`r143`/`r144`/`r145` (เลิกยืนยัน "มี 2 หน้า" → ยืนยัน "แหล่งเดียว/ไฟล์สำเนาถูกลบ") · `r47`/`r34` (คีย์ประเภทภาพ → registry) · `r59` (ตัวโหลดคลัง → aiAlbum) · `aiImageStudio` (5 หมวด) · `marketingGrowth` (wp4 → VideoStudioPanel + growth ต้องไม่มีวิดีโอ) · `marketingFoundation` (AdminMedia → AdminMediaPortfolio) · อัปเดต `aiAdminGuide` (ศูนย์การตลาด/แท็บวิดีโอ)
- **ไฟล์:** ใหม่ `src/lib/marketingCreativeTypes.ts` · `src/lib/aiAlbum.ts` · `src/hooks/useAiAlbum.ts` · `src/components/admin/VideoStudioPanel.tsx` · เทส `r246*` · แก้ `src/lib/aiImageStudio.ts` · `src/lib/unifiedImageGeneration.ts` · `src/lib/bmbAdminApi_media.ts` · `src/lib/floatingAdResolver.ts` · `src/lib/aiAdminGuide.ts` · `src/components/admin/ImageStudioPanel.tsx` · `MarketingGrowthPanel.tsx` · `VideoTemplatePanel.tsx` · `src/pages/admin/AdminMarketing.tsx` · `AdminMarketingPromotions.tsx` · `AdminMediaPortfolio.tsx` · `supabase/functions/image-gen/index.ts` · ลบ `src/components/admin/ContentTab.tsx` · `src/pages/admin/AdminMedia.tsx` · อัปเดตเทส 12 ไฟล์
- **หมายเหตุ (ไม่ใช่บั๊กของงานนี้):** `AdminPromotions.tsx` / `AdminAiStudio.tsx` ยังไม่มี route (โค้ดรุ่นก่อน) แต่มีเทส `?raw` ผูกอยู่ (r61/stickerQueueR31) → ยังไม่ลบในรอบนี้ (**R247 ลบแล้วหลังย้ายความสามารถเข้าเส้นทางจริง**) · `floating_ad_image` ใน `bmbAdminApi_settings` ยังอ่านเป็น legacy migration เท่านั้น (ไม่มีการเขียนใหม่แล้ว)

---

## R245 — 2026-12-28 — ลงทะเบียนลูกค้าตั้งแต่สร้างออเดอร์ + หนังสือเบอร์ "รอประกอบพิกัดไรเดอร์" (migration 266 APPLIED)

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **371 ไฟล์/4,087 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **migration 266 APPLIED production 2026-12-28** (Management API) + `migration repair --status applied 262 263 264 265 266` (ledger ตรงครบ · marker 262–265 ตรวจก่อนซ่อม) · LIVE_TEST_PENDING (WORK_QUEUE R245)
- **Owner 2026-12-28:** “-Deploy EF `social-ai-worker` ขึ้น production ให้ด้วย” + “ไม่เห็นรายการขาย pos ออกส่งที่บ้านวันนี้ ลูกค้าเป็นคนใหม่ทั้งคู่มีเบอร์และชื่อ รอแค่ไรเดอร์ปักหมุดส่งมาประกอบอัตโนมัติ ต้องเริ่มบันทึกตั้งแต่สร้างข้อมูลแล้วรอประกอบตำแหน่งจากไรเดอร์อัตโนมัติแล้วเอามาใช้อัตโนมัติครั้งหน้สิ (ถือเป็นการลงทะเบียนให้ลูกค้าเลย อนาคตลูกค้าใช้เบอร์โทรตัวเองล็อกอินได้) และไม่เห็นมีรายการลูกค้าใหม่ใน supabase ด้วยเลย”
- **EF deploy (ทำจริง):** `supabase functions deploy social-ai-worker --project-ref ivkdfognyiwjcmrhcnwz` → exit=0 · `Deployed Functions on project … : social-ai-worker` (โค้ด R244 ขึ้น production แล้ว)
- **ต้นเหตุที่พิสูจน์จาก production (probe อ่านจริง 2026-12-28):** (1) ออเดอร์ POS ส่งบ้านวันนี้ 2 ใบ (BMB-20261228-777 อรินทร์ 0955033126 · BMB-20261228-984 แอม 0811507366) delivered แต่ `dropoff_latitude/longitude = NULL` · (2) `customers` ไม่มีแถวใหม่ใน 14 วัน (cust_2d = 0) และออเดอร์ POS ผูก `customer_id/customer_ref = dddf4b57… (ADMIN_BMB)` เพราะสร้างจากเซสชันแอดมิน — ตัวตนลูกค้าจริงอยู่ที่เบอร์/ชื่อบนออเดอร์เท่านั้น · (3) หนังสือเบอร์ (262) มี 2 แถว source pos_home แต่ lat/lng NULL · (4) `delivery_assignments` ของทั้ง 4 งาน delivered **ไม่มี POD pin/รูป** (`pod_captured_at = NULL`) — ปิดงานผ่าน admin override ไม่ใช่แอปไรเดอร์ → ไม่มีพิกัดให้ประกอบ
- **แก้ (migration 266 — reuse 262 เดิม ไม่สร้างตาราง/คอลัมน์ใหม่):** ① `register_customer_by_phone(p_phone,p_name)` = ลงทะเบียน "คน" ด้วยเบอร์ทันทีที่สร้างออเดอร์ — id `cust-<ตัวเลข 14 หลักท้ายของ E.164>` + phone `+66…` = convention เดียวกับ `phone-auto-login` (ล็อกอินด้วยเบอร์ภายหลัง → merge แถวเดิม ไม่แตก 2 แถว) · มีลูกค้าเบอร์นี้อยู่แล้ว (รูปแบบ 081-/+66/66 ใดก็ได้ ผ่าน `referral_normalize_phone`) = คนเดียวกัน ห้ามสร้างซ้ำ · เติมชื่อเฉพาะเมื่อว่าง/เป็นชื่อกลาง ② `uq_cdp_phone_pending` unique บางส่วน (phone) WHERE lat5/lng5 IS NULL = แถว "รอพิกัด" 1 แถวต่อเบอร์ (เคลียร์แถวซ้ำเดิมก่อนสร้าง index) ③ `upsert_delivery_place_core` จุดเขียนเดียว: ไม่มีพิกัด → upsert แถวรอพิกัด · มีพิกัด → (ก) พิกัดเดิมอัปเดต/นับใช้ (ข) มีแถวรอพิกัดของเบอร์ → **ประกอบพิกัดลงแถวเดิม** (ออเดอร์เดียวกันก่อน) (ค) แถวใหม่ · `use_count` ไม่บวกซ้ำเมื่อเป็นออเดอร์เดิม (`last_order_number IS NOT DISTINCT FROM v_order_no`) ④ `record_delivery_place` ลายเซ็น/auth checks เดิมเป๊ะ → เรียก core ⑤ trigger `trg_orders_book_capture` AFTER INSERT ON orders (SECURITY DEFINER · REVOKE PUBLIC/anon/authenticated · ห่อ EXCEPTION WHEN OTHERS + RAISE WARNING) = ลงทะเบียนลูกค้าทุกช่องทาง + บันทึกหนังสือเบอร์เฉพาะออเดอร์ส่งบ้าน (delivery_method ไม่ใช่ pickup) · ที่อยู่สำรอง "ชื่อ + เบอร์" (R236) ไม่เก็บเป็น address_text · source POS→`pos_home` อื่น ๆ→`customer_checkout` ⑥ backfill 14 วัน (idempotent) — เติมลูกค้า + แถวหนังสือเบอร์ของออเดอร์เดิมทั้งหมด
- **ฝั่ง client:** `SavedPlacesDropdown` — แถวที่ยังไม่มีพิกัดได้ป้าย `[จาก POS · รอพิกัดไรเดอร์]` และ label ใช้ชื่อลูกค้าที่จำไว้ก่อนป้ายกลาง (ครั้งหน้ากรอกเบอร์ = เติมชื่อ/ที่อยู่ให้อัตโนมัติอยู่แล้ว) · POS/Checkout/TalkToBite ใช้หนังสือเบอร์ชุดเดิมไม่ต้องแก้
- **ผลบน production หลัง apply (probe อ่านจริง):** `customers` 18→**22** (เพิ่ม cust-66955033126 อรินทร์ · cust-66811507366 แอม · cust-66869019413 เจนนี่ · cust-66819492642 พี่จั่น · เบอร์ +66…) · `customer_delivery_places` 2→**4** แถว ทั้งหมด pending (lat5 NULL) source pos_home · `register_customer_by_phone`/`upsert_delivery_place_core`/`uq_cdp_phone_pending`/`trg_orders_book_capture` = 1 ครบ · ledger 262–266 Remote ครบ · dry-run ในธุรกรรม ROLLBACK (migration + contract) ผ่านก่อน apply จริง
- **เทส:** ใหม่ `r245CustomerPendingPlace` **9 เคส** (marker 266 · id cust-/E.164 ตรงกับ phone-auto-login · pending 1 แถว/เบอร์+compose+use_count · fallback R236 ไม่เก็บ · backfill · contract SQL · ดรอปดาวน์ป้ายรอพิกัด/label · หลัง POD ไม่มีป้ายรอพิกัด · POS/Checkout ใช้แถวรอพิกัด) + `e2e/contracts_266_customer_pending_place.sql` (Q1–Q5 · ROLLBACK) · อัพเดตสัญญา `r243` (label ไม่มีที่อยู่ = ชื่อลูกค้าก่อนป้ายกลาง)
- **ไฟล์:** `supabase/migrations/266_customer_registry_pending_place_r245.sql` (ใหม่) · `e2e/contracts_266_customer_pending_place.sql` (ใหม่) · `src/components/delivery/SavedPlacesDropdown.tsx` · เทส `r245*` + `r243*`
- **หมายเหตุที่ยังค้าง (ไม่ใช่บั๊กของงานนี้):** ไรเดอร์/แอดมินปิด delivered 4 งานของวันนี้ผ่าน override โดยไม่มี POD pin → แถวหนังสือเบอร์ของ 2 ลูกค้านี้ยังเป็น "รอพิกัดไรเดอร์" จนกว่าจะมีงานที่ปัก POD จริงในแอปไรเดอร์ · ออเดอร์ POS ยังผูก `customer_id = ADMIN_BMB` (ตัวตนลูกค้าจริงใช้เบอร์/ชื่อ) — ถ้าจะให้ order ผูก customers ใหม่ต้องเป็นงานแยก

---

## R244 — 2026-12-28 — Messenger เช็คระยะสดใหม่ ห้ามพูดเลขเก่า + ส่งฟรี 2 ไทร์ชัด + ป๊อบอัพเช็กระยะแยกปุ่มเดียว (3A)

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **370 ไฟล์/4,078 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **CLIENT + EF `social-ai-worker` (deploy จริง 2026-12-28 exit=0)** · LIVE_TEST_PENDING (WORK_QUEUE R244)
- **ตามรายงาน Owner live 28 ธ.ค. (ภาพ Messenger):** “โลเกชั่นตรวจสอบระยะทางได้ในเว็บใช้ได้แล้ว ในแมสเสนเจอร์ยังจำข้อมูลเก่าไม่อัพเดทเลย ไม่มีกฏ 2 ไทร์ระยะแคบ และกดลิงก์แผนที่ไปเคยสั่งว่าให้ขึ้นเตือนถูกแล้วแต่คนละเตือนกัน ลิงก์ที่ไปเช็คแผนที่ควรเป็นของมันโดยเฉพาะ ขึ้นเตือนไปแอพภายนอกและมีปุ่มกดเข้าใจแล้วส่งไป Talk to bite (ต้อนรับและบอกให้กดปุ่มเช็คระยะ) เพราะว่าอินเทนมันขอสิทธิ์ไม่ได้และปัจจุบันใช้ของลิ้งซื้อของมันมั่วมาก” + อนุมัติ **3A** (ป๊อบอัพปุ่มเดียวทุกครั้ง)
- **ต้นเหตุที่พิสูจน์:** `runDeliveryCheck` ใช้พินเก่าในเธรด (`findRecentThreadMapPoint`, อายุ ≤24ชม.) เป็น `point` ปัจจุบันโดยตรง → คำนวณระยะ/ค่าส่ง 1.9 กม. เก่าซ้ำ + LLM พูดเลขเก่า/อ้างทีมงานรีเซ็ต · ลิงก์ `/check-delivery` เปิดใน FB WebView ไปเจอ `InAppBrowserBanner` ฉบับตะกร้า (“ไม่พบรายการตะกร้า”) เพราะ intent ขอ GPS ใน WebView ไม่ได้
- **แก้ (`_shared/geocodePlace.ts` + `social-ai-worker` + `CheckDeliveryPage`):** เพิ่ม `pointIsStaleThreadPin` ใน `DeliveryCheckDataExtra` — พินเก่าแยกเป็น `staleThreadPin` ไม่เข้าเส้นคำนวณ fee/distance เลย บล็อก DATA ห้ามพูดเลขระยะ/ค่าส่งเป็นปัจจุบันจากพิกัดเดิม + ห้ามอ้างรีเซ็ต + ไม่มีพิกัดสดห้ามพูดเลขเก่า 1.9 กม. · พิกัดสด (ข้อความ/geocode) ตอบระยะ+ค่าส่ง+2 ไทร์ครบเหมือนเดิม · ใหม่ `CheckDeliveryExternalPopup` เฉพาะลิงก์เช็กระยะ (แยกขาดจากป๊อบอัพตะกร้า): โชว์ทุกครั้งในแอพแชท ปุ่มเดียว “เข้าใจแล้ว — ไป Talk to Bite” (`/talk-to-bite`) พร้อมคำแนะนำกดปุ่มแชร์พิกัดในแชทต่อ · `CheckDeliveryPage` ผูกป๊อบอัพด้วย `useInAppBrowser().isFB` (ไม่จำถาวร)
- **เทส:** ใหม่ `r244MessengerDistanceFresh` **6 เคส** (stale ไม่มีบรรทัดระยะ/ค่าส่งปัจจุบัน · ไม่มีพิกัดห้ามเลขเก่า+2 ไทร์ชัด · พิกัดสดครบ · worker stale wiring · ป๊อบอัพปุ่มเดียว/testid/ไป TalkToBite/ไม่มี localStorage ปิดถาวร · แบนเนอร์ตะกร้าไม่ปนเช็กระยะ) · สัญญาเดิม r216/r228 ผ่านครบ
- **ไฟล์:** `supabase/functions/_shared/geocodePlace.ts` · `supabase/functions/social-ai-worker/index.ts` · `src/pages/CheckDeliveryPage.tsx` · `src/components/delivery/CheckDeliveryExternalPopup.tsx` (ใหม่) · เทส `r244*`

---

## R243 — 2026-12-28 — ไรเดอร์ POD จำที่อัตโนมัติ (POD เป็นหลัก) + หนังสือเบอร์รวมทุกผู้ใช้ + ดรอปดาวน์ที่จำทุกจุด

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **370 ไฟล์/4,078 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **ใช้ migration 262 เดิม ไม่มี migration ใหม่** · LIVE_TEST_PENDING (WORK_QUEUE R243)
- **ตามคำสั่ง Owner 28 ธ.ค. + อนุมัติ 2B:** “POS ไรเดอร์ออกส่งที่บ้านวงจรเดิม เปิดให้ไรเดอร์ถ่ายรูปส่งงานส่งโลเกชั่นได้ และบันทึกโลเกชั่นไว้ที่ฐานข้อมูลลูกค้าที่เคยให้ทำรวม (ซิ้งกับเบอร์โทรและชื่อเป็นหลักก่อน ทุกผู้ใช้รวมเป็นข้อมูลลูกค้าเดียว) รวมถึงตำแหน่งที่ไรเดอร์ปักให้ตอนส่งงาน บันทึกไว้ครั้งหน้าจำมาเติมอัตโนมัติ (หลายตำแหน่งต่อคนเดียวให้ใช้ดรอปดาวน์)”
- **ต้นเหตุที่พิสูจน์:** ฐานหนังสือเบอร์ (262: `customer_delivery_places` + `record_delivery_place` + trigger `trg_delivery_place_capture` จำ `pod_latitude` ก่อน `dropoff_*` เมื่อ delivered) มีอยู่แล้วและ POS อ่าน/บันทึกอยู่ — แต่ Checkout (เว็บ) ไม่เคยดึง/บันทึกหนังสือเบอร์เลย และทุกจุดแสดงที่จำแบบปุ่มชิปยาวเหยียด ไม่ใช่ดรอปดาวน์
- **แก้ (reuse 262 เดิม ไม่สร้างตาราง/RPC ใหม่):** ใหม่คอมโพเนนต์กลาง `SavedPlacesDropdown` (`toSavedPlaceOptions`: แถวเซิร์ฟเวอร์เรียงล่าสุดก่อน ป้าย `[📍 ไรเดอร์ส่งถึง]` สำหรับ `rider_pod` เป็นหลัก) — POS เปลี่ยนชิปเป็นดรอปดาวน์ (เก็บ autofill เดิม) · Checkout ดึงด้วยเบอร์บัญชี (`customer.phone` เป็นหลัก) เติมพิกัดล่าสุดอัตโนมัติเฉพาะเมื่อยังไม่มีหมุดในรอบนี้ (ไม่ทับหมุดที่ปัก/ยืนยันเอง) + เลือกผ่านดรอปดาวน์ + บันทึก `customer_checkout` หลังสร้างออเดอร์สำเร็จ (best-effort) · TalkToBite รวมหนังสือเบอร์+ที่จำเครื่องในดรอปดาวน์เดียว (ลบรายจุดของเครื่องยังอยู่) · ยังใช้วงจรไรเดอร์เดิมเป๊ะ (ถ่ายรูป POD + พิกัด → `driver_update_delivery_status` → trigger จำ)
- **เทส:** ใหม่ `r243RiderPodPlaceBook` **5 เคส** (POD ป้ายหลัก/id ไม่ชน/ไม่มีที่อยู่ไม่แต่ง · migration 262 trigger+pod · 3 จุดใช้ดรอปดาวน์ชุดเดียว · Checkout บันทึก/ไม่ทับหมุด) · อัพสัญญาเดิม `r229` (testid ย้ายลงคอมโพเนนต์กลาง) + `r228` (ตัวแปรลบที่ `pl.id`) โดยไม่ลดความเข้ม
- **ไฟล์:** `src/components/delivery/SavedPlacesDropdown.tsx` (ใหม่) · `src/pages/admin/AdminPos.tsx` · `src/pages/CheckoutPage.tsx` · `src/components/ai/TalkToBite.tsx` · เทส `r243*` + สัญญาเดิม `r229*`/`r228*`

---

## R242 — 2026-12-28 — สติกเกอร์ POS 50×30: ช่องไฟอ่านออก · ทั้งดวงห้ามตกขอบ · นับแอดออน xN · QR/Thank You ใหญ่สุดกึ่งกลาง

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **370 ไฟล์/4,078 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **CLIENT-ONLY ไม่มี migration** · LIVE_TEST_PENDING (WORK_QUEUE R242)
- **ตามคำสั่ง Owner 28 ธ.ค. + ภาพจริง (ตัวทับ/ชิดขอบ อ่านยาก QR+ขอบคุณเล็กชิดซ้าย) + อนุมัติ 1A:** “จัดระเบียบใหม่ให้ช่องไฟระหว่างบรรทัดปกติอ่านออก พิมพ์ทั้งดวงห้ามตกขอบ ให้พิมพ์จำนวนแอดออน (ตามที่บังคับตอนนี้เป็น 1 อนาคตต้องปรับตามหากมีการแก้ไขด้วย) และอัพเซลด้วย (ถ้ามี) จากขนาดฟ้อนปัจจุบันเพิ่มขนาด QR code และ thank you for love ให้ใหญ่สุดเท่าที่จะใหญ่ได้ และเอาทั้งคู่มาอยู่กึ่งกลางของบรรทัดที่มันอยู่”
- **แก้ (`stickerForm.ts` ต้นทางพิมพ์ + `stickerPos50x30.ts`):** `addonSummaryForPrint` นับตัวเลือกซ้ำข้ามกลุ่ม/อัปเซลรวมเป็นครั้งเดียวต่อท้าย `xN` เฉพาะ N>1 (1A) — ปัจจุบัน snapshot ไม่มี quantity (บังคับ 1/การเลือก) อนาคตอ่าน `quantity`/`selectionQuantities` เป็นน้ำหนักแทนโดยไม่คูณซ้ำ · โน้ตต่อกลุ่ม+special_request ว่างหลัง trim = ไม่พิมพ์อะไรเลย (เลิก `()` ว่าง) · POS: ขอบ M 10→8, ROW 26→28, บันไดสเกลเพิ่มชั้นกลาง 18/24→17/23→16/21 (planner เลือกใหญ่สุดที่ลงดวงเดียว) + `fitFontPx` ย่อฟอนต์ช่องค่าอิสระให้พอดีคอลัมน์เสมอ (วัดจริงชุดเดียวกับ planner ไม่มีขั้นต่ำล้นขอบ) · QR เพดาน 62→92 (จองขั้นต่ำสแกนได้ 55 ไว้ใน planner ตัววาดขยายตามที่เหลือ) อยู่กึ่งกลางแนวนอนผืน + SCAN/Thank You กึ่งกลางบรรทัดเดียวกันใหญ่สุดที่ลงได้ (HTML fallback 9mm กึ่งกลางเช่นกัน)
- **เทส:** ใหม่ `r242PosStickerLayout` **9 เคส** (นับซ้ำ x3/x2 · อนาคต quantity ไม่คูณซ้ำ · โน้ตว่างไม่พิมพ์/case-sensitive · planner ลงดวงเดียว · ไม่มีข้อความตกขอบบนผืนแนวตั้งตาม probe · QR/Thank You กึ่งกลาง) · อัพสัญญา `r240` (เพดาน QR POS 62→92 superseded โดย R242 โดยตั้งใจ) · วัด probe ops จริงก่อนล็อกเกณฑ์ (ผืนแนวตั้ง 354×591)
- **ไฟล์:** `src/lib/stickerForm.ts` · `src/lib/stickerPos50x30.ts` · เทส `r242*` + สัญญาเดิม `r240*`

---

## R241 — 2026-12-27 — สติกเกอร์คืนรายละเอียดแอดออน/อัปเซล+โน้ตรายเมนู ตัดเฉพาะหัวข้อกลุ่มออก (แก้ความจาก R240)

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **367 ไฟล์/4,058 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **CLIENT-ONLY ไม่มี migration** · LIVE_TEST_PENDING (WORK_QUEUE R241)
- **ตามคำสั่ง Owner 27 ธ.ค. (แก้ความจาก R240):** “ชื่อไอเท็มและจำนวนหมายถึงแอดออนและอัพเซลด้วย แค่พิมพ์รายละเอียดแอดออน อัปเซล และโน้ตรายเมนูลงสติกเกอร์ แค่ไม่ต้องพิมพ์หัวข้อ เช่น ‘น้ำจิ้มฟรีในเมนูเลือกได้’ ‘น้ำตาจันท์ขนาดทดลอง’ หัวข้อพวกนี้ไม่ต้องพิมพ์แต่พิมพ์รายละเอียดเหมือนเดิมนะ” — R240 ที่ตัดรายละเอียดแอดออน/อัปเซล+โน้ตออกจากสติกเกอร์ทั้งหมดจึงถูกแก้ความโดยงานนี้ (กติกา R240 เรื่องฟอนต์ใหญ่สุดดวงเดียว แถวราคา FEE→TOTAL→PAID และ QR เล็กคงเดิมทุกข้อ)
- **แก้ (ต้นทางเดียว `src/lib/stickerForm.ts`):** ORDER LIST กลับเป็น `ชื่อไอเท็ม xจำนวน [ตัวเลือกแอดออน/อัปเซลแบบแบน] (special_request)` — `addonSummaryForPrint` คืนเฉพาะตัวเลือกทุกตัวแบบแบนคั่น `·` ตัดชื่อกลุ่ม (`addonName/addonId`) ออกทั้งหมด โน้ตต่อกลุ่ม (note) เป็นรายละเอียดผู้สั่งจึงยังอยู่ท้ายตัวเลือกของกลุ่มนั้นในวงเล็บ · `stickerFormFields` คืน `(special_request)` โน้ตรายเมนูท้ายชื่อเหมือนเดิม (ก่อน R240) · ชื่อกลุ่มยังอยู่ครบใน order_items/customizations + ศูนย์ออเดอร์ + คิวครัว (ตัดเฉพาะบนกระดาษสติกเกอร์)
- **วัด planner จริงหลังคืนรายละเอียด (probe ลบหลังวัด):** photo (ชื่อยาว+2 กลุ่ม) = 3 บรรทัด 22px/18px ดวงเดียวมี QR · huge = 4 บรรทัด ดวงเดียวมี QR · 312 = 6 บรรทัด ดวงเดียวมี QR · ข้อความไม่มีล้นขอบผืน 472px · HTML ใบเดียว มีรายละเอียด ไม่มีหัวข้อกลุ่ม · QR Template 1 ≤64px / POS ≤62px คงเดิม — ไม่ต้องลดสเกลเพิ่ม
- **เทส:** อัปเดตสัญญา R240 ให้ตรงกติกาใหม่ — `r240StickerBigSingle` (มีตัวเลือก+โน้ต ไม่มีหัวข้อกลุ่ม) · `r151/r184/r186/r187/r188` (คืนคำคาดหวังรายละเอียด + ห้ามหัวข้อกลุ่ม) · `r191/r193/r35/stickerPng` (ตัวเลขวัดจริงใหม่: 312 = 6 บรรทัด · stub กว้างจบ Thank You · 312+NOTICE ยาวยุบ NOTICE 1 แถว · 312 ที่ 70/670 แบ่ง 2 ดวง · เคสสั้น ORDER LIST นับ 2 คอลัมน์ x186+x52) · targeted ชุดสติกเกอร์ 144/144 ก่อน gates เต็ม
- **ไฟล์:** `src/lib/stickerForm.ts` · เทส `r240*` + สัญญาเดิม `r151*`/`r184*`/`r186*`/`r187*`/`r188*`/`r191*`/`r193*`/`r35*`/`stickerPng*`

---

## R240 — 2026-12-27 — สติกเกอร์ฟอนต์ใหญ่สุดในดวงเดียว + ORDER LIST เหลือชื่อ×จำนวน + แถว FEE→TOTAL→PAID แยกบรรทัด + QR เล็กลง

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **367 ไฟล์/4,058 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **CLIENT-ONLY ไม่มี migration** · LIVE_TEST_PENDING (WORK_QUEUE R240)
- **ตามรายงาน Owner live 27 ธ.ค. (ภาพจริง BMB-20261227-300 — พิมพ์ติดแล้วแต่ตัวเล็ก/แอดออนยาวกินบรรทัด/ราคาทับกัน):** “ขอเพิ่มขนาดฟอนต์และทุกๆอย่างให้ใหญ่สุดเท่าที่จะใหญ่ได้ในสติกเกอร์ดวงเดียว รายละเอียดของหัวข้อแอดออนหรืออัพเซลไม่ต้องพิมพ์ ให้พิมพ์แต่ตัวชื่อไอเท็มกับจำนวน แล้วบรรทัดแสดงราคาทั้งหมดราคารวมทั้งหมดถูกทับไปด้วย Delivery Fee ให้เพิ่มบรรทัด Delivery Fee ขึ้นก่อนและบรรทัด Total net สรุปราคารวมก่อนบรรทัด PAID ….QR CODE ลดขนาดให้แสกนได้พอ”
- **ต้นเหตุที่พิสูจน์:** ทั้ง 2 เทมเพลต (40×60 PNG/HTML + POS 50×30) วาด `[ TOTAL NET ]` ซ้าย + `[ DELIVERY FEE ]` ชิดขวา**บรรทัดเดียวกัน** (R229) → ตัวเลขยาวชน/ทับกันตามภาพ · ORDER LIST ใส่ `[ชื่อกลุ่ม ตัวเลือก (โน้ต)]` + `special_request` ต่อท้ายชื่อเมนูทุกชิ้น (`stickerFormFields`) กินแถวจน planner ต้องลดตัว/แบ่งดวง · เทมเพลต POS ฟอนต์หลักแค่ 16–17px และ QR กินพื้นที่ใหญ่เกินจำเป็น
- **แก้ (ต้นทางเดียว `stickerForm.ts` + planner/ตัววาดทั้ง 2 เทมเพลต):** ORDER LIST เหลือ **ชื่อไอเท็ม xจำนวน** เท่านั้น (ตัด addonSummary + โน้ตรายเมนูออกจากสติกเกอร์ — ข้อมูลแอดออนยังอยู่ครบใน order_items/ศูนย์ออเดอร์/คิวครัว และ helper `addonSummaryForPrint` คง export ไว้) · แถวราคาแยกคนละบรรทัดตามลำดับที่สั่ง `[ DELIVERY FEE ]` → `[ TOTAL NET ]` → `[PAID]` (PNG/HTML ทั้ง 2 เทมเพลต + `bottomSpan ROW×5`) · ฟอนต์ขยายทุกช่อง: เทมเพลต 1 หลัก 20→**22px** (rowPx 25, brand 38, NOTICE 21) + HTML body 8.25px, เทมเพลต POS บันได **18px** (ถอย 16 เมื่อยาวจริง, body 18) — planner เลือกใหญ่สุดที่ยังลงดวงเดียว ไม่ลดสเกลกลางทาง · QR ลดเพดาน (เทมเพลต 1 ≤64px / POS ≤62px / HTML 6mm) ยัง ≥55px สแกนได้ + clamp ไม่ทับเนื้อหา/ไม่ล้นดวง (contract N-6c เดิม) · คงขอบ/ช่องไฟ ROW เดิมที่พิสูจน์บนกระดาษจริงแล้ว (ไม่ลดขอบ/ไม่ยืดช่องไฟเสี่ยงล้น)
- **เทส:** ใหม่ `r240StickerBigSingle` **11 เคส** (ORDER LIST เพียวชื่อ×จำนวน · ลงดวงเดียว 22px/18px มี QR · candidates 22/25 · FEE<TOTAL<PAID คนละแถวทั้ง PNG/HTML/หลังหมุน · QR ≤64/62 และ ≥55 · ไม่มีข้อความล้นขอบ) · อัปเดตสัญญาเดิมที่ถูก supersede: `r151/r184/r186/r187/r188` (คาดแอดออนใน ORDER LIST → ชื่อ×จำนวน), `r189/r190/r191/r193/r35/r73/stickerPng/bmbSticker` (20px/24 → 22px/25, แถวราคาแยก, NOTICE วัดจริง) · targeted ชุดสติกเกอร์ผ่านครบก่อน gates
- **ไฟล์:** `src/lib/stickerForm.ts` · `src/lib/stickerPng.ts` · `src/lib/stickerPos50x30.ts` · `src/lib/printService.ts` · เทส `r240*` + สัญญาเดิม `r151*`/`r184*`/`r186*`/`r187*`/`r188*`/`r189*`/`r190*`/`r191*`/`r193*`/`r35*`/`r73*`/`bmbSticker*`/`stickerPng*`/`r229*`

---


## R239 — 2026-12-27 — POS แยกหมวดตามหน้าร้าน + แอดออน/อัปเซลซิงก์เว็บ (supersede กติกา R230 "ไม่มี upsell")

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **366 ไฟล์/4,047 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **CLIENT-ONLY ไม่มี migration** · LIVE_TEST_PENDING (WORK_QUEUE R239)
- **ตามคำสั่ง Owner 27 ธ.ค.:** “รายการในเมนู POS ให้แยกหมวดหมู่เหมือนกับที่มีให้ถูกต้อง รวมถึงแอดออนและอัพเซลซิ้งให้ถูกต้องทั้งปัจจุบันและที่แอดมินปรับปรุงหรือเพิ่มในอนาคต”
- **ต้นเหตุที่พิสูจน์:** POS โหลดสินค้าแบบแบน (`getProductsAdmin` กริดเดียว `products.map`) ไม่โหลดหมวดเลย + `PosProduct` ทิ้งฟิลด์แค็ตตาล็อก (`category_id/sort_order/is_featured`) · แอดออนอ่านจาก `products.addons` JSON (snapshot ที่ compose เขียน — ถูกต้องอยู่แล้ว) แต่เรียง/กรองซ้ำในหน้า · อัปเซลถูกตัดออกโดยตั้งใจตั้งแต่ R230 (“POS ไม่มี upsell”) โดยที่เว็บใช้ `resolveUpsellProducts` + `upsell_config` จากแอดมินมาตลอด — แอดมินแก้หมวด/อัปเซลแล้ว POS ไม่เห็น และลำดับเมนู POS ไม่ตรงหัวข้อ /menu
- **แก้ (`src/lib/posCatalog.ts` ใหม่ pure + `AdminPos.tsx`):** หมวด = `buildHeadingGroups` ตัวเดียวกับ /menu (ลำดับ `categoryDisplayRank` → `sort_order`, หมวดปิด/อาร์ไคฟ์ไม่โชว์เป็นหัวข้อ, สินค้าเรียง `sort_order`) ผ่าน `groupPosProductsByCategory` — ต่างจุดเดียวโดยตั้งใจ: สินค้าที่หมวดปิด/อาร์ไคฟ์/ถูกลบ/ไม่มีหมวด เก็บไว้กลุ่มสำรอง “อื่นๆ” ท้ายสุด (server ยังเป็นคนตัดสินตอนสร้างออเดอร์ ห้ามซ่อนจากเครื่องคิดเงิน) · ชิปกรองหมวดใช้ชุดเดียวกับที่โชว์จริง (`posCategoryChips`) + ช่องค้นหา · แอดออน = `posActiveAddonGroups` (เปิดขายเท่านั้น + `sort_order` ชุดเดียวกับ OrderBuilderModal, แหล่งเดียวทั้งการ์ด/กล่อง/ปุ่มอัปเซล) · อัปเซล = `resolvePosUpsell` wrap `resolveUpsellProducts` ตัวเดียวกับเว็บ + `deriveOrderMode` ของสินค้าหลัก + `scheduleMap` จาก `pickNextScheduleDates` (published, ชุดเดียวกับเว็บ) — auto/manual/perProduct/disabled/maxItems ตาม `upsell_config` ที่แอดมินตั้งเป๊ะ, โหมดพรีไม่ส่ง map = ไม่แนะนำ (ปลอดภัยกว่าโชว์ผิด) · `refresh` โหลด `getCategoriesAdmin` + parse `upsell_config` จาก settings เดิม · กล่องแอดออนเพิ่มแถบ “✨ {title ที่แอดมินตั้ง}” กดเพิ่มลงบรรทัดทันที (การ์ดมีแอดออนของตัวเอง = เปิดกล่องต่อ) · รีเฟรชแค็ตตาล็อกเมื่อแท็บกลับ visible (แบบ MenuPage ฝั่งลูกค้า — แก้ในแท็บอื่นเห็นทันที) · เมนูไม่มีทั้งแอดออนและอัปเซล = พฤติกรรมเดิมเป๊ะ (จิ้มซ้ำ +1)
- **เทส:** ใหม่ `r239PosCatalogSync` **18 เคส** (ลำดับหมวดตาม rank เว็บ · กลุ่มสำรองครบทุกเคสหมวดหาย · อาร์ไคฟ์/ปิดขายไม่เข้ากลุ่ม · หมวดใหม่ dynamic · แอดออนเปิดขาย+เรียง · อัปเซลโหมดเดียวกัน/manual/disabled/perProduct ว่าง/enabled=false/พรีต้องมีวันปฏิทิน/สินค้าใหม่โผล่เอง/maxItems · source contracts ไม่ hardcode) · อัปเดตสัญญาเดิม `r230PosAddonLayout` + `r229PosHomeDeliverySticker` + `r214AiAdminGuide` (ข้อความล็อก “ไม่มี upsell/เมนูแนะนำ” ถูก supersede โดยคำสั่ง Owner รอบนี้ — สัญญาแอดออน/แถวรายการเดิมคงไว้ทั้งหมด) · targeted 118/118
- **ไฟล์:** `src/lib/posCatalog.ts` (ใหม่) · `src/pages/admin/AdminPos.tsx` · `src/lib/aiAdminGuide.ts` (คู่มือสอนเพิ่มบรรทัด R239) · เทส `r239*` + สัญญาเดิม `r230*`/`r229*`/`r214*`

---


## R238 — 2026-12-27 — กันออก 2 ดวง: เหลือทางพิมพ์กระดาษเดียว (สติกเกอร์ Bluetooth) ทุกช่องทาง POS + ศูนย์ออเดอร์

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **365 ไฟล์/4,029 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **CLIENT-ONLY ไม่มี migration** (ใช้ `print_jobs` + state machine m128/m236 เดิมเป๊ะ) · LIVE_TEST_PENDING (WORK_QUEUE R238)
- **ตามรายงาน Owner live 27 ธ.ค. (ภาพจริง BMB-20261227-300 ออกซ้ำ 15:10/15:11 เนื้อหาเดียวกัน):** “ได้แล้วแต่หลังเชื่อมแล้วพิมพ์อัตโนมัติเอง ทำไมมันออกมาสองดวง” + เลือกทางเดียว “เหลือรอบสติกเกอร์ Bluetooth อย่างเดียว” และยืนยัน “ขยายไปศูนย์ออเดอร์ด้วย”
- **ต้นเหตุที่พิสูจน์:** ใบครัวกับสติกเกอร์คือกระดาษใบเดียวกัน (R27) แต่หลังขาย/รับออเดอร์ยิงคนละระบบ — ① `runAutoPrint(kitchen_ticket)` ผ่าน `printViaTransport` พิมพ์สติกเกอร์ออกจริงแล้ว mark แค่ `sent` ② รอบสติกเกอร์ Bluetooth (`printStickerRoll`) พิมพ์ใบเดียวกันอีกครั้ง · สองแถวคนละ `job_type` (`kitchen_ticket`/`sticker` — deterministic id คนละใบ m128/236) ข้ามกันไม่ได้ และแถวครัวจบแค่ `sent` จึงไม่มีตัวกัน · ศูนย์ออเดอร์ (`acceptOrderCore`) ยิงคู่ขนานแบบเดียวกันจึงเป็นอาการเดียวกันทุกช่องทาง
- **แก้ (`printService.ts` + จุดตัดสินเดียวที่ caller):** `runAutoPrint(..., { deferKitchenToSticker })` — defer=true: ใบครัวไม่ยิงกระดาษ mark แค่ `sent` รอไว้ (failed→requested→sent ตาม state machine) · `settleDeferredKitchenJobs(ids, ok, error)` ปิดวงจรหลังสติกเกอร์จบ: สำเร็จจริง → `printed` · ล้ม → `failed` ด้วยเหตุเดียวกัน (พิมพ์ซ้ำได้จากปุ่มเดิม) · **ศูนย์ออเดอร์:** `acceptOrderCore` โหลด settings ครั้งเดียว ส่ง `stickerWillPrint` ให้ทั้งสองรอบเรียงลำดับเดียว (กันสองรอบอ่านค่าคนละชุดจน defer ผิดฝั่ง) · **POS:** คำนวณ `stickerWillPrint` ชุดเดียวแล้ว settle ในทุกกิ่ง (สำเร็จ/alreadyPrinted/ล้ม) · ปิดสวิตช์สติกเกอร์หรือเบราว์เซอร์ไม่มี Bluetooth = ไม่ defer ใบครัวพิมพ์เองตามเดิมทุกตัวอักษร · พิมพ์เอง (ปุ่มใบครัว/สติกเกอร์) **ไม่ผ่าน defer เลย** (เจตนากดเองชัดแล้ว)
- **เทส:** ใหม่ `r238PosSinglePrint` **10 เคส** (defer ไม่แตะเครื่อง/mark sent เท่านั้น · ไม่มี defer = พิมพ์จริงเดิม · failed+defer retry marks · settle สำเร็จ/ล้ม/ว่าง · source contracts POS + ศูนย์ออเดอร์ + พิมพ์เองไม่ defer) · อัปเดตสัญญาเดิม `r229PosHomeDeliverySticker` + `r231PosPrintNoCoords` + `r44UiTheater` + `stickerQueueR31` (wiring เดิมถูก supersede โดยวงจรเรียงลำดับเดียวของ R238) · targeted 49/49
- **ไฟล์:** `src/lib/printService.ts` · `src/pages/admin/AdminPos.tsx` · `src/pages/admin/AdminOrders.tsx` · เทส `r238*` + สัญญาเดิม `r229*`/`r231*`/`r44*`/`stickerQueueR31`

---


## R237 — 2026-12-27 — POS โหมดขายอัตโนมัติ (คิดโหมดจากตะกร้า) + กระดิ่งกดไม่ขึ้น (แผงโดน overflow-hidden ตัด → portal)

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **364 ไฟล์/4,019 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **CLIENT-ONLY ไม่มี migration** · LIVE_TEST_PENDING (WORK_QUEUE R237)
- **ตามสั่ง Owner live-test 27 ธ.ค. (อนุมัติแผน atomic + ล็อก 3 ตัดสินใจ):** “sameday ต้องสั่งรอบเดียวกับพรีออเดอร์ได้ · พรีออเดอร์สติกเกอร์กฎคือพิมพ์ก่อนคัทออฟเท่านั้น · โหมดทั้งหมดต้องคิดอัตโนมัติ” + “แจ้งเตือนน่ะ มันกดไม่ขึ้นโว้ยไม่ใช่กดไม่หาย” · (1) ไม่มีสินค้าไร้สิทธิ์สองโหมดในแคตตาล็อก — สินค้าไม่ใช่พรีออเดอร์ = same-day · ต้องขึ้นเตือนไปลงปฏิทินก่อน (2) กล่องพิมพ์ล่วงหน้า R234 คงไว้เป็นเจตนา โหมดจริง auto ตัดสิน (3) กระดิ่งใช้ portal
- **ต้นเหตุ POS (พิสูจน์จากโค้ด + engine จริง):** `PosProduct` ทิ้งฟิลด์โหมดที่ `select('*')` โหลดมาแล้ว (`available_same_day/available_preorder/is_preorder`) และ `handleSubmit` ส่ง `SAME_DAY` ตายตัว → preorder-only ในตะกร้าโดนเซิร์ฟเวอร์ปฏิเสธ `ERR_PRODUCT_MODE_NOT_ALLOWED` (141) ออเดอร์ไม่เกิดเลย · engine ปัจจุบัน = body 148 copy ใน 255/257/263 (pickup delegate 184): SAME_DAY = รอบวันนี้เท่านั้นไม่มีคัทออฟ (148) · PRE_ORDER = `pre_order_cutoff`(145)/`delivery_start−cutoff_hours`(143) + ต้องมีเมนูปฏิทิน published ของวันนั้น ≥1 (142) + เมนูผูกวัน/รอบตรง (menu gate 141) · สินค้าทั่วไปขี่รอบพรีออเดอร์ได้ (141)
- **แก้ POS (`src/lib/posOrderMode.ts` ใหม่ + `AdminPos.tsx`):** resolver `resolvePosCartModeWithPreference` reuse helpers เดิมเป๊ะ (`sameDayEligible/preorderEligible` · `resolveMenuBoundDate` · `mirrorPreOrderScheduleGate` · `roundBookability` 145) — preorder-only ปน → PRE_ORDER รอบ/วันที่ผูกถูกต้องก่อนคัทออฟ (same-day ขี่ร่วมบิลเดียว) · ล้วน same-day → SAME_DAY รอบวันนี้ · ไม่มีเมนูปฏิทิน = บล็อกพร้อมข้อความ “ไปลงปฏิทินและเผยแพร่เมนูที่หน้า ตารางเมนู ก่อน” + ชื่อสินค้า (ไม่ฝืนส่ง) · สินค้าไร้สิทธิ์สองโหมด/ปิดขายแล้ว = บล็อก named · ขัดวันกัน = บล็อกแยกบิล · ป้ายโหมดสด `pos-cart-mode` เหนือปุ่มขาย (บล็อก = ปุ่ม disabled + เหตุผลแดง) · กิ่งเงินสด/เปิดกะ/closeout/fingerprint/R236 fallback ไหลจากโหมดที่ resolver เลือกชุดเดียว (`isPreOrderSale`) · โหลดปฏิทิน published 85 วัน + ฟิลด์รอบครบมิติ (`scheduled_date/pre_order_cutoff/capacity`) · cutoff อ่าน `order_policy.cutoff_hours` ผ่าน `platformConfig.delivery.cutoffHours` (canonical)
- **ต้นเหตุกระดิ่ง (คนละเรื่องกับ R235):** แผง `NotificationDropdown` อยู่ใต้ wrapper `sticky + overflow-hidden` ของ Layout (กลไกยุบ header R210/R221) — ≥sm แผงเป็น `absolute` โดน clip เหนือ header ทุกธีม · มือถือธีมเข้มแผง `fixed` ก็หนีไม่ได้เพราะ `.glass-surface` มี `transform: translateZ(0)` + `backdrop-filter` (R220) = header เป็น containing block · (ธีมสว่างมือถือไม่มี transform จึงหนีรอด = อาการเป็น ๆ หาย ๆ)
- **แก้กระดิ่ง (`NotificationDropdown.tsx`):** ย้าย backdrop+panel ไป `createPortal(document.body)` เป็น `fixed` ทุกขนาดจอ (มือถือใต้ header เต็มขอบลบ 12px เดิมเป๊ะ · ≥sm ชิดขวาจอ w-80) + `data-testid notif-bell/notif-panel/notif-panel-backdrop` + `aria-expanded` — **ไม่แตะ Layout/กลไกยุบ header เลย** (R220/R221 คงเดิมทุกตัวอักษร) และไม่แตะพฤติกรรมกดอ่านของ R235
- **เทส:** ใหม่ `r237PosAutoMode` **16 เคส** (matrix เต็ม: same-day ล้วน/ผสมขี่ร่วม/ไม่มีปฏิทิน→requires_calendar/ไร้สิทธิ์/ปิดขาย/dual→SAME_DAY/ผูก round_key/เลยคัทออฟทั้ง cutoff ตรงและ cutoff_hours/ขัดวัน/ไม่มีรอบ/ว่าง/prefer ไม่override) + `r237BellPortal` **7 เคส** · อัปเดตสัญญาเดิมตามกฎ R237: `r234AdvanceTemplate` + `r210NotifDropdownFit` (superseded โดย R237 ตั้งใจ — ไม่ลดความเข้ม เปลี่ยนเป็นสัญญาใหม่) · targeted 38/38 + ชุดแตะเดิม (r235/r210LayoutScroll/r220/r221/notificationReconciliation) ผ่าน · **gates เต็ม:** lint EXIT=0 · vitest **364 ไฟล์/4,019 ผ่าน** · tsc EXIT=0 · build EXIT=0
- **ไฟล์:** `src/lib/posOrderMode.ts` (ใหม่) · `src/pages/admin/AdminPos.tsx` · `src/components/notification/NotificationDropdown.tsx` · เทส `r237*` + สัญญาเดิม `r234*`/`r210NotifDropdownFit`

---


## R236 — 2026-12-27 — POS ส่งที่บ้านไม่บังคับที่อยู่แล้ว (ทาง A: ไม่มี migration ใหม่) + สติกเกอร์อ่านค่าตกลงหน้าร้านแล้ว

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **362 ไฟล์/3,996 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **CLIENT-ONLY ไม่มี migration ใหม่** (ทาง A ที่ Owner เลือกหลังอ่าน Master Rules — ทิ้งร่าง migration 266 ชุดเดิมที่สร้างโดยไม่เช็ก ledger/Fresh Replay/Contract Test ตาม §17.6/§18) · LIVE_TEST_PENDING (WORK_QUEUE R236)
- **ตามรายงาน Owner (ภาพ POS สด 27 ธ.ค. — กดขายส่งที่บ้านแล้วเด้ง “กรุณากรอกที่อยู่สำหรับจัดส่ง” ทั้งที่พิมพ์สติกเกอร์ให้ลูกค้า)** “ปัญหา Pos ปริ้นท์สติกเกอร์ ไม่ต้องบังคับที่อยู่ไม่ใช่เหรอ” — หลังวิเคราะห์เต็มชุด Owner เคลียร์เงื่อนไข: ปักพิกัด=ระบบคิดค่าส่งหลักตามเดิม · ไม่ปัก+ไม่พิมพ์ตัวเลข=0/FREE แล้วโปร 2 ไทร์ฝั่งปักพิกัดยังทำงาน · ไม่ปัก+พิมพ์ตัวเลข=ใช้ตัวเลขที่พิมพ์ · ปักเกินเพดานสูงสุดยังบล็อกเหมือนเดิม
- **ต้นเหตุที่พิสูจน์ (ที่อยู่บังคับ 2 ชั้น + ลำดับพิมพ์ผิด 1 จุด):** ① หน้า POS (`AdminPos.tsx` เดิม) บล็อกที่อยู่ว่างตั้งแต่ `handleSubmit` + placeholder มี `*` → ออเดอร์ไม่เกิด = ไม่มีอะไรให้พิมพ์ (R231 ปลดเฉพาะพิกัด/ค่าส่งแต่หลงเหลือด่านนี้ไว้) ② trigger `validate_pre_order_delivery` (m037) บังคับ `dropoff_detail` ไม่ว่างสำหรับ `PRE_ORDER` ทุกช่องทาง → พิมพ์ล่วงหน้าที่อยู่ว่างโดนเซิร์ฟเวอร์ปฏิเสธเสมอ ③ หลังขาย: เซ็ตค่าตกลงหน้าร้าน (m264) **หลัง**โหลดแถวแล้วพิมพ์สติกเกอร์จากแถวเก่านั้นทันที → พิมพ์ตัวเลขตกลงเองแล้วสติกเกอร์ยังโชว์ค่าส่ง 0 ทั้งที่บิลจริงถูกต้อง
- **แก้หน้าจอ (`AdminPos.tsx`):** ถอดด่านที่อยู่บรรทัดเดียว (เหลือด่านส่งที่บ้านแค่เบอร์ 9+ หลัก + ปักแล้วเกินเพดาน `pickup_only`) + placeholder เอา `*` ออกเป็น “(ไม่บังคับที่ POS — ปักพิกัดหรือพิมพ์เท่าที่รู้)” — ที่อยู่ว่างส่งเข้า Order Hub ผ่าน fallback `ชื่อ + เบอร์` (`effectiveHomeAddress`) ให้ผ่าน trigger เดิม m037 โดยไม่แตะ DB/RLS เลย และ **ไม่บันทึก fallback เป็นสถานที่จำ** ลงหนังสือเบอร์ (`usedAddressFallback` กันไว้)
- **แก้ลำดับพิมพ์:** บันทึกค่าตกลงก่อนพิมพ์เสมอ แล้ว **refetch แถว** (`printRow`) ก่อน `buildPrintOrderData`/`resolveStickerShift` — สติกเกอร์โชว์ค่าตกลงตรงบิลจริงแล้วทั้งพิมพ์ใส่และไม่พิมพ์ (=0)
- **เกณฑ์ค่าส่งไม่ถอย:** ปักพิกัดยังคิดจาก `compute_delivery_fee` (m261: โซน + โปรส่งฟรี 2 ไทร์ · เกินเพดานสูงสุดยัง `ERR_BEYOND_SERVICE_AREA`/บล็อก) · ไม่ปัก+ไม่พิมพ์=0 (m263 เดิม) · ไม่ปัก+พิมพ์=ตัวเลขนั้นลงบิล (m264 เดิม) · เว็บลูกค้ายังบังคับที่อยู่พรีออเดอร์เหมือนเดิม (trigger m037 ไม่ถูกแก้)
- **คู่มือไบ๊ (R214):** อัปเดตเส้น R231 เป็นกฎ R236 (ที่อยู่ไม่บังคับที่ POS) — gating เดิมไม่แตะ
- **เทส:** ใหม่ `r236PosNoAddressFee.test.ts` **12 เคส** (ไม่มีด่านหน้าจอ/placeholder/ด่านเหลือคือเบอร์+เพดาน · fallback ไม่ลงหนังสือเบอร์ · ฐานข้อมูลไม่ถูกแตะ trigger m037/m261/m263/m264 ยังอยู่เป๊ะ · ลำดับ refetch ก่อนพิมพ์) · อัปเดตสัญญาเดิมตามกฎ R236: `r229` (`effectiveHomeAddress`) · `r230`+`r231` (`printRow` แทน `confirmedRow`) · `r214` (หัวข้อคู่มือ R236) — ไม่ลดความเข้ม เปลี่ยนเป็นกฎ R236 · targeted รอบแรกผ่าน 5 ไฟล์/58 เคส
- **ไฟล์:** `src/pages/admin/AdminPos.tsx` · `src/lib/aiAdminGuide.ts` · เทส `r236*` + สัญญาเดิม `r229*`/`r230*`/`r231*`/`r214*`

---

## R235 — 2026-12-27 — แก้ตัวเลขแจ้งเตือนบนกระดิ่งค้างไม่หาย (กดอ่านแล้วบันทึกไม่ถึงเซิร์ฟเวอร์)

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **361 ไฟล์/3,984 ผ่าน** · tsc EXIT=0 · build EXIT=0) · CLIENT + MIGRATION 265 (**ยังไม่ apply — Owner apply เอง**) · LIVE_TEST_PENDING (WORK_QUEUE R235)
- **ตามรายงาน Owner (ภาพ /admin/orders 27 ธ.ค. — กระดิ่งมี badge 7 ค้าง ทั้งที่ตัวกรอง "ค้างพิมพ์สติกเกอร์ = 0" และไม่มีงานค้างอะไรในหน้านี้):** “ทำไมแจ้งเตือนมีปัญหาวะ” — ตัวเลข 7 คือจำนวนแถวในตาราง `notifications` ที่ `is_read=false` (คนละระบบกับคิวพิมพ์สติกเกอร์) แต่กดอ่านแล้วมันไม่หาย
- **ต้นเหตุที่พิสูจน์จากโค้ด+RLS (3 ชั้นซ้อน):** ① ตาราง `notifications` มี RLS แค่อ่านของตัวเอง (`notifications_own_read` — m021) ส่วน UPDATE ผ่านได้เฉพาะ `notifications_admin` ซึ่งผูก `is_admin()` = `admin|owner` เท่านั้น (m146) → ลูกค้า/ไรเดอร์/บทบาทเฉพาะทาง (kitchen/pos/support/…) กดอ่าน = PostgREST กรองเงียบ **0 แถวโดยไม่คืน error** ② client เดิม (`notificationService`) เช็กแค่ `error` จึงตีว่า "สำเร็จ" (false PASS) → badge หายชั่วคราวในเครื่อง แล้วรอบโพลล์ 20 วิ (`NotificationDropdown`) ดึง `is_read=false` จากเซิร์ฟเวอร์กลับมา ตัวเลขเด้งคืน 7 เหมือนเดิมทุกครั้ง ③ แถวเฉพาะเครื่องจาก `triggerEvent`/`addNotification` สร้าง id ขึ้นต้น `notif-` ชนกับแถวจริงจาก trigger m161 และถูกนับปนใน badge เดียวกัน + หน้าแจ้งเตือนกลาง (`/notifications`) กดรายการแล้วเด้งหน้าอย่างเดียว **ไม่เคยบันทึกอ่าน** เลย
- **แก้ที่ปลายทางเดียว (migration 265):** RPC `mark_notifications_read(p_ids)` — SECURITY DEFINER + `SET search_path` · ไม่ล็อกอิน = `ERR_NOT_AUTHENTICATED` · แก้ได้เฉพาะแถวของตัวเอง (`user_id=uid` หรือ `customer_id` = แถว customers ของ uid) หรือแถวงานภายใน (`customer_id/user_id` เป็น NULL — แถวแจ้งทีมจาก send_order_message) สำหรับทีมงาน 11 บทบาท admin-capable · `is_admin()` (admin\|owner) แก้ได้ทุกแถวตาม policy เดิม · คืน `{ ok, updated }` = จำนวนแถวที่แก้จริง (`GET DIAGNOSTICS ROW_COUNT`) แก้เฉพาะ `is_read=false` (idempotent) · cap ids 200 · REVOKE anon/PUBLIC + GRANT authenticated · ไม่แตะ RLS/policy เดิม ไม่แก้ trigger สร้างแถวใด ๆ
- **แก้ client ให้เลิกเชื่อ false PASS:** `notificationService` ใช้ RPC 265 ทั้งรายใบและทั้งหมด — สำเร็จต้องมี `updated` เป็นตัวเลขจริง (error/updated หาย = false) · แถวเฉพาะเครื่องแท็กชัด `__local:` (store ติดให้ `triggerEvent`+`addNotification` — แถวจริง `notif-*` จาก m161 ไม่ถูกเหมารวม) เคลียร์ในเครื่องโดยไม่ยิงเซิร์ฟเวอร์ · `markAllAsReadServer` เคลียร์ badge (รวมแถวเฉพาะเครื่อง) เฉพาะเมื่อ RPC สำเร็จจริงเท่านั้น · หน้า `/notifications` บันทึกอ่านจริงผ่าน RPC เดียวกันทั้งกดรายใบและปุ่มใหม่ “อ่านทั้งหมดแล้ว ✓” (`notif-center-mark-all`) พร้อมซิงก์ badge กระดิ่งผ่าน store
- **เทส:** ใหม่ `r235NotificationMarkRead.test.ts` **19 เคส** (service ผ่าน RPC/เช็ก updated/แถว __local ไม่ยิงเซิร์ฟเวอร์ · migration 265 สิทธิ์ 3 ชั้น+updated จริง+cap+GRANT · store แยกแถวเครื่อง/badge · หน้าแจ้งเตือนกลางบันทึกจริง) · อัปเดตสัญญาเดิม `notificationReconciliation` (mock คืน `{ok,updated}` ตามสัญญา R235 — ไม่ลดความเข้ม) — targeted รอบแรกผ่าน 3 ไฟล์/48 เคส
- **ไฟล์:** `supabase/migrations/265_notification_mark_read_r235.sql` · `src/lib/notificationService.ts` · `src/store/notificationStore.ts` · `src/pages/NotificationCenterPage.tsx` · เทส `r235*` + `notificationReconciliation`

---

## R234 — 2026-12-26 — POS พิมพ์ล่วงหน้านอกเวลา (PRE_ORDER) + เลือกเทมเพลตหลังซิงก์เครื่องพิมพ์แบบค้างค่า

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **360 ไฟล์/3,965 ผ่าน** · tsc EXIT=0 · build EXIT=0) · CLIENT-ONLY ไม่มี migration ใหม่ · LIVE_TEST_PENDING (WORK_QUEUE R234)
- **ตามสั่ง Owner (อนุมัติเต็มชุด):** “ลองแล้วมันพิมพ์ไม่ได้ นอกเวลาทำการของ POS แบบที่เราจะพิมพ์สติกเกอร์ให้ลูกค้ามันเป็นการพิมพ์ล่วงหน้านอกเวลาอยู่แล้ว” + “เทมเพลตที่ทำเป็นชุดสองนะ แบบแรกพิมพ์โหมดที่ไม่ใช่ POS ทั้งคู่เลือกอัตโนมัตินะ แอดมินเปลี่ยนกระดาษเฉย ๆ และให้เลือกตอนพิมพ์หลังจากซิงก์ปริ้นเตอร์แล้วว่าจะใช้เทมเพลตไหนพิมพ์ เลือกแล้วให้ค้างค่าไว้จนเปลี่ยนเอง”
- **ต้นเหตุที่พิสูจน์จากโค้ด:** POS เดิมโหลดเฉพาะรอบวันนี้ (`scheduled_date=today` + active) และส่ง `order_mode='SAME_DAY'` เสมอ → นอกเวลาตามนาฬิกา/หมดรอบวันนี้ = ไม่มีรอบให้เลือกหรือเซิร์ฟเวอร์ปฏิเสธ (ERR_ROUND_*) พิมพ์สติกเกอร์ล่วงหน้าไม่ได้เลย ทั้งที่เจตนาคือพิมพ์ก่อนล่วงหน้าให้ลูกค้า · ส่วนเทมเพลตเดิมถูกบังคับตายตัวจากช่องทางออเดอร์ (`isPosStickerOrder`) ทุกเส้นทาง ไม่มีที่ให้แอดมินเลือกหลังซิงก์เครื่องพิมพ์
- **พิมพ์ล่วงหน้า (`AdminPos.tsx`):** โหลดรอบล่วงหน้า active ตั้งแต่ ≥ วันนี้ (ขอบ 14 วัน) + กล่อง “พิมพ์ล่วงหน้า”/เลือกรอบวันถัดไป + ป้ายบอกนอกเวลาชัด · เลือกรอบวันอื่น = ส่ง PRE_ORDER + scheduled_date ของรอบนั้นเข้า Order Hub เดิม (เซิร์ฟเวอร์ตรวจ cutoff/รอบวันเองเหมือนเว็บ) → ยืนยัน+พิมพ์ใบครัว/สติกเกอร์ทันทีด้วยวงจร R231/R232 เดิม · **ไม่บังคับเปิดกะและไม่ปิดขายเงินสดที่ POS ในโหมดล่วงหน้า** (เก็บเงินตอนส่งมอบ — ขายวันนี้เดิมปิดทันทีเหมือนเดิม) · **สวิตช์ Master ปิดร้านยังบล็อกทุกอย่างเหมือนเดิม** (ปุ่มขาย disabled + ป้ายชัด) — นาฬิกาอย่างเดียวไม่บล็อกโหมดล่วงหน้าแล้ว
- **เลือกเทมเพลตค้างค่า (`printService.ts` + `stickerQueue.ts` + `AdminPrintSettings.tsx`):** ค่าใหม่ `stickerTemplateMode` ใน print_settings (บันทึกถาวร บันทึกแล้วค้างจนเปลี่ยนเอง): `auto` = ตามช่องทางเดิม (POS→แบบ 2 · อื่น ๆ→แบบ 1 พฤติกรรมเดิมเป๊ะ) · `bmb` = บังคับแบบ 1 (40×60) ทุกออเดอร์ · `pos` = บังคับแบบ 2 (50×30) ทุกออเดอร์ — ตัวตัดสินเดียว `resolveStickerTemplate` ใช้ทุกเส้นทาง (บลูทูธ/QZ/HTML/คิวสติกเกอร์/พิมพ์เองศูนย์ออเดอร์/POS) · หน้าตั้งค่าเครื่องพิมพ์มีตัวเลือก 3 ค่า + ป้ายสด “ตอนนี้พิมพ์ด้วย…” (ตัวอย่างเว็บ/POS) ให้เปลี่ยนม้วนกระดาษเฉย ๆ ได้โดยไม่แก้โค้ด · ปุ่มทดสอบบลูทูธเคารพค่านี้ (แบบ 2 render ภาพหมุนจริง 591×354)
- **พิมพ์เองที่ POS (`AdminPos.tsx`):** ใบเสร็จ/ใบครัวเปลี่ยนไปใช้ `printOrderTicket` เดิมของศูนย์ออเดอร์ (เคารพเทมเพลตค้างค่า + transport) และเพิ่มปุ่ม **“พิมพ์สติกเกอร์ซ้ำ”** ผ่านบลูทูธจริง (`begin/finish` + `printStickerRoll`) แทนหน้าต่างพิมพ์ HTML ลอย ๆ — พิมพ์ซ้ำออเดอร์เดิมทำได้นอกเวลาตามนาฬิกา (Master ยังบล็อกใหม่เสมอ)
- **คู่มือไบ๊ (R214):** เติม 2 เส้น R234 (พิมพ์ล่วงหน้านอกเวลา + เลือกเทมเพลตหลังซิงก์เครื่องพิมพ์) — gating เดิมไม่แตะ
- **เทส:** ใหม่ `r234AdvanceTemplate.test.ts` **13 เคส** (resolve 3 ค่า/เส้นทางผ่านจุดเดียว/รอบล่วงหน้า+PRE_ORDER/ไม่ปิดเงินสด/Master บล็อก/พิมพ์เองเส้นทางจริง) · อัปเดตสัญญาเดิมตามกฎ R234: `r229` (จุดตัดสินเดียว + เงื่อนไขปิดขายรวมล่วงหน้า) · `r68` (ถามยืนยันเฉพาะขายวันนี้) · `bmbSticker` (resolve เดียว) · `r74` (mock ค่าค้าง auto) · `stickerQueueR31` (ส่ง settings ทั้งก้อน) — ไม่ลดความเข้ม เปลี่ยนเป็นกฎ R234
- **ไฟล์:** `printService.ts` · `stickerQueue.ts` · `AdminPos.tsx` · `AdminOrders.tsx` · `AdminPrintSettings.tsx` · `aiAdminGuide.ts` · เทส `r234*` + สัญญาเดิม 5 ไฟล์

---

## R233 — 2026-12-26 — แก้แนวพิมพ์เทมเพลต 2 ของ POS ที่ตัวหนังสือซ้อนอ่านไม่ได้ (หมุนทั้งผืนเป็นภาพจริง ไม่หมุนแค่ตำแหน่ง)

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **359 ไฟล์/3,952 ผ่าน** · tsc EXIT=0 · build EXIT=0) · CLIENT-ONLY ไม่มี migration ใหม่ (263+264 Owner apply ผ่านแล้วทั้งคู่) · LIVE_TEST_PENDING (WORK_QUEUE R232 ข้อพิมพ์ — แนวตะแคงต้องเทสเครื่องจริงอีกครั้ง)
- **ภาพสด Owner (26 ธ.ค.):** สติกเกอร์ออกแนวนอน 50×30 แต่ตัวหนังสือยุบ/ซ้อนกันอ่านไม่ได้ทั้งใบ (เห็น `[ TOTAL NET ]` / `[ DELIVERY FEE ] : 0.00 THB` / `178.00 THB` ปะปนกัน)
- **ตอบคำถาม “ใช้เทมเพลตไหน”:** ออก **เทมเพลต 2 ของ POS (50×30 แนวตะแคง)** ถูกต้องตามช่องทาง (source_channel=POS) ไม่ใช่เทมเพลต 1 (40×60 แนวตั้ง) — ปัญหาอยู่ที่วิธีหมุนภาพ ไม่ใช่การเลือกเทมเพลต
- **ต้นเหตุที่พิสูจน์จากโค้ด:** ตัววาด PNG ของเทมเพลต 2 เดิมใช้ `rotatePosOps` แปลงเฉพาะ “ตำแหน่งปลายข้อความ” บนผืน 591×354 แล้ววาดตัวหนังสือตั้งตรงแนวนอนทับกันโดยไม่หมุนตัวอักษรตาม (ข้อความแนวยาวตั้งแต่ต้นแถวจนสุดจึงซ้อนกันเป็นก้อน) + ทาง HTML (QZ/ไดอะล็อก) พึ่ง CSS `rotate(-90deg)` ซึ่งไดรเวอร์/โปรแกรมสั่งพิมพ์บางตัวไม่รองรับหรือบีบรูปจนตัวแตก
- **แก้ที่ต้นทาง (`stickerPos50x30.ts`):** แยกผืนแนวตั้งบริสุทธิ์ `posStickerVerticalPages` (354×591) ออกจากตัวหมุนตำแหน่งเดิม · ตัววาดจริงวาดบนผืนแนวตั้งแล้ว **หมุนทั้งผืนด้วย canvas (translate+rotate +90° → ภาพ 591×354)** ตัวหนังสือหมุนตามทั้งบรรทัด อ่านตะแคงได้ตรงรูปต้นแบบ Nimbot · ทาง HTML ใช้ PNG หมุนแล้วชุดเดียวกันวางเต็มหน้า 50×30 ไม่พึ่ง CSS rotate อีก (render ไม่ได้ค่อยตกข้อความสำรองเดิม ยังพิมพ์อ่านออก) · `rotatePosOps`/`posStickerDrawPages` คงไว้เพื่อ compat และเทสต์ขอบ ไม่ใช้ในทางพิมพ์จริงอีก
- **เทส:** ใหม่ `r233PosStickerOrientation.test.ts` **6 เคส** (ผืนแนวตั้ง 354×591/หมุนทั้งผืนด้วย canvas/เส้นทาง render ใช้ผืนแนวตั้ง/HTML ใช้ภาพหมุนเต็มหน้า/ขนาดปลายทาง 591×354/ขอบ compat) · อัปเดตสัญญา `r229` (HTML ทางหลักเป็นภาพหมุน ทางสำรองเท่านั้นที่คืนข้อความ) — ไม่ลดความเข้ม เปลี่ยนเป็นกฎ R233
- **ไฟล์:** `stickerPos50x30.ts` · เทส `r233*` + `r229*`

---

## R232 — 2026-12-26 — ซ่อมต้นทางหลังขาย POS ที่ตายเงียบ (getOrder .single() โยนเมื่อเลขซ้ำ) + เปิดงานใบครัวเอง + ค้นหาเลขออเดอร์ + แผนที่สำรอง + ค่าขนส่งตกลงหน้าร้าน (264)

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **358 ไฟล์/3,946 ผ่าน** · tsc EXIT=0 · build EXIT=0) · CLIENT + MIGRATION 264 (**ยังไม่ apply — Owner apply เอง** · ยังต้อง apply 263 ของ R231 ด้วยถ้ายังไม่ได้ทำ) · LIVE_TEST_PENDING (WORK_QUEUE R232)
- **ต้นเหตุที่พิสูจน์แล้ว (สำคัญสุดของรอบนี้):** `getOrder()` ใช้ `.single()` ซึ่ง **โยนข้อผิดพลาด** เมื่อมีเลขออเดอร์ซ้ำกันในฐานข้อมูล (PGRST116 — เลขสุ่ม 3 หลักชนกันได้จริงบน production) และ `updateOrderStatus()` เรียก `getOrder()` **ก่อน** ยิง RPC เปลี่ยนสถานะเสมอ → POS ขายสำเร็จ → เรียกยืนยันออเดอร์ → ตายตั้งแต่บรรทัดแรกโดยยังไม่ถึงเซิร์ฟเวอร์ → ออเดอร์ค้าง `pending` · งานใบครัวไม่เกิด · ไม่พิมพ์อะไรเลย · หน้าจอไม่เคลียร์ · แล้วบล็อกดักข้อผิดพลาดหลังขายกลืนเงียบเหลือแค่บันทึกในคอนโซล ผู้ขายเห็นแค่ข้อความ “สร้างสำเร็จ” อันเดียว (ตรงอาการเป๊ะ: สร้างได้ แต่ไม่เข้าศูนย์ออเดอร์แบบยืนยันแล้ว/ไม่มีคิวพิมพ์)
- **แก้ที่ต้นทาง (`bmbAdminApi_orders.ts`):** `getOrder` เปลี่ยนเป็น `limit(1)` + เรียงใหม่สุดก่อน (`created_at desc`) + ห่อ try/catch — เลขซ้ำไม่ทำให้โยนอีก หยิบแถวใหม่สุดแบบตัดสินได้ (RPC เปลี่ยนสถานะยังทำงานตามเลขออเดอร์เหมือนเดิม · ข้อผิดพลาดจริงเครือข่าย/สิทธิ์ยังคืน null อย่างซื่อสัตย์) · `updateOrderStatus` อ่านสถานะก่อนหน้าเพื่อบันทึกตรวจสอบแบบ best-effort เท่านั้น — อ่านพังห้ามบล็อก RPC เปลี่ยนสถานะอีก
- **วงจรหลังขาย POS (`AdminPos.tsx` + `printService.ts`):** หลังยืนยันสำเร็จ เปิดงาน `kitchen_ticket` เองผ่าน `enqueuePrintJob` เดิม (idempotent — ตัวเดียวกับปุ่มพิมพ์เองของศูนย์ออเดอร์) ก่อนพิมพ์เสมอ ไม่พึ่ง trigger อย่างเดียว · ทุกขั้นหลังขายสะดุดต้องเด้งเตือนพร้อมเลขออเดอร์และเหตุผลทันที (ปิดช่องเงียบสนิท) · ป้ายงานพิมพ์ล่าสุดมีปุ่มพิมพ์ใบเสร็จซ้ำ/พิมพ์คิวครัวซ้ำอยู่แล้ว + ลิงก์ “เปิดหน้าออเดอร์ (รายการนี้)” พาไปศูนย์ออเดอร์พร้อมค้นหาเลขบิลนั้น (`?q=`) · สร้างออเดอร์ไม่สำเร็จโชว์เหตุจริงจากเซิร์ฟเวอร์ (`createPosOrderDetailed` + `describeOrderSubmitError` → ไทยบอกวิธีแก้) แทน “ลองใหม่” ลอย ๆ
- **หาออเดอร์เจอ (`AdminOrders.tsx` + `getOrdersPaged`):** ช่องค้นหาเลขออเดอร์เป๊ะ ๆ (ฝั่ง server `eq` + ข้ามตัวกรองวันที่เมื่อค้นหาเลข) + รับค่า `?q=` จากลิงก์ POS · แถบบอกเงื่อนไขที่กำลังเปิดอยู่ชัด ๆ (วันที่/สถานะ/โหมด/หน้า หรือ กำลังค้นหาเลข…) กันเข้าใจผิดว่าออเดอร์หายเพราะตัวกรองแฝง
- **แผนที่ 3 ชั้น (`DeliveryMapPicker.tsx` + `googleMaps.ts`):** ช่องวาดแผนที่เรนเดอร์**เสมอ** (เดิมหายทันทีที่สถานะเป็น unavailable → ตัวสำรอง OpenStreetMap หา div ไม่เจอ วาดไม่ขึ้นเลย เหลือกล่องเตือนซ้อนสองใบอย่างในภาพ) → รวมข้อความเตือนเป็นชุดเดียวบอกเหตุ Google ตรง ๆ + ทางพิกัดเองแยกป้าย `map-manual-fallback` · ค้นหาด้วยชื่อสถานที่เพิ่มสำรอง OpenStreetMap/Nominatim (ประเทศ th · ไม่ใช้กุญแจ) เมื่อ Google ไม่มีกุญแจ/ถูกจำกัด/ล้ม — ใช้ได้ทุกหน้าเช่นกัน (TalkToBite ผ่าน `geocodeAddress` ตัวเดียวกัน)
- **ค่าขนส่งตกลงหน้าร้าน (`AdminPos.tsx` + `posApi.ts` + migration 264):** ส่งที่บ้านแบบไม่ปักพิกัดมีช่อง “ค่าขนส่งที่ตกลงกับลูกค้า (บาท)” (เว้นว่าง = 0) ยอดรวมพรีวิวสด · ปักพิกัดแล้วช่องหายเอง (ระบบคิดตามโซนเป๊ะ) · server บันทึกจริงผ่าน RPC แคบ `set_pos_agreed_delivery_fee` (**264** — เฉพาะ POS + ไม่มีพิกัดทั้งคู่ + ยังไม่จ่าย + is_admin/is_staff + audit ก่อน/หลัง · คำนวณยอดรวมใหม่สูตรเดียวกับตัวสร้างออเดอร์) **ไม่แตะตัวสร้างออเดอร์หลักเลย** · ยังไม่ apply 264 = เตือนชัดว่าไม่สำเร็จ ค่าส่งคง 0 (degrade ซื่อสัตย์) · เบอร์โทรมีเครื่องหมายบังคับกรอก `*` เห็นตั้งแต่ก่อนกดขาย
- **คู่มือไบ๊ (R214):** เติม 2 เส้น R232 (หลังขายห้ามเงียบ + ค่าขนส่งตกลงหน้าร้าน/แผนที่สำรอง) — gating เดิมไม่แตะ
- **เทส:** ใหม่ `r232PosPrintRootCause.test.ts` **15 เคส** (getOrder ไม่โยนซ้ำ/best-effort pre-read/enqueue งานครัวเอง/toast ไม่เงียบ/เหตุผลสร้างออเดอร์/264 แคบเฉพาะ POS/canvas เสมอ+Nominatim/ค้นหาเลข+แถบตัวกรอง/ป้ายเบอร์บังคับ) · อัปเดตสัญญา `r231` (แถบค่าส่ง idle รูปแบบใหม่) — ไม่ลดความเข้ม
- **ไฟล์:** `bmbAdminApi_orders.ts` · `posApi.ts` · `printService.ts` · `googleMaps.ts` · `DeliveryMapPicker.tsx` · `AdminPos.tsx` · `AdminOrders.tsx` · `aiAdminGuide.ts` · `supabase/migrations/264_pos_agreed_delivery_fee_r232.sql` · เทส `r232*` + `r231*`

---

## R231 — 2026-12-26 — POS ยืนยันออเดอร์ก่อนพิมพ์ (วงจรเดียวกับ AdminOrders) + ส่งที่บ้านไม่รอพิกัด (263) + แก้บั๊กขนาดหน้า POS

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **357 ไฟล์/3,931 ผ่าน** · tsc EXIT=0 · build EXIT=0) · CLIENT + MIGRATION 263 (**ยังไม่ apply — Owner apply เอง**) · LIVE_TEST_PENDING (WORK_QUEUE R231)
- **ตามสั่ง Owner (เทสสด 26 ธ.ค. — "เชื่อมปริ้นแล้วแต่ปริ้นสติกเกอร์ไม่ได้ ไม่มีรายการออเดอร์ POS ในศูนย์ออเดอร์รวม ไม่มีรายการปริ้นท์ค้างหรือสำเร็จ" + "ส่งที่บ้านไม่ต้องรอพิกัดตอนออกออเดอร์ที่จะปริ้น พิกัดได้จากไรเดอร์ตอนส่ง ร้านกดออเดอร์แทนลูกค้าและออกส่งเอง" + อนุมัติแผน ก) เต็ม):** ต่อยอดของเดิมเป๊ะ (NO REWRITE) — ไม่สร้างระบบพิมพ์/ออเดอร์ใหม่ เดินวงจรศูนย์ออเดอร์เดิมทุกตัว
- **ต้นเหตุที่พิสูจน์จากโค้ด 4 จุด:** ① POS พิมพ์จาก payload จำลองผ่าน `runAutoPrintPair` ซึ่งกรองเฉพาะงาน `requested/failed` — ออเดอร์ใหม่ยัง `pending` = งาน kitchen_ticket ยังไม่เกิด (trigger สร้างตอน confirmed เท่านั้น) → ใบสั่งครัวเงียบหายทุกครั้ง ② สติกเกอร์ POS ใช้ `enqueueStickerJob` + `markPrintJob('sent')` ตรง ข้าม state machine (งานใหม่ยัง requested → mark sent ได้ แต่ถ้า job เดิม failed/printed จะชนเงื่อนไข RPC) และยิงพิมพ์แบบ fire-and-forget ไม่รอผล ③ **บั๊กขนาดหน้า:** `printViaTransport` ส่ง `pageSizePx {w:50,h:30}` (ค่า มม.) แทน px จริง 591×354 — library วาดรูป 591×354 ลงหน้ากระดาษ 50×30px ④ ปิดการขาย POS ไม่เคยยืนยันออเดอร์ → ออเดอร์ค้าง pending ไม่โผล่คิวพิมพ์/ป้ายค้างพิมพ์ของศูนย์ออเดอร์ (ซึ่งนับเฉพาะ confirmed ขึ้นไป) · เสริม: fingerprint กันซ้ำเดิมไม่ครอบ dropoff/address/dist/options → ชน `ERR_IDEMPOTENCY_CONFLICT` ฝั่ง server (124 R1) เมื่อกดขายครั้งที่ 2 ด้วย payload เดิมแต่ฟิลด์ที่ส่งเปลี่ยน
- **แก้ POS ให้เดินวงจรเดียวกับ AdminOrders (`AdminPos.tsx`):** หลัง `createPosOrder` สำเร็จ → `getOrder` โหลดแถวจริง → `updateOrderStatus(pending→confirmed)` เดิม (trigger สร้างงาน kitchen_ticket ให้ก่อนพิมพ์) → โหลดซ้ำ → `buildPrintOrderData` จากแถวจริง (source_channel จริงจาก DB = POS เทมเพลต 2 + ค่าส่งจริง server) → `runAutoPrint(kitchen_ticket)` ชุดเดียวกับศูนย์ออเดอร์ (toast บอกเหตุเมื่อไม่มีงานค้าง/สวิตช์ปิด แทนเงียบ) → สติกเกอร์ด้วย `beginStickerPrintJob`/`finishStickerPrintJob` เดิม (เคารพ state machine: failed→requested→sent · printed แล้วข้าม) + await ผลพิมพ์จริงก่อนปิดจ๊อบ · `manualPrint` อ่าน `getOrder` จริงก่อนพิมพ์เสมอ (เลิกประกอบจาก state หลังเคลียร์รายการ) · fingerprint เปลี่ยนเป็น `orderInputFingerprint` เดียวกับ Checkout + ซีลรายการดิบ (แอดออน/โน้ต) ครอบทุกฟิลด์ที่ส่งจริง — คงกติกา release เดิม (สำเร็จแล้วปล่อยคีย์ บิลใหม่ได้คีย์ใหม่ · retry จริงยัง replay ออเดอร์เดิม)
- **แก้ printService:** `printViaTransport` กิ่ง POS ส่ง `pageSizePx {w: POS_PX_W, h: POS_PX_H}` (591×354 @300dpi) แทนค่า มม. — ตรงกับ PNG ที่ render และตรงกับ `stickerQueue` ที่ถูกอยู่แล้ว (สองเส้นทางตรงกัน)
- **ส่งที่บ้านไม่รอพิกัด (UI + migration 263):** UI ปลดเงื่อนไขบังคับใน `handleSubmit` (เหลือบังคับชื่อ/เบอร์/ที่อยู่ — ร้านต้องรู้จะส่งไปไหน — และบล็อกเฉพาะปักแล้วเกินเพดาน `pickup_only`) + ปุ่มขายปลดเงื่อนไข `homeFeeState !== 'ok'` (บล็อกเฉพาะเกินเพดาน) + แถบค่าส่ง idle แสดง “ตกลงหน้าร้าน (ไม่ปักพิกัด)” · **migration 263** copy `create_order_with_items` จาก **186** (engine ตัวจริงที่ `_i` 124 เรียก — ไม่ใช่ `_core` ของ 255/257 ซึ่งเป็น engine คนละตัวที่ไม่มี caller ฝั่ง POS) + patch แคบ 3 จุด: (ก) อนุญาต `third_party_rider` + เพดาน `max_service_km` จาก 257 (เดิม 186 มีแค่เช็ครัศมีร้าน — POS ไทร์ไกลส่ง `third_party_rider` มาตลอดแต่โดนปฏิเสธเงียบ) (ข) กิ่ง `v_channel='POS'` + ไม่มีพิกัด → ค่าส่ง 0 ตอนยืนยัน ไม่เรียก `compute_delivery_fee` (3) ไม่ RAISE `ERR_MISSING_DELIVERY_COORDS` และข้ามบล็อกตรวจไทร์/ระยะทั้งก้อน (haversine ของ NULL) · ทุกทางอื่นคงเดิมเป๊ะ: เว็บไม่มีพิกัดยัง ERR เหมือนเดิม · POS **มี**พิกัดยังคิดค่าส่ง + ตรวจไทร์เต็ม (waiver 2 ชั้นอ่านใน `compute_delivery_fee` 261) · วิธี apply: `supabase db push` → `migration list --linked` ต้องมี Remote 263 (apply มือต้อง repair กัน drift) — **ยังไม่ apply production รอ Owner** และยังต้องมี contract SQL (มี vitest source-contract ใน `r231PosPrintNoCoords` คุมแพทช์แล้ว)
- **คู่มือไบ๊ (R214):** เติม 2 เส้น R231 ใน `aiAdminGuide.ts` (POS พิมพ์+ยืนยันออเดอร์วงจรเดียวกับศูนย์ออเดอร์ · ส่งที่บ้านไม่ต้องปักหมุดตอนยืนยัน) — gating เดิมไม่แตะ
- **เทส:** ใหม่ `r231PosPrintNoCoords.test.ts` **6 เคส** (วงจรยืนยัน+แถวจริง/begin-finish/ขนาดหน้า px/fingerprint/UI ปลดเงื่อนไข/migration 263 แคบเฉพาะ POS) · อัปเดตสัญญา `r229` (กติกาเดิม “บล็อกเมื่อพิกัดไม่พร้อม” → กติกา R231) + `r214` (เส้น R231 ในคู่มือ) — ไม่ลดความเข้ม เปลี่ยนเป็นกฎ R231
- **gates (จริง 2026-12-26):** `npm run lint` **EXIT=0** (0 error · workQueueGuard 37 บล็อก OK) · `npx vitest run` **เต็ม 357 ไฟล์/3,933 ผ่าน EXIT=0** · `npx tsc --noEmit` **EXIT=0** · `npm run build` **EXIT=0**
- **NEXT:** Owner apply **263** → hard-refresh → LIVE_TEST ตาม WORK_QUEUE R231 (พิมพ์คิวครัว/สติกเกอร์จริงทุกบิล · ส่งที่บ้านไม่ปักก็ขาย+พิมพ์ได้ · เว็บยังเข้มเหมือนเดิม)

## R230 — 2026-12-25 — POS จัดแถวรายการใหม่ (ชื่อไม่แตกตัวอักษร) + ผูกแอดออนแบบเว็บโดยไม่มี upsell

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **356 ไฟล์/3,925 ผ่าน** · tsc EXIT=0 · build EXIT=0) · CLIENT-ONLY (ไม่มี migration/EF ใหม่ — ใช้ Order Hub + `compute_addons_price` เดิม) · LIVE_TEST_PENDING (WORK_QUEUE R230)
- **ตามสั่ง Owner (ภาพ POS จริง 25 ธ.ค. 13:51 — "ทุเรศมาก" + "POS ก็ต้องผูกกับแอดออนด้วย ไม่ต้องมีอัพเซล"):** จัดเฮียราชี่ (hierachy) ให้ใหม่ + ผูกแอดออนโดยไม่มี upsell · ปรับปรุงตามกฎ (NO REWRITE — ต่อยอดของเดิม)
- **ต้นเหตุเชิงออกแบบ:** แถวรายการขายยัดชื่อเมนู + ปุ่ม − / ช่องจำนวน / ＋ / ราคา / ✕ ไว้**แถวเดียว** (flex) — คอลัมน์ชื่อเหลือแคบระดับตัวอักษรเดียวทั้งที่ `min-w-0 break-words` อยู่แล้ว และ POS โหลดสินค้าแบบย่อ (`id/name/price`) ทิ้ง `addons` ไปเลย + ส่งออเดอร์โดยไม่มี `options` ทั้งที่ RPC รับแอดออนได้ตั้งแต่ migration 016
- **แก้แถวรายการ (hierachy ใหม่):** บรรทัด 1 = ชื่อเมนูเต็มกว้าง (`overflowWrap:anywhere`) + สรุปแอดออนบรรทัดเล็ก + โน้ต + ปุ่ม ✕ ลบบรรทัดนั้น · บรรทัด 2 = − / ช่องจำนวนกลาง / ＋ / ยอดบรรทัดชิดขวา (โชว์ `ราคา/หน่วย × จำนวน` เมื่อมากกว่า 1) — แก้จำนวน/ลบต่อ**บรรทัด** (`setQtyAt/removeLineAt` ตาม index, `pos-line/dec/inc/qty/remove-<idx>`) เพราะเมนูเดียวกันคนละแอดออนต้องแยกบรรทัดได้
- **แก้แอดออน POS (ไม่มี upsell เด็ดขาด):** `PosProduct` เก็บ `addons` จาก `getProductsAdmin` (select * เดิม) · จิ้มเมนู → ถ้าไม่มีกลุ่มเปิดขาย (`is_active!==false`) ลงรายการตรง ๆ จิ้มซ้ำ +1 บรรทัดเดิม · ถ้ามี → กล่อง `pos-addon-dialog` เลือกแอดออน**เฉพาะเมนูนั้น** (radio ชิปเดียวเลือก · checkbox ติ๊กได้ไม่เกิน `max_selections` มีเตือน · text ระบุข้อความ + หมายเหตุรายเมนู) ราคาใช้ helper ชุดเดียวกับเว็บ (`effectiveAddonPrice` promo ทับราคา · `addonOptionPrice/addonSelectionsPrice` option_prices ทับราคากลุ่ม) ยอดในกล่อง = (ราคาเมนู+แอดออน) × จำนวน — **ไม่มี `pickRecommendations`/upsellConfig/เมนูแนะนำใด ๆ** (เทสคุมไม่ให้มี) · ยืนยันแล้วลงบรรทัดใหม่ของตัวเองพร้อม `addOns/addOnUnitPrice/note`
- **ส่งเงิน/พิมพ์:** items ส่ง `options {addOns, notice, addOnTotal พรีวิว}` + `special_request` ต่อบรรทัดเข้า Order Hub เดิมทั้ง pickup/delivery (server `compute_addons_price` คิดเงินจริงเสมอ — ตัวเลข POS คือพรีวิวตรงเว็บเท่านั้น) · พิมพ์ (สติกเกอร์/ใบครัว) ติด `customizations.addOns+notice+addOnTotal` ครบแบบเว็บ
- **คู่มือไบ๊ (R214):** เติมเส้น R230 ใน `aiAdminGuide.ts` (POS แอดออนไม่มี upsell) — กติกา gating เดิมไม่แตะ
- **เทส:** ใหม่ `r230PosAddonLayout.test.ts` **7 เคส** (ราคา helper เดียวกับเว็บ/แถว 2 บรรทัด/กล่อง radio-checkbox-text+ไม่มี upsell/แยกบรรทัด/ส่ง options/ยอดรวม) · อัปเดตสัญญา `r229` (testid รายบรรทัด idx) + `r51` + `r214` (เส้น R230 ในคู่มือ) — ไม่ลดความเข้ม เปลี่ยนเป็นกฎ R230
- **gates (จริง 2026-12-25):** `npm run lint` **EXIT=0** (0 error · workQueueGuard 36 บล็อก OK) · `npx vitest run` **เต็ม 356 ไฟล์/3,925 ผ่าน EXIT=0** · `npx tsc --noEmit` **EXIT=0** · `npm run build` **EXIT=0**
- **NEXT:** Owner LIVE_TEST ตาม WORK_QUEUE R230 (ชื่อยาวอ่านออกทุกบรรทัด · แอดออนตรงเว็บ · ไม่มี upsell โผล่ใน POS)

## R229 — 2026-12-25 — POS ลบรายการด้วย ✕ · "ส่งที่บ้าน" ผูกศูนย์ขนส่งจริง · หนังสือที่จำด้วยเบอร์ (262) · สติกเกอร์: DELIVERY FEE + PROMPT PAY/CASH + เทมเพลต 2 POS 50×30

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **355 ไฟล์/3,917 ผ่าน** · tsc EXIT=0 · build EXIT=0) · **EF DEPLOYED แล้ว:** social-ai-worker + channel-webhook @ ivkdfognyiwjcmrhcnwz (deploy_ef_r229.txt EF_OK) · **migration 262 ยังไม่ apply** (Owner apply เองตามสั่ง — ระบบ degrade เงียบจนกว่าจะ apply) · LIVE_TEST_PENDING (WORK_QUEUE R229)
- **ตามสั่ง Owner (อนุมัติ D1–D4 = ก ทั้งหมด):** (1) POS รายการขายที่จิ้มไปแล้วต้องกากบาทลบออกได้ (2) "สั่งกลับบ้าน" → "ส่งที่บ้าน" ผูกศูนย์ขนส่งวางแผนไรเดอร์ร้านออกส่งครบ — ไรเดอร์ส่งเสร็จส่งโลเคชันให้แอดมินตรวจอยู่แล้ว ให้จำบันทึกข้อมูลลูกค้ากับสถานที่ส่งอัตโนมัติ ค่าขนส่งใช้กฎเดียวกับร้าน · เบอร์เดียวกันคือคนเดียวกัน (ต่างแค่สถานที่/ล็อกอิน) (3) สติกเกอร์เดิมเพิ่ม 1 บรรทัด `[ DELIVERY FEE ]` เหนือ `[ TOTAL NET ]` (เข้าโปร = FREE) · `[PAID]` เปลี่ยน QR PROMPTPAY→PROMPT PAY, COD→CASH ขยับช่องไฟสวย ที่เหลือตามกฎเดิม (4) เทมเพลต 2 สำหรับ POS โดยเฉพาะ 50×30 แนวตะแคงตามรูปแนบ เลือกอัตโนมัติ รายละเอียดตามหมวดเหมือนเดิม + โหมดจ่ายเงินเพิ่ม CASH
- **A) POS ลบรายการ:** ปุ่ม **✕** ท้ายแถว (`pos-remove-<id>`) + `−`/`+` (`pos-dec/inc-<id>`) + "ล้างรายการทั้งหมด" (`pos-clear-lines`) ผ่าน `removeLine/clearLines` — ไม่ต้องพิมพ์ 0 อีก · ชื่อเมนู `min-w-0 break-words` ไม่ถูกบีบจนอ่านไม่ได้
- **B) เปลี่ยนชื่อ:** `POS_SERVICE_META.takeaway` + `STICKER_SERVICE_LABELS` + EF `_shared/socialOrderIntake SERVICE_TYPE_LABELS`/prompt → **"ส่งที่บ้าน"** (key เดิมคงไว้) · `detectStickerService` รู้จักป้ายเก่า "สั่งกลับบ้าน" เป็น alias (`STICKER_SERVICE_LEGACY_LABELS`) — ออเดอร์เก่าพิมพ์ซ้ำติ๊กถูก
- **C) ส่งที่บ้านผูกศูนย์ขนส่ง:** POS เลือกส่งที่บ้าน → ฟอร์มที่อยู่ + `DeliveryMapPicker` ปักพิกัด → ระยะ haversine จากครัว → ไทร์ `classifyDeliveryTier` (ค่าจาก `delivery_policy` ผ่าน platformConfig ไม่ hardcode) → ค่าส่ง `fetchServerDeliveryFee` (compute_delivery_fee + subtotal → waiver ส่งฟรี 2 ชั้น) โชว์ "รวมค่าสินค้า/ค่าจัดส่ง/รวมที่ต้องเก็บ" · ขายผ่าน `createPosOrder fulfillment='delivery'` (Order Hub เดิม → คิวจัดส่ง/มอบหมายงานศูนย์ขนส่ง) · เกินเพดาน = บล็อกขาย · **D3(ก):** ส่งบ้าน+เงินสด = COD ปลายทาง ไม่ `posCloseoutOrder` ที่ POS (ปิดเฉพาะหน้าเคาน์เตอร์) · **D2(ก):** เงินสดหน้าเคาน์เตอร์โชว์เสมอ (CASH) ส่งบ้าน COD ยังผูกสวิตช์ร้าน `codEnabled` (ถอด effect ดีดค่าทิ้ง)
- **D) หนังสือเบอร์ (migration 262 + `deliveryPlaceBook.ts`):** ตาราง `customer_delivery_places` (phone_normalized จาก `referral_normalize_phone` เดิม · lat5/lng5 generated · unique `uq_cdp_phone_place` เฉพาะมีพิกัด) + RPC เดียว `record_delivery_place` (SECURITY DEFINER: rider_pod เฉพาะไรเดอร์งาน delivered ของตัวเอง / pos_home+admin_manual เฉพาะ is_admin / customer_checkout เจ้าของออเดอร์หรือเบอร์ตัวเอง · เบอร์สั้น=skip) + trigger `trg_delivery_place_capture` บน `delivery_assignments` (status→delivered จาก driver_update หรือ admin_advance โดยไม่แก้ลายเซ็น RPC — พิกัด POD ก่อน ตก dropoff ออเดอร์ · พังเงียบ) · RLS อ่านเฉพาะ is_admin + เจ้าของเบอร์ (profile phone match) · **D4(ก) dedupe พิกัดปัด 5 ตำแหน่ง** ข้อความที่อยู่ล่าสุดทับ/`use_count+1` · ค่าส่งไม่เก็บลงหนังสือ (คำนวณใหม่จาก compute_delivery_fee ทุกครั้ง) · POS พิมพ์เบอร์→เติมชื่อ/ที่ล่าสุด+ปุ่มที่จำให้กดใช้ · POS ส่งบ้านสำเร็จบันทึก `pos_home` · contract `e2e/contracts_262_delivery_place_book.sql` (Q1–Q7 + idempotent) — **ยังไม่ apply production รอ Owner**
- **E) เทมเพลต 1:** `stickerFormFields.deliveryFee` (`formatStickerDeliveryFee`: >0=ตัวเลข THB · ส่งบ้าน 0=FREE เข้าโปร · รับที่ร้าน=0.00 THB) วาดคู่แถว `[ TOTAL NET ]` ทั้ง PNG (`align:right` บรรทัดเดียว ไม่เพิ่มแถว → `bottomSpan` เดิม โควตาใบเดียว R193–R196 ไม่หด 312 ยังจบใบเดียวมี QR) และ HTML (`.totrow`) · `[PAID]` **D1(ก) 3 ช่อง** `B/T · PROMPT PAY · CASH` (key เดิม cash_on_delivery; ค่า `cash`/`cod` ก็ติ๊ก CASH)
- **F) เทมเพลต 2 POS 50×30:** โมดูลใหม่ `stickerPos50x30.ts` (ผืนจริง 591×354px · เนื้อหาแนวตั้งหมุน 90° ตามรูป Nimbot `T50*30` · ทุกหมวดจาก `stickerFormFields` ชุดเดียวกับเทมเพลต 1 รวม DELIVERY FEE/PROMPT PAY/CASH/ส่งที่บ้าน · planner แบ่งดวงกติกาเดิม) · เลือกอัตโนมัติ `isPosStickerOrder(source_channel='POS')` — เติม `source_channel` ใน `PrintOrderData`/`PrintableOrder`/`buildPrintOrderData` (+ fallback ที่อยู่ `dropoff_detail`) · wiring ครบ: `printViaTransport` Bluetooth (pageSizePx 50×30 ผ่าน `NiimbotPrintOpts.pageSizePx`+`stickerSizeMm`) / QZ (widthMm/heightMm ตามเทมเพลต) / HTML (`buildPosStickerHtml @page 50mm 30mm` หมุน CSS) / `runAutoPrint`+`runAutoPrintPair`+`printOrderTicket` / `stickerQueue` (POS roll ออก 50×30) · **ข้อจำกัดเครื่องจริง:** ต้องสลับม้วนกระดาษ 50×30 ตอนพิมพ์ POS (เครื่องเดียวกันกับ 40×60) — LIVE_TEST เครื่องจริงใน WORK_QUEUE
- **เทส:** ใหม่ `r229PosHomeDeliverySticker.test.ts` **20 เคส** (A–F) · อัปเดตสัญญาเดิมตามกฎ R229: `stickerForm/stickerPng/bmbSticker` (ป้ายใหม่+DELIVERY FEE) · `r51` (ส่งที่บ้าน+fulfillment แยกกิ่ง+ปุ่มลบ) · `r86` (COD gate ใหม่ D2) · `r74` (mock POS template ในคิว) · `r80` (EF label ส่งที่บ้าน) — ไม่ลดความเข้ม เปลี่ยนเป็นกฎ R229
- **gates (จริง 2026-12-25, Task Scheduler):** `npm run lint` **EXIT=0** (0 error · brandNameGuard 820 ไฟล์ · workQueueGuard OK) · `npx vitest run` **เต็ม 355 ไฟล์/3,917 ผ่าน EXIT=0** (รอบแรกตก 6 source-contract เก่า แก้ต้นเหตุแล้วรันใหม่ผ่าน) · `npx tsc --noEmit` **EXIT=0** · `npm run build` **EXIT=0**
- **deploy:** EF `social-ai-worker` + `channel-webhook` (EF_OK · ใช้ `_shared/socialOrderIntake` ที่แก้ป้าย) — **migration 262: Owner apply เอง** → ตรวจ `supabase migration list --linked` ต้องมี Remote 262 (ถ้า apply มือผ่าน SQL Editor ให้ `migration repair --status applied 262` ทันทีกัน LEDGER DRIFT)
- **NEXT:** Owner apply 262 → LIVE_TEST ตาม WORK_QUEUE R229 (POS ลบรายการ/ส่งบ้าน COD/free/หนังสือไรเดอร์/สติกเกอร์ 2 เทมเพลตบนเครื่องจริง incl. สลับม้วน 50×30)

## R228 — 2026-12-25 — พิกัดสดใหม่ทุกครั้งที่ถาม/ย้ายที่ ห้ามล็อกตาย + จำหลายที่เลือกใช้ได้ + Messenger เลิกพูดเลขเก่า

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **354 ไฟล์/3,897 ผ่าน** · tsc EXIT=0 · build ✓ EXIT=0) · **EF DEPLOYED แล้ว:** social-ai-worker **v101 ACTIVE** + social-location-confirm **v7 ACTIVE** @ ivkdfognyiwjcmrhcnwz (2026-12-25 04:01 UTC · functions list ยืนยัน) · LIVE_TEST_PENDING (WORK_QUEUE R228 — ยุบ R216/R219/R222 ส่วนเช็คระยะเป็นบล็อกเดียวแล้ว)
- **ตามสั่ง Owner (ภาพเว็บวนลูป 2 ใบ + Messenger "1.9 ไม่เปลี่ยน" 2 ใบ + ภาพแอดมินตั้งส่งฟรี):** "มันควรส่งโลเกชั่นใหม่ทุกครั้งที่ถามหรือเปลี่ยนตำแหน่ง อย่าล็อคตายหรือฮาร์ดโค้ด ลูกค้าเครื่องเดียวกันต้องสั่งได้จากหลายที่และจำไว้ให้เลือกครั้งต่อไปได้ด้วย" → Owner ยืนยันแผนหลังพิสูจน์ขั้น 0 แล้วสั่งลงมือขั้น 1–4
- **พิสูจน์ขั้น 0 (production จริง ไม่เดา):** ① `delivery_policy` จริงตรงหน้าจอแอดมินเป๊ะ (199 + ชั้นแคบ 150/2.5 + กว้าง 3.5) + โซน 7 แถว (0–1=8฿, 1–2=16฿) → ส่งฟรีไม่ใช่ DB ว่าง ② ต้นกำเนิดเลข 1.9 = พิน `maps.app.goo.gl/YHfEVZgsFqpuEWGb8` (2026-12-20) ขยายจริงได้ 12.598507,102.098716 = **1.91 กม. 16฿ เป๊ะ** ③ 10 ข้อความล่าสุด 25 ธ.ค. **ไม่มีพินเลย** → รอบล่าสุดระบบไม่ได้คำนวณจากพิกัดใด ๆ ตัวเลขซ้ำมาจาก LLM อ่านคำตอบเก่าของตัวเอง + แต่งว่า "ทีมงานรีเซ็ตพิกัดให้" (ไม่มีฟังก์ชันนั้นจริง) ④ ประโยคเว็บ "ยังไม่เห็นพิกัด…" ค้น codebase ไม่เจอ = LLM แต่งจากกฎเมื่อไม่มี QUOTE
- **ต้นเหตุเชิงออกแบบ (ไม่ใช่จุดเดียว):** (ก) เว็บเก็บพิกัดจุดเดียวทับกัน + `capturedAt` ไม่ลง storage + พิมพ์ที่ใหม่ถูก early-return ทิ้งเมื่อมีพิกัด trusted แล้ว (`TalkToBite`) + GPS ใช้ `maximumAge:60000` (แคชเก่าได้) (ข) หลัง GPS ข้อความปลอมถูกส่งให้ LLM ตอบระยะ และบล็อก QUOTE อยู่ท้าย context โดน `slice(0,4500)` ตัดหาง (ค) Messenger: พินในเธรดไม่มีหมดอายุ + ยืนยันที่ `/check-delivery` ไม่เขียนพิกัดกลับเข้าเธรด → วนหยิบพินเก่า/พูดซ้ำ
- **แก้เว็บ (ขั้น 1–3):** ชุดใหม่ `store/locationBook.ts` (รายการที่จำ ≤8 จุด trusted เท่านั้น · upsert ตามพิกัด ~4 ทศนิยม · ไม่ลบจุดอื่น) + `lib/locationQuote.ts` (ตอบระยะ/ค่าส่ง/ส่งฟรีจากโค้ดทันทีหลังได้พิกัด — ค่าส่งจาก `fetchServerDeliveryFee` ชุดเดียวกับ checkout · พัง = บอกตามจริงไม่เสนอเลข) · `TalkToBite`: GPS `maximumAge:0 + enableHighAccuracy` → `answerFreshPoint` ตอบเอง + `rememberPlace` ทุกจุดยืนยัน (GPS/ลิงก์ Maps/geocode/timeline) + ถอด `if (hasTrustedPointNow()) return` (พิมพ์ที่ใหม่ทับเสมอ) + แถว "ที่จำไว้" เลือกใช้/ลบรายจุด (`ttb-saved-places`) · `CheckDeliveryPage`: GPS สดแบบเดียวกัน + จำจุดเมื่อยืนยัน · `locationStore`: persist `capturedAt` (`bmb_customer_location_captured_at`) · `aiDbContext`: ย้ายบล็อก DELIVERY/QUOTE ไปหน้าสุด (ไม่โดนตัด)
- **แก้ Messenger (ขั้น 4):** `findRecentThreadMapPoint` เช็คอายุพิน **24 ชม.** (`THREAD_PIN_MAX_AGE_MS` — เกิน = ข้าม ไม่ใช้เงียบ) + คืน `ageMs` · `buildDeliveryCheckLines` รับ `pointAgeMs` (บอกอายุพิกัดชัด) และเมื่อไม่มีพิกัดสดใส่กฎห้ามพูดเลขเก่า/ห้ามอ้างทีมงานรีเซ็ต · `social-location-confirm` หลังยืนยันเขียนพิกัดกลับเข้าเธรดเป็นแถว `SUCCEEDED` รูปแบบ `(พิกัดจาก Messenger: lat,long)` (worker ข้ามเพราะ claim เฉพาะ RECEIVED · รอบหน้าอ่านพิกัดใหม่ได้) — ไม่แตะ DB schema/migration ทั้งหมด
- **เทส:** ใหม่ `r228FreshLocationBook.test.ts` **13 เคส** (หนังสือที่จำ/ตอบสด/อายุพิกัด/GPS สด/ทับพิกัด/หมดอายุพิน/เขียนกลับเธรด) · อัปเดตสัญญาเดิมเป็นกฎ R228: `r216*` (เลิกข้อความปลอม + เลิก early-return + GPS สด) · `aiDbContext` (DELIVERY อยู่หน้าสุด) — ไม่ลดความเข้ม
- **gates (จริง 2026-12-25, Task Scheduler):** `npm run lint` **EXIT=0** (0 error · brandNameGuard 817 ไฟล์ · workQueueGuard 33 บล็อก OK) · `npx vitest run` **เต็ม 354 ไฟล์/3,897 ผ่าน EXIT=0** · `npx tsc --noEmit` **EXIT=0** · `npm run build` **✓ EXIT=0**
- **deploy:** EF `social-ai-worker` **v101 ACTIVE** + `social-location-confirm` **v7 ACTIVE** (2026-12-25 04:01 UTC · DEPLOY_EXIT=0 · functions list ยืนยัน)
- **NEXT:** Owner LIVE_TEST ตาม WORK_QUEUE R228 (เว็บย้าย 2 ที่เลขต้องเปลี่ยน + ที่จำสลับได้ · Messenger ส่งพินใหม่/ยืนยันหน้าเช็กระยะแล้วถามซ้ำเลขต้องตามพิกัดใหม่ ไม่ค้าง 1.9)

## R227 — 2026-12-24 — รูปเมนูแนบเจนไม่ได้: เพิ่ม Images-edit path + แปลง PNG โปร่งใสเป็น JPEG พื้นขาวก่อนส่ง + โชว์ attempts เห็นเหตุจริง

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **353 ไฟล์/3,883 ผ่าน** · tsc EXIT=0 · build ✓ EXIT=0) · **EF DEPLOYED แล้ว:** image-gen **v38 ACTIVE** @ ivkdfognyiwjcmrhcnwz (2026-12-24 07:53 UTC · functions list ยืนยัน) · LIVE_TEST_PENDING (WORK_QUEUE R227 ใหม่)
- **ตามสั่ง Owner (ภาพผลเจนขึ้นเตือน "โมเดลไม่ได้ใช้รูปอ้างอิง" + โมเดลสำเร็จเป็น images-api):** "ทำไมใช้รูปเมนูมาแนบไม่ได้ล่ะ มีแนวทางทำให้ใช้ได้ไหม ส่วนใหญ่รูปเป็น png ตัดขอบโปร่งจริงอยู่แล้ว ทำยังไง ยิ่งทำยิ่งง"
- **ต้นเหตุ (พิสูจน์จากโค้ด+เอกสาร OpenRouter):** ① รอบที่มีรูป (`with-ref/with-refs`) ถูกบังคับไปทาง chat/completions อย่างเดียว ส่วนโมเดลหลัก Qwen Image 2.1 Pro เป็นโมเดล generation+editing ที่ทางรับรูปจริงคือ Images API (`input_references`) — chat path พังทุกโมเดลแล้วระบบแอบตกไป text-only ตอนท้าย ② รูปเมนูส่วนใหญ่เป็น PNG โปร่งใสถูกส่งเป็น URL ตรง ๆ — โมเดลภาพหลายตัวปฏิเสธ alpha/ไฟล์ใหญ่ ③ เหตุผลรายทางอยู่ใน `attempts` แต่ UI ไม่เคยแสดง เห็นแค่บล็อกเตือนลอย ๆ
- **แก้ (EF `image-gen` เป็นหลัก):** (1) เพิ่มทาง **Images edit** (`POST /api/v1/images` + `input_references`) เป็นทางแรกของรอบที่มีรูป ก่อน chat — ใช้รูปที่เตรียมแล้วและบันทึก `edit<status>` ใน attempts (2) **เตรียมรูปก่อนส่งทุกรอบ:** โหลดรูปจริง → แปลงเป็น JPEG พื้นขาว (ตัด alpha) ย่อ ≤1024px ผ่าน `convertRefToJpegWhite` (fallback คืนต้นฉบับถ้า decode ไม่ได้) → ใช้ data URL ทั้ง edit และ chat path แทน URL PNG ตรง ๆ · `used_reference` ยึดรูปที่เตรียมได้จริง + คืน `ref_prepared` (3) **client โชว์เหตุจริง:** panel แสดง `mk-gen-ref-prepared` (รูปที่ส่งจริง) + `mk-gen-attempts` (เหตุแต่ละทาง: edit/chat/images ทุกโมเดล) ในบล็อกเตือนเมื่อรูปไม่ถูกใช้
- **เทส:** ใหม่ `r227ReferenceImagePath.test.ts` 6 เคส (เตรียมรูป/edit path/client แสดงเหตุ) · อัปเดตสัญญา `r39*` (chat ใช้ refDataUrls) — ไม่ลดความเข้ม เปลี่ยนเป็นกฎ R227
- **gates (จริง 2026-12-24, รันเต็มผ่าน Task Scheduler):** `npm run lint` **EXIT=0** (0 error · brandNameGuard 814 ไฟล์ · workQueueGuard 32 บล็อก OK) · `npx vitest run` **เต็ม 353 ไฟล์/3,883 ผ่าน EXIT=0** · `npx tsc --noEmit` **EXIT=0** · `npm run build` **✓ EXIT=0**
- **deploy:** EF `image-gen` **v38 ACTIVE** (2026-12-24 07:53:20 UTC · DEPLOY_EXIT=0 · functions list ยืนยัน)
- **NEXT:** Owner LIVE_TEST ตาม WORK_QUEUE R227 (เจน promo แนบรูป PNG โปร่งใส → ต้องไม่ขึ้นเตือนรูปไม่ถูกใช้ หรือเห็นเหตุ attempts ชัดเจนว่า edit/chat/custom พังตรงไหน)

## R226 — 2026-12-24 — เจนภาพการตลาด: บัญชีเมนูประกอบ ≤5 (ไม่จิ้ม = แคตตาล็อกสดทั้งหมด) แทนกฎ 1 เมนู/ภาพ + ปุ่ม ✕ อ่านออกทุกธีมสีภาพ

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **352 ไฟล์/3,879 ผ่าน** · tsc EXIT=0 · build ✓ EXIT=0) · **EF DEPLOYED แล้ว:** image-gen **v37 ACTIVE** @ ivkdfognyiwjcmrhcnwz (2026-12-24 04:05 UTC · functions list ยืนยัน) · LIVE_TEST_PENDING (WORK_QUEUE R226 ใหม่ — ต่อยอด R225 ตามสั่ง Owner รอบทดสอบสด)
- **ตามสั่ง Owner (ภาพ popup หน้าร้าน 2 ใบ + คำสั่ง):** กฎ R225 "1 เมนูต่อภาพ" ไม่เหมาะสม — ภาพประกอบควรหลายเมนูได้ · ถ้าแอดมินไม่เลือกต้องใช้ภาพเมนูจริงที่มีในเว็บทั้งปัจจุบันและอนาคต · ให้จิ้มพภาพเมนูประกอบจากที่มีในเว็บได้สูงสุด 5 ไอเท็ม · ดูประเภทภาพอื่นๆ ให้ด้วย · และปุ่มกากบาท (✕) บางเจนมองไม่เห็นต้องดูธีมสี
- **ต้นเหตุ (พิสูจน์จากโค้ด):** ① ระบบเดิมส่งรูปอ้างอิงได้ใบเดียวเสมอ (`catalogRefUrl || images[-1]`) ทั้งที่ชุดภาพมีถึง 5 รูป และกฎล็อกเมนูเขียนแบบเฉพาะเมนูที่ระบุ จึงขัดสเปกภาพประกอบหลายเมนู ② ปุ่ม `.flad-close` (popup หน้าร้าน) ใช้พื้นดำโปร่ง 10%/ธีมสว่างและขาวโปร่ง 16%/ธีมเข้ม — สีผูกกับธีมเว็บ ไม่ใช่สีภาพที่เจน จึงจมบนภาพบางธีม
- **แก้ข้อ 1 — บัญชีเมนูประกอบ:** type ใหม่ `referenceImageUrls[]` (≤5) + `allowedMenuNames[]` + helpers pure `allReferenceUrls`/`allowedMenuLine` · กฎกลางเปลี่ยนเป็นบัญชีที่อนุญาต (`only dishes from the allowed menu list...` mirror client↔EF) · promo/festival/เว็บ: ภาพประกอบหลายเมนูได้เฉพาะในบัญชี · ไม่จิ้มเลย = ชื่อเมนูจริงจากแคตตาล็อกปัจจุบันทั้งหมด (ดึงสดจาก `catalog` prop ทุกครั้งที่เจน — เมนูเพิ่มอนาคตเข้าบัญชีอัตโนมัติ) · studio/menu คงภาพสินค้าเดี่ยว/1 ชิ้นตามธรรมชาติ ไม่แตะ · panel ขั้น ② เปลี่ยนเป็น toggle จิ้มซ้ำเอาออก สูงสุด 5 + สรุปบัญชี `mk-picked-refs-summary` + ลบรูปในชุดถอดออกจากบัญชี · EF รับ `reference_image_urls`/`allowed_menu_names` แนบหลายรูป pass `with-refs → with-ref → text-only` (fallback รูปเดียวถ้าโมเดลรับหลายรูปไม่ได้) + บัญชีเข้า preset fallback ด้วย
- **แก้ข้อ 2 — ปุ่ม ✕:** `.flad-close` พื้นทึบ `rgba(28,25,23,0.82)` ทุกธีม + ขอบขาว 2px + เงา + ตัว ✕ ขาวหนา 15px ขนาด 32px (เดิม 26px โปร่งพึ่งธีม) อ่านออกบนภาพทุกสีโดยไม่ต้องเดาสีภาพ
- **เทส:** ใหม่ `r226MarketingMenuAccount.test.ts` 8 เคส (บัญชี pure/prompt/EF mirror/UI toggle/CSS) · อัปเดตสัญญาเดิมตามกฎใหม่: `r182*` (used_reference แบบ with-ref/with-refs + กฎบัญชี), `r39*`/`r41*` (passes มี with-refs), `r47*` (บัญชีเมนูประกอบ), `r225*` (ข้อความกฎบัญชี), `r44*` (หัวข้อ picker ใหม่), `themeCss*` (✕ ตัวขาว #FFFFFF/#F5F5F5) — ไม่ลดความเข้ม เปลี่ยนเป็นกฎ R226
- **gates (จริง 2026-12-24, รันเต็มผ่าน Task Scheduler — รอบแรกตกสัญญาเก่า 5 เคส แก้อัปเดตสัญญาแล้วรันใหม่ผ่าน):** `npm run lint` **EXIT=0** (0 error · brandNameGuard 813 ไฟล์ · workQueueGuard 31 บล็อก OK) · `npx vitest run` **เต็ม 352 ไฟล์/3,879 ผ่าน EXIT=0** · `npx tsc --noEmit` **EXIT=0** · `npm run build` **✓ EXIT=0**
- **deploy:** EF `image-gen` **v37 ACTIVE** (2026-12-24 04:05:51 UTC · DEPLOY_EXIT=0 · functions list ยืนยัน)
- **NEXT:** Owner LIVE_TEST ตาม WORK_QUEUE R226 (จิ้ม 3 เมนูประกอบ → ภาพมีเฉพาะ 3 รายการนั้น · ไม่จิ้ม → เฉพาะเมนูในเว็บปัจจุบัน · popup ✕ เห็นชัดทุกภาพ)

## R225 — 2026-12-24 — เจนภาพการตลาด: ล็อกเมนูเฉพาะที่ระบุ (เลิกเมนูมั่วประกอบหลายจาน) + with-ref ไม่ตกเงียบ + ลายน้ำเล็กลง/เว้นโซน CTA + มาสคอตขนาดอิสระ

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม **351 ไฟล์/3,871 ผ่าน** · tsc EXIT=0 · build ✓ EXIT=0) · **EF DEPLOYED แล้ว:** image-gen **v36 ACTIVE** @ ivkdfognyiwjcmrhcnwz (2026-12-24 03:17 UTC · functions list ยืนยัน) · LIVE_TEST_PENDING (WORK_QUEUE R225 ใหม่ — ภาพไลฟ์ต้นเรื่องคือ promo Christmas ที่ AI แต่งโต๊ะรวมหลายเมนู)
- **ตามสั่ง Owner (ภาพ /admin/marketing 4 ใบ + เลือก "แก้ครบ 3 เรื่อง" หลังวิเคราะห์เชิงลึก):** (1) เลือกเมนูให้กลายเป็นพร้อมเจนเมนูเดียว มันเจนหลายเมนูประกอบ — เอาเมนูจากไหนมาประกอบ (2) ลายน้ำทับซ้อน (3) มาสคอตไม่ได้ปรับขนาดให้อยู่จุดเหมาะสม
- **ต้นเหตุ (พิสูจน์จากโค้ด ไม่ใช่คำอธิบายลอย ๆ):** ① กฎ "1 ชิ้น/ห้ามสองจาน" (`SYSTEM_FOOD_SINGLE_*`/`singleProductRule`) ผูกเฉพาะ kind=`studio` — promo/festival/เว็บได้แค่ `LOGO_RULE` ไม่มีกฎล็อกอาหารเลย ② วัตถุดิบที่สกัดจากรูปต้นแบบถูกตัดทิ้งนอก studio/menu (`shouldAutoExtract` คืน false ทันที + UI ซ่อนกล่อง) → promo มีแค่คำสั่งลอย ๆ ③ prompt รูปอ้างอิงบอกแค่วางเป็นองค์ประกอบเด่น ไม่บังคับเฉพาะเมนู ④ EF วน `with-ref → text-only` โดยโมเดลหลักผ่าน images API แบบ text-only ได้ก่อน → ตกเงียบ (เตือนแค่ toast บรรทัดเดียว) ⑤ ลายน้ำ pill คงที่ `0.13×ด้านสั้น ×4.6 ≈ 60%` ไม่มี scrim/เว้นโซน CTA · มาสคอตสูง 1.7×pill ไม่สนพื้นที่ว่างของภาพ
- **แก้ข้อ 1 — ล็อกเมนู:** กฎกลางใหม่ `SYSTEM_MENU_LOCK_RULE` (mirror client↔EFimage-gen ทุกตัวอักษร) ใส่ทุก kind ยกเว้น studio (studio คงกฎ 1 ชิ้นเดิม) · prompt promo/festival/เว็บ + รูปอ้างอิง เข้มขึ้น: "เฉพาะเมนูที่ระบุในคำสั่ง/รูปอ้างอิงเท่านั้น ห้ามเพิ่มจานหรืออาหารอื่น" · เปิดสกัดวัตถุดิบให้ทุก kind ที่มีรูป (ยกเว้นโหมด style) ทั้ง auto-extract + กล่องแก้ไขใน UI + ส่ง `ingredients/appearance` ให้ EF ทุก kind ที่มี reference · **with-ref ไม่เงียบ:** panel แสดง warning block แดง `mk-gen-ref-ignored` ("โมเดลไม่ได้ใช้รูปอ้างอิง — ภาพนี้เจนจากข้อความเท่านั้น") แทน toast จมหาย
- **แก้ข้อ 2 — ลายน้ำ:** pill `0.13 → 0.085` ของด้านสั้น + alpha `0.88 → 0.72` · ถ้ามี CTA (promoCTA/floatingCTA/overlayText) → ยก pill ขึ้นเหนือโซนล่าง 14% ของภาพ (`avoidBottomCtaZone`) กันทับปุ่มที่โมเดลวาด
- **แก้ข้อ 3 — มาสคอต:** ขนาดอิสระจาก pill — คิดจากขนาดภาพจริง (เล็ก 16% · กลาง 24% · ใหญ่ 32% ของด้านสั้น) + clamp กว้างไม่เกิน 35% ของภาพ + อยู่ในกรอบเสมอ · UI เพิ่มช่อง "ขนาดมาสคอตลายน้ำ" (จำ localStorage `bmb:wm-mascot-size` เหมือนตัวมาสคอต)
- **เทส:** ใหม่ `r225MarketingImageLock.test.ts` 9 เคส (กฎล็อกเมนู/prompt/extract/lายน้ำ/CTA/UI) · อัปเดตสัญญาเดิม `r182*` (promo rules = LOGO+LOCK + mirror EF + เคสวัตถุดิบ promo/festival), `r145*` (promo/festival extract = true), `r47*` (watermark call รูปแบบใหม่) — ไม่ลดความเข้ม เปลี่ยนเป็นกฎ R225
- **gates (จริง 2026-12-24, รันเต็มผ่าน Task Scheduler):** `npm run lint` **EXIT=0** (0 error · brandNameGuard 812 ไฟล์ · workQueueGuard 30 บล็อก OK) · `npx vitest run` **เต็ม 351 ไฟล์/3,871 ผ่าน EXIT=0** · `npx tsc --noEmit` **EXIT=0** · `npm run build` **✓ EXIT=0**
- **deploy:** EF `image-gen` **v36 ACTIVE** (2026-12-24 03:17:14 UTC · DEPLOY_EXIT=0 · functions list ยืนยัน)
- **NEXT:** Owner LIVE_TEST ตาม WORK_QUEUE R225 (เจน promo เลือก 1 เมนูจากขั้น ② → ต้องได้เมนูนั้นเมนูเดียว · ตั้ง CTA → ลายน้ำไม่ทับปุ่ม · ลองขนาดมาสคอต 3 ระดับ)

## R222 — 2026-12-23 — ส่งฟรี 2 ชั้น (150฿/2.5กม. + 199฿/3.5กม. แอดมินปรับทั้งคู่) + ปุ่มแชร์พิกัดถาวร + ออกแอพภายนอกแบบง่าย + ลิงก์ Messenger สั้น ~2 บรรทัด

- **สถานะ:** CODE_CLOSED · GATES PASS เต็มเทียบ production (lint EXIT=0 · vitest เต็ม 350 ไฟล์/3,860 ผ่าน · tsc EXIT=0 · build EXIT=0) · CLIENT+EF+MIGRATION 261 **APPLIED production + LEDGER REPAIRED** (Owner apply ผ่าน SQL → probe marker ครบ 3 ตัว + ledger 261=0 = LEDGER DRIFT → `migration repair --status applied 261` → list ยืนยัน 001–261 ต่อเนื่อง) · **EF DEPLOYED แล้ว:** social-ai-worker **v100** + social-location-confirm **v6** @ ivkdfognyiwjcmrhcnwz (2026-12-23 11:57 UTC · EXIT=0 ทั้งคู่ · functions list ยืนยัน ACTIVE) · 259/260 ตรวจแล้ว Remote ครบ (ไม่ใช่ค้าง apply — ตามที่ Owner สงสัย) · LIVE_TEST_PENDING (WORK_QUEUE R222 ใหม่ต่อยอด R216/R219 เดิม ไม่สร้างคู่ซ้ำ)
- **ตามสั่ง Owner (ภาพ 4 จุด + ยืนยันตัวเลือก A):** (1) ระยะส่งฟรีมี 2 ไทร์ — ครบ 150฿ ฟรีเฉพาะ ≤2.5 กม. · ครบ 199฿ ฟรีถึง ≤3.5 กม. · แอดมินปรับยอด+ระยะทั้ง 2 ชั้นเองได้ (2) ปุ่มแชร์ตำแหน่งกดแล้วหาย เช็คระยะต่อไม่ได้ (3) intent ใช้ไม่ได้ ซ้ำซ้อน — อยากได้แบบง่าย "กำลังออกสู่แอพภายนอก" แล้วออกได้เลย (4) ลิงก์ยาวใน Messenger ย่อเหลือ ~2 บรรทัด
- **ข้อ 1 — ส่งฟรี 2 ชั้น:** ใหม่ pure helper กลาง `_shared/freeShippingTiers.ts` (+ mirror client `src/lib/freeShippingTiers.ts`) — `resolveFreeShippingTiers/isFreeShippingAt/nextFreeShippingTier/describeFreeShippingTiers` · ไม่ตั้งชั้นแคบ = เกณฑ์เดียวแบบเดิมเป๊ะ (backward-compatible) · **migration 261** copy `compute_delivery_fee` จาก 257 เป๊ะ แทนบล็อก waiver ด้วยกฎ 2 ชั้นอ่าน 4 คีย์จาก `delivery_policy` (`free_shipping_threshold_narrow/radius_km_narrow/radius_km_wide` + เกณฑ์กว้างเดิม) · ชั้นกว้าง clamp ไม่เกินรัศมีไรเดอร์ร้าน · **แอดมิน:** `DeliveryPolicyPanel` เพิ่ม 3 ช่อง (ชั้นแคบยอด+ระยะ, ชั้นกว้างระยะ) เว้นว่าง=ปิด + validation (คู่กัน/แคบกว่าชั้นกว้าง/ไม่เกินรัศมีร้าน) · ข้อความทุกช่องทางใช้ helper กลาง: `aiDbContext` FREE SHIPPING, `faqContent`, `/check-delivery`, `FloatingCart` (แถบตะกร้าต้องไม่สัญญาชั้นแคบกับคนที่อยู่ไกลเกินระยะแคบ — ใช้ระยะจาก locationStore trusted), `BiteMascot/evaluateUpsell` (opts customerKm+tiers ไม่ส่ง=พฤติกรรมเดิม), worker/confirm EF อ่านชั้นแคบจาก DB จริง + ส่ง `shopRadiusKm` ให้ DATA block
- **ข้อ 2 — ปุ่มแชร์พิกัดถาวร:** `TalkToBite` ถอดเงื่อนไข `...(!hasTrustedPointNow() ? [ปุ่ม] : [])` — ปุ่ม `ttb-share-gps` อยู่เสมอ (กดซ้ำ=ขอพิกัดใหม่ทับ/เช็คซ้ำได้) · ข้อความ GPS ปฏิเสธชี้ปุ่มที่เห็นจริงในแชทนี้
- **ข้อ 3 — ออกแอพภายนอกง่าย:** ถอดปุ่ม intent ออกจาก UI สำรอง `InAppBrowserNotice` (หลักฐาน R76/R79/R81 ชัด FB WebView ไม่ dispatch `intent://`) เหลือ helper `externalBrowserIntentUrl` ไว้เฉพาะเทส r57/r76 คุมสัญญา · banner หลักข้อความสั้นบรรทัดเดียว "กำลังออกสู่แอพภายนอก" (รายละเอียดยังอยู่ใน guide ปุ่มคัดลอก ไม่สอนยาวซ้ำ)
- **ข้อ 4 — ลิงก์สั้น ~2 บรรทัด:** **ต้นเหตุ = `t` (summary ไทยยาว ~90 ตัว) ใน `?s=` ทำให้ base64 บวม** → ใหม่ `?s=<token ตรง ๆ>` (UUID) ไม่ห่อ JSON · `decodeSocialContextParam` รับทั้ง 2 รูปแบบ (ตรวจ JSON v1 ก่อน ไม่งั้นถือเป็น token ตรง — ลิงก์เก่าในแชทยังเปิดได้) · footer เหลือ 2 บรรทัด · token เช็กระยะ TTL 15 นาที → **24 ชม.** (worker)
- **เทส:** ใหม่ `r222FreeShippingTiers.test.ts` 19 เคส (helper 2 ชั้น/backward-compat/สิทธิ์รายระยะ 1.9/3.0/3.6 · SQL 261 · แผงแอดมิน · อัปเดตสัญญา `r216CheckDelivery` 3 จุด (ประโยค helper กลาง/ปุ่มถาวร/?s= token ตรง) + `r67Contracts` fixture 3 ฟิลด์ใหม่) · targeted รวม **245/245** (r222+r216+r199+bootstrap+r67+bite+r46+r57+r76+r79+r213+r219+r44+f-b3+handoff+intake+crossAi)
- **gates (จริง 2026-12-23/24):** targeted ชุดแรก 17 ไฟล์/245 ผ่าน · build รอบแรก ✓42.44s → รอบยืนยันเต็มเทียบ production (Owner สั่งเคลียร์สเตจ+เทสทั้งหมดก่อน commit): `npm run lint` **EXIT=0** (0 error · brandNameGuard 811 ไฟล์ · workQueueGuard 30 บล็อก) · `npx vitest run` **เต็ม 350 ไฟล์/3,860 ผ่าน EXIT=0** · `npx tsc --noEmit` **EXIT=0** · `npm run build` **✓ EXIT=0** — ผ่าน Task Scheduler (child process ตรง ๆ ถูก kill ตามบทเรียน R220)
- **deploy ตามคำสั่ง Owner รอบถัดไป (2026-12-23):** `migration list --linked` ชี้ 259/260 Remote ครบ · 261 Remote ว่างแต่ schema มีจริง (LEDGER DRIFT) → probe ผ่าน Management API (`pg_get_functiondef` มี marker `free_shipping_threshold_narrow`/`R222 FREE-SHIPPING 2 TIERS`/`v_wide_radius` ครบ + ledger_261=0) → `migration repair --status applied 261` (ledger-only ไม่ re-run SQL) → list ยืนยัน 001–261 ต่อเนื่อง · deploy EF 2 ตัวผ่าน Task Scheduler: WORKER_EXIT=0 / CONFIRM_EXIT=0 → `functions list` ยืนยัน v100/v6 ACTIVE 2026-12-23 11:57 UTC · หมายเหตุ: `supabase db dump` ใช้ Docker (เครื่องนี้ไม่มี daemon) จึง probe ผ่าน Management API แทนตามกฎ §18.4
- **NEXT:** แอดมินตั้งชั้นแคบที่ศูนย์ขนส่ง (150/2.5 ตามยืนยัน) → LIVE_TEST ตาม WORK_QUEUE R222
- **ไฟล์:** ใหม่ `supabase/migrations/261_free_shipping_tiers_r222.sql` · `_shared/freeShippingTiers.ts` · `src/lib/freeShippingTiers.ts` · แก้ `platformConfig.ts`/`platformConfigBootstrap.ts`/`DeliveryPolicyPanel.tsx`/`aiDbContext.ts`/`faqContent.ts`/`CheckDeliveryPage.tsx`/`FloatingCart.tsx`/`BiteMascot.tsx`/`useBiteAIStore.ts`/`TalkToBite.tsx`/`InAppBrowserBanner.tsx`/`InAppBrowserNotice.tsx`/`socialHandoff.ts`/`geocodePlace.ts`/`social-ai-worker`/`social-location-confirm` · เทส `r222*`+`r216*`+`r67*`

## LIVE TEST VERIFIED — 2026-12-22 — Owner ทดสอบ live ผ่านครบ + ปิดงาน (R209 · R150 · R204 · T-E · R212 · R206 · R152 · R179 · R197 · T-D)

- **สถานะ:** LIVE_VERIFIED · CLOSED · **(R166-P7 = PARTIAL: ผ่านเฉพาะ single-brand ยังไม่เทสข้ามแบรนด์)**
- **ตามสั่ง Owner (2026-12-22):** ทดสอบ live บน production แล้วผ่านครบตามรายการที่แจ้ง
- **หลักฐาน:** WORK_QUEUE → Test Execution Log 2026-12-22 (ตารางบันทึกผล) + ลบบล็อกงานที่ผ่าน 10 รายการออกจากคิวแล้ว (R209/R150/R204/T-E/T-D/R212/R206/R152/R179/R197)
- **NEXT:** R166-P7 ยังรอเทสข้ามแบรนด์ (เช่น ?brand=crymebaby) ตาม WORK_QUEUE
## R221 — 2026-12-22 — เสริม cooldown 350ms + deadzone 2px ป้องกันวงวน toggle hide-on-scroll (ต่อยอด R220)

- **สถานะ:** CODE_CLOSED · GATES PASS · CLIENT-ONLY · ไม่มี migration/EF · LIVE_TEST_PENDING (WORK_QUEUE R220)
- **ตามสั่ง Owner:** บาร์ด้านบนหาย/ซ้อน (กระพริบ) ทุกหน้าหลังเลื่อนจอเร็ว/ช้า — R220 แก้ backdrop-filter compositing แล้ว แต่บนเครื่องที่ layout ยุบ/ขยายบาร์เอง (height toggle) browser ยัง clamp scrollY เอง → scroll event ที่ "ลดลง" หลัง toggle ทำให้เปิด/ปิดบาร์วนไม่รู้จบ = วงวน toggle hide-on-scroll
- **ต้นเหตุ (พิสูจน์จากโค้ด):** `src/components/layout/Layout.tsx` handleScroll คัดสินทิศทางทุกเฟรมที่ layout เองจุดชนวน (แถบยุบ 64px → document สูงหาย → browser ปรับ scrollY → y ลดลง → โค้ดเข้าใจว่าเลื่อนขึ้น → เปิดบาร์ → ผู้ใช้ยังเลื่อนลง → ยุบอีก…)
- **แก้ (design คงเดิม):** 
  1. `let settleUntil = 0` — cooldown 350ms หลัง toggle แต่ละครั้ง
  2. `if (now < settleUntil) { ... lastScrollRef.current = y; return }` — เมินการตัดสินทิศทางช่วง cooldown แต่ sync lastScroll ทุกเฟรม (ห้ามข้าม — baseline จริงของรอบถัดไป)
  3. deadzone 2px: `y > lastScrollRef.current + 2 && y > threshold` ก่อนยุบ / `y < lastScrollRef.current - 2` ก่อนเปิดกลับ — กัน jitter จาก trackpad/max()
  4. `headerHiddenRef.current` + setState พร้อมกันทุกกิ่ง — กัน state เก่าใน closure
- **เทสใหม่ `r221HeaderToggleLoop.test.ts` 4 เคส — ครบ pattern ที่ระบุ (`let settleUntil = 0`, `if (now < settleUntil)`, `settleUntil = now + 350`, `lastScrollRef.current = y`, `y > lastScrollRef.current + 2 && y > threshold`,ฯลฯ) · header hidden โหมดยังครบเดิม (threshold 100, wrapper height 0)
- **gates (จริง 2026-12-22):** `npm run lint` 0 error (brandNameGuard 808 ไฟล์ · languageSanity · workQueueGuard OK) · `npm test` เต็ม **349 ไฟล์ / 3,841 ผ่าน** (r221HeaderToggleLoop 4/4) · `npm run build` OK (tsc --noEmit clean + gate_build BUILD_EXIT=0 กับ Layout.tsx เวอร์ชันเดียวกัน)
- **หมายเหตุกระบวนการ:** child process ที่ spawn ตรง ๆ (`start` / node spawn detached) ถูก kill ทันทีที่ tool call จบ — ปล่อย batch gates ผ่าน **Task Scheduler** (`launch_gates.ps1` → Register-ScheduledTask + Start-ScheduledTask) จึงรันต่อจนจบได้
- **NEXT:** Owner LIVE_TEST: เลื่อนจอทุกหน้า (ธีมเข้มคือจุดเคยวูบ) → บาร์ด้านบนนิ่ง ไม่มีวูบอีก · header ยังยุบเมื่อเลื่อนลง และเปิดกลับเมื่อเลื่อนขึ้นตามเดิม

## R220 — 2026-12-21 — แก้บาร์ด้านบนกระพริบตอนเลื่อนจอ (ทุกหน้าทุกอุปกรณ์) — ต้นเหตุจริงคือ backdrop-filter compositing ไม่ใช่ animation

- **สถานะ:** CODE_CLOSED · GATES PASS · CLIENT-ONLY · ไม่มี migration/EF · LIVE_TEST_PENDING (WORK_QUEUE R220)
- **ตามสั่ง Owner:** "ไม่หายนะเห็นไหมในรูป ฮาร์ดรีเฟรช เคลียร์แคชหมดแล้ว" + ชี้ตำแหน่งชัด: "เป็นเฉพาะส่วนของบาร์ด้านบน ทุกหน้าทุกอุปกรณ์ (บาร์ที่มีโลโก้ฮีโร่ มีปุ่มเสียง ปุ่มธีม) เลื่อนไปตรงไหนส่วนนี้ก็กระพริบตลอด" — R217 (ปิด animation ผ่าน prefers-reduced-motion) ไม่ช่วย = ต้นเหตุไม่ใช่ CSS animation
- **ต้นเหตุ (พิสูจน์จากโค้ด):** แถบดังกล่าว = sticky header (`Layout.tsx` wrapper sticky top-0 + overflow-hidden + ยุบ height ตอน scroll) โดยตัว header เป็น `.glass-surface` — ธีมเข้มใส่ `backdrop-filter: blur(16px)` ทับภาพพื้นหลัง fixed (`.site-background__img` = `filter: blur(16px)` + `transform: scale(1.06)`) → ทุกเฟรมตอนเลื่อนจอ backdrop ถูก re-raster แล้ว compositing พังเป็นระยะ = แถบวูบ (บั๊ก Chrome/Safari ที่พบบ่อย · เกิดทุกอุปกรณ์ · motion เกี่ยวเป็นศูนย์)
- **แก้ (design คงเดิมทุกอย่าง):**
  1. `index.css` — ดันแผ่น glass ขึ้น compositing layer ของตัวเอง: `html[data-theme='dark'|'graphite'] .glass-surface { transform: translateZ(0) }` = วิธีมาตรฐานกัน sticky backdrop-filter วูบ (ครอบ header + BottomNav ด้วย)
  2. `index.css` — ถอด `transform: scale(1.06)` ออกจาก `.site-background__img` (transform บนเลเยอร์ fixed ที่ถูกใช้เป็น backdrop = ตัวจุดวูบ) → ขยายขอบด้วย `inset: -48px` แทน (bleed พอสำหรับ blur 16px ภาพไม่เปลี่ยน) · ลบกฎ reduce-motion `transform: none` ที่เหลือเป็น dead code
  3. เทสใหม่ `r220HeaderGlassFlicker.test.ts` 4 เคส — fix อยู่ครบ · ฟีเจอร์ header ยุบตอนเลื่อนยังครบ (sticky + overflow-hidden + height toggle) · R217 ยังไม่ถูกทำพัง
- **gates (จริงทั้งหมด 2026-12-21, เทียบ CI ทุกขั้น):** `npm run lint` 0 error (brandNameGuard 807 ไฟล์ · languageSanity · workQueueGuard OK) · `npm test` เต็ม **348 ไฟล์ / 3,837 ผ่าน** · `npm run build` OK (BUILD_EXIT=0)
- **หมายเหตุกระบวนการ (สำคัญกับรอบหน้า):** child process ที่ spawn ตรง ๆ (`start` / node spawn detached) ถูก kill ทันทีที่ tool call จบ — ปล่อย batch gates ผ่าน **Task Scheduler** (`launch_gates.ps1` → Register-ScheduledTask + Start-ScheduledTask) จึงรันต่อจนจบได้
- **NEXT:** Owner LIVE_TEST: รอ CI + Cloudflare Pages deploy เสร็จ → เลื่อนจอทุกหน้า (ธีมเข้มคือจุดเคยวูบ) → บาร์ด้านบนต้องนิ่ง

---

## R219 — 2026-12-21 — พิน Google Maps / พิกัดล้วน → เช็คระยะ+ค่าส่งจริงทุกช่องทาง (Messenger + เว็บ) · ปิดการตอบเลี่ยม "รอทีมงานวัดระยะ" + ห้ามแต่งโปรเอง

- **สถานะ:** CODE_CLOSED · GATES PASS · **deploy EF แล้วจริง (AI deploy 2026-12-21: social-ai-worker + channel-webhook @ ivkdfognyiwjcmrhcnwz — WORKER_EXIT=0 / WEBHOOK_EXIT=0 · _shared/geocodePlace.ts ใหม่ถูก upload ไปด้วย)** · CLIENT+EF · ไม่มี migration · LIVE_TEST_PENDING (WORK_QUEUE R219)
- **ตามสั่ง Owner:** "บริบทเอไอไม่ถูกต้องและลิงก์แมพใช้งานไม่ได้...เรามี 2 ไทร์ 150 บาท 2.5 km และ 199 บาท 3.5 km ห้ามฮาร์ดโค้ด แอดมินปรับเองได้ด้วยไม่ใช่เหรอ ไหนจะตอบผิดอีก แล้วมันต่อเนื่องกันด้วยรึเปล่า" — ภาพจริง 2 ภาพ: (1) Messenger ลูกค้าส่ง dropped pin (maps.app.goo.gl) แล้วพิมพ์ "เช็คระยะหน่อย / ตรงนี้ห่างจากร้านกี่โล" → บอตตอบ "รอทีมงานวัดระยะให้นะครับ" + แต่งโปรเอง ("ส่งได้ตลอดเวลา ไม่มีรอบส่ง" — เท็จ) (2) เว็บถาม "เช็คค่าส่งจากพินดิ" → ชี้ปุ่มแชร์ตำแหน่งทั้งที่พินถูกส่งไว้แล้ว
- **ต้นเหตุ 3 จุด (พิสูจน์จากโค้ด):** (1) worker ไม่มีการแปลงลิงก์ Google Maps เลย — extractPlaceQuery พา URL ไป geocode ชื่อสถานที่ → หาไม่เจอ → point=null → DELIVERY CHECK ว่าง → AI ตอบเลี่ยม+แต่งโปร (2) พินถูกส่ง "แยกข้อความ" ก่อนคำถาม — runDeliveryCheck เห็นเฉพาะข้อความปัจจุบันจึงไม่เห็นลิงก์ที่ส่งไว้ก่อนหน้า (3) channel-webhook ดรอป Messenger location attachment ทิ้ง + เว็บไม่มีทางยืมพิกัดจากประวัติข้ามช่องทาง
- **แก้:**
  - **`_shared/geocodePlace.ts`** — เพิ่ม 6 helpers (pure ยกเว้นขยายลิงก์): `extractMapUrls` · `parseMapCoordsFromUrl` (@lat,lng / ?q= / ?ll= / !3d!4d / %2C · ทุกจำนวนทศนิยม · validate ช่วงพิกัด · 0,0 = null) · `parseBareCoordsFromText` ("(พิกัดจาก Messenger: lat,long)" + lat,lng ล้วน ≥3 ทศนิยม) · `expandShortMapLink` (ขยายลิงก์ย่อ redirect-follow **server-side เท่านั้น** — เบราว์เซอร์ขยายไม่ได้เพราะ CORS · timeout 6s) · `resolveMapPointFromText` · **ZERO-FAKE: parse/ขยายล้ม = null ห้ามเดาพิกัด · ห้าม hardcode ไทร์** — ค่าส่งยังมาจาก compute_delivery_fee (ตาราง delivery_zones ที่แอดมินตั้ง ณ เวลานั้น) เท่านั้น
  - **`social-ai-worker`** runDeliveryCheck: ลิงก์/พิกัดในข้อความมาก่อน geocode ชื่อสถานที่เสมอ + ใหม่ `findRecentThreadMapPoint` — ยังไม่มีพิกัด = ย้อนดูแชท 10 ข้อความล่าสุดของผู้ส่งคนเดียวกัน (แหล่งเดียวกับ fetchRecentThread) หา "พินที่เคยส่ง" (เจอ = ใช้ + ไม่ผูกกับชื่อสถานที่ในข้อความปัจจุบัน) · กฎข้อ 8 เสริม: ถ้า DELIVERY CHECK บอกยังไม่มีพิกัด/คำนวณไม่ได้ = ตอบตามบล็อกนั้นเท่านั้น — **ห้ามแต่งเรื่องโปร/เวลาเปิด/รอบส่งเอง ห้ามบอกว่า "รอทีมงานวัดระยะ"**
  - **`channel-webhook`** parseEvent: Messenger location attachment (payload.coordinates) เดิมดรอปทิ้ง → ต่อท้าย content "(พิกัดจาก Messenger: lat,long)" — worker + timeline ข้ามช่องทางอ่านต่อได้
  - **เว็บ `TalkToBite`**: วางลิงก์ Maps เต็ม = trusted 'manual' ทันที (พิกัดใหม่ทับเดิมได้) · วางลิงก์ย่อ = บอกตามจริงว่าเบราว์เซอร์ขยายไม่ได้ + ชี้ปุ่ม "📍 แชร์ตำแหน่งปัจจุบันของฉัน"/URL เต็ม (ไม่ตอบเงียบ ไม่เดา) · ใหม่ `maybeRestorePinFromTimeline` — ยืมพิกัดล่าสุดจาก server timeline (Messenger/FB) เมื่อยังไม่มีพิกัด = **ต่อเนื่องข้ามช่องทาง** (ต้องล็อกอินบัญชีเดียวกัน)
- **เทส:** ใหม่ `r219MapPinDelivery.test.ts` 16 เคส (parse ทุกรูปแบบ + 0,0/ว่าง=null · ลิงก์ย่อ inject fetchFn + นับ network call · ขยายล้ม=null · marker attachment · buildDeliveryCheckLines อ้าง server ไม่มีไทร์ hardcode · สัญญาซอร์ส worker/webhook/เว็บ)
- **gates (จริงทั้งหมด 2026-12-21, เทียบ CI ทุกขั้น):** `npm run lint` 0 error (brandNameGuard 806 ไฟล์ · languageSanity · workQueueGuard OK) · `npm test` เต็ม **347 ไฟล์ / 3,833 ผ่าน** · `npm run build` OK (BUILD_EXIT=0)
- **NEXT:** Owner LIVE_TEST ตาม WORK_QUEUE R219 (Messenger พินแยกข้อความ / attachment · เว็บยืมพิกัดข้ามช่องทาง · แอดมินแก้โซนแล้วบอตตามทันที) · **หมายเหตุ: Edge Functions ไม่ถูก deploy อัตโนมัติโดย CI — แก้ EF เมื่อไหร่ต้อง `supabase functions deploy` เองเสมอ**

---

## R218 — 2026-12-21 — PWA auto-reload เมื่อ build ใหม่ activate (กัน "build เก่าค้าง" ถาวร) + เก็บกวาด orphan CSS

- **สถานะ:** CODE_CLOSED · GATES PASS · CLIENT-ONLY · เชื่อมโยง R217 (Owner ทดสอบ Reduce Motion แล้วรายงาน "ยังไม่หาย" พร้อมภาพเนื้อหาแฟลชหายเห็นพื้นหลังเบลอ)
- **ต้นเหตุพิสูจน์ชี้ขาด:** fetch CSS production จริง (`/assets/index-BnMA7a_U.css`) — มี `@media (prefers-reduced-motion:reduce){*,:before,:after{transition:none!important;animation:none!important}}` ครบ · `0.01ms` = **0 จุด** → โค้ดบนเซิร์ฟเวอร์ถูกต้อง แต่เบราว์เซอร์วิ่ง **build เก่าจาก SW precache** (หลัง deploy ต้องรีเฟรช 2 รอบ: รอบแรก SW เก่ายังเสิร์ฟไฟล์เก่าขณะ SW ใหม่ install/activate เบื้องหลัง) — รอบที่ 3 ที่ Owner เจอปัญหาชั้นนี้ (R92 · OWNER FIX 2026-10-26)
- **แก้ (`main.tsx`):** ถ้าหน้าโดน SW เดิมควบคุมอยู่แล้ว (`navigator.serviceWorker.controller` ไม่ใช่ null = สถานการณ์ UPDATE ไม่ใช่ install แรก) เมื่อ SW ใหม่ activate+claim tab → `controllerchange` → reload อัตโนมัติครั้งเดียว (flag กัน loop) · ลบ `components/VoiceInterface.css` (orphan จาก cleanup R217 — VoiceInterface.tsx ถูกลบไปแล้ว ไม่มีใคร import)
- **gates:** lint 0 error · vitest เต็ม 346/3,817 ผ่าน · build OK · commit `b7a74996` พุชแล้ว (CI ตรวจอัตโนมัติ) · **NEXT:** Owner ล้างแคชครั้งเดียว (Empty Cache & Hard Reload) — ตั้งแต่ deploy ถัดไปแท็บที่เปิดค้างจะรีโหลดเอง ไม่ต้องรีเฟรชเองอีก

---

## R217 — 2026-12-21 — แก้ CI + Cloudflare Pages build แดง: tsc error คิวอนุมัติ (typeIcon/typeLabel) + prefers-reduced-motion ปิด animation ทั้งระบบ

- **สถานะ:** CODE_CLOSED · GATES PASS (เทียบ CI ทุกขั้น) · CLIENT-ONLY ไม่มี migration/EF · LIVE_TEST_PENDING เฉพาะ visual (Reduce Motion)
- **ต้นเหตุพิสูจน์จากหลักฐาน CI จริง (ไม่ใช่ปัญหาชั่วคราว):** GitHub Actions run #1310 (commit 1c648cc6) + Cloudflare Pages check = **`tsc` exit 2** — annotations ระบุ `src/pages/admin/AdminMarketing.tsx:591:50 / 592:49` "Element implicitly has an 'any' type because expression of type 'string' can't be used to index type '{ post; promotion; banner; announcement }'" (object literal ไม่มี index signature แต่ index ด้วย `ct: string`) · error เดียวกันนี้ฆ่าทั้ง CI และ Cloudflare Pages เพราะทั้งคู่รัน `tsc && vite build` · แก้ความเข้าใจเดิมจาก BUILD_STATUS.md (เดาว่า transient) — ไม่จริง
- **แก้:** (1) `typeIcon`/`typeLabel` ใน AdminMarketing ประกาศเป็น `Record<string, string>` — พฤติกรรม UI + fallback 'เนื้อหาอื่นๆ'/'📄' ไม่เปลี่ยนแม้แต่ตัวอักษร (2) `index.css` บล็อก universal `@media (prefers-reduced-motion: reduce)` เปลี่ยนจาก `animation-duration/transition-duration: 0.01ms !important` → **`animation: none !important; transition: none !important;`** — ปิดตายทั้งระบบ (เดิม animation ยังวิ่งแวบ 0.01ms = ต้นเหตุ flicker ยังเกิดได้)
- **gates จริงทั้งหมด (2026-12-21, เทียบ CI ทุกขั้น):** `npm run lint` 0 error (30 warning เดิม · brandNameGuard 808 ไฟล์ OK · languageSanity OK · workQueueGuard 36 บล็อก OK) · `npm test` เต็ม **346 ไฟล์ / 3,817 ผ่าน (0 unhandled)** · `npm run build` = tsc 0 error + vite build OK (PWA v1.3.0, precache 183 entries)
- **ไฟล์:** `src/index.css` · `src/pages/admin/AdminMarketing.tsx` · ลบไฟล์ชั่วคราวระหว่างวินิจฉัย `BUILD_STATUS.md` / `plans/` (จุดเวลาเก่า เนื้อหาถูกแทนที่ด้วยเอกสาร canonical นี้)
- **NEXT:** Owner ตรวจ Cloudflare Pages deploy หลัง push ต้องเขียว + (ถ้าเปิด "ลดการเคลื่อนไหว" ใน OS) ตรวจหน้าเว็บไม่มี animation ใด ๆ — ดู WORK_QUEUE R217

---

## R216 — 2026-12-20 — เช็กระยะ/ค่าส่ง/สิทธิ์โปรส่งฟรี ทุกช่องทาง (Dynamic Multi-Tenant) — Talk to Bite GPS + หน้า /check-delivery + อัปเกรด Messenger Bot

- **สถานะ:** CODE_CLOSED · GATES PASS · CLIENT-ONLY ฝั่ง DB (ไม่มี migration — ใช้ตาราง/RPC เดิม) · **deploy EF แล้วจริง 2026-12-20 (Owner อนุมัติ):** social-ai-worker + social-location-confirm @ ivkdfognyiwjcmrhcnwz (+ config.toml `[functions.social-location-confirm] verify_jwt=false` — แก้ 401 ตอนหน้าเว็บยิง confirm) · **ทดสอบผ่านจริงบน production + e2e เว็บ 14/14** · LIVE_TEST_PENDING เฉพาะข้อความจริงเข้าแชท Messenger จาก Owner (WORK_QUEUE R216 ขั้น 4/5) + แอดมินแก้ config ทดลอง (ขั้น 6)
- **สั่งงาน (Owner):** กฎเหล็ก = NO REWRITE (ต่อยอดของเดิมเท่านั้น) + NO HARDCODING ตัวเลขระยะ/ค่าส่ง/โปร (AI ดึงค่าล่าสุดจาก DB/Admin Config ของสาขาหลัก/ผู้เช่า Dynamic เสมอ — แอดมินแก้หลังบ้าน AI ทุกช่องทางตอบตามใหม่ทันทีโดยไม่แก้โค้ด) · แก้ปัญหาลูกค้ากดปุ่มแชร์โลเคชั่นในแชท Messenger ธุรกิจไม่ได้ (มีแค่ปุ่มกล้อง) + แชทเว็บต้องไปถึง /checkout ก่อนถึงเช็กระยะได้ + บอตเคยตอบ "ต้องถามทีมงานก่อน"
- **รายงานตรวจระบบเดิม (ตามสั่ง ก่อนแก้โค้ด):** AI Entry Point = `aiService.ts` (SYSTEM_PROMPT + R213 DELIVERY QUOTE จาก locationStore) · `aiDbContext.ts` (ตารางโซน scope ตาม resolveActiveTenantId) · `social-ai-worker/index.ts` (BITE_MESSENGER_SYSTEM + shopContext ที่มีบล็อก DELIVERY SERVICE แล้วตั้งแต่ R213) · Multi-Tenant = `tenantScopedReads.ts` (resolvedBrandStore — หน้าลูกค้าไม่มี slug URL → micro-page ใช้ `/check-delivery` และ resolve tenant เหมือนหน้าอื่น) · Config แอดมิน = ศูนย์ขนส่ง (delivery_zones) + `DeliveryPolicyPanel` (delivery_policy: max_service/ส่งฟรี) · Server authority = `compute_delivery_fee_rpc` (migration 020/114/127/255 — ครัวจาก business_settings.kitchen_location + waiver ส่งฟรี) · ชิ้นเดิม reuse = DistanceChecker/DeliveryMapPicker (ปักหมุด+ค้นชื่อที่อยู่ ทำงานใน FB WebView)/locationStore (checkout อ่านค่าต่ออัตโนมัติ)/googleMaps.geocodeAddress/handoff token ?s= (F-B3 — ห้าม PSID ดิบใน URL)
- **แก้:**
  - **① เว็บ Talk to Bite:** ปุ่มใหม่ "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ในแถบ quick actions (แสดงเมื่อยังไม่มีพิกัด trusted) → `getCurrentPosition` → locationStore (trusted 'gps') → ส่งเช็คค่าส่งทันที — AI ตอบด้วย DELIVERY QUOTE (R213) โดยไม่ต้องพาไป /checkout ไม่ต้องมีตะกร้า · **พิมพ์ชื่อสถานที่ได้** ("ค่าส่งถึงหน้าโลตัส จันทบุรี") — `maybeGeocodeDeliveryPlace` ใช้ geocodeAddress (เดิม R81-B5) แปลงเป็นพิกัดก่อนส่ง AI (trusted 'manual' เหมือนปักหมุด · แปลงไม่ได้ = ปล่อยให้ AI ถามต่อ ห้ามเดา) · พิกัดติดไป /checkout อัตโนมัติ (ไม่ต้องปักหมุดซ้ำ) · SYSTEM_PROMPT เพิ่มกติกา: ยืนยันสิทธิ์จาก context ได้ทันที **ห้ามตอบ "ต้องถามทีมงานก่อน"** เมื่อมี QUOTE/FREE SHIPPING
  - **② Free shipping เข้า AI context (เว็บ):** `aiDbContext` อ่าน `business_settings.delivery_policy` → บรรทัด "FREE SHIPPING (ตามที่แอดมินตั้ง — ใช้จริงที่ checkout): สั่งครบยอด X฿ ขึ้นไป = ส่งฟรี" หรือ "ยังไม่เปิดใช้ (ห้ามสัญญาส่งฟรี)" — ค่าเดียวกับ waiver ที่ compute_delivery_fee ใช้จริง (migration 255)
  - **③ หน้าใหม่ในระบบเดิม `/check-delivery` (CheckDeliveryPage):** หน้าเดียวจบ ไม่ต้องล็อกอิน/ตะกร้า — ปุ่ม GPS + DeliveryMapPicker (เลื่อนปักหมุด/ค้นชื่อที่อยู่/พิกัดเอง — เผื่อ FB In-App บล็อก GPS) + DistanceChecker (ค่าส่งจาก server RPC จริง) + บรรทัดส่งฟรีจาก delivery_policy + ยืนยันพิกัด → locationStore (checkout ใช้ต่อ) + มี `?s=` token (ลิงก์จากแชท) → ยิง EF social-location-confirm → สรุปผลโชว์บนหน้า + ส่งเข้าแชท Messenger อัตโนมัติ + CTA "ไปเลือกเมนูสั่งอาหาร" → /menu · route + SeoHelmet meta ลงทะเบียนครบทั้งสอง Routes block
  - **④ Messenger Bot อัปเกรด (social-ai-worker):** จับ intent ค่าส่ง/ระยะ/ส่งฟรี/พิกัด (`DELIVERY_INTENT_RE`) → `runDeliveryCheck`: พิมพ์ชื่อสถานที่ → geocode (ใหม่ `_shared/geocodePlace.ts` — Nominatim OSM ไม่ต้องมี key · จำกัด countrycodes=th · ล้ม = ไม่มีพิกัด ห้ามเดา) → `compute_delivery_fee_rpc` (service role — ค่าเดียวกับตอนสั่งจริง) → อ่าน delivery_policy (ส่งฟรี) + kitchen_location (ระยะ) → แทรกบล็อก "DELIVERY CHECK (DATA — ตอบจากนี้เท่านั้น ห้ามเดา ห้ามบอกว่าต้องถามทีมงานก่อน)" เข้า context + footer ลิงก์ระบบ "📍 เช็กระยะจากพิกัดของคุณเอง: biteme-baby.com/check-delivery?s=<opaque token>" (token เดิม migration 245 15 นาที — ไม่ consume ลิงก์ตะกร้ายังใช้ได้) · พรอมป์เพิ่มกติกา: ยืนยันสิทธิ์ทันที ห้ามตอบ "ต้องถามทีมงานก่อน" เมื่อมี DATA + เสนอ 2 ทางเลือก (ลิงก์เช็กระยะ / พิมพ์ชื่อหมู่บ้าน-ซอย-จุดสังเกต) + ห้ามเขียนลิงก์เอง + โทน "ครับ"
  - **⑤ EF ใหม่เล็ก `social-location-confirm`:** POST {token?, latitude, longitude, addressDetail?} — token (ไม่ consume) → PSID → RPC fee จริง → สรุปผลภาษาลูกค้า (`buildDeliveryCheckCustomerText`) → ยิง Graph API เข้าแชท (META_PAGE_ACCESS_TOKEN pattern เดิม) + คืน summary ให้หน้าเว็บโชว์ทันที · token หมดอายุ/ไม่มี = ไม่ส่งแชท (หน้าเว็บยังโชว์ผล) · ไม่ echo PSID
  - **สัญญาที่อัปเดตตามงาน:** G6-21 (แบน mutation ฝั่ง delivery/payments/inventory เฉพาะจุด — worker อ่านค่าส่งผ่าน RPC READ-only ได้ตามสั่ง Owner · ห้ามเขียน delivery_zones ทุกรูปแบบยังคงอยู่) · R104 (1 reply = 1 ลิงก์ระบบ — +deliveryFooter นับเป็นลิงก์ระบบ) · R213 (กฎ "ขอพิกัด" อัปเกรดเป็นปุ่มแชร์ตำแหน่งในแชท — Owner เลิกกฎ "ต้องไป /checkout ก่อน")
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r216CheckDelivery.test.ts` 22 เคส (pure geocode/extract/summary/footer + NO-HARDCODE ตัวเลข · worker intent/RPC/DATA/ลิงก์/พรอมป์ · confirm token→PSID→RPC→Graph · หน้าเว็บ GPS/แผนที่/fee/ส่งฟรี/token/CTA · aiService/aiDbContext กติกาใหม่ · route ทั้งสอง block)
- **ไฟล์:** ใหม่ `supabase/functions/_shared/geocodePlace.ts` · `supabase/functions/social-location-confirm/index.ts` · `src/pages/CheckDeliveryPage.tsx` · แก้ `social-ai-worker/index.ts` · `src/lib/aiService.ts` · `src/lib/aiDbContext.ts` · `src/components/ai/TalkToBite.tsx` · `src/App.tsx` · `src/lib/seo.ts` · **ไม่แตะ:** DB/migration/RPC/EF อื่น/R213-R215 เดิม/timeout guards
- **gates (จริงทั้งหมด 2026-12-20):** `npx tsc --noEmit` 0 error · `npx vitest run` เต็ม **346 ไฟล์ / 3,817 ผ่าน (0 unhandled)** · `npm run build` OK · `npm run lint` 0 error (brandNameGuard 808 ไฟล์ / languageSanity / workQueueGuard 36 บล็อก OK)
- **NEXT:** Owner LIVE_TEST เฉพาะข้อความจริงเข้าแชท Messenger (WORK_QUEUE R216 ขั้น 4/5 — ฝั่งระบบทดสอบแทนไม่ได้) + แอดมินแก้ config ยืนยัน AI ตามทันที (ขั้น 6)

---

## R215 — 2026-12-19 — โฟลตติ้งภาพเจนสะอาดตา (ไม่ชี้ชื่อไฟล์/ไม่ป้าย "ภาพ AI") + มาสคอตประกอบกำหนดขนาด/ตำแหน่งได้ + หน้าโปรโมชั่นเห็นภาพครบทุกใบ

- **สถานะ:** CODE_CLOSED · GATES PASS · CLIENT-ONLY (ไม่มี migration/EF — config JSONB เดิม) · LIVE_TEST_PENDING (WORK_QUEUE R215 — ทดสอบบนเว็บจริงตามสั่ง Owner)
- **สั่งงาน (Owner จากหน้าเว็บจริง biteme-baby.com/shop 3 ข้อ):** (1) โฟลตติ้งที่มีภาพเจน — ไม่ต้องแสดงชื่อภาพที่เจน (wm-…webp / gen-…png) และป้าย "ภาพ AI" (2) มาสคอตที่ประกอบตอนเจน — เพิ่มกำหนดขนาดและตำแหน่งให้เหมาะสมกับภาพที่เจน (3) กดลิงก์ไปต้องเห็นตามที่แสดง + ที่มีทั้งหมด พร้อมให้ใช้ได้
- **แก้:**
  - **① ซ่อนชื่อไฟล์+ป้าย AI (การ์ดลูกค้า):** ใหม่ `cleanAiAdTitle()` ใน `floatingAdResolver.ts` — หัวข้อการ์ดที่เป็นชื่อไฟล์ภาพเจน (config เก่าที่ bake ชื่อไฟล์ไว้ด้วย) ถูกตัดออก การ์ดใช้หัวข้อเริ่มต้น "โปรโมชั่นพิเศษจาก Bite Me Baby" (ai) / "เมนูแนะนำ" (menu) · หัวข้อที่แอดมินตั้งเองคงอยู่เหมือนเดิม · ป้ายประเภท "ภาพ AI" บนการ์ดถูกยกเลิก (badge เรนเดอร์เมื่อมีป้ายเท่านั้น — ป้ายอื่น โปรโมชั่น/กิจกรรม/เมนูแนะนำ คงเดิม)
  - **② มาสคอตประกอบขนาด/ตำแหน่งได้ต่อการ์ด:** `FloatingAdItem` += `mascotSizePct` (% ความสูงช่องรูป 12–80) + `mascotPos` (0 ขวาล่าง/1 ซ้ายล่าง/2 ขวาบน/3 ซ้ายบน) — ไม่ระบุ = พฤติกรรมเดิม 46% สลับมุมตามลำดับโพส · resolver ส่งต่อทุกประเภทการ์ด · `clampMascotSizePct()` บีบค่า · การ์ดใช้ `style=height:%` + มุมตามที่ตั้ง · **แอดมิน:** แท็บโฆษณาลอย → ✏️ แก้ไขการ์ด → ช่อง "ขนาดมาสคอตบนรูป (%)" + "ตำแหน่งมาสคอต" (เว้นว่าง = ค่าเดิม) บันทึกอัตโนมัติ + Preview เห็นตรงกันหน้าร้าน
  - **③ หน้า /promotions เห็นภาพครบ:** เซกชั่นใหม่ "🖼️ ภาพโปรโมชั่นและกิจกรรมจากร้าน" — ภาพเจนหมวด promo/festival + ไฟล์ชั้นรูต จากคลังจริง (`promoAiBannerFiles()` กรอง pure — ตัด menu/studio/_disabled · ไม่แสดงชื่อไฟล์) ครบทุกใบที่มี และทุกใบมีปุ่ม "สั่งอาหารตามภาพนี้ →" ใช้งานต่อได้ทันที · ล้มเหลวโหลดคลัง = ไม่แสดงเซกชั่น (ไม่เดารูปแทน) · กด "ดูดีลเลย" จากโฟลตติ้งภาพเจนมาถึงหน้านี้ต้องเจอภาพเดิม + ที่เหลือทั้งหมด
  - **บั๊กข้างเคียงที่ vitest จับระหว่างรอบ gates:** `AdminOrders.tsx` loadOrders chain ยาว setState หลัง unmount คืน unhandled rejection ("window is not defined" — summary vitest มี 1 error แม้เทสผ่านหมด) → เพิ่ม `aliveRef` + เช็คก่อน setState ทุกจุดหลัง await (พฤติกรรม UI ไม่เปลี่ยน · รอบรันซ้ำ summary สะอาด 0 error)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r215FloatingAiPolish.test.ts` 13 เคส (cleanAiAdTitle ชื่อไฟล์จริงจากหน้าเว็บ/override คงเดิม · resolver ai+menu title + mascotSizePct/mascotPos ส่งต่อ/undefined คงพฤติกรรมเดิม · clamp 12–80 · ป้าย ai ว่าง+เรนเดอร์เงื่อนไข · ฟอร์มแอดมินช่องใหม่+preview · promoAiBannerFiles กรองครบ + หน้าโปรโมชั่นห้ามโชว์ชื่อไฟล์และมีปุ่มใช้ต่อ)
- **ไฟล์:** `src/lib/floatingAdResolver.ts` (cleanAiAdTitle/clampMascotSizePct/promoAiBannerFiles + ส่งต่อ mascot ทุก branch) · `src/types/index.ts` (FloatingAdItem +2 optional) · `src/components/home/FloatingAdBanners.tsx` (ป้าย/มุม/ขนาด) · `src/components/admin/FloatingAdTab.tsx` (ฟอร์ม+preview) · `src/pages/PromotionsPage.tsx` (เซกชั่นคลังภาพ) · `src/pages/admin/AdminOrders.tsx` (aliveRef) · **ไม่แตะ:** DB/migration/EF/R213 ค่าส่ง/R214 คู่มือไบ๊/timeout guards
- **gates (จริงทั้งหมด 2026-12-19):** `npx tsc --noEmit` 0 error · `npx vitest run` เต็ม **345 ไฟล์ / 3,794 ผ่าน (0 unhandled error)** · `npm run build` OK (4.8s · tolerated เดิม) · `npm run lint` 0 error (brandNameGuard/languageSanity/workQueueGuard 34 บล็อก OK)
- **NEXT:** Owner LIVE_TEST 3 ข้อตาม WORK_QUEUE R215 (โฟลตติ้งไม่ชี้ชื่อไฟล์/ไม่มีป้าย AI · ตั้งขนาด/ตำแหน่งมาสคอตเห็นผลจริง · กดลิงก์เจอภาพครบใช้ต่อได้)

---

## R214 — 2026-12-19 — ไบ๊โหมดสอนใช้งานเว็บไซต์ (แอดมิน/ผู้เช่าเท่านั้น) + ไรเดอร์ไม่มีโฟลตติ้ง Talk to Bite

- **สถานะ:** CODE_CLOSED · GATES PASS · CLIENT-ONLY (ไม่มี migration/EF) · LIVE_TEST_PENDING (WORK_QUEUE R214 — เทสในโหมดแอดมินตามสั่ง Owner)
- **สั่งงาน:** (1) เพิ่มบริบทสอนการใช้งานทุกส่วนของเว็บไซต์ให้ไบ๊ ครอบคลุมรู้ทั้งสาขาหลักและผู้เช่า สอนเฉพาะแอดมินและผู้เช่าใช้งานได้ทั้งหมดทุกฟีเจอร์ (2) พื้นที่แสดงผลของไรเดอร์ไม่มีโฟลตติ้ง Talk to Bite
- **แก้:**
  - **คู่มือสอนใช้งาน (ใหม่ `src/lib/aiAdminGuide.ts`):** บริบทภาษาไทยครบทุกหน้า — ฝั่งลูกค้าตามเส้นทางจริง (หน้าแรกเธียเตอร์/เมนู/ตะกร้า/ชำระเงิน/ติดตาม/โปรโมชัน/รางวัล/โหวต/สุ่มเมนู/แชร์/รีวิว/โปรไฟล์/แจ้งเตือน ฯลฯ) + แอดมิน 4 กลุ่มตาม `ADMIN_NAV_GROUPS` จริง (ดำเนินงาน 7 หน้า / ลูกค้าและเนื้อหา 4 / ตั้งค่าระบบ 9 รวมวิซาร์ดเปิดร้านใหม่+งวดบริการ / จัดซื้อ 2) + แท็บตั้งค่าร้าน (เครื่องพิมพ์/มาสคอต/หน้าร้าน/ฮีโร่/เพลง) + แท็บศูนย์ขนส่ง (ไทร์ ≤3.5 / 3.5–10 กม. / รับที่ร้าน) + สาขาหลัก vs ผู้เช่า (RLS แยกข้อมูลอัตโนมัติ · **โปรโมชันปัจจุบันเป็นชุดกลางของแพลตฟอร์ม** ตาม schema จริง — ไม่อ้างว่าแยกต่อผู้เช่า) + สิทธิ์ 11 role + กติกา AI-02 "สอนได้อย่างเดียว ห้ามอ้างว่าแก้แทน + ห้ามมโนหน้าจอ/เมนูที่ไม่มีในระบบ"
  - **Gating เฉพาะทีมงาน:** `buildAdminGuideContext(role)` คืนคู่มือเฉพาะ 11 role admin-capable (owner/admin/staff/pos/kitchen/inventory/finance/marketing/support/auditor/developer) — ลูกค้า/ไรเดอร์/ผู้เยี่ยมชมได้ `''` เสมอ (ข้อมูลภายในไม่รั่วเข้าบริบทลูกค้า) · `aiService` สายแชทสองเส้นคำนวณจาก `authStore.role` แล้วแนบเป็นบล็อก `--- SITE USAGE GUIDE (teacher mode) ---` ท้าย system message (timeout/fallback guard คงเดิมทุกค่า)
  - **ไรเดอร์ไม่มีโฟลตติ้ง Talk to Bite (Layout):** เพิ่มการ์ด `isRiderRole` (authStore role === 'rider') — บัญชีไรเดอร์ไม่เห็นมาสคอตลอย/ปุ่มเปิดแชท AI **ทุกหน้า** (กติกาเดิม R210: ซ่อนตามเส้นทาง /admin* + /rider* คงอยู่) · ไรเดอร์ยังใช้แชตต่อออเดอร์ (OrderChatPanel) ในหน้างานได้ตามเดิม · คู่มือไบ๊บอกตรงกันว่าหน้า /rider ไม่มีแชท AI ลอย
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r214AiAdminGuide.test.ts` 12 เคส (gating 11 role + rider/customer/null = '' · **ครอบครอบทุกหน้าแอดมินตาม ADMIN_NAV_ITEMS — เพิ่มหน้าใหม่แล้วลืมเติมคู่มือจะแดงทันที** · หน้าลูกค้า 14 เส้นทาง · สาขาหลัก/ผู้เช่า · สิทธิ์ · AI-02 · wiring aiService สองเส้น + guard คงเดิม · Layout isRiderRole) · ปรับสัญญา `r210FloatingStack.test.ts` 1 บรรทัด (นิพจน์ BiteMascot เพิ่ม `!isRiderRole` — พฤติกรรมพื้นที่ปฏิบัติการคงเดิม)
- **ไฟล์:** `src/lib/aiAdminGuide.ts` (ใหม่) · `src/lib/aiService.ts` (import + buildSystemMessage(adminGuide) + จุดเรียก 2 จุด) · `src/components/layout/Layout.tsx` (isRiderRole + import authStore) · เทส 2 ไฟล์ · **ไม่แตะ:** DB/migration/EF/evaluateCoupon/guardrails/R213 context ค่าส่ง
- **gates (จริงทั้งหมด 2026-12-19):** `npx tsc --noEmit` 0 error · `npx vitest run` เต็ม **344 ไฟล์ / 3,781 ผ่าน** · `npm run build` OK (6.8s · tolerated เดิม) · `npm run lint` 0 error (30 warning เดิม) · brandNameGuard/languageSanity/workQueueGuard OK
- **NEXT:** Owner LIVE_TEST ในโหมดแอดมินตาม WORK_QUEUE R214 (สอนครบทุกหน้า + ลูกค้าไม่เห็นคู่มือภายใน + บัญชีไรเดอร์ไม่มีบับเบิ้ลลอย)

---

## R213 — 2026-12-19 — AI Customer Context Rev 2: ไบ๊ตอบระยะ/ค่าส่งจากตารางโซนจริง + โปรเข้า context เฉพาะที่อนุมัติแล้ว (ทุกช่องทาง)

- **สถานะ:** CODE_CLOSED · GATES PASS · CLIENT + SHARED EF core (ไม่มี migration · ไม่แตะ RPC คิดเงิน 020/114/186/255/257) · อ้างแผน Owner อนุมัติ `.kilo/plans/1797482232327-ai-customer-context-plan.md` (Rev 2) · LIVE_TEST_PENDING (WORK_QUEUE R213)
- **ปัญหา (จากแผน):** ไบ๊เว็บ (Talk to Bite) ไม่มีข้อมูลโซนค่าส่งเลย → ตอบ "เดี๋ยวพนักงานทักมาคุยเรื่องค่าจัดส่ง" เฉย ๆ · สาย social ตอบค่าส่งจากตัวเลข hardcode เดิม (แถว delivery_zones แก้แล้วไม่มีผล) · AI อ้างโปรโมชันจาก list ค้างแคชล้างไม่ตรง (ธ.ค. 2568) + โปรรออนุมัติ (R203) อาจหลุดปาก AI
- **แก้ (ตามแผน Task 1–6):**
  - **Task 1:** ใหม่ `supabase/functions/_shared/deliveryZonesLines.ts` (pure) — ตารางโซนจริงจากแอดมิน + `DELIVERY QUOTE` ตามระยะ · null = "ยังดึงข้อมูลค่าส่งไม่ได้ — ห้ามเดาค่าส่ง" (ZERO-FAKE) · [] = "ไม่มีโซนจัดส่งเปิดใช้ (แนะนำรับที่ร้าน)" · ระยะเกินโซนสุดท้าย = "อยู่นอกพื้นที่บริการ…แนะนำรับที่ร้าน" (mirror R208/`zoneFeeForDistance` · เลขใน DB เท่านั้น ไม่ hardcode ชื่อโซน/ตัวเลขในโค้ด)
  - **Task 2:** `aiDbContext.ts` — ดึง `delivery_zones` (is_active, anon grant m097) แยกสาย cache (ค่าเริ่ม ok=false คงเดิม) · `getDbContextPrompt(forceRefresh, opts?.distanceKm)` — โซน cache ร่วม 7 นาที แต่ **quote คำนวณต่อเรียกนอก cache (D2)** ระยะจากพิกัดลูกค้า · scope โซนตาม tenant ของ brand ที่ resolve (resolveActiveTenantId — pattern เดิม R166, tenant_id NULL = shared) · suffix กันมโนขยาย "ตอบระยะ/ค่าส่งจาก DELIVERY SERVICE/DELIVERY QUOTE เท่านั้น ห้ามเดาค่าส่งเอง + โปรที่รออนุมัติห้ามบอกลูกค้า" · cap 4,500 ตัวอักษรรวมทุกบล็อกที่ inject จริง (R159)
  - **Task 3:** `aiService.ts` — SYSTEM_PROMPT เพิ่มบล็อก **DELIVERY & PROMO ANSWERING RULES** (ตอบค่าส่งจาก context เท่านั้น/ขอพิกัดเมื่อไม่มี quote/เกินโซน = นอกพื้นที่/โปรจาก PROMOTIONS (active) เท่านั้น + โปรรออนุมัติห้ามบอก/ใช้โปรจริงที่ตะกร้า AI แค่บอกข้อมูล) · สาย `chatWithAIStream` + `chatWithAI` คำนวณระยะจาก `locationStore` (dropoff ที่เชื่อถือได้เท่านั้น: `isTrustedSource` = gps/manual, พิกัดไม่ใช่ 0/0) → `haversineDistanceKm(KITCHEN_POINT, dropoff)` → ส่ง `opts.distanceKm` (timeout/fallback guard 30s/60s/20s/8s ไม่แตะ)
  - **Task 4:** `shopContext.ts` (server, service key) — ดึง `delivery_zones` + ฉีดบล็อกต่อท้าย STORE SETTINGS (ลำดับเดียวกับเว็บ) · scope ตาม tenant ของ brandId ที่ worker ส่ง (ดึง brands→tenant_id; brand ไม่พบ = ไม่มีโซนที่เชื่อถือได้ แจ้งตามจริง) · social-ai-worker ไม่แตะ — ได้บล็อกอัตโนมัติ · `ORDER_EXTRACT_SYSTEM` เพิ่ม "ค่าส่งเป็นการประมาณตามโซน — ยอดสุดท้ายระบบคำนวณตอนสร้างออเดอร์" (กัน AI สัญญาราคาเก็บปลายทางผิด)
  - **Task 5:** ใหม่ `_shared/promoContextFilter.ts` (pure, ใช้ร่วม client+server) — โปรเข้า context เฉพาะ `is_active=true` + อยู่ช่วงวันที่ (start ≤ วันนี้(BKK) ≤ end; NULL = ไม่จำกัดด้านนั้น — mirror `getHomePromotionsFromRows` ทำให้ query `.or(end_date.gte…,end_date.is.null)` ไม่ตัดโปรไม่มีวันหมด) + **โปรแบนเนอร์ (is_banner) ต้อง `content_approvals.status='approved'` เท่านั้น (R203)** · อ่านสถานะอนุมัติไม่ได้ (anon ฝั่งเว็บ) → โปรแบนเนอร์ถูกตัดทั้งหมด **fail-closed** (โปรธรรมดาไม่เข้าคิวอนุมัติ ใช้ได้ตามเดิม) · authority การใช้โปรจริงยังอยู่ที่ evaluateCoupon/fetchCouponEvaluation + server — AI แค่บอกข้อมูล (guardrail AI-02 ไม่แตะ)
  - **Task 6:** multi-tenant ซ้ำ — เว็บ: โซนกรองตาม resolved tenant · server: กรองตาม tenant ของ brandId · **โปรยังไม่มี brand_id (D3 ตรวจ schema แล้ว)** — คง global ตาม schema ปัจจุบัน · socialOrderIntake/`create_order_with_items` ไม่แตะ (สัญญา create-only คงเดิม เทสปิดเดิม r212DeliverySyncPreparingHop ยืนยัน)
  - **Task 7:** เทส — ใหม่ `deliveryZonesLines.test.ts` 24 (ตรงโซน/นอกรัศมี/null/[]/boundary 3.5 เทียบ zoneFeeForDistance/is_active+เลขเสียข้าม/QUOTE แยกต่อเรียก) · ขยาย `aiDbContext.test.ts` (+13: บล็อกค่าส่งต่อท้าย STORE SETTINGS/quote ตามระยะ/นอกพื้นที่/ล้มเหลว=ห้ามเดา/D2 ไม่ re-query/โปรหมดอายุ-ยังไม่เริ่ม-แบนเนอร์ pending-approved-ไม่ส่งตรวจ-อ่านไม่ได้/tenant scope) · ใหม่ `r213AiDeliveryContext.test.ts` 35 (unit ประตูโปร 12 + source contracts shopContext/worker/intake/aiService/aiDbContext รวมล็อก timeout guard เดิมทุกค่า) · ปรับ `phase7BrandScoping.test.ts` (import ขยาย resolveActiveTenantId — สัญญา brand-scope เดิมคงเดิม)
- **ข้อตัดสินใจระหว่างทำ (บันทึกตาม D-defaults):** (1) กรองโปร "ยังไม่เริ่ม" (start_date > วันนี้) ออกด้วย — หัวข้อบล็อกคือ PROMOTIONS (active) โปรที่ยังไม่เริ่มทำให้ AI พูดเกินจริง (2) fail-closed เมื่ออ่าน content_approvals ไม่ได้ — โปรแบนเนอร์อาจเป็น pending ห้ามเสี่ยง (R203) (3) quote แยกนอก cache ต่อเรียก (แนะนำของแผน) (4) ลบ `src/lib/aiService.ts.tmp` สำเนา mojibake ค้างจากรอบแก้ไม่สำเร็จก่อนหน้า (เนื้อหาซ้ำ aiService.ts เดิมทั้งไฟล์ — ตรวจเทียบก่อนลบ)
- **follow-up บันทึกไว้ (ตามแผน):** ตาราง `promotions` ยังไม่มี `brand_id` — เมื่อเพิ่ม multi-tenant โปรจริง ต้อง scope โปรตาม brand เพิ่ม (migration ใหม่ รออนุมัติ) · ระยะ quote ใช้พิกัดที่เชื่อถือได้เท่านั้น (gps/manual) — ค่า save จากแผนที่ถือว่า manual เดิมคงเดิม
- **ไฟล์:** `supabase/functions/_shared/deliveryZonesLines.ts` (ใหม่) · `_shared/promoContextFilter.ts` (ใหม่) · `_shared/shopContext.ts` · `_shared/socialOrderIntake.ts` (บรรทัดเดียว) · `src/lib/aiDbContext.ts` · `src/lib/aiService.ts` · เทส 4 ไฟล์ · **ไม่แตะ:** migration / RPC คิดเงิน / evaluateCoupon / aiGuardrails / social-ai-worker / socialOrderIntake schema
- **gates (ทั้งหมดจริง 2026-12-19):** `npx tsc --noEmit` 0 error · `npx vitest run` เต็ม **343 ไฟล์ / 3,769 ผ่าน** (รวม R213 +89) · `npm run build` OK (48.1s · TOLERATED_TRANSFORM ของเดิม) · `npm run lint` eslint 0 error (30 warning เดิม · ไม่มีไฟล์งานนี้) · brandNameGuard OK · languageSanity OK · workQueueGuard OK 33 บล็อก
- **หมายเหตุ:** CHANGELOG ขาดหัวข้อ R212 (งานแอดมินมือถือ มีโค้ด/เทสใน git แล้ว) — ไม่แก้แทนเจ้าของงาน

---

## R211 — 2026-12-15 — จัดระเบียบ BMB_WORK_QUEUE: เลิกซ้ำ แยกหมวดตามฝั่งผู้ทดสอบ ภาษาไทยล้วน + ตัวตรวจ workQueueGuard ต่อ lint/CI

- **สถานะ:** DOCS + GUARD · ไม่แตะโค้ดแอป/migration/EF · `npm run lint` ผ่าน (eslint 0 error · brandNameGuard OK · languageSanity OK · workQueueGuard OK 32 บล็อก) · พิสูจน์ลบทางบวก: เปลี่ยนหัวข้อ R137 เป็น R179 ชั่วคราว → guard FAIL ชี้รหัสซ้ำ+แถวผีถูกต้อง แล้วคืนค่าเดิม
- **อาการ (Owner):** หัวข้องานซ้ำ มีแต่เพิ่มไม่ดูกฎ · ไล่ทดสอบไม่ถูก · ภาษายาก · ไม่แยกแอดมิน/ลูกค้า/ไรเดอร์
- **ต้นเหตุ (พิสูจน์จากไฟล์เดิม 736 บรรทัด):** (1) กฎห้ามซ้ำ/ลบงานปิดมีครบ (`AI_ENTRYPOINT` ข้อ 8/กติกาท้าย, `AI_WORKING_STATE` §0.3/§0.6, `UNIVERSAL` §4.3) แต่เป็นข้อความล้วนไม่มีตัวบังคับ — แผนลบซ้ำรอบก่อน (1795593206709) เป็นการลบครั้งเดียวไม่มีตัวกัน จึงโตกลับมาซ้ำ (2) รหัสชนกันจริงทั้งใน WORK_QUEUE และ CHANGELOG: R195×2 (แอดมินมือถือ/สติกเกอร์), R185×2 (console/สติกเกอร์), R184×2 (prompt/สติกเกอร์+UI), R132×2 (ป๊อบอัพโหมด/OTP), R131×2 (เธียเตอร์/OTP migration) (3) งานปิดค้างเต็มไฟล์ทั้งที่หัวไฟล์ประกาศว่าไม่มี (ตารางสรุป DONE/CODE_CLOSED, AM-WP0..WP2 DONE, กลุ่ม E/F LIVE_VERIFIED, C-1..C-6 RESOLVED, Phase 1/2 เสร็จแล้ว) (4) ~50 บล็อก LIVE_TEST_PENDING เรียงตามเวลาไม่มีหมวดผู้ทดสอบ ขั้นเทสฝังในย่อหน้าก้อนเดียวปนหลักฐานเครื่อง
- **แก้:** เขียน `BMB_WORK_QUEUE.md` ใหม่ไฟล์เดียวตามแผน `.kilo/plans/1797343275689-bmb-work-queue-restructure-plan.md` ที่ Owner อนุมัติ: (ก) สารบัญแถวเดียวจบเรื่องบนสุด (รหัส/เรื่องไทย/ฝั่ง/สถานะไทย/ต้องเตรียมอะไร) (ข) แยกหมวด 🔴 รอตัดสิน (D1 Meta Ads จริง, D2 คำถามออกแบบ Phase 2 7 ข้อ) · ⚙️ อนาคต (F1 WP3 attribution, F2 WP4-02..07, F3 Omise TEST card) · 🔗 หลายฝั่ง (R209 รวม console-warning เดิมชื่อ R185, R208 รวม R199/R199-FIX, R207, R151, R150, R166-P7, R204 รวม G-6/G-7/R146, T-A, T-E) · 👩‍💼 แอดมิน (R212 จอแอดมินมือถือ/iPad รวม R210 ส่วนแอดมิน, R206, R205 รวม R201–R203, R152 รวม R153/R154/R180, R200 รวม R143–R145/R182/R184-prompt/R187-M/R188-M/R192-M/R138/R129, R141 รวม AM-WP4-01/AM-REC-02 ค้าง, R158 เฉพาะส่วนค้างจาก R139/R155–R157, PO-GRN-E2E, R196 พิมพ์สติกเกอร์รวม R74/R185-sticker/R186–R195) · 🛒 ลูกค้า (R210 มือถือ, R179 เธียเตอร์รวม R128/R131-theater/R168–R174/R178/R132-popup, R137 รวม R136, R167 รวม R130–R135, R197 รวม R183/R198/R184-UI, R166 รวม R159–R165, R166-P8, R103 รวม I-1..I-8/H-1/H-2) · 🏍️ ไรเดอร์ (T-D) — รวม **32 บล็อก** ทุกบล็อกมีช่องบังคับ สถานะไทย (token อังกฤษในวงเล็บให้เครื่องมือเดิมหาเจอ) / ฝั่งผู้ทดสอบ / เตรียม / ขั้นตอนทดสอบ / ผ่านเมื่อ และชี้หลักฐานไป CHANGELOG แทนการก๊อปตัวเลขเทสซ้ำ
- **ตัดออกจากคิว (เฉพาะอันที่ไฟล์เดิมระบุปิด/ผ่าน/ตัดสินแล้วเอง — ไม่มีการตัดสินแทนว่าเทสไหนผ่าน):** ตารางสรุปสถานะเดิมทั้งหมด (เก็บขั้นเทสที่ยังค้างของ R124–R142 จากตารางไปรวมในบล็อกปลายทางก่อนลบ) · AM-WP0–WP2 แถว DONE/APPLIED · R181 CLOSED · Phase 1 (214–218 applied) / Phase 2 design+WP1 remediation+contract closure เสร็จแล้ว · กลุ่ม E (E-1..E-6 VERIFIED, E-7 diagnostic) / F ทั้งกลุ่ม VERIFIED / G-1..G-5, H-3..H-6 VERIFIED (คงบันทึกใน Test Execution Log ท้ายไฟล์ตามเดิม) · C-1..C-6 RESOLVED · OMISE-TEST RESOLVED (ย้ายเฉพาะอนาคตเรื่องตัดช่องทางไป F3 ตาม Decision Gate R210) · CAP-10/11/13/14/18 (Decision Gate R210 ระบุ Owner ตัดสินแล้วว่าไม่มี staging production-first — ไม่ใช่ blocker โค้ด) · AM-WP0-04 (Owner ยืนยันปิด 2026-12-14) · AM-WP4-TMPL-01 (ใช้เจนได้จริงจากเครื่องร้านแล้ว) · ส่วน RECONCILIATION ที่เป็นประวัติแก้ป้าย R154/R74/R199 (เหลือประเด็นค้างจริงเข้า D/F/T-A/T-D/T-E แล้ว) — ประวัติทุกชิ้นยังอยู่ใน CHANGELOG/git history ครบ ไม่มีงานหาย
- **จัดสรรรหัสใหม่:** **R212** = บล็อกหน้าแอดมินมือถือ/แท็บเลต (เดิมบันทึกใน CHANGELOG/WORK_QUEUE ชื่อ R195 ซ้ำกับงานสติกเกอร์ R195 คนละเรื่อง — ใช้เลขถัดจากงานจัดระเบียบนี้) · รายการนี้เองคือ **R211**
- **ตัวกันซ้ำ:** ใหม่ `scripts/workQueueGuard.cjs` (ตามแบบ brandNameGuard) ตรวจรหัสบล็อกซ้ำ/ช่องบังคับขาด/สถานะนอกกลุ่มอนุญาต/บล็อกเกิน 45 บรรทัด/สารบัญไม่ตรงบล็อกจริง → ต่อท้าย `npm run lint` ใน package.json (CI เรียก lint อยู่แล้วที่ `.github/workflows/ci.yml` จึงครอบ CI ทันที ไม่ต้องแก้ workflow) + เติมกฎ "ค้นก่อนเพิ่ม + รัน guard ก่อนปิดงาน" ลง `AI_ENTRYPOINT.md` ข้อ 18, `BMB_AI_WORKING_STATE.md` §0.3 ข้อ 5 และ §0.6, `UNIVERSAL_MASTER_AI_RULES.md` §4.3
- **ไฟล์:** `docs/BMB_WORK_QUEUE.md` (เขียนใหม่) · `scripts/workQueueGuard.cjs` (ใหม่) · `package.json` (lint) · `AI_ENTRYPOINT.md` · `docs/BMB_AI_WORKING_STATE.md` · `UNIVERSAL_MASTER_AI_RULES.md` · `docs/BMB_MASTER_STATUS.md` (บรรทัดนี้) · `docs/BMB_CHANGELOG.md` (รายการนี้)
- **หมายเหตุขอบเขต:** ไม่เปลี่ยนสถานะเทสจริงของฟีเจอร์ใด ๆ (ไม่มีบล็อกไหนถูกติ๊ก LIVE_VERIFIED จากงานนี้) · ไม่แตะ `BMB_MASTER_PRODUCT_SPEC.md` · จำนวนบล็อกรวมก่อนจัดระเบียบ (นับทุกหัวข้อ R/กลุ่ม/ตาราง) มากกว่าหลังจัดระเบียบเพราะยุบโซ่แทนที่และตัดงานปิดแล้ว — บัญชีตัด/ยุบต่อข้ออยู่ท้ายรายการนี้และในแต่ละบล็อก (บรรทัด "หลักฐานงานเดิม")

---

## R210 — 2026-12-15 — UX/UI + บั๊กสวีปทั้งโปรเจกต์ (ปุ่มเกยการ์ดแอดมิน + โมเดลเลื่อนหน้าจริง + floating stack + hooks lint)

- **สถานะ:** CODE_CLOSED · GATES PASS (local) · client-only ล้วน (ไม่มี migration/EF/DB) · LIVE_TEST_PENDING (Owner อุปกรณ์จริง) แยกชุดใน WORK_QUEUE ส่วนท้าย R210
- **อาการ (ภาพ Owner):** `/admin/products` บน iPad Pro 13 (1032×1376) ปุ่ม QR/แก้ไข/จัดเก็บ/ลบของแต่ละการ์ดล้นเกยการ์ดข้างเคียงทุกแถว + คำสั่งตรวจงานค้าง/บั๊กทุกเส้นทาง/UX/UI ไม่สมประกอบทั้งโปรเจกต์
- **ต้นเหตุ (พิสูจน์จากโค้ด+เรขาคณิต):** (1) grid การ์ด `lg:grid-cols-3` โผล่พร้อม sidebar 256px ที่ 1024px → การ์ดเหลือ ~237px (inner ~195px) แต่แถวปุ่ม `.btn` เต็ม 4 ปุ่มต้องการ ~390px min-content (2) ไม่มี definite-height ancestor → `<main class="overflow-y-auto">` ไม่เคยเลื่อนเอง ตัวเลื่อนจริงคือ window แต่ scrollMainToTop/header listener ผูกแค่ `<main>` (ฟีเจอร์ตายสนิท) และ `nav-visible` ใส่ class กลับด้านทำให้ท้าย Footer ไม่มี clearance (3) floating 4 ชั้นแข่งพื้นที่ล่างจอคนละค่าตาย (4) ESLint ไม่มี react-hooks → บั๊ก hooks-after-return #310 เกิดซ้ำได้ไม่รู้จบ
- **แก้เฟส P0:** การ์ดสินค้า 3 คอลัมน์เฉพาะ ≥1536px + แถวปุ่ม grid 2×2 btn-sm + `.btn-sm/.btn-danger/.btn-secondary/.btn-warning` นิยามจริงใน index.css (เดิม class ตาย 40+ จุด) + แถวหัวข้อเมนูห่อบรรทัด + Header gap-2 คืนพื้นที่โลโก้ · BannersTab derive สถานะจาก promoStatus+approvals (เลิกป้ายรอตรวจตลอดกาล) · AdminSettings JSON เวลาเปิด-ปิดเป็น text state + error โชว์ + บันทึก parse จากข้อความจริงเท่านั้น
- **แก้เฟส P1:** Layout — scrollMainToTop เลื่อนทั้ง `<main>`+window, scroll listener ฟัง window+main, header sticky ยุบด้วยความสูง wrapper (runtime พิสูจน์: margin/translate ใช้กับ sticky ไม่ได้), `nav-visible` ติดเมื่อมี BottomNav (Footer padding 97px วัดจริง), `.main-scroll` เลิกสร้างแถบว่าง · PushPermissionPrompt/PwaInstallBanner/FloatingCart ใช้ `--bmb-bottom-nav-h`/`--bmb-sticky-h` ชุดเดียว + ซ่อนวงกลมตะกร้าบนจอแคบ (StickyCartBar แทนที่) + ซ่อน BiteMascot บน `/admin/*`, `/rider*` · NotificationDropdown fixed ในจอมือถือ · touch 44px เฉพาะจุดพิสูจน์ว่าต่ำจริง (ปุ่ม `<button>` มีกฎพื้น 48px อยู่แล้ว) · eslint-plugin-react-hooks เปิด rules-of-hooks=error → พบ+แก้เคสจริง AddonCrossSellStrip (useMemo หลัง early return ×2) เหลือ 0 error (exhaustive-deps warn 30 จุดเดิมตั้งใจ)
- **แก้เฟส P2:** `.ob-sheet` dvh + ปุ่ม Order Builder 44px · ลบ console.log 8 จุด (RiderPwaPage 7 + googleMaps พิมพ์คีย์แฝง) คง console.error ตอนพังจริง · ตาราง modal PO/GR + การ์ด AssetAudit ห่อ overflow-x-auto · CheckoutStickyBar มือถือ (ยอดรวม+ปุ่ม handler/label ชุดเดียวกับปุ่มหลัก + publish `--bmb-sticky-h` ให้ Footer หลบ) · InAppBrowserBanner spacer วัดความสูงจริงด้วย ResizeObserver (hooks ก่อน early return ตามกฎ R90) · OrderTrackPage catch+ปุ่มลองใหม่ (เดิมแช่ "กำลังโหลด…" ตลอดกาลตอนโหลดพัง) + Viral/Rewards retryKey
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ 13 ไฟล์ `r210*` (46 เทส) + ปรับ homeMenuAdminOrdering 1 contract ตาม markup ใหม่ · `e2e/r210-admin-products-geometry` 3/3 (1032/390/1920: ปุ่มในการ์ดทุกใบ ไม่ซ้อนกัน ปุ่ม ≥44px ไม่มี overflow เอกสาร) · runtime probe: header ยุบ 76→0→76, footer last-line 747 ≤ 763, scrollWidth=390 · gates: **vitest เต็ม 341 ไฟล์/3,711 ผ่าน · tsc 0 · lint 0 error · build OK**
- **ไฟล์:** src/pages/admin/{AdminProducts,AdminSettings,PurchaseOrderPage,GoodsReceivingPage,AdminAssetAudit}.tsx · src/components/{admin/BannersTab,admin/AdminNav,admin/BranchSwitcher,layout/Layout,layout/Header,layout/Footer,notification/NotificationDropdown,notification/PushPermissionPrompt,PwaInstallBanner,InAppBrowserBanner,cart/AddonCrossSellStrip,audio/AmbientMusicToggle,ai/TalkToBite}.tsx · src/pages/{CheckoutPage,OrderTrackPage,ViralPage,RewardsPage,RiderPwaPage}.tsx · src/{index.css,lib/scrollTo.ts,lib/googleMaps.ts} · eslint.config.js · package.json (+eslint-plugin-react-hooks) · e2e/r210-admin-products-geometry.spec.ts
- **LIVE_TEST_PENDING (Owner):** ชุด R210 ใน BMB_WORK_QUEUE ท้ายไฟล์ (iPad ภาพเดิมต้องไม่เกย, มือถือ: แถบยืนยัน checkout, แผงแจ้งเตือน, FB WebView banner ไม่ทับหัว, header ยุบ/กาง) — ห้ามถือ unit/e2e แทนเครื่องจริง

---

## R209 — 2026-12-15 — PWA logo ฝั่งเซิร์ฟเวอร์ + banner ติดตั้งในเว็บ (โลโก้แอดมินเปลี่ยนไอคอนติดตั้งได้จริง, Windows/Chrome ไม่ต้องพึ่ง prompt พื้นเมือง)

- **สถานะ:** CODE_CLOSED · GATES PASS (local) · **MIGRATION_APPLIED 258–260 + LEDGER_REPAIRED (001–260 ต่อเนื่อง)** — 258 Owner apply ผ่าน SQL Editor + AI repair, 259/260 AI apply ผ่าน Management API หลัง contract บน prod จับบั๊ก RPC (42702 ambiguity + RETURN คืน NULL แฝงตั้งแต่ m080) → contract รันซ้ำ **PASS บน production** (ROLLBACK, fixture ตกค้าง 0) · backfill ไอคอน `brand-bmb-main` แล้ว (4 ไฟล์ public) · **DEPLOYED 2026-12-15** (commit `9c7ed696`): เว็บ auto-deploy + Pages env (CF API) + Worker v6623708b + EF push-send · endpoint สดผ่าน (manifest ไดนามิกที่ URL จริง, apple-touch 200 image/png, ledger 260/260) · CI fresh-replay 001–260 ผ่านแล้ว (run 872) หลังแก้ contract 020 ค้างสเปก 257 ใน `e984b410` (contract-tests แดงค้างตั้งแต่ 2026-12-14, runs 864–871 — รอบ R209 ไม่ได้เช็ก CI หลัง push ถือเป็นบทเรียน: ต้องเฝ้า CI ทุก push) · LIVE_TEST_PENDING (อุปกรณ์จริง) แยกใน WORK_QUEUE R209
- **อาการ (ภาพหน้าจอ Owner):** ไอคอนหน้าจอโฮม "BMB" เป็นตัว B ส้มพิกเซล ทั้งที่เซ็ตโลโก้แอดมินแล้ว · ทดสอบบน PC โหมด Incognito แล้วไม่เห็นเตือนติดตั้งเลย
- **ต้นเหตุ (พิสูจน์ Phase 0 สด):** (1) โลโก้ปัจจุบันใน DB (`brand-bmb-main.logo_url_icon`) เป็น WebP **160×160** แต่ blob manifest ฝั่งเว็บประกาศรูปเดียวเป็น 192/512/maskable → ไม่ผ่านการตรวจไอคอนและแพ้ race กับไฟล์นิ่ง `/pwa-512x512.png` (ตัว B ส้ม) ที่ Chrome อ่านตอนแรก (2) โค้ด `preventDefault()` กลืน `beforeinstallprompt` ทิ้งทั้งที่ UI ติดตั้งมีเฉพาะใน FB WebView — Chrome จริงไม่มี banner ของตัวเอง (3) PC Incognito ไม่ใช่เครื่องมือทดสอบที่ valid: Chromium ไม่ยิง prompt/ไม่ติดตั้งใน off-the-record และ engagement เป็นศูนย์
- **แก้:** migration 258 (คอลัมน์ไอคอนเจน 4 คอลัมน์ + unique default ต่อ tenant + ขยาย `tenant_set_default_brand` ให้ซิงก์สอง authority ใน tx เดียว) · `brandIconGen` เจน PNG ชุดจริงตอนแอดมินอัปโหลด (maskable 80% safe zone, ขนาดจริงตรงที่ประกาศ, ปฏิเสธ SVG/<192px ด้วยข้อความไทย) · manifest/apple-touch เสิร์ฟจากเซิร์ฟเวอร์ (`src/lib/pwaManifest.ts` + Pages Functions + tenant-proxy) ตกไฟล์นิ่งเสมอเมื่อ DB/key มีปัญหา · ไอคอนนิ่งสำรองเจนใหม่จาก `Logo/Head Logo.png` (500×500) · ลบ blob manifest swap · banner ติดตั้งในเว็บ (early capture ใน `index.html` ที่เดียว, engagement-gated, dismiss 14 วัน, iOS guide, ไม่ทับ push prompt) · Push icon ตามแบรนด์ · bootstrap อ่าน default ผูก tenant ไม่เงียบ
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `brandIconGen` (7) · `pwaManifest` (8, identity parity + resolver) · `pwaInstall` (9, gates + source contracts) · เขียน `runtimeBrandIcons` ใหม่ (4) · SQL `contracts_258` + ต่อสาย `w2_fresh_replay_full.sh` (ยังไม่รัน) · gates: **vitest เต็ม 328 ไฟล์/3,665 ผ่าน · tsc 0 · lint OK (eslint + brandNameGuard + languageSanity) · build OK (production, dist manifest identity เดิมเป๊ะ) · wrangler dry-run bundle OK**
- **ไฟล์:** supabase/migrations/258_brand_pwa_icons.sql · 259_tenant_set_default_brand_ambiguous_fix.sql · 260_tenant_set_default_brand_return_fix.sql · e2e/contracts_258_brand_pwa_icons.sql · e2e/ci/w2_fresh_replay_full.sh · src/lib/{brandIconGen,pwaManifest,pwaInstall}.ts (ใหม่) · src/lib/{runtimeBrandIcons,platformConfigBootstrap}.ts · src/hooks/{usePwaInstallPrompt}.ts (ใหม่), useInAppBrowser.ts · src/components/PwaInstallBanner.tsx (ใหม่), InAppBrowserBanner.tsx · src/pages/admin/AdminBrands.tsx · src/{App.tsx,sw.ts} · index.html · vite.config.ts · public/{_headers,pwa-192x192.png,pwa-512x512.png,pwa-512-maskable.png,apple-touch-icon.png} · functions/{manifest.webmanifest,apple-touch-icon.png}.ts (ใหม่) · workers/tenant-proxy/src/index.ts · supabase/functions/push-send/index.ts · scripts/{generate-pwa-icons,backfill-brand-pwa-icons,_pwaIconLib}.mjs
- **เบี่ยงจากแผนที่บันทึกไว้:** เกณฑ์รูปต้นทางขั้นต่ำ 192px (แผนเดิม 512) เพราะหลักฐานโลโก้จริง 160px/500px · ใช้ RPC เดิมที่ขยาย body แทนการสร้าง RPC ใหม่ · identity ใน builder คัดลอกจาก dist จริง (รวม `lang:'en'`) ไม่ใช่ค่าที่แผนสันนิษฐาน
- **LIVE_TEST_PENDING (Owner, อุปกรณ์จริง):** deploy เสร็จและ endpoint พิสูจน์สดแล้ว เหลือทำตาม WORK_QUEUE R209 บนเครื่องจริง (PC ต้องโปรไฟล์ Chrome ปกติใหม่ ไม่ใช่ Incognito; ไอคอนที่ติดตั้งไว้แล้วต้องถอน+ติดตั้งใหม่; โลโก้ 512×512 ไฟล์ใหม่ที่ Owner จะอัปโหลดผ่าน AdminBrands จะเจนชุดไอคอนให้อัตโนมัติ)

---

## R199-FIX — 2026-12-14 — Bite upsell bubble มุมจอพูดผิด/ซ้ำ 3 ชั้น (ลบป้ายยอดขาดติดป้ายเกณฑ์ + เชียร์เฉพาะเมนูปิดยอดจริง)

- **สถานะ:** CODE_CLOSED + GATES PASS · client-only (ไม่แตะ migration/EF/DB/กฎส่งฟรี) · LIVE_TEST_PENDING (Owner ลองหน้าร้านจริง)
- **อาการ (จากภาพไลฟ์ของ Owner):** มุมขวาล่างจอมีข้อความเรื่องส่งฟรีซ้อน 3 ถ้อยคำในจอเดียว — bubble ขาว “อีก 120 บาทส่งฟรีเลยครับ · เพิ่ม แกงคั่วทะเลชะอม ฿100 ไหมครับ”, บรรทัดเล็กใต้ bubble “ส่งฟรีเมื่อครบ ฿120” และแถบตะกร้า “สั่งเพิ่มอีก ฿120 ได้ส่งฟรี” · สองจุดแรกเข้าใจผิด: เกณฑ์จริงคือ ฿199 (ตะกร้า 79 + ขาด 120) แต่ป้ายเล็กเขียนเหมือนครบ 120 ก็ส่งฟรี และเมนูที่เชียร์ ฿100 เติมแล้วก็ยังไม่ถึงเกณฑ์
- **ต้นเหตุ (พิสูจน์จากโค้ด):** (1) `BiteMascot.tsx` บรรทัดเล็กพิมพ์ `upsell.remaining` (= เกณฑ์ − ยอดตะกร้า, `useBiteAIStore.ts:124`) ในประโยคแบบเกณฑ์ “ส่งฟรีเมื่อครบ ฿…” จึงดูเหมือนเกณฑ์คือยอดขาด · (2) `evaluateUpsell` ใช้ template เดียวทุกกรณี ไม่แยกเมนูเชียร์ที่ปิดยอดได้จริงออกจากชิ้นที่ใกล้สุดแต่ไม่ปิด (fallback ของ `pickFreeShippingSuggestion`) · **กฎจริงไม่เกี่ยวและไม่เสียหาย:** เกณฑ์/สวิตช์บังคับใช้อยู่ที่ `delivery_policy` (ตั้งที่ศูนย์ขนส่ง) → bootstrap เข้า `platformConfig.delivery` → เซิร์ฟเวอร์ waive ใน `compute_delivery_fee` (migration 255, จำกัดระยะ ≤ รัศมีไรเดอร์ร้านตาม R208) — ข้อความทั้งสามชั้นเป็น display-only จากค่าชุดเดียวกัน
- **แก้ (เฉพาะข้อ 1–2 ที่ Owner อนุมัติ):** ลบบรรทัดเล็กใต้ bubble ทั้งก้อน (รวมตัวแปร `showUpsell`/destructure `upsell` ที่ไม่ใช้แล้ว) · `evaluateUpsell` ตั้ง bubble เฉพาะเมื่อเมนูเชียร์ปิดยอดได้จริง (`suggestion.price >= remaining`) ด้วยถ้อยคำตรง “เพิ่ม X ฿Z ก็ส่งฟรีเลยครับ” กรณีอื่น (ไม่ปิดยอด/ไม่มีผู้สมัคร) ให้ bubble เงียบ (`null`, state `upsell.remaining` เก็บเหมือนเดิม) โดยให้แถบตะกร้า (`FloatingCart`) เป็นผู้บอกยอดขาดที่เดียว · ข้อความยินดีเมื่อครบเกณฑ์คงเดิม
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** `biteAIStore` ปรับ 3 เคสตามสัญญาใหม่ + เพิ่มเคสจำลองภาพจริง (ตะกร้า 79/เกณฑ์ 199/เมนูเชียร์ ฿100 < ยอดขาด 120 → bubble null) · `r44UiTheater` ล็อกไม่ให้บรรทัดเล็ก “ส่งฟรีเมื่อครบ ฿{upsell.remaining}” กลับมา · พิสูจน์ย้อนกลับ: สลับตรรกะเดิมคืนชั่วคราวเทสต์ใหม่แดง 3 เคสด้วยข้อความเดิมเป๊ะ (“อีก 120 บาทส่งฟรีเลยครับ · เพิ่ม แกงคั่วทะเลชะอม ฿100 ไหมครับ”) คืนตัวแก้แล้วเขียว · gates: **vitest เต็ม 325 ไฟล์/3,641 ผ่าน · tsc 0 · lint OK (eslint + brandNameGuard + languageSanity) · build OK (production)**
- **ไฟล์:** src/components/ai/BiteMascot.tsx · src/stores/useBiteAIStore.ts · src/__tests__/biteAIStore.test.ts · src/__tests__/r44UiTheater.test.ts
- **follow-up แยก (ไม่ดึงเข้าชุดนี้):** กัน bubble ทับปุ่ม “ดูเมนูทั้งหมด” ของเธียเตอร์ขณะเลื่อนถึง (ยังไม่ได้ทำ — รอบนี้ bubble เงียบในเคสไม่ปิดยอดแล้ว โอกาสทับลดลง; รอ Owner สั่ง) · copy อัพเซล (รวมข้อความยินดี) ยังไม่พูดเงื่อนไขระยะ ≤ รัศมีไรเดอร์ร้านของ waiver — เป็นข้อสังเกตเดิมจาก R208 ถ้าจะเติมต้องอนุมัติถ้อยคำก่อน
- **LIVE_TEST_PENDING (Owner):** หลัง deploy เติมตะกร้าให้ต่ำกว่าเกณฑ์ส่งฟรี — ต้องไม่เห็นบรรทัดเล็กใต้ bubble, bubble เงียบเมื่อเมนูเชียร์ไม่ปิดยอด (เห็นยอดขาดที่แถบตะกร้าที่เดียว), เห็นข้อความ “เพิ่ม X ฿Z ก็ส่งฟรีเลยครับ” เฉพาะตอนเมนูที่เชียร์ปิดยอดได้จริง

---

## R208 — 2026-12-13 — ไทร์จัดส่ง 3 ช่วง (≤3.5 ไรเดอร์ร้าน / ≤10 ร้านเรียกไรเดอร์ให้ / เกินรับที่ร้าน) + ศูนย์ขนส่งหน้าเดียว

- **สถานะ:** CODE_CLOSED + GATES PASS · CLIENT + MIGRATION 257 **APPLIED production + LEDGER_REPAIRED 2026-12-14** (Owner apply ผ่านดี → probe schema ครบ 3 จุด → repair → Remote 001–257 ต่อเนื่อง) · LIVE_TEST_PENDING เฉพาะทดสอบพฤติกรรมจริง (ดู WORK_QUEUE R208)
- **สเปก Owner:** แอดมินตั้งราคาโซนเองเป๊ะ ๆ (ไม่มีสูตรอัตโนมัติ/ไม่บวก %) · เตือนตั้งแต่เกิน 3.5 กม. แรก · จัดการทุกอย่างที่ศูนย์ขนส่งที่เดียว · เกิน 10 กม. รับที่ร้านฟรี
- **server (257, copy 255 patch จุดเดียว):** enum `third_party_rider` · `compute_delivery_fee`: v_max=`max_service_km` (default 10), external เกินเพดาน=`ERR_BEYOND_SERVICE_AREA`, waiver ส่งฟรีเพิ่มเงื่อนไข `v_dist <= v_radius` · `create_order_with_items_core`: อนุญาต method ใหม่ + เลิก hardcode 5.00 (ใช้ policy radius/max) · `record_external_dispatch` (is_admin, audit ค่าจ้างจริง/ผู้บันทึก) · data: policy merge 3.5/10/markup=0, branch default=3.5, ปิดโซนเริ่ม ≥10 (ไม่ลบแถว)
- **client:** `DeliveryConfig.maxServiceKm` + bootstrap · `deliveryTiers.ts` (classify/validate pure — validate จับช่วงว่าง/ทับซ้อน/เริ่มไม่ตรง 0) · Checkout ป๊อบอัพไทร์ไกลครั้งเดียวต่อแถบระยะ (เลือก external→ถาม/สั่งด้วย `third_party_rider` หรือ pickup ฟรี) + บล็อกเกินเพดานทั้งUI/ submit + FAQ 2 ช่วงตาม config · Admin: DeliveryHub แท็บแรก `center`=`DeliveryHubPage` (policy+โซนหน้าเดียว), PolicyPanel เพิ่มเพดานสูงสุด+ซิงก์ branch radius อัตโนมัติ (ถอด markup), ZonesPanel บันทึกทั้งตารางปุ่มเดียว+เพิ่ม/ลบ/เปิดปิดแถว, Dispatch ป้าย `Tier2•เรียกเอง`+ฟอร์มบันทึกงานไรเดอร์นอก
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `deliveryTiers` (14) + `r208DeliveryTiers` (11, สัญญา SQL/UI) · ปรับของเดิมที่สเปกเปลี่ยน: `deliveryFeeApi` (mirror+grid 3.5/10), `r199DeliveryCenter` (แท็บ center/เพดาน/ไม่มี markup), `r51NoticePickupPos` (delivery_method ตามไทร์), `deliveryRouterStore` (markup ผ่าน override แทน default 12), `r67Contracts` (fixture maxServiceKm) · gates: **vitest เต็ม 325 ไฟล์/3,640 ผ่าน · tsc 0 · lint OK · build OK (production)**
- **ไฟล์:** supabase/migrations/257_delivery_tiers_r208.sql · src/config/platformConfig.ts · src/lib/platformConfigBootstrap.ts · src/lib/deliveryTiers.ts (ใหม่) · src/lib/deliveryFeeApi.ts · src/lib/faqContent.ts · src/lib/bmbAdminApi_orders.ts · src/pages/CheckoutPage.tsx · src/components/admin/{AdminHubs,DeliveryHubPage(ใหม่),DeliveryPolicyPanel,DeliveryZonesPanel}.tsx · src/pages/admin/{DeliveryManagement,AdminSettings}.tsx

---

## R205-FIX — 2026-12-13 — แท็บ 🪧 โฆษณาลอยพังทั้งแท็บ (React #310 hooks order ใน FloatingAdTab)

- **สถานะ:** CODE_CLOSED + GATES PASS · client-only (ไม่แตะ migration/EF/DB) · LIVE_TEST_PENDING (Owner เปิดแท็บโฆษณาลอยบนไลฟ์หลัง deploy ยืนยันว่าไม่ขึ้นหน้าจอผิดพลาดอีก)
- **อาการ:** เปิด `/admin/marketing` → แท็บ 🪧 โฆษณาลอย แล้วทั้งหน้าแสดง ErrorBoundary “เกิดข้อผิดพลาด” พร้อม `Minified React error #310` · กดลองใหม่/รีเฟรชไม่หาย (พังซ้ำทุกครั้งหลังโหลดเสร็จ)
- **ต้นเหตุ (พิสูจน์จากโค้ด + git blame):** R205 เฟส F (`6b6eda07`, 2026-12-12) เพิ่ม `approvedApprovalIds = useMemo(...)` ไว้ **หลัง** `if (isLoading) return …` ใน `FloatingAdTab` → render รอบกำลังโหลดไม่เรียก hook ตัวนี้ แต่พอ `setIsLoading(false)` render รอบถัดไปเรียกเพิ่ม 1 ตัว = “Rendered more hooks than during the previous render” (##310) → throw → ErrorBoundary จับทั้งแท็บ · ข้อมูล config ใน DB ไม่เสียหาย (พังตอน render ขั้นอ่านอย่างเดียว) และหน้าร้าน `FloatingAdBanners` ลำดับ hook ปกติไม่เกี่ยว
- **แก้:** ย้าย `useMemo` ตัวดังกล่าวขึ้นไปเรียกก่อน early return พร้อมคอมเมนต์ FIX #310 กันย้ายกลับ (ลำดับ hook เท่ากันทุก render) · ไม่แตะพฤติกรรมอื่นของแท็บ
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `floatingAdTabHooksOrder.test.ts` (1) — mount คอมโพเนนต์จริงผ่านช่วง loading → loaded (เทสต์เดิม `r205FloatingTab` เป็น `?raw` string contract ไม่เคย mount จึงจับไม่ได้) · พิสูจน์ย้อนกลับ: สลับลำดับเดิมคืนชั่วคราวเทสต์แดงด้วยข้อความต้นฉบับ “Rendered more hooks…” ชี้ hook ลำดับ 27 = useMemo ตัวปัญหา, คืนตัวแก้แล้วเขียว · gates: **vitest เต็ม 323 ไฟล์/3,615 ผ่าน · tsc 0 · lint OK (eslint + brandNameGuard + languageSanity) · build OK (production)**
- **ไฟล์:** src/components/admin/FloatingAdTab.tsx, src/__tests__/floatingAdTabHooksOrder.test.ts (ใหม่)
- **follow-up แยก (ไม่ดึงเข้าชุดนี้):** เปิด `react-hooks/rules-of-hooks` ใน ESLint ทั้ง repo (plugin ยังไม่อยู่ใน deps และ config ปัจจุบันจงใจ minimal) — ต้องเคลียร์ violation เดิมของไฟล์อื่นพร้อมกัน
- **LIVE_TEST_PENDING (Owner):** หลัง deploy เปิด `/admin/marketing` → แท็บ 🪧 โฆษณาลอย ต้องโหลดผ่านข้อความกำลังโหลดแล้วเห็นสรุป “แสดงจริงตอนนี้ N ใบ” ไม่ขึ้น ErrorBoundary

---

## AM-REC-04 — 2026-12-13 — ปิด P0-4 ที่เหลือ (measurement/video) + ซ่อมโมเดล FB :free
- **สถานะ:** CLOSED (DEPLOYED + LIVE_PROBED) · commit โค้ด `f5067dce` · CI #1286 + Contract Tests #860 เขียวก่อน deploy
- **FB model:** `MODEL_FB_PRIMARY` เปลี่ยนจาก `baidu/ernie-5.5-flash-preview:free` (เกษียณโดย OpenRouter — 404 live proof) เป็น slug เสียเงินของโมเดลเดียวกัน `baidu/ernie-5.5-flash-preview` (verified 200) — ซ่อม `content_automation`/`social_post_draft`/`social_comment_classify`/`social_reply_draft` พร้อมกัน; deploy ai-proxy v91, social-ai-worker v94, social-post-worker v77; พิสูจน์สด `content_automation` ผ่าน ai-proxy ตอบ 200 ด้วยโมเดลนี้
- **Measurement (v2):** collect path ตรวจ canonical data ก่อน insert — tenant มีจริง+`active`, brand/campaign (ถ้าส่งมา) ต้องตรง tenant, event allowlist เฉพาะ `landing_view` (ตัวเดียวที่ storefront ส่งจริง), utm/metadata cap 8KB, `event_source` allowlist, **ทิ้ง `pixel_id` จาก body** (ไม่มี per-tenant pixel config ให้เทียบ — เก็บเป็น null/`skipped` เสมอ); เหลือ residual ที่บันทึกไว้: tenant id จริงเดาได้บน anonymous endpoint แยกจากผู้เยี่ยมชมจริงไม่ได้ (ผลกระทบจำกัดที่เมตริก landing ของ tenant นั้น)
- **Video-gen (v4):** `callerContext` อ่าน role+`profiles.tenant_id` จาก JWT ที่ gateway verify แล้ว; ไม่มี tenant context = 403 fail-closed; job lookup เพิ่ม `.eq('tenant_id', caller.tenantId)` (ข้าม tenant = 404 ไม่รั่วการมีอยู่) — admin ปัจจุบัน 3 รายมี tenant ครบทุกคน ข้อมูลเดิม 8 งานไม่มี tenant ว่าง
- **LIVE_PROBE (ไม่เปลืองเครดิต, `e2e/_p04_probe.cjs`):** fake tenant→400 `ERR_TENANT_NOT_FOUND` · brand ข้าม tenant→400 `ERR_BRAND_TENANT_MISMATCH` · event แปลก→400 `ERR_EVENT_NOT_ALLOWED` · pixel spoof→200 (เซิร์ฟเวอร์ทิ้ง pixel) + ลบแถวทดสอบทิ้ง ยืนยัน DB สะอาด · video งาน completed ของ tenant ตัวเอง→200 cached (ไม่ generate), job ปลอม→404 (cross-tenant ตรง ๆ ทดสอบไม่ได้เพราะ prod ไม่มีงานของอีก tenant) · ai-proxy FB→200
- **คงเหลือจากรอบก่อน:** Owner ตรวจดราฟต์ 6 รายการ (Set B) ในคิวอนุมัติบนไลฟ์

---

## AM-REC-02 Set B — 2026-12-13 — เปิดใช้งาน AI Marketing Manager (invokeWorker + รายสัปดาห์ + tenant-scope + LIVE_TEST ผ่าน)
- **สถานะ:** DEPLOYED + LIVE_VERIFIED · รอ Owner ตรวจดราฟต์ในคิวอนุมัติบนไลฟ์ (ไม่มี auto-publish)
- **การแก้ (commit `d9883b73`):** automation-worker นิยาม `invokeWorker` (เดิมเรียกแต่ไม่เคยนิยาม → failed 288/วัน) + weekly dedupe `manager-week-<ISO week>` · cron-tick ยิง manager เฉพาะอาทิตย์ 00:00–00:59 UTC · marketing-manager-worker loop ต่อ tenant (products/pillars/campaigns/media กรอง `tenant_id`; promotions ไม่มีคอลัมน์ tenant บน prod + posts/approvals คิวร่วม = global โดยบันทึก — P0-4 ปิดเฉพาะเส้นทาง manager, measurement/video workers เป็นงานแยก) · deploy ตามลำดับ cron-tick v15 → automation v83 → manager v2 (CI #1281 + Contract Tests #855 เขียวก่อน deploy)
- **LIVE_TEST ระหว่างทาง (หลักฐานสดทุกขั้น):** auth 401 (token จาก secrets store ไม่ตรงตัวจริง — ใช้ค่าจาก `supabase/secrets.local.env` ตามแพทเทิร์นเดิม ไม่ได้ rotate) → โมเดล `:free` เกษียณ 404 → เปลี่ยน slug เสียเงินเฉพาะ manager (`10cce758`) → reasoning กินงบ 2400 หมด (`finish=length`, reasoning 2401) → เพิ่มงบ 3000 + `reasoning effort: low` (`de09eda4`) → JSON ถูกตัดที่ 3000 (reasoning 2005) → ขยายเฉพาะงานนี้เป็น 8000 tokens / 120s + cron manager timeout 300s พร้อมข้อยกเว้นใน aiRouting.test (`1098c725`) → **รอบ tick อัตโนมัติ 2026-12-13 00:45 UTC สำเร็จ**: tenant-bmb-001 สร้าง 6 ดราฟต์, tenant-crymebaby สร้าง 0 (skipped 2), blocked 0; ยิงมือซ้ำถูก weekly dedupe กัน (`already_ran_this_week`)
- **ผลใน DB:** content_approvals pending (post) 6 + marketing_posts `pending_approval` 6 (baseline ก่อนยิง = 0/0) — ทุกสถานะเป็น pending เท่านั้น ไม่มีการ publish
- **เวอร์ชันสุดท้าย:** marketing-manager-worker v7, automation-worker v83, cron-tick v16
- **Follow-up แยก (ไม่แตะในรอบนี้):** งานอื่นที่ใช้ `MODEL_FB_PRIMARY` (`:free`) ยังพัง 404 เหมือนกัน (social_post_draft ACTIVE ฯลฯ) — ต้องตัดสินใจโมเดล/ค่าใช้จ่ายแยก · P0-4 ของ marketing-measurement-worker และ video-gen ยังเปิดตามเอกสารเดิม

---

## AM-REC-02 Set A — 2026-12-12 — Migration 251 ปิดช่องว่าง ledger (001–256 ต่อเนื่อง)
- **สถานะ:** MIGRATION_APPLIED (251 production) + LEDGER CLOSED · LIVE_TEST_PENDING (Owner, หลังชุด B) · ชุด B (เปิดใช้งาน worker) รออนุมัติแยก — ไม่แตะในรอบนี้
- **มติ Gate 0 (Owner 2026-12-12):** อนุมัติเฉพาะชุด A: apply 251 ปิดช่องว่าง ledger ตาม `BMB_MIGRATION_RULES` ทุกขั้น ห้ามข้ามด่าน (Gate 1 contract/CI → 2 replay → 3 backup+restore → 4 probe → 5 apply → 6 verify → 7 บันทึก)
- **Apply:** Owner รัน SQL ไฟล์ 251 ผ่าน SQL Editor (Success) → AI probe ยืนยัน v2 มีจริง (11 args, `ERR_TENANT_NOT_FOUND`, `pending_approval`, EXECUTE เฉพาะ postgres+service_role, v1 คงอยู่) → `supabase migration repair --status applied 251 --linked` (Owner อนุมัติให้ AI รัน) → `migration list --linked` Remote 251 เต็ม, **001–256 ต่อเนื่อง**
- **Backup (Gate 3):** schema 854,939B SHA256 `DA6CF05C…` + data 17,230,098B SHA256 `0426F585…` นอก repo (`D:\A PROJECT\backups\`) · restore test: 92 ตาราง + ข้อมูลจริงครบ (tenants 2 / products 70 / orders 28 / audit_logs 23,888) error เฉพาะกลุ่ม environment (auth/storage stubs, PG17 params)
- **หลักฐานทดสอบ:** fresh replay 001–256 ×2 เขียว (OK=256 FAIL=0, `CONTRACT 251 ALL GREEN`) · contract 251 เสริมเคสลบ 5 (tenant / pillar ข้าม tenant / menu / asset / campaign) + ต่อสาย CI `contract-tests.yml` และ `w2_fresh_replay_full.sh` · ระหว่างทางแก้ CI ที่ invalid ค้างตั้งแต่ run #847: indent `contract-tests.yml:42` (`9969e58a`) → contract 020 ลายเซ็น fee 7-arg ตาม 255 (`2f18595f`) → contract 249 pin v1 known-broken P0-2 (`b54a3ad7`) → **Contract Tests #853 SUCCESS** (4 รันก่อนหน้า failure แบบ 0 jobs)
- **ยังไม่ LIVE:** automation-worker เรียก `invokeWorker` ที่ไม่มีนิยาม (cron marketing_manager failed ทุก 5 นาที), prod marketing-manager-worker ยัง v1 (2026-12-03) — ชุด B แยกอนุมัติ: แก้ invokeWorker + ความถี่ cron + P0-4 tenant isolation + deploy worker
- **LIVE_TEST_PENDING (Owner):** ทดสอบบนไลฟ์หลังชุด B เท่านั้น (รอบนี้ตรวจ schema/ledger อย่างเดียว ไม่เรียก RPC บน production)

---

## R207 — 2026-12-12 — QR-to-Checkout Ordering รายเมนู (สแกน → ตะกร้าเดิม → Checkout เดิม)
- **สถานะ:** CODE_CLOSED + GATES PASS · **CLIENT-ONLY (NO MIGRATION/EF/ANALYTICS)** · LIVE_TEST_PENDING · WP0 audit `.kilo/plans/1797055272489-qr-to-checkout-readiness-audit.md` (PARTIALLY READY) → Owner อนุมัติ implement 4 Phase
- **สัญญา URL:** `/shop?add=<b64url {v:1,id}>` (`src/lib/qrCartLink.ts` ใหม่) — **แยกขาดจาก `?cart=`** (Social AI = REPLACE คงเดิมทุกตัวอักษร): QR = ADDITIVE เพิ่มรายการเดียวผ่าน `cartStore.addItem()` ห้าม clearCart · ในลิงก์มีแค่ product id (ไม่มีราคา/PII, ราคา server ยึดใหม่ที่ checkout/RPC) · domain canonical `https://biteme-baby.com`
- **แก้:** (1) `qrCartLink.ts`: encode/decode/normalize + `resolveQrLanding`/`isQrProductOrderable`/`findQrExistingLine` (ใช้ `lineKeyFor`+`deriveOrderMode` canonical) (2) `Layout.tsx`: effect `?add=` แยก — strip param ทันที, generation-ref กัน StrictMode/reload ซ้ำ, resolve catalog จริง, เมนูมีแอดออนเปิด `OrderBuilderModal` เดิมหลัง mode-notice, duplicate ถามยืนยัน (`QrDuplicateConfirm` ใหม่), สำเร็จ → toast + `/cart` (3) `CartPage`/`CheckoutPage`: ปุ่ม "＋ เพิ่มเมนูอื่น" (`cart-add-more`/`checkout-add-more` รวมใน Guest OTP gate) กลับ `/menu` ตะกร้าคงอยู่ (4) `ProductQrPanel` ใหม่ใน AdminProducts: เลือกเมนูจาก catalog จริง → preview → ดาวน์โหลด PNG พิมพ์สำเร็จรูป/พิมพ์ (dep `qrcode` เดิม), เมนูสั่งไม่ได้สร้างแจกไม่ได้
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** `qrCartLink.test.ts` ใหม่ 23 (contract/decode strict/double-encode/mode derive/duplicate/unavailable/additive A+B/wiring ไม่แตะ `?cart=`) · Playwright `e2e/qr-order.spec.ts` ใหม่ 7/7 mobile viewport (bare add, reload ไม่ซ้ำ, duplicate ยกเลิก/ยืนยัน, append เมนูสอง, addon builder, QR เสีย/ปิดขายไม่แตะตะกร้า, checkout→เพิ่มเมนู) — catalog/brand mock ที่ network layer เท่านั้น ไม่แตะ prod data · regression `cartDeepLink`+`r104OneLinkOneCart`+`cartLineIdentity`+`cartPersistence` เขียว · vitest เต็ม **322 ไฟล์/3,612 ผ่าน** · tsc 0 · lint OK · build OK
- **ไฟล์:** src/lib/qrCartLink.ts (ใหม่), src/components/cart/QrDuplicateConfirm.tsx (ใหม่), src/components/layout/Layout.tsx, src/pages/CartPage.tsx, src/pages/CheckoutPage.tsx, src/components/admin/ProductQrPanel.tsx (ใหม่), src/pages/admin/AdminProducts.tsx, src/__tests__/qrCartLink.test.ts (ใหม่), e2e/qr-order.spec.ts (ใหม่)
- **LIVE_TEST_PENDING (Owner):** Admin Products → ดาวน์โหลด QR เมนูไม่มีแอดออน → สแกนกล้องมือถือจริง ต้องเห็นเมนูในตะกร้า+ไป `/cart` · สแกนซ้ำต้องถามยืนยัน · เมนูมีแอดออนต้องเปิดตัวเลือกก่อน · สแกนเมนูที่สองต้องมีทั้งสองรายการ · กดไป Checkout ต้องสั่งต่อได้ตาม guest OTP/logged-in เดิม (ห้ามถือว่า unit/E2E แทนการสแกนเครื่องจริง)

---

## R206 — 2026-12-12 — เพดานเมนูพรีออเดอร์ต่อวันตั้งค่าได้ 1–7 (เดิมบังคับเป๊ะ 2/วัน) + เตือนเมื่อเกิน
- **สถานะ:** CODE_CLOSED + GATES PASS (client) · **MIGRATION_APPLIED (256 — production, Owner apply ผ่าน 2026-12-12) + LEDGER RECONCILED** · LIVE_TEST_PENDING · แผน `.kilo/plans/1797052073856-preorder-menus-per-day-ceiling-plan.md`
- **อัปเดตหลัง apply (2026-12-12):** AI พิสูจน์ production ซ้ำ — marker probe: `publish_menu_schedule` body มี `preorder_menus_per_day`, `order_setting('preorder_menus_per_day',2)` คืน 2 · พบ LEDGER DRIFT 252–256 (schema 252=`marketing_video_jobs.mode`, 253=`video_storyboard_scenes`, 254=`video_templates.background_url`, 255=`compute_delivery_fee` มี `free_shipping_enforced`, 256=`preorder_menus_per_day` อยู่จริงครบ แต่ `schema_migrations` ว่าง) → `supabase migration repair --status applied 252 253 254 255 256` (ledger-only, ไม่รัน SQL ซ้ำ) → `supabase migration list --linked` Remote 252–256 ครบ · **251 ไม่ repair** (probe `marketing_create_system_draft_v2` = ไม่อยู่ใน prod = ยังไม่ apply ถูกต้อง) · targeted R206 ที่ HEAD `774b32a9` ผ่าน 4 ไฟล์/46 เทสต์ · เหลือ Owner LIVE_TEST บนไลฟ์ตาม WORK_QUEUE R206
- **ที่มา/มติ Owner (2026-12-12 ในแชท):** ปฏิทินจองล่วงหน้าเดิมบังคับ 2 เมนู/วันเป๊ะ (migration 123) → เปลี่ยนเป็นเพดานสูงสุดต่อวันที่ตั้งได้ 1–7 โดย (1) เพดาน = ค่าสูงสุด Publish ได้ 1–เพดานรายการ เกิน = เตือน+บล็อก (2) คีย์เดียว `order_policy.preorder_menus_per_day` ทุกวัน default 2 (3) draft ติ๊กเกินได้แต่เตือนสด+Publish ไม่ผ่าน (4) ลดเพดานทีหลังไม่ถอดเผยแพร่เดิม แค่เตือนในปฏิทิน
- **แก้:** (1) `orderPolicy.ts`: field ใหม่ typed (min1/max7/step1/default2 — ช่องกรอกโผล่ใน OrderPolicyPanel อัตโนมัติ ไม่แตะ AdminSettings.tsx) (2) `bmbMenuSchedule.ts`: `PREORDER_MENUS_PER_DAY_*` + `clampMenusPerDay` แหล่งเดียว, `checkPublishReady(rows, valid, maxPerDay=2)` เลิกเช็ก `!==2` (3) `AdminMenuSchedule.tsx`: อ่านเพดานจาก order_policy, แถบนับสด `schedule-draft-count` + กล่องแดง `schedule-over-ceiling` ทันทีที่ติ๊กเกิน, หัวข้อ/unit week strip เป็น `{rows}/{menusPerDay}` + สีแดงเมื่อเกินเพดาน (published คงเดิมตามมติข้อ 4), reason อ้าง migration 256 (4) `supabaseMock`: mirror อ่านเพดานจาก business_settings + `validCount !== rows.length` (5) **migration 256**: `publish_menu_schedule` supersede เงื่อนไขจำนวนของ 123 — `v_total > ceiling → ERR_MENU_COUNT_INVALID (max % per day)`, `v_valid <> v_total → ERR_PRODUCT_INVALID`, ceiling clamp 1–7 ผ่าน `order_setting(...,2)`, audit+return เพิ่ม `ceiling`, unpublish ไม่เช็กเงื่อนไขคงเดิม, ไม่ seed ค่า (6) `contracts_256` ใหม่ (Q1–Q8) + ต่อสาย CI `contract-tests.yml` และ `w2_fresh_replay_full.sh`, แก้ P1 ของ `contracts_123` (publish-1 ผ่านใต้เพดาน default — runtime ยัง UNVERIFIED ในเครื่องนี้: Docker daemon ไม่ทำงาน, ให้ CI รันยืนยัน)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** `menuSchedule` ปรับกฎเดิม + เคส R206 ใหม่ (เพดานจาก settings 4, clamp 99→7/0→1/ข้อความพัง→2, invalid ที่ 1 รายการ) + `r206PreorderCeiling.test.ts` ใหม่ 7 · targeted 6 ไฟล์/85 ผ่าน · vitest เต็ม **322 ไฟล์/3,612 ผ่าน** · tsc (ใน build) 0 · build OK · lint ไฟล์งาน R206 สะอาด (ชุดเต็มแดง 1 จุด `Layout.tsx:347` งาน QR ของอีกเซสชันที่ทำขนาน — ไม่เกี่ยวกับ R206, ไม่แตะต้อง)
- **ไฟล์:** src/lib/orderPolicy.ts, src/lib/bmbMenuSchedule.ts, src/pages/admin/AdminMenuSchedule.tsx, src/__tests__/helpers/supabaseMock.ts, src/__tests__/menuSchedule.test.ts, src/__tests__/r206PreorderCeiling.test.ts (ใหม่), supabase/migrations/256_preorder_menus_per_day_ceiling.sql (ใหม่), e2e/contracts_256_preorder_menus_per_day.sql (ใหม่), e2e/contracts_123_menu_publish.sql, e2e/ci/w2_fresh_replay_full.sh, .github/workflows/contract-tests.yml
- **LIVE_TEST_PENDING (Owner):** apply 256 (backup → db push → `migration list --linked` ไม่มี Remote ว่าง) แล้ว: (ก) AdminSettings นโยบายสั่งซื้อฯ ตั้งเพดาน 3 บันทึก/รีเฟรชคงค่า (ข) Menu Schedule ติ๊ก 4 → เตือนแดงทันที+Publish กดไม่ได้, ลดเหลือ 3 → Publish ผ่าน week strip `3/3` ลูกค้าเห็นครบ (ค) ตั้ง 7 → ลง 5 ได้ (ง) ตั้งกลับ 2 → วัน 5 รายการยังเผยแพร่เดิมแต่ strip แดงเตือน

---

## R205 (เฟส 2) — 2026-12-12 — Push UI ที่ขาด: copy แหล่งเดียว + เห็นอุปกรณ์ตัวเอง + เช็กลิสต์แอดมิน (แผน R205 ครบ)
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only (ไม่แตะ backend ตามมติ Owner) · LIVE_TEST_PENDING · **แผน R205 ครบทั้ง 4 เฟส (0-1, F, 2)**
- **ที่มา/ตรวจจริงก่อนแก้:** Owner สั่งจัดระเบียบ "แจ้งเตือน PWA และอื่นๆไม่ขึ้น" รวมในแผน R205 ที่อนุมัติ (เฟส 2 ไม่แตะ backend) · ตรวจโค้ดพบว่า NotificationCenterPage **มี**สวิตช์ Web Push+สถานะอยู่แล้ว (R49) — ส่วนที่ขาดจริงคือ (1) ข้อความ error สองชุดคนละความละเอียด (prompt ละเอียดแยก ERR_NO_VAPID_KEY, ศูนย์แจ้งเตือนรวมปนกับ ERR_PUSH_DISABLED เป็นข้อความเดียวกัน) (2) ผู้ใช้เห็นสถานะเฉพาะเครื่องนี้ ไม่เห็นอุปกรณ์อื่นที่ลงทะเบียนกับบัญชีเดียวกัน ทั้งที่ `listMyPushSubscriptions` มีอยู่ (3) การ์ดแอดมิน (R204) ไม่มีเช็กลิสต์บอกเงื่อนไขครบที่ทำให้แจ้งเตือนขึ้น
- **แก้:** (1) `pushService`: เพิ่ม `pushErrorCopyThai` แหล่งเดียว (4 เคสบอกทางแก้) — `PushPermissionPrompt` ลบสำเนาเดิมมาใช้ร่วม, `NotificationCenterPage.togglePush` ใช้ร่วม (แยก "ยังไม่มีคีย์ VAPID" ออกจาก "ผู้ดูแลยังไม่เปิด" ชัดเจน) (2) ศูนย์แจ้งเตือนโหลด `listMyPushSubscriptions` แสดง `push-devices` (user_agent/วันลงทะเบียน/ส่งสำเร็จล่าสุดหรือ "ยังไม่เคยส่งสำเร็จ") + รีโหลดหลังเปิด/ปิดสำเร็จ (3) `AdminSettings` การ์ด 🔔 เพิ่ม `push-config-checklist`: คีย์สาธารณะตั้งหรือยัง (ตามค่าจริง) / สวิตช์เปิดหรือปิด / ขั้นทดสอบที่เครื่องลูกค้า (/notifications) / คีย์ไม่ตรงคู่ EF secret = 503 ให้ช่างเช็ค secret (ห้ามวางคีย์ส่วนตัว)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r205PushUi.test.ts` (4) · ปรับ `r70ChatNotifyPwa` ให้ตรวจ copy ที่แหล่งใหม่ · gates: **vitest เต็ม 320 ไฟล์ / 3,579 ผ่าน · tsc 0 · lint OK · build OK**
- **ไฟล์:** src/lib/pushService.ts, src/components/notification/PushPermissionPrompt.tsx, src/pages/NotificationCenterPage.tsx, src/pages/admin/AdminSettings.tsx, src/__tests__/r205PushUi.test.ts (ใหม่), src/__tests__/r70ChatNotifyPwa.test.ts
- **LIVE_TEST_PENDING (Owner):** (1) AdminSettings การ์ด 🔔: ถ้าคีย์สาธารณะยังว่าง วางคีย์คู่เดียวกับ EF secret แล้วบันทึก + เปิดสวิตช์ (2) มือถือล็อกอินลูกค้า → `/notifications` → กดสวิตช์ Web Push + อนุญาต → ต้องเห็น "เปิดอยู่บนเครื่องนี้" และรายการอุปกรณ์ตัวเอง ≥1 เครื่อง (3) สั่งออเดอร์ทดสอบ/รอแจ้งเตือนสถานะ → push ต้องเด้ง ถ้ายังไม่เด้งดูเช็กลิสต์ในหน้าที่ 3 ข้อ (คีย์ตรงคู่/อนุญาตบนเครื่อง/ล็อกอินลูกค้า) · อนาคตที่ยังไม่ทำ (รออนุมัติแยก): ปุ่มส่งทดสอบจากแอดมิน + จำนวนอุปกรณ์รวม ต้องเพิ่ม migration/EF

---

## R205 (เฟส F) — 2026-12-12 — Floating เป็นหมวดเฉพาะ 🪧 โฆษณาลอย (เลือกทุกแหล่งโปร่งใส + บันทึกอัตโนมัติ + Preview จริง)
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only · LIVE_TEST_PENDING · เฟส 2 (Push UI) ยังค้างตามแผนที่อนุมัติ
- **ที่มา:** Owner เพิ่มงานกลางแผน: "จัดการแท็บของโฟลตติ้งโดยเฉพาะ ให้เลือกจากทุกแหล่งที่มีมาตั้งได้ง่าย แบบเดิมเคยมี แยกออกมาเป็นหมวดจัดการเฉพาะ" + เลือกที่อยู่ "แท็บใหม่ใน /admin/marketing" · ตรวจโค้ดเดิม: `FloatingAdTab` ฝังท้ายสุดของแท็บ report_settings (หลังงบ/โค้ด/ตารางเผยแพร่/กติกา) + pool กรองเงียบ (โปรปิด/ไม่มีรูป/รออนุมัติ, โพสต์ไม่เผยแพร่ ไม่โผล่เลย) + บันทึกต้องเลื่อนขึ้น Section A เอง (ลืม = การ์ดหาย) + Preview จาก config.items ล้วนไม่ผ่าน resolver + สวิตช์แยกแหล่งใน UI ที่ resolver ไม่เคยอ่าน (ปิดแหล่งแล้วยังแสดง)
- **แก้:** (1) `AdminMarketing`: เพิ่มแท็บ `floating_ad` "🪧 โฆษณาลอย" ระหว่างแท็บอนุมัติกับรายงาน, LEGACY `floating_ad` ชี้แท็บตรง, ย้าย `<FloatingAdTab>` จากท้าย report_settings มาอยู่แท็บใหม่แท็บเดียว + ปุ่มลัดไป Floating ในหน้าสร้างภาพทั้งสองหน้า (AdminMarketing setTab / ContentTab navigate ?tab=floating_ad) ชี้ตาม (2) `FloatingAdTab`: pool ทุกแหล่งเห็นครบพร้อม `reason` รายตัว + `canAdd` (โปร: ยังไม่ติ๊กแบนเนอร์/ไม่มีรูป/ปัดตก/ยังไม่ส่งตรวจ = เพิ่มไม่ได้จางกำกับ; รออนุมัติ/ปิดอยู่/หมดช่วง = เพิ่มไว้ก่อนได้พร้อมเหตุผล · โพสต์/เมนูเงื่อนไขเดียวกัน) + ช่องค้นหา `floating-pool-search` (3) การ์ดทุกการแตะบันทึกอัตโนมัติผ่าน `persist()` (เพิ่ม/ย้าย/เปิด-ปิด/นำออก/แก้ไข) เตือนเฉพาะเมื่อบันทึกพลาด (4) Preview + แถบสรุปสดใช้ `resolveFloatingAdCards` ตัวเดียวกับหน้าร้าน (`floating-live-count`) และการ์ดที่บันทึกไว้แต่ยังไม่ขึ้นมีเหตุผลรายใบในตาราง (`floating-item-reason-*`) (5) ตัดการ์ดสวิตช์แยกแหล่ง (sources.enabled/maxItems) ออกจาก UI เหลือเพดานรวม maxCount ตามความจริงของ resolver (ข้อมูล sources ใน config เดิมไม่แตะ)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r205FloatingTab.test.ts` (6) · ปรับ `marketingClient.test.ts` ตามมติ (floating_ad เป็นแท็บที่ 5) · gates: **vitest เต็ม 319 ไฟล์ / 3,575 ผ่าน · tsc 0 · lint OK · build OK**
- **ไฟล์:** src/pages/admin/AdminMarketing.tsx, src/components/admin/FloatingAdTab.tsx, src/components/admin/ContentTab.tsx, src/__tests__/r205FloatingTab.test.ts (ใหม่), src/__tests__/marketingClient.test.ts
- **LIVE_TEST_PENDING (Owner):** hard-refresh → แท็บ 🪧 โฆษณาลอย: เห็นสรุป "แสดงจริงตอนนี้ N ใบ" ตรงหน้าแรก + การ์ดค้างมีเหตุผลกำกับ · pool ค้นหา/เห็นรายการจางพร้อมเหตุผล · เพิ่มการ์ดโปรที่อนุมัติแล้ว → รีเฟรชต้องไม่หาย (auto-save) → หน้าแรกการ์ดลอยขึ้น (ถ้าโปรเปิดใช้+อยู่ในช่วงเวลา)

---

## R205 (เฟส 0-1) — 2026-12-12 — สถานะโปรเดียวตรงกันทุกหน้า (เลิกป้ายรอตรวจตลอดกาล + ตัวเลขนับคิว 0 หลอก)
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only · LIVE_TEST_PENDING · เฟส F (Floating แท็บเฉพาะ) และเฟส 2 (Push UI) ยังค้างตามแผนที่อนุมัติ
- **ที่มา:** Owner ส่งภาพไลฟ์ 3 ใบสถานะตีกัน ("ต้อนรับลูกค้าใหม่" อนุมัติแล้วในคิวแต่รายการโปรยังขึ้นรอตรวจเนื้อหา; หน้าคิวนับ 0 ทุกแท็บ) และสั่งวิเคราะห์+เสนอแผนก่อน (ห้ามแก้โค้ดเอง) → อนุมัติแผนรวมครบ 2026-12-12 · พิสูจน์ต้นตอจากโค้ด: (1) `PromotionsTab.tsx:327` ป้ายรอตรวจเนื้อหาเป็นเงื่อนไข `p.is_banner` อย่างเดียว ไม่มีใครโหลดสถานะอนุมัติมาเลยทั้งสองหน้าใช้ (2) `ApprovalHistoryTab` fetch ตามแท็บแล้ว counts นับจาก `items` ที่กรองแล้ว → แท็บอื่นเป็น 0 เสมอ (3) ไม่มีสถานะกลาง: badge เปิด/พัก (is_active) แยกจากอนุมัติและช่วงวันที่ โปรหมดอายุไม่มีป้าย เรียงตาม created_at ล้วน
- **แก้ เฟส 0:** ใหม่ `src/lib/promoStatus.ts` — `derivePromoDisplayStatus(promo, approvalById, todayKey)` คืน {approval, window, group, label, tone, nextAction} ตัดสินตามลำดับ ปัดตก > หมดอายุ > รอตรวจ/ยังไม่ส่ง > ยังไม่เริ่ม > อนุมัติแล้วแต่ปิด > กำลังใช้ได้ (กลุ่ม 0-5 สำหรับเรียงรายการ)
- **แก้ เฟส 1:** (1) `PromotionsTab` โหลด `listContentApprovals({limit:500})` เองเป็น approvalById (ใช้ได้ทั้งหน้าเต็มและแผงฝัง R201) · ป้ายหลักเดียวจาก derive (data-testid promo-status-chip) + ป้ายอนุมัติรองตามจริง (pending ลิงก์คิวเดิม / approved ✅ / rejected ❌ / unsent 📝) · บรรทัด "ขั้นถัดไป:" ต่อการ์ด · หัวกลุ่ม PROMO_GROUP_LABELS เรียงตามกลุ่มแล้วใหม่สุดก่อน · เปิดใช้โปรนอกช่วงเวลา (หมดอายุ/ยังไม่เริ่ม) มี confirm เตือน · บันทึกฟอร์มเตือนเมื่อรหัสโค้ดมีวรรค/สัญลักษณ์พิเศษ (ยืนยันต่อได้ ไม่บล็อกของเดิม) · รีโหลด approvals หลังบันทึกแบนเนอร์ (2) `ApprovalHistoryTab` โหลดทุกสถานะครั้งเดียว limit 500 แล้วนับ/กรองฝั่ง client + ข้อความว่างของ pending บอกทางไปแท็บที่ตรวจแล้ว
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `promoStatus.test.ts` (8: เคสไลฟ์จริงของ Owner + ลำดับกลุ่ม 0-5) · ใหม่ `r205PromoStatusConsistency.test.ts` (5) · ปรับ assertion `r203` ให้ตรงสัญญาโหลด-all ใหม่ · gates: **vitest เต็ม 318 ไฟล์ / 3,569 ผ่าน** (รอบแรกรายงาน "Errors 1" แบบไม่มีเทสต์ตก — รันซ้ำเต็มชุดหาย สันนิษฐาน flaky unhandled) · tsc 0 · lint OK · build OK
- **ไฟล์:** src/lib/promoStatus.ts (ใหม่), src/components/admin/PromotionsTab.tsx, src/components/admin/ApprovalHistoryTab.tsx, src/__tests__/promoStatus.test.ts (ใหม่), src/__tests__/r205PromoStatusConsistency.test.ts (ใหม่), src/__tests__/r203PromoApprovalVisibility.test.ts
- **LIVE_TEST_PENDING (Owner):** hard-refresh → รายการโปร (ทั้งในแท็บตั้งค่าและหน้าโปรโมชั่น) ต้องเห็นป้ายเดียวตรงคิว: โปรที่อนุมัติแล้วขึ้น ✅ อนุมัติแล้ว + ป้ายหลักบอกขั้นถัดไป (เช่น ⏸️ ปิดอยู่ (พัก) สำหรับโปรที่อนุมัติแต่ยังไม่เปิดใช้ — ตรงนี้ต้องกดเปิดใช้เอง) · โปรหมดอายุอยู่กลุ่มท้ายสุด ⌛ · หน้าคิวตัวเลข รอ/อนุมัติ/ปัดตก/ทั้งหมด ต้องตรงข้อมูลจริง

---

## R204 — 2026-12-12 — Floating ที่อนุมัติแล้วไม่ขึ้น (gate เทียบ URL รูปพังถาวร) แก้เป็น approval_id + หน้าแอดมินตั้งค่า PWA Push ได้แล้ว
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only (ไม่มี migration/EF ใหม่) · LIVE_TEST_PENDING (Owner ดูการ์ดบนหน้าแรก + ตั้งคีย์สาธารณะ/test push บนเครื่องจริง)
- **ที่มา:** Owner 2026-12-12: "โฟลตติ้งที่แนบลิ้งไปแล้วอนุมัติแล้วไม่เห็นขึ้น แจ้งเตือน pwa และอื่นๆไม่ขึ้น ตรวจสอบหน่อย" → ไล่สายจริง 2 เรื่อง:
  - **Floating:** โปรต้องครบ 4 เงื่อนไขจึงขึ้น (1) มีการ์ดใน FloatingAdTab config.items + enable + บันทึก (2) is_banner + is_active (3) อยู่ในช่วงวันที่ (4) คิวอนุมัติผ่าน — เงื่อนไขข้อ 4 พังถาวร: resolver เดิมเช็กว่า `banner_image` อยู่ในชุด `approvedImages` (image_url ของแถว content_approvals ที่ approved) แต่แถวที่สร้างก่อน R203 ไม่เคยแนบ image_url (submit ไม่ส่งรูป) → Set ไม่มี URL นั้น → การ์ดถูก `continue` ทิ้งแม้กดอนุมัติแล้ว และแก้ลิงก์รูปโปรทีหลังก็หลุด gate ซ้ำ
  - **PWA Push:** โค้ดฝั่งเครื่อง/ SW / EF ครบและปกติ (sw.ts push handler, PushPermissionPrompt auto-heal R70, chain notifications→notification-dispatcher→push-send) แต่ตัวตั้งค่า `business_settings.push_config` ถูก seed ด้วย `vapid_public_key: ""` (migration 115) และ**ไม่มีหน้าแอดมินให้ตั้งค่านี้เลย** → ถ้า DB ยังว่าง `enablePush` คืน ERR_NO_VAPID_KEY ตลอด เปิดแจ้งเตือนบนอุปกรณ์ไม่ได้ (เอกสารเก่ายืนยันเคยมีปัญหา push_subs=0)
- **แก้:** (1) `floatingAdResolver`: เพิ่ม `approvedApprovalIds` — ถ้ามี approval_id บนโปรและ caller ส่งชุด ids → ตัดสินด้วย ids เท่านั้น (อนุมัติแล้วผ่านแม้วงรูปในคิวว่าง, ยังไม่ผ่านซ่อนแม้รูปตรง) · ไม่ส่ง ids = fallback gate รูปเดิม (เทสต์เดิมผ่าน) (2) `HomePage`: โหลด `id,image_url` ของคิว banner ที่ approved เก็บทั้งสองชุด ส่ง approvedApprovalIds เข้า resolver (เลิกกรอง `.not(image_url is null)` อย่างเดียว) (3) `AdminSettings`: การ์ด 🔔 การแจ้งเตือนบนอุปกรณ์ (PWA Push) — สวิตช์เปิดระบบ + ช่องคีย์สาธารณะ VAPID + subject + เตือนแดงเมื่อคีย์ว่าง (`push-config-key-warning`) + ปุ่มบันทึกผ่าน setBusinessSetting ชุดเดิม (push_config เข้า TYPED_FORM_KEYS · คีย์ส่วนตัวยังเป็น EF secret `VAPID_PRIVATE_KEY` เท่านั้นและต้องเป็นคู่เดียวกับคีย์สาธารณะที่ตั้ง) (4) คำอธิบายใน PromotionCodesPanel แก้เป็นสองขั้นตรงจริง: อนุมัติที่แท็บอนุมัติ → เพิ่มการ์ดใน Floating Ad → บันทึก
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** floatingAdResolver +1 เคส (gate approval_id precedence 2 ทิศทาง, รวม 14) · ใหม่ `r204FloatingPushDiagnostics.test.ts` (5: resolver precedence/HomePage โหลด+ส่ง ids/คำอธิบายสองขั้น/AdminSettings การ์ด push ครบ/เตือนคีย์ว่าง+ห้ามคีย์ส่วนตัว) · gates: **vitest เต็ม 316 ไฟล์ / 3,556 ผ่าน · tsc 0 · lint OK · build OK**
- **ไฟล์:** src/lib/floatingAdResolver.ts, src/pages/HomePage.tsx, src/pages/admin/AdminSettings.tsx, src/pages/admin/AdminMarketing.tsx, src/__tests__/floatingAdResolver.test.ts, src/__tests__/r204FloatingPushDiagnostics.test.ts (ใหม่)
- **LIVE_TEST_PENDING (Owner):** (ก) Floating: hard-refresh หน้าแรก → การ์ดโปรที่อนุมัติแล้ว+เพิ่มใน Floating Ad+บันทึกไว้ต้องลอยขึ้น (ถ้ายังไม่เพิ่มการ์ด: แท็บ 📈 ตั้งค่า → Floating Ad → รายการว่างโปรโมชั่น → + เพิ่ม → 💾 บันทึกการตั้งค่าทั้งหมด) (ข) Push: AdminSettings การ์ด 🔔 — ถ้าขึ้นเตือนแดงคีย์ว่าง ให้วางคีย์สาธารณะ VAPID ที่เป็นคู่กับคีย์ส่วนตัวใน EF secret (VAPID_PRIVATE_KEY) แล้วบันทึก → มือถือล็อกอินลูกค้า → กดเปิดแจ้งเตือน → สั่งออเดอร์ทดสอบดูว่า push เด้ง (ถ้าคีย์ไม่ตรงคู่ EF จะคืน 503 ERR_VAPID_REJECTED — ต้องให้เทคนิคเช็ค secret ฝั่งเซิร์ฟเวอร์) · หมายเหตุ: การ์ดใน Preview ของ FloatingAdTab มาจาก config.items โดยตรงและอาจโชว์การ์ดที่ยังไม่ผ่านอนุมัติ — ของจริงตัดสินด้วย resolver

---

## R203 — 2026-12-12 — โค้ดแบนเนอร์ที่สร้างเข้าคิวอนุมัติแล้วหาเจอ (pending ไม่ถูกกรอง "วันนี้" ซ่อน + แนบรูปเข้าคิว)
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only · LIVE_TEST_PENDING (Owner เปิดแท็บอนุมัติ เห็นแถวแบนเนอร์พร้อมรูป + กดอนุมัติบนไลฟ์)
- **ที่มา:** Owner 2026-12-12 ส่งภาพไลฟ์ `/admin/marketing` แท็บ ☑️ อนุมัติ & ตั้งเวลา (ตัวกรอง 📅 วันนี้, "ยังไม่มีเนื้อหาในช่วง วันนี้"): "โค้ดที่สร้างถูกส่งไปรอตรวจอนุมัติที่ไหน มีขึ้นบอกแต่ตามาหาไม่เจอ" → ไล่โค้ดจริง: (1) บันทึกโค้ดที่ติ๊กแบนเนอร์ → `submitContentForApproval('banner', ...)` ลง `content_approvals` (CNT-01) + toast บอกส่งคิวแล้ว (2) คิวที่เปิดอยู่กรองด้วย `shouldShowApproval` ตาม created_at กับช่วงวันที่ที่เลือก ค่าเริ่มต้น "วันนี้" → รายการที่สร้างเมื่อคืน (2026-12-11) ถูกซ่อนทั้งที่ยัง pending (3) ตอน submit ไม่ส่ง `image_url` → แถวในคิวไม่มีรูป จำไม่ได้ (4) โค้ดที่ไม่ติ๊กแบนเนอร์จะ**ไม่**เข้าคิว (ใช้ทันทีตามเงื่อนไขโปร) — ต้องสื่อสารชัด
- **ตรวจได้ที่ไหน (คำตอบรองรับใน UI แล้ว):** แท็บ ☑️ อนุมัติ & ตั้งเวลา ใน `/admin/marketing` (ปุ่ม ✅/✖ บนแถว) หรือ `/admin/marketing-promotions?tab=approvals` (แท็บย่อย ⏳ รออนุมัติ ค่าเริ่มต้น) · ป้าย 🛡️ รอตรวจเนื้อหา บนรายการโค้ดลิงก์ไปหน้าที่สองอยู่แล้ว · อนุมัติแล้วแบนเนอร์จึงแสดง (resolver เช็ก approval + ต้องมีรายการใน Floating Ad config)
- **แก้:** (1) `shouldShowApproval`: `pending` ผ่านทุกช่วงวันที่เสมอ (รายการตรวจแล้วค่อยกรองตามวันที่) (2) `PromotionsTab.handleSave`: ส่ง `row.banner_image` + `form.banner_mascot` เป็น image_url/mascot เข้า submit ด้วย + toast บอกที่ตรวจ ("ไปอนุมัติที่แท็บ ☑️ อนุมัติ & ตั้งเวลา") (3) การ์ดคิวใน AdminMarketing แสดงรูปตัวอย่าง `mk-approval-img-*` เมื่อมี image_url (4) คำอธิบายใน `PromotionCodesPanel` เพิ่มย่อหน้า "เรื่องการอนุมัติ" (ติ๊กแบนเนอร์=เข้าคิว CNT-01 ตรวจที่ไหน / ไม่ติ๊ก=ใช้ทันที)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r203PromoApprovalVisibility.test.ts` (5: pending bypass ตัวกรองวันที่ + การ์ดมีรูปตัวอย่าง / submit ส่งรูป+toast บอกที่ตรวจ / แผงบอกกฎอนุมัติชัด / ลิงก์ป้ายรอตรวจ+ApprovalHistoryTab เปิด pending ค่าเริ่มต้นคงอยู่) · gates: **vitest เต็ม 315 ไฟล์ / 3,550 ผ่าน · tsc 0 · lint OK · build OK**
- **ไฟล์:** src/pages/admin/AdminMarketing.tsx, src/components/admin/PromotionsTab.tsx, src/__tests__/r203PromoApprovalVisibility.test.ts (ใหม่)
- **LIVE_TEST_PENDING (Owner):** hard-refresh → แท็บ ☑️ อนุมัติ & ตั้งเวลา (ตัวกรองวันนี้อยู่) → ต้องเห็นแถวแบนเนอร์ที่สร้างไว้ก่อนหน้านี้พร้อมรูป → กด ✅ อนุมัติ → ไปตั้งค่า Floating Ad ให้รายการโปรนั้นแสดง (ถ้ายังไม่ได้ตั้ง) → แบนเนอร์ขึ้นหน้าแรก · สร้างโค้ดใหม่แบบติ๊กแบนเนอร์แล้ว toast ต้องบอกที่ตรวจ

---

## R202 — 2026-12-11 — ช่องลิงก์รูปแบนเนอร์ในฟอร์มสร้างโค้ดโปร วาง URL ได้ (ปลด readOnly + พรีวิวรูป)
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only · LIVE_TEST_PENDING (Owner วาง URL รูปแบนเนอร์บนไลฟ์)
- **ที่มา:** Owner 2026-12-11 ทดสอบไลฟ์ R201 ส่งภาพฟอร์มสร้างโค้ดโปร: ช่อง "ลิงก์รูปแบนเนอร์ (จัดการรูปที่แท็บ สร้างเนื้อหา)" เคอร์เซอร์เข้าได้แต่ "มันวางลิ้งไม่ได้น่ะ" → ตรวจโค้ด: `PromotionsTab` input `promo-banner-image-url` มี prop `readOnly` ติดไว้ทั้งที่ผูก `onChange` (ContentTab ช่องเดียวกันแก้ไข/วางลิงก์ภายนอกได้ปกติ · ค่าบันทึกผ่าน `validatePromotionForm` trim → `upsertPromotion` อยู่แล้ว แค่แก้พิมพ์ไม่ได้)
- **แก้:** `src/components/admin/PromotionsTab.tsx` — ลบ `readOnly` ออกจากช่องลิงก์รูปแบนเนอร์ (วาง URL/พิมพ์เองได้ทันที) + เปลี่ยน placeholder เป็น "ลิงก์รูปแบนเนอร์ (วาง URL รูปที่นี่ได้เลย)" + ข้อความกำกับชี้ว่าวางลิงก์ในช่องด้านบนได้เลย (จัดการที่แท็บสร้างเนื้อหายังทำได้เหมือนเดิม) + พรีวิว `<img>` จากลิงก์ (`promo-banner-preview`) เมื่อกรอกลิงก์ จะได้เช็คว่าลิงก์ใช้ได้ก่อนกดบันทึก
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r202PromoBannerLink.test.ts` (3: input ไม่มี readOnly + onChange/banner_image ผูกอยู่ + placeholder ชวนวาง URL / พรีวิวรูปเมื่อมีลิงก์ / ค่าบันทึกผ่าน validate+upsert ชุดเดิม) · gates: **vitest เต็ม 314 ไฟล์ / 3,545 ผ่าน · tsc 0 · lint OK · build OK**
- **ไฟล์:** src/components/admin/PromotionsTab.tsx, src/__tests__/r202PromoBannerLink.test.ts (ใหม่)
- **LIVE_TEST_PENDING (Owner):** hard-refresh → แท็บ 📈 ตั้งค่า → เปิดฟอร์มสร้าง/แก้โค้ด → วาง URL รูปแบนเนอร์ในช่อง "ลิงก์รูปแบนเนอร์" ต้องวางได้ + เห็นตัวอย่างรูป → บันทึก → รูปแสดงเป็นแบนเนอร์

---

## R201 — 2026-12-11 — จุดสร้างโค้ดโปรกลับมาอยู่ในแท็บ 📈 รายงาน & ตั้งค่า + ยุบตารางเผยแพร่เป็น dropdown รายแถว
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only (ไม่มี migration/EF/API ใหม่) · LIVE_TEST_PENDING (Owner สร้างโค้ดทดสอบ + กางแถวเผยแพร่บนไลฟ์)
- **ที่มา:** Owner 2026-12-11 เปิดไลฟ์ `/admin/marketing` แท็บ 📈 รายงาน & ตั้งค่า (เห็นแผง 💰 งบประมาณ & Kill Switch มาแล้ว) แต่หาที่ตั้งค่า/สร้างโค้ดโปรใหม่ไม่เจอ "จำได้มันเคยมี หายไปไหน เอามาไว้ในนี้" + สั่งยุบตารางคอลัมน์ โพสต์/สถานะ/เผยแพร่เมื่อ/Provider ID/ครั้งที่ยิง/ข้อผิดพลาด เป็น dropdown → ตรวจโค้ดจริง: จุดสร้างโค้ดคือ `PromotionsTab` ที่หน้า `/admin/marketing-promotions?tab=promotions` ส่วน `/admin/promotions` เป็น redirect และไม่มีในเมนูหลัก จึงมองไม่เห็นจากหน้านี้
- **แก้:** (1) `PromotionsTab` เพิ่ม prop `embedded` (ซ่อนหัวหน้าเต็มหน้า + กริดฟอร์ม responsive เฉพาะโหมดฝัง หน้าเดิมไม่เปลี่ยน) (2) `AdminMarketing` แท็บ `report_settings` เพิ่ม `PromotionCodesPanel` ต่อจาก `PromotionBudgetPanel` — โหลดโค้ดด้วย `getPromotionsAdmin`+`attachPromotionScope` ชุดเดิม แล้ว render `<PromotionsTab embedded>` (สร้าง/แก้/พักใช้/ลบ + validate `validatePromotionForm`/`upsertPromotion` ชุดเดิม ไม่สร้างฟอร์มซ้ำ) (3) ตารางเผยแพร่ในแท็บเดียวกัน → รายการ `<details>` รายแถว (`mk-publish-log`/`mk-publish-row-*`): แถวสรุป = ชื่อโพสต์+badge สถานะ, เปิด dropdown = เผยแพร่เมื่อ/Provider ID/ครั้งที่ยิง/ข้อผิดพลาด (ข้อมูลเดิมครบทุกช่อง แค่ไม่โชว์กว้างตลอดเวลา)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r201PromoCodesSettings.test.ts` (5: panel ฝังใต้แผงงบใน report_settings + ข้อมูลโหลดชุดเดิม / embedded ซ่อนหัวหน้า+ฟอร์ม responsive+CRUD เดิมครบ / หน้า marketing-promotions ไม่ฝังเหมือนเดิม / testid แผงงบเดิมคงอยู่ / ไม่มีตารางกว้างเดิม + dropdown มีครบ 4 ช่องรายละเอียด) · gates: **vitest เต็ม 313 ไฟล์ / 3,542 ผ่าน · tsc 0 · lint OK (758 ไฟล์) · build OK**
- **ไฟล์:** src/pages/admin/AdminMarketing.tsx, src/components/admin/PromotionsTab.tsx, src/__tests__/r201PromoCodesSettings.test.ts (ใหม่)
- **LIVE_TEST_PENDING (Owner):** เปิด `/admin/marketing` แท็บ 📈 รายงาน & ตั้งค่า → การ์ด 🎁 สร้างโค้ดโปรโมชั่นใต้แผงงบ: กด + สร้างโปรโมชั่นใหม่ กรอกโค้ด (เช่น BMBTEST) + ส่วนลด → บันทึก → ลองใช้โค้ดที่ตะกร้า + กลับมากดพักใช้/ลบได้ · การ์ด 📋 รายละเอียดการเผยแพร่: กดแถวโพสต์เพื่อกางดูเวลาเผยแพร่/Provider ID/ครั้งที่ยิง/ข้อผิดพลาด

---

## R200 — 2026-12-11 — จัดระเบียบ UI เจนภาพใหม่: ImageStudioPanel ตัวเดียว ขั้น ①-⑤ (รวม 2 สำเนา AdminMarketing+ContentTab)
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only (ไม่มี migration/EF/API ใหม่ · engine `unifiedImageGeneration` ไม่เปลี่ยน) · LIVE_TEST_PENDING (Owner ไล่ขั้น ①-⑤ บนไลฟ์ทั้ง 2 หน้า)
- **ที่มา:** Owner 2026-12-11 สั่งกลับมาเรื่องเจนภาพ+พรอมป์ล็อก UI: "การสร้าง ภาพเมนู ตำแหน่งวาง เลือกจากเมนูทั้งหมด (แท็บตามหัวข้อ — append เข้าชุดภาพโพสต์) มันอะไร ควรแยกให้ชัดไหม / ถ้าเป็นเมนูสตูดิโอถึงต้องอยู่ในแพกเกจอันนี้ไม่มีและวางตรงไหน / สร้างโพสต์สำหรับสื่ออะไรขนาดเท่าไร — แยกประเภทและหมวดหมู่และลำดับให้เหมาะสมเข้าใจใช้งานง่าย ระวังชนงานอีกแชท" → ตรวจโค้ดจริงพบ: ฟอร์มเจนภาพซ้ำ 2 สำเนา (AdminMarketing แท็บ 🎨 สร้างภาพ 2549 บรรทัด + ContentTab) ลำดับสลับ (picker ต้นแบบอยู่หลังปุ่มเจน/พรีวิวอยู่หน้า Studio) ฟิลด์ Studio extra ซ้ำ 2 จุดต่อหน้า + อ้าง "ล็อกมุมกล้อง" ที่โค้ดไม่มีจริง + "ตำแหน่งวาง" เป็นแค่ข้อความในพรอมป์ (ตัวเปิดใช้จริงคือ FloatingAdTab/is_banner แยกต่างหาก · menu_banner ไม่มีกลไกจริง)
- **แก้:** สร้าง `src/components/admin/ImageStudioPanel.tsx` เป็นแหล่งเดียวใช้ทั้ง 2 หน้า เรียงขั้น ① ประเภทภาพ (การ์ด 5 แบบ map PURPOSE เดิม + ผลลัพธ์/ขนาด px จริงใต้ตัวเลือก + การ์ดทางลัดไปวิดีโอเดิมโดยไม่ย้าย engine) ② ต้นแบบ (picker "เลือกเมนูต้นแบบจากเมนูทั้งหมด" แท็บหัวข้อจริง `buildHeadingGroups` — แตะ = เข้าชุด+เติมชื่อ/รายละเอียด/รูปอ้างอิง / ไฟล์เครื่อง browse หลายไฟล์ 1080px/500KB / ชุดภาพ ≤5 เห็นตลอด + บทบาทรูปต้นแบบ+สกัดวัตถุดิบเฉพาะ menu/studio) ③ รายละเอียดเฉพาะประเภท (แพกเกจ/ขนาดบรรจุเฉพาะโหมดตัดพื้นหลัง + คำอธิบายผล auto→ingredients / โปร-เทศกาลตามเดิม / ช่องตำแหน่งวางเปลี่ยนชื่อ "จะใช้ภาพนี้ที่ไหน (บอก AI — ยังไม่เปิดใช้ตำแหน่งนี้)" + คำอธิบายที่เปิดใช้จริงแต่ละที่ + ปุ่มไป Floating Ad) ④ ฉาก/สัดส่วน (ทุกตัวเลือกโชว์ px จริง `ASPECT_SIZE_PX` + โน้ตตัดพื้นหลัง 1024×1024 โปร่งใสเสมอ + ลายน้ำ/มาสคอต/ข้อความบนภาพ/overlay) ⑤ พรีวิวพรอมป์ล็อกให้ตรวจ (7 ส่วนตรงที่ส่งจริง) + แก้เองขั้นสูง → ปุ่มเจน → ผลเจน/QA → อัลบั้มแยกหมวด → ฟอร์มโพสต์ของแต่ละหน้า (ไม่แตะ business logic ของหน้า)
- **รวมพฤติกรรมที่ต่างกันแบบปลอดภัย:** ลบรูป = กันลบไฟล์ต้นทางแคตตาล็อก (จาก ContentTab เดิม) · browse = แบบใหม่หลายไฟล์ 1080/500KB (AdminMarketing เดิม) · guard โปรใช้ `hasPromoDetail` ของ service (เดิม ContentTab เช็กเอง/AdminMarketing ยิง EF แล้ว reject) · ContentTab คงโหมดเลือกอัลบั้ม replace + เตือน gen-only ผ่าน props (`albumPickMode`/`showGenOnlyWarning`) · AdminMarketing คง toggle ≤5 · `MAX_POST_IMAGES` ย้ายไปแหล่งเดียวกับ panel (AdminMarketing re-export กันของเดิมพัง) · เพิ่ม deep-link `?inner=` ใน AdminMarketing (ทางลัดวิดีโอจาก ContentTab + bookmark `?tab=studio` → แท็บสร้างภาพ)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r200ImageStudioPanel.test.ts` (8: panel ตัวเดียวทั้ง 2 หน้า / Studio extra ครั้งเดียว / ลำดับขั้น ①-⑤ ใน DOM / คำอธิบายตำแหน่งวาง+ลิงก์เปิดใช้จริง / โน้ตขนาดสตูดิโอ+px จริง / ทางลัดวิดีโอ / กันลบไฟล์แคตตาล็อก / โหมดเลือกอัลบั้มตามหน้า) + อัปเดต source-contract ที่ย้ายไฟล์ (r34/r38/r39/r44/r47/r63/r130/r143/r144/r145) โดยไม่ลดความเข้ม (ชี้แหล่งจริง + parent ต้อง render panel) · gates: **vitest เต็ม 312 ไฟล์ / 3,537 ผ่าน · tsc 0 · lint OK (eslint+brandNameGuard+languageSanity) · build OK**
- **ไฟล์:** src/components/admin/ImageStudioPanel.tsx (ใหม่), src/pages/admin/AdminMarketing.tsx, src/components/admin/ContentTab.tsx, src/__tests__/r200ImageStudioPanel.test.ts (ใหม่) + เทสต์เดิม 10 ไฟล์ที่อัปเดตที่ชี้แหล่ง
- **กันชนงานขนาน:** ตรวจ `git status` ก่อนเริ่มและก่อนจบ — งาน R199 (delivery) ของอีกแชทแตะเฉพาะไฟล์ delivery/checkout/AdminHubs/migration 255 ไม่ทับไฟล์งานนี้เลย (commit แยก pathspec เมื่อ Owner สั่งเท่านั้น)
- **LIVE_TEST_PENDING (Owner):** เปิด `/admin/marketing` แท็บ 🎨 สร้างภาพ และ `/admin/marketing-promotions?tab=content` ไล่ ①→⑤: เลือกเมนูต้นแบบจากแท็บหัวข้อเข้าชุด → โหมดตัดพื้นหลังเห็นแพกเกจ+โน้ต 1024 โปร่งใส → พรีวิวพรอมป์ตรงที่ส่งจริง → เจนโปรโดยไม่กรอกเงื่อนไขต้องถูก guard → ผลเจนเข้าอัลบั้มหมวดถูก → สร้างโพสต์เข้าคิวอนุมัติ (+ ข้อ 9 ของแผน: ปุ่ม "ตั้งเป็นโฆษณาลอย" เขียน legacy key vs canonical / ตัวเลือกแบนเนอร์เมนู — คงพฤติกรรมเดิมในงานนี้ รอ Owner ตัดสินแยก)
- **แผนอ้างอิง:** `.kilo/plans/1796962281587-image-studio-ui-reorganization.md` (taxonomy/ขนาด/ตารางตำแหน่งวางฉบับตรวจจากโค้ด)

---

## R195 — 2026-12-10 — แอดมินไม่แสดงผลบนมือถือ/แท็บเลต (Shell flex-row บีบเนื้อหา 0px)
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only (ไม่มี migration/EF) · LIVE_TEST_PENDING (Owner ทดสอบบนไลฟ์ด้วยมือถือจริง)
- **ที่มา:** Owner 2026-12-10 รายงาน "การแสดงผลของแอดมิน ในหน้าจอที่ไม่ใช่เดสก์ท็อปไม่แสดงผลเลย ทั้งมือถือและแท็บเลต" + ถามว่าระบบเป็น mobile-first ไหม — ตรวจโค้ดจริง: ระบบ (Tailwind v4 breakpoints เริ่มต้นแบบ min-width 640/768/1024 ไม่มี config ทับ + viewport ถูกต้อง) ฝั่งลูกค้า (Header `hidden md:flex`/`md:hidden`) และหน้าแอดมินชั้นใน (grid เริ่ม 1–2 คอลัมน์แล้วขยายด้วย `sm:/md:/lg:` ตารางอยู่ในกรอบ `overflow-x-auto`) เป็น mobile-first อยู่แล้ว ยกเว้น Shell แอดมิน
- **ต้นเหตุ:** `AdminNav` Shell (สร้างใหม่ใน commit `6a105d90`) เป็น `flex` แถวเดียวทุกขนาดจอ — บนจอต่ำกว่า 1024px แถบเมนูมือถือ `w-full` (flex-basis 100%) อยู่ข้างเนื้อหา `flex-1` (basis 0%) พื้นที่เหลือจึงเป็น 0 เนื้อหากว้าง 0px ล้นออกทางขวาและถูก `overflow-x: clip` ตัดทิ้ง เห็นเพียงแถบ "☰ เมนู" (≥1024px ปกติเพราะ trigger เป็น `display:none` — แท็บเลตแนวนอนจึงใช้ได้ แต่แนวตั้งพังตามมือถือ)
- **แก้:** `AdminNav.tsx` — shell เป็น `flex flex-col lg:flex-row` + กล่องเนื้อหา `lg:flex-1` (คง breakpoint `lg`, sidebar, drawer, BranchSwitcher เดิมทุกอย่าง) · QA พบ blocker เพิ่ม: `HubShell` ไม่มี padding แนวนอน หัวข้อหน้า Hub (Orders/Products ฯลฯ) ถูกตัดขอบจอบนมือถือ → `AdminHubs.tsx` เพิ่ม `px-4 lg:px-0` (≥1024px เหมือนเดิมเป๊ะ)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** QA จริงบนเบราว์เซอร์ (Edge/Playwright ล็อกอินบัญชีทดสอบแอดมินแบบอ่านอย่างเดียว ไม่แก้ข้อมูล) 23 หน้า `/admin` × 6 ขนาดจอ (390/768/820/1023/1024/1280) วัดขนาดกล่องจริง **138/138 ผ่าน** ไม่มี horizontal scroll ระดับหน้า + drawer (เปิดด้วยปุ่ม/ปิดด้วย backdrop·Esc·นำทาง) และแถบเมนู sticky ขณะเลื่อนผ่าน · regression: ขยาย `adminShell.test.ts` +2 เคส (stacking + HubShell padding รวม 9) และ Playwright spec ใหม่ `e2e/admin-shell-mobile.spec.ts` 3/3 · gates บน HEAD `2053f3b8` (รวม R193/R194 ของงานขนาน): **vitest 310 ไฟล์/3,506 ผ่าน · tsc+build PWA ผ่าน · lint OK**
- **ไฟล์:** src/components/admin/AdminNav.tsx, src/components/admin/AdminHubs.tsx, src/__tests__/adminShell.test.ts, e2e/admin-shell-mobile.spec.ts, e2e/adminMobileQa.cjs (สคริปต์ QA), .gitignore (ignore ภาพ/รายงาน QA `e2e/qa-admin-mobile*` ซึ่งเป็น artifact โลคัล)
- **commits:** `2a2937ba` (stack shell) · `7909b2e9` (แก้คอมเมนต์ JSX ผิดตำแหน่งจาก commit แรกซึ่งทำให้ parse พังชั่วคราว — ถูกบันทึกไว้ใน R193/R194 และแก้ทันทีก่อน QA/build ผ่านทั้งหมด) · `856f8722` (HubShell padding) · `165f0788` (regression guards)
- **กันชนงานขนาน:** pre-flight `git status` ก่อนแก้ทุกไฟล์ + commit แบบ pathspec เฉพาะไฟล์งานนี้ · งานสติกเกอร์ R193/R194 ของอีกเซสชัน commit สลับใน working tree เดียวกันโดยไม่มีไฟล์ทับกัน
- **LIVE_TEST_PENDING (Owner):** hard-refresh ล้าง Service Worker บนมือถือจริง/แท็บเลตแนวตั้ง → เข้า `/admin` ต้องเห็นเนื้อหาเต็มจอใต้แถบ "☰ เมนู" กดเปิด drawer นำทางได้ · แท็บเลตแนวนอน (≥1024px) และเดสก์ท็อป sidebar แสดงเหมือนเดิม

---

## R199 — 2026-12-11 — ส่งฟรีครบยอดบังคับใช้จริง + ศูนย์ขนส่งรวมตั้งค่าขนส่ง + ไบท์เชียร์เมนูจริง
- **สถานะ:** CODE_CLOSED (client+shared+migration) · LIVE_TEST_PENDING — **ต้อง apply migration 255 ก่อนเปิด enforced**
- **ที่มา:** Owner สั่ง: (1) สเตจอัพเซลของไบท์ต้องทำ เปิดตลอดเมื่อใช้อยู่ (ปิดเองเมื่อครบ/ว่าง) แต่ต้องเชียร์เมนูจริงในร้าน ห้ามคิดเอง (เดิมข้อความสำเร็จรูป "รับขนมหวานเพิ่ม…" แต่งเมนูเอง) (2) กฎครบ 199 ส่งฟรี ทำให้บังคับใช้จริง + ตั้งโดยแอดมินได้ (บอกตำแหน่ง UI) (3) รวมตั้งค่าขนส่งทั้งหมดไว้ศูนย์ขนส่งผูกกัน
- **แก้ก้อนเซิร์ฟเวอร์:** migration `255_free_shipping_enforced.sql` — `compute_delivery_fee` +`p_subtotal` (waiver เป็น 0 เมื่อ enforced=true และยอดรวมก่อนส่วนลดถึงเกณฑ์ หลัง radius gate) + RPC preview ส่งต่อ + `create_order_with_items_core` ส่ง `v_subtotal` · signature เก่า drop หลังสร้างใหม่ (caller 6 อาร์ก resolve ตัวใหม่ที่มี default ได้) · client preview (`fetchServerDeliveryFee`/`CheckoutPage`) ส่งยอดตะกร้าให้ตรงตอนสั่งจริง
- **แก้ศูนย์ขนส่ง:** แท็บใหม่ "ตั้งค่าขนส่ง" เป็นแท็บแรกของ DeliveryHub (`/admin/delivery?tab=policy`) — ฟอร์ม `delivery_policy` ชุดเดียวที่ระบบอ่าน: ยอดขั้นต่ำส่งฟรี + สวิตช์บังคับใช้ (มีคำเตือนยืนยัน) + Bite Drive (เปิด/ปิด, รัศมี, ส่วนเพิ่มชั้น 2) บันทึกแบบ merge ไม่ทับคีย์อื่น · โซน/รอบ/Dispatch/เส้นทางอยู่แท็บเดิมในหน้าเดียวกันแล้ว · AdminSettings การ์ดชี้มาศูนย์ขนส่งพร้อมข้อความใหม่
- **แก้ไบท์ Stage 2:** เปิดตลอดเมื่อ enforced + มีของในตะกร้า (ครบยอด/ว่าง = ปิดตัวเองเหมือนเดิม) และเชียร์จากแคตตาล็อกจริงเท่านั้น (`pickFreeShippingSuggestion`: ขายอยู่/ไม่อยู่ในตะกร้า ราคา>0 — เอาชิ้นถูกสุดที่ปิดยอดขาดได้ใน 1 ชิ้นก่อน ไม่มีก็เอาชิ้นแพงสุดดันยอด ไม่มีผู้สมัคร = บอกยอดขาดอย่างเดียว ไม่แต่งชื่อเมนู)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r199DeliveryCenter.test.ts` (8: บังคับใช้ใน SQL/waiver อยู่หลัง radius/grant/drop เก่า/แท็บ+ฟอร์ม/UI ส่งยอด) + `biteAIStore` +7 (เลือกเมนูจริง/ไม่แต่งชื่อ/ปิดตัวเอง) · targeted upsell/delivery/mascot/checkout ผ่านหมด · lint/tsc สะอาด
- **ไฟล์:** supabase/migrations/255_free_shipping_enforced.sql, src/components/admin/DeliveryPolicyPanel.tsx (ใหม่), src/components/admin/AdminHubs.tsx, src/pages/admin/AdminSettings.tsx, src/lib/deliveryFeeApi.ts, src/pages/CheckoutPage.tsx, src/stores/useBiteAIStore.ts, src/components/ai/BiteMascot.tsx (+ เทส 2 ไฟล์)
- **LIVE_TEST_PENDING (Owner):** 1) `supabase db push` (migration 255) 2) ศูนย์ขนส่ง → ตั้งค่าขนส่ง: ใส่ยอด 199 + เปิดสวิตช์ส่งฟรี 3) ทดสอบสั่งจริงยอดถึงเกณฑ์ต้องได้ค่าส่ง 0฿ และไบท์เชียร์ชื่อเมนูจริง · หมายเหตุ: เกณฑ์วัดจากยอดรวมก่อนหักส่วนลดโปร
- **อัปเดตหลัง apply จริง:** Owner apply migration 255 แล้ว "ผ่านดี" + รัน gate ชุดเต็มเทียบโปรดักชั่นผ่านครบ: vitest **311 ไฟล์ / 3,529 เทสผ่านหมด** · lint ผ่าน (eslint + brandNameGuard — ระหว่างทางเจอ brandNameGuard จับการสะกดชื่อมาสคอตในไฟล์ R199 ว่า "ไบท์" ต้องเป็น "ไบ๊" แก้ครบ 7 จุดรวมข้อความหน้าจอแล้ว) · build (`tsc && vite build`) ผ่าน

## R198 — 2026-12-11 — แถบ cross-sell ในตะกร้าไม่ชวนซื้อของฟรี (กลุ่มราคา 0฿)
- **สถานะ:** CODE_CLOSED · client-only · LIVE_TEST_PENDING (Owner ทดสอบสด)
- **ที่มา:** Owner ทดสอบสด R197 ผ่านแล้ว แต่ยังเห็นแถบ "ทานคู่กันอร่อยกว่า" ชวนซื้อกลุ่มน้ำจิ้มฟรี ฿0 (ของแถมที่เอาไว้ในเมนู ไม่ควรเป็นอัพเซล) — วินิจฉัย: `AddonCrossSellStrip` รับแอดออนทุกกลุ่มที่ผ่านสวิตช์ cross_sell/allowlist รวมถึงกลุ่มราคาประสิทธิผล 0฿
- **แก้:** ในตัวสร้างรายการของ strip ข้ามกลุ่มที่ `effectiveAddonPrice <= 0` ก่อนเช็ก allowlist (ของฟรีไม่ถูกชวนซื้อไม่ว่าแอดมินตั้ง allowlist ไว้หรือไม่) — ลูกค้ายังเลือกตัวเลือกฟรีได้ในหน้าต่างเลือกของเมนูหลักตามปกติ ไม่กระทบการพิมพ์/ตะกร้า
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** r152 +1 source contract (strip มีเงื่อนไขข้ามกลุ่ม 0฿) + ชุด upsell/margin/cross-sell เดิมผ่านหมด (34 เทสใน 3 ไฟล์) · eslint/tsc สะอาด
- **ไฟล์:** src/components/cart/AddonCrossSellStrip.tsx, src/__tests__/r152AddonUpsellTab.test.ts
- **LIVE_TEST_PENDING (Owner):** เปิดตะกร้าที่มีเมนูอกไก่ฯ — แถบ "ทานคู่กันอร่อยกว่า" ต้องไม่มีชิปน้ำจิ้มฟรี ฿0 (ชิปขายจริง ไข่ต้ม/พริกปรุงรส ยังอยู่ตามเดิม)

## R197 — 2026-12-11 — อัพเซลต้องไม่แนะนำเมนูที่ยังไม่ลงปฏิทิน (calendar guard ในหน้าต่างเลือกท็อปปิ้ง)
- **สถานะ:** CODE_CLOSED · client + shared core (EF ไม่ต้อง deploy เพิ่ม — logic เป็น optional param) · LIVE_TEST_PENDING (Owner ทดสอบสด)
- **ที่มา:** Owner พบซ้ำว่า "อัพเซลแนะนำเมนูที่ยังไม่ลงปฏิทินและยังสั่งได้" (เคยสั่งแก้แล้วทั้ง R165 ฝั่งแชต/R183 ตัวกรองข้ามโหมด) — วินิจฉัย: เส้นทางหน้าต่างเลือกท็อปปิ้ง (`OrderBuilderModal`) เรียก `pickRecommendations` โดย**ไม่ส่ง orderMode เลย** ตัวกรอง R183 ในแกนกลางจึงไม่ทำงาน และไม่มีการเช็กปฏิทิน (menu_schedule) ที่ไหนเลยในสายอัพเซล เมนูจองล่วงหน้าไม่มีวันรอบถัดไปจึงโผล่ใน "แนะนำให้ลอง" และกดเพิ่มลงตะกร้าได้ (ปุ่มหลักทุกหน้าล็อกไว้ถูกต้องแล้ว)
- **แก้:** แกนกลาง `resolveUpsellProducts` (+`scheduleMap` optional): โหมด PRE_ORDER ต้องมีวันในปฏิทิน (published ≥ วันนี้) จึงแนะนำได้ กรองที่ชั้น `all` ก่อน byId ครอบ auto/manual/perProduct · `pickRecommendations` (store) รับ opts {orderMode, scheduleMap} ส่งต่อ + fallback path กรองชุดเดียวกัน · `OrderBuilderModal` ตอนเปิดหน้าต่างโหลด `getProductScheduleMap()` (cache เดียวกับการ์ด) + `deriveOrderMode(product)` ส่งเข้าเสมอ (โหลดปฏิทินไม่ได้ = {} → โหมดจองล่วงหน้าไม่แนะนำอะไรเลย ปลอดภัยกว่าโชว์ผิด)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** r152 +5 เคสใหม่ (ปฏิทินกรองทุกโหมดแนะนำ/ข้ามโหมด/manual ก็โดนกรอง/backward-compat ไม่ส่ง opts = เดิม) + อัปเดต source contract ของ modal · targeted upsell/schedule/shopRoute ผ่านหมด (41+49 เทส) · tsc/eslint ไฟล์งานสะอาด
- **ไฟล์:** supabase/functions/_shared/upsellConfig.ts, src/store/orderBuilderStore.ts, src/components/order/OrderBuilderModal.tsx, src/__tests__/r152AddonUpsellTab.test.ts
- **LIVE_TEST_PENDING (Owner):** เปิดเมนูจองล่วงหน้าที่มีวันในปฏิทิน → "แนะนำให้ลอง" ต้องมีเฉพาะเมนูที่มีวัน (โหมดเดียวกัน) · เมนูที่ยังไม่ลงปฏิทินต้องไม่โผล่และกดเพิ่มไม่ได้

## R196 — 2026-12-10 — ช่องไฟ ORDER LIST 30→24px (ทางเลือก A ของ Owner): 312 จบใบเดียวที่ค่าตั้งร้าน 70/670
- **สถานะ:** CODE_CLOSED · client-only · LIVE_TEST_PENDING (Owner พิมพ์จริงตัดสินความแน่นของช่องไฟ)
- **ที่มา:** Owner พิมพ์สด R195 ออกมาเหมือนเดิม 2 ดวง (deploy ผ่าน + hard-refresh แล้ว) — วินิจฉัย: ค่าตั้งเครื่องร้านจริง (ชดเชย 70 / หน้าดวง 670) เหลือพื้นที่พิมพ์ 600px โควตาใบเดียวแบบเปล่าเหลือ 5 บรรทัดที่ช่องไฟ 30 (312=7) — เทสทุกตัวก่อนหน้าใช้ 709/0 หมดจึงไม่เห็นจุดบอดนี้ · Owner เลือกทาง A (ลดช่องไฟ ไม่แตะค่าตั้งเครื่อง) + ถามขยับหน้าดวงเป็น 690 ดีขึ้นไหม
- **แก้:** `STICKER_PLAN_CANDIDATES` rowPx 30→24 (ฟอนต์คง 20px) — โควตา @มาตรฐาน 709/0: QR n1 6→7 · ThankYou 7→9 · เปล่า 9→11 · โควตา @ร้าน 70/670: QR 2→3 · ThankYou 4→5 · เปล่า 5→**7 (312 พอดีจบใบเดียวแบบเปล่า)** · เพิ่มเทสค่าตั้งร้านจริง 70/670 + 70/690 ใน r193 กันจุดบอดซ้ำ
- **คำตอบเรื่องหน้าดวง 690:** ช่วยเพิ่มโควตาเปล่าที่ช่องไฟ 24 เป็น 8 บรรทัด (312 เกินไป 1 บรรทัดเผื่อโน้ตยาว) แต่ใช้เดี่ยว ๆ ที่ช่องไฟ 30 ไม่พอ (6<7) และเสี่ยง alignment เพี้ยน (ค่านี้คือความสูงฟีดที่ Owner วัดมาเอง — ดู R41) ต้องพิมพ์ใบวัดเทียบก่อนใช้จริง · แนะนำลอง A ที่ 670 ก่อน
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** targeted sticker/print 16 ไฟล์ 133 ผ่าน (รวมเคส 70/670 ใหม่ 3 เคส) · eslint/tsc ไฟล์งานสะอาด
- **ไฟล์:** src/lib/stickerPng.ts (+ เทส 9 ไฟล์)
- **LIVE_TEST_PENDING (Owner):** พิมพ์ 312 ที่ 70/670 ต้องจบใบเดียว (จบที่ [PAID] ไม่มี QR/ThankYou) + ดูว่าช่องไฟ 24 อ่านสบายตาไหม · ถ้าอยากลอง 690 ให้พิมพ์ใบวัดฟีดเทียบ alignment ก่อน

## R195 — 2026-12-10 — หลักเลือกสติกเกอร์ 2 แบบ: จบในดวงเดียวก่อน (QR→Thank You→เปล่า) ค่อยแบ่งดวง
- **สถานะ:** CODE_CLOSED · client-only · LIVE_TEST_PENDING (Owner พิมพ์จริง)
- **ที่มา:** Owner ส่งรูปพิมพ์สด R194: 312 แบ่ง 2 ดวง ดวงแรกว่างครึ่งใบ เสียสติกเกอร์เปลือง ("สติ๊กเกอร์ดวงหลายบาทนะ ลองเป็นม้วนแล้ว") + เคลียร์หลักการ: ฟอนต์ 20px ถูกแล้วไม่ลดอีก, พยายามจบในดวงเดียวมากที่สุด มีแค่ 2 แบบ (จบใบเดียว / ต่อดวง)
- **แก้:** `planStickerLayout` เพิ่ม ladder จบใบเดียวที่ 20px — มี QR (NOTICE เต็ม→ยุบ) → ตัด QR เหลือ "Thank You for love ♥" หลัง [PAID] → ตัด Thank You ด้วยจบที่ [PAID] (โควตา @20px: QR 5/6 · ThankYou 6/7 · เปล่า 8/9 บรรทัด NOTICE 2/1 แถว) · ไม่ไหวจริงจึงแบ่งหลายดวง (ดวงท้าย QR ก่อน ตัด QR/ThankYou เฉพาะเมื่อลดจำนวนดวงได้) · `olCapacities` รับ `bottomMode` · `StickerPlan.bottomMode/hasThankYou` · draw + HTML รองรับ 3 โหมดจบ · ฟอนต์ไม่ลดขนาดในทุกกรณี
- **ผลออเดอร์จริง:** 312 (7 บรรทัด) = **ใบเดียว Thank You ไม่มี QR** (เดิม R194 แบ่ง 2 ดวง) · 312+โน้ตยาว = ใบเดียว Thank You NOTICE ยุบ · สั้น/859 = ใบเดียวมี QR เหมือนเดิม · 60 รายการ = 3 ดวง QR ท้าย
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** อัปเดต expectations ตาม ladder ใหม่ (r184/r188/r189/r190/r191/r193) — targeted sticker/print 16 ไฟล์ 130 เทสผ่านหมด · eslint/tsc ไฟล์งานสะอาด
- **ไฟล์:** src/lib/stickerPng.ts, src/lib/printService.ts (+ เทส 6 ไฟล์)
- **LIVE_TEST_PENDING (Owner):** พิมพ์ 312 ซ้ำต้องจบใบเดียว (จบที่ [PAID] + Thank You ♥ ไม่มี QR) · ออเดอร์สั้นยังมี QR เหมือนเดิม

## R194 — 2026-12-10 — ฟอนต์ ORDER LIST ล็อก 20px เท่า ORDER ID (ไม่ลดขนาด แบ่งดวงแทน)
- **สถานะ:** CODE_CLOSED · client-only · LIVE_TEST_PENDING (Owner พิมพ์จริง — ทดลองตามคำสั่ง)
- **ที่มา:** Owner ทดสอบสด R193: "มันออกมาขนาดเท่าเดิมเลย" (19px เท่าเดิมทุกใบ) + สั่ง "ลองฟอนต์รายการออเดอร์ลิสต์เท่ากับฟอนต์ ORDER ID ไม่ต้องลดขนาดดู" — ORDER ID ในโค้ด = 20px
- **แก้:** `STICKER_PLAN_CANDIDATES` ยุบบันได 4 สเกล (R193) เหลือสเกลเดียว `{fontPx:20, rowPx:30, qr:true}` — planner วัดจริงเท่าเดิมแต่ไม่ลดตัวอีก: ลงใบเดียวได้ก็ 20px, NOTICE ยังยุบ 2→1 แถวที่ 20px ได้, เกินนั้นแบ่งหลายดวงที่ 20px (QR อยู่ดวงท้ายเสมอ ไม่ตัด QR/Thank You ♥ แบบบีบสุดอีก) · HTML สเกล 1 = 7.5px ซึ่งเท่าฟอนต์ ORDER ID ของ HTML อยู่แล้ว · `padToFour` = ลงดวงเดียวทุกกรณี
- **ผลออเดอร์จริง:** ปุ่มทดสอบ/ออเดอร์สั้น = 20px ใบเดียว (เห็นชัดว่าใหญ่เท่า ORDER ID) · 312/312+โน้ตยาว = 7 บรรทัด → **2 ดวงที่ 20px** (ดวงแรก 6 บรรทัด + "(มีต่อดวงหน้า)" · ดวงท้าย 1 บรรทัด + NOTICE ยุบ + QR) · 859/hugeOrder ยังลงดวงเดียว 20px · 60 รายการ = 3 ดวง
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** อัปเดต expectations ตามดีไซน์ใหม่ใน r184/r186/r187/r188/r189/r190/r191/r193 (29 เคส) — targeted sticker/print 18 ไฟล์ผ่านหมด (156 เทส) · eslint/tsc ไฟล์งานสะอาด (build โดยรวมยังติด AdminNav:143 ที่ HEAD ของงานขนาน ไม่เกี่ยว)
- **ไฟล์:** src/lib/stickerPng.ts (+ เทส 8 ไฟล์)
- **LIVE_TEST_PENDING (Owner):** ทดลองพิมพ์จริง — ถ้าแบ่งดวงของ 312 รำคาญกว่าตัวเล็ก ให้สั่งกลับเป็นบันไดลดสเกลเมื่อยาว (เปลี่ยน candidates ชุดเดียว) · ตรวจ console `[sticker-plan]` ต้องขึ้น "สเกล 20px"

## R193 — 2026-12-10 — Printer/Sticker Consolidation: planner วัดจริงชุดเดียว (PNG+HTML) + รวมแผงตั้งค่าเครื่องพิมพ์
- **สถานะ:** CODE_CLOSED · client-only (ไม่มี migration/EF) · LIVE_TEST_PENDING (Owner พิมพ์จริง)
- **ที่มา:** Owner 2026-12-10 ส่งภาพแผงตั้งค่าเครื่องพิมพ์ 3 การ์ดซ้อน + ทดสอบสด 312: R189/R190/R191 แก้ปลายเหตุทีละชั้น (บันได 6 tiers + 4 capacities + HTML แยกบันไดของตัวเอง) — อนุมัติแผน `.kilo/plans/1796180135008-printer-sticker-consolidation-plan.md` รวมเป็น planner เดียว
- **แก้:** `stickerForm.ts` — `TextMeasurer` + `defaultTextMeasurer` (estimator ต่อคลัสเตอร์ คาลิเบรตด้วย Node replica ให้ตรงกติกาเดิม) + `packStickerLinesPx`/`wrapMeasuredText` (วัดจริง ตัดที่ตัวคั่นโซนขอบ 72%) ลบ `ORDER_LIST_PER_LINE*` 6 ตัว · `stickerPng.ts` — `planStickerLayout` (สเกลใหญ่สุดที่ลงดวงเดียว ลอง NOTICE เต็มก่อนยุบ 1 แถวที่สเกลเดิม, metadata `STICKER_PLAN_CANDIDATES` 19/18/17/15) + `olCapacities` ชุดเดียว + `describeStickerPlan` + `createCanvasTextMeasurer` (Tahoma จริงในทาง render) ลบ 6 tiers/4 capacities · `printService.ts` — HTML ใช้ planner เดียวกัน (geometry CSS จริง 88/140px ฟอนต์ 7.5×scale) + แก้ CSS แถวต่อ `.f.col.cont b` ให้ ':' แคบจริง (เดิม flex 15.5mm ทำให้แถวต่อไม่เริ่มชิดซ้าย) · `stickerQueue.ts`/`printService` — `console.info [sticker-plan]` ทุกงานพิมพ์ · `AdminPrintSettings.tsx` — รวม 3 การ์ดเป็นใบเดียว "เครื่องพิมพ์และการเชื่อมต่อ" (1 ตั้งค่าเครื่องพิมพ์ · 2 ทดสอบ/เชื่อมต่อ · 3 ปรับค่าชดเชย) testid/handler เดิมทุกตัว + toast แนบแผน
- **ผลออเดอร์จริง 312 (ก่อน→หลัง):** PNG 312+NOTICE ยาว: 18px (R191) → **19px + NOTICE 1 แถว + QR** · HTML: บีบสุด 15px ตัด QR → **17px + QR** · 312 ไม่มียาว/25 รายการ: เท่าเดิม (19px+QR / 15px ตัด QR)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r193StickerPlanner.test.ts` (14) — stub parity/wide-narrow/NOTICE-shrink/multi-page/HTML-parity/describe · อัปเดต contracts เดิม (r73/r74/r184/r186/r187/r188/r190/r191 + mock r74) · รวม targeted sticker/print ผ่านทั้งหมด · **vitest เต็มชุด 309/310 ไฟล์ 3,502 ผ่าน** (ตก 1 = `shopRoute` จาก `AdminNav.tsx:143` syntax พังอยู่ก่อนที่ HEAD จากงาน admin-mobile ขนาน ไม่เกี่ยวกับ R193) · eslint ไฟล์ที่แตะสะอาด · tsc ไฟล์ที่แตะสะอาด (build โดยรวมติด AdminNav ตัวเดียวกันที่ HEAD)
- **ไฟล์:** src/lib/stickerForm.ts, src/lib/stickerPng.ts, src/lib/printService.ts, src/lib/stickerQueue.ts, src/pages/admin/AdminPrintSettings.tsx, src/__tests__/r193StickerPlanner.test.ts (+ อัปเดตเทสเดิม 8 ไฟล์)
- **กันชนงานขนาน:** เลข R193 (R192 เป็นของ Marketing อีกเซสชัน) · commit แบบ pathspec เฉพาะไฟล์งานนี้ ไม่ดึงงานค้างอื่น
- **LIVE_TEST_PENDING (Owner):** hard-refresh แท็บแอดมิน → พิมพ์ทดสอบ Bluetooth ด้วยค่าชดเชยเดิม (80/680) → ตรวจ: 312 ตัวใหญ่สุดลงดวงเดียวพร้อม QR · โน้ตยาวยังครบใจความ · ออเดอร์ยาวมากแบ่งดวงไร้รอยต่อ · แผงตั้งค่าเห็นเป็นใบเดียว 3 ส่วนกดทางเดิมได้ครบ

## R192-Marketing — 2026-12-09 — Catalog menu detail in prompt (ทุกประเภท) + promo CTA
- **สถานะ:** CODE_CLOSED · client-only (EF ไม่เปลี่ยนแปลง) · LIVE_TEST_PENDING (Owner)
- **ที่มา:** Owner อนุมัติเก็บงานค้าง R184 (เติม subject จากแคตตาล็อก + ช่อง CTA promo) และถามว่าประเภท 3/4/5 เรียกใช้เมนูร้านได้ไหม — คำตอบ: ได้ ผ่าน catalog picker + บรรทัดรายละเอียดเมนู/รูปอ้างอิงเดิม
- **แก้:** GenerationRequest เพิ่ม menuDescription/promoCTA · assembleUserPrompt เติม "รายละเอียดเมนู: ..." เฉพาะเมื่อเลือกแคตตาล็อกและสินค้ามีคำอธิบาย (ทุก kind) + บรรทัด CTA ในบล็อก promo · UI ทั้ง 2 หน้าตั้งค่าอัตโนมัติเมื่อเลือกเมนู + ช่อง CTA ในฟอร์ม promo
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** r182UnifiedImageGeneration +2 (21 ผ่าน)
- **ไฟล์:** src/lib/unifiedImageGeneration.ts, src/pages/admin/AdminMarketing.tsx, src/components/admin/ContentTab.tsx, src/__tests__/r182UnifiedImageGeneration.test.ts
- **กันชนงานขนาน:** เลข R192-Marketing (งานสติกเกอร์อีกเซสชันใช้ R189-R191) · stage เอกสารเฉพาะ hunk ของงานนี้ งานสติกเกอร์ที่ยังไม่ commit ในไฟล์เดียวกันไม่ถูกดึงเข้า commit
- **LIVE_TEST_PENDING (Owner):** โปรโมชั่น + เลือกเมนูแคตตาล็อก → อาหารในภาพต้องตรงเมนูนั้น · CTA ที่กรอกโผล่ใน prompt/ภาพ

---


## R188-Marketing — 2026-12-09 — Reference honesty: สั่งใช้รูปอ้างอิงทุกประเภท + ฟ้องเมื่อโมเดลไม่ใช้รูป
- **สถานะ:** CODE_CLOSED · EF image-gen DEPLOYED · client + EF (ไม่มี migration) · LIVE_TEST_PENDING (Owner)
- **อาการ (Owner):** ภาพ promo รอบ R187 สวยแต่ไม่ใช่รูปเมนูที่มีอยู่จริง แม้แต่เจนจากชื่อเมนูเองก็ไม่ตรง
- **วินิจฉัย (จากโค้ด):** (1) assembleUserPrompt ใส่คำสั่งใช้ภาพอ้างอิงเฉพาะ kind studio/menu — promo/festival/web ที่แนบรูปแคตตาล็อกไป โมเดลไม่ได้รับคำสั่งให้ใช้รูปนั้น (2) EF วน pass with-ref (chat) → text-only (images API) แบบเงียบ ไม่มีวิธีรู้ว่าใช้รูปหรือไม่
- **แก้:** ทุก kind เพิ่มบรรทัดใช้รูปต้นแบบหลักเมื่อมี referenceImageUrl · EF ติดตาม pass ที่สำเร็จและคืน used_reference · service เพิ่ม referenceIgnored + toast เตือนทั้ง 2 หน้าเมื่อส่งรูปไปแต่โมเดลไม่ใช้
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** r182UnifiedImageGeneration +2 (19 ผ่าน) — promo/festival + รูปอ้างอิงต้องมีคำสั่งใช้รูป, EF มี used_reference
- **ไฟล์:** src/lib/unifiedImageGeneration.ts, supabase/functions/image-gen/index.ts, src/pages/admin/AdminMarketing.tsx, src/components/admin/ContentTab.tsx, src/__tests__/r182UnifiedImageGeneration.test.ts
- **หมายเหตุ:** โมเดลที่รับภาพทาง chat อาจยังคืนภาพโดยไม่ใช้รูปอ้างอิงในบางกรณี (ขึ้นกับผู้ให้บริการ) — ระบบจะฟ้องเตือนชัดเจนแทนการแอบแต่งใหม่ · งานสติกเกอร์ขนานใน working tree ไม่ได้แตะต้อง
- **LIVE_TEST_PENDING (Owner):** เลือกเมนูแคตตาล็อก → เจน promo/อาหาร: ต้องได้ภาพที่ใช้รูปจริงนั้น หรือคำเตือนว่าโมเดลไม่ใช้รูป

---


## R187 — 2026-12-09 — Prompt theme + catalog reference + preview placement (Market­ing)
- **สถานะ:** CODE_CLOSED · EF image-gen DEPLOYED ซ้ำ · client-only (ไม่มี migration) · gates ขอบเขตการตลาดผ่าน (tsc 0 · lint OK 747 ไฟล์ · build OK · เทสการตลาด 17+กลุ่มที่กระทบผ่านหมด) · LIVE_TEST_PENDING (Owner)
- **อาการ (Owner จากภาพ R184):** ภาพสวยแต่แข็ง/ไม่มีธีมแบรนด์ ไม่ใช้เมนู/ฟุตจริงของร้าน · บล็อกพรีวิวอยู่ไกลจากปุ่ม (หลังกล่องสถานะ) ตัวเล็กเห็นยาก · preview ① ยังต่างจากที่เซิร์ฟเวอร์ตอบจริงเล็กน้อย
- **แก้:**
  - unifiedImageGeneration: บรรทัดธีมแบรนด์ (ร้านอาหารไทย จันทบุรี โทนส้มอุ่น #FF5E1E) เมื่อไม่เลือกพื้นหลังเอง (ยกเว้นโหมด cutout ที่เป็นพื้นขาวโดยนิยาม) · system rules mirror ตรง EF ทุกตัวอักษร (LOGO_RULE เต็ม + กฎหนึ่งสินค้า 2 แบบ)
  - EF image-gen: แก้การต่อ system rules ไม่ให้มีจุดซ้ำ + รวม LOGO_RULE เป็นสตริงเดียวเท่า mirror — DEPLOYED
  - AdminMarketing + ContentTab: catalog picker (เลือกรูปเมนูจริงเป็นภาพอ้างอิง + เติมชื่อเมนูอัตโนมัติ) · ย้ายบล็อกพรีวิวไปใต้ปุ่มพรีวิว เหนือปุ่มสร้างภาพ + ตัวใหญ่ขึ้นและเปิดแสดงทันที
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** r182UnifiedImageGeneration +2 (mirror เทียบซอร์ส EF จริง, ธีมแบรนด์ชนะ/แพ้ตามฉากที่เลือก) รวม 17 ผ่าน
- **ไฟล์:** src/lib/unifiedImageGeneration.ts, supabase/functions/image-gen/index.ts, src/pages/admin/AdminMarketing.tsx, src/components/admin/ContentTab.tsx, src/__tests__/r182UnifiedImageGeneration.test.ts
- **โปร่งใส:** ชุดทดสอบเต็มมี fail 2 ตัวในงานสติกเกอร์ขนานที่ยังไม่ commit (working tree เดียวกัน) — ไม่เกี่ยวกับ commit นี้ และไม่ได้แตะไฟล์ของงานนั้นเลย · เลข R187 ชนกับชื่อไฟล์เทสสติกเกอร์ของอีกเซสชัน (คนละโดเมน)
- **LIVE_TEST_PENDING (Owner):** เลือกเมนูจากแคตตาล็อกแล้วเจน (รูปอาหารต้องเป็นของจริง) · ไม่เลือกพื้นหลังต้องเห็นโทนแบรนด์ · พรีวิวอยู่ใต้ปุ่มและอ่านง่าย

---


## R185 — 2026-12-09 — แก้ console warning เหลือง (meta deprecated + manifest icon src)
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only · gates 4/4 (tsc 0 · lint OK 746 ไฟล์ · vitest 303 ไฟล์/3,447 ผ่าน · build PWA v1.3.0) · LIVE_TEST_PENDING (Owner เปิด console ตรวจ)
- **อาการ (Owner ส่งภาพ console):** เหลือง 2 กลุ่ม — (1) apple-mobile-web-app-capable deprecated (2) Manifest property src ignored URL is invalid x3
- **ต้นเหตุ:** (1) index.html มีเฉพาะ meta ชื่อเก่า ซึ่ง Chrome รุ่นใหม่เตือน (2) runtimeBrandIcons ประกาศไอคอนเป็น image/png ตายตัวทั้งที่โลโก้จริงเป็น webp และ src เป็น path สัมพัทธ์ซึ่งเทียบกับ blob: manifest URL ไม่ได้
- **แก้:** index.html เพิ่ม meta mobile-web-app-capable (คงตัวเก่าให้ iOS) · buildRuntimeManifest แปลงไอคอนเป็น absolute URL + กำหนด type ตามนามสกุลจริง (นามสกุลไม่รู้จัก = ไม่ใส่ type)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** runtimeBrandIcons.test.ts +1 (type webp/png/ไม่รู้จัก + absolute) รวม 4 ผ่าน
- **ไฟล์:** index.html, src/lib/runtimeBrandIcons.ts, src/__tests__/runtimeBrandIcons.test.ts
- **หมายเหตุ:** error แดง driver_login 400 ในภาพเดียวกันเป็น RPC ล็อกอินไรเดอร์ คนละระบบ ไม่ได้แตะในงานนี้

---


## R184 — 2026-12-09 — Prompt rework: พรีวิว=ของจริง, prompt สั้นตามที่กรอก, ยุบ food purpose, aspect Facebook, แก้พรอมป์เอง, overlay ข้อความ
- **สถานะ:** CODE_CLOSED + GATES PASS · client + EF (ไม่มี migration) · EF `image-gen` **DEPLOYED** · gates 4/4 (tsc 0 · lint OK 746 ไฟล์ · vitest **303 ไฟล์/3,446 ผ่าน** · build PWA v1.3.0) · LIVE_TEST_PENDING (Owner)
- **อาการ (Owner จากภาพจริง):** ภาพโดนล็อกเยอะ (Geometry Lock/พื้นขาว/45°) · แก้ prompt ไม่ได้ · ภาพสแควร์ทุกประเภท · promo โดน "ส่วนลด 0%" / โมเดลแต่งเงื่อนไข · มาสคอต/ตัวละครโดนวาดเองซ้อนลายน้ำ · แถบลายน้ำทับข้อความ
- **ต้นเหตุ (พิสูจน์จากโค้ด + ภาพ):** (1) พรีวิว 7 ส่วนโกหกครึ่งหนึ่ง — ① Core/⑥ Negative/⑦ Output ไม่เคยถูกส่ง EF (ส่งจริงแค่ kind preset + system rules) → ห้ามตัวละครไม่ได้ (2) `systemRules` ขัด user prompt (Geometry Lock "ตามภาพต้นฉบับ" ทั้งที่ไม่มีต้นฉบับ) (3) R183 purposeNote ต่อซ้ำทั้ง note+extra (4) EF ล็อก `size=1024x1024` ตายตัว (5) ช่อง % บังคับทำให้เกิด "0%"/โมเดลเดา 10% (6) ไม่มีช่องรับ prompt ฉบับแก้
- **แก้ (atomic):**
  - `src/lib/unifiedImageGeneration.ts` (เขียนใหม่): `assembleUserPrompt` สั้นเฉพาะส่วนที่มีค่า (ไม่กรอก=ไม่สร้าง) · `customPrompt` override · `resolveKind(purpose, foodMode)` + `resolveAspect` (อาหาร 1:1, promo/festival/floating 4:5) · system rules mirror ตรง EF · guard โปรรับเงื่อนไขข้อความทุกแบบ · `cropToAspect` + `applyTextOverlay` + `formatThaiPeriod`
  - `supabase/functions/image-gen/index.ts`: รับ `custom_prompt`/`aspect` (path เดิมคงไว้), custom path ใช้กฎขั้นต่ำ + `size` ตาม aspect, คืน `system_rules` — **DEPLOYED 2026-12-09**
  - `aiImageStudio.ts`: `applyBrandWatermark` รับตำแหน่ง (ล่างขวาเริ่มต้นเดิม/ล่างซ้าย/บนซ้าย/บนขวา)
  - `AdminMarketing.tsx` + `ContentTab.tsx`: purpose 4 แบบ (ยุบ food_photo + โหมดภาพถ่าย/ตัดพื้นหลัง), ช่องฉาก (พื้นหลัง/มุม/แสง), สัดส่วน, มุมลายน้ำ, ห้ามมีในภาพ, ข้อความบนภาพ + toggle overlay, **แก้พรอมป์เอง** (textarea + คืนค่าเริ่มต้น), promo fields ใหม่ (หัวข้อ/เงื่อนไข/โค้ด/วันที่), จำ purpose ข้ามหน้า
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** เขียนใหม่ `r182UnifiedImageGeneration.test.ts` (15) · patch `r34Contracts`/`r47AiStudio` (food_photo + food-mode testid + watermark signature)
- **ไฟล์:** แก้ `src/lib/unifiedImageGeneration.ts`, `src/lib/aiImageStudio.ts`, `supabase/functions/image-gen/index.ts`, `src/pages/admin/AdminMarketing.tsx`, `src/components/admin/ContentTab.tsx`, `src/__tests__/r182UnifiedImageGeneration.test.ts`, `src/__tests__/r34Contracts.test.ts`, `src/__tests__/r47AiStudio.test.ts`
- **ยังไม่ทำ:** เติม subject จากคำอธิบายเมนูในแคตตาล็อกอัตโนมัติ, generation history ลง DB
- **LIVE_TEST_PENDING (Owner):** ① เจนครบ 4 purposes — ไม่กรอกฉากต้องไม่ถูกบังคับพื้นขาว/45° ② แก้พรอมป์เองแล้วเจน → ภาพตามฉบับแก้ ③ promo กรอกเงื่อนไขส่งฟรี (ไม่มี %) ต้องเจนผ่าน + ไม่มี "0%" ④ เปิด overlay → ข้อความเป๊ะแถบล่าง ⑤ เปลี่ยนมุมลายน้ำ/สัดส่วน 4:5

---


## R182 — 2026-12-09 — Marketing Creative Unification: unified image generation service + 5 creative purposes + prompt preview (Owner directive §4–§7)
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only (ไม่มี migration/EF) · gates 4/4 (tsc 0 · lint OK 744 ไฟล์ · vitest **301 ไฟล์/3,429 ผ่าน** · build PWA v1.3.0) · LIVE_TEST_PENDING (Owner)
- **ต้นเหตุ (audit §3.1):** `AdminMarketing.tsx` (image tab) และ `ContentTab.tsx` มี `handleGenerateImage` สองชุดเกือบเหมือนกัน (build payload → invoke image-gen → finalize/watermark/QA) · note ภาพฉีดเนื้อหาโพสต์ (`bodyText.slice(0,160)`) ปน prompt · UI ล็อก kind ดิบ 4 แบบ ไม่ตรง 5 วัตถุประสงค์ที่อนุมัติ · ไม่มีพรีวิวพรอมป์ก่อนเจน
- **แก้ (atomic):**
  - ใหม่ `src/lib/unifiedImageGeneration.ts` — canonical service เดียว: `PURPOSE_TO_KIND` (5 วัตถุประสงค์ → kind เดิม ไม่แตะ DB/หมวดเก็บภาพ), `assemblePrompt` (7 องค์ประกอบ §5), `buildUserPrompt` (parity กับ image-gen EF builders), `invokeImageGeneration` (payload + finalize studio + watermark + QA + generation history helpers), `generatePromptPreview` (§5.4) · **promo discount guard fail-closed** (`ERR_PROMO_DISCOUNT_REQUIRED` — ห้าม AI เรียกส่วนลดเอง) · default `generateCount=1` (§7)
  - `AdminMarketing.tsx` + `ContentTab.tsx` — ลบ `handleGenerateImage` ซ้ำ + ลบ state `genKind` · ใช้ selector "วัตถุประสงค์การสร้าง (Creative Purpose)" + `effectiveKind` · ปุ่ม "👁️ พรีวิวพรอมป์" + details 7 ส่วน (`mk-prompt-preview-details`) · หลังเจน = prompt จริงจาก server · toast ใช้ `watermarked` flag จริง
  - **§5.2:** ตัดการฉีดเนื้อหาโพสต์ (`bodyText.trim().slice(0, 160)`) ออกจาก prompt ภาพ — note ภาพ = `genNote + genExtra` เท่านั้น
  - **§6:** normalize `referenceMode undefined→auto` ให้ตรงกับ EF (`body.reference_mode || 'auto'`)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r182UnifiedImageGeneration.test.ts` (15 — purpose mapping / prompt parity ทุก kind / 7 องค์ประกอบ / auto→ingredients เมื่อมีแพกเกจ / ห้ามแต่ง ingredients เมื่อไม่มี / default 1 รูป / promo guard) · อัปเดต source-contract 6 ไฟล์ให้ชี้ canonical ใหม่โดยไม่ลด scope: `r130StudioPipeline` (studio-only box + unified service), `r143ImagePromptKinds` (refmode + preview details), `r34Contracts` (menu purpose + effectiveKind), `r39Contracts` (§5.2 not-inject + payload contract), `stickerQueueR31` (error-detail parsing ย้ายแหล่ง), `r47AiStudio` (purposes + QA/watermark/cleanup contracts)
- **ไฟล์:** ใหม่ `src/lib/unifiedImageGeneration.ts`, `src/__tests__/r182UnifiedImageGeneration.test.ts` · แก้ `src/pages/admin/AdminMarketing.tsx`, `src/components/admin/ContentTab.tsx`, `src/__tests__/r130StudioPipeline.test.ts`, `src/__tests__/r143ImagePromptKinds.test.ts`, `src/__tests__/r34Contracts.test.ts`, `src/__tests__/r39Contracts.test.ts`, `src/__tests__/stickerQueueR31.test.ts`, `src/__tests__/r47AiStudio.test.ts`
- **ยังไม่ทำ (โปร่งใส):** Phase H เต็มรูป (Marketing Creative Center nav รวม Overview/Create/Library/Placement/Schedule/Analytics), E2E browser production-like, generation history persist ลง DB (ปัจจุบัน localStorage helper)
- **LIVE_TEST_PENDING (Owner):** ① เจนภาพทั้ง 5 วัตถุประสงค์จากหน้าไหนก็ได้ → ผลและอัลบั้มต้องตรงหมวดเดิม (menu/studio/promo/festival) ② กดพรีวิวพรอมป์ → 7 ส่วนต้องตรงกับที่โมเดลได้รับ ③ โปรโมชั่นไม่ใส่รายละเอียดส่วนลด → ต้องถูกบล็อกด้วยข้อความแนะนำ ④ เนื้อหาโพสต์ยาว ๆ ต้องไม่ปรากฏในพรีวิวพรอมป์ภาพ

---

## R186 — 2026-12-10 — สติกเกอร์ใช้พื้นที่เต็มบรรทัด + ห้ามล้นดวง (fit-or-split หลายดวง) + ตัด emoji + NOTICE ยุบแถวเดียว (Owner directive)
- **ที่มา (Owner):** รูปสติกเกอร์จริง: บรรทัด ORDER LIST สั้นกุด ~⅔ ความกว้าง + เนื้อหายาวล้นดวงเป็นแถบเทา (ผลจาก R184 ยืดหน้า) + emoji ในชื่อเมนูกลายเป็นกล่องดำ · "ควรใช้ให้เต็มบรรทัดที่สุด และต้องหาทางทำให้มันไม่ล้นดวง" · อนุมัติ: ยาวมากแบ่ง 2 ดวงได้ (1 งานพิมพ์ = ชุดดวง สถานะ printed เมื่อครบชุด) · ตัด emoji ตอนพิมพ์ทั้งหมด · NOTICE ยุบเหลือแถวเดียวเมื่อสั้น
- **แก้ (atomic 4 ไฟล์โค้ด + เทส — ไฟล์เดิมของ R184/R185):**
  - **`stickerForm.ts`:** `ORDER_LIST_PER_LINE` 24→**28** (export แหล่งเดียว — เท่า NOTICE ในคอลัมน์เดียวกัน) · `stripEmojiForPrint()` ตัด emoji/keycap/ZWJ/ธง/โทนผิวออกจากทุกช่องพิมพ์ (เมนู/แอดออน/NOTICE/ชื่อลูกค้า/ที่อยู่)
  - **`stickerPng.ts`:** **ยกเลิก page-growth (R184) ทิ้ง** — ทุกดวงสูง = face เสมอ · `stickerPageOlCapacities()` คำนวณศักยภาพจาก geometry จริง (single=6/5 ตาม NOTICE 1/2 แถว · first=14 · continuation=10/9 · middle=18) · `stickerDrawPages()` แบ่งดวงเป็นระบบ: ดวงเดียวจบ = layout เดิมเป๊ะ · เกิน = ดวงต้น/กลาง (หัวเต็ม/สั้น + ORDER LIST เต็มศักยภาพ + "(มีต่อดวงหน้า)" ไม่มี QR/ส่วนท้าย) → ดวงสุดท้าย (ORDER LIST + ส่วนท้าย+QR) · `stickerDrawList` = ดวงแรก (compat) · NOTICE ไดนามิก 1-2 แถว · `renderStickerPngPages()` ทุกดวง
  - **`printService.ts`:** BT พิมพ์ทุกดวงเป็น batch เดียว (`niimbotPrintStickers`) · HTML หลายใบต่อกันด้วยศักยภาพชุดเดียวกัน + page-break ระหว่างใบ (QZ/dialog @page คงเดิม = จำกัดเดิมของเส้นทางสำรอง)
  - **`stickerQueue.ts`:** render ทุกดวงของทุกชิ้นเข้า batch เดียว (POS/แอดมินได้หลายดวงอัตโนมัติ) · สถานะ printed ของ R185 ยังนับเมื่อพิมพ์ครบทั้งชุด (begin/finish เดิม)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r186StickerFitOrSplit.test.ts` (11 — capacities/emoji/fit-or-split 2 ดวง/30 รายการหลายดวง/NOTICE ไดนามิก/HTML 2 ใบ) + อัปเดตสัญญาเดิม 5 ไฟล์ (`stickerForm`/`stickerPng` N-6c/r73/r35/r74 mock/r184 — ชี้กติกาใหม่ ไม่ลด scope)
- **Regression:** vitest **304 files/3,457 tests** ผ่าน · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0)
- **ตรวจ:** tsc 0 · lint OK · vitest **304/3,457** · build OK (PWA v1.3.0) · client-only (ไม่มี migration/EF)
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED** (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: พิมพ์ออเดอร์ยาวแบบในรูป → บรรทัดเต็มกว้างขึ้น ไม่มีแถบเทาล้นดวง / ยาวมากออก 2 ดวงต่อเนื่องอ่านรู้เรื่อง / ชื่อไม่มีกล่องดำ emoji)
- **Evidence:** `docs/vitest_run_2026-12-10_r186_full.log` · `docs/tsc_run_2026-12-10_r186.log` · `docs/build_run_2026-12-10_r186.log`
- **หมายเหตุ:** ช่วงทำงานมีอีกแชททำงานขนานใน repo เดียวกัน (งาน prompt/console คนละไฟล์) — งานนี้แตะเฉพาะไฟล์สติกเกอร์+เทส+docs ที่ระบุไว้ ไม่ทับไฟล์ค้างของอีกแชท

---

## R191 — 2026-12-10 — สติกเกอร์: ยุบ NOTICE เหลือ 1 แถวแลกฟอนต์ใหญ่ (ขั้น notice1 คั่นก่อนตกตัวเล็ก) — แก้เคสพิมพ์ซ้ำแล้วฟอนต์ไม่เปลี่ยน
- **ที่มา (Owner ทดสอบหน้างาน):** พิมพ์ออเดอร์เดิม (312) ซ้ำ ฟอนต์ไม่เปลี่ยนเลย · สืบสวนด้วยข้อมูลจริง: 312 = 238 คลัสเตอร์ → ชั้นปกติ 6 บรรทัด (ผ่านถ้า NOTICE 1 แถว แต่ถ้าโน้ตแชททำให้ NOTICE เป็น 2 แถว โควตาชั้นปกติเหลือ 5 → ร่วง 17px) + แท็บที่เปิดค้างอาจถือ bundle เก่า (PWA) ต้อง hard-refresh · Owner ยืนยันหลักการเดิม: ฟอนต์ใหญ่สุดก่อนเสมอ ยุบ NOTICE ได้เมื่อจำเป็น
- **แก้ (atomic 2 ไฟล์โค้ด):**
  - **`stickerPng.ts`:** ตารางชั้นรวมศูนย์ `STICKER_TIER_INFO` (normal19 · mid18 · **mid18n1** · compact17 · **compactn1** · squeeze15) — ขั้นบันไดเลือกตัวใหญ่สุดที่ลงดวงเดียวได้โดยยุบ NOTICE เหลือ 1 แถวแลกขนาดตัวก่อนลดฟอนต์ (QR ยังอยู่ทุกชั้นยกเว้นบีบสุด) · 312+NOTICE 2 แถวลงดวงเดียวที่ **18px + NOTICE 1 แถว + QR**
  - **`printService.ts`:** HTML สะท้อนบันไดเดียวกัน (ขั้น notice1 ใช้ NOTICE แถวเดียวแต่ QR ยังอยู่)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r191NoticeOneRowFont.test.ts` (2 — 312+โน้ตยาวได้ 18px ไม่ตก 15/17 · HTML ใบเดียว) + จูนฟิกซ์เจอร์ squeeze ของ r189 (20→25 รายการให้ยังถึงบีบสุดจริง)
- **Regression:** vitest **309 files/3,487 tests** ผ่าน · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0)
- **ตรวจ:** tsc 0 · lint OK · vitest **309/3,487** · build OK (PWA v1.3.0) · client-only (ไม่มี migration/EF)
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED** (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: **hard-refresh แท็บแอดมินก่อน** (Ctrl+Shift+R) แล้วพิมพ์ออเดอร์เดิมซ้ำ — ฟอนต์รายการต้องใหญ่ขึ้นชัดเจน ลงดวงเดียว)
- **Evidence:** `docs/vitest_run_2026-12-10_r191_full.log` · `docs/tsc_run_2026-12-10_r191.log` · `docs/build_run_2026-12-10_r191.log`

---

## R190 — 2026-12-10 — สติกเกอร์: เพิ่มชั้นกลาง 18px ให้ฟอนต์รายการอาหารใหญ่สุดที่ลงดวงเดียวได้ (Owner: "อ่านไม่ออกเล็กมาก")
- **ที่มา (Owner, รูปจริง 312 หลัง R189):** เลย์เอาต์ลงดวงเดียวสวยขึ้นมาก แต่ฟอนต์ ORDER LIST เล็กเกินอ่านไม่ออก — ขอใหญ่สุดเท่าที่ไม่ล้นดวง · สาเหตุ: บันไดชั้นหยาบ (19→17→15) ออเดอร์ที่ชั้นปกติไม่พอร่วงไปตัวเล็กสุดทันที
- **แก้ (atomic 3 ไฟล์โค้ด):**
  - **`stickerForm.ts`:** ค่าคลัสเตอร์ชั้นกลาง `ORDER_LIST_PER_LINE_MID18=33` / `_CONT=48`
  - **`stickerPng.ts`:** tier `mid18` (ORDER LIST ฟอนต์ 18px/ช่องไฟ 28px · QR ยังอยู่) คั่นระหว่างปกติกับบีบในขั้นบันได · `stickerPageOlCapacitiesMid18` (single 6/5 · first 15 · cont 13/12 · middle 21) · drawPages เลือกชั้นใหญ่สุดที่ลงดวงเดียวได้เสมอ
  - **`printService.ts`:** HTML ชั้นกลางเช่นกัน (7.2px · 22/29 คลัสเตอร์ · `.f.mid18`)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r190StickerMid18.test.ts` (2 — ศักยภาพชั้นกลาง/ออเดอร์ขอบเส้นเลือก 18px ไม่ตก 15px) · ชุดเทสสติกเกอร์เดิมผ่านครบ (ยืนยันซ้ำบน tree ที่ commit)
- **Regression:** vitest **307 files/3,485 tests** ผ่าน · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0)
- **ตรวจ:** tsc 0 · lint OK · vitest **307/3,485** · build OK (PWA v1.3.0) · client-only (ไม่มี migration/EF)
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED** (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: พิมพ์ออเดอร์ยาวแบบ 312 ดูขนาดตัวรายการอาหาร — ต้องใหญ่สุดที่ลงดวงเดียว ไม่เล็กแบบรูปก่อน)
- **Evidence:** `docs/vitest_run_2026-12-10_r190_full.log` · `docs/tsc_run_2026-12-10_r190.log` · `docs/build_run_2026-12-10_r190.log`

---

## R189 — 2026-12-10 — สติกเกอร์: แถวต่อเลื่อนติด ":" เต็มความกว้างใบ · ยาวมากเท่านั้นตัด QR เหลือ Thank You ♥ (Owner อนุมัติ 4 ข้อ + เพิ่มเติม)
- **ที่มา (Owner, ทดสอบหน้างานรอบ R188):** รูปพิมพ์จริงยังกระโดดข้ามดวง (ดวงว่าง) + ตัวอักษรจบกลางบรรทัด + แถวต่อเว้นด้านหน้าทิ้งอีก ~170px · สั่ง: ใช้เต็มบรรทัดหน้าถึงหลังยาวจนบรรทัดสุดท้ายก่อน NOTICE · ถ้าไม่พอจริงลด NOTICE 2→1 · เผลอ ๆ ดวงเดียวพอ · "ถ้ายาวมากถึงใช้ตัดบล็อก QR ออกทั้งหมด" + "ใส่บรรทัด thank you for love 💕 (font ขนาดเท่า scan for more) ได้ไหม" — สืบสวน: 312 = 238 คลัสเตอร์ · ดวงว่างกลางใบมาจากงานแยกรายดวงของเฟิร์มแวร์เมื่อแบ่งดวง (หายขาดเมื่อลงดวงเดียว) · emoji 💕 พิมพ์บนเครื่องไม่ได้จึงใช้ ♥ แทนพยัญชนะหัวใจที่วาดได้จริง
- **แก้ (atomic 3 ไฟล์โค้ด + เทส):**
  - **`stickerForm.ts`:** pack แยกความกว้างแถวแรก/แถวต่อ — ปกติ 30/44 · บีบ 36/52 · บีบสุด 40/60 คลัสเตอร์ (`ORDER_LIST_PER_LINE_CONT` 44/52/60 ใหม่)
  - **`stickerPng.ts`:** ค่าแถวต่อเริ่มติด ':' ที่ x=52px (404px กว้าง แทน 270px) แถวแรกคงหลังป้าย · **ชั้นบีบสุดเท่านั้นตัด QR ทั้งก้อน** (QR + SCAN FOR MORE) เหลือบรรทัดกลางจอ `Thank You for love ♥` ขนาด 24px เท่า SCAN FOR MORE เดิม · ศักยภาพบีบสุดคำนวณใหม่ไม่มี QR (single 10 · first 19 · cont 19 · middle 28) · ชั้นปกติ/บีบยังเก็บ QR ไว้
  - **`printService.ts`:** HTML สะท้อนเดียวกัน (กว้าง 20/27 · 24/32 · 27/36 · `.f.squeeze` + Thank You แทน qrwrap ในชั้นบีบสุด)
- **ผลกับ 312 จริง:** ลง **1 ดวงชั้นปกติ** (แถวแรก 30 + แถวต่อ 44 คลัสเตอร์ = 6 บรรทัด) ฟอนต์เดิม ไม่ต้องบีบ ไม่แบ่งดวง ไม่มีดวงว่าง · connect dedupe อยู่ในโค้ดตั้งแต่ R188 แล้ว (ตรวจซ้ำรอบนี้ — ยังรอทดสอบสดหลังกดรับออเดอร์ใหม่)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r189StickerWideRows.test.ts` (6 — จุดเริ่มค่าแถวต่อ x=52/312 ดวงเดียวมี QR/squeeze ตัด QR เหลือ Thank You ♥ ทั้ง PNG+HTML/dedupe) + อัปเดตสัญญาเดิม 6 ไฟล์ (`stickerForm`/`stickerPng`/`r186`/`r187`/`r188`/`r184`/`r73`/`r35`)
- **Regression:** vitest **307 files/3,483 tests** ผ่าน · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0)
- **ตรวจ:** tsc 0 · lint OK · vitest **307/3,483** · build OK (PWA v1.3.0) · client-only (ไม่มี migration/EF)
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED** (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: ① กดรับออเดอร์ใหม่สด ๆ → เลือก B1 Pro ครั้งเดียวแล้วอัตโนมัติพิมพ์เองได้ ② ออเดอร์ยาวแบบ 312 → 1 ดวงบรรทัดเต็มขอบถึงหลัง ไม่มีดวงว่าง ③ ยาวมากระดับบีบสุด → ไม่มี QR มี Thank You ♥ แทน)
- **Evidence:** `docs/vitest_run_2026-12-10_r189_full.log` · `docs/tsc_run_2026-12-10_r189.log` · `docs/build_run_2026-12-10_r189.log`

---

## R188 — 2026-12-10 — สติกเกอร์วัดความกว้างตามตัวอักษรจริง (cluster) + บีบสุดลงดวงเดียว (NOTICE 1 แถว) · รวมศูนย์การเชื่อมต่อ Bluetooth ก้อนเดียวแก้หน้าต่างซ้อน (Owner อนุมัติ 4 ข้อหลังทดสอบหน้างาน)
- **ที่มา (Owner):** ทดสอบ R187 แล้ว: ยังกระโดดข้ามดวง (มีดวงว่างเปล่ากลางใบ) · ตัวอักษรจบกลางบรรทัดไม่เต็ม · ต้องใช้เต็มบรรทัดหน้าถึงหลังยาวจนบรรทัดสุดท้ายก่อน NOTICE · ถ้าไม่พอจริงลด NOTICE 2→1 · เผลอ ๆ ดวงเดียวพอ · สืบสวน: 312 audit auto `sent→failed` วินาทีเดียวกันอีกครั้ง (warm ชนหน้าต่างเลือกเครื่องซ้อน — ไลบรารีไม่มีตัวล็อกกันเชื่อมซ้อน) + printBatch ของไลบรารีส่งทีละงานแยกต่อดวงบนรุ่นนี้ (จบงานป้อน/ถอยกระดาษ = ดวงว่างขั้นกลางเมื่อแบ่งดวง) + การนับ code unit ทำให้ไทย (สระ/วรรณยุกต์กินที่ ~0) จบบรรทัดที่ ~⅔ คอลัมน์เสมอ — 312 (~185 คลัสเตอร์) ลงดวงเดียวได้ที่โหมดบีบถ้านับตามตัวอักษรจริง
- **แก้ (atomic 4 ไฟล์โค้ด + เทส):**
  - **`stickerForm.ts`:** งบตัดบรรทัดเป็น grapheme cluster — ปกติ 30 · บีบ 36 · บีบสุด 40 คลัสเตอร์/แถว (เดิมนับ code unit 28/32) → บรรทัดเต็มขอบขวาจริง
  - **`stickerPng.ts`:** ขั้นที่ 3 ใหม่ "บีบสุด" (ORDER LIST ตัว 15px/ช่องไฟ 22px/40 คลัสเตอร์ + **NOTICE เหลือ 1 แถว**) ก่อนยอมแบ่งดวง · `stickerPageOlCapacitiesSqueeze` (single 8 · first 19 · cont 17 · middle 28) · **312 ลง 1 ดวง** (ชั้นบีบ) ไม่แบ่งดวงอีก → ไม่มีดวงว่างจากงานแยก
  - **`printService.ts`:** HTML สะท้อน 3 ขั้น (20/24/27 คลัสเตอร์ตามสเกลฟอนต์ตัวเอง · `.f.squeeze` · NOTICE บีบสุด 1 แถว)
  - **`niimbotBt.ts`:** รวมศูนย์ `ensureConnected()` promise เดียว — warm ตอนคลิกและงานพิมพ์ทุกเส้นทางรอ promise ก้อนเดียวกัน (หน้าต่างเลือกเครื่องครั้งเดียว ไม่มีซ้อนชน) · พัง = ล้างแคชให้ลองใหม่
- **ข้อจำกัดโปร่งใส:** ออเดอร์ยาวเกินแม้บีบสุดยังแบ่งดวง — เส้นทางงานแยกรายดวงของเฟิร์มแวร์อาจยังทิ้งดวงว่างขั้นกลาง (แก้ในซอฟต์แวร์เราไม่ได้โดยตรง) แต่ขนาดออเดอร์ร้านจริงลงดวงเดียวทั้งหมดแล้ว
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r188StickerClusterFit.test.ts` (6 — ค่าคลัสเตอร์/312 ดวงเดียว/บีบสุด NOTICE 1 แถว/dedupe) + อัปเดตสัญญาเดิม 6 ไฟล์ (`stickerForm`/`stickerPng`/`r186`/`r187`/`r184`/`r73`/`r35`)
- **Regression:** vitest **306 files/3,475 tests** ผ่าน · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0)
- **ตรวจ:** tsc 0 · lint OK · vitest **306/3,475** · build OK (PWA v1.3.0) · client-only (ไม่มี migration/EF)
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED** (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: ① กดรับออเดอร์ → เลือก B1 Pro ครั้งเดียว อัตโนมัติต้องพิมพ์เองได้ทุกออเดอร์ในรอบนั้น ② ออเดอร์แบบ 312 ออก 1 ดวงบรรทัดเต็มขอบ ไม่มีดวงว่าง)
- **Evidence:** `docs/vitest_run_2026-12-10_r188_full.log` · `docs/tsc_run_2026-12-10_r188.log` · `docs/build_run_2026-12-10_r188.log`

---

## R187 — 2026-12-10 — สติกเกอร์: เต็มบรรทัดสตรีม + บีบลงดวงเดียว + แบ่งดวงไร้รอยต่อ (ไม่มีโลโก้) · แก้อัตโนมัติพังทุกครั้งด้วย warm-connect · ตัวนับค้างพิมพ์แยกชั้น stuck/nojob (Owner อนุมัติ 5 ข้อ)
- **ที่มา (Owner, จากการทดสอบหน้างาน):** ① ตัวกรองค้างพิมพ์นับรวมออเดอร์ยังไม่พิมพ์+ไม่เห็น ❌ ② อัตโนมัติหลังยืนยันออเดอร์พังทุกครั้ง ต้องพิมพ์เอง ③ เลย์เอาต์ข้ามดวงกระโดดเหมือนคนละออเดอร์ ดวง 2 มีโลโก้ซ้ำ บรรทัดไม่เต็ม · สืบสวนด้วย DB จริง: PO-20261210-859 audit = sent→failed ใน 1 วินาที (auto) แล้วพิมพ์เองสำเร็จใน ~4 นาที (attempts=3) · งาน 593 บันทึก "ยังไม่ได้เลือกเครื่องพิมพ์" · สรุปต้นเหตุ: Chrome ให้เปิดหน้าต่างเลือก Bluetooth เฉพาะช่วง user gesture สด ๆ แต่ทางอัตโนมัติผ่าน await หลายชั้นก่อนเชื่อมต่อ (ไลบรารี niimbot-web-bluetooth ใช้การเชื่อมต่อซ้ำเงียบ ๆ ได้ถ้าเชื่อมไว้ก่อน — โค้ดเดิมไม่เคยวอร์ม)
- **แก้ (atomic 6 ไฟล์โค้ด + เทส):**
  - **`stickerForm.ts`:** `packStickerLines` เป็น stream เต็มบรรทัด (ต่อสายเดียว ตัดที่ตัวคั่นใกล้ขอบแถวสุดใน 8 อักขระ ไม่งั้นตัดตรง grapheme) · `ORDER_LIST_PER_LINE_COMPACT=32` · fields เพิ่ม `orderListSegs` ดิบให้ตัววาดเลือก tier
  - **`stickerPng.ts`:** ขั้นบันได 3 ขั้น — ปกติ (28/30px) → **บีบลงดวงเดียว** (32 ตัว/แถว · ORDER LIST ตัว 17px/ช่องไฟ 26px) → แบ่งดวงไร้รอยต่อ: ดวงต่อ**ไม่มีโลโก้/สโลแกน/ORDER ID เต็มแถว** เหลือบรรทัดเดียว "ORDER LIST ต่อ · {เลขท้าย}" แล้วเนื้อหาต่อทันที · `stickerPageOlCapacitiesCompact` (single 7/6 · first 16 · cont 14/13 · middle 23) · 859 ลง **1 ดวง** แม้ NOTICE 2 แถว
  - **`printService.ts`:** HTML สะท้อน 3 ขั้นเดียวกัน (compact class · ใบต่อไร้โลโก้) · `stickerQueueState()` แยกชั้น stuck/nojob/printed/na
  - **`niimbotBt.ts`:** `niimbotWarmConnection()` — connect ล่วงหน้าแบบ fire-and-forget (แคช promise · พังล้างแคช) อาศัยพฤติกรรมไลบรารีที่ reuse การเชื่อมต่อเดิมโดยไม่เด้งหน้าต่างซ้ำ
  - **`AdminOrders.tsx`:** เตะ warm **ในจังหวะคลิก** ทั้งทางรับตรงและยืนยันสลิป · ตัวกรอง v2: ชิปแสดง "❌ {stuck} · ไม่มีงาน {nojob}" แยกตัวนับ · แถบเตือนระบุสโคปวันที่ชัด (งาน ❌ เมื่อวานอยู่นอกสโคปวันนี้โดยตั้งใจ)
  - **`AdminPos.tsx`:** เตะ warm ก่อนสร้างออเดอร์ (อาการเดียวกัน)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r187StickerSeamlessWarm.test.ts` (12 — stream เต็มบรรทัด/859 ดวงเดียว/capacities บีบ/ดวงต่อไร้โลโก้/warm source/stuck-nojob) + อัปเดตสัญญาเดิม 6 ไฟล์ (`stickerForm`/`stickerPng`/`r186`/`r184`/`r35`/`bmbSticker` ผ่านชุดเดิม)
- **Regression:** vitest **305 files/3,469 tests** ผ่าน · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0)
- **ตรวจ:** tsc 0 · lint OK · vitest **305/3,469** · build OK (PWA v1.3.0) · client-only (ไม่มี migration/EF)
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED** (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: ① กดรับออเดอร์ → หน้าต่างเลือก B1 Pro เด้งครั้งเดียว จากนั้นออเดอร์ถัดไปในรอบเดียวกันพิมพ์อัตโนมัติเงียบ ๆ ② ออเดอร์ยาวแบบ 859 ออก 1 ดวงเต็มบรรทัด ③ ยาวเกินบีบ → ดวง 2 ไม่มีโลโก้ อ่านต่อลื่น ④ ตัวนับแยก ❌/🏷 ในสโคปวันที่)
- **Evidence:** `docs/vitest_run_2026-12-10_r187_full.log` · `docs/tsc_run_2026-12-10_r187.log` · `docs/build_run_2026-12-10_r187.log`
- **หมายเหตุการทำงานขนาน:** อีกแชทมีไฟล์ stage ค้าง (งาน prompt) ใน index — commit นี้รวมเฉพาะไฟล์ R187 (โค้ด+เทส) · entries ใน docs สองไฟล์นี้เขียนลง working tree แล้วแต่**ยังไม่ commit** รอรวมกับงานของอีกแชทที่จะ commit docs รอบถัดไป (เนื้อหาครบ ไม่หาย)

---

## R185 — 2026-12-09 — สัญลักษณ์สถานะพิมพ์สติกเกอร์ทุกออเดอร์ + ตัวกรอง/ตัวนับ "ค้างพิมพ์สติกเกอร์" + ปุ่มพิมพ์เอง/พิมพ์ซ้ำ (Owner: กลัวหลงออเดอร์เมื่อพิมพ์อัตโนมัติไม่ผ่าน)
- **ที่มา (Owner):** "ช่วยทำสัญลักษณ์ให้ด้วยว่าออเดอร์ไหน ปริ้นสติ้กเกอร์ไปแล้วได้ไหม หรือมีวิธีจัดการยังไงดี บางครั้งมันไม่ได้ปริ้นอัตโนมัติ กลัวหลงออเดอร์" · ตรวจโค้ดพบ: ป้ายสถานะเดิมมีอยู่ (R74) แต่ฝังในแถว pill สีจืดสำหรับ "ยังไม่มีงานพิมพ์" + **ไม่มีปุ่มพิมพ์สติกเกอร์เองต่อการ์ด** (toast บอกว่า "กดพิมพ์เองได้" ทั้งที่ไม่มีปุ่ม) + ไม่มีทางกวาดหาออเดอร์ค้างพิมพ์ + ป้ายไม่รีเฟรชหลังพิมพ์
- **แก้ (atomic 2 ไฟล์โค้ด + เทส):**
  - **`printService.ts` (แหล่งเดียว):** `stickerStatusBadge()` ย้ายจาก AdminOrders + เพิ่ม `outstanding` (✅ printed เขียวจบงาน · 🖨 sent/acknowledged รอยืนยัน = ยังค้าง · ❌ failed · ⏳ requested · 🏷 ไม่มีงาน = เหลืองเห็นชัด ไม่ใช่สีจืด) · `isStickerOutstanding(orderStatus, stickerStatus)` (pending/cancelled/failed ไม่นับค้าง · ที่เหลือค้างจน printed) · `stickerJobBeginMarks()` + `beginStickerPrintJob()`/`finishStickerPrintJob()` เปิด/ปิดรอบพิมพ์แบบเคารพ state machine m128 (failed→requested→sent retry · acknowledged ข้าม sent · printed พิมพ์ซ้ำโดยไม่แตะสถานะ)
  - **`AdminOrders.tsx`:** ปุ่มกรอง "🏷 ค้างพิมพ์สติกเกอร์ (N)" ในแถบสโคป + แถบเตือนสีเหลืองเมื่อมีค้างในหน้านี้ (ขอบเขต "(หน้านี้)" ชัดเจน) + กรองรายการ client-side · ปุ่ม "🖨 พิมพ์สติกเกอร์/พิมพ์ซ้ำ" ต่อการ์ดทุกออเดอร์ (`printStickerManually` — ข้ามสวิตช์ Auto-Print เพราะกดเองคือเจตนา · ยังต้องใช้ Web Bluetooth) · รอบอัตโนมัติเปลี่ยนไปใช้ begin/finish ชุดเดียวกัน + `refreshStickerStatus()` รีเฟรชป้ายทันทีหลังพิมพ์ทุกเส้นทาง · จอว่างใต้ตัวกรองบอก "ไม่มีค้างแล้ว 🎉"
- **ข้อจำกัดโปร่งใส:** ตัวนับ/ตัวกรองครอบเฉพาะออเดอร์ในหน้า+สโคปที่โหลดอยู่ (25/หน้า ตาม pagination เดิม — สถานะสติกเกอร์ batch ต่อหน้า) · POS (AdminPos) ใช้รอบพิมพ์เดิมที่งานสร้างใหม่เสมอ ไม่ต้องแก้ retry · ไม่มี migration/EF
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r185StickerPending.test.ts` (11 — badge ทุกสถานะ/outstanding matrix/begin marks/source contracts) + อัปเดต `r74StickerShiftStatus` assertion ปลายทาง helper (enqueue→begin)
- **Regression:** vitest **303 files/3,446 tests** ผ่าน · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0)
- **ตรวจ:** tsc 0 · lint OK · vitest **303/3,446** · build OK (PWA v1.3.0) · client-only (ไม่มี migration/EF)
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED** (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: ① ดูแถบ "ค้างพิมพ์สติกเกอร์ (N)" + การ์ดมีป้าย 🏷/❌ ชัด ② กดกรอง + กด "พิมพ์สติกเกอร์" ออเดอร์ที่ค้าง → ป้ายพลิกเป็น ✅ ทันที ③ ปิดสวิตช์ Auto-Print แล้วยังพิมพ์เองได้)
- **Evidence:** `docs/vitest_run_2026-12-09_r185_full.log` · `docs/tsc_run_2026-12-09_r185.log` · `docs/build_run_2026-12-09_r185.log`

---

## R184 — 2026-12-09 — UI ลูกค้า (เอา "(เรียงจากกำไรสูงสุดที่ร้านตั้งค่า)" ออก) + สติกเกอร์ ORDER LIST ไม่ตัดข้อความ ใช้ทุกบรรทัด ทุกรายการ+แอดออน (Owner directive)
- **ที่มา (Owner):** ① ฝั่งลูกค้า "หน้าไม่ต้องแสดง ในวงเล็บ (เรียงจากกำไรสูงสุดที่ร้านตั้งค่า)" ② สติกเกอร์ "รายละเอียดตั้งเยอะมีบรรทัดทำไมไม่ใช้ทั้งหมด ตัดข้อความทิ้งทำไม ต้องมีทุกรายการรวมถึงแอดออนด้วยสิ" (รูปออเดอร์ BMB-20261209-593: 1 เมนู + แอดออน 3 กลุ่มพิมพ์ได้บรรทัดเดียวล้นขอบ ที่เหลือว่าง)
- **แก้ (atomic 7 ไฟล์โค้ด + เทส):**
  - **UI (`AddonCrossSellStrip.tsx`):** หัวข้อเหลือ "✨ ทานคู่กันอร่อยกว่า" อย่างเดียว (ลบวงเล็บกำไร — การเรียงตามกำไรคงเดิมภายใน ไม่โชว์ลูกค้า)
  - **Form แหล่งเดียว (`stickerForm.ts`):** `packStickerLines` เขียนใหม่ — segment สั้นแพ็กแบบเดิมไม่ตัดกลางคำ · segment ยาว wrap แบบ grapheme (Intl.Segmenter · ไม่ตัดพยัญชนะออกจากสระ/วรรณยุกต์) เติมบรรทัดปัจจุบันก่อนแล้วต่อบรรทัดถัดไปครบทุกตัวอักษร · **เลิกจำกัด 4 บรรทัด/8 รายการ/ตัด '…'** (เดิม segment ยาวไม่ถูก wrap เลย → ล้นขอบกระดาษ) · `stickerFormFields` ใช้ทุก item
  - **PNG (`stickerPng.ts`):** แถว ORDER LIST = `max(4, จำนวนบรรทัดจริง)` (ออเดอร์ปกติ layout เดิมเป๊ะ) · QR ย่อให้จบในหน้าดวงเดิมก่อน · **เหลือที่ <55px จริง = ยืดหน้าสติกเกอร์เท่าที่ต้องใช้** (`pageH` จาก rect พื้นหลัง) + export `stickerContentPageHeight()` ให้เส้นทางพิมพ์ใช้ความสูงเดียวกับ PNG
  - **Transport (`niimbotBt.ts` + `printService.ts` + `stickerQueue.ts` + `AdminPrintSettings.tsx`):** เพิ่ม `pageH` ใน `stickerSize`/opts → SetPageSize = ความสูง PNG จริงเสมอ (png ↔ SetPageSize ห้ามเพี้ยน) · HTML mirror: แถวไดนามิกตามเนื้อหา + `.sheet` เป็น `min-height: 58.8mm` (ใบยืดตามเนื้อหายาว ไม่ตัด)
- **ข้อจำกัดโปร่งใส:** เส้นทาง QZ/dialog ใช้ @page 40×60 ตายตัว — ออเดอร์ยาวมากเส้นทางนั้นอาจแบ่งหน้า (Bluetooth PNG = เส้นทางพิมพ์จริง ครบทุกบรรทัด) · NOTICE ยังคงกติกาเดิม 2 บรรทัด (R74)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `r184StickerFullDetails.test.ts` (6) + อัปเดตสัญญาเดิม 3 ไฟล์ (`stickerForm`/`stickerPng`/`bmbSticker`/`r74` mock) ให้ตรงกติกาใหม่โดยไม่ลด scope การเช็กอื่น
- **Regression:** vitest **302 files/3,435 tests** ผ่าน · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0)
- **ตรวจ:** tsc 0 · lint OK · vitest **302/3,435** · build OK (PWA v1.3.0) · client-only (ไม่มี migration/EF)
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED** (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: ① หน้าตะกร้าหัวข้อไม่มีวงเล็บกำไร ② พิมพ์สติกเกอร์ออเดอร์ที่มีแอดออนยาว → ครบทุกแอดออนหลายบรรทัด ไม่ตัด)
- **Evidence:** `docs/vitest_run_2026-12-09_r184_full.log` · `docs/tsc_run_2026-12-09_r184.log` · `docs/build_run_2026-12-09_r184.log`

---

## R183 — 2026-12-09 — Cross-Date Upsell Guard + AI Warning (R183)
- **ที่มา (Owner):** "ห้ามแนะนำอัพเซลข้ามวันที่สั่งไม่ได้ในรอบส่งเดียวกัน และถ้าไบท์ในทอล์คทูไบท์แนะนำให้ไบท์เตือนเรื่องวันด้วย" — ป้องกัน AI แนะนำเมนู pre-order ให้ลูกค้าที่กำลังสั่ง same-day (และตรงข้าม) + AI ต้องเตือนวันที่เมื่อมีเมนูข้ามโหมด
- **แก้ (atomic 3 ไฟล์ — shared core + client AI):**
  - **A (`supabase/functions/_shared/upsellConfig.ts`):** เพิ่ม `OrderMode` type + fields `available_same_day`/`available_preorder`/`is_preorder` ใน `UpsellProductLike` + `getProductOrderMode()` mirror `deriveOrderMode` + `resolveUpsellProducts` รับ `orderMode?` parameter → กรองผลลัพธ์ให้ตรงโหมดตะกร้า (SAME_DAY/PRE_ORDER)
  - **B (`supabase/functions/_shared/aiUpsellContext.ts`):** `buildUpsellContext` รับ `orderMode?` → ส่งต่อ `resolveUpsellProducts` + **AI Warning**: รันทีสองครั้ง (กรอง/ไม่กรอง) เปรียบเทียบ → ถ้ามีเมนูถูกซ่อนเพราะข้ามโหมด → inject `⚠️ BITE_WARNING:` พร้อมชื่อเมนูที่ซ่อน + คำเตือนภาษาไทยให้ AI อ่านออกเสียง
  - **C (`src/components/ai/TalkToBite.tsx`):** `composeRealContext` คำนวณ `orderMode` จากตะกร้า (first item with mode) → ส่งเข้า `buildUpsellContext`
- **พฤติกรรม:**
  - ลูกค้าสั่ง same-day → AI แนะนำเฉพาะเมนู same-day eligible
  - ลูกค้าสั่ง pre-order → AI แนะนำเฉพาะเมนู pre-order eligible  
  - มีเมนูข้ามโหมดใน config → AI ได้รับ warning string → พูดเตือน "เมนูนี้เป็นพรีออเดอร์/เซมเดย์ วันจัดส่งต่างกัน จะสั่งแยกไหมครับ?"
- **Regression:** vitest **301 files/3,429 tests** ผ่าน · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0) · shared core ใช้ได้ทั้ง client + server EF (social-ai-worker/social-post-worker)
- **ตรวจ:** tsc 0 · lint OK · vitest **301/3,429** · build OK (PWA v1.3.0) · client-only (ไม่มี migration/EF deploy)
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED** (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: ทดสอบใน Talk to Bite — สั่ง same-day แล้วถาม AI "แนะนำเพิ่ม" → ต้องไม่มีเมนู pre-order + ถ้ามีใน config ต้องได้ยินเตือน)
- **Evidence:** `docs/vitest_run_2026-12-09_r183_full.log` · `docs/tsc_run_2026-12-09_r183.log` · `docs/build_run_2026-12-09_r183.log`

---

## R181 — 2026-12-09 — Structured error logging + Admin API helpers + Apply to 3 admin APIs
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only (ไม่มี migration/EF) · gates 4/4 (tsc 0 · lint OK 742 ไฟล์ · vitest **300 ไฟล์/3,414 ผ่าน** · build PWA v1.3.0)
- **แก้ (atomic):**
  - ใหม่ `src/lib/structuredError.ts` — `createStructuredError`, `handleAdminApiError`, `handleRpcError`, `logAndReturn`, `logAndThrow` — แทน `console.error` ด้วย `auditLog` (writeAuditLog + pushAuditLogServer) + structured error object (code, message, context, severity, timestamp, source)
  - ใหม่ `src/lib/adminApiHelpers.ts` — boilerplate helpers: `singleQuery`, `maybeSingleQuery`, `rpcCall`, `paginatedQuery`, `storageUpload/Delete/GetSignedUrl`, `createAdminApiWrapper` — ลดซ้ำโค้ดจัดการ error ใน 20+ admin API files
  - นำไปใช้กับ 3 ไฟล์: `bmbAdminApi_branches.ts`, `bmbAdminApi_ocr.ts`, `bmbAdminApi_inventory.ts` — ลบ `console.error` ~50 จุด แทนด้วย `logAndReturn`/`singleQuery`/`rpcCall` + `SOURCE` constant
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ผ่านทั้งชุดเดิม (ไม่มี breaking changes) — helpers ใช้ใน test `inventoryAdmin.test.ts` ผ่าน
- **ไฟล์:** ใหม่ `src/lib/structuredError.ts`, `src/lib/adminApiHelpers.ts` · แก้ `src/lib/bmbAdminApi_branches.ts`, `src/lib/bmbAdminApi_ocr.ts`, `src/lib/bmbAdminApi_inventory.ts`, `src/lib/adminApiHelpers.ts` (export fix)
- **LIVE_TEST_PENDING:** ไม่มี (refactor internal, ไม่มี UI/UX/DB change)

---

## R180 — 2026-12-09 — ลากเรียงกลุ่มแอดออนไม่เคยบันทึก (drop ไม่ยิง) + ช่วงราคากลุ่ม +10-15 + ราคาต่อตัวเลือก + maxItems ตาม admin
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only (ไม่มี migration/EF) · gates 4/4 (tsc 0 · lint OK 740 ไฟล์ · vitest **300 ไฟล์/3,414 ผ่าน** · build PWA v1.3.0) · **DATA_REPAIR_DONE (สด 6 ลิงก์ 3 เมนู — หลักฐานใน entry นี้)** · LIVE_TEST_PENDING (Owner)
- **อาการ (Owner):** (1) ลากเรียง "น้ำจิ้มฟรีในเมนู" ขึ้นบน "🥚 Add-On / ท๊อปปิ้ง" ใน popover แล้ว แต่ฝั่งลูกค้าไม่เปลี่ยนลำดับ (2) สงสัย "มันไปทำงานซ้ำ / มีสองการสั่งงานรึเปล่า"
- **ต้นเหตุ (พิสูจน์จาก DB + audit log + ทดลองจำลอง UPDATE — ไม่เดา):**
  1. **การลากไม่เคยบันทึกสำเร็จเลย** — ตาราง `product_addon_groups` ทุกลิงก์ `sort_order = 0` (6 ลิงก์ 3 เมนู); ถ้าลากเคยเขียนสำเร็จแม้ครั้งเดียวต้องเป็น 0/1 · ทดลองจำลอง UPDATE แบบเดียวกับแอป (sort 0→0) ผ่าน RLS คืนแถว 1 = API/สิทธิ์/tenant **ไม่ใช่** ต้นเหตุ
  2. **`handleDragStart` ไม่เคย `dataTransfer.setData()`** — ตามสเปก HTML5 DnD ถ้าไม่มี drag data เบราว์เซอร์ไม่ยิง event `drop` (Firefox ไม่เริ่ม drag, Chromium หลายกรณี drop หลุด — chromium issue 40383566) → `handleDrop` ไม่เคยรัน → sort ไม่เคยเขียน
  3. **"สองการสั่งงาน" = tie-break 2 ระบบขัดกัน** — เมื่อ sort_order ทับซ้อน (0 ทุกลิงก์): popover โชว์ตามลำดับแถวจาก SQL (`order=sort_order.asc` tie มั่ว → โชว์ น้ำจิ้ม #1, Add-On #2 = ลำดับที่แอดมิน "ลากแล้วเห็น") ส่วน compose เขียน products.addons ตาม `localeCompare(group_id)` → Add-On มาก่อน = ลำดับที่ลูกค้าเห็น — **สองกติกาไม่ตรงกัน + popover โชว์ #1/#2 เสมอ = หลอกแอดมินว่าบันทึกสำเร็จ**; (แหล่งลำดับที่ 3 `addon_groups.sort_order` = Spicy 3/Add-On 4/น้ำจิ้ม 5 ยังไม่ถูก compose ใช้)
- **แก้ (atomic):**
  - `ProductAddonChips.tsx`: `handleDragStart` เพิ่ม `e.dataTransfer.setData('text/plain', groupId)` (จำเป็นต่อ drop ยิง) · `handleDrop` นับ `failed[]` + `showToast` เมื่อ linkGroup คืน null (ห้ามล้มเงียบ — เดิมกลืน null) · ลิสต์ลากเพิ่ม `onDragOver/onDrop` ระดับ container (ปล่อยพลาดแถวไม่ทำ default action) · **ลำดับที่โชว์แอดมิน = กติกาเดียวกับ compose** (`link.sort_order → group.sort_order → id`)
  - `bmbAdminApi_addonLibrary.ts` `linkGroup` INSERT path: ไม่ระบุ sortOrder = **ต่อท้ายลำดับเดิมของเมนู (max+1)** — เดิมแปะ 0 ทุกลิงก์คือต้นเหตุ tie ทั้งเมนู
  - `addonCompose.ts` `composeProductAddons`: tie-break รองด้วย `group.sort_order` ก่อน id (กติกาเดียวกับ popover กันข้อมูลเก่าเหลื่อม)
- **DATA_REPAIR (one-time, ผ่าน compose ตัวจริง — compose คือผู้เขียน products.addons เพียงผู้เดียว):** เขียนลิงก์ 3 เมนู (น่อง/สะโพก/อกไก่ หั่นเต๋าทอดอินโด) = **น้ำจิ้มฟรีในเมนู sort 0 · Add-On sort 1** + recompose `products.addons` ทั้ง 3 → อ่านกลับยืนยัน: array order `[น้ำจิ้มฟรี, Add-On]`, sort_order `[0,1]`, `price_range [10,15]` คงเดิม · สคริปต์ชั่วคราว (vitest) ลบหลังใช้ — ไม่ตกค้างใน repo
- **รวมงานช่วงเช้าของวันนี้ (ประเด็นเดียวกัน ตาม Owner รายงาน 5 ปัญหา) — commits:** `0fae109d` (upsell maxItems hardcode → `c.maxItems` + ลบคำ "เรียงตามกำไร" หน้าลูกค้า) · `62396cfe`/`93134a05`/`7e399fdf` (sort_order wiring + drag UI) · `959ee725` (โชว์ราคาต่อตัวเลือก +฿ ใน radio/checkbox) · `1e67f9d5` (ช่วงราคากลุ่ม `price_range_min/max` +฿10-15 + skipRecompose)
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** `r154AddonLibrary` +2 source-contract (setData + toast + container drop + groupSortById · apiSrc insertSort) · `r154AddonCompose` +1 (tie → group.sort_order)
- **ไฟล์:** `src/components/admin/ProductAddonChips.tsx` · `src/lib/bmbAdminApi_addonLibrary.ts` · `src/lib/addonCompose.ts` · `src/__tests__/r154AddonLibrary.test.ts` · `src/__tests__/r154AddonCompose.test.ts`
- **LIVE_TEST_PENDING (Owner):** ลากเรียงกลุ่มใน popover (ปล่อยบนชิปเป้าหมาย) → toast ไม่มี error → รีเฟรชหน้าลูกค้าเห็นลำดับใหม่ · ผูกกลุ่มใหม่ต้องอยู่ท้ายลำดับ (ไม่ tie 0)

## R179 — 2026-12-06 — ห้ามสินค้าหมวดเดียวกันขึ้นอยู่ติดกัน (เธียเตอร์ + เซกชันเมนูแนะนำ)
- **สถานะ:** CODE_CLOSED + GATES PASS · **client-only (ไม่มี migration/EF)** · gates 4/4 (tsc 0 · lint OK · vitest 300/3,409 · build PWA v1.3.0) · LIVE_TEST_PENDING (Owner visual)
- **อาการ (Owner):** "การขึ้นแสดงของเธียเตอร์และเซ็กชั่นเมนูแนะนำ ห้ามให้สินค้าจากหมวดเดียวกันแสดงอยู่ติดกัน" — เมนูหมวดเดียวกันขึ้นเวที/ในช่องแนะนำติดกันเป็นคู่
- **ต้นเหตุ:** picks ทั้งสองช่องเรียงตามลำดับคัดเลือก/สุ่ม (pickTopAvailable / shuffle / productIds) โดยไม่มีการกระจายหมวด → สินค้าหมวดเดียวกันติดกันได้
- **แก้ (atomic — เพิ่ม pure helper + ประยุกต์ 3 จุด, ไม่กระทบ eligibility/จำนวน):**
  - ใหม่ `src/lib/categoryDiversity.ts` — `diversifyByCategory(items, categoryOf)`: round-robin greedy หยิบจากหมวดที่ยังเหลือมากที่สุดที่ไม่เท่ากับหมวดล่าสุด → กระจายหมวดสลับกัน (best-effort; หมวดเดียวหมด/ไม่มีหมวดจริง = คงลำดับเดิม; รายการไร้หมวด = ตัวแยกกัน)
  - `resolvePopularItems` (เซกชันเมนูแนะนำ `home-sec-recommended`): กระจายหมวดบน `visible` ก่อน autoRotate + slice
  - `pickTheaterStage` (lib) + `FoodTheater.picks` (ทั้ง admin theaterItems และ getDailyTheaterPicks): ห่อ `diversifyByCategory(..., p => p.category_id)`
- **เทสใหม่:** `src/__tests__/r179CategoryDiversity.test.ts` (7 tests — helper กระจายหมวด/คงสมาชิก · หมวดเดียว=คงเดิม · ไร้หมวด=แยกตัว · 0–1 รายการ · resolvePopularItems ไม่ติดกัน · pickTheaterStage ไม่ติดกัน)
- **ตรวจ:** tsc 0 · lint OK (brandNameGuard 739 ไฟล์/languageSanity 2288 ไฟล์) · vitest **300 ไฟล์/3,409 ผ่าน** (+1 ไฟล์/+7 tests) · build OK (PWA v1.3.0) · client-only (ไม่มี migration)
- **ไฟล์:** ใหม่ `src/lib/categoryDiversity.ts` + `src/__tests__/r179CategoryDiversity.test.ts` · แก้ `src/lib/homePopular.ts` · `src/lib/theaterStage.ts` · `src/components/theater/FoodTheater.tsx`
- **LIVE_TEST_PENDING (Owner):** `/shop` — เธียเตอร์และเซกชัน "เมนูแนะนำ" ไม่มีสินค้าหมวดเดียวกันติดกัน (เลื่อนดูหลายรอบ/รอ autoRotate ครบรอบ)


## R178 — 2026-12-06 — Food-card อยู่ทรงเท่ากัน (แก้อาการ "แสดงไม่เท่ากัน")
- **สถานะ:** CODE_CLOSED + GATES PASS · **client-only (ไม่มี migration/EF)** · gates 4/4 (tsc 0 · lint OK · vitest 299/3,402 · build PWA v1.3.0) · LIVE_TEST_PENDING (Owner visual)
- **อาการ (Owner):** การ์ดอาหารในคารูเซล/หน้าเมนู "แสดงไม่เท่ากัน" แต่ละใบสูง/สัดส่วนรูปไม่ตรงกัน · อาจมีจุดอื่นๆอีก (หลายคอมโพเนนต์การ์ด)
- **ต้นเหตุ (วินิจฉัยจากโค้ด — 2 ข้อหลัก):**
  1. **RC-1 สัดส่วนรูปไม่เท่ากันข้ามคอมโพเนนต์:** `.theater-rec-media` (RecommendationCard ใน FoodTheater) ใช้ `aspect-ratio: 16 / 9` ขณะที่การ์ดอื่นทั้งหมด (`.home-card-media` · `.drink-card-media`/`.snack-card-media` · `.fmc-img-wrap` · `.theater-hero-media`) ใช้ `4 / 3` → การ์ดเมนูเดียวกันดู shorter/wider ใน FoodTheater คำแนะนำ เทียบกับหน้าแรก/หน้าเมนู
  2. **RC-2/RC-3 ไม่มีความสูงการ์ดที่บังคับเท่ากัน + เนื้อหาเป็นตัวเลือก:** การ์ดใช้ `height:100%` แต่ไม่มี `min-height` คงที่ และเนื้อหา (badge/สต็อก/ปฏิทิน/description/เรตติ้ง/ปุ่ม) เลือกได้ → ใน `/menu` grid การ์ดถูกยืดแต่ CTA ไม่ชิดล่าง (ลอยตามความยาวเนื้อหา) และการ์ดหน้าแรกที่ไม่มี description สั้นกว่าใบที่มี
- **แก้ (atomic — `src/index.css` เท่านั้น, ไม่ต้องแก้ markup):**
  - **RC-1:** `.theater-rec-media` `aspect-ratio: 16 / 9` → `4 / 3` (ตรงกับการ์ดที่เหลือทุกใบ)
  - **RC-2/RC-3 (การ์ดที่เรียงกันแบบ flex/grid — home/drink/snack/fmc):** เพิ่มบล็อก "Uniform food-card sizing" — CTA ชิดล่าง (`.drink-card-body/.snack-card-body > div:last-child { margin-top:auto }`) · `/menu` grid การ์ดสูงเต็มแถว + ปุ่มชิดล่าง (`.fmc-card { height:100% }` + `.fmc-card > div:last-child { margin-top:auto }`) · สงวนช่องคำอธิบาย 1 บรรทัด (`.home-card-body > p { min-height:1.4em }`)
  - **ข้อยกเว้น:** การ์ดเธียเตอร์ (theater-hero/rec) เป็น ring 3D ที่ตั้งใจให้ขนาดต่างกันตามตำแหน่ง จึง **ไม่** ใส่กฎเท่าความสูง — แก้เฉพาะ aspect-ratio รูปให้ตรงกัน
- **เทสใหม่:** `src/__tests__/r178CardConsistency.test.ts` (6 tests — CSS contract ล็อก: การ์ดทุกใบ 4/3 · ไม่มีการ์ดใดเหลือ 16/9 (เหลือเฉพาะ `.lazy-video` ที่ตั้งใจ) · CTA ชิดล่าง · `/menu` grid สูงเท่ากัน · สงวนช่อง description)
- **ตรวจ:** tsc 0 · lint OK (brandNameGuard 737 ไฟล์/languageSanity 2286 ไฟล์) · vitest **299 ไฟล์/3,402 ผ่าน** (+1 ไฟล์/+6 tests) · build OK (PWA v1.3.0) · client-only (ไม่มี migration)
- **ไฟล์:** `src/index.css` (แก้ 2 จุด + บล็อกใหม่) · ใหม่ `src/__tests__/r178CardConsistency.test.ts`
- **LIVE_TEST_PENDING (Owner):** `/shop` หน้าแรก — การ์ดส่งวันนี้/พรีออเดอร์/หมวดเมนู/เธียเตอร์ สูงเท่ากัน รูป 4/3 เท่ากันทุกใบ CTA ชิดล่าง · `/menu` — การ์ดในแถวเดียวกันสูงเท่ากัน ปุ่มชิดล่างไม่ลอยตามความยาวเนื้อหา


## R177 — 2026-12-04 — WP4 Template-Based Video Promo (storyboard + ffmpeg composition)
- **สถานะ:** IMPLEMENTED · TESTED_LOCAL · **MIGRATION 253 APPLIED (Remote ledger ครบ 001–253 ไม่มี drift)** · **MIGRATION 254 APPLIED (background_url/background_type)** · **INFRA: มี Dockerfile + poll.ts แล้ว (รอ deploy บน ffmpeg host)** · gates 4/4 (tsc 0 · lint OK · vitest 298/3,377 · build PWA v1.3.0)
- **R177b UX fix (หลัง feedback production):** ตารางงาน seedance แสดง 3 รายการล่าสุด + กล่อง prompt สูงขึ้น (rows 10 / min-h-64) · แผงแทนที่พื้นหลังใน editor WP4 จัดใหม่ชัดเจน "แทนที่ทับเทมเพลตนี้ ไม่ต้องสร้างใหม่" + ลิงก์เปิดไฟล์ปัจจุบัน + toast ระบุชื่อเทมเพลต
- **R177c (หลัง feedback production):** edge function `video-compose-worker` เปลี่ยนเป็น **queue-only** (ตรวจ job แล้วตอบทันที ไม่ render ที่ edge — ปุ่มติดคิวจึงไม่ส้มค้าง, container `bmb-video` poller ทำ compose จริง) · **DEPLOYED บน production แล้ว (project ivkdfognyiwjcmrhcnwz, ACTIVE 2026-12-04 12:34:52)** · `MAX_OVERLAY_MENUS` 6→**12** (เมนูอ้างอิง overlay สูงสุด 12) · test ปรับให้พึ่ง constant ไม่ฮาร์ดโค้ด 10
- **R177d (error surfacing):** `createVideoJob`/`createComposeJob` อ่าน response body ของ edge function จริงมาเก็บใน `error` แทนข้อความ generic "non-2xx" — เช่น กรณี OpenRouter **402 insufficient credits** จะเห็นสาเหตุชัด (ต้นตอจริง production: seedance ตก 402 ทั้งสองโมเดล ต้องเติมเครดิตที่ openrouter.ai/settings/credits)
- **R177e (non-blocking seedance):** `createVideoJob` เปลี่ยนเป็น fire-and-forget invoke (ไม่รอ 180 วิ) + panel auto-refresh รายการ video ทุก 5 วิเมื่อมี pending/running — ปุ่ม seedance จึงไม่ส้มค้าง และผู้ใช้เห็นสถานะ pending→running→completed/failed เอง (งานจริง: seedance = เสียเครดิต OpenRouter 402, compose = ffmpeg ท้องถิ่นไม่ต้องใช้เครดิต)
- **R177f (compose ffmpeg fix):** `buildFfmpegArgs` แก้ input index ผิด — เดิมใช้ `args.length` (จำนวน element) เป็น ffmpeg input index ทำให้ logo กลายเป็น `[4:v]` ทั้งที่ควรเป็น `[1:v]` → ffmpeg exit 234 "Invalid file index 4" เปลี่ยนเป็น counter แยก (`inputIdx`) — ตรวจแล้วรันจริง: job `compose-mx93hlyh-t5epar` **completed** พร้อม output_url (container image รีบิลด์แล้ว, edge function queue-only ไม่ต้อง redeploy เพราะไม่ใช้ buildFfmpegArgs)
- **R177g (WP4 UX clarity):** ป้ายแยกโหมด "🆓 ไม่เสียเงิน (compose)" vs "seedance เสียเงิน" · ขั้นตอน compose เลข 1/2/3 (ข้อความแบรนด์ → วัตถุดิบภาพเมนูต่อฉาก → พรีวิว/ติดคิว) พร้อมอธิบายว่าเปลี่ยนวัตถุดิบที่ "ภาพเมนูต่อฉาก" ไม่ต้องใช้ prompt ส่วนเสียเงิน · ตารางสถานะใช้ badge สี + error ตัดสั้น (hover ดูเต็ม)
- **R177h–R177k (หลัง feedback production 2026-12-05):** คลังเมนูโชว์ **รูปจริงทุกเมนู** (คลิกใส่ลงฉากที่เลือก) + thumbnail รายฉาก · ขั้นที่ 2 โชว์เสมอ พร้อม inline ตั้ง "ช่องภาพ" ต่อฉากเมื่อยังไม่มี · เลือกรูปเมนูได้ **inline ในบรรทัดฉากของ Storyboard** · ขั้นที่ 2 อ่านจากฉบับร่างปัจจุบัน (แก้ลูป "dropdown โชว์ menu ค้างแต่ระบบมองว่ายังไม่ตั้ง") · แก้ state reset ที่ล้างรูปที่เลือกทุกครั้งที่ข้อมูลรีเฟรช (dep `[selected]`→`[selectedId]`) · กดติดคิว = บันทึก storyboard ให้อัตโนมัติ · ตารางสถานะ compose auto-refresh ทุก 5 วิขณะมี pending/running
- **R177l (persist compose draft):** **วัตถุดิบที่เลือกถูกเซฟลงเทมเพลตจริง** — type `VideoComposeDraft` (brand/slotProduct/audioMode/audio+logo url+name) เก็บใน storyboard JSONB key `compose_draft` (ไม่ต้อง migration ใหม่) · `updateVideoTemplate` รับ `composeDraft` และ **merge** กับ storyboard เดิม (ไม่ทำ key พี่น้องหาย) · panel โหลดค่ากลับเมื่อสลับเทมเพลต (restore จาก draft หรือ default) + **auto-save ทุก 900ms หลังแก้** (skip ช่วง restore, `load({silent:true})` ไม่กระพริบหน้า) · ติดคิว compose เซฟ draft ก่อนสร้างงานเสมอ → เทมเพลต reuse ได้ ไม่ต้องจิ้มใหม่ทุกรอบ · gates 4/4 (tsc 0 · lint OK · vitest 298/3,377 · build PWA v1.3.0)
- **R177m (dHash scene auto-detect):** วินิจฉัยว่าวิดีโออ้างอิงแบบ crossfade/สไลด์ไม่มี hard cut → ffprobe scene score ได้แค่ 1 จุด (ทุก threshold) · เพิ่ม pure helpers ใน `_shared/videoCompose.ts`: `computeDHash` (9x8 gray → 64-bit), `hammingDistance`, `framesToSceneStamps` (+ re-export ผ่าน ffmpegCompose/videoStoryboard) · `autoDetectScenes` รัน ffprobe cuts **รวม** dHash frame-diffs (fps=2, scale=9:8, threshold 20 bits, ปรับได้ด้วย `DHASH_INTERVAL_SEC`/`DHASH_THRESHOLD_BITS`) + ใช้ duration จริง + **even-split fallback** (~2 วิ/ฉาก, 2–8 ฉาก) เมื่อเจอ cut < 2 จุด · ทดสอบจริง: ทดสอบ2 ถอดได้ **5 ฉาก** (0-2, 2-6.5, 6.5-10.5, 10.5-12.5, 12.5-15.02) ตรงจุดเปลี่ยนเนื้อหา + งาน completed (วิดีโอ 5.76 MB) · รีบิลด์คอนเทนเนอร์ `bmb-video` แล้ว · gates 4/4 (tsc 0 · lint OK · vitest 298/3,386 · build PWA v1.3.0)
- **R177n (role separation + ffmpeg effects):** แยกบทบาทชัด — `base` (ต้นแบบ = source_video_url) เป็นคลิปหลักที่เล่น, `backdrop` (พื้นหลัง = background_url) เป็นแผ่นรองด้านหลัง (ซ่อนถ้า base เต็มเฟรม; ถ้าไม่มี source จะใช้ background เป็น base แทน) · เพิ่ม `SceneEffect` (none/fade/zoom/rotate/slide) + filter builders `buildFadeFilter`/`buildZoompanFilter`/`buildRotateFilter`/`buildSlideX` + drawtext alpha fade · `buildFfmpegArgs` ใช้ base+backdrop, menu image ทำ `-loop 1` + `setpts` ให้ซูม/เฟด/หมุน/slide ถูกช่วงเวลา, รองรับ per-scene override · panel มีตัวเลือกเอฟเฟคกลาง + ต่อฉาก (เก็บใน compose_draft) · ทดสอบบนไลฟ์ 3 เทมเพลตสะอาด (ต้นแบบอย่างเดียว / ต้นแบบ+พื้นหลัง / พื้นหลังอย่างเดียว) ยืนยันบทบาทถูกต้องสีแถบล่างที่ไม่มี overlay: source-only เข้ม, source+bg = เข้ม (backdrop ถูกทับ), bg-only น้ำตาล + ทั้ง 3 มีเฟรมเคลื่อนไหว · gates 4/4 (tsc 0 · lint OK · vitest 298/3,396 · build PWA v1.3.0)
- **Scope:** เติม WP4 แบบ template-copy (ตามแผน `.kilo/plans/1796347693037-wp4-template-video-storyboard-ffmpeg-plan.md`) — **ห้ามแตะ WP3/WP5** และไม่ดัดแปลง `marketing_video_jobs`/252 (ใช้เฉพาะตารางใหม่)
- **Migration 253** (`253_video_templates_storyboard_compose.sql`, idempotent): `video_templates` (id/tenant_id/brand_id/name/source_video_url/duration/aspect/storyboard/status draft|published) + `video_storyboard_scenes` (FK template ON DELETE CASCADE, scene_index/start/end/text_zone/image_slot_type/audio_config) + `video_compose_jobs` (FK template, status pending|running|completed|failed, input_assets/output_url/error) · RLS tenant-scoped `is_tenant_admin_of` (scenes scope ผ่าน parent template) · REVOKE anon + GRANT authenticated · BEGIN/COMMIT
- **ใหม่ pure libs:** `src/lib/videoStoryboard.ts` (types + `normalizeScenes`/`sceneAtTime`/`storyboardDuration`/`emptyImageSlotWarnings`/`validateIngredients`/`buildStoryboardJson`/`readStoryboardJson`/`normalizeTextZone` + re-export `parseSceneTimestamps`/`buildScenesFromTimestamps`) · `supabase/functions/_shared/videoCompose.ts` (canonical ffmpeg command builder — `buildFfmpegArgs`/`buildDrawText`/`buildScaleCropFilter`/`escapeDrawText` · scale/crop 1080×1920 → overlay images `enable=between` → drawtext Thai (fontPath) → audio replace/mix/keep → libx264+aac · **+ ffprobe auto-detect pure helpers** `parseSceneTimestamps`/`buildScenesFromTimestamps`/`DetectedScene`) · `src/lib/ffmpegCompose.ts` = re-export (R166 single-source pattern)
- **ใหม่ API** `src/lib/bmbAdminApi_videoTemplate.ts`: `listVideoTemplates`/`createVideoTemplate`/`updateVideoTemplate`(ซิงก์ scenes relational + storyboard JSON)/`deleteVideoTemplate`/`listScenes`/`createComposeJob`(insert pending → invoke `video-compose-worker`; ถ้าไม่มี worker = คง pending + `ERR_WORKER_UNAVAILABLE`)/`listComposeJobs`
- **ใหม่ EF** `supabase/functions/video-compose-worker/`: `compose.ts` (core: admin-only claim → โหลด job/template/scenes → **ffprobe auto-detect** เมื่อไม่มี scenes (ดาวน์โหลดวิดีโอ → `ffprobe select=gt(scene,threshold)` → `parseSceneTimestamps`/`buildScenesFromTimestamps` → seed `video_storyboard_scenes`+template.storyboard) → build spec → ไม่มี `FFMPEG_PATH` = fail-closed `ERR_FFMPEG_UNCONFIGURED` (503) → มี = รัน ffmpeg → อัปโหลด `bmb-images/videos/{job}.mp4` → completed) · `index.ts` (HTTP entry, admin-only) · `poll.ts` (standalone container poller: poll pending → atomic claim → processJob) · `Dockerfile` (ffmpeg + ffprobe + Noto Thai fonts + Deno, build context = `supabase/functions`)
- **ใหม่ UI** `src/components/admin/VideoTemplatePanel.tsx` (wire ใน `MarketingGrowthPanel` หลัง WP4 section): สร้างเทมเพลต(ชื่อ+อัปโหลดวิดีโอ) · แก้ storyboard manual (เพิ่ม/ลบ/แก้ฉาก เริ่ม/จบ/ช่องภาพ) + เผยแพร่/ลบ · เลือกเทมเพลตที่เผยแพร่ · ข้อความแบรนด์ · ภาพเมนูต่อช่อง · ออดิโอ(keep/replace/mix)+อัปโหลด · โลโก้ · พรีวิว 9:16 + คำเตือนช่องว่าง · submit → compose job · ตารางสถานะงาน
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** `contracts_253_video_templates.test.ts`(source-contract 12) · `e2e/contracts_253_video_templates.sql`(schema/RLS/CHECK/cascade) · `videoStoryboard.test.ts`(+9 ffprobe: parse/buildScenes) · `ffmpegCompose.test.ts`
- **บล็อก/ค้าง:** (1) migration 253 **apply แล้ว** (ledger Remote ครบ, ไม่มี drift) (2) ffmpeg host: มี `Dockerfile`+`poll.ts` แล้ว — เหลือ **deploy** บน VPS/container (ตั้ง `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`/`FFMPEG_PATH`/`FFPROBE_PATH`/`THAI_FONT_PATH`) (3) ffprobe auto-detect ทำงานได้เมื่อมี `FFPROBE_PATH` (ถ้าไม่มี = manual authoring / `ERR_STORYBOARD_EMPTY`)
- **หมายเหตุ:** ไม่ deploy EF/host (ยังไม่มี infra) · commit/push เฉพาะไฟล์ R177 (ห้ามแตะ README/.kilo/plans/งาน chat อื่น)
- **เพิ่ม max duration:** `COMPOSE_MAX_DURATION` (default 15) → `buildFfmpegArgs` เพิ่ม `-t <max>` ก่อน `-shortest` ทำคลิปล็อก <=15s (กัน `-shortest` ตัดตามเสียง ซึ่งไม่แน่นอน) · หน่วยงาน worker/Dockerfile/worker.env · เพิ่ม unit test ffmpegCompose (13→16) · ยัง **ไม่ commit** (รอ live test ตามที่ Owner ระบุ)
- **แยกพื้นหลังออกจากวิดีโออ้างอิง (migration 254):** เพิ่ม `background_url` + `background_type('video'|'image')` แยกจาก `source_video_url`(อ้างอิง/หาฉาก) · worker เลือกพื้นหลัง = background_url || source_video_url, loop เฉพาะวิดีโอ · UI แบ่งช่อง "วิดีโออ้างอิง" กับ "พื้นหลัง(ภาพ/วิดีโอ)" · ปุ่มติดคิวเปลี่ยนเป็นส้ม(กำลังติดคิว)→กลับ normal เมื่อเสร็จ · พรีวิวสูงขึ้น(h-430) · ตารางงานแสดง 3 รายการล่าสุด · gates: tsc 0 · lint OK · vitest 298/3,377 · build OK · migration 254 **ยังไม่ apply**(รอ Owner) · ยังไม่ commit


## R176 — 2026-12-04 — WP4 video-gen FIX: wrong OpenRouter endpoint (chat/completions → /api/v1/videos)
- **สถานะ:** IMPLEMENTED · RUNTIME_VERIFIED (real 50s generation) · EF REDEPLOYED · PUSHED
- **อาการ:** Owner กด "สร้างคิววิดีโอ" → "edge function returned a non-2xx status code" / สร้างคิวไม่ได้
- **ต้นตอจริง (runtime evidence):** `POST https://openrouter.ai/api/v1/chat/completions` ด้วย `bytedance/seedance-2.5-flash` → **HTTP 400** `"... is a video generation model and cannot be used with the chat/completions endpoint. Use the /api/v1/videos endpoint instead."` → EF เดิยวใช้ chat/completions + `modalities:['video','text']` = ผิด endpoint ตั้งแต่เดิม (WP4 เคยเป็น PROTOTYPE ไม่เคย verify)
- **หลักฐาน model จริง:** `GET /api/v1/videos/models` — `bytedance/seedance-2.5-flash` (dur -1,4–30 · res 480p/720p · ar 9:16 · **audio=true**) และ `minimax/hailuo-3` (dur 5–15 · res 2K · ar 9:16 · **audio=true**) มีอยู่จริง รองรับเสียง + แนวตั้ง
- **ทดสอบ end-to-end จริง:** submit `bytedance/seedance-2.5-flash` 4s/480p/9:16 → poll ~50s → **status=completed** (ต้องใช้ `unsigned_urls` เมื่อ `urls` เป็น null)
- **แก้ `supabase/functions/video-gen/index.ts` (เขียนใหม่):** ใช้ async Video API — submit `POST /api/v1/videos` (aspect_ratio 9:16, generate_audio true, per-model resolution/duration, input_references จากรูปเมนู + วิดีโอพื้นหลัง) → poll `polling_url` แบบ bounded (~180s) → ดาวน์โหลด (urls[0] signed หรือ unsigned_urls[0] + Bearer) → อัปโหลดถาวร `bmb-images/videos/{job}.mp4` → เก็บ output_url ถาวร (signed url หมดอายุ) · ถ้ายังไม่จบในงบ = เก็บ provider_job_id คืน 200 running (เรียกซ้ำ poll ต่อ) · backward compatible (legacy prompt-only ใช้ได้) · model chain fallback seedance→hailuo
- **คำตอบเรื่องเสียง:** รองรับ — ตั้ง `generate_audio:true` (ทั้ง 2 model รองรับ) และยังอัปโหลดไฟล์เสียง/วิดีโอเป็น reference ได้ (`input_references`)
- **gates:** lint OK · vitest marketingGrowth+videoPromo 18/18 · (EF เป็น Deno ไม่เข้า vite build)
- **หมายเหตุ frontend:** ปุ่มเมนู/overlay/auto-prompt ใหม่จาก R175 จะแสดงเมื่อ frontend (Cloudflare Pages) ถูก deploy จาก commit R175/R176 + hard refresh (ผมทำ CF Pages deploy เองไม่ได้ — ไม่มี token/wrangler ที่นี่)


## R175 — 2026-12-04 — WP4 Video Promo completion (menus + upload + brand/overlay 9:16 + 2 modes)
- **สถานะ:** IMPLEMENTED · TESTED_LOCAL · **MIGRATION 252 APPLIED (ledger Remote 252 present)** · **EF `video-gen` REDEPLOYED** · READY_FOR_TEST · LIVE_TEST_PENDING
- **Scope:** เติมความสมบูรณ์เฉพาะส่วน WP4 ใน `MarketingGrowthPanel` (Admin Marketing → measurement) — **ห้ามแตะ WP3/WP5** (โค้มเดิมคงไว้ทั้งหมด)
- **ใหม่ `src/lib/videoPromo.ts`** (pure, I/O-free): `buildVideoPrompt` (ประกอบ prompt จากแบรนด์+เมนู คง prompt ที่พิมพ์เองไว้ท้ายสุด) · `buildOverlaySpec` (9:16 spec: brand + menuFrames, cap `MAX_OVERLAY_MENUS=6`) · `describeOverlay` · `defaultVideoPromoBrand` (ค่าเริ่มต้น `Bite Me Baby`)
- **แก้ `src/lib/bmbAdminApi_marketingGrowth.ts`:** `createVideoJob` รับ `mode`/`reference_image_urls`/`background_video_url`/`overlay` แบบ optional (เรียกเดิม prompt-only ได้ 100%); mode `overlay` = บันทึก spec + prompt เป็น preview-only ไม่ยิง EF; `VideoJobRow` เพิ่มฟิลด์ใหม่แบบ nullable
- **แก้ `src/components/admin/MarketingGrowthPanel.tsx`:** เฉพาะ `<section>` WP4 — (1) เมนูอ้างอิง `getProducts()` เลือกเมนูหลัก+เสริม (<=5) + thumbnail จริง (2) อัปโหลดวิดีโอ `uploadMediaAsset(file,'video')` + preview/ชื่อ/ขนาด/ลบ (3) ข้อความแบรนด์/Overlay (ชื่อแบรนด์/ข้อความหลัก/เวลาเปิด-ปิด/ช่องทาง) (4) 2 โหมดผลลัพธ์ (a) model (b) overlay + พรีวิว 9:16 + safe fallback; คงช่อง `prompt วิดีโอ` เดิม + ปุ่มสร้าง prompt อัตโนมัติ; WP3/WP5 sections คงเดิมทุกตัวอักษร
- **แก้ `supabase/functions/video-gen/index.ts`:** อ่านคอลัมน์ใหม่ (`reference_image_urls`/`background_video_url`/`overlay`/`mode`) แบบ additive — ถ้าไม่มี (legacy) = พฤติกรรมเดิม; compose user content กับ reference context เมื่อมี
- **ใหม่ `supabase/migrations/252_marketing_video_jobs_wp4_refs.sql`:** `ADD COLUMN IF NOT EXISTS` mode(default 'model')/reference_image_urls/background_video_url/overlay + CHECK `mode IN ('model','overlay')` (idempotent) — **APPLIED PROD (Owner 2026-12-04) · ledger Remote 252 present**
- **R216fix (e2e จริงเจอ 2 บั๊ก — แก้แล้ว + deploy แล้ว 2026-12-20):** (1) `buildDeliveryFooterLink` เดิมใส่ token ดิบใน `?s=` แต่เว็บถอด `?s=` ด้วย `decodeSocialContextParam` (b64url JSON `{v:1,src,t,h}`) → ลิงก์จากบอต token ไม่เข้า handoff = ยิง confirm ไม่ได้ → เข้ารหัสเป็นรูปแบบเดียวกัน (h=token, t=บรรทัดบริบทปลอดภัยไม่มี URL) (2) Layout จับ `?s=` เฉพาะกิ่ง `?cart=` → ลิงก์เช็กระยะแบบไม่มี cart token หลุด → เพิ่ม `saveSocialHandoffContext` (ids ว่างได้เฉพาะทางนี้) + strip `?s=` ทันที · พร้อมแก้ fee หน้าเว็บ anonymous: `deliveryFeeApi` fallback ไป scalar `compute_delivery_fee` (GRANT anon) เมื่อ `compute_delivery_fee_rpc` ERR_NOT_AUTHENTICATED → หน้า /check-delivery โชว์ "จากโซนร้าน" ค่าเดียวกับตอนสั่งจริง
- **ทดสอบจริงบน production (2026-12-20):** confirm EF IN-AREA 0.84 กม. → HTTP 200 `ok:true` fee=8฿ `fee_state=server` free_shipping {enforced:true, threshold:199} · MID/FAR → สรุปภาษาลูกค้า "อยู่นอกพื้นที่บริการจัดส่ง...รับที่ร้านได้" · fake token → `token_not_found` สรุปยังโชว์หน้า ไม่ส่งแชท (ไม่บล็อกลูกค้า — ตามสัญญา) · BAD-COORDS → 400 · worker ไม่มี AUTOMATION_TOKEN → 401 (auth boundary คงเดิม) · e2e Playwright บน preview build: GPS/ปักหมุด/fee server authority/ส่งฟรี 199 จาก config/ยืนยัน→locationStore provenance manual/CTA /menu/token ?s= จับ→handoff→strip→confirm 1 ครั้ง = **14/14 ผ่าน**
- **เทส:** ใหม่ `src/__tests__/videoPromo.test.ts` (7) · อัปเดต `src/__tests__/marketingGrowth.test.ts` (อ้าง migration252 + video worker อ่านคอลัมน์ใหม่ + WP4 panel testids + คง WP3/WP5)
- **gates 4/4:** tsc 0 · lint OK (brandNameGuard 724, languageSanity 2269) · vitest 295 files/3,329 tests · build PWA v1.3.0
- **รอเชื่อมต่อ API/Backend จริง:** mode (b) ยังไม่มี encoder/endpoint จริง (client preview + safe fallback) · upload ผ่าน `media_assets` RLS เดิม · **EF `video-gen` REDEPLOYED 2026-12-04 (อ่านคอลัมน์ใหม่)**
- **ทดสอบถัดไป (Owner ไลฟ์):** `/admin/marketing` → measurement → WP4 → เลือกเมนู+อัปโหลดวิดีโอ+กรอกแบรนด์ → auto prompt → ทดสอบโหมด (a) model (ต้องมี `BMB_openrouter_api_key`) และ (b) overlay (พรีวิว 9:16 + คิว preview-only)


## AM-REC-P1 — 2026-12-04 — Recovery Phase 1 (schema + Meta Ads path)
- **สถานะ:** IMPLEMENTED · TESTED_LOCAL · **MIGRATION 251 PROPOSED NOT APPLIED** · WP1–WP5 NOT COMPLETE
- **Phase 0:** reproduced P0-1/P0-2/P0-3/P0-4 and WP gaps in `docs/RECOVERY_VERIFICATION_MATRIX_2026-12-04.md`
- **P0-1/P0-2:** `marketing-manager-worker` now reads real `marketing_posts`/`content_approvals` columns and calls additive `marketing_create_system_draft_v2` (migration `251`) which writes `pending` approval + `pending_approval` post using real schema
- **P0-3:** `createAdDraft` now invokes `meta-ads-worker` instead of browser calling service-role-only `marketing_create_ad_draft`
- **P0-4:** tenant isolation remains BLOCKED for Phase 2
- **Gates:** tsc 0 · lint OK · vitest **294/3,319** · build OK (PWA v1.3.0)
- **Not done:** migration 251 not applied; no production deploy; no live worker/RPC test

---

## AM-UI-02 — 2026-12-03 — Marketing inner tabs + Content Pillars fix
- **สถานะ:** DONE · READY_FOR_TEST · CLIENT-ONLY
- **การเปลี่ยนแปลง:** แท็บ `การตลาด & โปรโมชั่น` แบ่งเป็น 5 inner tabs: สินค้าขายดี / เมนูทั้งหมด / แผนการตลาด / โต & วัดผล / สร้างภาพ
- **Content Pillars:** `listContentPillars` ถูก scope ตาม tenant, กันการเพิ่ม key ซ้ำ, คำนวณ % จาก Pillar ที่เปิดใช้งานเท่านั้น, ทุกบรรทัดแสดงเครื่องหมาย %
- **Gates:** tsc 0 · lint OK · vitest 293/3,314 · build OK
- **Migration/EF:** ไม่จำเป็น (client-only)

---

## AM-UI — 2026-12-03 — AdminMarketing tab consolidation
- **สถานะ:** DONE · READY_FOR_TEST
- **การเปลี่ยนแปลง:** ยุบแท็บ `การตลาด AI` + `วางแผน & สร้าง` เป็นแท็บเดียว `📣 การตลาด & โปรโมชั่น` เหลือ 4 แท็บ: ภาพรวม → การตลาด & โปรโมชั่น → อนุมัติ & ตั้งเวลา → รายงาน & ตั้งค่า
- **ความเข้ากันได้:** เก่า `?tab=foundation|growth|planner|studio|marketing_ai|planning_creation|approval|schedule|rules|analytics|floating_ad` ยัง map ไปแท็บใหม่อัตโนมัติ
- **Gates:** tsc 0 · lint OK · vitest 293/3,314 · build OK

---

## AM-WP3–WP5 — 2026-12-03 — Marketing Growth (production)
- **สถานะ:** DEPLOYED · MIGRATION 250 APPLIED · **READY_FOR_TEST** · Admin ไม่ต้องทำอะไรเพิ่มเพื่อทดสอบ core flow
- **คู่มือ:** `docs/BMB_MARKETING_MANUAL_TH.md`
- **WP3:** UTM links/events + first-party collector + CAPI flush (`marketing-measurement-worker`)
- **WP4:** video job queue + model chain `bytedance/seedance-2.5-flash` → `minimax/hailuo-3` (`video-gen`)
- **WP5:** Meta Ads draft-only + owner approval + budget cap (`meta-ads-worker`, `marketing_create_ad_draft`)
- **Gates:** tsc 0 · lint OK · vitest 293/3,314 · build OK (PWA v1.3.0)
- **หมายเหตุ:** ไม่มี staging · ไม่มี auto-publish/ใช้เงิน · fixture ใหม่ผ่าน `MarketingGrowthPanel`

---

## AM-WP2 — 2026-12-03 — AI Marketing Manager MVP (plan + fact-check + pending drafts)

- **ที่มา (Owner):** AI Marketing Manager Roadmap (`.kilo/plans/20261203-0900-ai-marketing-manager-roadmap.md`)
- **Code:**
  - `supabase/functions/_shared/aiPolicy.ts` — `marketing_manager_plan` worker-only task
  - `supabase/functions/_shared/marketingManagerPrompt.ts` — structured JSON prompt
  - `supabase/functions/ai-proxy/index.ts` — manager branch
  - `supabase/functions/marketing-manager-worker/index.ts` — read real DB → OpenRouter → fact check → pending draft
  - `src/lib/marketingFactCheck.ts` — pure fact checker
  - `supabase/migrations/249_marketing_manager_draft_rpc.sql` — `marketing_create_system_draft` (pending only)
  - `automation-worker` + `cron-tick` + `config.toml` — job wiring, no new scheduler
  - `MarketingFoundationPanel` — pending/approved/gap counters
  - `e2e/contracts_249_marketing_manager.sql` + CI step
  - `src/__tests__/marketingManager.test.ts` (7 tests)
- **ตรวจ:** tsc 0 · lint OK · vitest **292/3,306** · build OK (PWA v1.3.0)
- **สถานะ:** CODE_CLOSED + GATES PASS · **MIGRATIONS 247/248/249 APPLIED + REMOTE VERIFIED** · **EFs DEPLOYED** (`marketing-manager-worker` v1, `ai-proxy` v90, `automation-worker` v82, `cron-tick` v14) · **LIVE_TEST_PENDING (Owner)** — apply 249, deploy EF, run manager job, review pending drafts
- **หมายเหตุ:** AI ไม่ publish; ใช้ `BMB_openrouter_api_key` → `BMB_OPENROUTER_API_KEY` fallback; ไม่มี secret ใน log

## AM-WP1 — 2026-12-03 — Marketing Foundation (pillars/campaigns/media AI metadata)

- **ที่มา (Owner):** AI Marketing Manager Roadmap (`.kilo/plans/20261203-0900-ai-marketing-manager-roadmap.md`)
- **WP0:** สร้าง `docs/EXISTING_SYSTEM_VERIFICATION_WP0.md` — reuse approval/scheduler/publisher/media/AI เดิม; ระบุ secret names เท่านั้น; Meta/production ยัง NOT VERIFIED
- **WP1 code:**
  - `supabase/migrations/247_marketing_foundation.sql` — `marketing_content_pillars`, `marketing_campaigns`, `marketing_campaign_pillars`, RLS tenant/brand, seed 7 pillars
  - `supabase/migrations/248_media_ai_metadata.sql` — `media_assets` เพิ่ม content_pillar_id/asset_type/rights_status/usage_status/related_product_ids/tags
  - `src/lib/bmbAdminApi_marketingFoundation.ts` — CRUD pillars/campaigns/media metadata
  - `src/components/admin/MarketingFoundationPanel.tsx` — ใช้ใน AdminMarketing tab `foundation`
  - `src/components/admin/MediaAiMetadataPanel.tsx` — ใช้ใน AdminMedia
  - `e2e/contracts_247_248_marketing_foundation.sql` + CI step
  - `src/__tests__/marketingFoundation.test.ts` (5 tests)
- **ตรวจ:** tsc 0 · lint OK · vitest **291/3,299** · build OK (PWA v1.3.0)
- **สถานะ:** CODE_CLOSED + GATES PASS · **MIGRATION_PENDING (247/248)** · LIVE_TEST_PENDING (Owner: apply migrations แล้วทดสอบ tab `foundation` + Media metadata)
- **หมายเหตุ:** ไม่มี production write; migration ยังไม่ apply

## R169 — 2026-12-02 — Food Theater: picks ดึงชื่อ/รูป/ปฎิทินจากข้อมูลปัจจุบัน ไม่ใช้ snapshot เก่า (ไม่ฮาร์โค้ด)

- **ที่มา (Owner):** อัพเดทใหม่แล้วชื่อผิด และรายการที่ตั้งขายในปฏิทินแล้วแต่ในเธียเตอร์กลายเป็นยังไม่ได้ตั้งลงปฏิทิน ต้อง picks จากข้อมูลปัจจุบันรูปแบบปัจจุบันห้ามฮาร์ดโค้ด
- **ต้นเหตุ (จากโค้ดจริง):** `FoodTheater.tsx` picks mapping ใช้ `item.title`/`item.image_url` จาก `admin_portfolio_items` ซึ่งเป็น snapshot ตอนสร้าง portfolio item — แอดมินเปลี่ยนชื่อสินค้าใน catalog ทีหลัง portfolio ยังใช้ชื่อเก่า · `scheduledDate` fallback เป็น `schedule[p.id]` ที่ `p.id` เป็น portfolio item ID ซึ่งไม่มีทางอยู่ใน schedule map (key = product_id)
- **แก้:** `src/components/theater/FoodTheater.tsx`
  - **A (ชื่อจริง):** `name: item.title` → `name: real?.name ?? item.title` — ใช้ชื่อสินค้าจริงจาก catalog เป็นหลัก, fallback เป็น portfolio title เฉพาะเมื่อไม่มี product ผูก
  - **B (รูปจริง):** `image_url: item.image_url` → `image_url: real?.image_url ?? item.image_url`
  - **C (ปฏิทินจริง):** `schedule[p._realProduct ? p._realProduct.id : p.id]` → `schedule[p._realProduct?.id ?? p._theaterItem?.product_id ?? '']` — ใช้ product_id จาก theater item เมื่อ _realProduct ไม่มี (ตัด portfolio ID ที่ไม่เคยอยู่ใน map)
- **Regression:** อัปเดต `r128TheaterModeBadges.test.ts` source-contract ให้ตรงกับ pattern ใหม่ · theaterStage(14) + theaterMenuControl(4) + theaterReasons(8) + theaterDailyCopy(15) + r131TheaterScheduleGate(9) + r128TheaterModeBadges(7) + productSchedule(9) = **66 ผ่าน** · `tsc` 0 error
- **ตรวจ:** tsc 0 · vitest 66/66 ผ่าน · client-only
- **สถานะ:** CODE_CLOSED + GATES PASS · พร้อม deploy ไลฟ์ (CF Pages auto-deploy หลัง push)

## R150 — 2026-12-02 — Cross-Tab Sync + Schedule Cache Invalidation (ไม่ฮาร์ดโค้ด · อ่าน DB จริง)

- **ที่มา (Owner):** แอดมินอัพเดทเมนู/schedule/theater แล้วลูกค้าไม่เห็นทันที (ต้องสลับ tab หรือรอ 60 วินาที) — ต้อง sync ระหว่าง admin tab กับ customer tab ทันที + ล้าง schedule cache หลัง publish
- **ต้นเหตุ (จากโค้ดจริง):**
  - `productSchedule.ts` มี cache 60 วินาที (`CACHE_TTL_MS = 60_000`) แต่ `publishMenuSchedule()` ไม่เรียก `resetProductScheduleCache()` → ลูกค้าเห็นวันจัดส่งผิด 60 วินาทีหลังแอดมิน publish
  - `HomePage.tsx` + `FoodTheater.tsx` ใช้ `visibilitychange` handler (สลับ tab ถึงจะ refetch) — แต่ถ้าแอดมินกับลูกค้าอยู่ที่ tab ต่างกัน ลูกค้าจะไม่เห็นการเปลี่ยนแปลงจนกว่าจะสลับกลับ
- **แก้:**
  - **A (ใหม่ `src/lib/reloadChannel.ts`):** `ReloadChannel` class — wrapper สำหรับ `BroadcastChannel` API (cross-tab communication) — ใช้ `window.BroadcastChannel` (native API) ไม่ใช้ class name เดิม (ป้องกัน infinite recursion) — handle jsdom test environment (try-catch)
  - **B (schedule cache):** `AdminMenuSchedule.tsx` — หลัง `publishMenuSchedule()` เรียก `resetProductScheduleCache()` → ล้าง 60s cache → ลูกค้าเห็นข้อมูลทันที (0s delay)
  - **C (cross-tab broadcast):** `AdminMenuSchedule.tsx` + `AdminProducts.tsx` + `TheaterMenuControl.tsx` — หลังทุก operation (create/update/delete/archive/restore/publish/toggle) เรียก `reloadChannel.postMessage({type: 'reload'})` → customer tabs listen → increment `reloadKey` → refetch data
  - **D (customer listener):** `HomePage.tsx` + `FoodTheater.tsx` — เพิ่ม `ReloadChannel` listener → increment `reloadKey` prop → trigger `useEffect` refetch → ดึงข้อมูลล่าสุดจาก DB (products, menu_schedule, admin_portfolio_items)
- **Regression:** vitest **289 files/3,285 tests** ผ่าน (289/3,285) · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0)
- **ตรวจ:** tsc 0 · lint OK · vitest **289/3,285** · build OK (PWA v1.3.0) · client-only (ไม่มี migration)
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED** (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: แอดมินแก้เมนู/schedule/theater → ลูกค้าเห็นทันทีไม่ต้องสลับ tab)
- **Evidence:** `docs/vitest_run_2026-12-02_v2.log` · `docs/tsc_run_2026-12-02_v2.log` · `docs/build_run_2026-12-02.log`

## R174 — 2026-12-02 — Auto-slide ทุก 1 วินาที + หมุนวนตลอด, หยุดเมื่อเลื่อนหลุดเซ็กชั่น (IntersectionObserver)

- **ที่มา (Owner):** "ให้วนอัตโนมัติเลยสไลด์วนอัตโนมัติ 1 วินาทีเท่ากันไปตลอดจนลูกค้าเลื่อนหลุดเซ็กชั่นไป" + "ตอนนี้สไลด์อัตโนมัติแต่ไม่วน" — เลื่อนอัตโนมัติแล้วไม่วน (ค้างที่ไฟล์ 1) ต้องวน = ถึงไฟล์สุดท้ายแล้วกลับไปไฟล์แรกอัตโนมัติ เล่นซ้ำไปเรื่อยๆ
- **สาเหตุ (R174-fix2):** `setInterval` เกิด stale closure — `index` ถูกจับค้างตอนสร้าง interval (effect deps `[autoplayEnabled, picks.length]` ไม่รันใหม่ตอน index เปลี่ยน) → คำนวณ `next` จาก index=0 ค้าง → เลื่อนไป 1 แล้วค้าง ไม่วน
- **แก้ (R174-fix3, atomic 1 ไฟล์):**
  - **`FoodTheater.tsx`:** เพิ่ม `indexRef` + `useEffect(() => indexRef.current = index, [index])` → interval อ่าน `indexRef.current` ล่าสุดทุกครั้ง → คำนวณ `next` ถูกต้อง → ถึงไฟล์สุดท้าย wrap กลับไฟล์แรก (วน) เล่นซ้ำไปเรื่อยๆ ทุก 1 วินาที; manual = `resetAutoplayTimer()` รีเซ็ตตัวจับเวลา; เลื่อนหลุดเซ็กชั่น (IntersectionObserver) = หยุด
- **Regression:** vitest **290 files/3,294 tests** ผ่าน · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0)
- **ตรวจ:** tsc 0 · lint OK · vitest **290/3,294** · build OK (PWA v1.3.0) · client-only (ไม่มี migration)
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED** (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: carousel เลื่อนอัตโนมัติทุก 1 วินาที + วน (ถึงไฟล์สุดท้ายกลับไฟล์แรก) ตลอด, เลื่อนหลุดเซ็กชั่นแล้วหยุด)
- **Evidence:** `docs/vitest_run_2026-12-02_r174fix3_full.log` · `docs/tsc_run_2026-12-02_r174fix3.log` · `docs/build_run_2026-12-02_r174fix3.log`

## R173 — 2026-12-02 — Unified Media Ingestion Layer + normalizeName + Theater 3-tier + data repair (แก้ระยะยาว ไม่ล่าไฟล์)

- **ที่มา (Owner):** เมนูที่ "ยังไม่ลงปฏิทิน" ไม่ได้อยู่ใน `menu_schedule` เลย เพราะไฟล์/เมนูมาจากหลาย bucket อัพโหลดทีหลัง ไม่จัดไฟล์ถูกหมวด → ระบบเรียกใช้แล้วไม่ตรงหมวดที่ถูกต้อง ต้องรองรับหลายที่มาของไฟล์ให้ขึ้นไปที่เดียวกันถูกหมวดอัตโนมัติ (ปัจจุบันและอนาคต)
- **แก้ (atomic 5 Phase):**
  - **A (ใหม่ `src/lib/normalizeName.ts`):** `normalizeName` / `nameMatchKey` (ลบ zero-width + whitespace + punctuation + lowercase) / `buildNameIndex` / `findByMatchKey` — จับคู่ชื่อข้ามแหล่ง "ยำเนื้อย่าง" == "ยำเนื้อ ย่าง"
  - **B (ใหม่ `src/lib/mediaIngest.ts`):** Unified Ingestion — `ingestFile` / `ingestFromBucket` / `ingestFromUrl` / `canonicalPathFromUrl` — รับไฟล์จากทุก bucket → normalize (compress) → เขียน `bmb-images/<หมวด>/` (products|marketing|ai-generated|uploads) → ลงทะเบียน `media_assets` → คืน canonical URL
  - **C (`FoodTheater.tsx` 3-tier):** tier1 = product_id exact → tier2 = normalized name (item.title เทียบ products) → tier3 = ซ่อนเมนูที่ไม่พบ product (ไม่โชว์ snapshot พัง) + schedule lookup ด้วย `nameMatchKey`
  - **D (migration 246):** ผูก `admin_portfolio_items.product_id` ที่ NULL ด้วย normalized-name match (กัน duplicate) + view `v_theater_orphans` สำหรับแจ้งเมนูที่ยังไม่ผูก
  - **E (test `r173MediaIngest.test.ts`):** normalizeName / buildNameIndex / canonicalPathFromUrl (9 tests)
- **Regression:** vitest **290 files/3,294 tests** ผ่าน (+1 ไฟล์/+9 tests) · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0)
- **ตรวจ:** tsc 0 · lint OK · vitest **290/3,294** · build OK (PWA v1.3.0) · migration 246 **APPLIED** (ledger 246/246/246)
- **สถานะ:** CODE_CLOSED + GATES PASS · **MIGRATION_APPLIED (246)** · DEPLOYED (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: ทุกเมนูที่ product_id ไม่ตรงแต่ชื่อตรง → โชว์วันปฏิทินถูกต้อง + ไฟล์ bucket อื่นจัดเข้าหมวดอัตโนมัติ)
- **Evidence:** `docs/vitest_run_2026-12-02_r173_verify2.log` · `docs/tsc_run_2026-12-02_r173_verify.log` · `docs/build_run_2026-12-02_r173_verify.log`

## R171 — 2026-12-02 — Food Theater: schedule lookup ด้วย name fallback (ไม่ขึ้นกับ product_id ที่ตรงกัน)

- **ที่มา (Owner):** เมนู "ปลา nilนึ่งสมุนไพร" ใน FoodTheater ยังโชว์ "ยังไม่ลงปฏิทิน" ทั้งที่แอดมินตั้งลงปฏิทินแล้ว · ต้นเหตุ `product_id` ใน 3 ตาราง (`products.id`, `admin_portfolio_items.product_id`, `menu_schedule.product_id`) ไม่สอดคล้องกัน → schedule lookup ด้วย product_id ล้มเหลว
- **แก้:** `src/components/theater/FoodTheater.tsx`
  - **A (name-to-schedule map):** เพิ่ม `nameToScheduleMap` useMemo — สร้าง map จาก `schedule` (ProductScheduleMap) + `products` array → map ชื่อเมนู → วันจัดส่ง
  - **B (fallback lookup):** ใน JSX ใช้ `schedule[product_id] || nameToScheduleMap[product.name]` → ถ้า product_id ไม่ตรง ให้ลองหาโดยชื่อเมนูแทน
  - **C (auto-sync):** ไม่ต้องแก้ DB ทุกครั้ง — ถ้า `menu_schedule.product_id` ≠ `products.id` แต่ชื่อเมนูตรงกัน → ยังสามารถหาวันจัดส่งได้ (auto-sync โดยไม่ต้องโค้ดทุกครั้ง)
- **Regression:** vitest **289 files/3,285 tests** ผ่าน · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0)
- **ตรวจ:** tsc 0 · lint OK · vitest **289/3,285** · build OK (PWA v1.3.0) · client-only (ไม่มี migration)
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED** (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: เมนูที่ product_id ไม่ตรงแต่ชื่อตรง → ยังโชว์วันปฏิทินถูกต้อง)
- **Evidence:** `docs/vitest_run_2026-12-02_r171.log` · `docs/tsc_run_2026-12-02_r171.log` · `docs/build_run_2026-12-02_r171.log`

## R172 — 2026-12-02 — Food Theater: name fallback ครอบคลุมทุกเมนู + auto-slide 1 วินาที

- **ที่มา (Owner):** (1) R171 แก้ได้แค่เมนูเดียว เมนูพรีอออเดอร์/เซมเดย์อื่นๆที่ตั้งก็ต้องทำให้เหมือนกัน (2) เพิ่มงานใหม่: เมนูในเธียเตอร์สลับอัตโนมัติทุก 1 วินาทีและหมุนวนด้วย
- **แก้:** `src/components/theater/FoodTheater.tsx`
  - **A (name map ครอบคลุมทุกเมนู):** เปลี่ยน `nameToScheduleMap` จาก build ผ่าน `schedule` entries → build จาก `products` ทั้งหมด (ทุกเมนูที่มี schedule จะถูก map ตามชื่อ) + fallback lookup เพิ่ม `nameToScheduleMap[item.title]` (รองรับ portfolio title ที่ไม่ตรงกับ products.name)
  - **B (auto-slide 1 วินาที):** เปลี่ยน autoplay interval จาก 5000ms → 1000ms (หมุนวนทุก 1 วินาที, loop กลับตัวแรกเมื่อถึงท้าย)
- **Regression:** vitest **289 files/3,285 tests** ผ่าน · `tsc` 0 error · `lint` OK · `build` PASS (PWA v1.3.0)
- **ตรวจ:** tsc 0 · lint OK · vitest **289/3,285** · build OK (PWA v1.3.0) · client-only (ไม่มี migration)
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED** (client-only — CF Pages auto-deploy หลัง push) · LIVE_TEST_PENDING (Owner: ทุกเมนูที่ product_id ไม่ตรงแต่ชื่อตรง → โชว์วันปฏิทินถูกต้อง + เธียเตอร์สลับอัตโนมัติทุก 1 วินาที)
- **Evidence:** `docs/vitest_run_2026-12-02_r172.log` · `docs/tsc_run_2026-12-02_r172.log` · `docs/build_run_2026-12-02_r172.log`

## R168 — 2026-12-01 — Food Theater: ซิ้งรายการเมื่อแอดมินเปลี่ยน + seed วันที่เป็นเวลากรุงเทพ (ไม่ฮาร์ดโค้ด)

- **ที่มา (Owner):** ด฿ในรูป เธียเตอร์เวลาแอดมินตั้งหรือปรับเปลี่ยนข้อมูล ให้ซิ้งอัพเดทตามจริง เสมอปัจจุบันและอนาคตด้วยห้ามฮาร์ดโค้ดโปรแกรมเดียวกันต้อแสดงเกหือนกันสิ่
- **แก้:** `src/components/theater/FoodTheater.tsx`
  - **A (sync without reload):** เพิ่ม `window focus` + `document visibilitychange` handler — เรียก `fetchTheaterItems()` ใหม่ทุกครั้งที่แท็บกลับมาโฟกัส (โปรเจกต์ปิด realtime — freshness ใช้ focus/visibility เหมือน `AdminOrders`/`AdminRounds`/`RiderPwaPage`/`MenuPage`/`HomePage`) ยกเลิก fetch เก่าก่อนเริ่มใหม่กัน race
  - **B (Bangkok date seed):** เปลี่ยน `getDailyTheaterPicks()` จาก `new Date().toISOString().split('T')[0]` (เวลาฝั่งลูกค้า อาจต่างจากกรุงเทพ → seed คนละชุด) เป็น `bangkokTodayISO()` จาก `@/lib/productSchedule` — deterministic ทุก timezone สอดคล้องกับ `menu_schedule`/`productSchedule` ทั่วแอป
  - **C (consistency):** `FoodTheater` + `TheaterMenuControl` อ่านจาก canonical เดียวกัน (`admin_portfolio_items`, `is_theater_carousel && is_active`) → โปรแกรมเดียวกันแสดงเหมือนกันทุกหน้า ไม่มีฮาร์ดโค้ด
- **Regression:** `theaterStage.test.ts` (14) + `theaterMenuControl.test.ts` (4) + `theaterReasons.test.ts` (8) + `theaterDailyCopy.test.ts` (15) + `r131TheaterScheduleGate.test.ts` (9) + `r128TheaterModeBadges.test.ts` (7) + `productSchedule.test.ts` (9) = **66 ผ่าน** · `tsc` 0 error · `vitest` ผ่านทั้งหมด (รันเต็ม suite)
- **ตรวจ:** tsc 0 · lint OK · vitest ผ่านทุกไฟล์ที่เกี่ยวข้อง · build PWA
- **สถานะ:** CODE_CLOSED + GATES PASS · client-only · พร้อม deploy ไลฟ์ (CF Pages auto-deploy หลัง push)

## R167 — 2026-12-01 — LINE login: map provider เป็น custom OIDC key `custom:line` (+ ledger repair 243–245)

- **ที่มา (Owner):** LINE login ได้ 400 `Unsupported provider: Provider line could not be found` — Custom OIDC Provider ชื่อแสดง `line` แต่ key จริงคือ `custom:line`
- **แก้:** `src/lib/socialLogin.ts` — เมื่อ provider เป็น line ส่ง `custom:line` แทน `line` (google/facebook คงเดิม)
- **Regression:** `src/__tests__/socialLogin.test.ts` +2 tests (LINE→`custom:line` + scopes `openid profile email`; google คงเดิม) · 14 ผ่าน
- **Ledger repair (§18.4):** remote ledger เดิม 242 (max 242) แต่ schema 243/244/245 live (`products.brand_id` · `customer_channel_identities.brand_id` · `social_handoff_tokens` + `consume_social_handoff_token`) → `supabase migration repair --status applied 243 244 245` → ledger **245/245**
- **Gates:** tsc 0 · lint OK · vitest 289 files/3,285 tests · build PWA v1.3.0
- **Deploy:** frontend (CF Pages auto-deploy หลัง push) · client-only
- **Live test:** Owner ทดสอบ LINE login บนไลฟ์

---

## R166-P8 — 2026-12-01 — F-B3: PSID Auto-Link ผ่าน opaque handoff token (ไม่ใส่ PSID ดิบใน URL)

- **ที่มา (Owner):** un-defer F-B3 · 3 คำตัดสิน: (1) ไม่อนุมัติ PSID ดิบใน `?s=` → ใช้ opaque token `?h=` (TTL สั้น · single-use · ห้าม log · Referrer-Policy: no-referrer) (2) hook หลัก = สร้างออเดอร์สำเร็จ + fallback = ล็อกอินครั้งแรกหลัง handoff (upsert) (3) คอมเมนต์ FB → map เป็น 'messenger' + is_comment=true (ยืนยัน m179: channel CHECK IN messenger/line ไม่มี comment)
- **1 (migration 245):** `social_handoff_tokens` (token PK · channel · external_id=PSID server-side · is_comment · expires_at · used_at) + RLS deny client + RPC `consume_social_handoff_token(p_token)` (JWT · single-use · TTL · ผูก PSID เข้า channel_identities source='order_link')
- **2 (server encode):** `socialOrderIntake` `CartLinkContext.h` + `encodeContextParam` เขียน `{v:1,src,t,h}` (h=opaque, 8–128, ไม่มี URL)
- **3 (worker):** `social-ai-worker` สร้าง `crypto.randomUUID()` token + insert `social_handoff_tokens` (channel=socialSrc, external_id=ev.sender_id, is_comment, expires 15 นาที) + ส่ง h เฉพาะเมื่อ insert 201
- **4 (web decode):** `socialHandoff` `decodeSocialContextParam` คืน h (fail-closed) + `saveSocialHandoff` เก็บ h + `Layout` ส่ง `socialCtx?.h`
- **5 (client hook):** `notificationManager` `consumeSocialHandoffToken` + `linkSocialHandoffAfterOrder` (อ่าน handoff.h → consume) · hook ใน `createOrderDetailed` (ทั้ง pickup/ปกติ)
- **6 (test):** ใหม่ `f-b3PsidAutolink.test.ts` (10) — token round-trip · migration 245 contract · worker · client hook
- **ตรวจ:** tsc 0 · lint OK · vitest **289 ไฟล์/3,283 ผ่าน** (+1 ไฟล์/+10 tests) · build OK (PWA v1.3.0) · **migration 245 APPLIED (DB ยืนยัน)** · ledger **245/245**
- **สถานะ:** CODE_CLOSED + GATES PASS · **MIGRATION_APPLIED (245)** · **DEPLOYED `social-ai-worker` (112kB) + web build (2026-12-01, exit=0)** · LIVE_TEST_PENDING
- **Evidence:** `docs/PROD_DEPLOYMENT_RECORD_2026-12-01_F-B3.md`

## R166-P7 — 2026-12-01 — F-TEN1: Brand-scoped menu + social tenant scoping + slug robustness

- **ที่มา (Owner):** (1) `?brand=crymebaby` ไม่ตรง slug (brand = `cry-me-baby`, tenant = `crymebaby`) (2) ทุก brand เห็นเมนูของตัวเอง (3) `customer_channel_identities.brand_id` ต้องทำ social scoping ให้ครบ · อนุมัติ `brand_id` nullable (NULL = ร่วมทุก brand) + สร้าง migration 243/244 (apply โดย Owner)
- **1 (slug robustness):** `brandResolver.ts` เพิ่ม `resolveTenantIdBySlug` + fallback 1b ใน `resolveBrand` — ถ้า brand slug ไม่พบ ลองหา tenant slug → default/first active brand (รองรับ `?brand=crymebaby` และอนาคต)
- **2 (migration 243):** `ALTER TABLE products ADD COLUMN IF NOT EXISTS brand_id TEXT` (nullable) + `idx_products_brand_id` + `idx_products_tenant_brand` — NULL = shared (46 เมนูเดิมไม่หาย)
- **3 (migration 244):** `ALTER TABLE customer_channel_identities ADD COLUMN IF NOT EXISTS brand_id TEXT` (nullable) + `idx_cci_brand_id` — RLS เดิม (deny-all + admin read) ไม่ต้องเปลี่ยน
- **4 (helper):** ใหม่ `src/lib/tenantScopedReads.ts` — `resolveActiveBrandId`/`resolveActiveTenantId`/`brandScopeOr`/`scopeByBrand` (generic, ใช้ได้ทั้ง client/server)
- **5 (wire reads):** `getProducts`/`getSameDayProducts`/`getPreorderProducts`/`getFeaturedProducts` (scopeByBrand) · `aiDbContext` (in-memory filter + brand_id in select/cache) · `shopContext` (brandId param + cache key + `or=(brand_id.eq.X,brand_id.is.null)`) · `social-ai-worker`/`social-post-worker` ส่ง brandId
- **6 (social identity):** `resolveOrCreateChannelIdentity` รับ brandId + บันทึก `brand_id` ตอน insert (lookup คงเดิม channel+extUser กันซ้ำ)
- **7 (test):** ใหม่ `contracts_243_244_brand_scoping.test.ts` (9) + `phase7BrandScoping.test.ts` (9) · แก้ `crossAiConsistency.test.ts` regex รองรับ `.ts`
- **ตรวจ:** tsc 0 · lint OK · vitest **288 ไฟล์/3,273 ผ่าน** (+2 ไฟล์/+15 tests) · build OK (PWA v1.3.0) · **migration 243/244 APPLIED (DB ยืนยัน brand_id ครบ 3 ตาราง)** · ledger **244/244**
- **สถานะ:** CODE_CLOSED + GATES PASS · **MIGRATION_APPLIED (243/244)** · **DEPLOYED `social-ai-worker`+`social-post-worker` (2026-12-01, exit=0)** · LIVE_TEST_PENDING (Owner: `?brand=cry-me-baby` + สร้างเมนู Cry Me Baby ตั้ง brand_id แล้วเห็นเฉพาะของตัวเอง)

## R166 — 2026-12-01 — Cross-AI Consistency: upsell_config ครบทุกช่องทาง + single-source pure core

- **ที่มา (Owner):** "ข้อมูลต้องตรงกันทุก AI ที่ตอบลูกค้าทั้งระบบ ... ตั้งแต่โพส ตอบถามในโพส ในข้อความ สรุปออเดอร์ส่งต่อตะกร้า และเว็บ ทำงานต่อเนื่องกัน" · ตรวจ audit พบ divergence เดียว = **upsell_config มีแค่เว็บ (R160) ไม่มี server** (order-window/cart/`?s=`/persona ตรงกันแล้ว) · Owner ยืนยัน inject ทุกช่องทาง
- **A (single-source pure core):** ย้าย pure จาก `src/lib/upsellConfig.ts` → **ใหม่ `supabase/functions/_shared/upsellConfig.ts`** (generic `<T extends UpsellProductLike>` คงชนิด caller: client ได้ `Product[]` คืน, server ได้ชนิดตัวเอง) · `src/lib/upsellConfig.ts` เป็น re-export + คง helper แอดมิน `collectAddonGroups`
- **B (single-source AI context):** ย้าย `buildUpsellContext` → **ใหม่ `_shared/aiUpsellContext.ts`** (generic) · `src/lib/aiUpsellContext.ts` เป็น re-export
- **C (server loader):** **ใหม่ `_shared/upsellServer.ts`** (pure orchestration — รับ `fetchJson` จาก worker) · `loadUpsellContext(fetchJson, cartProductIds)` (cart-based) + `loadUpsellPromoLine(fetchJson)` (config-based สำหรับโพสต์ไม่มีตะกร้า) อ่าน products (มี price) + `business_settings.upsell_config`
- **D (wire server):** `social-ai-worker` inject `loadUpsellContext(..., relevantProductIds)` ต่อท้าย `crossSellPrompt` ใน `draftSystem` (คอมเมนต์ + Messenger) · `social-post-worker` inject `loadUpsellPromoLine` เข้า `userMsg` (โพสต์เจน)
- **E (parity test):** ใหม่ `src/__tests__/crossAiConsistency.test.ts` (13) — order-window parity (client+server) · upsell parity (web+worker+post) · single-source re-export · persona "ครับ" · cart v1/v2 + `?s=` {v:1,src,t} round-trip · ห้าม "Omise"
- **ตรวจ:** tsc 0 · lint OK · vitest **286 ไฟล์/3,256 ผ่าน** (+1 ไฟล์/+13 tests) · build OK (PWA v1.3.0) · ไม่มี migration ใหม่ (ledger คง 242/242) · pure `_shared` typecheck แยก 0
- **สถานะ:** CODE_CLOSED + GATES PASS · **DEPLOYED `social-ai-worker`+`social-post-worker` (2026-12-01, exit=0)** · LIVE_TEST_PENDING (Owner: เทียบ 4 ช่องทาง — เว็บ / คอมเมนต์โพสต์ / Messenger / โพสต์เจน — ข้อมูลเมนู/ราคา/รอบ/upsell ตรงกัน)

## R165 — 2026-12-01 — Fix: /talk-to-bite แนะนำเมนูที่ยังไม่ลงปฏิทินว่า "ขายได้วันนี้" (ผิดประเภท/สั่งไม่ได้)

- **อาการ (Owner live):** `/talk-to-bite` แนะนำสินค้าผิดประเภท + ถาม "สั่งอะไรได้บ้างวันนี้" ยังไปพูดถึงเมนูที่ยังไม่ลงปฏิทิน (ซึ่งสั่งไม่ได้)
- **ต้นเหตุ:** `src/lib/aiDbContext.ts` MENU เดิมลิสสินค้า `is_available` ทั้งหมดภายใต้ "MENU (ขายได้วันนี้)" โดยไม่กรองตามรอบจัดส่ง/ปฏิทิน → เมนูพรีออเดอร์ที่ไม่มีแถว `menu_schedule` (ยังไม่ลงปฏิทิน) โผล่เป็นสั่งได้วันนี้ (server `shopContext.ts` มี `filterCatalogByOrderWindow`/`assessProductWindows` R100 แต่ client ไม่มี)
- **แก้:** นำ `assessProductWindows` (pure จาก `_shared/orderWindow.ts`) เข้า `aiDbContext.ts` แยก MENU เป็น 3 กลุ่มตรง server: **ส่งวันนี้ (Same-Day)** / **พรีออเดอร์ (Pre-Order — ตามวันในปฏิทิน)** / **ผ่านรอบ/วันนี้ไม่มีรอบ (สั่งไม่ได้)** · ถ้าดึงรอบ/ปฏิทินไม่ได้ = ห้ามเคลม "วันนี้" (ZERO-FAKE)
- **ตรวจ:** tsc 0 · lint OK · vitest **285/3,243** (+1 R165) · build OK (PWA v1.3.0) · เทส `aiDbContext.test.ts` เพิ่ม R165 (14)
- **สถานะ:** CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING (Owner: `/talk-to-bite` ถาม "สั่งอะไรได้วันนี้" → ต้องไม่แนะนำเมนูยังไม่ลงปฏิทิน)

## R159–R164 — 2026-12-01 — AI Context Closure (BiteMeBaby context สมบูรณ์ก่อน tenant)

- **ที่มา:** Owner "context ของ BiteMeBaby เองยังไม่สมบูรณ์ตาม 8 จุด (G1-G8) → พ่วงไปถึง tenant isolation" · ปิดทีละไฟล์ atomic
- **R159 (G5):** ใหม่ `supabase/functions/_shared/storeStatusLines.ts` (pure — buildStoreStatusLines/buildMenuCalendarLines ย้ายจาก shopContext.ts) · `src/lib/aiDbContext.ts` เพิ่ม query `delivery_rounds`+`menu_schedule` + inject STORE STATUS (สด) + MENU CALENDAR (cap 3,500→4,500) ให้ข้อมูลเท่า server `shopContext.ts` (ปิดช่องว่าง "context builder สองทาง")
- **R160 (G7):** ใหม่ `src/lib/aiUpsellContext.ts` (pure `buildUpsellContext`) · `TalkToBite.tsx.composeRealContext()` เป็น async อ่าน `getBusinessSettings()[UPSELL_CONFIG_KEY]` → `parseUpsellConfig` → `resolveUpsellProducts` → inject บรรทัด UPSELL (ตัดสินค้าในตะกร้า/ซ้ำออก) — AI เห็น upsell ที่แอดมินตั้ง ไม่ใช่แค่ cross-sell coupon
- **R161 (G8):** `aiService.ts` SYSTEM_PROMPT ลบ "Omise"→"QR PromptPay", ลบ "delivery rounds (morning, midday, evening)"/"5km radius" ให้ดึงจาก context · `shopContext.ts` SHOP_FACTS_TH เป็น fallback + comment ยืนยัน STORE STATUS (สด)=authority
- **R162 (G2 — verified):** social-ai-worker โหลด orderHistory (958-967) + inject draftSystem (1068) + order_cancel/order_modify canonical RPC (1012-1044) — ครบตาม R97 แล้ว ไม่ต้องแก้
- **R163 (G3/G6 — verified):** memory continuity — guest=local aiMemory + sessionStorage handoff (R63 by-design), authenticated=server timeline (fetchSocialTimelineForWeb) + hydrateMemoryFromServer + sessionStorage fallback — ครบตามออกแบบ
- **R164 (G1/G4):** ขยาย `socialAiContinuity.test.ts` ครอบ VOICE_MODE_DIRECTIVE (aiService.ts) — persona "ครับ"/ชื่อ Bite ตรงทุกช่องทาง ห้าม "ค่ะ"
- **ตรวจ:** tsc 0 · lint OK · vitest **285 ไฟล์/3,242 ผ่าน** (+1 ไฟล์ `aiUpsellContext.test.ts`/+10 tests) · build OK (PWA v1.3.0) · ไม่มี migration ใหม่
- **สถานะ:** CODE_CLOSED + GATES PASS · LIVE_TEST_PENDING (Owner) · Phase 7 (tenant F-TEN1) GATED (brand flag OFF + schema `brand_id` unconfirmed)

## R158 — 2026-11-30 — Fix: AdminTenants list ว่างเปล่า (ขาด useEffect) + ยืนยัน migration 242

- **สาเหตุจริง:** `AdminTenants` ไม่มี `useEffect` เรียก `loadAll()` ตอน mount → `loading` ค้าง `true` ตลอด → หน้าจอว่างเปล่า ไม่เคยไปเรียก `tenant_list_admin` เลย (ปัญหาตั้งแต่ R157, ต่างจาก `AdminBrands` ที่แก้ไว้แล้ว)
- **แก้:** ใน `src/pages/admin/AdminTenants.tsx` เพิ่ม `import { useEffect } from 'react'` + `useEffect(() => { void loadAll() }, [])` หลังฟังก์ชัน `loadAll()` · ต่างจาก `listTenantsStrict()`/`LoadErrorBanner` (R158 แล้ว) ที่เอาไว้วินิจฉัย error จริง
- **แยกกับ migration 242:** `tenant_list_admin` ที่ยังไม่ bypass RLS → ต้อง apply `supabase/migrations/242_tenant_rpc_canonical_repair.sql` เพื่อให้ list ขึ้น `crymebaby`, `bmb` + ปุ่มแก้ไข/สลับสถานะ (แก้ ambiguous `id` + role broaden)
- **ตรวจ:** tsc 0 · lint OK · vitest **284/3,232 ผ่าน** · build OK
- **สถานะ:** CODE_CLOSED + GATES PASS · **MIGRATION 242 APPLIED PROD ✅** · **LIVE TEST R158 PASSED ✅** (list ขึ้น `crymebaby`, `bmb` · แก้ไข/สลับสถานะได้) · **Cry Me Baby PUBLISHED ✅** · **PENDING Owner:** รัน `scripts/create_tenant_owner.sql` (สร้าง Auth user selfprint.pwa@gmail.com → รัน DO block) + ตั้ง `VITE_FEATURE_BRAND_ROUTING=true` ในโฮสติ้ง + ทดสอบ `?brand=crymebaby`

## R157 — 2026-11-30 — Tenant UX (stay on BMB) + default brand + crymebaby owner + brand flag

- **เป้าหมาย (Owner):** สร้าง tenant แล้วอยู่ BMB + default brand อัตโนมัติ (unpublished) + บัญชีเจ้าของ crymebaby + เปิด brand routing
- **แก้ไข:** migration 241 (`tenant_create_admin` สร้าง default brand + set default_brand_id, `is_published=false`) · `AdminTenants` ไม่สลับบริบทอัตโนมัติ + ปุ่มกลับ BMB · `TenantSelector` default BMB · `scripts/create_tenant_owner.sql` · `.env` เปิด flag · `tenantContextDefault`(3) + `contracts_241`(5)
- **ตรวจ:** tsc 0 · lint OK · vitest 283/3,226 · build OK · PENDING Owner: apply 241 + รันสคริปต์บัญชี + ตั้ง env flag

## R156 — 2026-11-30 — Fix tenant_create_admin "query has no destination for result data" (migration 240)

- **เป้าหมาย (Owner):** หลัง apply 239 สร้าง tenant ขึ้น `query has no destination for result data`
- **สาเหตุ:** `tenant_create_admin` จบ bare `INSERT ... RETURNING` (ไม่มี destination ใน PL/pgSQL)
- **แก้ไข:** migration 240 `CREATE OR REPLACE` ใช้ `RETURN QUERY INSERT ... RETURNING ...` (คง use_column + สิทธิ์เดิม) + `contracts_240`(5)
- **ตรวจ:** tsc 0 · lint OK · vitest 281/3,218 · build OK · PENDING Owner apply 240

## R155 — 2026-11-30 — Dual Workstream (Storefront UX + BITE foundation) + migration 239

- **เป้าหมาย (Owner):** ปิดงาน Master Plan 2 ด้านที่ปลอดภัยต่อร้านที่เปิดอยู่ (แอดมินรอทดสอบไลฟ์)
- **F-TEN2 (บล็อก):** migration 239 ใหม่ `CREATE OR REPLACE` `tenant_create_admin`(079)+`tenant_self_register`(235) เติม `#variable_conflict use_column` → แก้ runtime `column reference "id" is ambiguous` (ห้ามแก้ 235/079) + `contracts_239`(6)
- **F-PAY:** `CheckoutPage` ซ่อนตัวเลือกบัตรเมื่อ `!isOmiseConfigured()` → เหลือ QR PromptPay เท่านั้น (โค้ดบัตรอยู่ครบ)
- **F-A1:** `/` จาก full-screen AI → หน้าร้าน `HomePage` (Theater inline preview + CTA `/talk-to-bite`) · ลบ lazy import `TalkToBiteHomePage` · อัปเดต `shopRoute.test.ts`
- **F-A3:** คอมโพเนนต์ใหม่ `CategoryBannerNav` (ภาพเมนู `product.image_url` + gradient) บน HomePage + `categoryBannerNav`(2)
- **ตรวจ:** tsc 0 · lint OK · vitest 280/3,213 ผ่าน · build OK · REPLAY ไม่ได้รัน (harness container ไม่ตรง + manifest ไม่มี 239)
- **เลื่อน (ณ R155):** F-TEN1 (tenant scoping — เสี่ยง live) · F-B2 (context parity) · F-B3 (PSID — Owner เลื่อน) → **อัปเดตภายหลัง: F-TEN1 ปิด R166-P7 · F-B2 ปิด R159–R164 · F-B3 ยัง DEFERRED (แผนปิดใน `.kilo/plans/*-f-b3-psid-autolink-plan.md`)**
- **PENDING Owner apply:** 239 + LIVE_TEST สร้าง tenant/Cry Me Baby

## R154 — 2026-11-30 — Add-on Library (Relational, Option A) + Click-to-Toggle UX (มี migration 238)

- **เป้าหมาย (Owner):** เปลี่ยนการ “พิมพ์แอดออนในแต่ละเมนู” ให้เป็น **คลังแอดออนกลางของ tenant** (`addon_groups`/`addons`/`product_addon_groups`) + ให้แอดมินกดชิปผูกแอดออน/อัพเซลเข้าเมนู · `products.addons` (JSON) ยังเป็น snapshot ราคาจริงตอนขาย (237) → ไม่กระทบราคา/ออเดอร์
- **การตัดสินใจ:** authoring = relational library · runtime pricing = `products.addons` (write-through ผ่าน compose เท่านั้น) · schema ขยายใน migration 238 ใหม่ (ห้ามแตะ 067/070/071/158/237) · ทุกแถวมี `tenant_id` (`resolveAdminTenantId`) · เขียน = admin/tenant_admin · import JSON เดิม = idempotent (dedupe ตามชื่อกลุ่มต่อ tenant)
- **Migration 238 (`238_addon_library_relational.sql`):** เพิ่มคอลัมน์ `addon_groups` (type/price/max_selections/promo_price/cost/margin_weight/cross_sell/max_len) · `addons` (promo_price/cost/margin_weight) · `product_addon_groups` (sort_order/is_active) · backfill tenant_id + SET NOT NULL · index 2 ตัว · idempotent (IF NOT EXISTS) · **APPLIED บน fresh replay 001→238 ALL GREEN** · **APPLIED (Owner 2026-11-30) · backup daily-backup #48 OK**
- **โค้ดใหม่:** `src/lib/addonCompose.ts` (`composeProductAddons` pure — mapping library→JSON) · `src/lib/bmbAdminApi_addonLibrary.ts` (list/create/update/softDelete group·option·link + `recomposeProductAddons` + `importAddonsFromProducts` idempotent ใช้ tenant+audit) · `src/components/admin/ProductAddonChips.tsx` (ชิปการ์ดเมนู) · types เพิ่ม `AddonGroup`/`AddonOption`/`ProductAddonLink`
- **แก้:** `AddonUpsellManager.tsx` โซน A = คลัง+ชิปผูกเมนู+ปุ่มนำเข้า (คง testid เดิมครบ, โซน B คงเดิม) · `AdminProducts.tsx` ถอด inline `AddonsEditor` ออกจากฟอร์มเมนู (เหลือ summary อ่านอย่างเดียว) + การ์ดใส่ `ProductAddonChips` · create/update เมนูไม่พก addons จาก JSON อีก (คลังเป็นเจ้าของ)
- **ไฟล์:** ใหม่ 4 (`238_addon_library_relational.sql` · `addonCompose.ts` · `bmbAdminApi_addonLibrary.ts` · `ProductAddonChips.tsx`) + แก้ `types/index.ts` · `AddonUpsellManager.tsx` · `AdminProducts.tsx` + เทสใหม่ `r154AddonCompose.test.ts` (9) · `r154AddonLibrary.test.ts` (7)
- **ประตู (gates 4/4):** tsc 0 · lint OK (brandNameGuard 682 · languageSanity 2,204) · vitest **278 ไฟล์/3,205 tests** 0 fail · build 0 (PWA v1.3.0) · **fresh replay 001→238 ALL GREEN** (migrations=238 + phase1/phase2/wp2/wp4/wp6/wp7wp8/ocr233 contracts PASS) · คอลัมน์ใหม่ 13 ตัวยืนยันใน replay DB
- **Deploy:** migration 238 = **APPLIED (Owner 2026-11-30)** · backup daily-backup #48 OK · client-only (ไม่ deploy EF)
- **สถานะ:** CODE_CLOSED + GATES PASS · **MIGRATION_PENDING (238)** · **LIVE_TEST_PENDING (Owner):** `/admin/products` การ์ด “➕ จิ้มแอดออน” ผูก/ถอดได้ · แท็บ “➕ แอดออน & อัพเซล” → คลัง สร้าง/แก้/ทำซ้ำ/ลบ + นำเข้าจาก products.addons · ราคาหน้าร้านตรงกับ 237 snapshot · kitchen/inventory อ่านอย่างเดียว

## R153 — 2026-11-30 — Landing dropdown: เปิดขึ้นบนแทนลงล่าง + scroll ไม่โดนตัด (debug follow-up, client-only)

- **เป้าหมาย (Owner 2026-11-30):** dropdown "หรือ ทางลัดสำหรับคนขี้เกียจพิมพ์" ยังเลื่อนไม่ได้/เห็นไม่หมด — เปิดลงล่างแล้วถูกต้นเหตุ `overflow-hidden` (บรรทัด 1385) ตัด panel ที่ล้นขอบล่าง
- **แก้ไข (`src/components/ai/TalkToBite.tsx` — 1 ไฟล์):** แผง dropdown เปิด **ขึ้นบน** (`top-full mt-2` → `bottom-full mb-2`) และจำกัดความสูง `max-h-[55vh]` + `overflow-y-auto` (เดิม `max-h-[85vh]` สูงเกิน + เปิดลงล่าง) — อยู่ภายในจอ แล้วหลายรายการกวาด scroll ได้
- **ห้ามแตะ:** `.mascot-badge--lg` (index.css) · `MascotBadge.tsx` · migration · `supabase/functions/*`
- **แก้ไข:** `src/components/ai/TalkToBite.tsx` (1 ไฟล์)
- **ผล (gates 4/4):** tsc 0 · lint OK (677 ไฟล์) · vitest **276 ไฟล์/3,188 tests** 0 fail · build 0 · ledger 237/237 Local=Remote ไม่มี drift
- **Deploy:** ไม่มี (client-only)
- **สถานะ:** CODE_CLOSED + GATES PASS · **LIVE_TEST_PENDING (Owner):** เปิด dropdown บนมือถือ/เดสก์ท็อปแล้วเห็นครบทุกรายการ เลื่อนได้ ไม่ถูกตัดขอบล่าง

## R152 — 2026-11-30 — Landing: ลบปุ่มดูเมนูทั้งหมดซ้ำ + ดรอปดาวน์เลื่อนได้ + เข้าสู่ระบบ/ร้านตามสถานะ (client-only)

- **เป้าหมาย (Owner 2026-11-30):** หน้าแลนดิ้งแรก `/` — (1) ซ่อน/ลบปุ่ม "ดูเมนูทั้งหมด" ส่วนล่าง (ซ้ำกับ "เมนูทั้งหมด" ใน dropdown) คง "เข้าสู่ร้าน →" เป็นปุ่มหลัก (2) dropdown เลื่อนไม่ได้บนเดสก์ท็อป (3) ลูกค้าไม่เคยล็อกอิน = แสดงทั้งเข้าสู่ระบบ+เข้าสู่ร้าน · เคยล็อกอินแล้ว = แสดงแค่เข้าสู่ร้าน · ปุ่มไรเดอร์แสดงเหมือนเดิม
- **แก้ไข (`src/components/ai/TalkToBite.tsx` — 1 ไฟล์):**
  - ลบบล็อก `<div className="relative inline-block">` (มาสคอตชี้ + ปุ่ม `home-menu-cta` 🍽️ ดูเมนูทั้งหมด) ออกจากส่วนล่าง · คงปุ่ม `ttb-enter-store` (🛍️ เข้าสู่ร้าน →) เป็นปุ่มหลักตามเดิม
  - แผง dropdown เพิ่ม `max-h-[85vh] overflow-y-auto` (เดิมไม่จำกัดความสูง → เดสก์ท็อปเลื่อนไม่ได้)
  - เข้าสู่ระบบ/เข้าสู่ร้าน/ไรเดอร์: โค้ดเดิม `!customer` + `riderIdentity.driver` ถูกอยู่แล้ว ไม่ต้องแก้ (ไม่เคยล็อกอิน=แสดงทั้งคู่ · ล็อกอินแล้ว=เหลือเข้าสู่ร้าน · ไรเดอร์เหมือนเดิม)
- **อัปเดตเทสควบคุม:** `src/__tests__/r67Contracts.test.ts` ลบบล็อก `it` ที่ยืนยัน `home-menu-cta` (ปุ่มถูกลบตาม requirement ใหม่ — ไม่ใช่ลดทอนเทสเพื่อให้ผ่าน) · `talkSrc` ยังถูกใช้ในเทสอื่น
- **ห้ามแตะ:** `.mascot-badge--lg` (index.css) · `MascotBadge.tsx` · migration · `supabase/functions/*` · conversation view
- **แก้ไข:** `src/components/ai/TalkToBite.tsx` · `src/__tests__/r67Contracts.test.ts` (2 ไฟล์)
- **ผล (gates 4/4):** tsc 0 · lint OK (674 ไฟล์ · languageSanity 2,195) · vitest **275 ไฟล์/3,173 tests** 0 fail · build 0 · ledger 237/237 (001–237) Local=Remote ไม่มี drift
- **Deploy:** ไม่มี (client-only)
- **สถานะ:** CODE_CLOSED + GATES PASS · **LIVE_TEST_PENDING (Owner):** `/` ไม่มีปุ่มดูเมนูทั้งหมดส่วนล่าง (เหลือเข้าสู่ร้าน→) · dropdown เลื่อนได้บนเดสก์ท็อป · ไม่เคยล็อกอิน=เข้าสู่ระบบ+เข้าสู่ร้าน · ล็อกอินแล้ว=เข้าสู่ร้านอย่างเดียว · ไรเดอร์เหมือนเดิม

## R153 — 2026-11-30 — คำว่า “แอดออน” ทั้งระบบ + ไอคอน ➕ (ไม่ใช้ 🧁) + ปุ่มคืนค่าเริ่มต้น (ตัดฮาร์ดโค้ด)

- **เป้าหมาย (Owner 2026-11-30):** ใช้คำว่า “แอดออน” แทน “ท็อปปิ้ง” ทั้งหมด (สับสน) · เอาอีโมจิเค้ก 🧁 ออก ใช้ไอคอนที่ไม่จำกัดขนมหวาน · งานห้ามมีฮาร์ดโค้ด · อธิบายวิธีแก้รายการที่โค้ดเคยทำไว้ก่อน (ตอบ: แก้ได้ที่โซน A ทั้งหมด เพราะข้อมูลอยู่ `products.addons`)
- **ที่มาของข้อมูลเดิม:** `016_addons_and_banner.sql` seed แอดออนใน `products.addons` (4 เมนู) + รายการที่แอดมินเคยกรอกในฟอร์มเดิม = ข้อมูลใน DB ไม่ใช่โค้ด → แก้/ลบ/เพิ่มได้ในแท็บโดยไม่รัน SQL; ตาราง `addon_groups/addons/product_addon_groups` (m067) เป็นโครงสร้างเก่าที่ UI ไม่ใช้
- **A (คำ):** “ท็อปปิ้ง” → “แอดออน” ทั้ง src (UI + คอมเมนต์ + เทส) · “toppings” ในป้าย/คอมเมนต์ → “แอดออน/add-ons” · คงคีย์ข้อมูลใน DB/JSON (`addons`, `customizations.topping`) ไว้เป็นชื่อทางเทคนิค
- **B (ไอคอน):** 🧁 → **➕** 9 แห่ง (แท็บ MenuHub, หัวข้อโซน A, หัวข้อ AddonsEditor, ป้ายการ์ดเมนู, คอมเมนต์, เทส) · ป้ายแท็บ “➕ แอดออน & อัพเซล”
- **C (ตัดฮาร์ดโค้ด):** เพิ่มปุ่ม **“↺ คืนค่าเริ่มต้น”** โซนอัพเซล (`data-testid="upsell-reset"`) อ่านค่าจาก `parseUpsellConfig(null)` ใน lib เท่านั้น (ไม่มีค่าตายตัวใน UI) · ค่าหัวข้อ/โหมด/รายการทั้งหมดมาจาก `business_settings.upsell_config`
- **ไฟล์:** แก้ `AdminHubs.tsx` · `AddonUpsellManager.tsx` · `AddonsEditor.tsx` · `AdminProducts.tsx` · `OrderBuilderModal.tsx` · `AddonCrossSellStrip.tsx` · `HomePage.tsx` · `MenuPage.tsx` · `AddonMarginPolicyCard.tsx` · `CheckoutPage.tsx` · `OrderTrackPage.tsx` · `cartPersistence.ts` · `upsellConfig.ts` · `kitchenQueueView.ts` · `stickerForm.ts` · `orderEntry.ts` · `bmbAdminApi_orders.ts` · `addonDisplay.ts` · `types/index.ts` · เทส `r152AddonUpsellTab.test.ts` (เพิ่ม 1 เทส) + `r151AddonClosure.test.ts`
- **ประตู (gates 4/4):** tsc 0 · lint OK (677 ไฟล์ · languageSanity 2,198) · vitest **276 ไฟล์/3,189 tests** 0 fail · build 0 (PWA v1.3.0) · **ไม่มี migration ใหม่** · ledger ยืนยัน 237/237
- **สถานะ:** CODE_CLOSED + GATES PASS · APPLIED PROD (client-only) · **LIVE_TEST_PENDING (Owner):** เปิดแท็บ “➕ แอดออน & อัพเซล” เห็นคำเป็น “แอดออน” ทั้งหมด/ไอคอน ➕ · กด “คืนค่าเริ่มต้น” แล้วบันทึก · การ์ดเมนูป้าย “+N แอดออน”

---

## R152 — 2026-11-30 — แท็บ "🧁 แอดออน & อัพเซล" รวมจัดการ + อัพเซลที่แอดมินคุมได้ + deep-link ลิงก์จริง

- **เป้าหมาย (Owner 2026-11-30):** ทางเข้าปรับแอดออน/อัพเซลต้องง่ายกว่าเดิม (ไม่ต้องขุดในฟอร์มเมนูทีละอัน) · แอดมินเปลี่ยนหัวข้อ/เพิ่ม-แก้-ลบรายการได้เอง · ลิงก์ต้องใช้งานได้จริงทั้งสินค้าปัจจุบันและสินค้าที่จะเพิ่มในอนาคต · ปรับจากของเดิม ห้ามสร้างใหม่
- **ต้นเหตุ:** add-on ฝังในฟอร์มเมนู (ลึก 4-5 คลิก) · “อัพเซล” ไม่มีที่เก็บ/ไม่มี UI (คำนวณสดด้วย `pickRecommendations`) · cross-sell ผูกกับสวิตช์ต่อ addon เท่านั้น · kitchen/inventory เห็น nav แต่ RLS เขียนไม่ได้
- **A (แท็บเดียว):** `AdminHubs` MenuHub เพิ่มแท็บ `addons` ป้าย “🧁 แอดออน & อัพเซล” (ใช้ HubShell เดิม อ่าน `?tab=` เดิม)
- **B (โซนแอดออน):** `AddonUpsellManager` เลือกเมนู → `AddonsEditor` เดิม + `AddonMarginPolicyCard` เดิมย้ายมาไว้ที่เดียว + บันทึกผ่าน `updateProduct({addons})` + audit + deep-link `ไปที่การ์ดเมนู`
- **C (โซนอัพเซล):** ใช้แพตเทิร์น `HomePopularManager` เดิม — `business_settings.upsell_config` (enabled/mode auto|manual/title/maxItems/productIds/disabledIds/perProduct/crossSellAddonIds) + ผูกเมนูหลักเป็นรายคู่ + allowlist cross-sell
- **D (ฝั่งลูกค้า):** `OrderBuilderModal` อ่าน config ทุกครั้งที่เปิด (หัวข้อ + รายการผ่าน `resolveUpsellProducts`) · `AddonCrossSellStrip` ใช้ `crossSellDecision` (allowlist มาก่อน, ว่าง = สวิตช์เดิม) · `pickRecommendations` รับ cfg เป็น optional (ไม่มี = rule เดิม)
- **E (ลิงก์จริง):** `AdminProducts` อ่าน `?edit=<productId>` เปิดการ์ดเมนูอัตโนมัติ · อ้างด้วย `product.id` จริง + ตัดสินค้า archived/หายแล้วอัตโนมัติ (ไม่มีลิงก์ตาย) · โหมด auto = สินค้าใหม่โผล่เอง
- **F (สิทธิ์/คุณภาพ):** โหมดอ่านอย่างเดียวตาม role (admin/tenant_admin เท่านั้นที่แก้ได้ ตรงกับ RLS m071) · `AddonsEditor` เพิ่ม validation เตือน (ชื่อกลุ่มว่าง/ซ้ำ, ตัวเลือกว่าง/ซ้ำ, max เกินจำนวนตัวเลือก)
- **ไฟล์:** ใหม่ `src/lib/upsellConfig.ts` + `src/components/admin/AddonUpsellManager.tsx` + `src/__tests__/r152AddonUpsellTab.test.ts` (15) · แก้ `AdminHubs.tsx` · `AdminProducts.tsx` · `orderBuilderStore.ts` · `OrderBuilderModal.tsx` · `AddonCrossSellStrip.tsx` · `AddonsEditor.tsx`
- **ประตู (gates 4/4):** tsc 0 · lint OK (677 ไฟล์ · languageSanity 2,198) · vitest **276 ไฟล์/3,188 tests** 0 fail · build 0 (PWA v1.3.0) · **ไม่มี migration ใหม่** (ใช้ `business_settings` เดิม) · ledger ยืนยัน 237/237
- **สถานะ:** CODE_CLOSED + GATES PASS · APPLIED PROD (client-only) · **LIVE_TEST_PENDING (Owner):** เปิด `/admin/products?tab=addons` → เลือกเมนูแก้ท็อปปิ้ง/บันทึก · ตั้งอัพเซล auto/manual + ผูกเมนูหลัก + บันทึก · หน้าร้านเห็นหัวข้อ/รายการตามค่า · ปุ่ม “ไปที่การ์ดเมนู” เปิดเมนูถูก · บัญชี kitchen = อ่านอย่างเดียว

---

## R151 — 2026-11-30 — Add-on / Topping / Upsell closure (ราคาตรงทุกเส้นทาง + ครัว/สติกเกอร์เห็นท็อปปิ้ง + แอดมินตั้งเอง ไม่ฮาร์ดโค้ด)

- **เป้าหมาย (Owner 2026-11-30):** ปิดช่องว่างทุกเส้นทางของ add-on/ท็อปปิ้ง/อัพเซล · ใช้โครงสร้าง/JSON เดิม (products.addons) · แอดมินเพิ่ม/แก้/ลบ/ปิดใช้งาน/ตั้งราคาต่อตัวเลือกได้เองไม่มีฮาร์ดโค้ด · รายละเอียด add-on/upsell พิมพ์ลง ORDER LIST ของสติกเกอร์ตามกติกา 4 บรรทัด (24 ตัว/บรรทัด + ตัด '…')
- **ต้นเหตุที่พบ (หลักฐานโค้ด):** (1) `addonDisplay` ใช้ `addon.price` ไม่ใช้ `promo_price` → ตะกร้า/เช็คเอาท์ไม่ตรงกับ server (m181) (2) ราคาท็อปปิ้งไม่คูณ `quantity` ทำให้ตัวเลขไม่ลงตัว (3) `kitchenQueueView.flattenAddonChoices` วน object → ครัวเห็น `addOns: [object Object]` (4) สติกเกอร์/ใบครัวไม่พิมพ์ชื่อ add-on (5) `AddonCrossSellStrip` ทิ้ง cost/margin_weight → เรียงตามราคาไม่ใช่กำไร + กดชิปแล้วไม่ใส่ตะกร้า (6) `addonGuard` คำนวณแต่ไม่ถูกใช้ + `addonCostTotal=0` ตลอด (7) `main_dish_required` แทบไม่มีผล (8) `cartPersistence` ดรอป addOns หลัง reload (9) server ไม่บังคับ max_selections/ไม่ตรวจ options
- **A (addonDisplay.ts):** ราคาใช้ `effectiveAddonPrice` (promo) + `option_prices` ทับราคากลุ่ม · เพิ่ม `addonOptionPrice`/`addonSelectionsPrice`/`addonLineTotalFor`/`addonId` · `linePrice` = ต่อหน่วย · `lineTotal` = คูณ quantity · คงฟังก์ชันเดิมครบ (backward compatible)
- **B (types):** `ProductAddon` เพิ่ม `option_prices`/`is_active`/`cross_sell`/`max_len` (optional) · ใหม่ `OrderItemCustomizations` · `OrderItem`/`CartItem.customizations` ใช้ type ใหม่
- **C (ตะกร้า/เช็คเอาท์):** `CartPage`/`CheckoutPage` โชว์ราคาบรรทัดจริง (`lineTotal`) · `CheckoutPage` ส่ง `addonCostTotal` จาก `addon.cost` เข้า guard (ปลด dead code)
- **D (ครัว):** `kitchenQueueView` อ่าน snapshot `addOns` (ชื่อ+ตัวเลือก+โน้ต) แทน `[object Object]`
- **E (cross-sell):** เก็บ `cost`/`margin_weight` → เรียงกำไรจริง · กดชิป = เปิด OrderBuilder พร้อมพรีติ๊ก (`preselectAddonId` ใหม่ใน store) · `useEffect` แทน `useMemo` · อ่าน `is_active`/`cross_sell`
- **F (OrderBuilderModal):** ใช้ราคาชุดเดียว (option_prices) · โชว์เฉพาะกลุ่มที่ `is_active` · ไทย + `aria-pressed` ครบทุกชิป · รองรับ preselect · คงข้อความที่มี contract test ล็อกไว้เดิม
- **G (แอดมิน AddonsEditor):** ราคาต่อตัวเลือก (`option_prices`) · toggle `is_active`/`cross_sell` · `max_len` · เพิ่ม/ลบตัวเลือก/กลุ่มได้เอง · `addonDraftsToJson` เก็บเฉพาะค่าที่ต่างจากค่าเริ่มต้น
- **H (พิมพ์/ติดตาม):** `orderEntry` snapshot มี `addonName` · `stickerForm.addonSummaryForPrint` + ORDER LIST พิมพ์ท็อปปิ้งต่อเนื่อง 4 บรรทัดตามกติกาเดิม · `OrderTrackPage` โชว์บรรทัด add-on
- **I (persistence):** `cartPersistence.plainCustomizations` คง `addOns`/`notice`/`addOnTotal` (เดิมดรอป = ท็อปปิ้งหายหลัง reload)
- **J (server):** migration 237 `compute_addons_price` v2 (option_prices · max_selections clamp · whitelist options · is_active · promo) + contract `e2e/contracts_237_addon_pricing.sql` (9 เคส) — **APPLIED PROD (`db push` 2026-11-30) + LEDGER 237/237**
- **ไฟล์:** `addonDisplay.ts` · `types/index.ts` · `cartStore.ts`(ตรวจ ไม่ต้องแก้) · `CartPage.tsx` · `CheckoutPage.tsx` · `kitchenQueueView.ts` · `AddonCrossSellStrip.tsx` · `orderBuilderStore.ts` · `OrderBuilderModal.tsx` · `AddonsEditor.tsx` · `orderEntry.ts` · `OrderTrackPage.tsx` · `stickerForm.ts` · `cartPersistence.ts` · `237_addon_pricing_v2.sql`(ใหม่) · `contracts_237_addon_pricing.sql`(ใหม่) · เทสใหม่ `r151AddonClosure.test.ts` (12)
- **ประตู (gates 4/4):** tsc 0 (build `tsc` ผ่าน) · lint OK (674 ไฟล์ · languageSanity 2,195) · vitest **275 ไฟล์/3,174 tests** 0 fail · build 0 (PWA v1.3.0)
- **สถานะ:** CODE_CLOSED + GATES PASS · **APPLIED PROD + LEDGER 237/237** · **LIVE_TEST_PENDING (Owner):** ตะกร้า/เช็คเอาท์ราคาท็อปปิ้งตรงกับบิล (promo×qty) · ครัวเห็นชื่อท็อปปิ้ง · สติกเกอร์ ORDER LIST มีท็อปปิ้งใน 4 บรรทัด · `/track` เห็นท็อปปิ้ง · cross-sell กดชิปแล้วติ๊กให้ · แอดมินตั้ง option_prices/ปิดกลุ่มได้เอง

---

## R74 — 2026-11-29 — สติกเกอร์: บรรทัดสถานะรอบ + NOTICE 2 บรรทัด + คิวพิมพ์เรียงตัว + สถานะสติกเกอร์ในหน้าสรุป (มี migration 236)

- **เป้าหมาย (Owner 2026-11-29):** ① เพิ่มบรรทัดสถานะรอบจัดส่ง `○ รอบเช้า ○ กลางวัน ○ รอบเย็น` (ติ๊ก ● ตรงรอบจริง) ใต้บรรทัด service ② NOTICE พิมพ์ 2 บรรทัด (ยาวเกินตัด) ③ รับออเดอร์หลายใดพร้อมกันแล้วสั่งพิมพ์ต้องไม่เอ๋อ/ค้าง ④ หน้าสรุปออเดอร์โชว์สถานะ "พิมพ์สติกเกอร์ไปแล้ว" (แบบ B = +2 บรรทัด, QR เหลือ ~94px)
- **A (stickerForm.ts):** `STICKER_SHIFT_LABELS`/`StickerShiftKey`/`STICKER_SHIFT_KEYS` · `StickerFormFields.shift` + `noticeLines` · `detectStickerShift` (อ่าน `delivery_shift`) · `splitNoticeLines` (perLine 28 · max 2 · เกินตัด …) · `stickerFormFields` เติม shift + noticeLines
- **B (stickerPng.ts):** วาดบรรทัดสถานะรอบ (26px เท่าหัวข้อ) ใต้ service · NOTICE 2 บรรทัด (`noticeLines[0]/[1]`) · QR คำนวณพื้นที่อัตโนมัติ (N-6c)
- **C (printService.ts):** `PrintOrderData`/`PrintableOrder` + `delivery_round_id`/`delivery_shift` · `buildPrintOrderData` map · `buildBmbStickerHtml` เพิ่ม `.opts.shift` + NOTICE 2 บรรทัด · `PrintJobType` + `'sticker'` · helper `resolveStickerShift`/`enqueueStickerJob`/`fetchStickerJobStatuses`
- **D (stickerQueue.ts — แก้เอ๋อ/ค้าง):** `printStickerRoll` เข้าคิวเรียงตัว (in-memory promise chain) — BLE GATT ตัวเดียวใช้ทีละงาน ไม่ชนเมื่อรับออเดอร์หลายใด · งานล้มไม่บล็อกงานถัดไป
- **E (AdminOrders.tsx / AdminPos.tsx):** จับคู่รอบ→shift ก่อนเรนเดอร์ · enqueue print_jobs `sticker` → `sent`/`printed`/`failed` (honesty) · ป้ายสถานะสติกเกอร์ในการ์ดออเดอร์ (`admin-order-sticker-status`)
- **F (migration 236_print_jobs_sticker_type.sql):** ขยาย `print_jobs.job_type` CHECK เป็น `('receipt','kitchen_ticket','sticker')` + `enqueue_print_job` รับ `sticker` (idempotent id `pj-<order>-sticker`) — คง RLS/grants/mark_print_job เดิม
- **ไฟล์:** `stickerForm.ts` · `stickerPng.ts` · `printService.ts` · `stickerQueue.ts` · `AdminOrders.tsx` · `AdminPos.tsx` · `236_print_jobs_sticker_type.sql` · เทสใหม่ `r74StickerShiftStatus.test.ts` (7) · อัปเดต `bmbSticker`/`stickerPng`/`r73StickerLayoutNotice`/`stickerQueueR31`/`printTemplates`/`r35Contracts`/`r41Contracts`
- **ประตู (gates 4/4):** tsc 0 · lint OK (673 · languageSanity 2,191) · vitest **274 ไฟล์/3,162 tests** 0 fail · build 0
- **Deploy:** migration 236 = **PENDING APPLY (Owner)** (ไฟล์พร้อม · ยังไม่ apply ลง prod) · client-only จึงไม่ต้อง deploy EF
- **สถานะ:** CODE_CLOSED + GATES PASS · **LIVE_TEST_PENDING (Owner):** รับออเดอร์ที่มีรอบ → สติกเกอร์โชว์ติ๊กรอบถูก + NOTICE 2 บรรทัด · รับ/พิมพ์หลายใดต่อเนื่อง = พิมพ์ทีละใบไม่ค้าง · `/admin/orders` ป้าย "พิมพ์สติกเกอร์แล้ว" โชว์ถูกออเดอร์

---

- **เป้าหมาย (Owner 2026-11-29):** UI ซ้ำซ้อน — เดิม voice mode กับ typing mode แยก 2 view (`showTyping` toggle) และโหมดเสียงไม่มีปุ่ม "ส่ง" → พูดแล้วต้องกด ⌨️ สลับไปโหมดพิมพ์เพื่อกดส่ง · **ปรับของเดิมเท่านั้น ไม่สร้าง component/ไฟล์ใหม่**
- **ต้นเหตุ:** `TalkToBite.tsx` บาร์แยก `showTyping ? (input+ส่ง) : (ไมค์+⌨️+🔊)` · `onTranscript` เติม `input` แต่ไม่ส่ง · ปุ่มส่งอยู่เฉพาะบล็อก typing
- **แก้ไข (`src/components/ai/TalkToBite.tsx`):**
  - **รวมบาร์เป็นชุดเดียว** — ไมค์ + input + ปุ่ม "ส่ง" + 🔊 อยู่ตลอด (ตัด `showTyping` toggle/สถานะออกทั้งหมด) → พูดแล้วกดส่งได้เลย ไม่ต้องสลับโหมด
  - **ส่งอัตโนมัติเมื่อหยุดพูด** — `toggleMic()` เมื่อแตะหยุดฟังและ `input` ไม่ใช่ค่าว่างและไม่ `typing` จะเรียก `handleSend()` ทันที (handleSend กัน typing + เคลียร์ input หลังส่งอยู่แล้ว = กันส่งซ้ำ)
  - คง `data-testid` ใช้ได้ (`ttb-mic`/`ttb-input`/`ttb-send`/`ttb-listening-hint`) · คง `try/finally` + time-box ของ `handleSend` (r67) · คง `aiVoice` final-only semantics (ห้ามแตะ)
- **ห้ามแตะ:** `src/lib/aiVoice.ts` (final-only transcript) · `confirmDraft`/social timeline · migration · `supabase/functions/*`
- **แก้ไข:** `src/components/ai/TalkToBite.tsx` (1 ไฟล์)
- **ผล (gates 4/4):** tsc 0 · lint OK (672 ไฟล์ · languageSanity 2,189) · vitest **273 ไฟล์/3,155 tests** 0 fail · build 0 (PWA v1.3.0)
- **Deploy:** ไม่มี (client-only)
- **สถานะ:** CODE_CLOSED + GATES PASS + PUSHED (ใน commit 0517c47 ที่รวม landing mascot) · **LIVE_TEST_PENDING (Owner):** `/talk-to-bite` พูดแล้วหยุด = ส่งอัตโนมัติ · เห็นช่องพิมพ์+ปุ่มส่งตลอดไม่ต้องกด ⌨️ สลับโหมด

## R150 — 2026-11-29 — Landing มาสคอตปลดล็อกขนาด + จัดระยะพอดีจอ mobile-first (client-only)

- **เป้าหมาย (Owner 2026-11-29):** มาสคอตหน้าแรก `/` ไม่ขยายใหญ่ตามที่ตั้งไว้ (สัดส่วนโดยรวมไม่เปลี่ยน) — ต้องปลดล็อกขนาดที่ถูกล็อกด้วย CSS แล้วจัดระยะ/ข้อความให้พอดีพื้นที่แนวตั้งทุกอุปกรณ์ แบบ mobile-first
- **ต้นเหตุ:** `.mascot-badge--lg { width:104px; height:104px }` (index.css อยู่นอก `@layer`) ชนะ utility Tailwind (`w-48`) ตาม cascade layers → className ไม่มีผลบนมาสคอต · `min-h-[80vh]` บังคับความสูงเกินใน wrapper `overflow-hidden` (บรรทัด 1391) ทำให้ด้านล่างถูกตัด
- **แก้ไข (`src/components/ai/TalkToBite.tsx` — 1 ไฟล์):**
  - ปลดล็อกขนาด: `size="lg"` → `size="fluid"` (ถอด class ล็อก 104px ให้ className ควบคุมเอง) · className `w-44 h-44 sm:w-48 sm:h-48 md:w-56 md:h-56` (mobile-first 176→192→224px)
  - จัดระยะแนวตั้ง: content `py-6 min-h-[80vh]` → `py-4` (ลบ min-h ที่ดันให้ล้น) · greeting `mt-4`→`mt-3` · CTA `mt-6`→`mt-4` · subtext `mt-2`→`mt-1.5` · dropdown `mt-4`→`mt-3` · bottom `pb-8`→`pb-6`
- **ห้ามแตะ:** `.mascot-badge--lg` (index.css — ใช้ร่วม 10 จุด ห้ามเปลี่ยนแบบ global) · `MascotBadge.tsx` · migration · `supabase/functions/*` · conversation view
- **ผล (gates ของงานนี้):** tsc 0 · lint OK · build 0 · vitest ไม่มีไฟล์เทสอ้าง `ttb-*` (งานนี้ไม่มีเทส) · **หมายเหตุ:** full suite มี 12 fail จาก sticker work stream คู่ขนาน (ยังไม่ commit — ไม่ใช่ของงานนี้ · committed tree = เขียว)
- **Deploy:** ไม่มี (client-only)
- **สถานะ:** CODE_CLOSED + GATES PASS (งาน landing) · **LIVE_TEST_PENDING (Owner):** `/` มาสคอตใหญ่ขึ้นจริง (176–224px) · ข้อความ/ปุ่ม/ระยะพอดีจอ ไม่ตัดทุกอุปกรณ์

## R149 — 2026-11-29 — Landing (Talk to Bite Home): มาสคอตใหญ่ขึ้น + ปุ่มทางลัดเป็น dropdown + แก้ตัดจอ Firefox (client-only)

- **เป้าหมาย (Owner 2026-11-29):** หน้าแรก `/` (TalkToBiteHomePage → `TalkToBite mode="home"`) — (1) ขยายมาสคอตให้ใหญ่ขึ้น (2) เปลี่ยนข้อความปุ่มหลักเป็น "สั่งอาหารกับ BITE" (3) ซ่อน quick actions 5 ปุ่มไว้ใน dropdown "หรือ ทางลัดสำหรับคนขี้เกียจพิมพ์" เพื่อลดความสูงรวมและกันเนื้อหาถูกตัดใน Firefox
- **ต้นเหตุ (ตัดจอ Firefox):** เนื้อหารวมเกิน viewport (Firefox คำนวณ viewport/แถบเครื่องมือต่างจาก Opera) + quick actions 5 ปุ่มกินพื้นที่แนวตั้ง
- **แก้ไข (`src/components/ai/TalkToBite.tsx` — 1 ไฟล์):**
  - มาสคอต `className` `w-36 h-36 md:w-44 md:h-44` → `w-48 h-48 md:w-56 md:h-56` (192px/224px)
  - ปุ่มหลัก `🎙 คุยกับ Bite ได้เลย` → `🎙 สั่งอาหารกับ BITE` (คง `data-testid="ttb-talk"`)
  - Quick actions 5 ปุ่ม (สั่งเหมือนเดิม/แนะนำให้หน่อย/เมนูทั้งหมด/ขายดีวันนี้/ของโปรด) ย้ายเข้า dropdown ใหม่ปุ่ม `ttb-quick-toggle` "หรือ ทางลัดสำหรับคนขี้เกียจพิมพ์" (คง testid เดิมทุกปุ่ม + คง `openConversation(...)` เดิม · ปิด dropdown เมื่อกด · `aria-expanded`)
  - เพิ่ม state `quickOpen` · container หลัก `flex-1 ... px-6 py-6` → `... min-h-[80vh]` (กันเนื้อหาถูกตัด)
- **ห้ามแตะ:** `MascotBadge.tsx` · `MascotWrapper.tsx` · `.mascot-badge--lg` (index.css) · migration · `supabase/functions/*` · conversation view (ปุ่มไมค์ในแชทคงข้อความเดิม)
- **แก้ไข:** `src/components/ai/TalkToBite.tsx` (1 ไฟล์)
- **ผล (gates 4/4):** tsc 0 · lint OK (672 ไฟล์ · languageSanity 2,189) · vitest **273 ไฟล์/3,155 tests** 0 fail · build 0 (PWA v1.3.0)
- **Deploy:** ไม่มี (client-only)
- **สถานะ:** CODE_CLOSED + GATES PASS · **LIVE_TEST_PENDING (Owner):** `/` มาสคอตใหญ่ขึ้น · ปุ่ม "สั่งอาหารกับ BITE" · dropdown "หรือ ทางลัดสำหรับคนขี้เกียจพิมพ์" เปิดแล้วเลือก 5 ปุ่มได้ · Firefox ไม่ตัดจอ

## R148 — 2026-11-29 — Order Timeline: แก้ล้นขอบมือถือ + ย่อ/เลื่อนแนวนอน (client-only)

- **เป้าหมาย (Owner 2026-11-29):** หน้า `/track` ล้นขอบมือถือ (iPhone 16 393px / Samsung 360px) — เดิม `OrderTimeline` render 8 ขั้นในแถวเดียว (`flex justify-between`) ไอคอน `w-12 h-12` + ป้าย `text-xs` ไม่มี clamp → ป้ายทับกัน อ่านไม่ออก (รูป PO-20261130-472 โซ่จัดส่ง 7–8 ขั้นเบียด) · **ต้องคงสถานะ/จำนวนขั้น/ป้าย/testid ไว้ครบ** (orderVocabulary = single source of truth · test ล็อก)
- **ต้นเหตุ:** `OrderTimeline.tsx` flex row ไม่มี overflow handling + ไอคอน/ตัวอักษรใหญ่เกินจอแคบ
- **แก้ไข (`src/components/customer/OrderTimeline.tsx`):** ครอบ inner ด้วย `overflow-x-auto` + inner `min-w-max` (จอแคบเลื่อนแนวนอนได้ ไม่ล้น viewport) · ไอคอน `w-9 h-9 sm:w-12 sm:h-12` + `text-lg sm:text-xl` · ป้าย `text-[10px] sm:text-xs` + `max-w-[64px] sm:max-w-none break-words` · เส้นเชื่อม `top-4 sm:top-6` · **คง** `data-testid="order-timeline"`/`order-timeline-step` · จำนวนขั้น (delivery 8 / pickup 4) · `getServerStatusLabel(step, mode, fulfillment)` · `arrived: '📍'` · comment `SERVER_STATUS_LABEL_TH` ครบ (r46/orderTimeline/statusTruthMatrix ผ่าน)
- **ป้ายสถานะ:** คงเดิมทุกอย่าง — `orderVocabulary` แยก mode (SAME_DAY/PRE_ORDER) + fulfillment (delivery/pickup) อยู่แล้ว (preorder "จองแล้ว (รอยืนยัน)"/"จัดทำรอบพรีออเดอร์" · pickup "พร้อมรับที่ร้าน"/"รับสินค้าแล้ว") · ฝั่งไรเดอร์ `STATUS_LABEL` (assigned/accepted/picked_up/in_transit/arrived/delivered) ล็อกโดย r13/r46 เดิม ไม่ต้องแก้
- **ห้ามแตะ:** `orderVocabulary` · `RiderPwaPage` STATUS_LABEL · migration · `supabase/functions/*`
- **แก้ไข:** `src/components/customer/OrderTimeline.tsx` (1 ไฟล์)
- **ผล (gates 4/4):** tsc 0 · lint OK (672 ไฟล์ · languageSanity 2,189) · vitest **273 ไฟล์/3,155 tests** 0 fail · build 0 (PWA v1.3.0)
- **Deploy:** ไม่มี (client-only)
- **สถานะ:** CODE_CLOSED + GATES PASS + PUSHED · **LIVE_TEST_PENDING (Owner):** `/track/<order>` บนมือถือเล็ก (360–393px) ไทม์ไลน์ไม่ล้นขอบ เลื่อนแนวนอนได้ อ่านครบทุกขั้น

## R147 — 2026-11-29 — Checkout/Track/Notification UX: ซ่อนเพดานส่วนลด + สถานะตามประเภทออเดอร์ + แจ้งเตือนเฉพาะเจ้าของ (client-only)

- **เป้าหมาย (Owner 2026-11-29):** ตรวจ UI ฝั่งลูกค้า 3 หัวข้อ — (1) หน้าเช็คเอาท์ **ไม่ต้องแสดงข้อความเพดานส่วนลด** หรือข้อความที่ลูกค้าไม่จำเป็นต้องเห็น (2) หน้าติดตามออเดอร์ **ปรับสถานะตามประเภทออเดอร์** (3) **แจ้งเตือนแจ้งเฉพาะที่ผู้ใช้นั้นต้องรู้** — อ่าน bootstrap/master rules ก่อน (platformConfigBootstrap/platformConfig/orderPolicy/orderVocabulary/cartStore/authStore/notificationStore) · **ห้ามสร้างของใหม่ ปรับของเดิมเท่านั้น**
- **A (Checkout `src/pages/CheckoutPage.tsx`):** ลบบล็อก guardrail 5 จุดออกจาก Order Summary — `discountGuard` (ส่วนลดรวมเกินเพดาน 15%), ข้อความ "อยู่ในเพดาน X%", `stackGuard` (คูปอง+แต้มซ้อน), `addonGuard` (กำไรแอดออนเกินเพดาน), "กำไรแอดออนปลอดภัย" · ปุ่มยืนยัน `disabled` เหลือ `isProcessing || !selectedRoundId` + เอา text เตือนส่วนลดออกจากปุ่ม (เซิร์ฟเวอร์ re-price เอง + `revalidateCouponForSubmit` กัน stack ที่ submit บรรทัด 701) · เก็บยอดที่ลูกค้าต้องเห็น (สินค้า/ส่วนลดจริง/ค่าส่ง/รวม)
- **B (Track `src/pages/OrderTrackPage.tsx`):** inline description ทำ mode-aware — `pending`/`preparing`/`dispatched` แยก `PRE_ORDER` (จองแล้ว — รอร้านยืนยันรอบจัดส่ง / จัดทำรอบพรีออเดอร์ / คนส่งกำลังนำส่งรอบพรีออเดอร์) กับ `SAME_DAY` · คง pickup handling เดิม (`isPickup` · ซ่อนสเต็ปจัดส่งใน timeline ตาม `PICKUP_FORWARD_CHAIN`) · ใช้ `mode`+`isPickup` ตัวเดิม ไม่สร้าง component ใหม่
- **C (Notification `NotificationDropdown.tsx` + `NotificationCenterPage.tsx`):** เพิ่มฟิลเตอร์ซ่อนสายงาน/ภายใน (`LOW_STOCK_ALERT`, `DRIVER_ASSIGNED/ACCEPTED/PICKED_UP`, `ORDER_PICKED_UP`) เมื่อ `role=null|customer` (defense-in-depth เหนือ RLS ที่ `getMyNotifications()` กรอง own rows อยู่แล้ว) · badge จำนวนอ่าน + รายการ + empty state ใช้ `visibleNotifications`/`visibleUnreadCount` ที่กรองแล้ว · role อื่น (แอดมิน/ครัว/ไรเดอร์) เห็นครบ
- **ห้ามแตะ:** `supabase/functions/*` · migration · approval/review/schedule · RLS/`getMyNotifications` · `orderVocabulary` · `discountGuardrail` lib (ยังใช้ใน CouponBox)
- **แก้ไข:** `src/pages/CheckoutPage.tsx` · `src/pages/OrderTrackPage.tsx` · `src/components/notification/NotificationDropdown.tsx` · `src/pages/NotificationCenterPage.tsx` (4 ไฟล์)
- **ผล (gates 4/4):** tsc 0 · lint OK (672 ไฟล์ · languageSanity 2,189 ไม่พบ BOM/ต่างดาว) · vitest **273 ไฟล์/3,155 tests** 0 fail · build 0 (PWA v1.3.0)
- **Deploy:** ไม่มี (client-only — ไม่มี EF/migration/prod DB)
- **สถานะ:** CODE_CLOSED + GATES PASS + PUSHED · **LIVE_TEST_PENDING (Owner):** `/checkout` ไม่มีข้อความเพดานส่วนลด · `/track/<order>` ป้ายสถานะตรงประเภท (preorder/pickup) · `/notifications` ลูกค้าไม่เห็นแจ้งสายงาน

## R146 — 2026-11-29 — Floating Ad: เลือกภาพที่ AI เจนทุกหมวดใส่การ์ดได้ (คงกฏหมุนสลับเดิม · client-only)

- **เป้าหมาย (Owner 2026-11-29):** ภาพ AI เจนแบ่งตามประเภทอยู่แล้ว (menu/studio/promo/festival + รูต) → ให้เลือกใส่กฏแสดงโฟลตติ้งได้จาก **ทุกแหล่ง** ไม่ใช่แค่เมนู · **ทำงานตามกฏเดิม** = แสดงทีละ 1 อัน หมุนสลับต่อ user (R142) · ขนาด/ตำแหน่งการ์ดเดิมไม่เปลี่ยน
- **ต้นเหตุ:** `FloatingAdTab` เติม pool `menu` จาก `ai-generated/menu/` เท่านั้น และ `FloatingAdSourceType` ไม่มี `ai` → ภาพ studio/promo/festival/รูต เลือกใส่การ์ดไม่ได้เลย (ทั้งที่มีในอัลบั้ม)
- **A (types `src/types/index.ts`):** `FloatingAdSourceType` เพิ่ม `'ai'` · `FloatingAdConfig.sources.ai?: FloatingAdSourceConfig` (optional — config เก่าที่ไม่มีค่านี้ = ใช้ default)
- **B (settings `src/lib/bmbAdminApi_settings.ts`):** `DEFAULT_FLOATING_AD_CONFIG` + `migrateLegacyFloatingAd` + `getFloatingAdConfig` + `setFloatingAdConfig` เพิ่ม `ai { enabled, maxItems }` (อ่าน/เขียน `business_settings.floating_ad_config`)
- **C (resolver `src/lib/floatingAdResolver.ts`):** `FloatingAdCatalog.ai?: {id,name,url}[]` · สาขา `item.type === 'ai'` (หาไฟล์ใน `catalog.ai` · ไม่มีไฟล์ = ข้าม · ไม่ fallback รูปอื่น) · `prefixOf('ai') = 'ai'` (id `ai-<path>`) · `aiHref()` = path เป็น `/menu/` หรือ `/studio/` → `/menu` มิฉะนั้น `/promotions`
- **D (แอดมิน `src/components/admin/FloatingAdTab.tsx`):** `toSourceItemAi()` (id = path จริง กันชนข้ามหมวด · meta บอกหมวด) · pool `ai` = `listAiAlbumFiles()` ทุกหมวด (media lib ตัด `_disabled` อยู่แล้ว) · การ์ดตั้งค่าแหล่ง `ai` (เปิด/ปิด + จำนวนสูงสุด) · **แก้ bug เดิม** `updateSourceConfig` ที่ map `menu`/`ai` → `products` ผิดหมวด (toggle เดิมไม่ตรงหมวด) · "รายการว่าง" ครบ 5 แหล่ง (promotion/post/product/menu/ai) · preview ใช้ `previewHref()` ตามโฟลเดอร์
- **E (หน้าแรก `src/pages/HomePage.tsx`):** state `floatingAiImages` โหลดจาก `listAiAlbumFiles()` ครั้งเดียวกับภาพเมนู (id = path) → ส่งเข้า `catalog.ai` ของ resolver
- **F (การ์ด `src/components/home/FloatingAdBanners.tsx`):** `BADGE_LABELS.ai = 'ภาพ AI'` · `BADGE_COLORS.ai = 'bg-gray-500 text-white'` · `sourceTypeOf` จำแนะ prefix `ai-`
- **ห้ามแตะ (คงกฏเดิม):** กลไกหมุนสลับ R142 (`bmb_floating_ad_rot:<userId|guest>` · ทีละ 1 อัน) · ขนาด/ตำแหน่งการ์ดใน `index.css` · `floating_ad_image` (มาสคอตเดี่ยวใน AdminMarketing) · approval/review/schedule · `supabase/functions/*` · migration
- **ไฟล์:** แก้ `src/types/index.ts` · `src/lib/bmbAdminApi_settings.ts` · `src/lib/floatingAdResolver.ts` · `src/components/admin/FloatingAdTab.tsx` · `src/components/home/FloatingAdBanners.tsx` · `src/pages/HomePage.tsx` · เทส `src/__tests__/floatingAdResolver.test.ts` (+5)
- **ประตู (gates 4/4):** tsc 0 · lint OK (672 ไฟล์ · languageSanity 2,189 ไม่พบ BOM/ต่างดาว) · vitest **273 ไฟล์/3,155 tests** 0 fail · build 0 (PWA v1.3.0)
- **Deploy:** ไม่มี (client-only — ไม่แตะ EF/migration/prod DB)
- **สถานะ:** CODE_CLOSED + GATES PASS · **LIVE_TEST_PENDING (Owner):** `/admin` → Floating Ad → "รายการว่าง" มี 🖼️ ภาพ AI เจน (ทุกหมวด) → เพิ่มหลายใบ → บันทึก → `/shop` เห็น 1 อันแนวตั้งกลางจอ → รีเฟรช = สลับอันถัดไป → กดปิด = หายจนจบ session

## R145 — 2026-11-29 — Auto Reference Ingredients: สกัดวัตถุดิบ/ลักษณะอัตโนมัติ + แยกแพกเกจ (client-only)

- **เป้าหมาย (Owner 2026-11-29):** เมื่อมีรูปต้นแบบ + โหมด studio/menu (refMode≠style) → ระบบสกัดวัตถุดิบ+ลักษณะอาหารบนจานอัตโนมัติ จาก vision (ไม่ต้องกดปุ่ม) แล้วเติมลงช่องแก้ไขได้ · **แพกเกจ/ภาชนะเป็น field แยก** ผู้ใช้กำหนดเอง (ไม่คัดลอกจาก appearance ไม่ปนกัน) · ทุกเมนูเป็นแบบ generic (ไม่ใช่แค่ "แกงคั่วชะอมไข่เป็ด") ใช้ `menuName` เป็น grounding · ลดขั้นตอนผู้ใช้
- **A (helper `imageIngredients.ts`):** เพิ่ม `shouldAutoExtract(kind, refMode, imageUrl)` (pure) — studio/menu + refMode≠style + มีรูป = true (ใช้จริงใน hook)
- **B (hook ใหม่ `src/hooks/useReferenceIngredients.ts`):** shared hook แทน state/ฟังก์ชันซ้ำใน 2 หน้า — auto-trigger เมื่อ `imageUrl` เปลี่ยน (guard `lastRef` + debounce 400ms + `busy` rate-limit) · `menuName` เป็น grounding อ่านจาก ref (menuName เปลี่ยนคนเดียวไม่รี-extract กันวนลูป) · fail-closed (error คงค่าเดิม + status/reason ไม่ใส่ข้อความปลอม) · `reextract()` สำหรับ retry
- **C (UI `AdminMarketing` + `ContentTab`):** ลบ state `ingIngredients/ingAppearance/ingBusy` + `handleExtractIngredients` → ใช้ hook · ปุ่มเดิม → `🔍 สกัดใหม่` (`reextract`) + บรรทัดสถานะ (`กำลังสกัด…` / `สกัดแล้ว — แก้ไขได้` / `สกัดไม่สำเร็จ (reason) — ใส่เองได้`) · label/placeholder ใหม่ (`วัตถุดิบจากรูปต้นแบบ (แก้ไขได้)` / `ลักษณะอาหารบนจาน (แก้ไขได้)`) · package → `แพกเกจ/ภาชนะ (กำหนดเอง)` + help text แยกแพกเกจออกจากลักษณะอาหารชัดเจน
- **ไฟล์:** แก้ `src/lib/imageIngredients.ts`(+shouldAutoExtract) · ใหม่ `src/hooks/useReferenceIngredients.ts` · `src/pages/admin/AdminMarketing.tsx` · `src/components/admin/ContentTab.tsx` · เทสใหม่ `r145AutoReferenceIngredients.test.ts`(7) · อัปเดต `r144ReferenceIngredients.test.ts`(source-contract ใช้ hook)
- **ประตู (gates 4/4):** tsc/build 0 · lint OK (672 ไฟล์ · languageSanity 2,189) · vitest **273 ไฟล์** 0 fail · build 0
- **Deploy:** ไม่มี (client-only — **ไม่แตะ** `supabase/functions/*` (image-gen/ai-proxy/aiPolicy คงเดิม), migration, approval/review/schedule)
- **สถานะ:** CODE_CLOSED + GATES PASS · **LIVE_TEST_PENDING (Owner):** `/admin/marketing` (Studio) + `/admin/marketing-promotions` → เลือก kind=studio/menu + แนบรูปเมนู (ทุกเมนู ไม่ใช่แค่ชะอม) → **เห็นสถานะ "กำลังสกัด…" แล้วเติม ingredients/appearance อัตโนมัติ** → แก้ได้ → ตั้งแพกเกจเอง → สร้างภาพ → ภาพให้วัตถุดิบจากจานจริงในแพกเกจที่ระบุ (ยืนยัน: ไม่ต้องกดสกัดก่อน · package ไม่โดน copy จาก appearance)

## R144 — 2026-11-29 — Image-Gen: สกัดวัตถุดิบจากรูปต้นแบบ (vision) ก่อนเจน

- **เป้าหมาย (Owner 2026-11-29):** เจนภาพแล้วไม่ตรงรูปต้นแบบ (แกงคั่วชะอมไข่เป็ด ได้ไข่เจียว+กุ้ง ไม่ใช่วัตถุดิบจากจานจริง) — ต้นเหตุ = โมเดลภาพ (images API) ไม่เคยเห็นรูปอ้างอิง (text-only pass) directive ingredients เป็นแค่ตัวอักษร
- **A (aiPolicy):** task `image_ingredients` ACTIVE (vision primary `z-ai/glm-5.3-flash` / fallback `qwen/qwen3.7-flash` · maxTokens 800 · 30s · ไม่อยู่ `PROXY_BLOCKED_TASKS`)
- **B (ai-proxy):** `IMAGE_INGREDIENTS_PROMPT` (สกัดวัตถุดิบจริง + ลักษณะจาน → JSON `{ingredients[],appearance}` · ห้ามแต่งของที่ไม่เห็น) + สาขา `image_ingredients` (requireImage, temp 0, json_object)
- **C (client helper ใหม่ `src/lib/imageIngredients.ts`):** `extractReferenceIngredients({imageUrl,menuName})` + `parseIngredientsContent` (fail-closed) — ใช้ `urlToBase64` shared จาก `marketingPostText`
- **D (image-gen):** รับ `ingredients?: string[]` + `appearance?: string` → บล็อก `วัตถุดิบจากรูปต้นแบบ: … · ลักษณะ: …` ใน studio/menu prompt (ก่อน ref clause)
- **E (UI `AdminMarketing` + `ContentTab`):** ปุ่ม `🔍 สกัดวัตถุดิบจากรูปต้นแบบ` (`mk-ref-ingredients-btn`) + ช่องแก้ไข `วัตถุดิบ`/`ลักษณะ` (`mk-ref-ingredients-input`/`mk-ref-appearance-input`) แสดงเมื่อ studio/menu + mode ≠ style · ส่ง `ingredients`/`appearance` เข้า image-gen
- **ไฟล์:** `aiPolicy.ts` · `ai-proxy/index.ts` · `src/lib/imageIngredients.ts`(ใหม่) · `src/lib/marketingPostText.ts`(export urlToBase64) · `image-gen/index.ts` · `AdminMarketing.tsx` · `ContentTab.tsx` · เทสใหม่ `r144ReferenceIngredients.test.ts`(7)
- **ประตู (gates 4/4):** tsc/build 0 · lint OK (670 ไฟล์) · vitest **272 ไฟล์/3,144 tests** 0 fail · build 0
- **Deploy:** `ai-proxy` exit=0 + `image-gen` exit=0 (Management API)
- **สถานะ:** CODE_CLOSED + DEPLOYED · **LIVE_TEST_PENDING (Owner):** `/admin/marketing` Studio → แนบรูปเมนู + `reference_mode=ingredients` → กด `สกัดวัตถุดิบ` → ตรวจ/แก้วัตถุดิบ → สร้างภาพ → ต้องให้วัตถุดิบจากจานจริงในกล่องที่ระบุ

## R143 — 2026-11-29 — Image-Gen: prompt แยกตามประเภทภาพ + ห้ามโทนพาสเทล + reference=วัตถุดิบ + รายละเอียดไม่ขัดกัน

- **เป้าหมาย (Owner 2026-11-29):** ภาพเจนไม่ตรงเมนู/แพกเกจ (เช่น แกงคั่วชะอมไข่เป็ด ออกมาเป็นของทอดในกล่องครีม ไม่มีฝาดำ) — ต้องแก้ที่ต้นเหตุ = พรอมป์ส่งต่อโมเดล ไม่ใช่แก้ภาพ
- **A (EF `image-gen` — prompt แยก 4 ประเภท):** `KIND_PRESETS` เปลี่ยนเป็น `buildUserPrompt` ต่อ kind (`menu`/`promo`/`festival`/`studio`) แต่ละแบบดึงรายละเอียดจริงจากข้อมูลที่มี (subject/note/package/size/category/texture/reference)
- **B (ห้ามโทนพาสเทล):** studio preset ลบ `โทนพาสเทล` ออก — คงมุม 45° · แสงสตูดิโอ 45° · พื้นขาว #FFFFFF · 100mm macro (ตรงกับ `STUDIO_SYSTEM_RULES`)
- **C (reference_mode):** เพิ่ม `reference_mode: auto|ingredients|style` — `auto` = ingredients เมื่อมี package (ใช้วัตถุดิบจากรูปต้นแบบ เปลี่ยนแพกเกจ) มิฉะนั้น style · `ingredients` = คงวัตถุดิบ ห้ามคงภาชนะ/พื้นหลังเดิม
- **D (รายละเอียดไม่ขัดกัน):** studio + package → ใช้ `แพกเกจ/ภาชนะ` คำสั่งเดียว (ตัด container auto) · `singleProductRule` แยกตาม reference_mode
- **E (หมวดแกง/จานร้อน):** `TEXTURE_BY_CATEGORY` เพิ่ม regex `/แกง|คั่ว|เผ็ด|ชะอม|ไข่เป็ด|น้ำกะทิ|ต้ม|ผัดกะเพรา/` → `แกง/จานร้อน` + `ชามแกง/ชามเซรามิก` + `thick creamy curry, fluffy omelet, cha-om leaves, steam rising`
- **F (UI):** `AdminMarketing` + `ContentTab` — select บทบาทรูปต้นแบบ (`mk-studio-refmode`) · ส่ง `reference_mode` · โชว์พรอมป์ที่ส่งไป (`mk-gen-prompt` collapsible) · ติ๊กยืนยัน "ตรงกับเมนู" แบบไม่บังคับ (`mk-gen-confirm`)
- **ไฟล์:** แก้ `supabase/functions/image-gen/index.ts` · `src/lib/aiImageStudio.ts` · `src/pages/admin/AdminMarketing.tsx` · `src/components/admin/ContentTab.tsx` · เทส `r130StudioPipeline.test.ts` (+2) · ใหม่ `r143ImagePromptKinds.test.ts` (13)
- **ประตู (gates 4/4):** tsc/build 0 · lint OK (668 ไฟล์ · languageSanity 2,182) · vitest **271 ไฟล์/3,137 tests** 0 fail · build 0 (PWA v1.3.0)
- **Deploy:** `supabase functions deploy image-gen` (project ivkdfognyiwjcmrhcnwz · Management API) exit=0 — `ai-proxy` ไม่ต้อง deploy
- **หลักฐาน live:** `_r129ImageGenKindProbe.cjs` = NEW_DEPLOYED (4 kinds) ALL_PASS · `_r143StudioSmoke.cjs` = status 200 · model `qwen/qwen-image-2.1-pro [images-api]` · promptOk=true (package/size/หมวดแกง/ขาว #FFFFFF/45° · ไม่มีพาสเทล) · bg_removed=false fallback=manual · cleanup DELETED · ALL_PASS=true (`e2e/_r143_studio_smoke.json`)
- **สถานะ:** CODE_CLOSED + DEPLOYED · **LIVE_TEST_PENDING (Owner):** `/admin/marketing` (Studio) + `/admin/marketing-promotions` → เมนู `แกงคั่วชะอมไข่เป็ด` + แพกเกจ `กล่องพลาสติกPP สีเหลี่ยม ฝาปิดสีดำ` + ขนาด `750 ml` + แนบรูปเมนู → ภาพให้วัตถุดิบแกงชะอม/ไข่เป็ดในกล่อง PP ฝาดำ พื้นขาวสตูดิโอ มุม 45° หนึ่งสินค้าหนึ่งชุด · เปิด "ดูพรอมป์ที่ส่งไป" ตรวจได้

## R142 — 2026-11-29 — Floating Ad: แสดงทีละ 1 อัน หมุนสลับ 3 อันต่อ user + การ์ดแนวตั้งกลางจอ (ขนาดตามรูปจริง)

- **เป้าหมาย (Owner 2026-11-29):** Floating Ad มี 3 อัน → แสดง **ครั้งละ 1 อัน** สลับหมุนทุกครั้งที่ล็อกอิน/โหลดหน้า (วนกลับอันแรกเมื่อครบ) · ขนาด/ตำแหน่ง = **การ์ดแนวตั้งกลางจอ ไม่เต็มจอ** (เว้นขอบข้าง ~10%) · รูปแสดงตามสัดส่วนจริงไม่ครอป
- **ต้นเหตุ "แก้ขนาดแล้วไม่เปลี่ยน":** ขนาดถูกตรึงใน CSS `index.css` (`.flad-card width:min(78vw,640px)` · `.flad-media 190x124` + `object-fit:cover`) **ไม่ใช่** ระบบเจนรูป — เปลี่ยนไฟล์รูปจึงไม่ช่วย ต้องแก้ CSS
- **A (component `FloatingAdBanners.tsx`):** เพิ่ม rotation counter ใน `localStorage` key ต่อ user (`bmb_floating_ad_rot:<userId|guest>`) อ่านค่า + เลื่อน +1 ตอน mount (lazy useState) · เปลี่ยนจาก render ทุกการ์ดซ้อนกัน → **เรนเดอร์การ์ดเดียว** `visible[tick % length]` · คง `pickVisibleBannerPromos` (กรอง dismissed session) + ปุ่มปิด/backdrop/Esc · export helpers ใหม่ `rotationKey`/`readRotationTick`/`bumpRotationTick`/`pickRotationIndex` (pure)
- **B (CSS `index.css`):** `.flad-card` → แนวตั้ง `flex-direction:column; width:min(90vw,460px); max-height:88vh; overflow-y:auto; padding:0` · `.flad-media` → `width:100%; height:auto; max-height:min(52vh,360px); border-radius:12px 12px 0 0` + `img object-fit:contain` (ไม่ครอป ขนาดตามรูป) · `.flad-body` padding 12/16 · `.flad-stack align-items:center` · ถอด media query เดิม `.flad-media{width:150;height:98}` ทิ้ง
- **แก้เดิม (ห้ามแตะ):** `floatingAdResolver.ts` (ยังคืนการ์ดทั้งหมดตาม maxCount) · `HomePage.tsx` (ส่ง promos เหมือนเดิม) · `FloatingAdTab` preview (ใช้การ์ดเดียวกัน)
- **ไฟล์:** แก้ `src/components/home/FloatingAdBanners.tsx` · `src/index.css` · เทสใหม่ `src/__tests__/r142FloatingAdRotation.test.ts` (7)
- **ประตู (gates 4/4):** tsc 0 · lint OK (667 ไฟล์) · vitest ใหม่ 7/7 + regression flad (r58/r61/themeCss/floatingAdResolver) 30/30 · build 0 (PWA v1.3.0)
- **สถานะ:** CODE_CLOSED + GATES PASS · **LIVE_TEST_PENDING (Owner):** เปิด `/shop` → เห็นโฆษณาลอย 1 อันแนวตั้งกลางจอ (เว้นขอบจอ) → รีเฟรช/โหลดใหม่ → สลับไปอันถัดไป วน 3 อัน → กดปิด = หายจนจบ session

## R141 — 2026-11-29 — AI เจนข้อความโพสต์ (Studio) จากภาพ + ชื่อเมนู + รายละเอียด

- **เป้าหมาย (Owner 2026-11-29):** ในแท็บ "✍️ สร้างโพสต์ (ส่งเข้ากล่องอนุมัติ)" ให้มีปุ่ม **"✨ เอไอเจนข้อความโพสต์"** อ่าน **รูปที่แนบ/เลือก + ชื่อเมนู + รายละเอียด** แล้วเจน **หัวข้อ + เนื้อหาโพสต์ขาย + CTA (ทักแชท/สั่งเว็บ QR) + แฮชแท็ก** มาเติมในฟอร์ม (แก้ต่อได้) ก่อนกดปุ่มเดิม "📨 สร้างโพสต์ (รอคนอนุมัติ)" → `createMarketingPost` → `content_approvals` (กล่องอนุมัติเดิม)
- **ใช้ร่วมทั้ง 2 หน้าเดิม (ห้ามสร้างระบบใหม่):** `/admin/marketing` (AdminMarketing — inline PostForm) + `/admin/marketing-promotions` (ContentTab — ฟอร์มโพสต์ inline) · ปุ่มเดียวกัน `mk-ai-post-text`
- **A (aiPolicy):** เพิ่ม task `marketing_post_draft` (ACTIVE · vision primary `z-ai/glm-5.3-flash` / fallback `qwen/qwen3.7-flash` · maxTokens 1200 · 30s) · **ไม่อยู่ใน `PROXY_BLOCKED_TASKS`** (client เรียกเองได้)
- **B (ai-proxy):** ยก `ocrExtract` → `visionExtract` (คงพฤติกรรม ocr ไว้เหมือนเดิม: prompt/json_object/temp 0/timeout/fallback) + เพิ่ม `MARKETING_POST_PROMPT` (ห้ามแต่งราคา/สต็อก + ห้ามเขียน URL เอง + CTA `biteme-baby.com/shop` + แฮชแท็ก) + สาขา `marketing_post_draft` (รูปไม่บังคับ · `context` ใน payload · temp 0.7 · json_object)
- **C (helper ใหม่ shared):** `src/lib/marketingPostText.ts` — `generateMarketingPostText` (เลือกรูป `/ai-generated/` ก่อน → base64 บีดถ้าใหญ่ → ai-proxy → parse `{title,body,tags}` **fail-closed**) + `buildMenuContextFromCatalog` (grounding ราคา/สต็อกจริง) + `pickPostDraftImage`/`parsePostDraftContent`
- **D (UI):** shared `PostForm` + inline `PostForm` (AdminMarketing) + ContentTab — props `onAiGenerate`/`aiBusy` + ปุ่ม `mk-ai-post-text` · wire `handleAiPostText` ทั้งสองหน้า (subject=`genSubject||title`, note=`[genNote,genExtra]`, menuContext จาก catalog) → `setTitle/setBodyText` (AdminMarketing) · `setPostTitle/setPostBody` (ContentTab) · **ห้ามแตะ** `createMarketingPost`/approval/review/schedule
- **ไฟล์:** แก้ `supabase/functions/_shared/aiPolicy.ts` · `supabase/functions/ai-proxy/index.ts` · ใหม่ `src/lib/marketingPostText.ts` · `src/components/admin/PostForm.tsx` · `src/pages/admin/AdminMarketing.tsx` · `src/components/admin/ContentTab.tsx` · เทสใหม่ `r141AiPostText.test.ts` (15)
- **ประตู (gates 4/4):** tsc 0 · lint OK (666 ไฟล์ · languageSanity 2,180 ไม่พบ BOM/ต่างดาว) · vitest **269 ไฟล์/3,120 tests** 0 fail · build 0
- **Deploy:** `supabase functions deploy ai-proxy` (project ivkdfognyiwjcmrhcnwz · Management API) exit=0 — `image-gen` ไม่ต้อง deploy
- **สถานะ:** CODE_CLOSED + DEPLOYED + PUSHED · **LIVE_TEST_PENDING (Owner):** `/admin/marketing` (Studio) และ `/admin/marketing-promotions` (Content) → แนบรูปเมนู/กรอกชื่อเมนู+รายละเอียด → กด "✨ เอไอเจนข้อความโพสต์" → ได้หัวข้อ+เนื้อหา+CTA+tags → แก้ได้ → "สร้างโพสต์ (รอคนอนุมัติ)" → เข้าคิวอนุมัติเหมือนเดิม

## R140 — 2026-11-29 — IMG Studio: แก้ "สองแพกเกจ/สองสินค้าในรูปเดียว" (package แทน container + กฎหนึ่งชุด + reference=สไตล์)

- **เป้าหมาย (Owner 2026-11-29):** เจน Studio แล้วได้สินค้า/แพกเกจสองอันในรูปเดียว — ต้นเหตุคือพรอมป์มีค่าขัดกัน (`ภาชนะ` auto + `แพกเกจ` ผู้ใช้) และ `reference` กลายเป็นสินค้าที่สอง
- **A (override):** `image-gen` — studio: ถ้ามี `package` → แทน `container_type` auto ด้วย `แพกเกจ/ภาชนะ: {package}` (เหลือคำสั่งภาชนะ/แพกเกจเดียว) · เฉพาะ studio
- **B (single-product):** เพิ่ม `singleProductRule` ใน system prompt (studio) — "สร้างสินค้า 1 ชิ้น/1 ชุด ห้ามซ้ำ/สองแพกเกจ/สองจาน"
- **C (reference=style):** studio preset — ภาพอ้างอิง = ต้นแบบสไตล์/มุมกล้องเท่านั้น ไม่ต้องคงสินค้าเดิม
- **ไฟล์:** แก้ `supabase/functions/image-gen/index.ts` · เทส `r130StudioPipeline.test.ts` (+1)
- **ประตู (gates 4/4):** tsc 0 · lint OK · vitest **268 ไฟล์/3,105 tests** 0 fail · build 0
- **Deploy:** `supabase functions deploy image-gen` (project ivkdfognyiwjcmrhcnwz) exit=0
- **สถานะ:** CODE_CLOSED + DEPLOYED + PUSHED · **LIVE_TEST_PENDING (Owner):** เจน Studio + ระบุแพกเกจ → ภาพเดียวมี 1 สินค้า 1 แพกเกจ (ไม่ซ้ำ)

## R139 — 2026-11-29 — Multi-Tenant Self Registration + แก้ "+ สร้าง Tenant เงียบ" (อ่าน is_platform เข้า client)

- **เป้าหมาย (Owner 2026-11-29):** เปิด multi-tenant + ให้ผู้ใช้เปิดร้านตัวเองได้ (self-register) · ปรับของเดิม ไม่สร้างระบบใหม่ · admin ควรมี `is_platform=true`
- **Root cause "+Tenant เงียบ":** `adminTenantContext.setPlatformAdminScope` มีนิยามแต่ **ไม่มี caller** ทั้งโปรเจกต์ → `isAdminScopePlatform` ค้าง false → ปุ่ม `disabled` ใน `AdminTenants.tsx` → คลิกไม่ขึ้น = "เงียบ" (ไม่ใช่ validation) · `probeProfileRole` (authStore) ดึงแค่ `profiles.role` ไม่ดึง `is_platform`
- **แก้ (ปรับของเดิม ยกเว้น migration 1 ไฟล์):**
  - `store/authStore.ts` — `RoleProbe` เพิ่ม `isPlatform`; `probeProfileRole` select `role, is_platform` คืน `{status, role, isPlatform}` (fallback my_role/is_admin → isPlatform=false)
  - `App.tsx` — `AdminRoute` effect เรียก `useAdminTenantContextStore.getState().setPlatformAdminScope(probe.isPlatform)` (และ reset false เมื่อไม่ล็อกอิน) → ปุ่มทำงานตาม DB จริง (RLS/RPC ยังเป็นประตูจริงอยู่ฝั่ง DB)
  - `lib/adminTenantApi.ts` — เพิ่ม `selfRegisterTenant(name, slug, color, logoUrl)` เรียก RPC 235 คืน `{tenant, brandId}`
  - `pages/admin/AdminOnboarding.tsx` — ใช้ `selfRegisterTenant` แทน `createTenant` (รวม flow เดียว: อัปโหลดโลโก้→สร้าง tenant+brand ใน RPC→best-effort เติม `ai_prompt` (ต้องมี m175)→`refreshRole()` เพื่อให้ role ใหม่เข้า /admin ได้) · platform owner ถูก RPC กันไม่ให้ reassign profile
  - `pages/admin/AdminTenants.tsx` — แทนปุ่ม disabled เงียบด้วย hint "ต้องมีสิทธิ์ platform admin" + ป้าย "องค์กร (Tenant)"
  - `components/admin/AdminHubs.tsx` — ป้ายแท็บ OrgHub: "องค์กร (Tenant)" / "แบรนด์ (Brand)"
  - `App.tsx` — route ใหม่ `/open-store` (ProtectedRoute — authenticated เปิดร้านตัวเองได้ ไม่ใช้ AdminRoute เพราะ role ยังเป็น customer)
  - ใหม่ `supabase/migrations/235_tenant_self_register.sql` — RPC `tenant_self_register` (SECURITY DEFINER: สร้าง tenant+default brand อะตอมมิก + reassign profile เป็น admin ของ tenant เฉพาะไม่ใช่ platform owner · ไม่แตะ is_platform)
- **หมายเหตุ is_platform:** m066 ตั้ง `is_platform=true` ให้ platform owner (`dddf4b57-…`) แล้ว → บน production ถ้า login เป็น owner ค่านี้ = true อยู่แล้ว การแก้ client ทำให้ปุ่มทำงานทันที · หาก admin คนอื่นต้องการสิทธิ์ platform ให้ Owner ตั้ง `UPDATE profiles SET is_platform=true WHERE id=…` ใน DB (ยังไม่ยืนยันฝั่ง DB — LIVE_TEST_PENDING)
- **Tests (gates 4/4):** tsc 0 · lint OK (664 ไฟล์) · vitest **268 ไฟล์/3,105 tests** 0 fail · build OK (PWA v1.3.0) · เทสใหม่ `contracts_235_tenant_self_register.test.ts` (6) · อัปเดต `authProbeRoles.test.ts` (return shape)
- **สถานะ:** CODE_CLOSED + PUSHED · **APPLIED PROD + LEDGER 235/235 (repaired: schema present ยืนยันด้วย RPC probe คืน 42501 permission denied ไม่ใช่ 404; Remote ว่าง = ledger drift → migration repair --status applied 235)** · **LIVE_TEST_PENDING (Owner):** login admin → `/admin/tenants` ปุ่ม "+ สร้าง Tenant" กดได้ (ถ้า is_platform=true) · ใช้ `/open-store` เปิดร้านใหม่ → เป็น admin ของ tenant นั้น

---

## R132 — 2026-11-28 — Order-Mode Notice Popup (Preorder / Same-day) หลังกดเพิ่มสินค้า

- **เป้าหมาย:** ทุกครั้งที่กด "เพิ่มสินค้า" (ทุกช่องทาง) ให้แสดง modal ข้อมูลครั้งเดียวต่อโหมด โดยเรียกชื่อลูกค้าตามชื่อที่ AI ใช้ แล้วหายไปอัตโนมัติหลังกดยอมรับ 2 ครั้งต่อโหมดต่อผู้ใช้ (persisted ไม่รีเซ็ตเมื่อ session ใหม่)
- **จุดรวมการกดเพิ่ม (single funnel):** ยิง event ที่ "จุดกดปุ่มเพิ่มลงตะกร้า" ก่อนเปิดหน้าต่าง add-on/add-to-cart — `runOrderBuilder` (`src/lib/orderEntry.ts` = ปุ่มสั่งซื้อทุกปุ่มของ HomePage/MenuPage) ยิง `emitOrderModeAdd(mode)` ก่อน `openBuilder` · ส่วนเส้นทาง direct-add (FoodTheater.add / HomePage.handleReviewCta / TalkToBite.addToCart+confirmDraft) ยิงก่อน `addItem` · **ไม่** ยิงใน `cartStore.addItem` อีกแล้ว (เดิมยิงตอน confirm ของ sheet → เตือนขึ้นหลังหน้าต่าง = ผิดลำดับ)
- **ตรรกะ:** `src/lib/orderNotice.ts` (pure helpers) — `ORDER_MODE_ADD_EVENT='bmb:order-mode-add'` · `NOTICE_MAX=2` · key `bmb:order-notice:v1:<subject>:<mode>` (subject = `customer.id || 'guest'`) · `shouldShowNotice` เมื่อ count < 2 · `bumpNoticeCount` ตอน accept · `noticeWho` = `คุณ<name>` หรือ `คุณ` (guest) · `noticeContent` คืน title/body/button/hint ตามข้อความที่กำหนด
- **การเชื่อมต่อ:** `emitOrderModeAdd(mode)` dispatch `CustomEvent(ORDER_MODE_ADD_EVENT,{detail:{mode}})` ณ จุดกดเพิ่ม (ก่อน sheet เปิด) · `src/components/order/OrderModeNoticeModal.tsx` (ใหม่) subscribe event, เปิดเมื่อ `shouldShowNotice`, ดึงชื่อจาก `hydrateMemoryFromServer(customer.id)` → `customer.name`, overlay `z-[60] bg-black/50` role=dialog, ปุ่มเดียว "เข้าใจแล้ว ดำเนินการต่อ" + hint สีเทา, accept → `bumpNoticeCount` + ปิด · mount ที่ `Layout.tsx` ข้าง `OrderBuilderModal`
- **แก้ลำดับ (Owner 2026-11-28):** เดิม event อยู่ใน `addItem` → เตือนขึ้น **หลัง** หน้าต่าง add-on/add-to-cart (ลูกค้าสั่งไปแล้ว) → ย้ายไปยิงที่ add-click ก่อน `openBuilder`/ก่อน `addItem` ทำให้ลำดับถูก: กดเพิ่มลงตะกร้า → **เตือนโหมดก่อน** → แล้วค่อยหน้าต่าง add-on/add-to-cart
- **ไฟล์:** ใหม่ `src/lib/orderNotice.ts` · `src/components/order/OrderModeNoticeModal.tsx` · เทสใหม่ `src/__tests__/r132OrderModeNotice.test.ts` (13) · แก้ `src/lib/orderEntry.ts` · `src/components/theater/FoodTheater.tsx` · `src/pages/HomePage.tsx` · `src/components/ai/TalkToBite.tsx` · `src/store/cartStore.ts` (ถอด dispatch ออก) · `src/components/layout/Layout.tsx`
- **ประตู (gates 4/4):** `tsc --noEmit` 0 · `npm run lint` OK · `vitest run` **267 ไฟล์/3,095 tests PASS** · `npm run build` PASS
- **Ledger verify (read-only, 2026-11-28):** `node e2e/prodCheckMigrations.cjs --remote` → remote history **234** = local files **234** (001–234) · **MISSING=(none) · EXTRA=(none) → NO DRIFT** · functions 287 · tables 81 · F1_else=present · grant_029=granted · evidence `e2e/prod-check-result.json` (docker local stack down → local probe skipped; remote read-only only, ไม่มี repair)
- **ไม่มี migration / ไม่ deploy EF** (frontend เท่านั้น) · **หมายเหตุ:** guest→login เปลี่ยน subject (guest vs id) → ตัวนับแยกกัน (guest อาจเห็นอีกครั้งหลัง login) — ยอมรับตามนโยบาย "ต่อผู้ใช้" · **LIVE_TEST_PENDING (Owner):** กดเพิ่มพรีออเดอร์ (count 0) → modal เรียกชื่อ → accept · เพิ่มอีกครั้ง → modal · ครั้งที่ 3 → ไม่ขึ้น · reload (browser เดิม) → count คงอยู่ · โหมดซ้ำเดย์เหมือนกัน · guest → "คุณ"

## R131 — 2026-11-28 — Theater: ราคาจริง + ปุ่มพรีออเดอร์/ปฏิทินตรงรูปแบบ HomeProductCard (แก้ตามผลทดสอบ R138)

- **ปัญหา (Owner รายงานจากหน้า /shop):** เมนูที่แอดมินเลือกขึ้นโชว์เธียเตอร์แสดงราคา **฿0** · รูปแบบปุ่มไม่ตรงกับพรีออเดอร์ที่มีอยู่ · เมนูที่ยังไม่ลงปฏิทินควรเป็น **ปุ่มเทา "ยังไม่ลงปฏิทินรอบถัดไป"** · ลงปฏิทินแล้วจึงกดได้ · เซมเดย์ต้องเหมือนเซกชันเดิม · ต้องการ reuse ไม่ใช่การ์ดใหม่ซ้อน
- **Root cause:** `FoodTheater.tsx` บังคับ `price: 0` / `category_id: ''` / `is_available: true` ใน picks mapping (hack) + การ์ดเธียเตอร์ (`TheaterCards.tsx`) ใช้ `isPreOrderOnly` ไม่ตรวจปฏิทิน → ปุ่มพรีออเดอร์ไม่ลงปฏิทินยังเป็นปุ่มสด (กดแล้ว toast) ไม่ใช่ปุ่มเทา
- **แก้:** ① `FoodTheater.tsx` picks ใช้ `real?.price ?? 0` · `real?.category_id` · `real?.is_available ?? false` (ไม่ผูก product = ยังไม่พร้อมขาย ไม่หลอก ฿0) ② `TheaterCards.tsx` ทั้งสองใบใช้ `mode === 'PRE_ORDER'` + `preOrderReady = preOrderCta && !!scheduledDate` + `disabledCta` + `btn-locked` + ป้าย "📅 ยังไม่ลงปฏิทินรอบถัดไป" ตรง `HomeProductCard` (พรีออเดอร์ไม่ลงปฏิทิน = ปุ่มเทากดไม่ได้ · มีปฏิทิน = "จองล่วงหน้า" · เซมเดย์ = "เพิ่มลงตะกร้า")
- **ไฟล์:** `src/components/theater/FoodTheater.tsx` · `src/components/theater/TheaterCards.tsx` · เทสใหม่ `src/__tests__/r131TheaterScheduleGate.test.ts` (9) · อัปเดต `r44UiTheater.test.ts` (isPreOrderOnly → mode === 'PRE_ORDER')
- **ประตู (gates 4/4):** `tsc --noEmit` 0 · `npm run lint` OK · `vitest run` **266 ไฟล์/3,082 tests PASS** · `npm run build` PASS
- **ไม่มี migration / ไม่ deploy EF** (frontend เท่านั้น) · **LIVE_TEST_PENDING (Owner):** เปิด `/shop` ดูโชว์เธียเตอร์ — เมนูแอดมินโชว์ราคาจริง + พรีออเดอร์ไม่ลงปฏิทิน = ปุ่มเทา + ลงปฏิทินแล้วกดได้

## R138 — 2026-11-28 — IMG Studio Pipeline: System Prompt + JSON Payload + ลบพื้นหลัง (BEN2) + alpha WebP + กฎลายน้ำ

- **เป้าหมาย:** อัปเกรดระบบเจนภาพเมนูอาหาร (Studio) ตาม spec ใหม่ โดยต่อยอดโค้ดเดิม (ไม่สร้างระบบซ้ำ) — `image-gen` EF + `aiImageStudio.ts` + UI เดิม
- **System Prompt (แยก role):** `supabase/functions/image-gen/index.ts` เพิ่ม `STUDIO_SYSTEM_RULES` (Geometry Lock/Zero Hallucination · พื้นขาว #FFFFFF · แสงสตูดิโอ 45° · `100mm macro look, tack-sharp focus` · ห้ามพร็อพเกิน) + `LOGO_RULE` (ห้ามเจนโลโก้เอง · ห้ามตีความว่า Bite Me Baby เป็นร้านขนมหวาน — สรุปประเภทจากชื่อเมนู) · ส่งเป็น `role:'system'` ใน chat path + prepend ใน images-API path · ตัด "ร้านของหวาน" ออกจาก presets ทุกหมวด
- **JSON Payload:** รับ `menu_name`/`category`/`container_type`/`texture_keywords` · แอดมินส่งผ่าน `buildStudioPayload()` (จับคู่หมวด: ของทอด/เครื่องดื่มเย็น/เบเกอรี่/สลัด/ข้าวหน้า → container + texture อัตโนมัติ)
- **ลบพื้นหลัง (Segmentation):** เรียก BEN2 ภายนอก (primary) ใน EF เฉพาะ `studio` · ถ้าไม่ตั้ง secret `BEN2_ENDPOINT` (±`BEN2_API_KEY`) หรือพัง = `fallback:'manual'` (แอดมินตัดเอง) · ห้ามบล็อกการเจน · **TODO(owner): ตั้ง BEN2 secret + ยืนยัน contract**
- **Post-process (client):** `finalizeStudioImage()` = trim โปร่งใส → resize+pad กึ่งกลาง 1024×1024 + margin เท่ากัน → webp โปร่งใส (quality 0.85 เป้า ≤500KB) → อัปโหลดทับ `ai-generated/studio/` · ลบต้นฉบับผ่าน `removeGeneratedByUrl()`
- **กฎลายน้ำ:** `applyBrandWatermark` — `mascot='none'` = คืนภาพเดิม ไม่วาดโลโก้/ข้อความ (ไม่ใช้มาสคอต = ไม่ใช้ลายน้ำทั้งหมด) · โลโก้จากระบบ `/Logo_Sticker_Circle.webp` เท่านั้น
- **UI:** เพิ่มกล่อง "รายละเอียดเพิ่มเติม (Studio)" เฉพาะ `genKind==='studio'` เหนือปุ่มสร้างภาพ (ทั้ง `AdminMarketing` + `ContentTab`) + สถานะขั้นตอน (ลบพื้นหลัง/ตัดขอบ/แปลง webp) ใน `genStatus` เดิม ไม่รื้อ layout
- **ไฟล์:** `supabase/functions/image-gen/index.ts` · `src/lib/aiImageStudio.ts` · `src/components/admin/ContentTab.tsx` · `src/pages/admin/AdminMarketing.tsx` · เทสใหม่ `src/__tests__/r130StudioPipeline.test.ts` · อัปเดต `r47AiStudio.test.ts` (ยืนยัน helper ใหม่)
- **ประตู (gates 4/4):** `tsc --noEmit` 0 · `npm run lint` OK · `vitest run` **265 ไฟล์/3,073 tests PASS** · `npm run build` PASS
- **Deploy + verify:** `supabase functions deploy image-gen` exit=0 (v28) · **ledger 001–234 local=remote (ไม่มี drift/ช่องว่าง)** · **R138 smoke จริง ALL_PASS** (`e2e/_r138StudioSmoke.cjs` → `e2e/_r138_studio_smoke.json`): status 200 · โมเดล `qwen/qwen-image-2.1-pro [images-api]` · `bg_removed=false` · `fallback=manual` (BEN2 ไม่พร้อม) · `newFields=true` · อัปโหลด `ai-generated/studio/` แล้วลบทิ้ง (cleanup DELETED) — พิสูจน์ EF รุ่นใหม่รับ JSON payload + คืน bg_removed/fallback จริง
- **ไม่มี migration ใหม่** (คงสถาปัตยกรรม storage/flow เดิม) · **BEN2 secret ยังไม่ตั้ง** (`BEN2_ENDPOINT`/`BEN2_API_KEY`) → fallback=แอดมินตัดเอง (TODO owner)
- **LIVE_TEST_PENDING (Owner):** `/admin/marketing` Studio → เจนภาพเมนู → กล่องเสริมโผล่เฉพาะ studio + สถานะลบพื้นหลัง + อัลบั้มมี webp โปร่งใส 1024 (ถ้า BEN2 พร้อม) / ขาวรอตัดเอง (ถ้าไม่พร้อม) · mascot=none = ไม่มีลายน้ำ

## R137 — 2026-11-28 — ไอคอน "B" สีส้ม → โลโก้จริง (favicon/apple-touch/PWA ตาม brandLogoUrl)

- **ปัญหา:** favicon/apple-touch/PWA icon ยังเป็น "B" สีส้ม (`public/favicon.svg`, `pwa-192/512x*.png`) — แอดมินแก้โลโก้แล้วไม่เปลี่ยน
- **แก้:** `lib/runtimeBrandIcons.ts` (applyRuntimeBrandIcons + buildRuntimeManifest) ตั้ง favicon + apple-touch-icon + PWA manifest (blob) ตาม `brandLogoUrl` ตอน runtime · `components/RuntimeBrandIcons.tsx` วางใน App · `index.html` default เป็น `/Head Logo.webp`
- **ผลลัพธ์:** แอดมินแก้โลโก้ที่ "องค์กรและแบรนด์" ครั้งเดียว → ทุกไอคอนอัปเดตตาม ไม่ต้อง rebuild (installed PWA เปลี่ยนตอน reinstall)
- **Tests (gates 4/4):** lint 0 (658 ไฟล์) · vitest **264 files/3,060 tests** 0 fail · tsc+build 0 · PUSHED

## R136 — 2026-11-28 — Header โลโก้/ชื่อ + ฮีโร่หน้าแรก (ตัดฮาร์ดโค้ด) + แก้แท็บแบรนด์ stuck

- **ปัญหา 1:** `Header.tsx` ฮาร์ดโค้ด `/Head Logo.webp` + "Bite Me Baby" · **ปัญหา 2:** `AdminBrands` import `useEffect` แต่ไม่เรียก → `loading` ค้าง true → แท็บ "องค์กรและแบรนด์" กดอะไรไม่ตอบ · **ปัญหา 3:** ข้อความ hero ฮาร์ดโค้ดใน `FoodTheater.tsx`
- **แก้:** เพิ่ม `brandLogoUrl` + `hero` (HeroConfig/parseHeroConfig) ใน platformConfig · hydrate จาก `brands.logo_url_icon` + `business_settings.hero_config` · `Header`/`FoodTheater` อ่านจาก config (ห้ามฮาร์ดโค้ด) · เพิ่ม mount effect ใน `AdminBrands` · UI ใหม่ `HeroSettingsPage` (แท็บ "🎭 ฮีโร่หน้าแรก" ใน ตั้งค่าร้าน) + รูป hero ใหญ่
- **Tests (gates 4/4):** lint 0 · vitest **263 files/3,057 tests** 0 fail · tsc+build 0 · PUSHED
- **LIVE_TEST_PENDING (Owner):** ทดสอบแท็บแบรนด์ + ฮีโร่หน้าแรก + ไอคอนบนไลฟ์แชท

## R135 — 2026-11-28 — คืน `standard` + ทดสอบ 082 (ปัญหาที่เบอร์ 081 ไม่ใช่โค้ด)

- **หลักฐาน:** Owner เปลี่ยนเบอร์แล้วข้อความถึง → ระบบส่งได้จริง · เบอร์ 081 ลงทะเบียน 2 ยูซเซอร์ = ปัญหาฝั่งเบอร์/บัญชี
- **ปรับเครดิตคืน:** secret `SMS_MESSAGE_TYPE=standard` = 201 (1 เครดิต) · evidence `e2e/_r135_standard_082.log`
- **ทดสอบ 082-637-8546:** `sms-send` 200 · `credits_used:1` · `queued` · ข้อความ 56 ตัว 1 ท่อน
- **LIVE_TEST_PENDING (Owner):** ยืนยันว่า 082 ได้รับ SMS · PUSHED (`96a289c`)

## R134 — 2026-11-28 — SMS_MESSAGE_TYPE → `superfast` (แก้ OTP ไม่ถึงมือถือ)

- **ต้นตอ:** การส่งถึงที่ยืนยันจริง (2026-10-07) ใช้ `superfast` · รอบ 8i เปลี่ยน `standard` เพื่อประหยัดแต่ไม่มีหลักฐานว่าถึงหลังเปลี่ยน → `standard` เสี่ยง DND/หน่วง
- **Fix:** set secret `SMS_MESSAGE_TYPE=superfast` (Management API `POST /secrets` = 201 · `PATCH` ใช้ไม่ได้ = 404) · evidence `e2e/_r134_superfast.log`
- **Verify:** `otp-send` 200 `ok:true` · ส่งจริงถึงเบอร์ 081***992
- **ต้นทุน:** 3 เครดิต/ข้อความ (เหลือ ~476 ≈ 158 ครั้ง)
- **Tests:** lint 0 · ไม่มี src เปลี่ยน · PUSHED (`5ec618e`)
- **LIVE_TEST_PENDING (Owner):** ยืนยันว่าได้ SMS

## R133 — 2026-11-28 — OTP SMS 1 ท่อน: ย่อข้อความ 89→56 ตัว (แก้ SMS ไม่ถึง)

- **ต้นตอ:** ข้อความ OTP 89 ตัว (ไทย UCS-2 = 70 ตัว/ท่อน) = 2 ท่อน → carrier ตัดค้าง · ข้อความสั้น 17 ตัว 1 ท่อน ผ่าน `queued` · เครดิต 476 พอ · sender `SMSOTP` · type `standard`
- **Fix:** `otpSmsMessage()` ย่อเป็น 56 ตัว = 1 ท่อน + regression test (≤70) · deploy `otp-send` exit=0
- **Verify:** `otp-send` 200 `ok:true` (รอบแรก 502 ชั่วคราวจาก provider → retry ผ่าน) · ส่งจริงถึงเบอร์ 081***992
- **Tests (gates 4/4):** lint 0 · vitest **263 files/3,051 tests** 0 fail · tsc+build 0 · PUSHED (`1c590e5`)
- **LIVE_TEST_PENDING (Owner):** ขอ OTP ใหม่แล้วดูว่าถึงมือถือ

## R132 — 2026-11-28 — OTP UX: ปุ่มส่งซ้ำ + ตัวนับ 30 วินาที + error จริง (ไม่กลืนเป็น generic)

- **อาการ:** Owner แจ้ง "OTP ไม่ส่ง + ไม่มีปุ่มกดส่งซ้ำ" — ตรวจพบว่าระบบ **ส่งจริง** (`sms-send` → thsms_org 200 `credits_used:1, status:queued` · `otp_challenges` มีแถว `phone_login` 03:17:18) → ปัญหาคือ **UI ไม่มีปุ่มส่งซ้ำ** และ error ถูกแปลงเป็น generic
- **Fix:** ① ปุ่ม "ส่งรหัสใหม่" + ตัวนับ 30 วินาที (กัน rate limit) ② โชว์ `ส่งไปที่ {masked}` ③ `readFunctionErrorCode()` + `describeOtpSendError/VerifyError` แปลง error code จริงเป็นข้อความไทย
- **Tests (gates 4/4):** lint 0 (653 ไฟล์) · vitest **263 files/3,050 tests** 0 fail · tsc+build 0 · PUSHED (`8c228c3`)
- **LIVE_TEST_PENDING (Owner):** ทดสอบขอ OTP + กดส่งซ้ำ

## R131 — 2026-11-28 — MIGRATION 234: otp_challenges รับ `phone_login` (ปิดปัญหา OTP ไม่ส่ง + ไม่มีช่องกรอกรหัส)

- **Root Cause:** `122_otp_challenges.sql:27` CHECK รับแค่ `('quick_login','guest_checkout')` — R130 เพิ่ม `phone_login` ใน EF แต่ไม่มี migration → insert ชน **23514** → `otp-send` 503 `ERR_OTP_STORE_FAILED` → UI generic error + `phoneOtpSent` ไม่เป็น true = ไม่มีช่อง OTP
- **วิธีวินิจฉัย (probe ไลฟ์ ไม่ใช่การเดา):** หักล้าง verify_jwt (platform ถึง handler 400) · หักล้าง service-key (sms-send auth ผ่าน · `bmb_backend_*` ว่างแต่ fallback ได้คีย์ถูก) · `otp_challenges` ไม่มีแถว `phone_login` · node probe ได้ 503 + detail `23514`
- **Fix:** `234_otp_purpose_phone_login.sql` drop+create CHECK รับ 3 ค่า (RLS/REVOKE/index คงเดิม) · apply = 201 · constraint ยืนยันครบ
- **Ledger:** repair 234 + `migration list` = **234/234 Local=Remote** (ไม่มี drift)
- **Verify:** probe เปลี่ยน 503 → **502 ERR_SMS_SEND_FAILED** (insert ผ่าน) · ลบแถวทดสอบแล้ว
- **Tests (gates 4/4):** lint 0 (653 ไฟล์) · vitest **263 files/3,050 tests** 0 fail · tsc+build 0
- **New files:** `supabase/migrations/234_otp_purpose_phone_login.sql` · `e2e/_r131ApplyMigration234.cjs` · `e2e/_r131LedgerRepair234.cjs` · PUSHED (`a4498a0`)
- **LIVE_TEST_PENDING (Owner):** OTP login ด้วยเบอร์จริง

## R130 — 2026-11-28 — PHONE NUMBER MANAGEMENT + OTP LOGIN: เพิ่มเบอร์ในโปรไฟล์/แอดมิน + OTP เข้าสู่ระบบด้วยเบอร์ (ปรับของที่มีอยู่ ไม่แตะ/ซ้ำ)

- **UI เพิ่มเบอร์ใน ProfilePage:** การ์ด "📱 เบอร์โทรศัพท์" ใหม่ — `src/lib/phoneProfile.ts` (validate ไทย→E.164 · `supabase.auth.updateUser({ phone })` เข้า `auth.users.phone` จริง · fallback `user_metadata.phone` เมื่อ Phone Provider ไม่พร้อม) — เดิม ProfilePage แสดงเบอร์แต่แก้ไม่ได้
- **AdminCustomers แก้เบอร์เองได้:** ปุ่ม 📱 ต่อแถว → inline edit + บันทึกผ่าน `updateCustomerPhone` (RLS เดิมบังคับ) — เดิมได้แค่ลบ
- **Phone OTP login (ปรับ tab เดิม):** tab "เบอร์โทร/รหัสผ่าน" เดิม เพิ่มขั้น OTP ก่อน login — `otp-send` EF (purpose `phone_login` ใหม่ใน VALID_PURPOSES + OtpPurpose type) → `otp-verify` EF ใหม่ (reuse `consumeOtpChallenge` จาก `_shared/otpVerify.ts` — ไม่ duplicate) → `loginByPhone` เดิม — ไม่ได้สร้าง tab/หน้าใหม่
- **EF Deploy:** `otp-send` + `otp-verify` exit=0 (`e2e/_r130_deploy_otp.log`) · probe หลัง deploy = 400 `ERR_OTP_NOT_FOUND` สำหรับโค้ดปลอม = live + สาย verify ทำงาน
- **Tests (gates 4/4):** lint 0 (653 ไฟล์) · vitest **263 files/3,050 tests** 0 fail · tsc+build 0 · PUSHED (`ac32e42`)
- **New files:** `src/lib/phoneProfile.ts` · `supabase/functions/otp-verify/index.ts` · `e2e/_r130DeployOtpFns.cjs` · `e2e/_r130OtpVerifyProbe.cjs`
- **LIVE_TEST_PENDING (Owner):** /profile เพิ่มเบอร์ · /admin/customers แก้เบอร์ · เข้าสู่ระบบแท็บเบอร์โทร ขอ OTP → ใส่ 6 หลัก → เข้าสู่

---

## R129 — 2026-11-27 — DEPLOY EF image-gen (4 kinds incl. studio): แก้ "สร้างไม่สำเร็จ: ERR_INVALID_KIND" บน production + เทสครบ + migration ledger ตรง prod

- **Root Cause (deploy drift):** commit `ee660ea` เพิ่ม kind `studio` พร้อมกันทั้ง frontend + EF แต่ช่องทาง deploy ต่างกัน — frontend (Cloudflare Pages auto จาก main) ขึ้นแล้ว ส่วน Edge Function ต้อง deploy มือ (CI ไม่มี job deploy functions) → production EF ยังเป็นรุ่น 3 หมวด (menu/promo/festival) ขณะ frontend ส่ง `kind:'studio'` = 400 `ERR_INVALID_KIND` (`index.ts:122`) — พิสูจน์ด้วย live probe ก่อน deploy: studio→`ERR_INVALID_KIND` ส่วน promo→`ERR_MISSING_SUBJECT` (sanity ผ่าน = ระบบปกติเฉพาะหมวดใหม่)
- **Deploy:** `supabase functions deploy image-gen` exit=0 — **ไม่แตะ secret ใด ๆ** (IMAGE_GEN_MODELS/IMAGE_GEN_MODEL คงค่าเดิม · สคริปต์ r55 เก่าที่ตั้งลำดับโมเดลย้อนห้ามใช้)
- **Verify 3 ชั้น:** ① version probe หลัง deploy = `NEW_DEPLOYED` (studio ผ่าน kind+style แล้วโดน `ERR_MISSING_SUBJECT` จาก subject ว่างที่ตั้งใจ = 0 cost ไม่เปลืองเครดิต) ② smoke จริงครบโซ่ = เจนภาพ studio สำเร็จ 200 · โมเดลจริง `qwen/qwen-image-2.1-pro [images-api]` · อัปโหลด `bmb-images/ai-generated/studio/` ถูกอัลบั้ม · **ไฟล์ทดสอบลบทิ้งทันที** (HEAD ยืนยัน 404) ③ negative control หมวดปลอมถูกปฏิเสธเหมือนเดิม
- **Tests (gates 4/4):** lint 0 (brandNameGuard OK) · vitest **263 files/3,050 tests** 0 fail · tsc+build 0 · **Migration ledger = MATCH** local 233 ⟷ remote 233 (001–233 · localOnly/remoteOnly = [] · ไม่ต้อง repair) · PUSHED (`ab388db`)
- **New files:** `e2e/_r129DeployImageGen.cjs` · `e2e/_r129ImageGenKindProbe.cjs` · `e2e/_r129ImageGenStudioSmoke.cjs` · `e2e/_r129MigrationLedger.cjs` + evidence `_r129_deploy_imagegen.log` · `_r129_imagegen_probe.json` · `_r129_studio_smoke.json` · `_r129_migration_ledger.json`
- **LIVE_TEST_PENDING (Owner):** `/admin/marketing` → หมวด "ภาพเมนูอาหาร (Studio)" → สร้างภาพ → ต้องสำเร็จ (ปิดอาการในภาพหน้าจอ 22:48 น.)

---

## R128 — 2026-11-27 — THEATER MODE BADGES: ประเภทเมนู + ปฏิทินมุมรูป + "ยังไม่ลงปฏิทิน" (ของแอดมินก็ขึ้นครบ)

- **Root Cause:** การ์ดเธียเตอร์มีของพร้อมใช้อยู่แล้ว (R48 `ScheduleDateBadge` มุมขวาบน + pill "📅 สั่งล่วงหน้า") แต่ **ไม่ทำงานกับของแอดมินเลือก** เพราะ (1) `FoodTheater` ป้อน `scheduledDate = undefined` ตลอด (`_theaterItem ? undefined : schedule[p.id]`) และ (2) synthetic product ไม่สืบทอด `available_preorder/available_same_day/is_preorder` → pill ประเภทไม่ขึ้น · logic "ยังไม่ลงปฏิทิน" มีแค่ใน toast ตอน add() ไม่ได้แสดงบนการ์ด
- **Fix (3 ไฟล์):**
  1. `src/components/theater/FoodTheater.tsx` — picks mapping resolve เมนูจริงจาก `product_id` แล้วสืบทอด `available_preorder/available_same_day/is_preorder` + เก็บ `_realProduct` (title/caption/image ยังเป็นโทนแอดมิน) · render ป้อน `scheduledDate = schedule[_realProduct.id]` (ตัด hack เดิม) — เมนูที่ผูกจริงและลงปฏิทินแล้วจึงได้ปฏิทิน
  2. `src/components/theater/TheaterCards.tsx` — helper ใหม่ `ModeCornerBadge` (export) มุมเดิมของทั้งสองการ์ด: มีวัน → `ScheduleDateBadge` (มาตรฐาน /menu) · พรีออเดอร์ไม่มีวัน → pill "📅 ยังไม่ลงปฏิทิน" (โทนเทา) · เซมเดย์ → pill "⚡ ส่งวันนี้" (เขียว) · mode null → ไม่ป้าย — ใช้ `deriveOrderMode` canonical (OD-3/OD-5) ส่วนปุ่ม R44 คงเดิมทุก assertion
  3. `src/__tests__/r128TheaterModeBadges.test.ts` (ใหม่, 7 tests) — render test ผ่าน `React.createElement` (vitest include ไม่รับ .tsx) + source guards: mapping สืบทอดสิทธิ์, scheduledDate จากปฏิทินจริง, การ์ดทั้งสองใช้ ModeCornerBadge
- **Gates:** tsc 0 · lint OK · vitest 263 files/3,050 tests PASS · build PASS (CSS `index-qVRAxP80.css`) · PUSHED
- **Note:** ของแอดมินที่ไม่ผูก product_id ยังไม่มี badge (โครงสร้างยังไม่รู้ประเภท) · LIVE_TEST_PENDING (Owner visual บน /shop)

---

## R127 — 2026-11-27 — TOGGLE TRACK HEIGHT 14px → 20px (Owner visual tune หลัง R126 ขึ้นจอจริง)

- **Context:** R126 ทำให้ค่า height มีผลจริงครั้งแรก (หลัง exempt 48px touch target) — Owner เห็นของจริงบน production แล้วสั่ง "เตี้ยไป ใช้ 40×20 + จุด 10×10"
- **Fix (2 ไฟล์):**
  1. `src/index.css` — `.bmb-toggle-track` `height: 14px → 20px` (knob 10×10, `translateX(26px)`, มุม 3px/2px, carve-out `min-height:0` คงเดิม)
  2. `src/__tests__/theaterMenuControl.test.ts` — assertion `height: 20px`
- **Gates:** tsc 0 · lint OK · vitest 262 files/3,043 tests PASS · build PASS (CSS `index-C-YvGDxU.css`) · PUSHED
- **LIVE_TEST_PENDING:** Owner visual — console ควรได้ `40px×20px · knob 10px`

---

## R126 — 2026-11-27 — TOGGLE HEIGHT FIX: EXEMPT FROM GLOBAL 48px TOUCH TARGET (root cause ของ "แก้แล้วไม่เปลี่ยน" ตลอดวัน)

- **Root Cause:** `index.css` Phase 3.3 global touch-target rule `button, .btn, [role="button"] { min-height: 48px; min-width: 48px }` (บรรทัด ~2212) clamp ความสูง track ที่เป็น `<button role="switch">` → **height ที่แก้ทุกครั้ง (R122 18px → R124 9px → R125 4.5px) ถูก min-height 48px ทับจนกรอบ render เป็น 40×48 ตลอด** ส่วน knob เป็น `<span>` ไม่ตรง selector จึงเปลี่ยนจริง (14→5→7.5) — อธิบายภาพหน้าจอทั้งหมด (ก้อน 40×48 + จุดเล็ก) และ "hard refresh เท่าไรก็เหมือนเดิม" (CSS ใหม่มาถึงตลอด ปัญหาคือ cascade ไม่ใช่ cache/deploy) · test เดิมอ่าน source ไฟล์ (`index.css?raw`) จึงผ่านทั้งที่ computed ≠ 4.5
- **Fix (2 ไฟล์):**
  1. `src/index.css` — (a) carve-out หลัง block touch-target: `.bmb-toggle-track { min-height: 0; min-width: 0 }` (specificity class ชนะ `button` element; `[role="button"]` ไม่ match เพราะ role="switch") → ค่า height ที่แต่งมีผลจริง (b) ค่าสุดท้าย: track `40×14px`, knob `10×10px` (`top:50%` จัดกึ่งกลาง), `translateX(26px)` = 40−10−2−2
  2. `src/__tests__/theaterMenuControl.test.ts` — อัปเดต assertion: `height: 14px`, knob `10×10px` + เพิ่ม **root-cause lock** `min-height: 0` (กันกฎ 48px กลับมาทับ)
- **Gates:** tsc 0 · lint OK · vitest 262 files/3,043 tests PASS · build PASS (CSS `index-014Ka3If.css`) · PUSHED
- **Note:** diagnostics ยืนยันด้วย console ฝั่ง production: `track 40×48 · knob 7.5` ตรงกับ root cause เป๊ะ · LIVE_TEST_PENDING (Owner visual — toggle 40×14 + knob 10×10 จะขึ้นจอจริงหลัง deploy)

---

## R125 — 2026-11-27 — TOGGLE: KNOB +50% / TRACK HEIGHT −50% (ทุกตัวที่มี)

- **Root Cause:** หลัง R124 ลด toggle เตี้ยลง (track 9px, knob 5px) → knob เล็กเกินไป ต้องการ knob ใหญ่ขึ้น + กรอบ (track) บางลง
- **Fix (2 ไฟล์, ครอบคลุม ToggleSwitch ทุกตัวที่ใช้ `.bmb-toggle` ทั้งแอป):**
  1. `src/index.css` — `.bmb-toggle-knob` `5×5 → 7.5×7.5px` (+50%) · `top: 2px → 50%` + `translateY(-50%)` (จัดกึ่งกลางแนวตั้ง) · `.bmb-toggle-track` `height 9 → 4.5px` (−50%) · `.is-on .bmb-toggle-knob` `translateX(31 → 28.5px)` (40−7.5−2−2) — คงมุม 3px/2px
  2. `src/__tests__/theaterMenuControl.test.ts` — `height: 4.5px` + เพิ่ม assertion knob `7.5px` (width/height)
- **Gates:** tsc 0 · lint OK · vitest 262 files/3,043 tests PASS · build PASS
- **Note:** knob 7.5px > track 4.5px (ตั้งใจ — knob ใหญ่กว่ากรอบบาง) · LIVE_TEST_PENDING (Owner visual)

---

## R124 — 2026-11-27 — THEATER MENU CONTROL: MOVE TO /admin/products + TOGGLE HEIGHT −50%

- **Root Cause:** กล่อง `TheaterMenuControl` ถูกวางไว้บนหน้าแรก `/shop` (`HomePage.tsx`) ทั้งที่เป็นกล่องควบคุมของฝ่ายแอดมิน → เจ้าของร้าน/แอดมินหาไม่เจอและสับสนกับช่อง "🎭 Theater Carousel" ในฟอร์ม `/admin/media-portfolio` (คนละตัวกัน — อันหลัง เป็น `<input type="checkbox">`)
- **Fix (4 ไฟล์):**
  1. `src/pages/HomePage.tsx` — ลบ import `TheaterMenuControl` + ลบ render `<TheaterMenuControl products={products} />` ออกจากหน้า `/shop` (คง `products` ส่วนอื่นไว้ครบ)
  2. `src/pages/admin/AdminProducts.tsx` — เพิ่ม import + render `<TheaterMenuControl products={products} />` **ก่อน** `<HomePopularManager>` (คือเหนือแผง 🔥 เมนูยอดนิยม หน้าแรก) → กล่องอยู่ในหน้า `/admin/products` เท่านั้น
  3. `src/index.css` — `.bmb-toggle-track` `height 18px → 9px` (ลด 50%) · `.bmb-toggle-knob` `14×14 → 5×5` · `translateX(22px) → 31px` (40−5−2−2) · เงา `0 2px 6px → 0 1px 3px` — คงมุม 3px/2px (ไม่ใช่วงกลม/แคปซูล)
  4. `src/__tests__/theaterMenuControl.test.ts` — อัปเดตข้อตกลง: control อยู่ใน `AdminProducts` ก่อน `HomePopularManager` · `HomePage` ไม่มี `<TheaterMenuControl>` แล้ว · `height: 9px`
- **Gates:** tsc 0 · lint OK · vitest 262 files/3,043 tests PASS · build PASS · PUSHED (`1124b2f`)
- **Note:** role gate คงเดิม (admin/owner/manager) — หน้า `/admin/*` มี `AdminPage` gate อยู่แล้ว; `<input type="checkbox">` ปกติไม่ถูกแตะ

---

## R123i — 2026-11-27 — FLOATING AD: CONSOLIDATE TO SINGLE TOGGLE (ตัดสวิตช์ซ้ำซ้อน + ตัด race กระพริบ)

- **Root Cause:** Floating Ad มีสวิตช์เปิด/ปิด **2 ตัวซ้อนกัน** คนละคีย์ใน `business_settings` — ① `floating_ad_enabled` (kill switch ใน AdminSettings, testId `floating-ad-toggle`) และ ② `floating_ad_config.enabled` (master ใน FloatingAdTab) · `FloatingAdBanners` มี `useState(true)` แล้วค่อย fetch `floating_ad_enabled` แบบ async → รอบแรก render ก่อนเสมอ แล้วค่อยหาย = **กระพริบตอนโหลด** · ถ้าตั้งสองตัวไม่ตรงกัน = ปิดแล้วโผล่อีก
- **Fix (single source = `floating_ad_config.enabled`):**
  1. `src/components/home/FloatingAdBanners.tsx` — ลบ `floatAdEnabled` state + kill-switch `useEffect` (async fetch `floating_ad_enabled`/`floating_ad_config`) · เปลี่ยน early-return เป็น `if (config?.enabled === false) return null` (เชื่อม config prop จาก HomePage) → ตัด default-true = หาย flash
  2. `src/pages/admin/AdminSettings.tsx` — ลบคาร์ด "Floating Ad Kill Switch" (`floating-ad-switch`/`floating-ad-toggle`) + ตัด `floating_ad_enabled` ออกจาก `TYPED_FORM_KEYS` → เหลือสวิตช์เดียวใน FloatingAdTab
  3. `src/pages/HomePage.tsx` — คง gate `floatingAdConfig.enabled` (บรรทัด 613) เป็น single source (ไม่เปลี่ยน)
  4. `src/lib/bmbAdminApi_settings.ts` — คง `getFloatingAdConfig` (อ่าน `floating_ad_config` เป็นหลัก, legacy `floating_ad_enabled` เป็น fallback migration ครั้งเดียว)
- **Gates:** tsc 0 · lint OK · vitest 3,029 PASS · build PASS

---

## R120 — 2026-11-27 — SECTION-FLOAT-MASCOT: POSITION:ABSOLUTE + FLOAT AMPLITUDE FIX (มาสคอตลอยพ้นออกจากเฟรมหัวข้อ)

- **Root Cause:** `.section-float-mascot` เป็น `display: inline-block` ใน normal flow ภายในกล่องหัวข้อ `<h2>/<h3 class="flex items-center">` — `animation: float` (`translateY(-10px)`) แกว่งแค่ในบรรทัดหัวข้อ (line-box) → ตอนลอยขึ้นถึงจุดสูงสุดส่วนบนของ badge ชนขอบหัวข้อแล้วถูกตัด ("ขาด" ตอนบน) — มันไม่สามารถ "ลอยออกนอกเฟรม" ได้เพราะถูกกักอยู่ในกล่องหัวข้อ
- **Fix (2 ไฟล์):**
  1. `src/index.css` — `.section-float-mascot`: เพิ่ม `position: absolute; right: 0; top: 50%; transform: translateY(-50%)` → badge ออกจาก normal flow ไม่ถูกจำกัดโดย line-box ของหัวข้อ; `@keyframes float` amplitude `-10px → -22px` ให้เห็นการลอยชัดเจนพ้นขอบหัวข้อ; ลบ duplicate `@keyframes float` (บรรทัด 358)
  2. **8 ไฟล์ heading containers** — เพิ่ม `relative` + `pr-10` (กันข้อความชน badge): `HomePage.tsx` (3 จุด: Popular/SameDay/PreOrder) · `CategorySections.tsx` · `MenuPage.tsx` · `ReviewPage.tsx` (2 จุด) · `PromotionStrip.tsx` · `VerifiedReviewsSection.tsx` · `ReviewCarouselSection.tsx`
- **Gates:** tsc 0 · lint OK · vitest 259 files/3,029 tests PASS · build PASS (PWA v1.3.0)
- **Test:** LIVE_TEST_PENDING (Owner visual test on production)

---

- **Backup gate:** no restorable backup existed (PITR off, backups=[]); created `supabase db dump --linked` → `D:\A PROJECT\backups\backup_pre233_2026-11-26.sql` (708,421 B · SHA-256 36209070…FF736); restore-tested on Docker postgres:16 (77 public tables).
- **Apply:** Owner `db push --include-all` created schema 219–228+233 (verified via fresh remote dump). **Ledger drift** (schema applied, `schema_migrations` blank) → `supabase migration repair --status applied 219 220 221 222 223 224 225 226 227 228 233` → `migration list` = 001–233 all applied, no gaps/dups.
- **Rules:** added UNIVERSAL_MASTER_AI_RULES §18 (Migration Ledger Integrity: prevent/diagnose/fix) + AI_ENTRYPOINT rule 20 + BMB_AI_WORKING_STATE §3.6.
- **Remaining:** live OCR/PO/GRN + regression (Owner). PITR disabled (Owner accepted manual dump).

## R111 — 2026-11-26 — PHASE 2 WP2: PO WORKFLOW RPC (MIGRATION 224) + API + DB INTEGRATION TESTS

## R118 — 2026-11-26 — PRODUCTION-FIRST POLICY ADOPTED + PHASE 2 HONEST STATUS

- **Owner Master Rule (Production-First):** no auto-staging; production = single real system; migration parity mandatory; incremental Expand-Migrate-Contract delivery; production writes/deploy need explicit Owner authorization; testing reported by type (no substitution, no skipped-E2E-as-pass); completion reported as 7 separate levels (never single "COMPLETE"); no endless development.
- **Phase 2 honest status:** Development Complete · Committed&Pushed (HEAD=origin/main=3b4349e) · Migration Ready (219-228, Docker replay 232 OK) · NOT deploy-approved · NOT deployed · NOT prod-smoke · NOT Owner-accepted. E2E (WP3/WP5) NOT proven (no test env by policy).
- **No deploy performed. Production ledger still 218. Tree clean.**

## R117 — 2026-11-26 — PHASE 2 WP9+WP10: FULL REGRESSION + READINESS/HANDOFF

- **WP9 Full regression:** Docker replay 001→228 `migrations=232 OK / 0 FAIL` + Phase 1 (124-213, 214-218) + Phase 2 (219-223, 224, 225, 226, 227/228) contracts ALL GREEN · vitest 256/3,014 · lint 0 · tsc 0 · build PASS
- **WP10 Readiness:** docs/PHASE2_READINESS_WP10.md (scope table, test evidence, security posture, remediations, known limitations, next steps) · WORKING_STATE handoff r14
- **Production:** NOT deployed (ledger 218) — separate Owner approval required
- **Known limitations:** WP3/WP5 E2E specs LIVE_TEST_PENDING (need staging + DB 219-228 + auth)

## R116 — 2026-11-26 — PHASE 2 WP7+WP8: PRICE HISTORY + PO DASHBOARD READ APIs (227/228) + DASHBOARD UI

- **Task:** PHASE2-WP7/WP8 (Owner Master Directive continuous execution)
- **Migrations 227/228 (TEST DB only):** get_purchase_price_history + get_po_dashboard — both SECURITY INVOKER (RLS m223 enforced, branch/tenant scoped). REMEDIATION: wrapped jsonb_agg subqueries (staged nested-aggregate/GROUP BY bug)
- **API + UI:** src/lib/bmbAdminApi_purchaseAnalytics.ts + types PurchasePriceHistory/PODashboard; src/pages/admin/PurchaseDashboardPage.tsx (KPI + action lists, real RPC) as first PurchaseHub tab
- **Tests:** DB e2e/contracts_wp7_wp8_227_228.sql 6 cases ALL PASS (INVOKER + RLS branch isolation price history + dashboard, admin cross-branch, filters) · static 5 + API 3 · wired replay
- **Gates:** replay 001-228 migrations=232 OK/0 FAIL + all contracts ALL GREEN · vitest 3,014 · lint 0 · tsc 0 · build PASS · production untouched (218)
- **Next:** WP9 (Full regression / security / performance)

## R115 — 2026-11-26 — PHASE 2 WP6: WAVG POSTING + REVERSAL (MIGRATION 226) + DB INTEGRATION TESTS

- **Task:** PHASE2-WP6 (Owner Master Directive continuous execution)
- **Scope:** Inventory integration — promote staged wp6 to migration 226 + DB tests (no new UI)
- **Migration 226 (TEST DB only):** calculate_grn_line_landed_cost + compute_grn_payload_hash + post_goods_receipt_line + post_goods_receipt + reverse_grn — FOR UPDATE lock order, WAVG from accepted_qty + landed cost, idempotency (key+payload hash / ERR_IDEMPOTENCY_CONFLICT / ERR_ALREADY_POSTED), line double-post guard, reversal positive-mirror + reversal_of (unique once) + itx type=out + correction entry, PO received/status transitions, audit
- **WP6 REMEDIATION:** removed non-existent has_staff_branch_scope; Asia/Bangkok date (m190 gate)
- **Tests:** DB e2e/contracts_wp6_226.sql 9 cases ALL PASS (post+WAVG stock24/wavg11, idempotent retry no double, hash conflict, already posted, staff role gate, reversal stock0/out/correction/orig reversed, double-reversal reject, line double-post guard) · static 10 · wired replay
- **Gates:** replay 001-226 migrations=230 OK/0 FAIL + phase1+phase2+wp2+wp4+wp6 ALL GREEN · vitest 256/3,006 · lint 0 · tsc 0 · build PASS · production untouched (218)
- **Next:** WP7 (Price History read API)

## R114 — 2026-11-26 — PHASE 2 WP5: GOODS RECEIVING UI + E2E SPEC

- **Task:** PHASE2-WP5 (Owner Master Directive continuous execution)
- **Scope:** GRN UI in existing PurchaseHub (no duplicate hub) — real WP4 API (migration 225), no mock
- **UI:** src/pages/admin/GoodsReceivingPage.tsx — select receivable PO → enter actual qty → auto good/rejected split → save draft → approve (inventory/admin) + detail modal; responsive
- **Nav:** AdminHubs.tsx — new "รับสินค้า (Goods Receiving)" tab
- **Tests:** src/__tests__/goodsReceiptsApi.test.ts 3 API-wiring tests PASS · e2e/goodsReceiving.spec.ts Playwright create→approve — LIVE_TEST_PENDING (staging + DB 225 + auth)
- **Gates:** tsc 0 · lint 0 · vitest 255/2,996 · build PASS · production untouched (218)
- **Next:** WP6 (WAVG posting/reversal + idempotency)

## R113 — 2026-11-26 — PHASE 2 WP4: GRN WORKFLOW RPC (MIGRATION 225) + API + DB INTEGRATION TESTS

- **Task:** PHASE2-WP4 (Owner Master Directive continuous execution)
- **Scope:** GRN Backend — promote staged wp4 to migration 225 + API + DB tests (UI = WP5)
- **Migration 225 (TEST DB only):** generate_grn_number (grn_number_seq + BKK) + create_grn_draft (partial/multi, over-receive guard cumulative committed, accepted+rejected=received, conversion/price/lot snapshot, inherited org, audit) + approve_grn (inventory/admin + draft gate) + has_org_row_scope in-body
- **WP4 REMEDIATION:** removed non-existent has_staff_branch_scope; Asia/Bangkok date (m190); create gate = is_staff OR is_inventory
- **API:** src/lib/bmbAdminApi_goodsReceipts.ts + types GoodsReceipt/Line/Form + GRNStatus
- **Tests:** DB e2e/contracts_wp4_225.sql 8 cases ALL PASS · static 8 · wired replay
- **Gates:** replay 001-225 migrations=229 OK/0 FAIL + phase1+phase2+wp2+wp4 ALL GREEN · vitest 254/2,993 · lint 0 · tsc 0 · build PASS · production untouched (218)
- **Next:** WP5 (GRN UI / E2E)

- **Task:** PHASE2-WP2 (Owner Master Directive 2026-11-26: "WP2 APPROVED TO START AFTER WP1 PUSH VERIFIED" → continuous execution)
- **Scope:** PO Backend จริง — promote staged `wp2_po_workflow_rpc.sql` เป็น migration 224 + TypeScript API + DB integration tests (UI = WP3)
- **Migration 224_purchase_order_rpcs.sql (applied to TEST DB only — production ledger stays 218):**
  - `generate_po_number()` — po_number_seq (m219) + format PO-YYYYMMDD-{seq:04d} + Asia/Bangkok date
  - `create_purchase_order(...)` — draft + lines, supplier active/conversion>0/qty>0 validation, price fallback last_approved_price, branch guard (ERR_FORBIDDEN_BRANCH), audit
  - `update_purchase_order(...)` — optimistic lock (p_version, ERR_VERSION_MISMATCH) + status gate (draft/submitted) + has_org_row_scope + audit
  - `submit_purchase_order(...)` — draft→submitted + line checks + audit
  - `approve_purchase_order(...)` — finance/admin only (ERR_FORBIDDEN_APPROVER) + submitted gate + writes supplier_products.last_committed_price (Owner B4) + audit
  - SECURITY DEFINER ตรวจ role + has_org_row_scope ภายในตัวเองทุก function (Owner C); GRANT EXECUTE authenticated
- **WP2 REMEDIATION:** ลบ `has_staff_branch_scope()` ที่ไม่มีอยู่ใน migration ใด (runtime defect ในตัว staged) — redundant กับ has_org_row_scope (m223); ใช้ Asia/Bangkok date แทน CURRENT_DATE (กัน m190 BKK gate)
- **API:** `src/lib/bmbAdminApi_purchaseOrders.ts` (create/update/submit/approve + reads ผ่าน supabase.rpc/tables จริง ไม่ mock) · types `PurchaseOrderHeader/Line/Form` + `POStatus` (แยกจาก legacy PurchaseOrder เดิม)
- **Tests:**
  - DB integration `e2e/contracts_wp2_224.sql` — 10 cases (number-gen, validation, optimistic lock, duplicate submit, invalid transition, role gate, branch scope, audit) ALL PASS บน real Postgres
  - Static `src/__tests__/contracts_224_po_rpcs.test.ts` — 17 tests PASS
  - Wired เข้า `e2e/ci/w2_fresh_replay_full.sh`
- **Gates (all green):** Docker replay 001→224 `migrations=228 OK / 0 FAIL` + phase1 + phase2(219-223) + wp2(224) contracts ALL GREEN · vitest 252 files/2,980 tests · lint 0 · tsc 0 · build PASS (PWA v1.3.0)
- **Next:** WP3 (PurchaseHub PO UI / E2E) — extend existing PurchaseHub (AdminHubs.tsx), real API, no mock

## R110 — 2026-11-26 — PHASE 2 WP1: SCHEMA MIGRATIONS 219-223 (REMEDIATED + OWNER ACCEPTED + COMMIT)

- **Task:** PHASE2-WP1-SCHEMA (Owner directive 2026-11-26: "WP1 REMEDIATION & SCOPE CORRECTION" → Final Reconciliation → "คอมมิทพุชให้ ผ่านเขียวหมด")
- **Scope:** WP1 = Schema/Constraints/Indexes/RLS/Contract เท่านั้น — Workflow RPCs ย้ายไป `supabase/staged_workflows/` (wp2/w4/w6/w7/w8, ไม่ apply)
- **Migrations 219-223 (additive, idempotent, NOT applied to production):**
  - 219 purchase_orders + purchase_order_lines + po_number_seq (contract PO-YYYYMMDD-{seq})
  - 220 goods_receipts + lines — idempotency_key + payload_hash (uq), reversal_of linkage (uq once, no-idem CHECK, no self-link), grl_acceptance_balance CHECK, ลบ price_variance generated col (DEFECT-1)
  - 221 purchase_price_history append-only (trigger + SELECT/INSERT grants), ลบ package_size (DEFECT-5), landed_cost นิยามใน COMMENT (DEFECT-4), +tenant_id/branch_id
  - 222 inventory_transactions ext (po_id/grn_id/grn_line_id/unit_cost/conversion_snapshot + COMMENT)
  - 223 RLS org/branch isolation — has_org_row_scope (platform/tenant/branch ตาม m065/071/088/090/146) + 17 policies
- **DEFECT-1..5 fixed & proven on real Postgres** (ตาม matrix §15.1 ใน `docs/PHASE2_DESIGN_REPORT.md`)
- **Gates (all green):** Docker replay fresh DB `OK=227 FAIL=0` (ledger 223 versions) + Phase 1 contracts (214-218) + regression 124-213 ALL GREEN · NEW `e2e/contracts_phase2_219_223.sql` 33 test IDs ALL PASS · static 6 files/132 tests (full suite 251 files/2,963 tests) · lint 0 · tsc 0
- **Fix during session:** replay grep extraction (NOTICE prefix) · test-count reconciliation 36→33
- **Blocked/next:** WP2 (ต้องได้ Owner อนุมัติแยก) — ดู `supabase/staged_workflows/README.md`

## R109 — 2026-11-25 r4 — LIVE TEST RESULTS + OWNER DECISIONS (E/F LIVE_VERIFIED, G/H PARTIAL, C-1..C-6 RESOLVED, OMISE RESOLVED)

**Status:** CODE_CLOSED + GATES PASS — All gates green: lint OK, tsc 0, vitest 2830 tests (245 files). Contract suite 67 files ALL GREEN.

### Live Test Results (2026-11-25):

| Group | Tests | Result | Details |
|-------|-------|--------|---------|
| **E** (Rider History + Maps) | 7 | ✅ **LIVE_VERIFIED** | E-1..E-6 PASS. OSM fallback verified. E-7 diagnostic. |
| **F** (Background Music + Mascot + OAuth) | 7 | ✅ **LIVE_VERIFIED** | F-1..F-4, F-7 PASS. F-5, F-6 legacy verified. |
| **G** (Marketing + Studio + Floating Ad) | 7 | â¸ï¸ **PARTIAL** | G-1..G-5 PASS (5 tests). G-6, G-7 pending. |
| **H** (FB Cart Bridge) | 6 | â¸ï¸ **PARTIAL** | H-3..H-6 PASS (4 tests). H-1, H-2 pending. |
| **I** (Server Cart + FB IAB + 1 Reply) | 8 | â¸ï¸ **PAUSED** | Critical path, awaiting Owner test. |

### Owner Decisions — C-1..C-6 RESOLVED (2026-11-25):

| Conflict | Decision | Implementation |
|----------|----------|----------------|
| **C-1** Pre-order cutoff vs Same-day | Same-day = 24h ordering; Pre-order cutoff for delivery only | Logic already supports both |
| **C-2** Multi-branch zone overlap | First-registered branch wins | Deterministic assignment via registration timestamp |
| **C-3** Coupon stacking | Approved — implement min-order/max-discount/per-user limits | Add to promotion schema |
| **C-4** Vote rewards points | **Vote gives points** — update m208 to write points_ledger | Migration needed for points_ledger entry |
| **C-5** CRM consent granularity | **Add granularity** — winback/birthday/channel sub-fields | Schema migration for consent sub-fields |
| **C-6** Floating ad vs Mascot | **Already fixed** in layout | Mascot repositioned; Floating ad z-index managed |

### Omise TEST Card — RESOLVED:
- Not a blocker. Stripe QR = primary payment, Omise = fallback.

### Verification:
- `npx vitest run` — 2830 tests PASS (245 files)
- `npm run lint` — OK
- `npx tsc --noEmit` — 0 errors

### Next Steps (per Owner order):
1. Owner audit review of 67 contract files
2. Complete Live Test Groups G-6, G-7, H-1, H-2, I-1..I-8
3. Owner Gate Phase 1 → Phase 2
4. Phase 1-6 all PAUSED per Owner order

---

### R108 — 2026-11-25 r3 — CONTRACT AUDIT CLOSURE 124-213 COMPLETE (15 FILES, 311 TESTS ALL GREEN)

**Status:** CODE_CLOSED + GATES PASS — 15 new contract test files covering 28 remaining migrations (179, 181-189, 191-207, 211-213) all passing (311 tests). Combined with existing 52 contract files = 67 files ALL GREEN (0 FAIL) on fresh DB.

### Contract Test Files Created (15 files, 311 tests):
1. `contracts_179_notification_hub.test.ts` (24 tests) — channel_identities + notification_outbox + 4 RPCs + feature flags + bmb_notify_http
2. `contracts_181_186_promotions.test.ts` (13 tests) — addon margin rules + promotions BKK date gates
3. `contracts_182_188_messages.test.ts` (40 tests) — order messages + notifications + rider notify + dedup
4. `contracts_189_197_rider_fallback.test.ts` (24 tests) — claim fallback + rider loop fix
5. `contracts_191_kitchen_bkk.test.ts` (13 tests) — kitchen BKK date functions
6. `contracts_192_193_crm.test.ts` (22 tests) — CRM automation + consent
7. `contracts_194_195_payment.test.ts` (10 tests) — payment void enum + close-on-cancel
8. `contracts_196_206_media_buckets.test.ts` (13 tests) — background_music + mascot bucket policies
9. `contracts_198_200_reviews.test.ts` (23 tests) — review moderation + verified rules + anon read behavior
10. `contracts_201_202_theater.test.ts` (14 tests) — theater carousel + approval_id on promotions
11. `contracts_203_204_ai_memory.test.ts` (29 tests) — AI grounding + user_post_context + order memory + review_content sync
12. `contracts_205_social_actions.test.ts` (16 tests) — cancel_order_as_customer + social_timeline_for_web
13. `contracts_207_211_rider_history.test.ts` (21 tests) — my_deliveries v3 dates + v3-fixed RETURN fix
14. `contracts_212_delivery_sync_hop.test.ts` (26 tests) — preparing -> ready_for_dispatch hop + ERR_KITCHEN_NOT_READY guard (3 RPCs)
15. `contracts_213_cart_payload.test.ts` (6 tests) — cart_sessions payload + select_own RLS

### Key Patterns Enforced:
- Every test file = `BEGIN ... ROLLBACK` single transaction, runs on fresh DB, no new shims
- `?raw` import with flexible substring/regex matching (handles truncation)
- Fixture: auth.users → trigger `handle_new_user` (006) creates profile `customer`; role upgrade via `UPDATE profiles` BEFORE setting JWT (guard 014 bootstrap)
- `set_config('request.jwt.claims', ..., true)` persists for entire transaction
- `now()` = transaction timestamp; test trigger updated_at requires separate DO blocks (2 transactions)
- GRANT/REVOKE don't affect superuser; test role permissions via `SET LOCAL ROLE anon/authenticated`
- PRE_ORDER fixtures need `dropoff_detail` + real `delivery_round_id` + `pre_order_cutoff` '23:59'
- Time comparisons via `LIKE 'HH:MM%'` (format 15:00:00)
- 148 supersedes 145 (`same_day_cutoff` = DROPPED); 198/199 supersede 157 (`reviews_anon_read` = DROPPED) — tests pin current state
- NEVER call `bmb_tick_http` real (production EF) — verify function exists only

### Verification:
- `npx vitest run src/__tests__/contracts_*.test.ts` — 15 test files, 311 tests PASS
- All 15 files follow atomic execution (one file at a time), no macro-prompts, no placeholders
- Documentation synchronized per Protocol §0.3: MASTER_STATUS, WORK_QUEUE, AI_WORKING_STATE, CHANGELOG updated

### Next Steps (per Owner order via commit 9221626):
1. Owner audit review of 67 contract files
2. Live Test Groups E, F, G, H, I (35 cases total) — Sprint: F+E week 3-4 → G+H week 5-6 → I week 7-8
3. WAIT for Owner Gate Phase 1 → Phase 2 after I-1/I-2 pass
4. Phase 1-6 all PAUSED per Owner order

---

### R107 r2 - Lint fix (commit 1c2f749 "Edit doc BOM") - CI GREEN AGAIN
- Root cause 1: UTF-8 BOM on BMB_AI_WORKING_STATE / BMB_CHANGELOG / BMB_MASTER_STATUS / BMB_WORK_QUEUE (PowerShell Set-Content -Encoding UTF8 always adds BOM in PS 5.1) - rewritten without BOM via Node fs
- Root cause 2: Admin_User_Manual_TH.md foreign chars 5 spots (Arabic/Chinese/Hebrew/Chinese = การ์ด/ตามเวลา/ยกเลิก/คัดกรอง) - fixed to proper Thai
- Gates after fix: lint OK (languageSanity 2,054 files clean) - tsc 0 - vitest 230 files/2,519 tests PASS
- New rule: never write .md via PowerShell Set-Content (BOM); use Node fs or Write tool - languageSanity rejects BOM/foreign chars

## R106 — 2026-11-25 — PHASE 1 (Smart Ingredient Foundation) + CONTRACT AUDIT r1-r3 (PAUSED/HANDOFF)

**Status:** CODE_CLOSED (Phase 1) + IN_PROGRESS (Audit — ครอบถึง 180 · เหลือ 28) — pushed

### Phase 1 — Migrations 214-218 applied prod (Owner Decisions B1-B5)
- 214 suppliers + RLS (is_inventory/is_kitchen/is_pos/is_finance จาก m146) · 215 inventory.supplier_id FK + backfill · 216 inventory enriched (prep_yield/purchase_unit/use_unit/conversion_factor/package/weights/wavg_cost/last_purchase_price/last_approved_price) · 217 supplier_products (3 price states: committed/realized/approved) · 218 recipes batch yield + cost_per_unit
- APIs: `bmbAdminApi_suppliers.ts` + `bmbAdminApi_supplierProducts.ts` · Types: Supplier*/SupplierProduct*/extended Ingredient+RecipeRow
- Gates: tsc 0 · lint OK · vitest 230 files/2519 tests · build PASS

### CI root cause (พิสูจน์ — ไม่ใช่ migration)
- commit `a592521` "Big clean doc" ลบ BMB_G6/G7_CONTRACT.md แต่ `src/__tests__/g6g7OrderBoundary.test.ts` ยัง `import ?raw` → suite ล้มทั้งไฟล์ → CI พังทุกรอบ
- แก้: ถอด import + doc-alignment block (boundary ยัง pin ครบ 10 เคสด้วย source-scan โค้ดจริง §2.1)

### Rules ใหม่ (UNIVERSAL_MASTER_AI_RULES.md)
- §17.5 ห้าม Shims/Mocks หลอกเลี่ยง schema fix · §17.6 ทุก migration ต้องมี Contract Test · §17.7 บังคับ audit 124-213

### Contract-tests.yml — รัน 001→latest ไม่มี skip
- ถอด skip 124-218 + orphan steps (125/132/185/208) · W-2 Docker replay tool: `e2e/ci/w2_fresh_replay_full.sh` + `w2_run_replay_full.bat`

### Contract Audit r1-r3 (ALL GREEN บน fresh DB — replay 3 รอบ · `e2e/w2-replay-full-2026-11-25.log`)
- ใหม่ 7 ชุด: 126 · 134+145+150-152 · 157+158 · 159-162 · 164-168 (rider วงจรเต็ม+multi-job) · 170-174 · 175-180
- 172/173 = ครอบโดย contract 153 G2/G5/G8 อยู่แล้ว (ยืนยัน)
- State จริงที่ต้อง pin: 148 supersede 145 (same_day_cutoff DROPPED) · 198/199 supersede 157 (reviews_anon_read DROPPED) · guard 014 (ยก role ต้องก่อนตั้ง JWT) · trigger timestamp = transaction-scoped (แยก DO block)
- **เหลือ 28 migration** (179, 181-189, 191-207, 211-213) → 15 ไฟล์ — แผนใน `PHASE1_PENDING_TEST_CLEARANCE_PLAN.md` · Active Task: CONTRACT-AUDIT-CLOSURE-124-213

### Owner Decisions บันทึก
- 2026-11-25: อนุมัติ Roadmap Phase 1-6 + เริ่ม Phase 1 เท่านั้น (Phase Gate ทีละ Phase · ห้าม auto-advance) → หลังจบ Phase 1 สั่ง "พักทั้งหมด · เคลียร์เทส 124-213 ให้เป็นปัจจุบันก่อน" → 2026-11-25 ปิดเซสชัน: ยกงานที่เหลือไปเซสชันถัดไป

---

## R105c — 2026-11-24 — README REWRITE (Documentation Only)

**Status:** CODE_CLOSED — เอกสารเดียว ไม่มี code change ไม่ต้องรัน code gates

**Work:**
- Owner ตัดสินไม่เอาเวอร์ชันแรกแบบ "พรีเซนต์นักลงทุน" ("ตายห่า โหลยโท่ยมาก")
- กู้โครง README เดิม (R74-OMNI style) กลับมาครบทุก section
- อัปเดตแบบปกติตามฟีเจอร์จริงสถานะโค้ดล่าสุดเท่านั้น:
  - สถานะหัวไฟล์ R74-OMNI→R105b
  - §1 เพิ่ม server cart sync + social-ai-worker
  - §3 เพิ่มบรรทัดข้ามช่องทาง R101–R104
  - §4 เพิ่ม Background Music R55→R105b
  - §5 ตาราง +4 แถวใหม่ (ตะกร้าข้ามช่องทาง/เพลงบรรเลง/สติกเกอร์ R63d) + social omnichannel อัปเดต "EF deployed R104 · เหลือ live test H/I" + rider m210–212
  - §6 migration 197→213 (001–213) + EF 24 + vitest 212→230 ไฟล์/2,521 tests
  - §7 ตัวเลขโฟลเดอร์
  - §10 เพิ่ม live test H/I + ปิดแล้วเพิ่ม R105b/R82/R64
  - §11 +AI_WORK_STATE row + กติกา bootstrap/16.3

**Evidence:** App.tsx (routes ครบ · admin hubs · onboarding/billing) · package.json (สแตก + niimbot/qz-tray/qrcode) · supabase/functions = 24 EF + _shared · migrations 001–213 (ตรวจ ledger 196 แล้วใน R105b) · vitest **230 ไฟล์/2521 tests** (วัดจริง 2026-11-24) · สถานะ LIVE รายกลุ่มมาจาก R51–R105b ใน ledger นี้ + BMB_MASTER_STATUS (Source of Truth)

---

## R105b — 2026-11-24 — BACKGROUND MUSIC RLS HOTFIX

**Status:** CODE_CLOSED + GATES PASS (tsc 0 · lint OK · vitest 230 ไฟล์/2521 tests · build OK) + PUSHED `b5ac4bd` + SESSION CLOSED + **LIVE VERIFIED**

**Root Cause (จาก m119 probe จริง 2026-10-07):**
- `196_background_music_bucket_policies.sql` (เดิม = m103) ใช้ subquery `(SELECT id FROM storage.buckets WHERE name='background_music') = bucket_id` ทั้ง 4 policies
- RLS ของ `storage.buckets` ซ่อนแถว bucket จาก `anon`/`authenticated` → subquery คืน **NULL** → `NULL = bucket_id` = NULL → policy fail ทุกข้อ
- ผล: `.list('')` คืน [] (ปุ่มโชว์ "ไม่มีเพลงใน bucket") + `.upload()` โดน 42501 "new row violates row-level security policy"

**Fix (2 ไฟล์):**
1. `196_background_music_bucket_policies.sql` — เปลี่ยนทั้ง 4 policies เป็น `bucket_id = 'background_music'` literal (SELECT/INSERT/UPDATE/DELETE · subquery บน public.profiles คงเดิม — m119 ยืนยันว่าทำงาน) · idempotent
2. `AmbientMusicToggle.tsx` `handleToggle()` — เดิมกด "หยุดเพลง" (toggle คืน false) ก็ตั้ง `emptyBucket=true` โชว์ข้อความหลอก "ไม่มีเพลงใน bucket" → แก้เป็น `setEmptyBucket(!started && !wasPlaying)`

**Gates:** `tsc --noEmit` 0 · `npm run lint` OK · `vitest run` **230 ไฟล์ / 2521 tests PASS** (ambientMusic 21 · backgroundMusic 13 · rXXBackgroundMusicAdmin 13 · r44UiTheater 6) · `npm run build` PASS

**Production Verification (Owner 2026-11-24):**
- Migration 196 **ตัวแก้ (bucket_id literal)** APPLIED PROD ผ่าน SQL Editor ✓ (Owner ยืนยัน "196 รันผ่าน")
- RECORD LEDGER ✓ — `supabase_migrations.schema_migrations` มี `196_background_music_bucket_policies` จริง (probe `e2e/_r105bRecord196.cjs` → `e2e/_r105b_record196.json` · gate: policies 4/4 pattern ใหม่ · pattern เสีย 0 · bucket public ✓ · objects 5 ✓ · กฎ 16.3 ครบ)
- **LIVE TEST PASS ✓** (Owner: "โฮเคทดสอบแล้วได้ ผ่านแล้วดีมาก") — list เห็นไฟล์ + อัปโหลดได้ + ปุ่ม ♫ เล่นได้

**Commit:** `b5ac4bd` fix: background music RLS — bucket_id literal per m119 (list ว่าง + upload 42501) + ไม่โชว์ไม่มีเพลงตอนกดหยุด · frontend live ผ่าน Cloudflare auto-deploy

---

## R105 — 2026-11-24 — BACKGROUND MUSIC FIX (State Sync + Master Gate + Import Hardening)

**Status:** CODE_CLOSED + GATES PASS (vitest 2516 tests · tsc 0 · lint OK · build OK) + PUSHED `94d9958`

**Root Cause:**
- `AmbientMusicManager.toggle()` ตั้ง `playing = true` ทันที โดยไม่รอ `engine.start()` เริ่มเล่นจริง → engine async ถ้า bucket ว่าง / list error / `audio.play()` fail → engine ใช้ `isPlaying = false` ภายใน แต่ manager ไม่รู้ → UI ค้าง "กำลังเล่น" (⏸) ตลอดไป
- ไม่มี master gate เช็ค `business_settings.ambient_music.enabled` → แอดมินปิดใน settings ก็เล่นได้
- External URL import ความน่าเชื่อถือไม่มั่น: `fetch()` ไม่มี CORS mode / ไม่ validate MIME / ไม่มี progress indicator / error message กรอบ

**Fix (Phase 1–2 ตามแผน `.kilo/plans/1795450079061-background-music-bugfix-and-import-hardening.md`):**
1. `ambientMusic.ts`: `AmbientEngine.start()` คืน `Promise<boolean>` (resolve `true` ตอนเล่นจริง) · `toggle()` await engine result ก่อนตั้ง `playing` + อ่าน `business_settings.ambient_music.enabled` เป็น master gate (disabled = คืน false ทันที) · import `supabase`
2. `AmbientMusicToggle.tsx`: state `emptyBucket` + `useEffect` ฟัง `MUSIC_EVENT` — ถ้า `playing && volume===0` = bucket ว่าง → แสดง "ไม่มีเพลงใน bucket — โปรดอัปโหลดในแอดมิน" แทน slider
3. `BackgroundMusicSettingsPage.tsx`: `onImportUrl()` — `fetch(url, {mode:'cors'})` + validate `content-type` เริ่ม `audio/` + progress indicator "กำลังดาวน์โหลด → บีบอัด (Opus 128kbps) → อัปโหลดเข้า bucket…" + error message ชัดเจน (HTTP status / MIME / CORS)
4. Tests: `ambientMusic.test.ts` mock `supabase` + async `FakeEngine.start()` + await `manager.toggle()`

**Migration:** `196_background_music_bucket_policies.sql` (renumbered from 103 conflict) — bucket `background_music` + policies: public read (anon SELECT) / admin write (authenticated + role='admin') / idempotent

**Admin Steps (เสร็จแล้ว 2026-11-24):**
- Migration 196 APPLIED PROD ✓
- `business_settings.ambient_music.enabled = true` ✓
- Bucket CORS allow `biteme-baby.com` ✓ (มีตั้งแต่ R55)

**Gates:** `tsc --noEmit` 0 · `vitest run` **2516 tests PASS** (ambientMusic 16/16 · backgroundMusic 13/13) · `npm run lint` OK · `npm run build` PASS (PWA v1.3.0)

**Commit:** `94d9958` fix: background music state sync + master gate + URL import hardening

---

## R104 — 2026-11-24 — "1 REPLY = 1 ลิงก์ของระบบ + เปิด ?cart= = ตั้งตะกร้า"

**Status:** CODE_CLOSED + GATES PASS (vitest 2516 tests · tsc 0 · lint OK · build OK) + PUSHED `47d2043` · ✅ EF social-ai-worker DEPLOYED (2026-11-24 · Owner deploy เอง exit=ok)

**Root Cause 2 ขา (ที่ R102 ปิดไม่ครบ):**
- RC-A (ตะกร้าโตเรื่อย ๆ): Layout เปิด `?cart=` แล้ว **เติม** payload ทับรายการเดิม (`addItem` merge เมนูเดิม+ตัวเลือกเดิม = บวกจำนวน) — กดลิงก์จากหลาย reply (payload คนละ fingerprint) = กองซ้ำไม่รู้จบ · guard R102 กันได้แค่ payload เดิมซ้ำ
- RC-B (ลิงก์เปล่า): prompt เดิม (DRAFT_SYSTEM/BITE_MESSENGER_SYSTEM) **สั่ง AI เขียน `https://biteme-baby.com/shop` เป็นลิงก์ของตัวเอง** + template `?cart=<encoded>` ที่ AI คำนวณไม่ได้ → ทุก reply มีลิงก์เปล่าที่เด่นกว่าลิงก์จริง → ลูกค้ากด = เจอตะกร้าว่างใน Chrome

**Fix (Owner อนุมัติ "โอเคอนุมัติ"):**
1. `Layout.tsx`: เปลี่ยนความหมาย `?cart=` จาก "เติม" → **"ตั้งตะกร้าตามลิงก์" (replace)** — ตรงคำสัญญาของ AI "ใส่ตะกร้าให้แล้ว กดลิงก์เพื่อดูตะกร้า" · **resolve ก่อนแตะตะกร้า** (รายการไม่มีอะไรใช้ได้เลย = ห้ามทำลายตะกร้าเดิม + toast เดิม) · guard R102 คงอยู่ = กดลิงก์เดิมซ้ำไม่แตะตะกร้า (ของที่เพิ่มเองหลังจากลิงก์นั้นไม่หาย) · toast ผลสำเร็จคงเดิม
2. `socialLinkFormat.ts`: `stripBareShopLinks(draft)` ใหม่ — draft ห้ามมีลิงก์ร้านเองทุกรูปแบบ (เปล่า/checkout/orders/template `<encoded>`) → แทนด้วย "ลิงก์ท้ายข้อความ (ระบบแนบให้)" · regex เฉพาะ `STRIP_URL_RE` (path class เพิ่ม `<>` จับ template ครบ) · PURE
3. `social-ai-worker`: กฎ **"1 reply = 1 ลิงก์ของระบบ"** — prompt ทั้ง 2 persona + REPLY_GROUNDING_RULES + intake/order-action notes ห้ามเขียน URL เองทุกกรณี (อ้าง "ลิงก์ท้ายข้อความ" แทน) · `finalText` = strip(draft) + footers + **default CTA `🛍️ เมนูทั้งหมดและสั่งซื้อ: https://biteme-baby.com/shop`** เมื่อไม่มี footer ใดมีลิงก์ → ทุก reply มีลิงก์ร้านที่ถูกต้องอันเดียวเสมอ
4. เทสต์ `r104OneLinkOneCart.test.ts`: stripBareShopLinks pure ทุกเคส (เปล่า/template/checkout/orders/วรรคตอน/ต่างโดเมน/idempotent/pipeline กับ normalize) + worker contracts (ไม่มี template · draftTextClean · defaultShopFooter) + Layout replace contracts (resolve ก่อน clear · clear ก่อน add · guard/toast/retry คงเดิม) · r75 test อัปเดตตามข้อเท็จจริง (AI worker ห้ามเขียน URL — post worker คงกฎเดิม)

**Gates:** `tsc --noEmit` 0 · `vitest run` **2516 tests PASS** (รวม r75/r57/g6/socialAiContinuity pin เดิมครบ) · `npm run lint` OK (brandNameGuard + languageSanity — จับ U+FFFD จาก edit แล้วแก้ครบ) · `npm run build` PASS

**Deploy:** `social-ai-worker` ตัวล่าสุดบน prod แล้ว (R104 prompt/assembly) · frontend (Layout/socialLinkFormat) = Cloudflare auto-deploy จาก push · **เหลือแต่ Owner live test กลุ่ม I (8 ข้อ) ตาม `docs/BMB_REMAIN_TESTS_LIVE_2026-11-23.md`**

**Commit:** `47d2043`

---

## R103 — 2026-11-24 — SERVER-SIDE CART SYNC v1

**Status:** CODE_CLOSED + GATES PASS (vitest 229 ไฟล์/2501 tests · tsc 0 · lint OK · build OK) · ✅ MIGRATION 213 APPLIED PROD (2026-11-24 · Owner อนุมัติ)

**Scope (ต่อยอด R102 — deep-link แก้ guest ข้ามเครื่องได้แล้ว · R103 แก้ "ล็อกอินแล้วตะกร้าตามข้ามเครื่องจริง"):**

1. `supabase/migrations/213_cart_sessions_payload.sql`: ADD COLUMN `payload JSONB` ให้ `cart_sessions` (เนื้อตะกร้าจริง — รูปเดียวกับ localStorage `bmb-cart-v1`: ids/qty/customizations/mode/coupon/referral · **ไม่มีราคา/ยอดรวม/PII** — server re-derive ตอน RPC 025 เสมอ) + RLS **`cart_sessions_select_own`** FOR SELECT TO authenticated (m180 ขาดน้องนี้ — เขียนได้อ่านไม่ได้) · ADDITIVE ONLY re-run ปลอดภัย

2. `cartSessionSync.ts` (R49 telemetry → R103 sync จริง): upsert **`id = 'csa-' + customerId`** (deterministic — 1 แถว/1 ลูกค้า · อัปเดตจากเครื่องไหนก็แถวเดิม · บัญชีต่างกัน = แถวต่างกัน = intent R68 ยังครบ) + `payload: serializeCartObject(state)` (ตะกร้าว่าง = payload null) + `customerId` cache ต่อ uid + **`fetchLatestServerCart()`** ใหม่ (select payload ตาม customer_id · latest updated_at · ผ่าน `parseStoredCart` strict validate · guest/anon = null เงียบ ๆ R63 posture คงเดิม)

3. `cartPersistence.ts`: hydration path เพิ่ม restore จาก server — กฎเดียว: **local ไม่มีรายการ = ลอง server** (local มีของ = local ชนะ — ไม่ surprise merge · ไม่ยุ่ง flow `?cart=` ของ Layout/R102) · dynamic import `cartSessionSync` (กัน cycle) · restore เสร็จก่อน `setHydrated()` (ลำดับ deterministic — Layout `?cart=` รอ isHydrated)

4. เทสต์ `r213CartServerSync.test.ts` (15 cases): migration contract (payload/select_own/ไม่แตะ policy เดิม) · guest guard ก่อน upsert (r49/r63 pin คงอยู่) · deterministic id · payload round-trip (ไม่มีราคาหลุด · strict parse) · ลำดับ restore→setHydrated · boot wiring ครบ · **R68 test contract อัปเดตตามข้อเท็จจริง** (sessionId localStorage → csa-<customerId> — intent "ไม่ทับข้ามบัญชี" ยังครบ + pin ใหม่ ยิงยืนยัน identity จาก auth.uid())

**Gates:** `tsc --noEmit` 0 · `vitest run` 229 ไฟล์ / 2501 tests PASS · `npm run lint` OK (3 gates) · `npm run build` PASS (PWA)

**Production:** Migration 213 APPLIED PROD ✓ (2026-11-24 · Owner อนุมัติ) — `cart_sessions.payload` + `cart_sessions_select_own` RLS live บน production — client sync ทำงานเต็มรูปทันที

**Cross-device Result:** ล็อกอิน = server sync (R103 อัตโนมัติ ข้ามเครื่องทุกเครื่องที่ล็อกอินบัญชีเดียวกัน) · guest = deep-link `?cart=` (R101/R63b/R102 — พิสูจน์ live แล้ว)

---

## R102 — 2026-11-24 — FB IAB CART DOUBLE-ADD + EXTERNAL COPY EMPTY CART

**Status:** CODE_CLOSED + GATES PASS (vitest 228 ไฟล์/2486 tests · tsc 0 · lint OK · build OK)

**อาการจาก live test:**
1. **IAB (ในแอปเฟซ)**: กดลิงก์ AI (ใต้โพส/ข้อความ) หลายครั้ง / navigate กลับ `/shop` → นับสินค้าเพิ่มทุกครั้ง (24 → 26 → 26 ชิ้น)
2. **External (Chrome/Safari ผ่านแบนเนอร์คัดลอก)**: คัดลอกลิงก์จาก IAB → เปิดใน Chrome → ตะกร้าว่าง / ไม่ตรงกับ WebView

**Root Cause เดียวกัน:**
- RC1: `history.replaceState` **ล้มเหลวใน FB IAB** → `?cart=` ค้างใน URL → navigate กลับ `/shop` (แม้ใน SPA) → Layout effect รันใหม่ → decode `?cart=` ซ้ำ → `addItem` ซ้ำ → นับซ้ำ
- RC2: ลิงก์ที่คัดลอกมาจาก IAB มี `?cart=` **เสียหาย (double-encoded / payload แพะจากบั๊ก IAB)** → `normalizeCartParam` ถอดไม่ได้ → `return` ไม่เติมของ

**Fix 4 จุด:**
1. `cartDeepLink.ts`: เพิ่ม `cartParamFingerprint(raw)` — FNV-1a 32-bit + ความยาว (pure, sync, dedup เท่านั้น) · **เหตุผลสำคัญ: ห้ามใช้ prefix slice** — เทสต์จับ collision จริง: b64url ของ JSON `{"id":"p-a"` vs `p-b` มี 12 ไบต์แรกเหมือนกัน → prefix 16 ตัวให้ key เดิม = **บล็อกลิงก์ใหม่ผิด**
2. `Layout.tsx` (effect ?cart=): sessionStorage guard `bmb:cart-processed-<fingerprint>` — check ก่อน side effect ทุกอย่าง (ก่อนเขียน snapshot) → เคย process แล้ว return ทันที · mark `=== '1'` หลัง `added > 0` **ก่อน** `replaceState` (กัน race — IAB strip fail ก็ mark แล้ว) · wrap try/catch ตาม house style
3. `InAppBrowserBanner.tsx` (`buildLiveHandoffUrl`): strip `fbclid` **ก่อน** fallback chain + live cart บังคับใช้เสมอเมื่อมีของ (fallback snapshot/resume เฉพาะ `!enc`) + `u.searchParams.set('cart', enc)` = **เขียนทับ payload แพะเดิมใน URL เสมอ** + `data-testid="inapp-live-cart-count"`
4. Test ใหม่ `fbCartBridgeIAB.test.ts` (16 cases): v2 round-trip (mods+lm) · mangle 1/2/3 ชั้นถอดได้ (เคส copy ข้าม WebView) · URLSearchParams round-trip · garbage=null · v1 back-compat · payload>1800 → truncated · source contracts (guard ก่อน side-effect, mark ก่อน replaceState, fbclid ก่อน chain, live-cart priority) · behavioral guard ใช้ fingerprint จริง (กด 5 ครั้ง → อนุญาต 1 · ลิงก์ใหม่ = คนละ fingerprint = ผ่าน)

**Gates:** `tsc --noEmit` 0 error · `vitest run` 228 ไฟล์ / 2486 tests PASS (รวม r101 contract เดิมไม่พัง) · `npm run lint` OK (eslint + brandNameGuard + languageSanity — จับ U+FFFD 2 จุดจากการ edit แล้วแก้) · `npm run build` PASS (PWA precache 165 entries)

---

## R64 — 2026-11-23 — DELIVERY SYNC FIX

**Status:** CODE_CLOSED + GATES PASS (vitest 226 ไฟล์/2447 tests · tsc 0 · lint OK · build OK) + MIGRATION 212 APPLIED + PUSHED

**อาการจาก live test (รูป 18:34–20:07):**
1. ไรเดอร์กด "รับอาหารเพื่อเดินทางออกส่ง" → `ERR_DELIVERY_SYNC_BLOCKED: order PO-20261124-544 cannot advance preparing -> <NULL> (target dispatched)` — วงจรตัน
2. ลูกค้าทุกเครื่องค้างที่ "จัดทำรอบพรีออเดอร์" ไทม์ไลน์ไม่ขยับ
3. แผนที่รวมไรเดอร์ใช้ได้ · แผนที่รายออเดอร์ขาว 1 ใบ (multi-instance Leaflet init race)
4. Error แล้วแผง POD ปิดเอง (ดูเหมือนปิดงาน แต่งานยัง accepted + POD แนบครึ่งทาง)
5. แอดมิน "🏁 แอดมินปิดวงจร" ตันจุดเดิม
6. หน้าที่อยู่ลูกค้า: Google Maps โหลดไม่ได้ (key ถูกปฏิเสธ) + กล่องพิกัดแมนนวลแดงทั้งที่ GPS ยืนยันแล้ว

**Root Cause:**
- RC1: 3 RPC canonical (`driver_update_delivery_status` m197, `admin_advance_delivery_status` m116, `driver_checkin_arrival` m166) มี hop chain เริ่มแค่ `ready_for_dispatch` → ออเดอร์ `preparing` ตันค้าง (R87b pattern)
- RC2: `driverErrorText` ไม่มี mapping ERR_DELIVERY_SYNC_BLOCKED/ERR_KITCHEN_NOT_READY → โชว์อังกฤษดิบ + kind='state' ซ่อนปุ่ม retry
- RC3: `completeDelivery` finally เคลียร์ `activeOrder` แม้ error → แผง POD ปิดตัวเอง
- RC4: `RiderMiniMap` สร้าง/ทำลายแผนที่ซ้ำทุกครั้ง GPS/pin เปลี่ยน + init race + Google leak → ขาวบางใบ
- RC5: `DeliveryMapPicker` ไม่มี Leaflet fallback + UX กล่องแมนนวลหลอก
- RC6: warning มอบหมายซ้ำไม่ตรง (busy = multi-job OK)

**Fix แบ่ง 5 เฟส (ตามแพลน `.kilo/plans/1795441113954-delivery-sync-fix-plan.md`):**
- **Phase A (m212):** ต่อ hop chain — เพิ่ม `preparing → ready_for_dispatch` + guard `pending/confirmed` raise `ERR_KITCHEN_NOT_READY` (ไทยชัด) ใน 3 RPC · audit message ระบุ auto-hop
- **Phase B:** `driverService.ts` เพิ่ม mapping ไทย 2 error · `RiderPwaPage.tsx` completeDelivery ไม่เคลียร์ activeOrder ตอน error + `podAttachDoneRef` skip re-upload · order_status chip ในการ์ด + ปุ่ม label "🛵 รับอาหารเพื่อเดินทางออกส่ง"
- **Phase C:** `DeliveryManagement.tsx` warning copy แยก busy/offline · preparing badge + kitchen link ในคิว dispatch
- **Phase D:** `RiderMiniMap` restructure: single init + imperative marker update + invalidateSize + ResizeObserver + stable keys · `DeliveryMapPicker` เพิ่ม Leaflet/OSM fallback + ซ่อนกล่องแมนนวลเมื่อมี candidate
- **Phase E:** Test source-contract (r212DeliverySyncPreparingHop + updates) + gates ผ่าน + docs updated

**Migration:** `212_delivery_sync_preparing_hop.sql` (REVOKE PUBLIC / GRANT authenticated เท่า baseline · 3 ฟังก์ชัน canonical verbatim + hop ใหม่ + guard)

**Out of scope:** state machine / assignment structure / server-side cart / Google Maps key (ฝั่ง Owner)

---

## R63d — 2026-11-23 — STICKER CONSOLIDATION

**Status:** CODE_CLOSED + GATES PASS (vitest 226 ไฟล์/2447 tests · tsc 0 · lint OK · build OK) + PUSHED `d67bf47` · frontend only (Cloudflare auto-deploy)

**Root cause:** `stickerRollForOrder()` split 1 ออเดอร์ = 1 ดวง/ชิ้น × qty → 3 กล่อง = 3 สติกเกอร์ · `stickerForm.ts` (R66) รองรับ ORDER LIST 4 บรรทัดต่อเนื่อง `~24 ตัวอักษร/แถว` คั่น ` · ` อยู่แล้ว

**Fix (`d67bf47`):** `stickerRollForOrder` คืน `[data]` (1 element = ออเดอร์เต็ม) แทน split per item → `printStickerRoll` render PNG 1 รูป → Bluetooth 1 job

**Test lock:** `stickerQueueR31.test.ts` contract ใหม่ — `roll.length === 1` · items คง quantity จริง (`x2`, `x1`) · special_request รักษาไว้

**AdminOrders.tsx:** toast `${roll.length} ใบ` → `1 ใบ`

**Impact:** 1 ออเดอร์/1 ลูกค้า = 1 สติกเกอร์ (สอดคล้อง R5c 1 cart = 1 order) · ไม่มี migration

---

## R63c — 2026-11-23 — CART UX + CLOSED ROUNDS

**Status:** CODE_CLOSED + GATES PASS (vitest 226 ไฟล์/2447 tests · tsc 0 · lint OK · build OK) + PUSHED `9f5f517` · frontend only (Cloudflare auto-deploy 2-3 นาที)

**CartPage:** ลบ card 🎟️ คูปอง/โปรโมชั่น (R10 คงคูปองไว้หน้า checkout) + ลบ card 💰 สรุปราคา (รายละเอียดทั้งหมด) → เหลือรายการสินค้า + AddonCrossSellStrip + (stale pre-order warning) + ปุ่ม "ยืนยันสั่งซื้อ →" เดียวไป /checkout (gated `hasStalePreOrder`)

**CheckoutPage:** PRE_ORDER fetch rounds ใช้ `getRoundsForDateAdmin` (all non-archived) แทน `listRoundsForDate` (active-only) → รอบที่แอดมินปิด `status='closed'` โชว์แต่ **disabled/เทา + badge "ปิดรับ (แอดมิน)"** · logic: `closed = r.status==='closed' || roundBookability!=='open'` · SAME_DAY auto-select คงเดิม

**Tests updated:** `checkoutModeLock`, `checkoutMixedSplit`, `r65PickupHoursNotRounds` — mock `getRoundsForDateAdmin` คืน `status='active'` · pins `go-checkout` testid คงอยู่

**Migration check:** ไม่มี migration ใหม่ — ระบบ `delivery_rounds.status` ('active'/'closed') + RLS public read `status='active'` อยู่แล้วถูกต้อง

---

## R63b — 2026-11-23 — HOTFIX (Cart Bridge Stale Closure)

**Status:** CODE_CLOSED + GATES PASS (vitest 226 ไฟล์/2447 tests +1 · tsc 0 · lint OK · build OK) + PUSHED `f6e4022` · frontend only

**Root cause:** `InAppBrowserBanner.tsx:140` อ่าน `useCartStore.getState().items` ใน render body = ค่าค้าง mount (ไม่ subscribe) — ลูกค้าเพิ่มเมนูใน WebView แล้ว banner ไม่รู้ → ปุ่มคัดลอก/กล่องลิงก์ใช้ตะกร้ามOUNT เก่า (payload AI summary) เสมอ ทั้งที่ `encodeLiveCartParam` v2 + Layout restore v2 ถูกต้องแล้ว

**Fix:** ① `liveCart = useCartStore((state) => state.items)` — subscription hook จริง (banner re-render ทุกการเปลี่ยนตะกร้า → URL ทุกทางจากตะกร้าสด ณ เวลากด) ② ตัด dead code `handoffUrl` (mount snapshot URL — ต้นทางแนวคิดเก่า) — คัดลอกทุกทางผ่าน `buildLiveHandoffUrl` เดียว

**Test lock:** R63b ใน `r101CartHandoffFix.test.ts` (selector hook + ห้าม getState().items + ห้าม handoffUrl)

**รอ Owner retest:** H-1/H-2 (แท็บเล็ต: FB WebView สั่ง ≥4 บรรทัด → คัดลอกลิงก์ → วางในเบราว์เซอร์ภายนอก = ตะกร้าตรงทุกตัวเลข)

---

## R63 — 2026-11-23 — BMB-FB-CART-BRIDGE-LIVE Phase 1–3

**Status:** SESSION CLOSED — CODE_CLOSED + PUSHED (`9b913c9`) + EF `social-ai-worker` DEPLOYED exit=0 + SMOKE http=200 boot_ok=true

**ปัญหา:** ใน Facebook WebView ตะกร้ามี **4 บรรทัด / 17 ชิ้น / ฿1,313** แต่กด "คัดลอกลิงก์ → วางใน Chrome" แล้วได้เพียง **1 รายการ ฿79** (= payload ของลิงก์ AI สรุปรอบคุยล่าสุด)

**Root Cause 4 ชั้น:**
1. AI สร้าง `?cart=` จาก **รายการ matched ของรอบคุยเท่านั้น** — `supabase/functions/_shared/socialOrderIntake.ts:555-561` (`cartFooterForMatch`) — server ไม่มีตะกร้าฝั่งลูกค้าให้อ่าน
2. ปุ่มคัดลอกส่งต่อ **สแนปชอต mount ครั้งเดียว / `bmb:cart-resume` ที่ไม่มี TTL** — `src/components/InAppBrowserBanner.tsx:62-70, 131-159` — ไม่มีโค้ดใด serialize ตะกร้าสดลงลิงก์
3. `Layout.tsx:136-141` strip `?cart=`/`?s=` หลัง restore (§T-A) → ลิงก์ที่คัดลอกพา payload เก่าเสมอ
4. Restore ทั้งสอง path **hardcode `addItem(p, q, {}, 'SAME_DAY')`** → ทิ้ง add-ons + line_mode — `Layout.tsx:125, 199`

**Fix Phase 1–3 (ตามแพลน `.kilo/plans/1795399498532-fb-cart-bridge-live-plan.md`):**
- **Phase 1 — `cartDeepLink.ts` payload v2 (pure lib):** เพิ่ม `encodeLiveCartParam(lines)` → `{v:2, items:[{id,q,mods?,lm?}]}`; caps: 30 items, 50 qty/item, payload ≤1800 chars; downgrade: ตัด mods ก่อน (droppedMods) แล้วค่อยตัดบรรทัด (truncated); v1 API เดิมไม่แตะ (server mirror)
- **Phase 2 — ปุ่มคัดลอกพาตะกร้าสด:** `copyHandoff` สร้าง URL ณ เวลากดจาก `encodeLiveCartParam(useCartStore.getState().items)` — live cart; fallback chain: live cart → cartHandoff.raw (mount) → readCartResume (TTL 30 นาที); banner count ใช้จำนวนตะกร้าสด + แจ้ง truncated/droppedMods ตามจริง; strip `fbclid` ใน handoffUrl; hooks-before-return (R90) คงเดิม; ห้าม intent:// (R92 ถาวร)
- **Phase 3 — ความจริงทุกช่องทาง (server shared lib):** `socialOrderIntake.ts` `buildCartSummaryFooter`: เติมบรรทัด scope disclosure จริง — "ℹ️ ลิงก์นี้พาเฉพาะรายการที่คุยกันในรอบนี้ — ของที่เพิ่มเองบนเว็บยังอยู่กับเว็บของคุณ (ในหน้าเว็บกดคัดลอกลิงก์ = พาตะกร้าเต็มไปด้วย)" (`cartFooterForMatch` R92 คงพฤติกรรม)
- **Phase 4 — Tests + Gates:** อัปเดต `cartDeepLink.test.ts` (v2 round-trip, caps/downgrade, back-compat v1, double-encode), `r101CartHandoffFix.test.ts` (banner contract ใหม่: live-cart-at-click + fallback + TTL + testids), `socialOrderIntake.test.ts` + `socialAiContinuity.test.ts` (scope line) — **เกตผ่านครบ: `tsc` 0 errors · `npm run lint` OK · `npm run test` 226 files / 2446 tests PASS · `npm run build` PASS (PWA v1.3.0)**

**Deploy:** `social-ai-worker` เท่านั้น (importer เดียวของ intake footer) — **DEPLOYED exit=0** (2026-11-23 05:21:08Z) · SMOKE PASS: http=200 + boot_ok=true

**Out of scope:** Server-side/account cart (ซิงก์ข้ามเครื่องจริง) — future; คูปอง/referral/ค่าส่งในลิงก์; LINE/IG เฉพาะทาง

---

## R62 — 2026-11-22 — BMB-ADMIN-FOCUS-LOOP-FOLLOWUP

**Status:** CODE_CLOSED + LOCAL GATES PASS + CI #1015 ✅ + CONTRACT #589 ✅ + ANNOTATIONS ว่าง + PUSHED

**ต้นตอ:** `src/__tests__/r15DeliveryLiveRefresh.test.ts:45` — source-contract test `"?focus= = refetch เสมอ + scrollIntoView"` ยึดพฤติกรรมเก่าที่ Owner สั่งลบ (รอบ 61) → `AssertionError` → Unit tests step ล้ม

**บทเรียน (ผิดกฎ evidence-based):** รอบ 61 รายงาน "vitest PASS" โดยที่ run โดน shell timeout ตัดที่ 120 วิก่อนจบ — ไม่เคยเห็น summary จริง → ต้องรันเต็มรอบ (185.19s) + อ่าน `Test Files 226 passed / Tests 2445 passed` ก่อนอ้าง PASS เสมอ

**Fix:**
- Test contract ใหม่ (`r15DeliveryLiveRefresh.test.ts:43-52`): `?focus=` = ไฮไลต์อย่างเดียว — ยืนยัน `data-focus-row >= 2` + ring (คิว dispatch) + bg tint (ตาราง en-route) ครบ + **regression guard**: `not.toContain('scrollIntoView')` + `not.toContain('scrolledFocusRef')`
- `ci.yml`: `actions/checkout@v4→v5` + `actions/setup-node@v4→v5` (node-version 24 คงเดิม) — แก้ warning

**Gates:** TSC ✅ · Lint ✅ · Unit Tests ✅ 226 files / 2445 tests passed · Build ✅ · CI #1015 ✅ · Contract #589 ✅ · Annotations ว่าง

---

## R61 — 2026-11-22 — BMB-RIDER-NOTIF-FIX Phase 1→2→3

**Status:** CODE_CLOSED + BUILD+LINT+TSC+VITEST ALL PASS + PUSHED

**Phase 1 — Rider Complete Fix:**
- Error Boundary + Structured Logging (`DeliveryErrorBoundary` ครอบ `PodDeliveryPanel`)
- `toBlob` แทน `toDataURL` (canvas memory ~20MB → ~1MB)
- `activeOrder` Sync ใน `refresh()` (server ไม่มี order นั้น = `setActiveOrder(null)`)
- Hardened finally block (บังคับ `setDeliverBusy(false)`, `setDeliverStep(null)`, `setActiveOrder(null)` ทุกกรณี)
- Retry button (โชว์เมื่อ `kind !== 'state'` ใช้ `lastPhotoRef`)

**Phase 2 — Toast Layout Fix:**
- Fixed positioning + responsive max-width + safe-area inset
- SW notification options: vibrate + requireInteraction

**Phase 3 — 3-User Experience Hardening:**
- Rider→Customer Sync: `OrderTrackPage` polling 20s → **5s** เมื่อ rider visible + POD photo + timestamp
- Admin Visibility: `adminAdvanceDelivery` + History/Audit panel
- Mobile/PWA Compliance: iOS PWA meta + global min 48×48px touch targets + manifest display: 'standalone'

**Gates:** TSC ✅ · Lint ✅ · Build ✅ · Unit Tests ✅ 226 files / 2445 tests PASS

---

## R60 — 2026-11-22 — BMB-ADMIN-FOCUS-LOOP (Remove auto-scroll + refetch loop)

**Status:** CODE_CLOSED + BUILD+LINT+TSC+VITEST ALL PASS + PUSHED

**Root Cause:** `DeliveryManagement.tsx:154-168` — `useEffect` deps `[focusOrder, load, orders]` → ทุกครั้ง `load()` เสร็จ → `setOrders(new array)` → effect รันใหม่ → `void load(true)` → **วนลูปโหลด + scrollIntoView ไม่รู้จบ**

**Fix:** ลบ effect scroll ทิ้งทั้งหมด (บรรทัด 154-168) รวม `scrolledFocusRef` · เก็บ visual ring highlight ไว้ที่บรรทัด 534/674

---

## R55 — 2026-11-20 — Background Music + Mascot Badge Fix + OAuth/Passkey ALL CONFIGURED

**Status:** CODE_CLOSED + PUSHED · vitest 226 files / 2422 tests PASS (+42)

**Background Music (file-based engine):**
- `lib/backgroundMusic.ts` ใหม่ — validate/compress/upload/delete/list + shuffle queue
- `lib/ambientMusic.ts` rewrite — HTMLAudioElement engine (`createAudioFileEngine`) + shuffle queue + ducking 25% + volume persist
- `pages/admin/BackgroundMusicSettingsPage.tsx` ใหม่ — Admin UI: bucket list + preview + file upload + URL import + enable toggle + delete/copy URL
- `components/admin/AdminHubs.tsx` — เพิ่ม tab `music` ใน SettingsHub
- `supabase/migrations/103_background_music_bucket_policies.sql` — RLS: public read + admin write + idempotent bucket create

**Mascot Badge Fix (F-1):** `index.css` `.section-float-mascot` ลบ `border-radius: 50%` + เปลี่ยน `floatLogo` → `float` (translateY only) · 7 จุด overflow fix

**OAuth/Passkey — ทั้ง 4 ช่องทางพร้อมใช้งานจริง (Owner ตั้งค่า Dashboard เสร็จแล้ว):**
- Google (built-in), Facebook (built-in), LINE (Custom OIDC), Passkey (built-in)

**Gates:** Lint ✅ (591 ไฟล์ + brandNameGuard + languageSanity) · vitest 226 files / 2422 tests PASS (+42) · Build ✅

---

## R54 — 2026-11-20 — มาสคอตลอยจริง + logout จริง + โหวต UX + login เบอร์โทร

**Status:** CODE_CLOSED + PUSHED · vitest 224 files / 2391 tests PASS (+3)

**มาสคอตลอย/หลุดเฟรม:** `.animate-float` เป็น **dead class** → แก้ 3 ชั้น: ①นิยาม `.animate-float` bind `@keyframes float` ②ลอยย้ายมาที่ div เนื้อหาใน BiteMascot ③wrapper ถอด animate-float

**Logout จริง:** `await logout()` จริง + `finally` พาไป `/login` เสมอ

**ระบบโหวต "ขัดข้อง":** `preorder_vote_cast` (anon) = **HTTP 401 body ว่าง** = **m208 ติด prod ครบ REVOKE anon** → สาเหตุจริง = ผู้ใช้**ไม่ได้ล็อกอิน** → **Fix:** `castPreorderVote` เช็ค session ก่อนยิง RPC + map 401 → signed_out

**Login เบอร์โทร:** เปิดของเก่า `authStore.loginByPhone(phone, password)` (synthetic email `<phone>@phone.bmb.local`) ให้ผู้ใช้จริง

**Gates:** Lint ✅ · vitest 224 files / 2391 tests PASS (+3) · Build ✅

---

## R53 — 2026-11-18 — OWNER VERIFIED ✓ (Vote + Random Menu + Promotions Real Data)

**Status:** CODE_CLOSED · m208 APPLIED PROD ✓ · vitest 2388/2388 · Docker contract replay ALL_GREEN · CI 2/2 success

**หน้าโหวต:** ลบ hardcode ทั้งหมด + โหวตจริงผ่าน server RPC `preorder_vote_cast` (m208) + ผลโหวตจากตาราง `preorder_votes` + เพดาน/สถานะจาก `vote_policy` (business_settings) + แถบ "โปรโมชั่นที่กำลังรัน" จริงจากแอดมิน

**หน้าสุ่มเมนู:** สุ่มจาก `getProducts()` จริง (!archived && is_available) · รูป/ราคาจริง · ปุ่มไปสั่ง = `/menu?category=<id>` · แสดงโปรโมชันจริงที่ใช้กับเมนูนั้นได้

**หน้าโปรโมชัน:** แสดงข้อมูลจริงครบตามแอดมินตั้ง — ภาพแบนเนอร์ · เมนูร่วมรายการ · เพดาน max_discount_amount · สิทธิ์คงเหลือ · stackable

**m208 (APPLIED PROD ✓):** `preorder_vote_status()` (anon) · `preorder_vote_cast` (authenticated · advisory lock · ALREADY ก่อน LIMIT · !archived · Asia/Bangkok day · audit ทุกครั้ง · **ไม่แตะ points_ledger**) · seed `vote_policy {"enabled":true,"daily_limit":1}` · unique index identity + dedup

---

## R52 — 2026-11-17 — MASCOT BADGE + RIDER HISTORY TABS + MAP 3 SIDES

**Status:** CODE_CLOSED · m180 + m207 APPLIED PROD ✓ · vitest 2379/2379

**Mascot Badge:** `BiteMascot.tsx` draggable badge มุมขวาล่าง + localStorage persist position · z-index 50 · tidak conflict with floating ad

**Rider History Tabs:** แท็บ "วันนี้" / เดือน / "วันส่ง/วันมอบหมาย" ใน `/rider` · `my_deliveries` v2 (m207) · scheduled jobs แยกได้

**Map 3 Sides:** `/rider` (OSM) + `/track/:orderNumber` (OSM + rider marker + stale handling) + `/admin/delivery` (OSM + real rider markers + polyline) — Google Maps key ถูกปฏิเสธ → ใช้ Leaflet/OSM fallback ซึ่งถือว่า PASS ตามดีไซน์

---

## R51 — 2026-11-16 — OMNI-CHANNEL PHASE 3–5 (Social AI Worker + Meta/LINE)

**Status:** CODE_CLOSED · EF `social-ai-worker` DEPLOYED (exit=0) · vitest 2368/2368

**Omnichannel Social (Meta/LINE) ขั้น 3–5:**
- `social-ai-worker` EF: AI สรุปออเดอร์จาก comment/message → `cartFooterForMatch` + `buildCartSummaryFooter` · `?cart=` deep-link
- `channel-webhook`: receive Meta/LINE events → `resolveKitchenPoint` · `socialOrderIntake` contracts
- `socialOrderIntake.ts` shared lib: `cartFooterForMatch` (AI reply scope) · `buildCartSummaryFooter` (full cart disclosure)

**Gates:** vitest 2368/2368 PASS · tsc 0 · lint OK · build OK · EF deploy exit=0 · smoke http=200 boot_ok=true

---

## Earlier R-series (R1–R50)

R1–R50 ครอบคลุม: โครงสร้างโปรเจกต์, Database schema + RLS, Authentication (OAuth/Passkey), Product Catalog, Cart + Checkout (same-day/pre-order), Payment (Omise/Stripe/QR/COD), Admin Dashboard (26 หน้า), Delivery zones + routing, Rider PWA, AI Waiter (Talk to Bite + Voice), Food Theater, CRM Automation, Background Music (synth→file-based), Sticker printing, PWA, CI/CD, Contract testing, v1.0.0 release preparation.

รายละเอียด R1–R50 อ้างอิงได้จาก `AI_WORK_STATE.md` ledger entries ก่อน R51 และ `docs/BMB_MASTER_STATUS.md` entries ก่อน R51

---

## Migration Ledger Summary (001–213)

| Range | Description | Applied Prod |
|-------|-------------|--------------|
| 001–100 | Core schema: branches, products, orders, cart, customers, auth, delivery, payments | ✅ |
| 101–150 | RLS hardening, admin features, rider ops, AI context, CRM | ✅ |
| 151–190 | Delivery sync, queue automation, social omnichannel, background music bucket (m103→m196) | ✅ |
| 191–200 | Vote system (m192/193 CRM), BKK date guards (m190–193), floating ad (m209) | ✅ |
| 201–213 | m208 vote_cast, m209 is_floating_ad, m210/211 rider my_deliveries, **m212 delivery preparing hop**, **m213 cart_sessions payload + select_own** | ✅ (all) |

**Verified:** `supabase_migrations.schema_migrations` has all 213 entries · prod history 208 from 213 repo files (ledger backfill R80) · rule 16.3 enforced (probe marker → apply → record)

---

## Edge Functions Deployed (24)

1. `ai-proxy` — SSE AI streaming
2. `omise-create-checkout` — Omise server-side charge
3. `omise-webhook` — Omise idempotent webhook
4. `stripe-create-checkout` — Stripe fallback
5. `stripe-webhook` — Stripe webhook
6. `create-checkout` — Unified checkout orchestrator
7. `queue-dispatch` — Order dispatch queue
8. `queue-retry` — Failed dispatch retry
9. `queue-scheduler` — Scheduled queue jobs
10. `sms-send` — SMS notifications
11. `push-send` — Push notifications
12. `voice-tts` — AI voice TTS
13. `channel-webhook` — Meta/LINE webhook receiver
14. `social-ai-worker` — AI order summary from social (R104 deployed 2026-11-24)
15. `social-order-intake` — Shared lib for social cart footer
16. `automation-winback` — CRM winback (m192)
17. `automation-birthday` — CRM birthday (m193)
18. `resolve-kitchen-point` — Kitchen location resolver
19. `rider-location-update` — Rider GPS updates
20. `delivery-status-sync` — Delivery status canonical RPCs
21. `cart-session-sync` — Server-side cart sync (R103)
22. `background-music-upload` — Music file upload
23. `background-music-list` — Music bucket list
24. `floating-ad-config` — Floating ad configuration

---

## Test Suite Evolution

| Milestone | Files | Tests | Notes |
|-----------|-------|-------|-------|
| R51 | 218 | 2368 | Omnichannel phase 3–5 |
| R52 | 220 | 2379 | Mascot + Rider tabs + Maps |
| R53 | 222 | 2388 | Vote + Random Menu real data |
| R54 | 224 | 2391 | Mascot float + Logout + Vote UX + Phone login |
| R55 | 226 | 2422 | Background Music + Mascot fix + OAuth |
| R60 | 226 | 2445 | Admin focus loop removed |
| R61 | 226 | 2445 | Rider notif fix |
| R62 | 226 | 2445 | CI fix + test contract |
| R63 | 226 | 2446 | FB Cart Bridge (+1) |
| R63b | 226 | 2447 | Hotfix (+1) |
| R63c | 226 | 2447 | Cart UX + Closed rounds |
| R63d | 226 | 2447 | Sticker consolidation |
| R64 | 226 | 2447 | Delivery sync (m212) |
| R102 | 228 | 2486 | FB IAB double-add guard |
| R103 | 229 | 2501 | Server-side cart sync (m213) |
| R104 | 230 | 2516 | 1 reply = 1 link |
| R105 | 230 | 2516 | Background music state sync |
| **R105b** | **230** | **2521** | **RLS hotfix (current)** |
| R105c | 230 | 2521 | README rewrite (docs only) |

**Current (2026-11-24 R105c):** 230 files / 2,521 tests · All gates pass · 24 EF deployed · 213 migrations applied prod
