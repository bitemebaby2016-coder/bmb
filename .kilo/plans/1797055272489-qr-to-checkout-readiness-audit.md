# BMB — QR-to-Checkout Readiness Audit (WP0) · READ-ONLY

> ขอบเขต: อ่านโค้ด/เอกสาร canonical อย่างเดียว — ไม่แก้ไฟล์โค้ด, ไม่ apply migration,
> ไม่แตะข้อมูล production, ไม่สร้างออเดอร์ทดลอง (ไฟล์แผนนี้คือ output เดียวของ plan mode)

## 1. Current HEAD และหลักฐาน Source ที่ตรวจ

| รายการ | ค่าจริง (ตรวจ 2026-12-12) |
|---|---|
| HEAD / origin/main | `eba91ba8d9e38c5292c16db4171b21876c6f3362` — ตรงกันทั้งคู่ (`git rev-parse HEAD`, `git rev-parse origin/main`) · commit 2026-12-12 12:28:55 +0700 "R205 phase 2: shared push error copy + own devices + admin checklist" |
| Branch / worktree | `main...origin/main` · tracked tree สะอาด · untracked เดียว = ไฟล์แผนเก่าใน `.kilo/plans/` |
| หมายเหตุ fetch | โหมดนี้รัน `git fetch` แบบรวมคำสั่งไม่ได้ (permission) — ใช้ local ref `origin/main` ซึ่งตรง HEAD; ก่อนเริ่ม WP1 ต้อง `git fetch origin main` ยืนยันอีกรอบ |
| Bootstrap ที่อ่าน | `AI_ENTRYPOINT.md`, `UNIVERSAL_MASTER_AI_RULES.md`, `README.md`, `docs/BMB_MASTER_STATUS.md:1-51`, `docs/BMB_AI_WORKING_STATE.md:1-43`, `docs/BMB_WORK_QUEUE.md:1-200`, `docs/BMB_MASTER_PRODUCT_SPEC.md` (grep QR/cart) |

**DOC DRIFT ที่พบ:** `README.md:7` อัปเดตล่าสุด 2026-11-24 (R105b) และอ้างตัวเลข gate เก่า —
ตามหลัง HEAD (R205) หลายรอบ ห้ามใช้ README เป็นหลักฐานสถานะปัจจุบัน ให้ใช้โค้ด +
`BMB_MASTER_STATUS.md` แทน ส่วนสเปก `?cart=` ใน `BMB_MASTER_PRODUCT_SPEC.md:85,115`
และ `README.md:43` ตรงกับโค้ดจริง (replace) ไม่ drift ในประเด็นนี้

## 2. Existing Feature Inventory (ตรวจทั้ง repo)

| ความสามารถ | สถานะจริง | หลักฐาน |
|---|---|---|
| QR library | ✅ มี `qrcode` + `@types/qrcode` | `package.json:35,37` |
| QR generator (client) | ⚠️ มีใช้เฉพาะพิมพ์สติกเกอร์ — encode URL ร้านตายตัว ไม่ใช่ลิงก์เมนู | `src/lib/printService.ts:314,324-325` (`STICKER_QR_URL='https://biteme-baby.com'`), `src/lib/stickerPng.ts:620-621` |
| QR component (React) | ❌ ไม่มี component สร้าง/แสดง QR ใน UI | grep `QRCodeCanvas/QRCodeSVG/toDataURL` ทั้ง `src/` เจอเฉพาะ 2 จุดพิมพ์ด้านบน |
| Product/Menu QR | ❌ ไม่มี | ไม่มี route หรือ param รายเมนู (ดูข้อล่าง) |
| Category QR | ❌ ไม่มี | — |
| QR ใน Admin | ❌ ไม่มีปุ่ม/หน้าเจน QR รายเมนู | grep `QR` ใน `src/pages/admin/` เจอเฉพาะข้อความพิมพ์สติกเกอร์ (`AdminPrintSettings.tsx:180,431,444,489,490,497`) และตัวเลือกชำระเงิน POS (`AdminPos.tsx:481`) |
| Product detail / deep-link route | ❌ ไม่มี `/product/:id` หรือ `/menu/:id` | `src/App.tsx:278-381` routes ทั้งหมด; `/reviews/:productId` (`App.tsx:266,296`) เป็นหน้ารีวิว ไม่ใช่หน้าเมนู |
| Share URL / printable QR / download QR | ❌ ไม่มีสำหรับเมนู (มีเฉพาะลิงก์ตะกร้า `?cart=` ให้แชร์ผ่านแบนเนอร์ IAB) | `src/lib/cartDeepLink.ts:184-187` (`cartShareUrl`), `src/components/InAppBrowserBanner.tsx:172-224` |
| QR analytics / source attribution | ❌ ไม่มีสำหรับ QR สแกนเข้าเมนู (มี `?ref=`/`?aff=` share attribution คนละเรื่อง) | `src/components/layout/Layout.tsx:40-69` |
| QR PromptPay (ชำระเงิน) | ✅ รูป QR คงที่ของร้าน (asset คนละเรื่องกับ QR สั่งอาหาร) | `src/pages/PaymentConfirmationPage.tsx:226-235` (`/assets/Qr Code/BMB_Promptpay_Qr.webp`) |
| QR-related tests (สติกเกอร์) | ✅ มี แต่เป็นสติกเกอร์ ไม่ใช่ QR ordering | `src/__tests__/stickerPng.test.ts:323`, `bmbSticker.test.ts:39,52,101` |

สรุปข้อ 2: **โครงสร้างพื้นฐาน QR (lib) มี แต่ฟีเจอร์ QR-to-Order รายเมนูยังไม่มีเลยสักชิ้น**

## 3. Cart Deep-Link Audit — `?cart=` ปัจจุบันเป็น REPLACE

ไฟล์ที่ตรวจ: `src/lib/cartDeepLink.ts`, `src/components/layout/Layout.tsx`,
`src/store/cartStore.ts`, `src/lib/cartPersistence.ts`, `src/lib/cartSessionSync.ts`,
`src/components/InAppBrowserBanner.tsx`

- **รูปแบบ:** `?cart=<b64url JSON {v:1|2, items:[{id,q,mods?,lm?}]}>` — ไม่มีราคา/PII ในลิงก์
  ราคาคิดใหม่จาก catalog ฝั่ง client และ server re-derive ตอนสร้างออเดอร์
  (`cartDeepLink.ts:9,15-27,120-152`; cap 30 รายการ / qty ≤50 / payload v2 ≤1800 ตัว `cartDeepLink.ts:12-13,65`)
- **Replace หรือ Merge → REPLACE (ตั้งตะกร้าตามลิงก์):** `Layout.tsx:155` เรียก `clearCart()`
  ก่อนเติมทุกครั้ง (R104) — แต่ resolve ก่อนแตะตะกร้า: ถ้าไม่มีรายการใช้ได้เลยจะไม่ล้าง
  ของเดิม (`Layout.tsx:134-147`) และรายการที่ไม่พบ/`is_available=false` ถูกข้าม+toast
  (`Layout.tsx:136-140,142-145`)
- **`clearCart` จุดอื่นที่กระทบ:** `cartStore.ts:227` (นิยาม), `cartPersistence.ts:216`
  (pre-checkout revalidation), `cartStore.ts:259` (เปลี่ยน tenant/brand context)
- **Duplicate protection:** sessionStorage fingerprint เต็ม payload `bmb:cart-processed-<fnv1a+len>`
  (`Layout.tsx:99-106`, `cartDeepLink.ts:205-212`) — กดลิงก์เดิมซ้ำ = ไม่แตะตะกร้า (ของที่ลูกค้า
  เพิ่มเองทีหลังไม่หาย, `Layout.tsx:153-154`) · strip `?cart=`/`?s=` หลังสำเร็จ
  (`Layout.tsx:176-187`) · retry อัตโนมัติ 700ms + 2500ms ถ้ายังไม่มีของ (`Layout.tsx:206-211`)
  · รอ hydration สูงสุด 4 วิ (`Layout.tsx:127-129`)
- **Guest vs Logged-in:** guest = localStorage `bmb-cart-v1` อย่างเดียว (ไม่มี server sync,
  `cartSessionSync.ts:11-12,41-43`) ข้ามเครื่องได้ทาง payload ในลิงก์เท่านั้น ·
  logged-in = sync เนื้อตะกร้าจริงลง `cart_sessions.payload` (m213) เครื่องไหนก็ upsert แถวเดิม
  `csa-<customerId>` (`cartSessionSync.ts:47-57`) และ restore เฉพาะเมื่อ local ว่าง
  (`cartPersistence.ts:281-294` — ไม่ merge ทับ local)
- **Hydration/reload/browser context:** hydration กู้จาก local (`cartPersistence.ts:254-302`)
  หรือ server (logged-in) แล้ว `setHydrated()` · snapshot สำรอง `bmb:cart-from-link` อายุ 30 นาที
  เติมเฉพาะตอนตะกร้าว่างและไม่มี `?cart=` ใน URL (`Layout.tsx:221-265`) · FB WebView ↔ Chrome
  ไม่แชร์ storage — สะพานเดียวคือตัวลิงก์ (`InAppBrowserBanner.tsx:12-14`) · param อาจโดน
  double-encode ข้าม app → `normalizeCartParam` ถอด `%` ซ้ำได้ (`cartDeepLink.ts:163-181`)
- **ใช้กับ QR รายเมนูโดยตรงได้ไหม:** ❌ ถ้าใช้ `?cart=` ตรง ๆ — สแกน QR เมนูที่ 2 จะ
  `clearCart()` ล้างเมนูที่ 1 ทิ้งทันที (ขัดโจทย์ "สแกนหลายเมนูลงตะกร้าเดิม") →
  ต้องมี handler/param แบบ additive แยกต่างหาก ห้ามเปลี่ยนความหมาย `?cart=` เดิม
  (สเปกล็อกไว้ที่ `BMB_MASTER_PRODUCT_SPEC.md:85,115` และเทสต์ `r104OneLinkOneCart.test.ts:108-125`)

## 4. Additive QR Cart Feasibility — ทำได้บน `cartStore.addItem()` เดิม ไม่ต้องแก้ business logic

`addItem(product, qty, customizations, mode)` (`cartStore.ts:100,144-193`) รองรับครบทุกกรณี:

| กรณี | พฤติกรรมเดิม | หลักฐาน |
|---|---|---|
| เมนูต่างกัน | append เป็นบรรทัดใหม่ | `cartStore.ts:176-187` |
| เมนูเดิม + options เดิม | merge qty + คำนวณ subtotal ใหม่ | `cartStore.ts:162-175` |
| เมนูเดิม + options ต่าง | แยกบรรทัดด้วย `lineKeyFor(product::mode::optionsSig)` | `cartStore.ts:49-57,162-166` |
| เมนูถูกลบ/ปิดขาย | handler ฝั่ง landing ต้อง resolve จาก catalog ก่อน (เหมือน `Layout.tsx:136-140`) — `addItem` เองไม่เช็ก | `cartPersistence.ts:169-176` เป็นแบบอย่าง drop+report |
| Same-day / Pre-order | mode มาจากบรรทัด; มีบรรทัด PRE_ORDER อย่างน้อย 1 → ทั้งตะกร้าเป็น PRE_ORDER (`deriveCartMode`) | `cartStore.ts:38-41`; eligibility จริงเช็กซ้ำที่ checkout `CheckoutPage.tsx:642-658` และ server |
| Add-ons / customization | ส่ง `customizations` ได้เลย แต่ QR รายเมนูไม่มี options → ต้องตัดสินใจว่าจะลงแบบไม่มี addon หรือเปิดตัวเลือกก่อน (ดูข้อ 10) | `cartStore.ts:177` (`addOnTotalFor`) |
| Tenant/Brand isolation | `addItem` บล็อกข้าม tenant (`context_blocked`); เปลี่ยน brand = ล้างตะกร้าทั้งก้อน — แต่ปัจจุบัน brand routing ปิดเป็น default | `cartStore.ts:148-155,230-265`; `BrandProvider.tsx:37,87` (`FEATURE_BRAND_ROUTING` ไม่เป็น 'true' = ไม่ทำงาน) |
| Duplicate scan / reload | ต้องทำ guard ใหม่ระดับ QR handler (fingerprint แยกจาก `?cart=`) + strip param หลังลงตะกร้า — ตรรกะต้นแบบมีแล้วที่ `Layout.tsx:99-106,176-187` | — |
| Persistence หลาย QR | ทุก `addItem` ถูก subscribe เขียนลง local ภายใน 200ms (`cartPersistence.ts:258-262`) และ logged-in sync ขึ้น server ภายใน throttle 60 วิ (`cartSessionSync.ts:90-107`) — ไม่หายตราบใดอยู่ browser context เดียวกัน | — |

**วิธีเชื่อมต่อที่กระทบน้อยที่สุด:** handler ใหม่แบบ additive แยกจาก effect `?cart=`
ใน `Layout.tsx` — decode พารามิเตอร์ QR รายการเดียว → resolve กับ `getProducts()` →
เช็ก `is_available` → เรียก `addItem` ตรง ๆ (ห้าม `clearCart`) → dedup fingerprint ของตัวเอง →
strip param → toast + เปิดตะกร้า/ไป checkout ไม่แตะ `cartDeepLink.ts` เดิมแม้แต่บรรทัดเดียว
(สร้างไฟล์ lib ใหม่สำหรับ QR param แยกต่างหาก)

## 5. Checkout Readiness — พร้อมใช้ทันทีเมื่อตะกร้ามีของ

- **Cart → Checkout:** ปุ่มเดียว `Link to="/checkout"` (`CartPage.tsx:128-130`), ล็อกถ้ามีสินค้า
  preorder เก่าเกินวัน (`CartPage.tsx:13`)
- **Empty/hydration guard:** ถ้าตะกร้าว่างหลัง hydrate แล้วและยังไม่เพิ่งสั่ง → redirect `/cart`
  (`CheckoutPage.tsx:540-546`) — Landing ของ QR ต้องลงตะกร้าให้สำเร็จก่อน navigate
  ไม่งั้นลูกค้าจะเด้งไป `/cart` แทน checkout
- **Guest:** OTP flow ครบในหน้า checkout เอง — ส่ง SMS → ยืนยัน → ออก session แล้วฟอร์มปกติ
  (`CheckoutPage.tsx:212-259`, import `guestCheckout` ที่ `:28`) ไม่ต้องสมัครสมาชิกก่อน
- **Logged-in:** ใช้ `customer` จาก authStore; effects ข้าม fetch ถ้า guest กัน 401
  (`CheckoutPage.tsx:128,268,331,350`)
- **Delivery/Pickup:** เลือกได้ (`CheckoutPage.tsx:162-163`), pickup นอกเวลาเปิดมี ack พิเศษ (`:164-168,591-596`)
- **Same-day/Pre-order:** mode derive จากเนื้อตะกร้า (`:135`), วันส่งล็อกตามปฏิทินเมนู (`:146-148`),
  รอบส่ง+cutoff ตรวจที่ client และ RPC ซ้ำ (`:609-638`)
- **Payment/Order:** สร้างออเดอร์ผ่าน RPC เดิม → `navigate('/payment/<order>')` (`:916`);
  revalidate ตะกร้ากับ catalog สดก่อนส่ง (`:530-538`); กันส่งซ้ำด้วย submit-key ring ข้าม reload (`:548-552`)
- **เพิ่มเมนูหลังเข้า Checkout:** ไม่มีปุ่ม "เพิ่มเมนู" ตรงใน Checkout — มีแค่ "← กลับตะกร้า"
  (`CheckoutPage.tsx:1035`) แล้วกลับไปเมนูจากตะกร้า/หน้าร้าน ตะกร้าไม่หายเพราะเป็น store เดียว
  (ยกเว้นไปเปิดลิงก์ `?cart=` ซึ่งจะ replace) — ถ้าต้องการสแกน QR ระหว่างอยู่ checkout
  ต้องออกแบบ landing ให้กลับมา checkout ที่ตะกร้าเดิม (ข้อ 10)

**ตอบคำถามหลัก:** ลูกค้าสแกน QR → เมนูลงตะกร้า → เปิด Checkout ด้วยรายการนั้นได้ทันที
**หลังมี additive handler** (โครง checkout รออยู่แล้ว); เพิ่มเมนูทีหลังทำผ่านกลับตะกร้า/หน้าร้าน

## 6. Production Test Evidence (แยก A–E)

| ชั้น | `?cart=` (Social AI) | QR รายเมนู (งานนี้) |
|---|---|---|
| A. Implemented in source | ✅ `cartDeepLink.ts` + `Layout.tsx:76-265` + mirror ฝั่ง EF `socialOrderIntake` | ❌ ไม่มี |
| B. Covered by automated tests | ✅ Vitest: `cartDeepLink.test.ts`, `r104OneLinkOneCart.test.ts:108-125`, `fbCartBridgeIAB.test.ts`, `r101CartHandoffFix.test.ts`, `cartLineIdentity.test.ts`, `cartPersistence.test.ts` (ส่วนใหญ่ source-contract/jsdom) | ❌ ไม่มี (เทสต์ QR ที่มีเป็นของสติกเกอร์) |
| C. Deployed to production | ✅ โค้ด deploy ผ่าน CF Pages auto จาก `main` (HEAD = origin/main) — แบนเนอร์ IAB ใช้ `encodeLiveCartParam` v2 แล้ว | ❌ N/A |
| D. Tested on real mobile browser | ⚠️ มีประวัติ Owner live test หลายรอบแต่ยังมี FAIL ค้างและงานกลุ่ม I (cart bridge) ยัง `LIVE_TEST_PENDING` (`README.md:69,153`, `BMB_WORK_QUEUE.md` กลุ่ม R100–R104) | ❌ NOT RUN |
| E. Owner accepted | ✅ ความหมาย replace ของ `?cart=` รับแล้ว (R104) — เป็นสเปกล็อก ไม่ใช่สิ่งที่ต้องเปลี่ยน | ❌ ยังไม่มีให้รับ |

หมายเหตุ: Playwright มีจริง (`playwright.config.ts:2-11`, baseURL localhost:5199) และมี
`e2e/admin-shell-mobile.spec.ts` เป็นตัวอย่าง spec สมัยใหม่ ส่วนใหญ่ใน `e2e/` เป็น probe `.cjs`
รายรอบ + SQL contracts — ไม่มี spec สำหรับ QR ordering เลย ผล unit test ของ `?cart=`
ห้ามนับแทนหลักฐาน real-mobile E2E ของ QR ตามกฎงาน

## 7. QR Capability Gap Table

| # | ความสามารถที่โจทย์ต้องการ | สถานะ | ช่องว่างที่ต้องสร้าง |
|---|---|---|---|
| 1 | สแกน QR เมนู → เมนูลงตะกร้า | ❌ ขาดทั้งหมด | QR URL contract + additive landing handler |
| 2 | หลาย QR → ตะกร้าเดิม (ไม่ล้าง) | ❌ `?cart=` เป็น replace | handler แบบ append-only แยก param (ห้ามแตะ `?cart=`) |
| 3 | เปิด Checkout พร้อมรายการทันที | ✅ โครงพร้อม | เรียก `setCheckoutOpen(true)` / navigate หลัง add สำเร็จ (ต้นแบบ `Layout.tsx:174-175`) |
| 4 | สั่งผ่าน Checkout/Order เดิม | ✅ ครบ | ไม่ต้องสร้างอะไร — ใช้ของเดิม |
| 5 | Admin สร้าง/พิมพ์/ดาวน์โหลด QR รายเมนู | ❌ ไม่มี | UI ใน Admin Products ใช้ `qrcode` ที่มีอยู่ |
| 6 | กันสแกนซ้ำ/reload บวกซ้ำ | ⚠️ มีต้นแบบ (fingerprint ของ `?cart=`) | fingerprint แยกสำหรับ QR + strip param |
| 7 | เมนูหมด/ถูกลบ/ผิดโหมด | ⚠️ มีต้นแบบ resolve+drop | reuse pattern `Layout.tsx:136-147`, mode derive จาก product flags (`bmbAdminApi_products.ts:38-42,108-121`) |
| 8 | Add-ons ตอนสแกน | ⚠️ `addItem` รองรับ แต่ UX ยังไม่มี | ตัดสิน: bare add vs เปิด `OrderBuilderModal` (ข้อ 10) |
| 9 | Analytics แหล่ง QR | ❌ ไม่มี | เฟสแรกไม่ต้องมี — ถ้าจะมีเป็น migration แยก รอ Owner อนุมัติ |

## 8. Production Risks / Known Failures ที่เกี่ยวโดยตรง

1. **ใช้ `?cart=` ทำ QR = ข้อมูลหายทันที** — สแกนเมนูที่ 2 ล้างเมนูที่ 1 (`Layout.tsx:155`) เป็นกับดักอันดับ 1
2. **Double-add:** `replaceState` fail ใน IAB ทำให้ param ค้าง → กันด้วย fingerprint
   (ต้นแบบ `Layout.tsx:99-106`) QR handler ต้องทำแบบเดียวกันตั้งแต่วันแรก
3. **Storage ไม่ข้าม browser/app:** QR สแกนด้วยกล้องเปิดเบราว์เซอร์เริ่มต้น — ถ้าลูกค้าเปิดสลับแอป
   ตะกร้า guest ไม่ตามตัว (`InAppBrowserBanner.tsx:12`) ต้องสื่อใน landing ว่าใช้ browser เดียว
4. **Add silently ไม่ตรงสเปกเมนูมีตัวเลือก:** เมนูที่มี addon บังคับจะลงตะกร้าแบบเปล่า
   ครัวเห็นออเดอร์ผิดสเปก — ต้องมี gate ก่อน bare-add
5. **Mode ผิด:** hardcode `SAME_DAY` แบบ handler เก่าจะพังกับเมนู preorder-only/ปฏิทิน
   (สเปกวันส่งที่ `CheckoutPage.tsx:146-148,661-665` แยกเกิน 1 วัน = สั่งไม่ได้)
6. **เอกสาร drift:** อ้าง README (R105b) แทนโค้ดจะประเมินสถานะผิด — รอบนี้ยึด HEAD `eba91ba` เป็นหลัก

## 9. Missing Work Packages (เสนอ — รอ Owner อนุมัติก่อนเริ่ม WP1)

- **WP1 — Additive QR landing (หัวใจ):** ไฟล์ lib ใหม่สำหรับ QR param (encode/decode รายการเดียว
  + fingerprint) และ handler แยกใน `Layout.tsx` — resolve catalog → `addItem` (ไม่มี clearCart)
  → strip param → toast → เปิดตะกร้า ตัว `?cart=` เดิมไม่แตะแม้แต่บรรทัดเดียว
- **WP2 — QR URL contract + mode/eligibility:** กำหนด param เดียวตายตัว (ข้อเสนอ `/shop?add=<b64>`)
  derive mode จาก `available_same_day/available_preorder` + ปฏิทินเมนู ให้ตรงเมนูหน้าร้าน,
  เมนูใช้ไม่ได้ = toast ชัดเจนแบบ `Layout.tsx:142-145`
- **WP3 — Admin QR generator:** ปุ่มต่อเมนู + ปุ่มรวมต่อหมวด + พิมพ์/ดาวน์โหลด PNG
  ใช้ dynamic import `qrcode` แบบ `printService.ts:324` — client-only ไม่มี migration
- **WP4 — Checkout add-more UX:** ปุ่ม "เพิ่มเมนูอื่น" ใน Checkout/Cart ที่กลับไปหน้าร้านโดยตะกร้าคงอยู่
  และข้อความชวนสแกน QR เพิ่ม (ถ้า Owner เลือก flow สแกนต่อเนื่อง)
- **WP5 — Tests + Production verification:** unit matrix ข้อ 11 + Playwright mobile-context spec
  บน production แบบไม่สร้างออเดอร์จริง (ตรวจตะกร้า/toast/dedup) + Owner live test มือถือจริง

## 10. การตัดสินใจที่ต้องให้ Owner เลือกก่อน WP1 (มีผลต่อโค้ด)

1. **Landing แบบไหน?** (แนะนำ: เมนูไม่มี addon → ลงตะกร้า+เปิดตะกร้าทันทีแบบ `?cart=` ทำอยู่;
   เมนูมี addon → เปิดตัวเลือกก่อนจึงลงตะกร้า) ทางเลือกอื่น: เปิดหน้าเมนูให้เห็นรายละเอียดก่อนเสมอ
2. **สแกนเมนูเดิมซ้ำ** = +1 ทันที หรือถามยืนยันก่อน (QR พิมพ์ตายตัวแยกไม่ออกว่าตั้งใจเพิ่มหรือสแกนพลาด)
3. **ปลายทางหลังลงตะกร้า:** เปิดแผงตะกร้า (แบบปัจจุบัน) หรือพาไป `/checkout` เลย
4. **Analytics แหล่ง QR:** เฟสแรกไม่ทำ (client-only) หรือต้องการนับยอดสแกนตั้งแต่ต้น (มี migration)

## 11. Exact Files Likely to Change (ถ้าอนุมัติ WP1–WP5)

| ไฟล์ | เปลี่ยนอะไร | ระดับเสี่ยง |
|---|---|---|
| `src/lib/qrCartLink.ts` (ใหม่) | encode/decode param รายการเดียว + fingerprint + strip URL — ไม่แตะ `cartDeepLink.ts` | ต่ำ (ไฟล์ใหม่) |
| `src/components/layout/Layout.tsx` | เพิ่ม effect แยกสำหรับ QR param ข้าง effect `?cart=` เดิม — ห้ามแก้พฤติกรรม effect เดิม | กลาง (ไฟล์นี้พัง = ทั้งเว็บ) |
| `src/pages/admin/*` (หน้า Products/MenuHub) | ปุ่มเจน/พิมพ์/โหลด QR รายเมนู+รายหมวด | ต่ำ |
| `src/pages/CheckoutPage.tsx` | ปุ่มเพิ่มเมนู (WP4) — เพิ่มลิงก์อย่างเดียว ไม่แตะ submit/payment | ต่ำ |
| `src/store/cartStore.ts` | **ไม่ต้องแก้** — `addItem` พอใช้แล้ว | — |
| `src/components/order/OrderBuilderModal.tsx` | เฉพาะถ้า Owner เลือก flow เปิดตัวเลือกต่อจาก QR | กลาง |
| ไฟล์เทสต์ใหม่ `src/__tests__/qrCart*.test.ts`, `e2e/qr-order.spec.ts` | unit + Playwright mobile-context | ต่ำ |

## 12. Existing Files / Business Logic ที่ห้ามเปลี่ยน

- ความหมาย `?cart=` = REPLACE (`Layout.tsx:155`, `BMB_MASTER_PRODUCT_SPEC.md:115`) และ
  round-trip กับ EF `socialOrderIntake` (`cartDeepLink.ts:7-9`) — ห้ามแก้ให้เป็น merge
- `cartStore.addItem`/`lineKeyFor` semantics (`cartStore.ts:49-57,144-193`)
- กฎ restore ของ `cartPersistence.ts` (local ชนะ server, `cartPersistence.ts:277-294`)
- ท่าที guest ไม่ sync server (`cartSessionSync.ts:11-12,41-43`)
- ไส้ใน Checkout: RPC สร้างออเดอร์, payment intent, submit-key, eligibility (`CheckoutPage.tsx:548-552,610-665,916`)
- ห้ามสร้าง Cart/Checkout/Order ซ้ำ — ใช้ตัวเดิมทั้งหมดตามโจทย์

## 13. Required Test Matrix (ขั้นต่ำก่อนเปิดแอด)

| # | กรณี | วิธีตรวจ |
|---|---|---|
| 1 | สแกนเมนู A → ตะกร้ามี A, เปิดตะกร้าเห็นยอดถูก | unit handler + Playwright mobile |
| 2 | สแกน B ต่อ → ตะกร้ามี A+B (ไม่ replace) | unit (นี่คือ regression หลักที่กันกับดักข้อ 8.1) |
| 3 | สแกน A ซ้ำ → พฤติกรรมตามมติข้อ 10.2 | unit + live มือถือ |
| 4 | reload หน้า landing หลัง add | param ถูก strip + fingerprint กันบวกซ้ำ |
| 5 | เมนูเดียวกัน ต่างโหมด (same-day vs preorder) | unit derive mode + schedule |
| 6 | เมนูหมดอายุ/ถูกลบ/ปิดขาย | toast ชัดเจน ตะกร้าเดิมไม่หาย |
| 7 | เมนูมี addon บังคับ | ลงตะกร้าแบบมี addon ครบ หรือเปิดตัวเลือกตามมติ |
| 8 | Guest สแกน → Checkout → Guest OTP → สั่งสำเร็จ | Playwright + Owner live (ห้าม AI สร้างออเดอร์จริงในรอบ audit) |
| 9 | Logged-in สแกนข้ามเครื่อง | server cart sync เห็นรายการเดิม |
| 10 | เปิด `?cart=` เดิมหลังมี QR handler | พฤติกรรม replace เดิมไม่เพี้ยน (เทสต์ `r104OneLinkOneCart` ต้องเขียว) |
| 11 | สแกนจาก FB IAB / Chrome สลับแอป | ข้อความ/แบนเนอร์บอกทางออก ไม่เงียบ |

## 14. Data Impact Assessment

- **รอบ Audit นี้:** ไม่มีผลกระทบข้อมูลใด ๆ (อ่านอย่างเดียว ไม่สร้างออเดอร์/ข้อมูลทดสอบ)
- **WP1–WP4 (ถ้าอนุมัติ):** client-only ทั้งหมด — QR encode แค่ product id (+qty/mode ตามมติ)
  ไม่มีราคา/PII ใน URL (หลักการเดียวกับ `cartDeepLink.ts:9`) ดังนั้น **ไม่ต้อง migration**
  ไม่แตะตารางใด ๆ ราคา/stock/โหมดตัดสินใหม่ทุกครั้งที่ resolve catalog และตอนสร้างออเดอร์ที่ server
- **Analytics (ถ้า Owner ต้องการในข้อ 10.4):** เป็น migration ใหม่แยกต่างหาก ต้องอนุมัติแยก
  — ไม่รวมใน WP1–WP4 โดยปริยาย
- **QR ที่พิมพ์แจกจริง:** ถาวรตาม product id — เมนูถูกลบ/ปิดขาย landing ต้องคืนข้อความชัดเจน
  (ทำใน WP2) ห้ามให้ redirect เงียบไปหน้าเปล่า

## Final Decision: PARTIALLY READY

โครงสร้างตะกร้า (`addItem` แบบ additive + persistence + server sync), Checkout
(guest OTP/logged-in/delivery/pickup/same-day/preorder/payment) และ Order เดิม
**พร้อมรับงานทันทีโดยไม่ต้องสร้างระบบซ้ำ** — แต่ชั้น QR รายเมนูยังขาดครบทั้ง 3 ชั้น:
URL contract แบบ additive (ใช้ `?cart=` แทนไม่ได้เพราะเป็น replace), landing handler
ที่ append อย่างเดียว และ Admin QR generator สำหรับพิมพ์แจก
**ห้ามเริ่มพัฒนาโฆษณา/แจก QR ก่อน WP1–WP3 + Test Matrix ข้อ 13 ผ่าน และ Owner ตัดสินข้อ 10**
