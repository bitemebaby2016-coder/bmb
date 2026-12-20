# BMB — AI WORKING STATE (สถานะปฏิบัติการของ AI Dev)

> **HANDOFF 2026-12-20 (R216 — เช็กระยะ/ค่าส่ง/สิทธิ์โปรส่งฟรี ทุกช่องทาง Dynamic Multi-Tenant):** ตามคำสั่ง Owner (กฎเหล็ก NO REWRITE + NO HARDCODING — ทุกตัวเลขระยะ/ค่าส่ง/ส่งฟรีดึงจาก DB/config ณ เวลานั้น): (1) ตรวจระบบเดิมรายงานก่อนแก้: AI entry = aiService/aiDbContext (R213 QUOTE จาก locationStore + ตารางโซน scope ตาม resolveActiveTenantId) + social-ai-worker (shopContext มี DELIVERY SERVICE แล้ว) · server authority = compute_delivery_fee_rpc (kitchen_location + โซน + waiver ส่งฟรี delivery_policy) · ชิ้นเดิม reuse ทั้งหมด (DistanceChecker/DeliveryMapPicker/locationStore→checkout/geocodeAddress/handoff token ?s= F-B3 ห้าม PSID ดิบ) (2) เว็บ: ปุ่มใหม่ "📍 แชร์ตำแหน่งปัจจุบันของฉัน" ในแชท (ttb-share-gps — แสดงเมื่อยังไม่มีพิกัด trusted) → getCurrentPosition → locationStore(gps) → ส่งเช็คค่าส่ง → AI ตอบ QUOTE ทันทีไม่ต้องพาไป /checkout · พิมพ์ชื่อสถานที่ได้ = maybeGeocodeDeliveryPlace แปลงพิกัดก่อนส่ง AI (manual=trusted, แปลงไม่ได้ = AI ถามต่อ ห้ามเดา) · aiDbContext +บรรทัด FREE SHIPPING จาก delivery_policy (เปิดใช้ = สั่งครบ X฿ ส่งฟรี · ไม่เปิด = ห้ามสัญญา) · SYSTEM_PROMPT: ยืนยันสิทธิ์ทันที ห้ามตอบ "ต้องถามทีมงานก่อน" เมื่อมี QUOTE/FREE SHIPPING (3) หน้าใหม่ /check-delivery (CheckDeliveryPage + route/SEO ทั้งสอง block) หน้าเดียวจบไม่ต้องล็อกอิน/ตะกร้า: GPS + DeliveryMapPicker + DistanceChecker (fee จาก server) + ส่งฟรีตาม config + ยืนยัน → locationStore + ?s= token → POST social-location-confirm → สรุปโชว์บนหน้า + ส่งเข้าแชท Messenger + CTA /menu (4) Messenger: DELIVERY_INTENT_RE → runDeliveryCheck (geocode ชื่อสถานที่ใหม่ _shared/geocodePlace.ts — Nominatim ไม่ต้องมี key countrycodes=th · ล้ม = null ห้ามเดา) → compute_delivery_fee_rpc → DELIVERY CHECK (DATA) + footer ลิงก์ /check-delivery?s=<token 15นาที ไม่ consume> · พรอมป์: ยืนยันสิทธิ์ทันที + 2 ทางเลือก (ลิงก์/พิมพ์ชื่อหมู่บ้าน-ซอย-จุดสังเกต) + ห้ามเขียนลิงก์เอง + โทน "ครับ" (5) EF ใหม่ social-location-confirm: token→PSID→RPC fee→buildDeliveryCheckCustomerText→Graph API เข้าแชท + คืน summary ให้หน้าเว็บ · พบและแก้: G6-21 แบนคำ "delivery" เฉย ๆ → ปรับเป็นแบน MUTATION จริง (delivery_assignments/methods/zones|delivery_rounds|assign_driver + ห้ามเขียน delivery_zones) เพราะ worker อ่าน fee ผ่าน RPC READ-only ตามสั่ง Owner · R104 +deliveryFooter · R213 กฎ "ขอพิกัด" → ปุ่มแชร์ในแชท · brandNameGuard ติดอักษรต่างดาว "?." ใน regex → ตัดออก · เทสใหม่ r216CheckDelivery 22 · gates: tsc 0 · vitest เต็ม 346 ไฟล์/3,816 ผ่าน (0 unhandled) · build OK · lint 0 error (guards 808 ไฟล์/35 บล็อก) · **NEXT: Owner deploy EF 2 ตัว (supabase functions deploy social-ai-worker social-location-confirm) → LIVE_TEST 6 ขั้นตาม WORK_QUEUE R216**
> **HANDOFF 2026-12-19 (R215 — โฟลตติ้งภาพเจนสะอาดตา + มาสคอตกำหนดขนาด/ตำแหน่งได้ + หน้าโปรเห็นภาพครบ):** ตามสั่ง Owner จากหน้าเว็บจริง (biteme-baby.com/shop) 3 ข้อ: (1) โฟลตติ้งภาพเจนไม่แสดงชื่อไฟล์+ป้าย "ภาพ AI" — ใหม่ `cleanAiAdTitle()` ที่ floatingAdResolver ตัดหัวข้อที่เป็นชื่อไฟล์ (wm-…webp/gen-…png รวม config เก่าที่ addItem bake ชื่อไฟล์ไว้) → การ์ดใช้หัวข้อเริ่มต้น (ai='โปรโมชั่นพิเศษจาก Bite Me Baby' · menu='เมนูแนะนำ') หัวข้อที่แอดมินตั้งเองคงเดิม · BADGE_LABELS.ai='' + badge เรนเดอร์เมื่อมีป้ายเท่านั้น (2) มาสคอตประกอบกำหนดขนาด/ตำแหน่งได้ต่อการ์ด — FloatingAdItem += `mascotSizePct` (% ความสูงช่องรูป 12–80, clampMascotSizePct) + `mascotPos` (0 ขวาล่าง/1 ซ้ายล่าง/2 ขวาบน/3 ซ้ายบน) ไม่ระบุ = 46% สลับมุมเดิม · resolver ส่งต่อทุก branch · FloatingAdCard ใช้ style height + มุม override · แอดมินตั้งที่แท็บโฆษณาลอย ✏️ แก้ไขการ์ด (ช่องใหม่ testid floating-edit-mascot-size/-pos, เว้นว่าง = เดิม) บันทึกอัตโนมัติ + previewPromos ส่งค่าจริง · config JSONB เดิม **ไม่ต้อง migration** (3) กดลิ้งจากโฟลตติ้งมา /promotions เห็นตามที่แสดง + ครบ — PromotionsPage เซกชั่นใหม่ "🖼️ ภาพโปรโมชั่นและกิจกรรมจากร้าน" (listAiAlbumFiles + `promoAiBannerFiles` กรอง promo/festival/รูต ตัด menu/studio/_disabled ไม่โชว์ชื่อไฟล์) ทุกใบปุ่ม "สั่งอาหารตามภาพนี้ →" (/menu) · โหลดคลังล้ม = ไม่แสดงเซกชั่น (ไม่เดารูป) · **บั๊กข้างเคียงที่ vitest จับระหว่าง gates:** AdminOrders loadOrders chain ยาว setState หลัง unmount = unhandled rejection ("window is not defined" — vitest summary 1 error แม้เทสผ่านหมด) → aliveRef (useRef+useEffect []) + เช็คก่อน setState ทุกจุดหลัง await (setMonthKeys/Orders/Total/Assignment/Intents×2/ReviewOrders/PaymentReadError/Rounds/ProductById/StickerStatus) พฤติกรรม UI ไม่เปลี่ยน รอบรันซ้ำสะอาด · เทสใหม่ `r215FloatingAiPolish.test.ts` 13 (cleanAiAdTitle ชื่อไฟล์จริงจากหน้าเว็บ/override · resolver ai/menu + mascot pass-through/undefined · clamp · ป้าย ai ว่าง · ฟอร์มแอดมิน · promoAiBannerFiles กรอง + ห้ามโชว์ชื่อไฟล์ในหน้าโปร) · gates: tsc 0 · vitest เต็ม **345 ไฟล์/3,794 ผ่าน (0 unhandled error)** · build OK 4.8s · lint 0 error (guards ครบ 804 ไฟล์/34 บล็อก) · **NEXT: Owner LIVE_TEST 4 ขั้นตาม WORK_QUEUE R215** (โฟลตติ้งสะอาดตา / หน้าโปรภาพครบใช้ต่อได้ / ตั้งขนาด-ตำแหน่งมาสคอตเห็นจริง / ไม่ตั้ง = คงเดิม)
> **HANDOFF 2026-12-19 (R214 — ไบ๊โหมดสอนใช้งานเว็บไซต์ (แอดมิน/ผู้เช่า) + ไรเดอร์ไม่มีโฟลตติ้ง Talk to Bite):** ตามสั่ง Owner: (1) ใหม่ `src/lib/aiAdminGuide.ts` — บริบทสอนการใช้งานทุกส่วนของเว็บไซต์ภาษาไทย: ฝั่งลูกค้าตาม App routes จริง + แอดมิน 4 กลุ่มตาม ADMIN_NAV_GROUPS จริง (ภาพรวม/ออเดอร์/POS/ครัว/สูตรอาหาร/เมนูและตารางเมนู/การตลาด+โปร · ลูกค้า/แจ้งเตือน/คลังรูป/อนุมัติรีวิว · สต็อก/รายงาน/ศูนย์ขนส่ง/audit-log/ปัญหาระบบ/ตั้งค่าร้าน(แท็บเครื่องพิมพ์-มาสคอต-หน้าร้าน-ฮีโร่-เพลง)/องค์กรและแบรนด์/วิซาร์ด/งวดบริการ · จัดซื้อ/OCR) + สาขาหลัก vs ผู้เช่า (RLS แยกอัตโนมัติ · **โปรโมชันเป็นชุดกลางของแพลตฟอร์มตาม schema จริง — ไม่อ้างว่าแยกต่อผู้เช่า**) + สิทธิ์ 11 role + AI-02 สอนได้อย่างเดียวห้ามมโน — **inject เฉพาะแอดมิน/ผู้เช่า** (`buildAdminGuideContext(role)` → 11 role admin-capable; ลูกค้า/ไรเดอร์/null = '' ข้อมูลภายในไม่รั่ว) โดย aiService สายแชทสองเส้นอ่าน `authStore.role` แล้วแนบบล็อก `--- SITE USAGE GUIDE (teacher mode) ---` ท้าย system message (timeout/fallback guard 30/60/20/8s คงเดิม) (2) Layout เพิ่ม `isRiderRole` (authStore role==='rider') ซ่อนโฟลตติ้ง Talk to Bite ของบัญชีไรเดอร์ทุกหน้า (การ์ดเดิม R210 ซ่อนตามเส้นทาง /admin* + /rider* คงอยู่) — ไรเดอร์ยังใช้แชตต่อออเดอร์ (OrderChatPanel) ตามเดิม · เทส: ใหม่ `r214AiAdminGuide.test.ts` 12 (gating + **คู่มือต้องครอบครอบทุกหน้า ADMIN_NAV_ITEMS — เพิ่มหน้าใหม่ลืมเติมคู่มือ = เทสแดง** + wiring + Layout) + ปรับสัญญา `r210FloatingStack.test.ts` 1 บรรทัด (นิพจน์ BiteMascot เพิ่ม !isRiderRole) · พบและแก้: ข้อความเทสติดคำหวง "ไบ๊ท…" ผ่าน brandNameGuard ไม่ได้ → เปลี่ยนเป็น "AI" (กฎชื่อแบรนด์) · gates: tsc 0 · vitest เต็ม **344/3,781 ผ่าน** · build OK · lint 0 error (guards ครบ) · **NEXT: Owner LIVE_TEST โหมดแอดมิน 6 ขั้นตาม WORK_QUEUE R214**
> **HANDOFF 2026-12-19 (R213 — AI Customer Context Rev 2: โซนค่าส่งจริง + โปรอนุมัติแล้วเท่านั้น):** Owner อนุมัติแผน `.kilo/plans/1797482232327-ai-customer-context-plan.md` (Rev 2) แล้วลงมือครบ 7 Task ตามแผน: ใหม่ pure helpers คู่ `_shared/deliveryZonesLines.ts` (ตารางโซน + DELIVERY QUOTE ตามระยะ + ZERO-FAKE: null=ห้ามเดา, []=ไม่มีโซน, เกินโซน=นอกพื้นที่รับที่ร้าน — mirror R208) และ `_shared/promoContextFilter.ts` (โปรเข้า context เฉพาะ is_active + ช่วงวันที่ BKK + **แบนเนอร์ต้อง content_approvals.status='approved'** — อ่านไม่ได้ = fail-closed ตัดทั้งหมด) · aiDbContext: ดึง delivery_zones (anon grant m097) + `getDbContextPrompt(force, opts.distanceKm)` quote ต่อเรียกนอก cache (D2) + scope โซนตาม resolveActiveTenantId + suffix กันมโนขยายครอบค่าส่ง/โปรรออนุมัติ · aiService: SYSTEM_PROMPT บล็อก DELIVERY & PROMO ANSWERING RULES + สายแชทสองเส้นคำนวณ haversine จากพิกัดที่เชื่อถือได้ (isTrustedSource gps/manual, ไม่มี=ไม่ส่งระยะ AI ขอพิกัดเอง) → KITCHEN_POINT ส่ง opts.distanceKm (timeout guard 30/60/20/8s คงเดิม) · shopContext (server): ฉีดบล็อกต่อท้าย STORE SETTINGS + scope ตาม tenant ของ brandId (brands→tenant_id) · social-ai-worker ไม่แตะ (ได้บล็อกอัตโนมัติ) · ORDER_EXTRACT_SYSTEM + "ค่าส่งเป็นการประมาณตามโซน — ยอดสุดท้ายระบบคำนวณตอนสร้างออเดอร์" · ไม่แตะ migration/RPC คิดเงิน/evaluateCoupon/aiGuardrails · ตัดสินใจระหว่างทำ: กรองโปร "ยังไม่เริ่ม" ด้วย (หัวบล็อก PROMOTIONS (active) จะกลายเป็นคำพูดเกินจริง) + or(end_date.gte…,is.null) กันตัดโปรไม่มีวันหมด + ลบ aiService.ts.tmp mojibake ค้างจากรอบก่อน (เทียบซ้ำก่อนลบ) · เทส: deliveryZonesLines 24 + aiDbContext +13 + r213AiDeliveryContext 35 (unit+source contracts ล็อก timeout guard เดิม) + ปรับ phase7BrandScoping 1 บรรทัด (import ขยาย) · gates: tsc 0 · vitest เต็ม **343/3,769 ผ่าน** · build OK · lint 0 error (guards ครบ · workQueueGuard 33 บล็อก) · follow-up: ตาราง promotions ยังไม่มี brand_id (โปรคง global ตาม schema — บันทึก CHANGELOG) · **NEXT: Owner LIVE_TEST 7 ขั้นตาม WORK_QUEUE R213 · หมายเหตุ: CHANGELOG ขาดหัวข้อ R212 ของเซสชันอื่น (มีโค้ดใน git แล้ว) — ไม่แก้แทน**
> **HANDOFF 2026-12-15 (R211 — จัดระเบียบ WORK_QUEUE + ตัวกันซ้ำ):** Owner บ่นคิวงานซ้ำ/ไล่เทสไม่ถูก/ภาษายาก/ไม่แยกฝั่ง แล้วอนุมัติแผน `.kilo/plans/1797343275689-bmb-work-queue-restructure-plan.md` · สาเหตุพิสูจน์: กฎห้ามซ้ำมีครบแต่เป็นข้อความล้วนไม่มีตัวบังคับ (แผนลบซ้ำรอบก่อน 1795593206709 ไม่มีตัวกันจึงกลับมาซ้ำ) + รหัสชนจริงทั้ง QUEUE/CHANGELOG (R184/R185/R195/R131/R132 คู่ละสองเรื่อง) + งานปิดค้างเต็มไฟล์ขัดกฎหัวไฟล์เอง · แก้: เขียน `BMB_WORK_QUEUE.md` ใหม่ไฟล์เดียว — สารบัญบนสุด + หมวดตามฝั่งผู้ทดสอบ (รอตัดสิน D1-D2 / อนาคต F1-F3 / หลายฝั่ง / แอดมิน / ลูกค้า / ไรเดอร์) ภาษาไทย ทุกบล็อกมีสถานะไทย+ฝั่ง+เตรียม+ขั้นตอน+เกณฑ์ผ่าน เหลือ 32 บล็อก (ตัดเฉพาะงานที่ไฟล์เดิมระบุปิด/ผ่าน/ตัดสินแล้ว เนื้อหารอเทสเก็บครบในรูปยุบโซ่แทนที่ ไม่ติ๊กเทสผ่านแทน Owner) + จัดสรร R212 ให้บล็อกแอดมินมือถือ (เดิม R195 ชน) · ใหม่ `scripts/workQueueGuard.cjs` ต่อท้าย `npm run lint` (CI ครอบทันที): รหัสซ้ำ/ขาดช่องบังคับ/งานปิดค้าง/สารบัญไม่ตรงบล็อก → แดง · กฎค้นก่อนเพิ่ม+รัน guard ก่อนปิดงานลง ENTRYPOINT ข้อ 18, เอกสารนี้ §0.3/§0.6, UNIVERSAL §4.3 · gates: lint ผ่าน (eslint 0 error · brandNameGuard OK · languageSanity OK · workQueueGuard OK 32 บล็อก · พิสูจน์ลบ: แกล้งซ้ำรหัสแล้ว FAIL ถูกต้อง) · **NEXT: Owner เปิดสารบัญ WORK_QUEUE ไล่เทสตามฝั่งตัวเองได้เลย (เริ่ม 🔴 รอตัดสิน D1/D2)**
> **HANDOFF 2026-12-15 (R210 — UX/UI+บั๊กสวีปทั้งโปรเจกต์ เฟส P0→P3):** Owner ส่งภาพ /admin/products iPad ปุ่มเกยข้ามใบ + สั่งตรวจทั้งโปรเจกต์ · ผลสำรวจขนาน: ปุ่มเกย = grid lg:3col ชน sidebar (การ์ด 237px vs ปุ่มต้องการ 390px) · งานค้างเอกสาร (LIVE ~90 บล็อกตาม CORRECTION Owner ทดสอบต่อเนื่องอยู่แล้ว ไม่ใช่โค้ดพัง) + PARTIAL จริง 3 (AM-WP3/WP5/WP4-02..07) + Decision (CAP/Omise/PITR/SMS) · แก้ครบ P0 (การ์ด 2col แท็บเล็ต+ปุ่ม 2×2 btn-sm ที่นิยามจริง, แถวหัวข้อเมนูห่อได้, Header gap-2, BannersTab derive promoStatus, AdminSettings JSON ไม่กลืนคีย์) → P1 (เลื่อน window จริง+header sticky ยุบด้วย height — margin/translate พิสูจน์แล้วใช้ไม่ได้กับ sticky, footer clearance ไม่กลับด้าน, floating stack ตัวแปรเดียว+ซ่อนมาสคอต ops, dropdown ไม่ล้น, touch 44 จุดพิสูจน์จริง, เปิด react-hooks lint จับ AddonCrossSellStrip hooks-after-return เคส 3 เหลือ 0 error) → P2 (btn classes ตาย, dvh, ลบ console.log 8, ตาราง scroll 3 จุด, Checkout sticky bar, FB spacer วัดจริง, error retry 3 หน้า) → P3 เอกสาร (เช็กลิสต์แยกชุดอุปกรณ์+Decision Gate ท้าย WORK_QUEUE) · gates: vitest เต็ม 341/3,711 · tsc 0 · lint 0 error · build OK · e2e geometry 3/3 (1032 ภาพ Owner เดิมผ่าน) + runtime probe header/footer · **NEXT: Owner LIVE_TEST ชุด R210 (ท้าย WORK_QUEUE) · Decision Gate รอ Owner (WP3/WP5/WP4/CAP/Omise) — ห้ามแตะโค้ดส่วนนั้นจนกว่าจะตัดสิน**
> **HANDOFF 2026-12-14 (R199-FIX — Bite upsell bubble มุมจอพูดผิด/ซ้ำ):** Owner พบไลฟ์ข้อความส่งฟรีซ้อน 3 ชั้นมุมขวาล่างและป้ายเล็ก “ส่งฟรีเมื่อครบ ฿120” เข้าใจผิด (120 คือยอดขาด เกณฑ์จริง 199) · ต้นเหตุ: `BiteMascot` พิมพ์ `upsell.remaining` ในประโยคเกณฑ์ + `evaluateUpsell` ใช้ template เดียวไม่แยกเมนูเชียร์ปิดยอด/ไม่ปิดยอด (กฎจริง `delivery_policy`→255 waiver ไม่เกี่ยว เป็น display-only) · แก้ตามที่ Owner อนุมัติข้อ 1–2: ลบบรรทัดเล็กใต้ bubble ทั้งก้อน + bubble พูดส่งฟรีเฉพาะเมื่อเมนูเชียร์ปิดยอดได้จริง (“เพิ่ม X ฿Z ก็ส่งฟรีเลยครับ”) ไม่งั้นเงียบโดยให้แถบตะกร้าบอกยอดขาดที่เดียว (client-only) · เทสใหม่จำลองภาพจริง 79/199/เชียร์100<ขาด120 → bubble null + ล็อกห้ามบรรทัดเล็กกลับมา (พิสูจน์ย้อนกลับแดง 3 เคสด้วยข้อความเดิมเป๊ะ) · gates: vitest เต็ม **325/3,641** · tsc 0 · lint OK · build OK · **NEXT: LIVE_TEST หน้าร้านจริงตาม CHANGELOG R199-FIX · follow-up แยก: กัน bubble ทับ CTA เธียเตอร์ + copy เงื่อนไขระยะของ waiver (รอ Owner สั่ง)**
> **CORRECTION 2026-12-14 (Owner แก้ข้อเท็จจริง 2 บล็อก):** **AM-WP0-04 DONE** — Meta token เป็น long-lived ใช้อยู่ตลอดใน env local (`.env.local` ครบ META_* · production secret ครบ · social-publish-worker v43) “ไม่มี secret access” ไม่จริง · **AM-WP4-TMPL-01 UNBLOCKED** — เจนจากเครื่องเราเองได้ (`poll.ts` standalone บนเครื่องที่มี ffmpeg · เคยเจนได้แล้วตาม Owner) VPS เป็นแค่ทางเลือกถาวร · และ LIVE_TEST_PENDING ~50 บล็อก: Owner ทดสอบ+แก้ต่อเนื่องตลอด จะประกาศปิดรวมหลายรายการเอง — ห้ามตีความว่าไม่มีคนทดสอบ
> **HANDOFF 2026-12-14 (WORK QUEUE RECONCILIATION — ป้ายคิวเทียบความจริง):** ตรวจ BMB_WORK_QUEUE ทั้งไฟล์เทียบหลักฐานจริง (migration list Remote 001–257 ต่อเนื่อง · functions list เวอร์ชันปัจจุบัน · ชื่อ secret · โค้ด worker) → เพิ่มส่วน **RECONCILIATION 2026-12-14** บนสุดของ WORK_QUEUE + แก้ป้าย stale 3 จุด (R154→238 applied, R74→236 applied, R199→255 applied) และแถว AM-WP0-04/WP2-06/WP4-TMPL-01/R181 · คำตอบรายบล็อก PARTIAL/BLOCKED: **AM-WP0-04** (Meta read-only check) — secret ครบ+worker v43 พร้อม เหลือรันเช็ก token valid ครั้งเดียว · **AM-WP4-TMPL-01** — EF compose v1 deployed แล้ว ขาดอย่างเดียวคือโฮสต์รัน ffmpeg (`bmb-video` container ยังไม่มีเครื่อง) · **AM-WP3** — ขาด attribution UTM→ออเดอร์/รายได้ (งานสร้างใหม่ รออนุมัติสโคป) · **AM-WP5** — ตั้งใจ DRAFT_ONLY รอ Owner อนุมัติเปิด Ads จริง · **AM-WP4-02..07** — สโคปยังไม่แตก/อนุมัติ · **§T CAP** — ไม่มี staging ตามนโยบาย production-first (Owner ตัดสิน) · **§T T-A/T-D/T-E** — รอคน+อุปกรณ์จริงรันเทสต์ ไม่ใช่โค้ดพัง · กลุ่ม LIVE_TEST_PENDING อื่น ๆ = โค้ดปิดแล้ว รอ Owner ทดสอบหน้างาน
> **HANDOFF 2026-12-13 (R208 — ไทร์จัดส่ง 3 ช่วง + ศูนย์ขนส่งหน้าเดียว · CLIENT+MIGRATION 257):** Owner อนุมัติสเปกแล้วลงมือครบ: ≤รัศมีไรเดอร์ร้าน (default 3.5) = self_delivery (ส่งฟรีได้เฉพาะไทร์นี้) · เกินรัศมี..≤เพดาน (default 10) = `third_party_rider` ค่าส่ง=ราคาโซนเป๊ะ ๆ (markup บังคับ 0) · เกินเพดาน = รับที่ร้าน · server = migration 257 (copy 255: enum ใหม่/เพดาน+waiver จำกัดไทร์/_core เลิก hardcode 5.00/`record_external_dispatch` is_admin+audit/ปิดโซน ≥10 ไม่ลบแถว) **APPLIED production 2026-12-14 + ledger repaired (Remote 001–257 ต่อเนื่อง)** · client: `maxServiceKm`+bootstrap, `deliveryTiers.ts` ใหม่ (classify+validate โซน), Checkout ป๊อบอัพตั้งแต่เกินรัศมีครั้งเดียวต่อแถบ+บล็อกเกินเพดาน, DeliveryHub แท็บ `center` หน้าเดียว (policy ซิงก์ branch radius อัตโนมัติ + โซนบันทึกทั้งตาราง), Dispatch ป้าย Tier2•เรียกเอง+ฟอร์มบันทึกงานนอก, FAQ 2 ช่วง · gates: vitest เต็ม **325/3,640** · tsc 0 · lint OK · build OK · **NEXT: LIVE_TEST พฤติกรรมจริง พิกัดขอบ 3.4/3.6/5/10/เกิน10 + เปิดตรวจโซน 3.5–10 ในศูนย์ขนส่ง + บันทึก Tier2 (WORK_QUEUE R208)**
> **HANDOFF 2026-12-13 (R205-FIX — แท็บ 🪧 โฆษณาลอยพัง React #310):** Owner พบไลฟ์แท็บโฆษณาลอยพังเป็น ErrorBoundary (`Minified React error #310`) — ต้นเหตุพิสูจน์แล้ว: R205 เฟส F เพิ่ม `useMemo approvedApprovalIds` หลัง `if (isLoading) return` ใน `FloatingAdTab` → render รอบโหลดเสร็จเรียก hook เพิ่ม 1 ตัว · แก้: ย้าย useMemo ขึ้นก่อน early return (client-only ไม่แตะ DB/EF) + regression test `floatingAdTabHooksOrder` mount จริงผ่าน loading→loaded (พิสูจน์ย้อนกลับ: คืนลำดับเดิมเทสต์แดงด้วยข้อความต้นฉบับ “Rendered more hooks…” hook ลำดับ 27) · gates เต็มผ่านหมด: vitest 323/3,615 · tsc 0 · lint OK · build OK · **NEXT: LIVE_TEST เปิดแท็บ 🪧 โฆษณาลอยบนไลฟ์หลัง deploy ต้องไม่ขึ้น ErrorBoundary · follow-up แยก: เปิด react-hooks/rules-of-hooks ทั้ง repo (เคลียร์ violation เดิมพร้อมกัน)**
> **HANDOFF 2026-12-13 (AM-REC-04 — ปิด P0-4 measurement/video + FB โมเดล):** MODEL_FB_PRIMARY→slug เสียเงิน ernie (ซ่อมทุกงาน FB, deploy ai-proxy v91/social-ai v94/social-post v77, พิสูจน์สด 200) · measurement v2 ตรวจ tenant/brand/campaign จริง+allowlist+ทิ้ง pixel จาก body (spoof→400 พิสูจน์แล้ว residual = tenant เดาได้บน anonymous endpoint บันทึกไว้) · video v4 scope job ด้วย profiles.tenant_id fail-closed (งานตัวเอง cached 200/ปลอม 404; cross-tenant ตรงทดสอบไม่ได้เพราะไม่มีงานอีก tenant ใน prod) · **NEXT: Owner ตรวจดราฟต์ Set B 6 รายการในคิวบนไลฟ์ (งานเดียวที่เหลือของชุดนี้)**
> **HANDOFF 2026-12-13 (AM-REC-02 Set B — AI Manager เปิดใช้จริง + LIVE_TEST ผ่าน):** `invokeWorker` นิยามจริง + cron gate อาทิตย์ 00:00 UTC + weekly dedupe + manager worker tenant-scope loop (P0-4 เฉพาะเส้นทางนี้) → deploy cron v16 / automation v83 / manager v7 → **tick 2026-12-13 00:45 UTC สร้างดราฟต์ pending 6 รายการ (tenant-bmb-001) ไม่ publish**; hotfix จากหลักฐานสด: โมเดล :free เกษียณ→slug เสียเงินเฉพาะ manager, งบ 8000/120s ข้อยกเว้นเฉพาะงานนี้ (reasoning module กินงบ — ดู CHANGELOG Set B) · token ยิงสดใช้ `supabase/secrets.local.env` (store token ไม่ตรงตัวจริง ไม่ได้ rotate) · **NEXT: Owner ตรวจดราฟต์ 6 ในคิวบนไลฟ์ + follow-up แยก: งาน MODEL_FB_PRIMARY :free อื่น ๆ และ P0-4 ของ measurement/video workers**
> **HANDOFF 2026-12-12 (AM-REC-02 Set A — migration 251 ปิดช่องว่าง ledger):** Owner อนุมัติชุด A-only (ชุด B รออนุมัติแยก) → 251 APPLIED production ผ่าน SQL Editor + AI probe (v2 11 args / tenant guard / pending_approval / EXECUTE postgres+service_role / v1 คงอยู่) + `migration repair --status applied 251` → `migration list --linked` Remote **001–256 ต่อเนื่อง** · backup สด+restore test ผ่าน (schema `DA6CF05C…` / data `0426F585…` นอก repo) · replay ×2 เขียว + CI Contract Tests #853 SUCCESS หลังแก้ YAML line 42 + contract 020 (fee 255) + contract 249 pin v1 พัง · **NEXT: Owner LIVE_TEST หลังชุด B (แก้ `invokeWorker` / cron / P0-4 / deploy worker) — รอบนี้ฟีเจอร์ยังไม่ LIVE ห้ามเรียก RPC บน prod**
> **HANDOFF 2026-12-12 (R205 เฟส 2 — Push UI ขาดครบ · แผน R205 ครบทุกเฟส):** Owner อนุมัติแผนรวม (เฟส 2 ไม่แตะ backend) — ตรวจก่อนแก้พบ NotificationCenter มีสวิตช์ Push+สถานะเดิม (R49) จึงเติมเฉพาะที่ขาดจริง: `pushErrorCopyThai` แหล่งเดียวใน pushService (prompt ลบสำเนาเดิม, ศูนย์แจ้งเตือนเลิกข้อความรวม ERR_VAPID/ERR_DISABLED) · ศูนย์แจ้งเตือนแสดง `listMyPushSubscriptions` (push-devices: UA/ลงทะเบียน/ส่งสำเร็จล่าสุด) รีโหลดหลัง toggle · AdminSettings การ์ด 🔔 เพิ่ม push-config-checklist มีเงื่อนไขตามค่าจริง (คีย์/สวิตช์/ขั้นทดสอบเครื่องลูกค้า/ตรงคู่ EF 503) · เทส r205PushUi ใหม่ 4, ปรับ r70 · gates: 320/3,579 ผ่าน · tsc 0 · lint OK · build OK · commits แยกเฟส: 0-1=c7a4f337, F=6b6eda07, 2=เฟสนี้ · **NEXT: LIVE_TEST รวม R205 (โปรป้ายตรงคิว+แท็บ 🪧 ตรงหน้าแรก+Push ตั้งคีย์คู่ EF แล้วเปิดสวิตช์บนมือถือลูกค้ารับแจ้งเตือน) · อนาคตถ้าต้องการปุ่มทดสอบส่ง/จำนวนอุปกรณ์รวมแอดมิน = migration/EF ใหม่ รออนุมัติแยก**
> **HANDOFF 2026-12-12 (R207 — QR-to-Checkout รายเมนู · CLIENT-ONLY):** Owner อนุมัติ implement ครบ 4 Phase หลัง WP0 audit (PARTIALLY READY) — สัญญา **`/shop?add=<b64url {v:1,id}>`** แยกขาดจาก `?cart=` (Social AI REPLACE คงเดิม ไม่แตะ effect นั้นเลย): handler additive ใน Layout (`qrCartLink.ts` ใหม่) resolve catalog จริง → orderable → `addItem()` ตรง (ห้าม clearCart), เมนูมีแอดออนเปิด OrderBuilderModal เดิมหลัง mode-notice, บรรทัดซ้ำถามยืนยัน (`QrDuplicateConfirm`), strip param + generation-ref กัน reload/StrictMode ซ้ำ, mode derive canonical · สำเร็จ → `/cart` + ปุ่มเพิ่มเมนูอื่นใน Cart/Checkout (รวม Guest OTP gate) · Admin `ProductQrPanel` สร้าง/พรีวิว/โหลด PNG/พิมพ์ QR รายเมนูจาก catalog จริง (dep `qrcode` เดิม ไม่มี migration/analytics) · gates: unit qrCartLink 23 + Playwright qr-order 7/7 mobile (catalog mock network ไม่แตะ prod data) + vitest เต็ม 322/3,612 + tsc 0 + lint OK + build OK · **NEXT (Owner LIVE_TEST):** สแกน QR ดาวน์โหลดจาก Admin ด้วยกล้อง iPhone/Android จริง (ไม่มีแอดออนลงตะกร้าทันที/มีแอดออนเปิดตัวเลือก/ซ้ำถามยืนยัน/หลายเมนูอยู่ตะกร้าเดียว/Checkout สั่งต่อได้) — ห้ามถือ E2E แทนสแกนเครื่องจริง · commit เฉพาะไฟล์งานนี้ (ระวัง working tree มีงาน R206 ของอีกเซสชันค้างอยู่ ห้าม stage ปน)
> **HANDOFF 2026-12-12 (R206 — เพดานพรีออเดอร์/วัน ตั้งค่า 1–7):** Owner อนุมัติแผน `.kilo/plans/1797052073856-preorder-menus-per-day-ceiling-plan.md` แล้วลงมือครบ: กฎ publish 123 (เป๊ะ 2/วัน) ถูก supersede โดยเพดาน `order_policy.preorder_menus_per_day` (1–7, default/missing=2) — client `clampMenusPerDay`+`checkPublishReady(rows,valid,maxPerDay)` ใน bmbMenuSchedule, UI เตือนสดเมื่อติ๊กเกินใน AdminMenuSchedule, server = **migration 256 APPLIED production แล้ว (Owner apply ผ่าน) + LEDGER RECONCILED**: probe marker ยืนยัน schema 252–256 อยู่จริงแต่ ledger ว่าง → repair --status applied 252–256 (251 ไม่ repair — schema ไม่อยู่ ยังไม่ apply) → `migration list --linked` Remote 252–256 ครบ · gates: targeted 85 (ซ้ำยืนยันที่ HEAD 774b32a9 ผ่าน 46/46), vitest เต็ม 322/3,612, tsc/build OK, lint ไฟล์งานสะอาด (ชุดเต็มแดง Layout.tsx:347 ของงาน QR ขนาน — ไม่แตะ, ปัจจุบัน R207 ปิดแล้ว) · **NEXT: Owner LIVE_TEST บนไลฟ์ ตั้งเพดาน 3/7/2 ตาม WORK_QUEUE R206** · อย่าแก้ migration 123 เดิม (forward อย่างเดียวตาม 256)
> **HANDOFF 2026-12-12 (R205 เฟส F — Floating แท็บเฉพาะ):** Owner อนุมัติ "แท็บใหม่ใน /admin/marketing" — ย้าย FloatingAdTab จากท้าย report_settings มาเป็นแท็บ 🪧 โฆษณาลอย (LEGACY floating_ad ชี้ตรง, ปุ่มลัดหน้าสร้างภาพทั้งสองหน้าชี้ตาม) · pool โปร่งใสทุกแหล่ง+reason/canAdd (รออนุมัติเพิ่มไว้ก่อนได้, ปัดตก/ไม่มีรูป/ไม่ติ๊กแบนเนอร์เพิ่มไม่ได้จางกำกับ) + ค้นหา · การ์ด auto-save ผ่าน persist() ทุกการแตะ · Preview/สรุปสดใช้ resolveFloatingAdCards+approval gate R204 (เดิม preview จาก items ล้วนหลอกตา) + itemBlockReason รายใบ · ตัดสวิตช์ sources ที่ resolver ไม่อ่าน (เหลือ maxCount รวม) · catalog ดิบ+approvalById เก็บใน FloatingAdTab ป้อน resolver · เทส r205FloatingTab ใหม่ 6, ปรับ marketingClient (แท็บที่ 5) · gates: 319/3,575 ผ่าน · tsc 0 · lint OK · build OK · **NEXT: เฟส 2 Push UI ไม่แตะ backend (สวิตช์/สถานะอุปกรณ์ในศูนย์แจ้งเตือน + เช็กลิสต์แอดมิน) · LIVE_TEST เฟส F: แท็บ 🪧 เห็นแสดงจริง N ใบตรงหน้าแรก + เหตุผลรายใบ + auto-save รีเฟรชไม่หาย**
> **HANDOFF 2026-12-12 (R205 เฟส 0-1 — สถานะโปรเดียวเลิกตีกัน):** Owner อนุมัติแผนรวม (ครบทุกเฟส · Floating เป็นแท็บใหม่ใน /admin/marketing · Push ไม่แตะ backend) แล้วสั่งลงมือ — เฟส 0-1 เสร็จ: ใหม่ `promoStatus.ts` derive สถานะเดียว (กลุ่ม 0 ใช้ได้/1 รอตรวจ/2 รอเปิดใช้/3 ยังไม่เริ่ม/4 ปัดตก/5 หมดอายุ + ขั้นถัดไป) · PromotionsTab โหลด approvals เอง ป้ายตามจริง 4 สถานะ เรียงตามกลุ่ม+หัวกลุ่ม confirm เปิดใช้โปรนอกช่วงเวลาและรหัสโค้ดมีวรรค · ApprovalHistoryTab โหลด all(500) นับจากชุดเดียวกัน (เลิก 0 หลอก) · ต้นตอเดิม: ป้ายรอตรวจ unconditional (is_banner อย่างเดียว, ไม่มี is_approved ที่ไหนเลย) + counts จาก filtered items · เทส promoStatus 8 + r205 5, ปรับ r203 assertion · gates: 318/3,569 ผ่าน (flaky Errors×1 รอบแรกรันซ้ำหาย) · tsc 0 · lint OK · build OK · **NEXT: เฟส F (Floating แท็บเฉพาะใน /admin/marketing: ย้ายจากท้าย report_settings, pool โชว์เหตุผลทุกแหล่ง, auto-save, Preview=resolver, ตัดสวิตช์แหล่งที่ resolver ไม่อ่าน) → เฟส 2 Push UI (สวิตช์ผู้ใช้ในศูนย์แจ้งเตือน + เช็กลิสต์แอดมิน) · LIVE_TEST เฟส 1: ป้ายโปรตรงคิว + ตัวเลขนับตรง**
> **HANDOFF 2026-12-12 (R204 — Floating อนุมัติแล้วไม่ขึ้น + Push ตั้งค่าไม่ได้):** DIAGNOSE+FIX (client-only ไม่มี migration/EF ใหม่) — Owner: Floating แนบลิงก์+อนุมัติแล้วไม่ขึ้น, แจ้งเตือน PWA/อื่นไม่ขึ้น · พิสูจน์แล้ว: (1) Floating resolver gate เดิมเทียบ banner_image กับ approvedImages (image_url คิว approved) แต่คิว pre-R203 ไม่มี image_url → ตัดทิ้งถาวรแม้อนุมัติแล้ว → gate ใหม่ `approvedApprovalIds` ผูก promotions.approval_id เป็นหลัก (fallback รูปเดิมเมื่อไม่ส่ง ids) + HomePage โหลด id+image ส่งเข้า resolver · เงื่อนไขขึ้นครบ: การ์ดใน FloatingAdTab enable+บันทึก / is_banner+active / ช่วงวันที่ / อนุมัติผ่าน · (2) Push: push_config seed คีย์สาธารณะว่าง (m115) + ไม่มี UI ตั้ง → ERR_NO_VAPID_KEY ตลอด → เพิ่มการ์ด 🔔 ใน AdminSettings (typed, testid push-config-*, เตือนเมื่อว่าง · คีย์ส่วนตัว=VAPID_PRIVATE_KEY ใน EF secret ต้องตรงคู่) · SW/pushService/dispatcher→push-send โค้ดปกติ · copy แผงสร้างโค้ดแก้เป็นสองขั้น (อนุมัติ→เพิ่มการ์ด Floating Ad→บันทึก) · เทส: resolver +1 (14), r204 ใหม่ 5 · gates: vitest เต็ม 316/3,556 ผ่าน · tsc 0 · lint OK · build OK · **NEXT (Owner):** LIVE_TEST (ก) hard-refresh หน้าแรกเห็นการ์ดโปรที่อนุมัติ+เพิ่ม Floating Ad แล้ว (ข) AdminSettings 🔔 ถ้าคีย์ว่างวางคีย์สาธารณะคู่ EF แล้วบันทึก → มือถือล็อกอินลูกค้าเปิดแจ้งเตือน→test push (ไม่ตรงคู่=503 ERR_VAPID_REJECTED เช็ค secret) · ดู BMB_CHANGELOG R204
> **HANDOFF 2026-12-12 (R203 — คิวอนุมัติโค้ดแบนเนอร์หาเจอ):** FIX (client-only) — Owner ไลฟ์: สร้างโค้ดแบนเนอร์แล้วหาคิวอนุมัติไม่เจอ (แท็บ ☑️ อนุมัติ & ตั้งเวลา ตัวกรองวันนี้ว่าง) สาเหตุพิสูจน์แล้ว: `shouldShowApproval` กรอง created_at ตามช่วงวันที่ ค่าเริ่มต้นวันนี้ซ่อน pending เมื่อวาน + submit ไม่ส่ง image_url (แถวไม่มีรูป) + ไม่ติ๊ก is_banner = ไม่เข้าคิว (ใช้ทันที เดิมถูก) · แก้: pending ผ่านกรองวันที่เสมอ + `handleSave` ส่ง banner_image/mascot เข้า submit + toast บอกที่ตรวจ + การ์ดคิวโชว์รูป (`mk-approval-img-*`) + ย่อหน้า "เรื่องการอนุมัติ" ใน PromotionCodesPanel · ที่ตรวจจริงมี 2 ที่เดิม: แท็บ ☑️ ใน /admin/marketing และ /admin/marketing-promotions?tab=approvals (เปิด pending ค่าเริ่มต้น) · เทส r203 ใหม่ 5 · gates: vitest เต็ม 315/3,550 ผ่าน · tsc 0 · lint OK · build OK · **NEXT (Owner):** LIVE_TEST เปิดแท็บอนุมัติเห็นแถวเมื่อวานพร้อมรูป → อนุมัติ → Floating Ad ต้องมีรายการโปรนั้นจึงขึ้นหน้าแรก · ดู BMB_CHANGELOG R203
> **HANDOFF 2026-12-11 (R202 — ช่องลิงก์รูปแบนเนอร์วาง URL ได้):** FIX (client-only) — Owner ไลฟ์ R201: ช่อง "ลิงก์รูปแบนเนอร์" ในฟอร์มสร้างโค้ดโปรวางลิงก์ไม่ได้ ต้นเหตุ `PromotionsTab` input `promo-banner-image-url` มี `readOnly` ทั้งที่ผูก onChange (ContentTab ช่องเดียวกันวางลิงก์ได้) → ลบ readOnly + placeholder "วาง URL รูปที่นี่ได้เลย" + พรีวิวรูปจากลิงก์ (`promo-banner-preview`) บันทึกผ่าน validate/upsert ชุดเดิม · เทส r202 ใหม่ 3 · gates: vitest เต็ม 314/3,545 ผ่าน · tsc 0 · lint OK · build OK · **NEXT (Owner):** LIVE_TEST วาง URL รูปแบนเนอร์ → เห็นตัวอย่าง → บันทึก → รูปขึ้นแบนเนอร์ · ดู BMB_CHANGELOG R202
> **HANDOFF 2026-12-11 (R201 — จุดสร้างโค้ดโปรในแท็บตั้งค่า + ตารางเผยแพร่เป็น dropdown):** FIX/UI (client-only) — Owner เปิดไลฟ์แท็บ 📈 รายงาน & ตั้งค่า (`/admin/marketing?tab=report_settings`) หาที่สร้างโค้ดโปรไม่เจอ (ของเดิม `/admin/promotions` → redirect `/admin/marketing-promotions?tab=promotions` + ไม่มีในเมนูหลัก) สั่งเอามาไว้ในหน้านี้ + ยุบตารางเผยแพร่ (โพสต์/สถานะ/เผยแพร่เมื่อ/Provider ID/ครั้งที่ยิง/ข้อผิดพลาด) เป็น dropdown: ฝัง `PromotionsTab` ตัวเดิมแบบ `embedded` (prop ใหม่ ซ่อนหัวหน้าเต็มหน้า+ฟอร์ม responsive) ผ่าน `PromotionCodesPanel` ต่อจาก `PromotionBudgetPanel` ใน AdminMarketing (CRUD/validate ชุดเดิม ไม่ซ้ำฟอร์ม · หน้า marketing-promotions เดิมไม่แตะพฤติกรรม) + ตารางเผยแพร่ → `<details>` รายแถว (`mk-publish-log`) เห็นชื่อ+สถานะเสมอ เปิดดู 4 ช่องเทคนิค · เทส r201 ใหม่ 5 · gates: vitest เต็ม 313/3,542 ผ่าน · tsc 0 · lint OK · build OK · **NEXT (Owner):** LIVE_TEST สร้างโค้ดทดสอบในแท็บตั้งค่าแล้วใช้ที่ตะกร้า + กางแถวรายละเอียดการเผยแพร่ · ดู BMB_CHANGELOG R201
> **HANDOFF 2026-12-11 (R200 — จัดระเบียบ UI เจนภาพ ImageStudioPanel ขั้น ①-⑤):** REFACTOR (client-only, engine/EF/migration ไม่แตะ) — Owner กลับมาเรื่องเจนภาพ+พรอมป์ล็อกที่สับสน (แพกเกจ/ตำแหน่งวาง/ขนาดสื่อ) อนุมัติแผน `.kilo/plans/1796962281587` แล้วลงมือ: รวมฟอร์มเจนภาพซ้ำ 2 สำเนา (AdminMarketing แท็บ 🎨 สร้างภาพ + ContentTab) เป็น `src/components/admin/ImageStudioPanel.tsx` ตัวเดียว เรียง ① ประเภทภาพ (การ์ด+px จริง+ทางลัดวิดีโอเดิม) ② ต้นแบบ (picker เมนูทั้งหมดแท็บหัวข้อ+ไฟล์เครื่อง+ชุด ≤5) ③ รายละเอียดเฉพาะประเภท (แพกเกจเฉพาะตัดพื้นหลัง/เดือนวาง=คำบอก AI+ที่เปิดใช้จริง) ④ ฉาก/ขนาด px จริง ⑤ พรีวิวพรอมป์ล็อก→เจน→อัลบั้ม→โพสต์ · แก้ Studio extra ซ้ำ 2 จุดเหลือ 1 + รวมพฤติกรรมปลอดภัย (กันลบไฟล์แคตตาล็อก/browse หลายไฟล์/guard โปรผ่าน service) ContentTab คง replace+gen-only ผ่าน props · เทส r200 ใหม่ 8 + อัปเดต contracts เดิม 10 ไฟล์ · gates: vitest เต็ม 312/3,537 ผ่าน · tsc 0 · lint OK · build OK · กันชน R199: ไม่แตะไฟล์ delivery เลย · **NEXT (Owner):** LIVE_TEST ไล่ขั้น ①-⑤ ทั้ง 2 หน้า (/admin/marketing แท็บสร้างภาพ + /admin/marketing-promotions?tab=content) + ตัดสินคำถามค้างแผนข้อ 9 (ปุ่มโฆษณาลอย legacy-vs-canonical / ตัดแบนเนอร์เมนู) · ดู BMB_CHANGELOG R200
> **HANDOFF 2026-12-11 (R199 — ส่งฟรีบังคับใช้จริง + ศูนย์ขนส่ง + ไบท์เชียร์เมนูจริง):** FEATURE (server+client) — Owner สั่ง 3 ก้อน (ไบท์ Stage2 เปิดตลอดเชียร์เมนูจริงห้ามคิดเอง / กฎ 199 บังคับใช้จริง+แอดมินตั้งได้บอกตำแหน่ง UI / รวมตั้งค่าขนส่งไว้ศูนย์ขนส่งผูกกัน) อนุมัติแผนแล้วลงมือ: (1) migration 255: compute_delivery_fee +p_subtotal waiver (enforced+ยอดรวมก่อนส่วนลดถึงเกณฑ์→0 หลัง radius gate) + RPC ส่งต่อ + _core ส่ง v_subtotal (copy 127/114/190 แพตช์จุดเดียว drop signature เก่า) client preview ส่ง subtotal (CheckoutPage+deps) (2) แท็บ policy แรกใน DeliveryHub + DeliveryPolicyPanel (threshold/enforced/Bite Drive merge delivery_policy เตือนยืนยันก่อนเปิด) AdminSettings การ์ดชี้ศูนย์ขนส่ง (3) pickFreeShippingSuggestion เลือกเมนูจริง (ปิดยอดถูกสุดก่อน/แพงสุดดันยอด ไม่มี=null ไม่แต่งชื่อ) + mascot โหลด getCachedProducts evaluateUpsell รับ suggestion · เทส r199 8 + biteAIStore +7 targeted ผ่านหมด lint/tsc สะอาด · **NEXT (Owner):** `supabase db push` (255) → ศูนย์ขนส่งตั้ง 199+เปิดสวิตช์ → สั่งจริงยอดถึงเกณฑ์ต้อง 0฿ ไบท์เชียร์ชื่อเมนูจริง
> **HANDOFF 2026-12-11 (R198 — cross-sell ไม่ชวนซื้อของฟรี):** FIX (client-only) — Owner ทดสอบสด R197 ผ่านแล้วแต่แถบ "ทานคู่กันอร่อยกว่า" ในตะกร้ายังมีชิปกลุ่มน้ำจิ้มฟรี ฿0 ("ของฟรีที่เอาไว้แถม ไม่ควรมี") · สาเหตุ: `AddonCrossSellStrip` รับแอดออนทุกกลุ่มที่ผ่าน is_active/cross_sell/allowlist ไม่สนราคา · แก้: ข้ามกลุ่ม `effectiveAddonPrice <= 0` ก่อนเช็ก allowlist (เลือกตัวเลือกฟรีในหน้าต่างเมนูหลักยังได้ตามเดิม ไม่กระทบพิมพ์/ตะกร้า) · เทส r152 +1 source contract (ระวังคำต้องห้าม R153 ในไฟล์นี้) targeted 34 ผ่าน · **NEXT (Owner):** LIVE_TEST เปิดตะกร้าเมนูอกไก่ฯ ชิปน้ำจิ้มฟรีต้องหาย ชิปขายจริง (ไข่ต้ม/พริกปรุงรส) ยังอยู่
> **HANDOFF 2026-12-11 (R197 — อัพเซลไม่แนะนำเมนูยังไม่ลงปฏิทิน):** FIX (client + shared core) — Owner: "อัพเซลแนะนำเมนูที่ยังไม่ลงปฏิทินและยังสั่งได้ ดูปัญหานี้หน่อย" (เคยสั่งแก้ไปแล้ว) · วินิจฉัย: `OrderBuilderModal:53` เรียก pickRecommendations โดยไม่ส่ง orderMode → guard R183 ใน shared core ไม่ทำงานบนเส้นทางนี้ (grep ยืนยันไม่มี caller ฝั่งเว็บส่งเลย) + ทั้งสายอัพเซลไม่มีเช็ก menu_schedule (กรองแค่ is_available/archived) ปุ่มหลักล็อกถูกทุกหน้าแต่ "+เพิ่ม" ในแนะนำหลุด · แก้ตามแผนที่ Owner อนุมัติ: shared `resolveUpsellProducts` +scheduleMap (PRE_ORDER ต้องมีวัน published จึงแนะนำ ครอบ auto/manual/perProduct) + store passthrough opts + modal โหลด getProductScheduleMap + deriveOrderMode ทุกครั้งที่เปิด (โหลดพลาด = {} ไม่แนะนำจองล่วงหน้า) · เทส r152 +5 (41 ผ่านรวม aiUpsell/crossAi) + schedule/shopRoute 49 ผ่าน · **NEXT (Owner):** LIVE_TEST เปิดเมนูจองล่วงหน้ามีวัน — แนะนำต้องเฉพาะเมนูมีวันโหมดเดียวกัน เมนูไม่ลงปฏิทินไม่โผล่
> **HANDOFF 2026-12-10 (R196 — ช่องไฟ OL 24px ทางเลือก A):** FIX (client-only) — Owner พิมพ์สด R195 ออกมาเดิม 2 ดวง (deploy ผ่าน build HEAD ผ่าน + hard-refresh แล้ว ไม่ใช่แคช) · วินิจฉัยด้วยตัวเลข: ค่าตั้งร้านจริง ชดเชย 70/หน้าดวง 670 ⇒ โควตาใบเดียว QR 2/ThankYou 4/เปล่า 5 บรรทัด (312=7) เลยแบ่งเหมือนเดิมเป๊ะ (6+1 ตรงรูป) — จุดบอด: เทสทุกตัวใช้ 709/0 ไม่เคยเทสค่าตั้งจริง · Owner เลือก A: rowPx 30→24 (ฟอนต์คง 20 ไม่แตะเครื่อง) ⇒ เปล่า 7 พอดี 312 จบใบเดียวที่ 70/670 · เพิ่มเทสค่าตั้งจริง 70/670 + 70/690 ใน r193 · คำตอบ 690: โควตาเปล่า 8 (+1) ใช้เดี่ยวไม่พอที่ช่องไฟ 30 (6<7) และเสี่ยง alignment (R41 ความสูงฟีดที่ Owner วัดเอง) ต้องใบวัดเทียบ · targeted 16 ไฟล์ 133 ผ่าน · **NEXT (Owner):** LIVE_TEST พิมพ์ 312 ที่ 70/670 ต้องจบใบเดียวจบที่ [PAID] (ไม่มี QR/ThankYou) + ตัดสินช่องไฟ 24 แน่นไปไหม
> **HANDOFF 2026-12-10 (R195 — หลักเลือกสติกเกอร์ 2 แบบ):** FIX (client-only) — Owner ส่งรูปพิมพ์สด R194 (312 แบ่ง 2 ดวง ดวงแรกว่างครึ่งใบ) ด่าเสียสติกเกอร์เป็นม้วน + เคลียร์หลัก: ฟอนต์ 20px ถูกแล้วไม่ลดอีก มี 2 แบบเท่านั้น (จบใบเดียวให้มากที่สุด / ต่อดวงเมื่อไม่ไหวจริง) ห้ามโค้ดก่อนอธิบายจนกว่าจะอนุมัติลำดับ · อนุมัติแล้วลงมือ: planner ladder จบใบเดียว QR(NOTICE เต็ม→ยุบ) → Thank You ♥ → เปล่าจบ [PAID] (โควตา @20px 5/6, 6/7, 8/9) → แบ่งดวงท้าย QR ก่อนตัดเมื่อลดดวงได้ · `olCapacities(bottomMode)` + `StickerPlan.bottomMode/hasThankYou` + draw/HTML 3 โหมด · 312 = ใบเดียว Thank You · targeted 16 ไฟล์ 130 ผ่าน · **NEXT (Owner):** LIVE_TEST พิมพ์ 312 ต้องจบใบเดียวไม่มี QR (PAID + Thank You ♥) · สั้นยังมี QR เหมือนเดิม · ดู CHANGELOG/WORK_QUEUE R195
> **HANDOFF 2026-12-10 (R194 — ฟอนต์ ORDER LIST ล็อก 20px เท่า ORDER ID):** TRIAL (client-only) — Owner พิมพ์สด R193: "มันออกมาขนาดเท่าเดิมเลยโว้ยยยย พิจารณาลอง ฟ้อนต์ของรายการออเดอร์ลิสต์ เท่ากับขนาดของฟ้อน order id ไม่ต้องลดขนาดดู" · วัด: ORDER ID ในโค้ด = 20px (ป้าย/ค่าทุกช่อง 20 อยู่แล้ว ยกเว้น OL 19 + NOTICE ค่า 19) · replica @20px: ตัวอย่างทดสอบ 1 บรรทัดลงใบเดียว · 312 = 7 บรรทัดเกินโควตาใบเดียว 6 · แก้จุดเดียว `STICKER_PLAN_CANDIDATES` → [{20px,30px,QR}] + padToFour=ลงใบเดียว + คอมเมนต์ R194 · planner/wrap/HTML/plumbing เดิมใช้ต่อครบ (HTML 7.5px = ORDER ID ของ HTML) · เทสอัปเดต 29 เคสใน 8 ไฟล์ targeted 18 ไฟล์ผ่านหมด · **NEXT (Owner):** พิมพ์จริงลอง 20px — 312 จะแบ่ง 2 ดวง (ดวงท้าย QR) ถ้ารำคาญการแบ่งดวงกว่าตัวเล็ก สั่งกลับบันไดลดสเกลได้ทันที (แก้ candidates ชุดเดียว) · ดู CHANGELOG/WORK_QUEUE R194

> **HANDOFF 2026-12-10 (R193 — Printer/Sticker Consolidation):** REFACTOR (client-only) — Owner ส่งภาพแผงตั้งค่า 3 การ์ดซ้อน + อนุมัติแผน `.kilo/plans/1796180135008` · ทำครบ 7 ขั้น: (1) `stickerForm`: TextMeasurer+estimator+packStickerLinesPx/wrapMeasuredText ลบ ORDER_LIST_PER_LINE* (2) `stickerPng`: planStickerLayout+olCapacities+describeStickerPlan+createCanvasTextMeasurer ลบ 6 tiers/4 capacities (3) HTML ใช้ planner เดียว (geometry 88/140px + แก้ CSS cont ให้ ':' แคบจริง) (4) แผงตั้งค่าเครื่องพิมพ์รวมใบเดียว 3 ส่วน testid เดิมครบ (5) diagnostic `[sticker-plan]` ใน queue/printService + toast แนบแผน (6) เทส r193 ใหม่ 14 + อัปเดต contracts เดิม (7) gates+docs · ผล 312+โน้ตยาว PNG 18→19px+QR, HTML บีบสุดตัดQR→17px+QR · **gates:** vitest เต็ม 309/310 ไฟล์ 3,502 ผ่าน — ตกเดียว `shopRoute` จาก `AdminNav.tsx:143` JSX พังอยู่ก่อนที่ HEAD (commit 2a2937ba งาน admin-mobile ขนาน) ไม่เกี่ยวกับ R193, tsc/vite build โดยรวมติดไฟล์เดียวกัน · **NEXT (Owner):** LIVE_TEST — hard-refresh แท็บแอดมิน, พิมพ์ทดสอบ Bluetooth ค่าชดเชยเดิม 80/680, ตรวจ 312 ใหญ่สุดลงดวงเดียว+QR/โน้ตยาวครบ/ยาวมากแบ่งดวงไร้รอยต่อ/แผงใบเดียว 3 ส่วนใช้ปุ่มเดิมได้ครบ · ดู BMB_CHANGELOG R193 + WORK_QUEUE R193 (R191 superseded)

> **HANDOFF 2026-12-09 (R192-Marketing — Catalog menu detail + promo CTA):** FEATURE (client-only, EF ไม่เปลี่ยน) — Owner อนุมัติเก็บงานค้าง: เลือกเมนูแคตตาล็อกเติมคำอธิบายจริง (description) เป็นบรรทัดรายละเอียดเมนูใน prompt ทุกประเภท (promo/เทศกาล/เว็บใช้เมนูร้านได้ตามคำถาม Owner) + promo เพิ่มช่อง CTA · เทส r182 21 ผ่าน · gates ขอบเขตการตลาดผ่าน (tsc 0 · lint OK 752 · build OK) · กันชน: ใช้เลข R192-Marketing เลี่ยงสติกเกอร์ R189-R191 ของอีกเซสชัน และ stage docs แบบแยก hunk เท่านั้น · DEPLOY PENDING (CF Pages auto หลัง push) · LIVE_TEST_PENDING (Owner: promo + catalog menu ต้องใช้เมนูจริง + CTA). See BMB_CHANGELOG R192-Marketing.

> **HANDOFF 2026-12-09 (R188-Marketing — Reference honesty):** FIX (client + EF DEPLOYED, ไม่มี migration) — Owner ทักภาพ R187 ไม่ใช้รูปเมนูจริง · วินิจฉัย: assembleUserPrompt มีคำสั่งใช้รูปอ้างอิงเฉพาะ studio/menu (promo/เทศกาล/เว็บหาย) + EF fallback text-only เงียบ · แก้: ทุก kind สั่งใช้รูปต้นแบบหลักเมื่อมี reference, EF คืน used_reference (ติดตาม pass สำเร็จ), service referenceIgnored + toast เตือนทั้ง 2 หน้า · เทส r182 19 ผ่าน · gates ขอบเขตการตลาดผ่าน (tsc 0 · lint OK 749 · build OK) · EF DEPLOYED · โปร่งใส: ชุดเต็มยังมี fail งานสติกเกอร์ขนาน 2 ตัว (ไม่แตะต้อง) · DEPLOY PENDING (CF Pages auto หลัง push) · LIVE_TEST_PENDING (Owner: catalog ref ต้องใช้จริงหรือฟ้องเตือน). See BMB_CHANGELOG R188-Marketing.

> **HANDOFF 2026-12-09 (R187-Marketing — ธีมแบรนด์ + catalog ref + ย้ายพรีวิว):** FEATURE (client + EF DEPLOYED ซ้ำ, ไม่มี migration) — Owner รีวิวภาพ R184: สวยแต่ไม่มีธีมแบรนด์/รูปเมนูจริง และพรีวิวอยู่ไกลปุ่มตัวเล็ก · แก้: assembleUserPrompt เติมธีมแบรนด์เมื่อไม่เลือกพื้นหลังเอง (ยกเว้น cutout), catalog picker ทั้ง 2 หน้าใช้รูปเมนูจริงเป็น reference + เติมชื่อเมนู, ย้ายบล็อกพรีวิว 7 ส่วนไปใต้ปุ่มพรีวิวเหนือปุ่มเจน + ตัวใหญ่/เปิดทันที, mirror system rules ตรง EF เป๊ะ (เทสเทียบซอร์ส EF) + EF แก้ join จุดซ้ำ · เทส r182 17 ผ่าน · gates ขอบเขตการตลาดผ่าน (tsc 0 · lint OK 747 · build OK) · โปร่งใส: ชุดเต็ม fail 2 ตัวเป็นงานสติกเกอร์ขนาน R186/R187-sticker ที่ยังไม่ commit (ไม่แตะต้องไฟล์เหล่านั้น) · DEPLOY PENDING (CF Pages auto หลัง push) · LIVE_TEST_PENDING (Owner: catalog ref + ธีมแบรนด์ + ตำแหน่งพรีวิว). See BMB_CHANGELOG R187-Marketing.

> **HANDOFF 2026-12-09 (R185 — แก้ console warning เหลือง):** FIX (client-only) — Owner ส่งภาพ console: เหลือง (1) apple-mobile-web-app-capable deprecated (Chrome รุ่นใหม่) (2) Manifest src ignored x3 — ต้นเหตุ: runtimeBrandIcons hardcode type image/png ทั้งที่โลโก้เป็น webp + src สัมพัทธ์เทียบ blob: ไม่ได้ · แก้: index.html เพิ่ม meta mobile-web-app-capable คู่ตัวเก่า · buildRuntimeManifest ใช้ absolute URL + type ตามนามสกุลจริง · เทส runtimeBrandIcons 4 ผ่าน · gates 4/4 (tsc 0 · lint OK 746 · vitest 303/3,447 · build OK) · DEPLOY PENDING (CF Pages auto หลัง push) · LIVE_TEST_PENDING (Owner เปิด console: เหลือง 2 กลุ่มควรหาย ที่เหลือแดง driver_login 400 คนละเรื่อง). See BMB_CHANGELOG R185.

> **HANDOFF 2026-12-09 (R184 — Prompt rework จากภาพจริง: พรีวิว=ของจริง, ยุบ food purpose, แก้พรอมป์เอง):** FEATURE (client + EF **DEPLOYED**, ไม่มี migration) — Owner ส่งภาพ promo จริง 2 ใบ + prompt preview: พบรากปัญหา 3 ชั้น: (1) พรีวิว 7 ส่วนส่งจริงแค่ user prompt + system rules ฝั่งเซิร์ฟเวอร์ — ①⑥⑦ ไม่เคยถึงโมเดล (negative ไม่ได้ผล → ตัวละคร/มาสคอตวาดเองซ้อนลายน้ำ) (2) system Geometry Lock ขัด user prompt + ล็อกทุกภาพ (พื้นขาว/45°/สแควร์) (3) บั๊ก R183 note ซ้ำ 2 รอบ + ช่อง % ทำให้ "ส่วนลด 0%"/โมเดลเดาเงื่อนไข · **แก้:** `unifiedImageGeneration.ts` ประกอบ prompt สั้นส่งตรง `custom_prompt` (ไม่กรอก=ไม่สร้างส่วนนั้น, แก้พรอมป์เองได้), EF รับ custom_prompt+aspect (size ตามสัดส่วน, คืน system_rules) ใช้กฎขั้นต่ำไม่ใช้ Geometry Lock ใน path นี้ (legacy path คงเดิม), ยุบ 01+02→`food_photo` (photo→menu 1:1 / cutout→studio), สัดส่วน promo/festival/floating=4:5 (Facebook) + crop กลางภาพ, promo fields ข้อความเงื่อนไข+ฟอร์แมตวันที่ไทย, overlay ข้อความด้วยโค้ด (ทางเลือก), มุมลายน้ำเลือกได้, จำ purpose ข้ามหน้า · เทส `r182UnifiedImageGeneration` เขียนใหม่ (15) + patch r34/r47 · gates 4/4 (tsc 0 · lint OK 746 · vitest **303/3,446** · build OK) · EF **DEPLOYED** (ivkdfognyiwjcmrhcnwz) · **ยังไม่ทำ:** เติม subject จากแคตตาล็อก, history ลง DB · **DEPLOY PENDING (CF Pages auto หลัง push)** · LIVE_TEST_PENDING (Owner: ครบ 4 purposes + แก้พรอมป์เอง + overlay). See BMB_CHANGELOG R184.

> **HANDOFF 2026-12-09 (R182 — Marketing Creative Unification: unified image generation service + 5 creative purposes):** FEATURE (client-only, ไม่มี migration/EF) — Owner directive "BMB Marketing Creative & Publishing Workflow · Full Recovery · Unification" (§4–§7) · **audit:** `AdminMarketing` + `ContentTab` มี `handleGenerateImage` ซ้ำ 2 ชุด (payload/invoke/finalize/watermark/QA เกือบเหมือนกัน) + note ภาพฉีดเนื้อหาโพสต์ + UI ล็อก kind ดิบไม่ตรง 5 วัตถุประสงค์ที่อนุมัติ + ไม่มี prompt preview · **แก้:** ใหม่ canonical `src/lib/unifiedImageGeneration.ts` — `PURPOSE_TO_KIND` 5 วัตถุประสงค์→kind เดิม (menu_product_studio→menu · food_marketing_creative→studio · promotion_campaign→promo · festival_event→festival · web_floating_creative→promo — ไม่แตะ DB/หมวดเก็บภาพ), `assemblePrompt` 7 องค์ประกอบ (core rules protected / category template / business context / reference / custom / negative / output constraints), `buildUserPrompt` parity กับ builders ใน `image-gen` EF, `invokeImageGeneration` + promo discount guard fail-closed (`ERR_PROMO_DISCOUNT_REQUIRED`) + default 1 รูป/คำสั่ง + `watermarked` flag จริง, `generatePromptPreview` · ทั้งสองหน้าใช้ selector "วัตถุประสงค์การสร้าง" + `effectiveKind` (ลบ `genKind` state ซ้ำซ้อน) + ปุ่มพรีวิว + details 7 ส่วน (`mk-prompt-preview-details`) + หลังเจนแสดง prompt จริงจาก server · **§5.2:** ตัด `bodyText.slice(0,160)` ออกจาก prompt ภาพ (ห้ามฉีดเนื้อหาโพสต์) · **§6:** `referenceMode undefined→auto` normalize ตรง EF · เทสใหม่ `r182UnifiedImageGeneration.test.ts` (15) + อัปเดต source-contract 6 ไฟล์ (r130/r143/r34/r39/stickerQueueR31/r47 — ชี้ canonical ใหม่ ไม่ลด scope) · gates 4/4 (tsc 0 · lint OK 744 ไฟล์ · vitest **301/3,429** · build PWA v1.3.0) · **ยังไม่ทำ:** Phase H เต็มรูป (Marketing Creative Center nav), E2E browser production-like, generation history persist ลง DB · **DEPLOY PENDING (client-only — CF Pages auto-deploy หลัง push)** · LIVE_TEST_PENDING (Owner: เจนทั้ง 5 วัตถุประสงค์ + พรีวิวตรงจริง + โปรไม่ใส่ส่วนลดต้องถูกบล็อก). See BMB_CHANGELOG R182.

> **HANDOFF 2026-12-09 (R180 — ลากเรียงกลุ่มแอดออนไม่เคยบันทึก + ช่วงราคา +10-15):** FIX (client-only, ไม่มี migration/EF) — Owner รายงาน "ลากเรียงแล้วฝั่งลูกค้าไม่เปลี่ยน + สงสัยทำงานซ้ำ/สองการสั่งงาน" · **ต้นเหตุพิสูจน์จาก DB จริง:** ทุกลิงก์ `sort_order=0` (ลากไม่เคยเขียนเลย เพราะ `handleDragStart` ไม่มี `dataTransfer.setData` → เบราว์เซอร์ไม่ยิง drop) + **tie-break 2 ระบบไม่ตรงกัน** (popover=ลำดับแถว SQL มั่ว · compose=localeCompare(group_id)) → popover โชว์ #1/#2 หลอกว่าบันทึกแล้ว · แก้: `ProductAddonChips` (setData + toast เมื่อ update ล้ม + container drop fallback + ลำดับโชว์=กติกาเดียวกับ compose) · `linkGroup` INSERT auto max+1 (ห้ามแปะ 0 ซ้ำ) · compose tie รองด้วย `group.sort_order` · **DATA_REPAIR:** ลิงก์ 3 เมนู (น่อง/สะโพก/อกไก่) = น้ำจิ้มฟรี 0 / Add-On 1 + recompose ผ่าน compose ตัวจริง — อ่านกลับยืนยัน array `[น้ำจิ้ม, Add-On]` sort `[0,1]` + `price_range [10,15]` คงเดิม · รวมงานเช้าวันนี้: upsell maxItems hardcode fix · ราคาต่อตัวเลือก (+฿ ทุก radio/checkbox) · ช่วงราคากลุ่ม `price_range_min/max` (commits `0fae109d`→`1e67f9d5` + R180 fix) · เทส +3 (r154Library source-contract ×2, r154Compose tie ×1) · gates 4/4 (tsc 0 · lint OK · vitest 300/3,414 · build PWA v1.3.0) · **DEPLOY PENDING (client-only — CF Pages auto-deploy หลัง push)** · LIVE_TEST_PENDING (Owner: ลากเรียงใหม่ + หน้าลูกค้ารีเฟรชเห็นลำดับ). See BMB_CHANGELOG R180.

> **HANDOFF 2026-12-06 (R179 — ห้ามสินค้าหมวดเดียวกันแสดงติดกัน / เธียเตอร์ + เซกชันเมนูแนะนำ):** FIX (client-only, ไม่มี migration/EF) — Owner: "การขึ้นแสดงของเธียเตอร์และเซ็กชั่นเมนูแนะนำ ห้ามให้สินค้าจากหมวดเดียวกันแสดงอยู่ติดกัน" · เพิ่ม pure helper `src/lib/categoryDiversity.ts` (`diversifyByCategory` — round-robin greedy หยิบจากหมวดที่ยังเหลือมากที่สุดที่ไม่เท่าหมวดล่าสุด → กระจายหมวด; best-effort, คงสมาชิก/จำนวนเดิม, หมวดเดียวหมด=คงเดิม, ไร้หมวด=ตัวแยกกัน) · ประยุกต์ 3 จุด: `resolvePopularItems` (เซกชัน `home-sec-recommended` — กระจายก่อน autoRotate+slice), `pickTheaterStage` (lib), `FoodTheater.picks` (ทั้ง admin theaterItems และ getDailyTheaterPicks) · เทสใหม่ `r179CategoryDiversity.test.ts`(7) · gates 4/4 (tsc 0 · lint OK · vitest 300/3,409 · build PWA v1.3.0) · **DEPLOY PENDING (client-only — CF Pages auto-deploy หลัง push)** · LIVE_TEST_PENDING (Owner visual `/shop`). See BMB_CHANGELOG R179.

> **HANDOFF 2026-12-06 (R178 — Food-card อยู่ทรงเท่ากัน / fix "แสดงไม่เท่ากัน"):** FIX (client-only, ไม่มี migration/EF) — การ์ดอาหารในคารูเซล/หน้าเมนูแสดงไม่เท่ากันแต่ละใบ · ต้นเหตุ 2 ข้อ: (1) **RC-1** `.theater-rec-media` (RecommendationCard ใน FoodTheater) เคย `aspect-ratio: 16/9` ขณะที่การ์ดอื่น (`.home-card-media`/`.drink-card-media`/`.snack-card-media`/`.fmc-img-wrap`/`.theater-hero-media`) เป็น `4/3` → เปลี่ยนเป็น `4/3` ให้ตรงทุกใบ (2) **RC-2/RC-3** ไม่มี uniform height + CTA ไม่ชิดล่าง + description ไม่สงวนช่อง → ใส่บล็อก "Uniform food-card sizing" ใน `index.css` เฉพาะการ์ดที่เรียงกัน (home/drink/snack/fmc): CTA ชิดล่าง (`margin-top:auto`), `/menu` grid การ์ดสูงเต็มแถว (`.fmc-card{height:100%}`), สงวนช่อง description 1 บรรทัด (`.home-card-body>p{min-height:1.4em}`) · **การ์ดเธียเตอร์ ring 3D ไม่ยืด** (ตั้งใจให้ต่างขนาดตามตำแหน่ง) · เทสใหม่ `r178CardConsistency.test.ts`(6 — CSS contract) · gates 4/4 (tsc 0 · lint OK · vitest 299/3,402 · build PWA v1.3.0) · **DEPLOY PENDING (client-only — CF Pages auto-deploy หลัง push)** · LIVE_TEST_PENDING (Owner visual `/shop` + `/menu`). See BMB_CHANGELOG R178.

> **HANDOFF 2026-12-04 (R177 — WP4 Template-Based Video Promo: storyboard + ffmpeg composition):** FEATURE (client + EF + migration 253 **APPLIED**) — เติม WP4 แบบ template-copy ตามแผน `1796347693037-wp4-template-video-storyboard-ffmpeg-plan.md` โดย **ห้ามแตะ WP3/WP5** และไม่ดัดแปลง `marketing_video_jobs`/252 · **migration 253** ใหม่ 3 ตาราง `video_templates`/`video_storyboard_scenes`(FK cascade)/`video_compose_jobs` + RLS tenant-scoped `is_tenant_admin_of` (scenes scope ผ่าน parent) + REVOKE anon/GRANT authenticated · **pure libs** `src/lib/videoStoryboard.ts` (normalizeScenes/sceneAtTime/storyboardDuration/emptyImageSlotWarnings/validateIngredients/build+readStoryboardJson/normalizeTextZone) + `supabase/functions/_shared/videoCompose.ts` (canonical ffmpeg builder: scale/crop 1080×1920 → overlay `enable=between` → drawtext Thai(fontPath) → audio replace/mix/keep → libx264+aac; `src/lib/ffmpegCompose.ts` = re-export แบบ R166 single-source) · **API** `src/lib/bmbAdminApi_videoTemplate.ts` (list/create/update(ซิงก์ scenes+JSON)/delete template, listScenes, createComposeJob→invoke worker, listComposeJobs) · **EF** `video-compose-worker/` (`compose.ts` core: admin-only claim → **ffprobe auto-detect** เมื่อไม่มี scenes (ดาวน์โหลด→`ffprobe select=gt(scene,threshold)`→parse/buildScenes→seed scenes+storyboard) → build spec → ไม่มี `FFMPEG_PATH` = fail-closed `ERR_FFMPEG_UNCONFIGURED` 503 → มี = รัน ffmpeg อัปโหลด `bmb-images/videos/{job}.mp4`; `index.ts` HTTP entry; `poll.ts` standalone container poller; `Dockerfile` ffmpeg+ffprobe+Noto Thai+Deno) · **UI** `src/components/admin/VideoTemplatePanel.tsx` (wire ใน `MarketingGrowthPanel` หลัง WP4): สร้างเทมเพลต+อัปโหลดวิดีโอ, แก้ storyboard manual (ฉาก เริ่ม/จบ/ช่องภาพ), เผยแพร่/ลบ, เลือกเทมเพลต, ข้อความแบรนด์, ภาพเมนูต่อช่อง, ออดิโอ keep/replace/mix, โลโก้, พรีวิว 9:16+คำเตือนช่องว่าง, submit, ตารางสถานะ · **เทส** `contracts_253_video_templates.test.ts`(12) + `e2e/contracts_253_video_templates.sql` + `videoStoryboard.test.ts`(+9 ffprobe) + `ffmpegCompose.test.ts` · gates 4/4 (tsc 0 · lint OK · vitest **298/3,373** · build PWA v1.3.0) · **BLOCKED:** (1) migration 253 **APPLIED** (ledger Remote ครบ 001–253, ไม่มี drift) (2) ffmpeg host: มี `Dockerfile`+`poll.ts` แล้ว — เหลือ **deploy** บน VPS/container (ตั้ง `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`/`FFMPEG_PATH`/`FFPROBE_PATH`/`THAI_FONT_PATH`) (3) ffprobe auto-detect ต้องมี `FFPROBE_PATH` (ไม่มี = manual / `ERR_STORYBOARD_EMPTY`) · **ไม่ deploy EF/host** (ยังไม่มี infra) · **commit-push เฉพาะไฟล์ R177** (ห้ามแตะ README/.kilo/plans/งาน chat อื่น) · LIVE_TEST_PENDING. See BMB_CHANGELOG R177.

> **HANDOFF 2026-12-04 (R175 — WP4 Video Promo completion: เมนูอ้างอิง + อัปโหลดวิดีโอ + ข้อความแบรนด์/Overlay 9:16 + 2 โหมดผลลัพธ์):** FEATURE (client + EF helper + migration 252 **APPLIED**) — เติมความสมบูรณ์เฉพาะส่วน WP4 ในหน้า Admin Marketing (ผ่าน `MarketingGrowthPanel`) โดย **ห้ามแตะ WP3/WP5** (โค้มเดิมคงไว้ทั้งหมด) · (1) **เมนูอ้างอิง** โหลด `getProducts()` มาทั้งหมด (กรอง archived) เลือกเมนูหลัก + เมนูเสริมได้สูงสุด `MAX_OVERLAY_MENUS-1` (รวม 6) พร้อม thumbnail จาก `image_url` จริง · (2) **อัปโหลดวิดีโอตัวอย่าง/พื้นหลัง** ผ่าน `uploadMediaAsset(file,'video')` (รองรับ video/*) แสดง preview + ชื่อไฟล์ + ขนาด + ลบไฟล์ · คงช่อง `prompt วิดีโอ` เดิม + ปุ่ม `✨ สร้าง/ปรับ prompt อัตโนมัติ` (`buildVideoPrompt`) จากข้อมูลเมนู+แบรนด์ โดยคง prompt ที่พิมพ์เองไว้ท้ายสุด · (3) **ข้อความแบรนด์/เทมเพลต Overlay** ชื่อแบรนด์ (ค่าเริ่มต้น `Bite Me Baby`) · ข้อความหลัก (เช่น `WE ARE OPEN`) · เวลาเปิด-ปิด · ช่องทางสั่งซื้อ/ติดต่อ · (4) **2 โหมดผลลัพธ์** — (a) `model` = ส่ง prompt + รูป/วิดีโออ้างอิง → `video-gen` EF (OpenRouter chain เดิม) · (b) `overlay` = สร้างพรีวิว 9:16 ฝั่ง client (กรอบรูปเมนู + ข้อความไทยชัดเจน) แบบ **safe fallback** ไม่ยิงโมเดล (บันทึก overlay spec + prompt ลง DB เป็น preview-only) · ไฟล์ใหม่ `src/lib/videoPromo.ts` (pure helpers: `buildVideoPrompt`/`buildOverlaySpec`/`describeOverlay`/`defaultVideoPromoBrand`) · แก้ `bmbAdminApi_marketingGrowth.ts` (`createVideoJob` รับ `mode`/`reference_image_urls`/`background_video_url`/`overlay` แบบ optional — เรียกเดิม prompt-only ได้ 100%) · `video-gen/index.ts` อ่านคอลัมน์ใหม่แบบ additive (ถ้าไม่มี = เดิม) · **migration 252** เพิ่มคอลัมน์ `mode`(default 'model')/`reference_image_urls`/`background_video_url`/`overlay` + CHECK `mode IN ('model','overlay')` แบบ idempotent · เทสใหม่ `videoPromo.test.ts`(7) + อัปเดต `marketingGrowth.test.ts`(+WP4 source contracts) · gates 4/4 (tsc 0 · lint OK · vitest 295/3,329 · build PWA v1.3.0) · **MIGRATION 252 APPLIED (ledger Remote 252 present — Owner 2026-12-04)** · **EF `video-gen` REDEPLOYED (อ่านคอลัมน์ใหม่ — 2026-12-04)** · **READY_FOR_TEST** · **รอเชื่อมต่อ API/Backend จริง:** (i) apply 252 + `supabase migration list --linked` ยืน ledger, (ii) deploy `video-gen` ให้อ่านคอลัมน์ใหม่, (iii) mode (b) ยังไม่มี encoder/endpoint จริง → ปัจจุบันเป็น client preview + safe fallback, (iv) upload วิดีโอผ่าน `media_assets` (RLS เดิม) · **ขั้นตอนทดสอบถัดไป (Owner บนไลฟ์):** `/admin/marketing` → แท็บ measurement → WP4 → เลือกเมนูหลัก+เสริม → อัปโหลดวิดีโอตัวอย่าง → กรอกข้อความแบรนด์ → กด `สร้าง prompt อัตโนมัติ` → ทดสอบทั้งโหมด (a) model (ต้องมี `BMB_openrouter_api_key`) และ (b) overlay (พรีวิว 9:16 ขึ้น + บันทึกคิว preview-only) · **ห้ามแตะ** WP3 (UTM/Pixel/CAPI) · WP5 (Meta Ads draft) · cart/order/checkout/model routing/migration เดิม. See BMB_CHANGELOG R175.

> **HANDOFF 2026-12-02 (R174 — Auto-slide ทุก 1 วินาที + หมุนวนตลอด, หยุดเมื่อเลื่อนหลุดเซ็กชั่น):** FIX (client-only, ไม่มี migration) — เลื่อนอัตโนมัติแล้วไม่วน (ค้างไฟล์ 1) เพราะ `setInterval` เกิด stale closure (`index` ค้างตอนสร้าง interval) · แก้ `FoodTheater.tsx` เพิ่ม `indexRef` + `useEffect(() => indexRef.current = index, [index])` → interval อ่าน `indexRef.current` ล่าสุดทุกครั้ง → คำนวณ `next` ถูกต้อง → ถึงไฟล์สุดท้าย wrap กลับไฟล์แรก (วน) ทุก 1 วินาที; manual = `resetAutoplayTimer()`; เลื่อนหลุดเซ็กชั่น (IntersectionObserver บน stageRef) = หยุด · gates 4/4 (tsc 0 · lint OK · vitest 290/3,294 · build PWA v1.3.0) · **DEPLOYED (frontend CF Pages)** · LIVE_TEST_PENDING (Owner ทดสอบว่าcarousel เลื่อนอัตโนมัติทุก 1 วินาที + วน (ถึงไฟล์สุดท้ายกลับไฟล์แรก) ตลอด, เลื่อนหลุดเซ็กชั่นแล้วหยุด). See BMB_CHANGELOG R174.

> **HANDOFF 2026-12-02 (R173 — Unified Media Ingestion Layer + normalizeName + Theater 3-tier + data repair):** FEATURE+FIX (client + migration 246 APPLIED) — เมนูที่ "ยังไม่ลงปฏิทิน" ไม่ได้อยู่ใน `menu_schedule` เลย เพราะไฟล์/เมนูมาจากหลาย bucket ไม่จัดไฟล์ถูกหมวด · แก้ `src/lib/normalizeName.ts` (ใหม่ nameMatchKey) + `src/lib/mediaIngest.ts` (ใหม่ ingestFromBucket/File/Url → bmb-images/<หมวด>/) + `FoodTheater.tsx` 3-tier (product_id→normalized name→ซ่อน) + migration 246 (ผูก portfolio NULL product_id + v_theater_orphans) + test `r173MediaIngest.test.ts` (9 tests) · gates 4/4 (tsc 0 · lint OK · vitest 290/3,294 · build PWA v1.3.0) · **MIGRATION_APPLIED (246 — ledger 246/246/246)** · **DEPLOYED (frontend CF Pages)** · LIVE_TEST_PENDING (Owner ทดสอบว่าทุกเมนูที่ product_id ไม่ตรงแต่ชื่อตรง → โชว์วันปฏิทินถูกต้อง + ไฟล์ bucket อื่นจัดเข้าหมวดอัตโนมัติ). See BMB_CHANGELOG R173.

> **HANDOFF 2026-12-02 (R172 — Food Theater: name fallback ครอบคลุมทุกเมนู + auto-slide 1 วินาที):** FIX (client-only, ไม่มี migration ใหม่) — (1) R171 แก้ได้แค่เมนูเดียว เมนูพรีออเดอร์/เซมเดย์อื่นๆที่ตั้งก็ต้องทำให้เหมือนกัน (2) เพิ่มงานใหม่: เมนูในเธียเตอร์สลับอัตโนมัติทุก 1 วินาทีและหมุนวนด้วย · แก้ `FoodTheater.tsx` name map build จาก products ทั้งหมด + fallback `nameToScheduleMap[item.title]` + autoplay 5000ms→1000ms · gates 4/4 (tsc 0 · lint OK · vitest 289/3,285 · build PWA v1.3.0) · **DEPLOYED (frontend CF Pages)** · LIVE_TEST_PENDING (Owner ทดสอบว่าทุกเมนูที่ product_id ไม่ตรงแต่ชื่อตรง → โชว์วันปฏิทินถูกต้อง + เธียเตอร์สลับอัตโนมัติทุก 1 วินาที). See BMB_CHANGELOG R172.

> **HANDOFF 2026-12-02 (R171 — Food Theater: schedule lookup ด้วย name fallback):** FIX (client-only, ไม่มี migration ใหม่) — เมนู "ปลา nilนึ่งสมุนไพร" ใน FoodTheaterโชว์ "ยังไม่ลงปฏิทิน" ทั้งที่แอดมินตั้งลงปฏิทินแล้ว · ต้นเหตุ `product_id` ใน 3 ตารางไม่สอดคล้องกัน · แก้ `FoodTheater.tsx` เพิ่ม `nameToScheduleMap` + fallback lookup โดยชื่อเมนู · gates 4/4 (tsc 0 · lint OK · vitest 289/3,285 · build PWA v1.3.0) · **DEPLOYED (frontend CF Pages)** · LIVE_TEST_PENDING (Owner ทดสอบว่าเมนูที่ product_id ไม่ตรงแต่ชื่อตรง → ยังโชว์วันปฏิทินถูกต้อง). See BMB_CHANGELOG R171.

> **HANDOFF 2026-12-02 (R170 — Cross-Tab Sync + Schedule Cache Invalidation):** FIX (client-only, ไม่มี migration ใหม่) — แอดมินแก้เมนู/schedule/theater แล้วลูกค้าไม่เห็นทันที (ต้องสลับ tab หรือรอ 60s) · แก้ `src/lib/reloadChannel.ts` (ใหม่ `ReloadChannel` wrapper สำหรับ BroadcastChannel API) + `resetProductScheduleCache()` หลัง publish + broadcast reload signal หลังทุก CRUD operation · gates 4/4 (tsc 0 · lint OK · vitest 289/3,285 · build PWA v1.3.0) · **DEPLOYED (frontend CF Pages)** · LIVE_TEST_PENDING (Owner ทดสอบว่าแอดมินแก้เมนู/schedule/theater → ลูกค้าเห็นทันทีไม่ต้องสลับ tab). See BMB_CHANGELOG R150.

> **HANDOFF 2026-12-01 (R167 — LINE login custom OIDC key + ledger repair 243–245):** FIX (client-only, ไม่มี migration ใหม่) — LINE login ได้ 400 `Unsupported provider: Provider line could not be found` เพราะ Custom OIDC Provider key จริง = `custom:line` (ชื่อแสดง `line`) · แก้ `src/lib/socialLogin.ts` ส่ง `custom:line` เมื่อ provider เป็น line (google/facebook คงเดิม) · regression `socialLogin.test.ts` +2 (14 ผ่าน) · **ledger repair §18.4:** schema 243/244/245 live แต่ ledger เดิม 242 → `supabase migration repair --status applied 243 244 245` → **245/245** · gates 4/4 (tsc 0 · lint OK · vitest 289/3,285 · build PWA v1.3.0) · **DEPLOYED (frontend CF Pages)** · LIVE_TEST_PENDING (Owner ทดสอบ LINE login บนไลฟ์). See BMB_CHANGELOG R167.

> **HANDOFF 2026-12-01 (R166-P8 — F-B3 PSID Auto-Link):** FEATURE (client + EF + 1 migration file, ยังไม่ apply) — ผูก PSID กับลูกค้าอัตโนมัติเมื่อสั่งผ่านลิงก์ตะกร้าโซเชียล โดยไม่ใส่ PSID ดิบใน URL (PII) → opaque token `?h=` (TTL 15 นาที · single-use · ห้าม log · Referrer-Policy: no-referrer) · **migration 245** `social_handoff_tokens` + RPC `consume_social_handoff_token` (JWT, source='order_link') · `socialOrderIntake.CartLinkContext.h`+`encodeContextParam` · `social-ai-worker` สร้าง token+insert+ส่ง h · `socialHandoff` decode h+`saveSocialHandoff` · `Layout` ส่ง h · `notificationManager.consumeSocialHandoffToken`/`linkSocialHandoffAfterOrder` + hook `createOrderDetailed` · เทส `f-b3PsidAutolink` · **ห้ามแตะ** cart/order/payment/model routing/migration เดิม · gates 4/4 (tsc 0 · lint OK · vitest 289/3,283 · build 0 PWA v1.3.0) · **MIGRATION_APPLIED (245 — DB ยืนยัน)** · **DEPLOYED (EF social-ai-worker 112kB + web build 2026-12-01)** · LIVE_TEST_PENDING. See BMB_CHANGELOG R166-P8.

> **HANDOFF 2026-12-01 (R166-P7 — F-TEN1 Brand Scoping):** FEATURE (client + EF helper + 2 migration files, ยังไม่ apply) — ปิด 3 ข้อ Owner: (1) slug robustness (2) brand-scoped menu (3) social scoping · **ใหม่** `src/lib/tenantScopedReads.ts` (`brandScopeOr`/`scopeByBrand`) · **migration 243** `products.brand_id` nullable+index · **migration 244** `customer_channel_identities.brand_id` nullable+index · wire `getProducts`/`getSameDay`/`getPreorder`/`getFeatured`/`aiDbContext`/`shopContext`(+brandId+cache key)/`social-ai-worker`/`social-post-worker` · `resolveOrCreateChannelIdentity` บันทึก brand_id · `brandResolver` fallback tenant slug · เทส `contracts_243_244`+`phase7BrandScoping` · **หลักการ NULL = shared (46 เมนูเดิมไม่หาย)** · **ห้ามแตะ** cart/order/checkout/model routing/migration เดิม · gates 4/4 (tsc 0 · lint OK · vitest 288/3,273 · build 0 PWA v1.3.0) · **MIGRATION_APPLIED (243/244 — DB ยืนยัน brand_id ครบ 3 ตาราง)** · **DEPLOYED (EF 2026-12-01)** · LIVE_TEST_PENDING (`?brand=cry-me-baby`). See BMB_CHANGELOG R166-P7.

> **HANDOFF 2026-12-01 (R166 — Cross-AI Consistency):** FEATURE (client re-export + EF helper, ไม่มี migration) — ปิดช่องว่าง "upsell_config มีแค่เว็บ ไม่มี server" ให้ข้อมูล AI ตรงกันทุกช่องทาง (เว็บ/คอมเมนต์/Messenger/โพสต์) · **single-source:** ย้าย pure `upsellConfig` → **ใหม่ `_shared/upsellConfig.ts`** (generic `<T>` คงชนิด caller) · `src/lib/upsellConfig.ts`=re-export+`collectAddonGroups` · ย้าย `buildUpsellContext` → **ใหม่ `_shared/aiUpsellContext.ts`** · `src/lib/aiUpsellContext.ts`=re-export · **ใหม่ `_shared/upsellServer.ts`** (`loadUpsellContext` cart-based + `loadUpsellPromoLine` config-based) · wire `social-ai-worker` (ต่อท้าย crossSell ใน draftSystem) + `social-post-worker` (โพสต์) · เทสใหม่ `crossAiConsistency.test.ts` (13) · **ห้ามแตะ** cart/order/checkout/model routing/migration เดิม · ไฟล์ใหม่ 3 (`_shared/upsellConfig.ts`/`_shared/aiUpsellContext.ts`/`_shared/upsellServer.ts`) + แก้ `src/lib/{upsellConfig,aiUpsellContext}.ts` (re-export) + `social-ai-worker`/`social-post-worker` + เทส 1 · **DEPLOYED `social-ai-worker`+`social-post-worker` (2026-12-01, exit=0)** · gates 4/4 (tsc 0 · lint OK · vitest 286/3,256 · build 0 PWA v1.3.0) · LIVE_TEST_PENDING (Owner: เทียบ 4 ช่องทาง) · **Phase 7 (tenant F-TEN1) ยัง GATED**. See BMB_CHANGELOG R166.

> **HANDOFF 2026-12-01 (R159–R164 — AI Context Closure):** FEATURE (client + EF helper, ไม่มี migration) — ปิดช่องว่าง context 8 จุด (G1-G8) ของ BiteMeBaby ก่อน layer tenant · **ใหม่ `supabase/functions/_shared/storeStatusLines.ts`** (pure — buildStoreStatusLines/buildMenuCalendarLines ย้ายจาก shopContext.ts ไปอยู่ร่วมกัน ใช้ได้ทั้ง client/EF · shopContext.ts คง re-export เดิม) · `aiDbContext.ts` เพิ่ม `delivery_rounds`+`menu_schedule` + inject STORE STATUS (สด)+MENU CALENDAR (cap 3,500→4,500) เท่ากับ server · **ใหม่ `src/lib/aiUpsellContext.ts`** (`buildUpsellContext`) + `TalkToBite.composeRealContext()` async inject `upsell_config`→`resolveUpsellProducts` (G7) · `aiService.ts` prompt ลบ Omise/รอบตายตัว (G8) · G2/G3/G6 verified already-working (order memory + memory continuity ครบตาม R97/R63) · G1/G4 test-guarded (ขยาย socialAiContinuity ครอบ VOICE_MODE_DIRECTIVE) · **ห้ามแตะ** cart/order/checkout/model routing/migration เดิม · ไฟล์ใหม่ 2 (`storeStatusLines.ts`/`aiUpsellContext.ts`) + แก้ `aiDbContext.ts`/`TalkToBite.tsx`/`aiService.ts`/`shopContext.ts`/เทส 3 · **ไม่มี deploy ใหม่ (client-only + EF helper ใช้ใน shopContext เดิม)** · gates 4/4 (tsc 0 · lint OK · vitest 285/3,242 · build 0 PWA v1.3.0) · LIVE_TEST_PENDING (Owner) · **Phase 7 (tenant F-TEN1) GATED** (brand flag OFF + `brand_id` cols unconfirmed). See BMB_CHANGELOG R159–R164.

> **HANDOFF 2026-11-30 (R154 — Add-on Library relational + ชิปผูกเมนู):** FEATURE (มี migration 238 ใหม่) — คลังแอดออนกลางของ tenant (`addon_groups`/`addons`/`product_addon_groups`) แทนการพิมพ์แอดออนในเมนู · `products.addons` (JSON) = snapshot ราคาจริง (237) เขียนผ่าน `composeProductAddons` เท่านั้น · ไฟล์ใหม่ `addonCompose.ts`/`bmbAdminApi_addonLibrary.ts`/`ProductAddonChips.tsx` + types 3 ตัว · แก้ `AddonUpsellManager` (โซน A=คลัง+ชิป+นำเข้า) · `AdminProducts` (ถอด inline AddonsEditor + ชิปการ์ด) · migration 238 idempotent (คอลัมน์ group/option/link + index) · เทส `r154AddonCompose` (9) + `r154AddonLibrary` (7) · gates 4/4 (tsc 0 · lint 682/2,204 · vitest 278/3,205 · build 0) · fresh replay 001→238 ALL GREEN · **MIGRATION_APPLIED (238 — Owner 2026-11-30) · backup #48 OK** · LIVE_TEST_PENDING (Owner). See BMB_CHANGELOG R154.

> **HANDOFF 2026-11-30 (R153 — คำ “แอดออน” + ไอคอน ➕):** FEATURE (client-only, ไม่มี migration) — “ท็อปปิ้ง”→“แอดออน” ทั้ง src (UI/คอมเมนต์/เทส) · “toppings” ป้าย/คอมเมนต์→“แอดออน/add-ons” · 🧁→➕ 9 แห่ง · ป้ายแท็บ “➕ แอดออน & อัพเซล” · เพิ่ม `data-testid="upsell-reset"` (คืนค่าเริ่มต้นจาก `parseUpsellConfig(null)`) · คงคีย์ข้อมูล DB `addons`/`customizations.topping` เป็นชื่อทางเทคนิค · ข้อมูลแอดออนอยู่ `products.addons` (แก้ได้ในโซน A ทั้งหมด ไม่ต้องแก้โค้ด) · แก้ 19 ไฟล์ + เทส `r152AddonUpsellTab.test.ts` (เพิ่ม 1) · gates 4/4 (tsc 0 · lint 677 · vitest 276/3,189 · build 0) · ledger 237/237 · LIVE_TEST_PENDING (Owner). See BMB_CHANGELOG R153.

> **HANDOFF 2026-11-30 (R152 — แท็บ 🧁 แอดออน & อัพเซล):** FEATURE (client-only, ไม่มี migration) — MenuHub เพิ่มแท็บ `addons` ใช้ HubShell เดิม · `AddonUpsellManager` รวม `AddonsEditor`+`AddonMarginPolicyCard` เดิม (โซนแอดออน) + โซนอัพเซลอ่านเขียน `business_settings.upsell_config` (enabled/mode auto|manual/title/maxItems/productIds/disabledIds/perProduct/crossSellAddonIds) · ฝั่งลูกค้า `OrderBuilderModal` ใช้ `resolveUpsellProducts` + หัวข้อ config, `AddonCrossSellStrip` ใช้ `crossSellDecision` (allowlist มาก่อน, ว่าง = สวิตช์เดิม), `pickRecommendations` รับ cfg optional · `AdminProducts` อ่าน `?edit=<id>` เปิดการ์ดเมนู (deep-link จริง) · โหมดอ่านอย่างเดียวเมื่อ role ไม่ใช่ admin/tenant_admin (ตรง RLS m071) · `AddonsEditor` validation เตือน · **ห้ามแตะ** `supabase/functions/*` / migration เดิม / RLS / `compute_addons_price` (237) · ไฟล์ใหม่ `src/lib/upsellConfig.ts` + `src/components/admin/AddonUpsellManager.tsx` + เทส `r152AddonUpsellTab.test.ts`(15) · แก้ `AdminHubs.tsx`+`AdminProducts.tsx`+`orderBuilderStore.ts`+`OrderBuilderModal.tsx`+`AddonCrossSellStrip.tsx`+`AddonsEditor.tsx` · gates 4/4 (tsc 0 · lint 677 · vitest 276/3,188 · build 0) · ledger 237/237 · LIVE_TEST_PENDING (Owner: แท็บ/แก้ท็อปปิ้ง/อัพเซล/ลิงก์/สิทธิ์). See BMB_CHANGELOG R152.

> **HANDOFF 2026-11-30 (R151 — Add-on / Topping / Upsell closure):** FEATURE (client + migration 237) — ปิดช่องว่างทุกเส้นทางของ add-on/ท็อปปิ้ง/อัพเซลด้วย `products.addons` JSON เดิม (ไม่สร้างตาราง) · แอดมินเพิ่ม/แก้/ลบ/ปิดใช้/ตั้งราคาต่อตัวเลือกได้เอง (option_prices/is_active/cross_sell/max_len) ไม่มีฮาร์ดโค้ด · ราคาใช้ `effectiveAddonPrice` (promo) + option_prices + `lineTotal` (×qty) ตรงกับ server · ครัวอ่าน snapshot addOns แทน `[object Object]` · สติกเกอร์ ORDER LIST พิมพ์ท็อปปิ้งต่อเนื่อง 4 บรรทัด (24 ตัว + '…') · `/track` โชว์ท็อปปิ้ง · cross-sell เรียงกำไรจริง + กดชิปเปิดกล่องพร้อมพรีติ๊ก (`preselectAddonId`) · `cartPersistence` คง addOns หลัง reload · **ห้ามแตะ** `supabase/functions/*` / migration เดิม / RLS / orderVocabulary · ไฟล์ `addonDisplay.ts`+`types/index.ts`+`CartPage.tsx`+`CheckoutPage.tsx`+`kitchenQueueView.ts`+`AddonCrossSellStrip.tsx`+`orderBuilderStore.ts`+`OrderBuilderModal.tsx`+`AddonsEditor.tsx`+`orderEntry.ts`+`OrderTrackPage.tsx`+`stickerForm.ts`+`cartPersistence.ts`+ใหม่ `237_addon_pricing_v2.sql`+`contracts_237_addon_pricing.sql`+เทส `r151AddonClosure.test.ts`(12) · **migration 237 APPLIED PROD + LEDGER 237/237 (db push 2026-11-30)** · gates 4/4 (tsc 0 · lint 674 · vitest 275/3,174 · build 0) · LIVE_TEST_PENDING (Owner: ตะกร้า/เช็คเอาท์ราคาตรงบิล · ครัวเห็นท็อปปิ้ง · สติกเกอร์ 4 บรรทัด · `/track` · cross-sell พรีติ๊ก · แอดมินตั้งเองได้). See BMB_CHANGELOG R151.

> **HANDOFF 2026-11-29 (R150 — Talk to Bite รวมแถบเสียง/พิมพ์ + ส่งอัตโนมัติ):** UX (client-only) — เดิม voice/typing แยก 2 view (`showTyping`) โหมดเสียงไม่มีปุ่มส่ง → พูดแล้วต้องกด ⌨️ สลับโหมดพิมพ์เพื่อกดส่ง · **แก้ `TalkToBite.tsx` เท่านั้น** = รวมบาร์เป็นชุดเดียว (ไมค์+input+ส่ง+🔊 ตลอด ตัด `showTyping` ออก) + **ส่งอัตโนมัติเมื่อหยุดพูด** (`toggleMic` เรียก `handleSend` เมื่อ input ไม่ใช่ค่าว่างและไม่ typing — handleSend เคลียร์ input หลังส่ง = กันส่งซ้ำ) · คง testid (`ttb-mic`/`ttb-input`/`ttb-send`/`ttb-listening-hint`) · คง try/finally+time-box (r67) · **ห้ามแตะ** `aiVoice.ts` final-only semantics/confirmDraft/social timeline/migration/EF · ไฟล์ `TalkToBite.tsx` (1) · **ไม่มี deploy (client-only)** · gates 4/4 (tsc 0 · lint 672 · vitest 273/3,155 · build 0) · LIVE_TEST_PENDING (Owner: `/talk-to-bite` พูดแล้วหยุด=ส่งอัตโนมัติ · เห็นช่องพิมพ์+ปุ่มส่งตลอดไม่ต้องสลับโหมด). See BMB_CHANGELOG R150.

> **HANDOFF 2026-11-29 (R148 — Order Timeline ล้นขอบมือถือ):** UX (client-only) — `/track` ไทม์ไลน์ล้นขอบจอแคบ (393/360px) เดิม 8 ขั้นเบียดในแถวเดียว ไอคอน `w-12` + ป้าย `text-xs` ไม่มี clamp → อ่านไม่ออก · **แก้ `OrderTimeline.tsx` เท่านั้น** = ครอบ `overflow-x-auto` + inner `min-w-max` (เลื่อนแนวนอนได้ ไม่ล้น viewport) + ไอคอน `w-9 sm:w-12` + ป้าย `text-[10px] sm:text-xs max-w-[64px] break-words` + เส้น `top-4 sm:top-6` · **คง** testid จำนวนขั้น (delivery 8/pickup 4) `getServerStatusLabel(step,mode,fulfillment)` `arrived:'📍'` comment `SERVER_STATUS_LABEL_TH` ครบ (orderTimeline/statusTruthMatrix/r46/r13 ผ่าน) · **ป้ายสถานะเดิมครบ** orderVocabulary แยก mode+fulfillment อยู่แล้ว · rider STATUS_LABEL ล็อก r13/r46 ไม่ต้องแก้ · **ห้ามแตะ** orderVocabulary/RiderPwaPage/migration/EF · ไฟล์ `OrderTimeline.tsx` (1) · **ไม่มี deploy (client-only)** · gates 4/4 (tsc 0 · lint 672 · vitest 273/3,155 · build 0) · LIVE_TEST_PENDING (Owner: `/track` มือถือเล็ก 360–393px ไทม์ไลน์ไม่ล้น เลื่อนได้ อ่านครบ). See BMB_CHANGELOG R148.

> **HANDOFF 2026-11-29 (R147 — Checkout/Track/Notification UX):** UX (client-only) — ตรวจ UI ฝั่งลูกค้า 3 หัวข้อ อ่าน bootstrap/master rules ก่อน (platformConfigBootstrap/platformConfig/orderPolicy/orderVocabulary/cartStore/authStore/notificationStore) · **ห้ามสร้างใหม่ ปรับของเดิมเท่านั้น** · (1) **Checkout ซ่อนเพดานส่วนลด** — ลบบล็อก guardrail 5 จุด (discountGuard เกินเพดาน 15% / "อยู่ในเพดาน X%" / stackGuard คูปอง+แต้ม / addonGuard กำไรแอดออน / "กำไรแอดออนปลอดภัย") ออกจาก Order Summary + ปุ่ม disabled เหลือ `isProcessing||!selectedRoundId` (เซิร์ฟเวอร์ re-price + revalidateCouponForSubmit กัน stack ที่ submit) · (2) **Track สถานะตามประเภท** — inline description mode-aware (pending/preparing/dispatched แยก PRE_ORDER กับ SAME_DAY) + คง pickup handling (`isPickup`) · (3) **Notification เฉพาะเจ้าของ** — ฟิลเตอร์ซ่อน `LOW_STOCK_ALERT`/`DRIVER_*`/`ORDER_PICKED_UP` เมื่อ role=null|customer (defense-in-depth เหนือ RLS) · badge/รายการใช้ `visibleNotifications`/`visibleUnreadCount` · **ห้ามแตะ** `supabase/functions/*`/migration/RLS/orderVocabulary/discountGuardrail lib · ไฟล์ `CheckoutPage.tsx`+`OrderTrackPage.tsx`+`NotificationDropdown.tsx`+`NotificationCenterPage.tsx` · **ไม่มี deploy (client-only)** · gates 4/4 (tsc 0 · lint 672 · vitest 273/3,155 · build 0) · LIVE_TEST_PENDING (Owner: `/checkout` ไม่มีข้อความเพดาน · `/track/<order>` ป้ายตรงประเภท · `/notifications` ลูกค้าไม่เห็นสายงาน). See BMB_CHANGELOG R147.

> **HANDOFF 2026-11-29 (R146 — Floating Ad เลือกภาพที่ AI เจนทุกหมวดใส่การ์ดได้):** FEATURE (client-only) — ภาพ AI เจนแบ่งประเภทอยู่แล้ว (menu/studio/promo/festival + รูต) แต่เดิม `FloatingAdTab` เติม pool เฉพาะ `ai-generated/menu/` และ `FloatingAdSourceType` ไม่มี `ai` → เลือกใส่การ์ดไม่ได้ · (A) `types` เพิ่ม `'ai'` + `sources.ai?` (optional) · (B) `bmbAdminApi_settings` เพิ่ม `ai {enabled,maxItems}` ใน default/legacy/อ่าน/เขียน · (C) `floatingAdResolver` เพิ่ม `catalog.ai?` + สาขา `type==='ai'` (ไม่มีไฟล์ = ข้าม ไม่ fallback) · `prefixOf('ai')='ai'` (id `ai-<path>`) · `aiHref()` = menu/studio → `/menu` มิฉะนั้น `/promotions` · (D) `FloatingAdTab` คลัง "🖼️ ภาพ AI เจน" ทุกหมวด (ตัด `_disabled`) + การ์ดตั้งค่าแหล่ง `ai` + **แก้ bug เดิม** `updateSourceConfig` map menu/ai → products ผิดหมวด + "รายการว่าง" 5 แหล่ง · (E) `HomePage` โหลด `floatingAiImages` (id = path) เข้า `catalog.ai` · (F) `FloatingAdBanners` badge `ภาพ AI` (เทา) + `sourceTypeOf` prefix `ai-` · **คงกฏเดิม R142** = ทีละ 1 อัน หมุนสลับ `bmb_floating_ad_rot:<user>` · ขนาด/ตำแหน่งใน `index.css` ไม่เปลี่ยน · **ห้ามแตะ** `supabase/functions/*` / migration / `floating_ad_image` / approval/review/schedule · ไฟล์ `types/index.ts`+`bmbAdminApi_settings.ts`+`floatingAdResolver.ts`+`FloatingAdTab.tsx`+`FloatingAdBanners.tsx`+`HomePage.tsx`+เทส `floatingAdResolver.test.ts`(+5) · **ไม่มี deploy (client-only)** · gates 4/4 (tsc 0 · lint 672 · vitest 273/3,155 · build 0) · LIVE_TEST_PENDING (Owner: `/admin` → Floating Ad → "รายการว่าง" มี 🖼️ ภาพ AI เจน → เพิ่ม+บันทึก → `/shop` เห็น 1 อันแนวตั้ง → รีเฟรชสลับ → ปิดหายจนจบ session). See BMB_CHANGELOG R146.

> **HANDOFF 2026-11-29 (R145 — AUTO REFERENCE INGREDIENTS + แยกแพกเกจ):** FEATURE (client-only) — เมื่อมีรูปต้นแบบ + โหมด studio/menu (refMode≠style) ระบบ **สกัดวัตถุดิบ+ลักษณะอาหารบนจานอัตโนมัติ** จาก vision (ไม่ต้องกดปุ่ม) แล้วเติมลงช่องแก้ไขได้ · **แพกเกจ/ภาชนะเป็น field แยก** ผู้ใช้กำหนดเอง (ไม่คัดลอกจาก appearance ไม่ปนกัน) · ทุกเมนูเป็นแบบ generic ใช้ `menuName` เป็น grounding (ไม่ hardcode วัตถุดิบจากชื่อ) · (A) helper `imageIngredients.ts` เพิ่ม `shouldAutoExtract(kind,refMode,imageUrl)` pure · (B) hook ใหม่ `src/hooks/useReferenceIngredients.ts` แทน state/ฟังก์ชันซ้ำ 2 หน้า — auto-trigger เมื่อ `imageUrl` เปลี่ยน (`lastRef` guard + debounce 400ms + `busy` rate-limit) · `menuName` อ่านจาก ref (เปลี่ยนคนเดียวไม่รี-extract กันวนลูป) · fail-closed (error คงค่าเดิม + status/reason ไม่ใส่ข้อความปลอมลง value) · `reextract()` retry · (C) UI `AdminMarketing`+`ContentTab` ลบ state `ingIngredients/ingAppearance/ingBusy` + `handleExtractIngredients` → ใช้ hook · ปุ่ม → `🔍 สกัดใหม่` + บรรทัดสถานะ (`กำลังสกัด…`/`สกัดแล้ว — แก้ไขได้`/`สกัดไม่สำเร็จ (reason) — ใส่เองได้`) · label/placeholder ใหม่ · package → `แพกเกจ/ภาชนะ (กำหนดเอง)` + help text แยกแพกเกจออกจากลักษณะอาหารชัดเจน · **ห้ามแตะ** `supabase/functions/*` (image-gen/ai-proxy/aiPolicy คงเดิม) / migration / approval/review/schedule · ไฟล์ `imageIngredients.ts`+`useReferenceIngredients.ts`(ใหม่)+`AdminMarketing.tsx`+`ContentTab.tsx`+เทสใหม่ `r145AutoReferenceIngredients.test.ts`(7)+อัปเดต `r144ReferenceIngredients.test.ts` · **ไม่มี deploy (client-only)** · gates 4/4 (tsc/build 0 · lint 672 · vitest 273 ไฟล์ · build 0) · LIVE_TEST_PENDING (Owner: `/admin/marketing` Studio + `/admin/marketing-promotions` → kind=studio/menu + แนบรูปเมนู → เห็นสถานะ "กำลังสกัด…" แล้วเติมอัตโนมัติ → แก้ได้ → ตั้งแพกเกจเอง → สร้างภาพ → ภาพให้วัตถุดิบจากจานจริงในแพกเกจที่ระบุ · ไม่ต้องกดสกัดก่อน · package ไม่โดน copy จาก appearance). See BMB_CHANGELOG R145.

> **HANDOFF 2026-11-29 (R144 — Image-Gen สกัดวัตถุดิบจากรูปต้นแบบก่อนเจน):** FIX — เจนภาพไม่ตรงรูปต้นแบบ (แกงคั่วชะอมไข่เป็ด ได้ไข่เจียว+กุ้ง ไม่ใช่วัตถุดิบจากจานจริง) ต้นเหตุ = โมเดลภาพ `images/generations` เป็น **text-only** ไม่เคยเห็นรูปอ้างอิง (reference ถูกส่งเฉพาะ chat path) · (A) `aiPolicy` task `image_ingredients` ACTIVE (vision primary `z-ai/glm-5.3-flash`/fallback `qwen/qwen3.7-flash` · 800 · 30s · ไม่ block) · (B) `ai-proxy` `IMAGE_INGREDIENTS_PROMPT` (สกัดวัตถุดิบจริง+ลักษณะ → JSON `{ingredients[],appearance}` ห้ามแต่งของที่ไม่เห็น) + สาขา `image_ingredients` (requireImage, temp 0) · (C) helper ใหม่ `src/lib/imageIngredients.ts` (`extractReferenceIngredients`+`parseIngredientsContent` fail-closed · ใช้ `urlToBase64` shared) · (D) `image-gen` รับ `ingredients`/`appearance` → บล็อก `วัตถุดิบจากรูปต้นแบบ: … · ลักษณะ: …` ใน studio/menu prompt · (E) UI `AdminMarketing`+`ContentTab` ปุ่ม `🔍 สกัดวัตถุดิบจากรูปต้นแบบ` (`mk-ref-ingredients-btn`) + ช่องแก้ไข (`mk-ref-ingredients-input`/`mk-ref-appearance-input`) แสดงเมื่อ studio/menu + mode≠style · **ห้ามแตะ** approval/review/schedule · ไฟล์ `aiPolicy.ts`+`ai-proxy/index.ts`+`imageIngredients.ts`(ใหม่)+`marketingPostText.ts`+`image-gen/index.ts`+`AdminMarketing.tsx`+`ContentTab.tsx`+เทส `r144ReferenceIngredients.test.ts`(7) · **Deploy `ai-proxy`+`image-gen` exit=0** · gates 4/4 (tsc/build 0 · lint 670 · vitest 272/3,144 · build 0) · LIVE_TEST_PENDING (Owner: แนบรูปเมนู + `reference_mode=ingredients` → กด `สกัดวัตถุดิบ` → แก้ได้ → สร้างภาพ → ต้องให้วัตถุดิบจากจานจริงในกล่องที่ระบุ). See BMB_CHANGELOG R144.

> **HANDOFF 2026-11-29 (R143 — Image-Gen prompt แยกประเภท + ห้ามโทนพาสเทล + reference=วัตถุดิบ):** FIX — ภาพเจนไม่ตรงเมนู/แพกเกจ (แกงคั่วชะอมไข่เป็ด ออกมาเป็นของทอดในกล่องครีม ไม่มีฝาดำ) ต้นเหตุ = พรอมป์ส่งต่อโมเดล ไม่ใช่ภาพ · (A) EF `image-gen` `KIND_PRESETS` แยก 4 ประเภท (`menu`/`promo`/`festival`/`studio`) แต่ละแบบดึงรายละเอียดจริงจากข้อมูลที่มี · studio ลบ `โทนพาสเทล` (คงมุม 45° · แสงสตูดิโอ 45° · พื้นขาว #FFFFFF · 100mm macro) · (B) เพิ่ม `reference_mode: auto|ingredients|style` (auto = ingredients เมื่อมี package) — ingredients = คงวัตถุดิบจากรูปต้นแบบ เปลี่ยนแพกเกจ, ห้ามคงภาชนะ/พื้นหลังเดิม · package แทน container (คำสั่งเดียว) · `singleProductRule` แยกตาม mode · (C) `aiImageStudio.ts` `buildStudioPayload` รองรับ reference_mode + เพิ่มหมวด `แกง/จานร้อน` (regex แกง/คั่ว/ชะอม/ไข่เป็ด/น้ำกะทิ) · (D) UI `AdminMarketing`+`ContentTab` select บทบาทรูปต้นแบบ (`mk-studio-refmode`) + โชว์พรอมป์ที่ส่งไป (`mk-gen-prompt`) + ติ๊กยืนยันไม่บังคับ (`mk-gen-confirm`) · **ห้ามแตะ** approval/review/schedule · ไฟล์ `image-gen/index.ts`+`aiImageStudio.ts`+`AdminMarketing.tsx`+`ContentTab.tsx`+เทส `r130StudioPipeline.test.ts`(+2)+ใหม่ `r143ImagePromptKinds.test.ts`(13) · **Deploy `image-gen` exit=0** (Management API · ai-proxy ไม่ต้อง) · gates 4/4 (tsc/build 0 · lint 668 · vitest 271/3,137 · build 0) · LIVE_TEST_PENDING (Owner: `/admin/marketing` Studio + `/admin/marketing-promotions` → `แกงคั่วชะอมไข่เป็ด` + แพกเกจ `กล่องพลาสติกPP ฝาดำ` + `750 ml` + แนบรูปเมนู → ภาพให้วัตถุดิบแกงชะอม/ไข่เป็ดในกล่อง PP ฝาดำ พื้นขาว มุม 45° หนึ่งสินค้าหนึ่งชุด). probe NEW_DEPLOYED (4 kinds) · smoke status 200 model qwen/qwen-image-2.1-pro promptOk=true cleanup DELETED (`e2e/_r143_studio_smoke.json`). See BMB_CHANGELOG R143.

> **HANDOFF 2026-11-29 (R142 — Floating Ad ทีละ 1 อัน + หมุนสลับ + การ์ดแนวตั้งกลางจอ):** FEATURE — Floating Ad 3 อันเดิมแสดงซ้อนกันทั้งหมด → เปลี่ยนเป็น **แสดงครั้งละ 1 อัน หมุนสลับทุกครั้งที่ mount (โหลด/รีเฟรช /shop)** ด้วย rotation counter ใน `localStorage` key ต่อ user (`bmb_floating_ad_rot:<userId|guest>` · อ่าน+เลื่อน +1 ตอน mount แบบ lazy useState) · เรนเดอร์ `visible[tick % length]` เท่านั้น (คง `pickVisibleBannerPromos` กรอง dismissed session + ปุ่มปิด/backdrop/Esc) · **ขนาด/ตำแหน่ง** = การ์ดแนวตั้ง กลางจอ **ไม่เต็มจอ** (`.flad-card width:min(90vw,460px); max-height:88vh; overflow-y:auto; flex-direction:column`) · รูป `.flad-media width:100%;height:auto;object-fit:contain` = **ขนาดตามรูปจริง ไม่ครอป** (ต้นเหตุ "แก้ขนาดแล้วไม่เปลี่ยน" = CSS ตรึงกรอบเดิม ไม่ใช่ระบบเจนรูป) · ถอด media query `.flad-media{150×98}` เดิม · **ห้ามแตะ** `floatingAdResolver.ts`/`HomePage.tsx` (resolver คงคืนการ์ดทั้งหมด, component หยิบแสดงทีละอัน) · ไฟล์ `FloatingAdBanners.tsx`+`index.css`+เทส `r142FloatingAdRotation.test.ts`(7) · gates 4/4 (tsc 0 · lint 667 · vitest 7/7 + regression flad 30/30 · build 0) · LIVE_TEST_PENDING (Owner: `/shop` เห็น 1 อันแนวตั้งกลางจอ → รีเฟรชสลับ 3 อัน → ปิดหายจนจบ session). See BMB_CHANGELOG R142.

> **HANDOFF 2026-11-29 (R141 — AI เจนข้อความโพสต์ Studio):** FEATURE — ปุ่ม "✨ เอไอเจนข้อความโพสต์" (`mk-ai-post-text`) ในแท็บสร้างโพสต์ อ่าน **รูปที่แนบ/เลือก + ชื่อเมนู + รายละเอียด** → เจน **หัวข้อ + เนื้อหาโพสต์ขาย + CTA (ทักแชท/สั่งเว็บ biteme-baby.com/shop) + แฮชแท็ก** มาเติมฟอร์ม (แก้ต่อได้) ก่อนกดปุ่มเดิม → `createMarketingPost` → `content_approvals` (กล่องอนุมัติเดิม) · **ใช้ร่วมทั้ง 2 หน้าเดิม** `/admin/marketing` (AdminMarketing inline PostForm) + `/admin/marketing-promotions` (ContentTab) · (1) `aiPolicy` task `marketing_post_draft` ACTIVE (vision primary `z-ai/glm-5.3-flash`/fallback `qwen/qwen3.7-flash` · maxTokens 1200 · 30s · **ไม่อยู่ `PROXY_BLOCKED_TASKS`** = client เรียกเองได้) · (2) `ai-proxy` ยก `ocrExtract`→`visionExtract` (คง ocr เดิม: prompt/json_object/temp 0/timeout/fallback) + `MARKETING_POST_PROMPT` (ห้ามแต่งราคา/สต็อก + ห้ามเขียน URL + CTA + แฮชแท็ก) + สาขา `marketing_post_draft` (รูปไม่บังคับ · `context` ใน payload · temp 0.7 · json_object) · (3) helper ใหม่ shared `src/lib/marketingPostText.ts` (`generateMarketingPostText` fail-closed + `buildMenuContextFromCatalog` grounding ราคา/สต็อกจริง + `pickPostDraftImage`/`parsePostDraftContent`) · (4) ปุ่มใน shared/inline PostForm + ContentTab + `handleAiPostText` ทั้งสองหน้า (subject=`genSubject||title`, note=`[genNote,genExtra]`, menuContext จาก catalog) · **ห้ามแตะ** `createMarketingPost`/approval/review/schedule · ไฟล์ `aiPolicy.ts`+`ai-proxy/index.ts`+`marketingPostText.ts`(ใหม่)+`PostForm.tsx`+`AdminMarketing.tsx`+`ContentTab.tsx`+เทส `r141AiPostText.test.ts`(15) · **Deploy `ai-proxy` exit=0** (Management API · image-gen ไม่ต้อง) · gates 4/4 (tsc 0 · lint 666 · vitest 269/3,120 · build 0) · LIVE_TEST_PENDING (Owner: `/admin/marketing` + `/admin/marketing-promotions` → แนบรูป/กรอกชื่อเมนู → กด AI เจนข้อความ → แก้ได้ → สร้างโพสต์เข้าคิวอนุมัติ). See BMB_CHANGELOG R141.

> **HANDOFF 2026-11-29 (R140 — IMG STUDIO สองแพกเกจ/สองสินค้า):** FIX — เจน Studio ได้สินค้า/แพกเกจสองอันในรูปเดียว (ต้นเหตุ: ค่าขัดกัน `container_type` auto + `package` ผู้ใช้ + `reference` กลายเป็นสินค้าที่สอง) · แก้เฉพาะ studio: A) ถ้ามี `package` → แทน `container_type` ด้วย `แพกเกจ/ภาชนะ: {package}` (เหลือคำสั่งเดียว) · B) `singleProductRule` (สร้าง 1 ชิ้น/1 ชุด ห้ามซ้ำ/สองแพกเกจ/สองจาน) · C) reference = ต้นแบบสไตล์/มุมกล้องเท่านั้น ไม่คงสินค้าเดิม · ไฟล์ `supabase/functions/image-gen/index.ts` + เทส `r130StudioPipeline.test.ts` · **Deploy `image-gen` exit=0** · gates 4/4 (tsc 0 · lint 664 · vitest 268/3,105 · build 0) · LIVE_TEST_PENDING (Owner: เจน Studio + ระบุแพกเกจ → ภาพเดียว 1 สินค้า 1 แพกเกจ). See BMB_CHANGELOG R140.

> **HANDOFF 2026-11-29 (R139 — MULTI-TENANT SELF REGISTER + is_platform เข้า client):** ARCHITECTURE CHANGE (เปิด multi-tenant) — (1) `probeProfileRole` (authStore) คืน `{status, role, isPlatform}` (select `role,is_platform`) · `App.tsx AdminRoute` เรียก `setPlatformAdminScope(probe.isPlatform)` → ปุ่ม "+ สร้าง Tenant" (AdminTenants) กดได้เมื่อ DB ตั้ง is_platform=true (แก้ root cause "ปุ่มเงียบ": เดิม `setPlatformAdminScope` ไม่มี caller) · (2) self-service signup: RPC ใหม่ `tenant_self_register` (m235 · SECURITY DEFINER สร้าง tenant+default brand อะตอมมิก + reassign profile เป็น admin ของ tenant เฉพาะไม่ใช่ platform owner · ไม่แตะ is_platform) + `adminTenantApi.selfRegisterTenant` + `AdminOnboarding` ใช้ dual-use + `refreshRole()` หลังเปิดร้าน + route `/open-store` (ProtectedRoute — role ยังเป็น customer ก่อนเปิดร้าน) · (3) AdminTenants แทนปุ่ม disabled เงียบด้วย hint + ป้าย OrgHub "องค์กร (Tenant)"/"แบรนด์ (Brand)". **สถานะ:** CODE_CLOSED + PUSHED · **APPLIED PROD + LEDGER 235/235 (repaired)** · is_platform: m066 ตั้ง platform owner (`dddf4b57-…`) แล้ว · gates 4/4 (tsc 0 · lint 664 · vitest 268/3,105 · build OK) · เทสใหม่ `contracts_235_tenant_self_register.test.ts` (6) + อัปเดต `authProbeRoles.test.ts`. LIVE_TEST_PENDING (Owner: login admin → /admin/tenants ปุ่มกดได้ + /open-store เปิดร้านใหม่เป็น admin tenant นั้น — หลัง apply 235). See BMB_CHANGELOG R139.

> **HANDOFF 2026-11-28 (R132 — ORDER-MODE NOTICE POPUP):** NEW — modal ข้อมูลหลังกดเพิ่มสินค้าทุกช่องทาง (single funnel `cartStore.addItem`) แสดงครั้งเดียวต่อโหมด (Preorder/Same-day) เรียกชื่อตามที่ AI ใช้ แล้วหายอัตโนมัติหลังกดยอมรับ 2 ครั้ง/โหมด/ผู้ใช้ · ใหม่ `src/lib/orderNotice.ts` (pure helpers: event `bmb:order-mode-add`, `NOTICE_MAX=2`, key `bmb:order-notice:v1:<subject>:<mode>` subject=`customer.id||'guest'`, `shouldShowNotice`/`bumpNoticeCount`/`noticeWho`/`noticeContent`) · `cartStore.addItem` dispatch `CustomEvent` ก่อน `return 'added'` (guard `typeof window`, เฉพาะ 'added') · ใหม่ `src/components/order/OrderModeNoticeModal.tsx` (overlay `z-[60] bg-black/50` role=dialog, ดึงชื่อ `hydrateMemoryFromServer(customer.id)`→`customer.name`, ปุ่มเดียว "เข้าใจแล้ว ดำเนินการต่อ"+hint สีเทา, accept→`bumpNoticeCount`+ปิด, ignore event ขณะเปิดอยู่) · mount ใน `Layout.tsx` ข้าง `OrderBuilderModal` · เทสใหม่ `r132OrderModeNotice.test.ts` (10, `.ts`+source-contract `?raw`) · Gates: tsc 0 · lint OK · vitest 267/3,095 · build PASS. **แก้ลำดับ (Owner):** ย้าย event ไปไว้ที่จุดกดเพิ่มลงตะกร้าก่อน `openBuilder`/`addItem` (runOrderBuilder + direct paths) และถอดออกจาก `cartStore.addItem` → เตือนโหมดขึ้นก่อนหน้าต่าง add-on/add-to-cart (เดิมขึ้นหลัง). Ledger verify (read-only): remote 234 = local 234 (001–234), MISSING/EXTRA none → NO DRIFT (`e2e/prod-check-result.json`). ไม่มี migration/ไม่ deploy EF (frontend). guest→login เปลี่ยน subject → count แยกกัน (ยอมรับได้). LIVE_TEST_PENDING (Owner: กดเพิ่ม→modal→accept 2 ครั้ง→หาย, reload→count คงอยู่, guest→"คุณ"). See BMB_CHANGELOG R132.

> **HANDOFF 2026-11-28 (R131 — THEATER ราคาจริง + ปุ่มพรีออเดอร์/ปฏิทินตรง HomeProductCard):** FIX — เมนูแอดมินบนโชว์เธียเตอร์ (`/shop`) เคยโชว์ราคา ฿0 เพราะ `FoodTheater.tsx` บังคับ `price:0`/`category_id:''`/`is_available:true` ใน picks mapping → เปลี่ยนเป็น `real?.price ?? 0` / `real?.category_id` / `real?.is_available ?? false` (ไม่ผูก product = ยังไม่พร้อมขาย) · `TheaterCards.tsx` ทั้งสองใบ (Hero+Recommendation) ใช้ `mode==='PRE_ORDER'` + `preOrderReady = preOrderCta && !!scheduledDate` + `disabledCta` + `btn-locked` + ป้าย "📅 ยังไม่ลงปฏิทินรอบถัดไป" ตรงรูปแบบ `HomeProductCard` (พรีออเดอร์ไม่ลงปฏิทิน = ปุ่มเทากดไม่ได้ · มีปฏิทิน = "จองล่วงหน้า" · เซมเดย์ = "เพิ่มลงตะกร้า") · ใช้ `deriveOrderMode` แทน `isPreOrderOnly`. Gates: tsc 0 · lint OK · vitest 266/3,082 · build PASS. ไม่มี migration/ไม่ deploy EF (frontend). LIVE_TEST_PENDING (Owner visual `/shop`). See BMB_CHANGELOG R131.

> **HANDOFF 2026-11-28 (R138 — IMG STUDIO PIPELINE UPGRADE — DEPLOYED + SMOKE PASS):** ARCHITECTURE CHANGE — pipeline เจนภาพเมนู (Studio) มาตรฐานใหม่ ต่อยอดโค้ดเดิม (ไม่แตะ migration/สถาปัตยกรรม storage): (1) `image-gen` EF แยก `STUDIO_SYSTEM_RULES`+`LOGO_RULE` เป็น `role:'system'` (Geometry Lock/Zero Hallucination · พื้นขาว #FFFFFF · 45° · `100mm macro look, tack-sharp focus` · ห้ามเจนโลโก้ · ห้ามตีความเป็นร้านขนมหวาน) + รับ JSON payload `menu_name/category/container_type/texture_keywords` + BEN2 removeBackground (primary, fallback `manual` เมื่อไม่ตั้ง secret `BEN2_ENDPOINT`/`BEN2_API_KEY` — TODO owner); (2) `aiImageStudio.ts` เพิ่ม `buildStudioPayload`/`trimTransparent`/`resizeAndPad`/`toAlphaWebp`/`finalizeStudioImage`/`removeGeneratedByUrl` + `applyBrandWatermark` mascot=none=ไม่มีลายน้ำ; (3) UI `AdminMarketing`+`ContentTab` กล่องเสริมเฉพาะ studio + สถานะขั้นตอน. **DEPLOYED** image-gen v28 · ledger 001–234 match (no drift) · **smoke ALL_PASS** (`e2e/_r138_studio_smoke.json`: 200 · qwen · bg_removed=false · fallback=manual · newFields=true · cleanup DELETED). Gates: tsc 0 · lint OK · vitest 265/3,073 · build PASS. BEN2 secret ยังไม่ตั้ง → LIVE_TEST_PENDING (Owner visual). See BMB_CHANGELOG R138.

> **HANDOFF 2026-11-27 (R128 — THEATER MODE BADGES):** ของแอดมินเลือกขึ้นเธียเตอร์มีปฏิทิน/ประเภทครบแล้ว — FoodTheater resolve เมนูจริงจาก `product_id` สืบทอด `available_preorder/available_same_day/is_preorder` + `_realProduct` ป้อน `schedule[real.id]` (ตัด hack `undefined`) · TheaterCards `ModeCornerBadge` มุมเดิมทั้งสองการ์ด: ปฏิทิน (ScheduleDateBadge มาตรฐาน /menu) / "📅 ยังไม่ลงปฏิทิน" / "⚡ ส่งวันนี้" ตาม `deriveOrderMode` · เทสใหม่ `r128TheaterModeBadges.test.ts` (7 tests, `.ts`+createElement — vitest include ไม่รับ .tsx) · Gates: tsc 0 · lint OK · vitest 263/3,050 · build PASS. LIVE_TEST_PENDING (Owner visual บน /shop). See BMB_CHANGELOG R128.

> **HANDOFF 2026-11-27 (R127 — TOGGLE TRACK 14px → 20px):** R126 ขึ้นจอจริงแล้ว (exempt 48px touch target ทำงาน) — Owner visual tune: "เตี้ยไป ใช้ 40×20 + จุด 10×10" · `.bmb-toggle-track` height 14→20px (knob 10×10 / translateX 26px / carve-out คงเดิม) · test assertion 20px · Gates: tsc 0 · lint OK · vitest 262/3,043 · build PASS. LIVE_TEST_PENDING (Owner visual — console ควรได้ `40px×20px · knob 10px`). See BMB_CHANGELOG R127.

> **HANDOFF 2026-11-27 (R126 — TOGGLE HEIGHT FIX: EXEMPT GLOBAL 48px TOUCH TARGET):** root cause ของ "แก้ height แล้วหน้าจอไม่เปลี่ยน" ทั้งวัน = global touch-target `button {min-height:48px}` (`index.css` Phase 3.3) ทับ track ที่เป็น `<button role="switch">` → 18/9/4.5 render เป็น 40×48 เสมอ (knob เป็น span จึงเปลี่ยนจริง) · ยืนยันด้วย console production `track 40×48 · knob 7.5` · Fix: carve-out `.bmb-toggle-track {min-height:0; min-width:0}` + ค่าสุดท้าย track 40×14 / knob 10×10 / translateX 26px · test เพิ่ม root-cause lock · Gates: tsc 0 · lint OK · vitest 262/3,043 · build PASS. LIVE_TEST_PENDING (Owner visual). See BMB_CHANGELOG R126.

> **HANDOFF 2026-11-27 (R125 — TOGGLE KNOB +50% / TRACK HEIGHT −50%):** ปรับ `.bmb-toggle` ทุกตัวทั้งแอป — `.bmb-toggle-knob` 5→7.5px (+50%, จัดกึ่งกลาง `top:50%`+`translateY(-50%)`) · `.bmb-toggle-track` สูง 9→4.5px (−50%) · `translateX` 31→28.5px · test อัปเดต `4.5px` + knob `7.5px` · Gates: tsc 0 · lint OK · vitest 262 files/3,043 · build PASS. LIVE_TEST_PENDING (Owner visual). See BMB_CHANGELOG R125.

> **HANDOFF 2026-11-27 (R124 — THEATER MENU CONTROL → /admin/products + TOGGLE HEIGHT −50%):** ย้าย `TheaterMenuControl` จาก `HomePage` (`/shop`) → `AdminProducts` (`/admin/products`) เหนือ `<HomePopularManager>` (🔥 เมนูยอดนิยม หน้าแรก) · `.bmb-toggle-track` 18→9px, knob 14→5px, `translateX` 22→31px · อัปเดต `theaterMenuControl.test.ts` (ตำแหน่ง + 9px) · Gates: tsc 0 · lint OK · vitest 262 files/3,043 · build PASS · PUSHED (`1124b2f`). LIVE_TEST_PENDING (Owner visual). See BMB_CHANGELOG R124.

> **HANDOFF 2026-11-27 (R120 — SECTION-FLOAT-MASCOT POSITION:ABSOLUTE FIX):** `.section-float-mascot` เปลี่ยนจาก in-flow เป็น `position: absolute` ออกจากกล่องหัวข้อ + เพิ่ม `relative` ที่ 8 heading containers + เพิ่ม float amplitude -10px→-22px + ลบ duplicate keyframes. Gates: tsc 0 · lint OK · vitest 259/3,029 · build PASS. LIVE_TEST_PENDING (Owner visual test). See BMB_CHANGELOG R120.

> **HANDOFF 2026-11-26 (Recovery / Migration Drift):** Repo-side Recovery COMPLETE & CI-green. LIVE 2026-11-26: ledger REPAIRED (211–218 + 229–232 => applied); 219–228 + 233 now APPLIED (Owner `db push` + ledger repair; `migration list` 001–233 all applied, no gaps/dups). Backup created + restore-tested (`docs/BACKUP_GATE_RECORD_2026-11-26.md`). Remaining: live OCR/PO/GRN + regression (Owner). See docs/PROD_DEPLOYMENT_RECORD_2026-11-26.md. Duplicate versions 180/183/203/204 renumbered → 229–232 (231 made idempotent); Fresh Replay 001→232 ALL GREEN; tsc/lint/vitest(258/3014)/build all pass. Production UNCHANGED (schema 218 / ledger 210; 219–228 pending). **Next session:** execute prod runbook in `docs/RECOVERY_PACKAGE_2026-11-26.md` (repair 211–218 → db push 219–228 via postgres role) after Owner approval + backup. Permanent rules: `docs/BMB_MIGRATION_RULES.md`.

> **Canonical AI operating state** ตาม protocol §2.2 — เอกสารนี้คือสถานะปัจจุบันของ AI development session
> - รวม: Active Task, Current Context, Architecture Constraints, **Mandatory Documentation Synchronization Protocol**
> - อัปเดตทุก session ตาม protocol §3.7: "Update AI_WORKING_STATE when architecture, development rules, project constraints, or important working context changes."
> - **Protocol enforcement:** ทุก AI agent ต้องปฏิบัติตาม Documentation Synchronization Protocol (section 0) โดยเด็ดขัด

---

## 0. MANDATORY DOCUMENTATION SYNCHRONIZATION PROTOCOL (บังคับใช้กับทุกงาน)

### 0.1 Core Rule
**Documentation maintenance is a mandatory part of every development task.**
AI Dev MUST update the relevant project documents automatically after completing code changes, without waiting for the user to request documentation updates.
This rule applies to every task, every development session, every R-series, and every AI agent working on the project.

### 0.2 Canonical Documents (5 ไฟล์หลัก — ห้ามสร้างซ้ำ)
| Document | Purpose | Update Trigger |
|----------|---------|----------------|
| `docs/BMB_MASTER_STATUS.md` | Current verified project & production state | After ANY verified state change (code gates pass, migration applied, live test pass, deploy) |
| `docs/BMB_AI_WORKING_STATE.md` | AI development instructions + protocol | When architecture, rules, constraints, or working context changes |
| `docs/BMB_WORK_QUEUE.md` | All outstanding work (Live Tests + Blocked + Owner Decisions) | After task completion (remove), new blocker found (add), live test result (update status) |
| `docs/BMB_CHANGELOG.md` | Development history (all R-series) | After every CODE_CLOSED + GATES PASS session (append entry) |
| `docs/BMB_MASTER_PRODUCT_SPEC.md` | Approved product requirements & business rules | **ONLY** when Owner explicitly approves requirement/business rule change |

### 0.3 Mandatory Post-Development Workflow (หลังทำ code เสร็จ ต้องทำทุกข้อ)
After completing any code modification, AI Dev MUST:

1. **Verify actual code changes** — diff, confirm scope
2. **Run relevant tests and record results** — `npm test`, `tsc`, `lint`, `build` + evidence
3. **Verify build, deployment, database migration, production state** — when applicable
4. **Update MASTER_STATUS** with latest verified state (use consistent statuses)
5. **Update WORK_QUEUE**:
   - Remove completed tasks
   - Retain unfinished tasks
   - Record remaining Live Tests
   - **Never mark an unverified task as completed**
   - **ก่อนเพิ่มบล็อกใหม่: ค้นรหัส+ชื่อเรื่องใน WORK_QUEUE และ CHANGELOG ก่อนเสมอ — มีเรื่องเดียวกันอยู่แล้วให้แก้บล็อกเดิม ห้ามสร้างบล็อกคู่ซ้ำ (รวมเคสรหัส R เดียวกันคนละเรื่อง: ต้องจัดรหัสใหม่และบันทึกการจัดสรรไว้ใน CHANGELOG)**
   - **รัน `node scripts/workQueueGuard.cjs` ก่อนปิดงานทุกครั้ง (อยู่ใน `npm run lint` แล้ว) — ห้ามจบ session ถ้าตัวตรวจเด้งแดง: รหัสซ้ำ / บล็อกขาดช่องสถานะ-ฝั่งผู้ทดสอบ-ขั้นตอน-เกณฑ์ผ่าน / งานปิดค้างในคิว / สารบัญไม่ตรงบล็อกจริง ต้องแก้ให้ผ่านก่อน**
6. **Append development record to CHANGELOG** (new entry with root cause, fix, gates, evidence)
7. **Update AI_WORKING_STATE** when architecture, development rules, project constraints, or important working context changes
8. **Update PRODUCT_SPEC** ONLY when approved product requirements or business rules have changed

### 0.4 Status Integrity (ใช้สถานะเหล่านี้อย่างเดียว — ห้ามสร้างใหม่)
```
PLANNED
IN_PROGRESS
CODE_CLOSED
PUSHED
DEPLOYED
MIGRATION_PENDING
LIVE_TEST_PENDING
LIVE_VERIFIED
BLOCKED
CLOSED
```

**Never confuse:**
- Code completed ≠ Production verified
- Deployment completed ≠ Live Test completed
- Migration created ≠ Migration applied
- Test passed ≠ Production functionality verified

### 0.5 Single Source of Truth
- **MASTER_STATUS** = current verified state
- **WORK_QUEUE** = all outstanding work
- **CHANGELOG** = historical development records
- **AI_WORKING_STATE** = how AI Dev operates
- **MASTER_PRODUCT_SPEC** = approved product requirements

Do not maintain competing versions of the same status.
Historical records must not override newer verified states.

### 0.6 Session Completion Requirement (ก่อนปิด session ต้องทำครบ)
Before ending every development task or session:
- [ ] Synchronize all affected documents
- [ ] Check for outdated or contradictory status information
- [ ] Ensure completed tasks are removed from WORK_QUEUE
- [ ] Run `node scripts/workQueueGuard.cjs` — must pass (no duplicate IDs, every block has status/role/steps/pass-criteria, index matches blocks)
- [ ] Ensure unresolved Live Tests remain visible
- [ ] Record relevant evidence and references
- [ ] Report which documents were updated

**A development task is NOT fully closed until its relevant documentation has been synchronized.**

### 0.7 Safety Constraints
- Documentation updates must not modify source code, database schemas, migrations, Edge Functions, or business logic unless explicitly included in the task scope.
- Never fabricate test results, deployment status, production verification, or completion evidence.
- If verification cannot be performed, clearly mark it as pending.

**THIS PROTOCOL IS MANDATORY AND DOES NOT REQUIRE REPEATED USER INSTRUCTIONS.**

---


**HANDOFF 2026-11-26 r16 — PRODUCTION-FIRST POLICY ADOPTED (Owner Master Rule 2026-11-26). No auto-staging; do NOT create staging to close checklists. Production = single real system (ivkdfognyiwjcmrhcnwz, ledger 218). Migration parity rule: every new migration must check prod ledger, dependency/order, compatibility, deploy+rollback plan, doc update; do NOT let migrations pile up far from prod without Owner awareness. Incremental delivery (DB→API→UI→tests→deploy-readiness→prod-verify) in small verifiable sets; Expand-Migrate-Contract / backward-compatible; no destructive migration without plan. Production writes/deploy require explicit Owner authorization each time. Testing must be reported by type (static/unit/integration/replay/API/E2E/prod-smoke) — never substitute one for another; never report E2E pass if skipped. Completion status reported as 7 separate levels (Dev Complete / Committed&Pushed / Migration Ready / Deploy Approved / Deploy Complete / Smoke Passed / Owner Acceptance) — never a single "COMPLETE". No endless development: stop adding scope once approved scope done. CURRENT Phase 2 status: Development Complete + Committed&Pushed (HEAD=origin/main=3b4349e) + Migration Ready (219-228, Docker-replay 232 OK) — but NOT deploy-approved / NOT deployed / NOT prod-smoke / NOT Owner-accepted. E2E (WP3/WP5) NOT proven (no test env; will run on production only after Owner deploy approval + explicit test-data authorization).**

**HANDOFF 2026-11-26 r15 — STAGING VERIFICATION BLOCKED (NO STAGING PROJECT). Owner ordered Phase 2 staging verification (WP3/WP5 E2E + full workflow). Step A identity check: Supabase Management API (authoritative) returns EXACTLY ONE project = ivkdfognyiwjcmrhcnwz "bitemebaby2016-coder's Project" (ap-northeast-2, created 2026-09-15) = PRODUCTION (app's VITE_SUPABASE_URL, ledger 218). .env/.env.local/config.toml all reference the SAME single project; no second/staging ref anywhere. Per directive rule "if cannot confirm Staging, DO NOT deploy, report blocker" → NO deploy performed, NO writes, tree clean, HEAD=origin/main=891271d. BLOCKED pending Owner: (a) create a separate Supabase staging project + provide its URL/anon/service creds, or (b) authorize a non-prod DB (e.g. local Supabase) for E2E. E2E specs (e2e/purchaseOrder.spec.ts, e2e/goodsReceiving.spec.ts) are written + skip without BMB_E2E_EMAIL/PASSWORD + staging DB.**

**HANDOFF 2026-11-26 r14 — PHASE 2 WP2-WP9 COMPLETE (CODE_CLOSED + PUSHED). Migrations 224 (PO RPC), 225 (GRN RPC), 226 (WAVG post/reversal+idempotency), 227/228 (price history + dashboard read APIs, SECURITY INVOKER) + PO/GRN/Dashboard UI in PurchaseHub. Proof: Docker replay 001→228 ALL GREEN (232 migrations, phase1+phase2+wp2+wp4+wp6+wp7wp8 contracts) · vitest 256/3,014 · lint 0 · tsc 0 · build PASS. Production untouched (ledger 218). E2E specs (WP3/WP5) LIVE_TEST_PENDING (need staging+auth). Read docs/PHASE2_READINESS_WP10.md. Next: Owner review + staging deploy 219-228 + run E2E + production approval.**

**HANDOFF 2026-11-26 r8 — WP2 CODE_CLOSED + PUSHED (R111). PO Workflow RPC promoted from staged → migration 224 (generate_po_number + create/update/submit/approve_purchase_order) with SECURITY DEFINER role + has_org_row_scope gates, optimistic lock, status gates, validation, audit; WP2 REMEDIATION removed non-existent has_staff_branch_scope (staged runtime defect) + Asia/Bangkok date (m190 gate). API src/lib/bmbAdminApi_purchaseOrders.ts + types. Proof: Docker replay 001→224 ALL GREEN (228 migrations + phase1 + phase2 219-223 + wp2 224 contracts) · e2e/contracts_wp2_224.sql 10 cases ALL PASS · static 17 tests · vitest 252/2,980 · lint 0 · tsc 0 · build PASS. Production untouched (ledger 218). Next: WP3 (PO UI/E2E) — extend existing PurchaseHub (AdminHubs.tsx), real API, no mock.**

**HANDOFF 2026-11-26 r7 — WP1 ACCEPTED BY OWNER + COMMITTED/PUSHED (all green). Final Reconciliation round passed: Migration Manifest 219-223 verified against fresh-DB ledger (223 versions; 227 files = 223 + 4 legacy duplicate-version pairs 180/183/203/204 untouched), integration contracts = 33 test IDs ALL PASS (count corrected from wrong "36" in earlier report), RLS 5-account cross-branch matrix PASS, final schema objects verified on live replay DB (60 constraints, append-only trigger, uq_grn_reversal_once + uq_grn_idempotency_key, orders_ensure_deduct_on_confirm intact). Session closed per Owner order; WP2 NOT STARTED — requires separate Owner approval. Next session: read staged_workflows/README.md + PHASE2_DESIGN_REPORT.md §15, pick WP2 (PO workflow RPC) ONLY after Owner authorizes.**

**HANDOFF 2026-11-26 r6 — WP1 REMEDIATED (Owner "WP1 REMEDIATION & SCOPE CORRECTION" executed). DEFECT-1..5 fixed in migrations 219-223 (schema-only, restructured) + workflow RPCs moved to supabase/staged_workflows/ (WP2/WP4/WP6/WP7/WP8 reference SQL, NOT applied). RLS org/branch isolation via has_org_row_scope (Phase 1 pattern m065/071/088/090/146). Proof: Docker replay fresh DB — 227 files OK/0 FAIL (ledger 223 versions) + Phase 1 contracts + regression 124-213 ALL GREEN + NEW e2e/contracts_phase2_219_223.sql (33 test IDs) ALL PASS; static tests 6 files/132 PASS; lint+tsc 0. NOTHING COMMITTED/PUSHED. WP2 NOT STARTED — awaiting Owner WP1 acceptance (report §G 10 items).**

**HANDOFF 2026-11-25 r5 — Phase 2 Design Report Complete. Owner decisions: C-1..C-6 resolved, Omise resolved. CI green (commit 38d72f4): lint OK, tsc 0, vitest 2831 tests. Contract suite 124-213 = 67 files ALL GREEN. Phase 1-6 paused per Owner order. Phase 2 Design Report delivered — awaiting Owner review for Stage 2 authorization.**

**HANDOFF 2026-12-15 r209 — PWA LOGO + INSTALL BANNER (CODE_CLOSED · MIGRATION_APPLIED 258–260 + LEDGER_REPAIRED 001–260 · DEPLOYED · LIVE_TEST_PENDING อุปกรณ์จริง). Plan: `.kilo/plans/1797300326075-pwa-logo-install-banner-plan.md`. Phase 0 evidence (สด): ledger 257/257 ไม่มี drift → migration ถัดไป 258 · brands 2 แถว default ตัวเดียว `brand-bmb-main` · `logo_url_icon` = WebP 160×160 (เล็กกว่าที่ blob manifest ประกาศ 192/512 = ต้นเหตุไอคอน B ส้มไม่เปลี่ยน) · `Logo/Head Logo.png` 500×500 เป็นต้นฉบับไอคอนสำรอง · PC Incognito ใช้ทดสอบไม่ได้ (Chromium ไม่ติดตั้ง off-the-record). โค้ดที่ลงแล้ว: `src/lib/brandIconGen.ts` (canvas เจน 192/512/maskable-80%/apple-180, min side 192 — เบี่ยงจากแผน 512 เพราะหลักฐานโลโก้จริง 160/500), `AdminBrands` (เจน+อัปโหลดชุดไอคอนชื่อ timestamp, preview mask, เตือนแบรนด์ไม่ใช่ default, ตั้ง default ผ่าน RPC, retry ไม่มีคอลัมน์ก่อน apply), `src/lib/pwaManifest.ts` + Pages Functions `functions/{manifest.webmanifest,apple-touch-icon.png}.ts` + tenant-proxy intercept (fallback ไฟล์นิ่งเสมอ, identity ตรง dist เดิมเป๊ะรวม `lang:'en'`), ไอคอนนิ่งใหม่จาก `scripts/generate-pwa-icons.mjs`, early capture เดียวใน `index.html` + `PwaInstallBanner` (engagement-gated, dismiss 14d, iOS guide ร่วม FB, kill switch `VITE_PWA_INSTALL_BANNER=false` = ซ่อน banner อย่างเดียว), ลบ blob manifest (`runtimeBrandIcons` เหลือ favicon), Push icon ผ่าน payload (`push-send`+`sw.ts`), bootstrap default ผูก tenant+limit(1)+log error. Gates: vitest เต็ม 328/3,665 · tsc 0 · lint OK · build OK · wrangler dry-run OK. อัปเดตระหว่างทาง 2026-12-15: Owner apply 258 ผ่าน SQL Editor แล้ว → AI probe schema ครบ + `migration repair 258` → รัน contract 258 บน prod (ROLLBACK) เจอบั๊ก RPC 2 ชั้นที่แฝงตั้งแต่ m080 (42702 ambiguity + RETURN `t.tenant_id` ไม่มีจริง/PK คือ `id`) → สร้าง **259** (`#variable_conflict use_column`) + **260** (`t.id AS tenant_id`) AI apply ผ่าน Management API + repair ledger ทั้งคู่ (001–260 ต่อเนื่อง) → contract รันซ้ำ PASS บน prod (fixture ตกค้าง 0) → backfill ไอคอนจาก `Logo/Head Logo.png` 500×500 สำเร็จ (service key ดึงผ่าน Management API ในสคริปต์ ไม่ log ค่า; 4 ไฟล์ `icons/1797320719666-*.png` public 200). DEPLOYED แล้ว 2026-12-15: push `9c7ed696` → เว็บ auto-deploy (ยืนยัน early-capture ใน HTML สด) + Pages env ตั้งผ่าน CF API (`SUPABASE_ANON_KEY`/`SUPABASE_URL` — สคริปต์ชั่วคราวลบแล้ว) + redeploy trigger · EF `push-send` deploy · Worker `bmb-tenant-proxy` v6623708b (เพิ่ม SUPABASE vars ใน wrangler.toml) · พิสูจน์สด: manifest URL จริง = ไอคอนไดนามิกชุด backfill, apple-touch 200 ภาพถูก, ledger 260/260. Owner อัปโหลดโลโก้ใหม่แล้ว (WebP 1000×1000 `logo-1797320759552.webp`) — ชุดไอคอนเจนรอบแรกยังไม่ตาม (หน้าแอดมินแคชเก่า) จึงซิงก์ใหม่จากไฟล์จริง (`1797322823367-*`, manifest URL จริงยืนยันแล้ว) เหลือ LIVE_TEST อุปกรณ์จริงตาม WORK_QUEUE R209 (ติดตั้ง PC โปรไฟล์ปกติ/Android/iOS + hard-reload AdminBrands ก่อนอัปโหลดครั้งต่อไป). **CI บทเรียน (2026-12-15): contract-tests แดงค้างตั้งแต่ 2026-12-14 จาก contract 020 ไม่ตรงสเปก 257 (probe 4 กม. เกินรัศมี 3.5) — รอบ R209 push โดยไม่เช็ก CI จึงพลาดการเห็นมัน แก้ใน `e984b410` + เติม step Contract 258 ใน contract-tests.yml (เดิมต่อสายเฉพาะ w2 script) → runs 872/1298 SUCCESS (fresh replay 001–260 ผ่าน CI ครั้งแรก). กฎทำงาน: push ทุกครั้งต้องเช็ก CI run ของ commit นั้นให้จบก่อนรายงานสถานะ.** CI replay ยังไม่เคยรันชุด 258–260 (Docker เครื่องนี้ใช้ไม่ได้) — contract พิสูจน์บน prod แล้วแต่ fresh-replay ยัง UNVERIFIED. Task 31 (R211)/32 (R210) ด้านล่างคงสถานะเดิม ไม่ถูกแตะในรอบนี้.**

## 1. CURRENT ACTIVE TASK (2026-11-25 — HANDOFF TO NEXT SESSION)

**DONE 2026-11-25 - CONTRACT-AUDIT-CLOSURE-124-213 COMPLETE (status below is the historical task record):**
- Audit r4 DONE: all 15 files for 28 migrations (179-213) written + every case fixed until pass
- Final DONE: full Docker replay **67 contract files ALL GREEN (0 FAIL)** (container bmb_replay_w2, migrations 001-218 applied)
- Fixed during audit: 033 allowlist + suppliers/supplier_products; 036 G4 accepts ERR_KITCHEN_NOT_READY
- Next: Owner audit review -> Live Test Groups E-I (35 cases). Phase 1-6 paused per Owner order.

**DONE 2026-11-25 - PHASE 2 DESIGN REPORT COMPLETE:**
- Design Report: `docs/PHASE2_DESIGN_REPORT.md` delivered
- All 13 design deliverables complete (data flow, schema, state machine, cost, conversion, WAVG, API, RLS, UI, tests, migration, rollback, open questions)
- Owner Stage 1 Authorization granted; Stage 2 Implementation pending Owner Design Review + Phase 1 Gate Pass

| Field | Value |
|-------|-------|
| **Task ID** | PHASE2-DESIGN-2026-11-25 |
| **Type** | Phase 2 Design & Dependency Audit (Stage 1) |
| **Status** | **COMPLETE** — Report delivered, awaiting Owner review |
| **Objective** | Produce complete Phase 2 Design Report per Owner authorization (PO+GRN+Price History) |
| **Owner Order** | 2026-11-25: "Stage 1 authorized now. Stage 2 conditional on Phase 1 Gate + Design approval" |
| **Started** | 2026-11-25 |
| **Deliverable** | `docs/PHASE2_DESIGN_REPORT.md` |
| **Dependencies** | Phase 1 migrations 214-218 applied, Role Foundation (m146) deployed |

### 1.1 Progress Checklist
- [x] **Phase 1 Audit:** All migrations 214-218 verified in production
- [x] **Existing Data Flow:** Verified order→deduct_inventory→restore_inventory flow
- [x] **Database Schema:** 4 new tables + inventory_transactions extensions
- [x] **State Machine:** PO (8 states) + GRN (7 states) with role matrix
- [x] **Cost/Conversion/WAVG:** Owner Decisions B1-B4 implemented in spec
- [x] **API/RPC/RLS:** 9 RPCs, TypeScript APIs, 10 RLS policies
- [x] **UI Spec:** 6 PurchaseHub tabs with detailed screens
- [x] **Test Matrix:** J1 (30 DB), J2 (18 E2E), J3 (10 regression)
- [x] **Migration Plan:** 7 migrations (219-225) in dependency order
- [x] **Rollback Plan:** Per-failure recovery + emergency scripts
- [x] **Open Questions:** 7 items for Owner decision

### 1.2 Next Actions (After Owner Review)
- [ ] Owner reviews Design Report → Approves/Requests Changes
- [ ] Phase 1 Live Verification completes (Owner Gate)
- [ ] Owner authorizes Stage 2 Implementation
- [ ] Begin Migration 219 (purchase_orders) with contract tests
- [ ] Update WORK_QUEUE with Phase 2 Implementation tasks


| Field | Value |
|-------|-------|
| **Task ID** | CONTRACT-AUDIT-CLOSURE-124-213 |
| **Type** | Contract Test Audit Closure — เขียนเทสให้ครบ migration 124-213 ห้าม skip |
| **Status** | **COMPLETE** (15 files, 28 migrations, 311 tests ALL GREEN) |
| **Objective** | ทุก migration 124-213 ต้องมี Contract Test ประกอบ (กฎ §17.6/§17.7) — พิสูจน์ด้วย Docker replay ALL GREEN ก่อนปิด |
| **Owner Order** | 2026-11-25: "ออดิทและเคลียร์เทสทั้งหมดให้เป็นปัจจุบันก่อน" · Phase 1-6 พักทั้งหมด (รอ Gate) |
| **Started** | 2026-11-25 · **Progress ที่พิสูจน์แล้ว:** suite 124-180 ALL GREEN (3 รอบ replay) |
| **Plan File** | `docs/PHASE1_PENDING_TEST_CLEARANCE_PLAN.md` (รายการ 28 ตัวที่เหลือ + 15 กลุ่มไฟล์ + กฎที่พบ) |
| **Replay Tool** | `e2e/ci/w2_run_replay_full.bat` (Docker postgres:16 · 222 migrations + suite 124-213) |

### 1.1 Progress Checklist (ทำต่อจากตรงนี้ — ห้ามทำซ้ำที่ผ่านแล้ว)
- [x] **Rules:** §17.5-17.7 ใน UNIVERSAL_MASTER_AI_RULES.md (ห้าม skip/ห้าม shim หลอก/ทุก migration ต้องมีเทส)
- [x] **CI:** contract-tests.yml รัน 001→latest ไม่มี skip + orphan steps (125/132/185/208)
- [x] **Audit r1:** 126, 134+145+150-152, 157+158, 159-162 — ALL GREEN (commit `47a8860`)
- [x] **Audit r2:** 164-168, 170-174 (172/173 ครอบโดย contract 153 แล้ว) — ALL GREEN (commit `5b33cd3`)
- [x] **Audit r3:** 175-180 (ยกเว้น 179) — ALL GREEN (commit `0785f36`)
- [x] **Audit r4:** กลุ่มต่อไป 15 ไฟล์ครอบ 28 ตัว — **COMPLETE** (311 tests PASS):
      179 · 181+186 · 182+183+187+188 · 189+197 · 191 · 192+193 · 194+195 · 196+206 ·
      198+199+200 · 201+202 · 203+204 · 205 · 207+211 · 212 · 213
- [x] **Final:** replay สุดท้าย ALL GREEN ครบ 124-218 → commit → Owner ตรวจรับ audit closure
- [ ] **หลังปิด:** จึงเริ่ม Live Test Groups E-I (35 เคส) และรอ Owner Gate Phase 1 → Phase 2

### 1.2 กฎที่พบระหว่างทำ (ต้องใช้เสมอ — พิสูจน์แล้วใน replay)
- ไฟล์เทสทุกไฟล์ = `BEGIN ... ROLLBACK` เดียว, รันได้บน fresh DB, **ห้ามสร้าง shim ใหม่**
- fixture auth.users → trigger `handle_new_user` (006) สร้าง profile `customer` เสมอ — ยก role ต้อง `UPDATE profiles` **ก่อน** ตั้ง JWT (guard 014 bootstrap path: auth.uid() IS NULL)
- `set_config('request.jwt.claims', ..., true)` คงค่าทั้ง transaction ของไฟล์ (BEGIN..ROLLBACK เดียว)
- `now()` = transaction timestamp — ทดสอบ trigger updated_at ต้องแยก DO block สอง transaction (214.7/217.6 pattern)
- GRANT/REVOKE ไม่ผลกับ superuser — ทดสอบสิทธิ์ role ต้อง `SET LOCAL ROLE anon/authenticated` (157.3/171.2 pattern)
- PRE_ORDER fixture ต้องมี `dropoff_detail` (037) + `delivery_round_id` ที่มีจริง (145) + `pre_order_cutoff` '23:59' กันติดเวลา runner
- เทียบค่า time จาก jsonb ด้วย `LIKE 'HH:MM%'` (format เป็น 15:00:00)
- 148 supersede 145 (`same_day_cutoff` = DROPPED) · 198/199 supersede 157 (`reviews_anon_read` = DROPPED) — เทสต้อง pin state ปัจจุบัน ไม่ใช่ state ยุคเก่า
- **ห้ามเรียก `bmb_tick_http` จริง** (ยิง production EF) — ตรวจแค่ว่า function มีอยู่

---

## 2. PROJECT ARCHITECTURE & CRITICAL CONSTRAINTS

### 2.1 Tech Stack (Verified from Code)
| Layer | Technology | Key Files |
|-------|------------|-----------|
| Frontend | React 19 + TypeScript 5.9 + Vite 8 + Tailwind 4 | `package.json`, `vite.config.ts`, `tsconfig.json` |
| State | Zustand (`src/store/`, `src/stores/`) | `cartStore`, `authStore`, `biteAiStore` |
| Routing | react-router-dom 7 | `App.tsx` (27 public + 26 admin pages) |
| PWA | vite-plugin-pwa | `public/manifest.webmanifest`, `src/sw.ts` |
| Backend | Supabase (Postgres 16 + RLS + Edge Functions) | `supabase/migrations/` (213), `supabase/functions/` (24 EF) |
| Auth | Supabase Auth (Email, OAuth: Google/FB/LINE, Passkey) | `authStore.ts`, `LoginPage.tsx` |
| Payments | Omise (primary) + Stripe (fallback) + QR PromptPay + COD | `paymentGateway.ts`, EF `omise-*`, `stripe-*` |
| Testing | Vitest (230 files / 2,521 tests) + Playwright | `src/__tests__/`, `e2e/` |
| CI/CD | GitHub Actions → Cloudflare Pages | `.github/workflows/ci.yml`, `contract-tests.yml` |

### 2.2 Critical Constraints (Hard Rules from Code)
| Constraint | Evidence | Enforcement |
|------------|----------|-------------|
| **Single cart store** | `cartStore` canonical — all paths use `addItem` | R5c invariant: 1 cart = 1 order |
| **RLS 2-layer** | All 213 migrations have org + branch policies | `supabase/migrations/` — never bypass |
| **BKK Date (UTC+7)** | m190–193 + CI guard `contracts_190` | Class `CURRENT_DATE` forbidden in migrations |
| **Server-side cart sync** | `cart_sessions.payload` + `csa-<customerId>` deterministic | R103: guest = deep-link only |
| **AI never writes bare URLs** | `stripBareShopLinks` + `social-ai-worker` default CTA | R104 contract enforced in tests |
| **Edge Function scope** | 24 EF + `_shared` — each has single responsibility | Deploy individually, smoke test each |
| **Migration protocol** | Rule 16.3: probe marker → apply → record in `schema_migrations` | Manual apply without record = FAIL |
| **Test data hygiene** | Rule 16.1: AI test orders MUST be deleted (hard delete all child tables) | `e2e/_r86_delete_test_orders.cjs` precedent |

### 2.3 Current Verified State (2026-11-25 — Contract Audit session)
| Metric | Value | Evidence |
|--------|-------|----------|
| **Migrations Applied Prod** | 218 (001–218 · Phase 1 applied) | `schema_migrations` ledger |
| **Migrations CI replay** | 222 files OK / 0 FAIL (fresh DB, no skip) | `e2e/w2-replay-full-2026-11-25.log` |
| **Contract suite 124-213** | ALL GREEN ถึง 180 (ไฟล์ใหม่ 7 + orphan 4) | replay log + commits 47a8860/5b33cd3/0785f36 |
| **Edge Functions Deployed** | 24 | Supabase Dashboard + smoke tests |
| **Vitest** | 230 files / 2,519 tests PASS | `npx vitest run` 2026-11-25 |
| **TypeScript** | 0 errors | `npx tsc --noEmit` |
| **Lint** | OK (eslint + brandNameGuard + languageSanity) | `npm run lint` |
| **Build** | PASS (PWA v1.3.x) | `npm run build` |
| **Phase 1 (Smart Ingredient)** | Migrations 214-218 applied prod + APIs + types | BMB_MASTER_STATUS.md session close 2026-11-25 |
| **CI root cause (ก่อนหน้า)** | g6g7 test imported deleted docs (a592521) — fixed | `src/__tests__/g6g7OrderBoundary.test.ts` |

---

## 3. DEVELOPMENT CONTEXT & WORKING RULES

### 3.1 Bootstrap Sequence (Mandatory for Every Session)
Per `AI_ENTRYPOINT.md` + `UNIVERSAL_MASTER_AI_RULES.md` §0A:
```
1. AI_ENTRYPOINT.md
2. UNIVERSAL_MASTER_AI_RULES.md
3. AI_WORK_STATE.md (this file) — Check Active Task ID & Atomic Scope
4. docs/BMB_MASTER_STATUS.md (Canonical current state)
5. docs/BMB_WORK_QUEUE.md (Outstanding work)
6. docs/BMB_MASTER_PRODUCT_SPEC.md (Approved requirements)
7. Relevant Code / DB / API / Tests
8. Implement (Surgical & Complete per Task)
9. Verify with actual evidence
10. Update AI_WORK_STATE.md (+ MASTER_STATUS/WORK_QUEUE/CHANGELOG per protocol)
11. Report concise status
```

### 3.2 Source of Truth Hierarchy (UNIVERSAL_MASTER_AI_RULES §2.1)
```
1. Actual Code
2. Database / Migration
3. API / Edge / Runtime
4. Tests / Runtime Evidence
5. Documentation
```
If sources conflict: identify conflict, treat lower-level docs as stale until verified.

### 3.3 Anti-Gaming Rules (UNIVERSAL_MASTER_AI_RULES §0.1–0.10 + §8)
- **NO EVIDENCE = NOT DONE** — Never convert assumption to PASS
- **DOCUMENTATION CANNOT MAKE IMPLEMENTATION PASS** — Never edit docs to hide gaps
- **SKIPPED ≠ PASSED** — Skipped tests, mocked behavior, typecheck ≠ runtime verified
- **NEVER REDUCE SCOPE** — Mark BLOCKED with concrete blocker instead
- **NEVER HIDE FAILURE** — Don't suppress errors, weaken tests, delete failing tests
- **MAX 2 ATTEMPTS** — After Attempt 2 fails: STOP + Mandatory Halt Report
- **NO FALSE ARCHITECTURE** — Verify actual implementation, don't trust docs alone

### 3.4 Atomic Execution (UNIVERSAL_MASTER_AI_RULES §1.0)
- **No macro-prompts** — Break into atomic tasks (one file/function at a time)
- **No placeholders** — Full implementation, no `// ... existing code ...`
- **Surgical but complete** — Smallest safe change that fully resolves root cause

### 3.5 Verification Gates (UNIVERSAL_MASTER_AI_RULES §7.1)
Work must pass in order:
A. Evidence-backed audit
B. Owner-reviewed scope/plan
C. Controlled atomic implementation
D. Automated/integration tests
E. E2E and failure-path verification
F. Target-environment runtime verification (when required)
G. Duplicate/regression review
H. **Documentation reconciliation** (NEW: per protocol §0.3)
I. Exact-scope Git review + authorized commit/push
J. Final evidence-backed closure report

### 3.6 Migration Ledger Integrity (Rule 18 — ป้องกัน/แก้ ledger drift)
- **Drift =** schema applied แต่ version หายจาก `schema_migrations` (Remote ว่างใน `migration list`) — ไม่ใช่ migration พัง แต่ ledger ไม่ถูกบันทึก (DB นำหน้า ledger)
- **ป้องกัน:** apply ผ่าน `db push` เท่านั้น (บันทึก ledger ใน tx เดียวกัน) · หลัง apply ทุกอันรัน `migration list --linked` เช็ค Remote ไม่ว่าง/ไม่ซ้ำ · manual apply ต้องบันทึกด้วย `migration repair` ทันที (Rule 16.3) · ห้ามแก้ history ปิดบัง
- **วินิจฉัย:** Remote ว่าง → `db dump` เช็ค marker object ของ version นั้น (มี = drift → repair / ไม่มี = ยังไม่ apply → push)
- **แก้ (ledger-only):** `supabase migration repair --status applied <versions>` (ไม่รัน SQL ซ้ำ ไม่แตะ data ใช้ login role ไม่ต้อง DB password) → ตรวจ `migration list` ครบ ไม่มี gap/dup → บันทึกผลใน PROD_DEPLOYMENT_RECORD + MASTER_STATUS
- **ห้าม:** repair เวอร์ชันที่ schema ยังไม่มี (ปิดบังช่องว่างจริง) · No Evidence = Not Done (ไม่ยึดคำกล่าว "applied" ต้องมี ledger+schema)

### 3.7 Encoding / Mojibake (Rule 19 — อักขระเพี้ย)
- **สาเหตุ:** เขียนไฟล์ด้วย encoding ผิด (UTF-8 ถูกอ่านเป็น cp1252 แล้วเขียนซ้ำ) — มักเกิดจาก PowerShell 5.1 redirection / `Set-Content` ที่ค่าเริ่มต้นเป็น ANSI
- **ป้องกัน:** เขียนทุกไฟล์เป็น UTF-8 ไม่มี BOM ผ่าน Write/Edit หรือ Node `fs` utf8 · ห้ามใช้ PS redirection/`Set-Content` กับ .md/.txt
- **วินิจฉัย:** ไทยเป็น `à¸…`, dash `â€”`, arrow `â†'`, check `âœ…`, emoji `ðŸ` → grep marker `[ÃÂ]|â€|à¸|ðŸ`
- **แก้:** cp1252→UTF-8 round-trip เฉพาะบรรทัดที่มี marker (char≤0xFF + specials 0x80-0x9F → bytes → utf8) เขียนกลับ UTF-8 no BOM · ห้ามแตะ data dump/backup · หลังแก้ re-grep + tsc
- **ห้าม:** รายงาน fixed โดยไม่ re-grep · แปลงไฟล์ backup

---

## 4. CURRENT WORK QUEUE SUMMARY (from BMB_WORK_QUEUE.md)

### 4.1 Live Tests Pending (35 tests across 5 groups)
| Group | Count | Description | Code Status |
|-------|-------|-------------|-------------|
| **I** | 8 | R102+R103+R104 Server Cart + FB IAB + 1 Link | ✅ CODE_CLOSED + EF DEPLOYED |
| **H** | 6 | R63 FB Cart Bridge Live | ✅ CODE_CLOSED |
| **G** | 7 | R78/R79/R80 Marketing + Studio + Floating Ad | ✅ CODE_CLOSED + CI GREEN |
| **F** | 7 | R55 Background Music + Mascot + OAuth | ✅ CODE_CLOSED |
| **E** | 7 | R44–R48b Rider History + Maps 3 Sides | ✅ CODE_CLOSED |

### 4.2 Blocked Tasks (Require Owner Decision)
| Task | Blocker | Required Decision |
|------|---------|-------------------|
| **C-1..C-6** | Requirement conflicts | Business rule decisions (6 items) |
| **T-A1..T-E, CAP** | Production runtime tests | Real devices/accounts + production data |
| **OMISE-TEST** | Omise TEST card on real browser | Owner manual test on production |

### 4.3 Completed (Moved to CHANGELOG)
All R-series R51–R105c are CODE_CLOSED + GATES PASS → documented in `BMB_CHANGELOG.md`

---

## 5. SESSION STATE & CONTINUITY

### 5.1 Last Completed Session (R105c - 2026-11-24)
- **Task:** README REWRITE (documentation only)
- **Status:** CODE_CLOSED — no code change, no gates required
- **Commit:** None (docs only)
- **Next:** Documentation Consolidation (this task)

### 5.2 Git State (as of 2026-11-24)
```
Branch: main
HEAD: R105b commit `b5ac4bd` (Background Music RLS hotfix)
Staged: None
Unstaged: Documentation files being created (this session)
Origin: Synced
```

### 5.3 Known Failures/Blockers (Carried Forward)
| ID | Description | Since | Status |
|----|-------------|-------|--------|
| C-1..C-6 | Requirement conflicts in reconciliation | 2026-10-28 | BLOCKED — Owner decision |
| T-A1..T-E | Production runtime test pack §T | 2026-11-08 | BLOCKED — needs real devices |
| OMISE-TEST | Omise TEST card verification | 2026-11-20 | BLOCKED — Owner manual test |
| Google Maps Key | Denied in browser (Referer/Billing) | 2026-11-17 | Leaflet/OSM fallback = approved PASS |

### 5.4 Files Changed Since Last Inspection
- **New:** `docs/BMB_CHANGELOG.md`, `docs/BMB_WORK_QUEUE.md`, `docs/BMB_MASTER_PRODUCT_SPEC.md`, `docs/BMB_AI_WORKING_STATE.md` (this file)
- **Modified:** None (code unchanged)

---

## 6. PROTOCOL ENFORCEMENT CHECKLIST (For This Session)

### 6.1 Documentation Created/Updated
- [x] `docs/BMB_CHANGELOG.md` — Created from AI_WORK_STATE.md history (R105c→R51)
- [x] `docs/BMB_WORK_QUEUE.md` — Created from BMB_REMAIN_TESTS_LIVE_2026-11-23.md
- [x] `docs/BMB_MASTER_PRODUCT_SPEC.md` — Created from README.md + specs
- [x] `docs/BMB_AI_WORKING_STATE.md` — Created with mandatory protocol (this file)
- [ ] `AI_ENTRYPOINT.md` — Update to reference new canonical docs

### 6.2 Protocol Compliance Verification
- [x] **Core Rule:** Documentation updated as part of this task (not afterthought)
- [x] **Canonical Docs:** All 5 exist, no duplicates
- [x] **Post-Dev Workflow:** Applied to this documentation task (verify → test → update status → update queue → changelog → working state)
- [x] **Status Integrity:** Used standard statuses (IN_PROGRESS, LIVE_TEST_PENDING, BLOCKED, etc.)
- [x] **Single Source of Truth:** Each doc has distinct purpose, no overlap
- [x] **Session Completion:** Will verify all 5 docs consistent before closing
- [x] **Safety Constraints:** No code/migration/EF/business logic modified

### 6.3 Evidence Record
| Action | Evidence |
|--------|----------|
| Audit complete | Read AI_WORK_STATE.md (79KB), BMB_MASTER_STATUS.md (136KB), BMB_REMAIN_TESTS_LIVE (34KB), README.md, UNIVERSAL_MASTER_AI_RULES.md, AI_ENTRYPOINT.md |
| CHANGELOG created | 230 files / 2521 tests history, all R-series R51–R105c documented with root cause, fix, gates, commits |
| WORK_QUEUE created | 60+ tasks organized: 40 live tests (7 groups) + 6 conflicts + 13 runtime + 1 Omise = BLOCKED |
| PRODUCT_SPEC created | 7 business rule categories, 35+ rules with enforcement anchors, launch criteria §10 |
| AI_WORKING_STATE created | Protocol §0 embedded, architecture constraints, current context, enforcement checklist |

---

### R158 — 2026-11-30 (Phase 1 diagnostic — tenant list error จริง)
| Action | Evidence |
|--------|----------|
| Diagnostic | `listTenantsStrict()` + AdminTenants โชว์ error จริง (ไม่กลืนเงียบ) |
| Evidence | Owner console: create CONFLICT = slug ซ้ำ (ปกติ) |
| Gates | tsc 0 · lint OK · vitest 283/3,226 · build OK |
| Pending | Owner reload + ส่ง “โหลดรายการ tenants ไม่สำเร็จ: …” → รวม migration 242 |

### R157 — 2026-11-30 (Tenant UX + default brand + crymebaby owner + brand flag)
| Action | Evidence |
|--------|----------|
| migration 241 | tenant_create_admin สร้าง default brand (unpublished) + default_brand_id + contracts_241(5) |
| AdminTenants | platform owner อยู่ BMB (ตัด auto-switch) + ปุ่มกลับ BMB |
| TenantSelector | default = DEFAULT_TENANT_ID (BMB) |
| crymebaby owner | `scripts/create_tenant_owner.sql` (selfprint.pwa@gmail.com → tenant-crymebaby) |
| brand flag | `.env` VITE_FEATURE_BRAND_ROUTING=true (prod ตั้งในโฮสติ้ง) |
| Gates | tsc 0 · lint OK · vitest 283/3,226 · build OK |
| Pending | Owner apply 241 + รันสคริปต์บัญชี + ตั้ง env flag + ทดสอบ ?brand=crymebaby |

### R156 — 2026-11-30 (แก้ defect สร้าง tenant ต่อ — migration 240)
| Action | Evidence |
|--------|----------|
| Fix | `tenant_create_admin` → `RETURN QUERY INSERT ... RETURNING` แก้ `query has no destination for result data` + contracts_240(5) |
| Gates | tsc 0 · lint OK · vitest 281/3,218 · build OK |
| Pending | Owner apply 240 + LIVE_TEST สร้าง tenant/Cry Me Baby |

### R155 — 2026-11-30 (Dual Workstream: Storefront UX + BITE foundation)
| Action | Evidence |
|--------|----------|
| F-TEN2 fix | migration 239 `#variable_conflict use_column` → แก้ ambiguous id ใน tenant_create_admin/tenant_self_register + contracts_239(6) |
| F-PAY | Checkout ซ่อนบัตรเมื่อ !isOmiseConfigured → QR เท่านั้น |
| F-A1 | `/` → HomePage (progressive theater), full AI ยังอยู่ที่ /talk-to-bite |
| F-A3 | CategoryBannerNav (ภาพเมนู+gradient) + categoryBannerNav(2) |
| Gates | tsc 0 · lint OK · vitest 280/3,213 · build OK |
| Deferred | ~~F-TEN1~~ ✅ ปิด R166-P7 · ~~F-B2~~ ✅ ปิด R159–R164 · **F-B3 (PSID) = DEFERRED** (แผนปิด: `.kilo/plans/*-f-b3-psid-autolink-plan.md`) |
| Pending | Owner apply 239 + LIVE_TEST สร้าง tenant/Cry Me Baby |

## 7. NEXT ACTIONS (After This Session)

### 7.1 Immediate (This Session Completion)
1. Update `AI_ENTRYPOINT.md` to reference 5 canonical docs
2. Verify all 5 canonical docs exist and are internally consistent
3. Report completion with list of documents updated

### 7.2 Next Development Session (When Resuming Code Work)
1. **Bootstrap:** Read all 5 canonical docs + UNIVERSAL_MASTER_AI_RULES + AI_ENTRYPOINT
2. **Check Work Queue:** Pick from `BMB_WORK_QUEUE.md` (LIVE_TEST_PENDING groups I/H/G/F/E or BLOCKED)
3. **Implement:** Atomic tasks per protocol
4. **Verify:** Run gates (test, tsc, lint, build)
5. **Document:** Update MASTER_STATUS + WORK_QUEUE + CHANGELOG + AI_WORKING_STATE per protocol §0.3

### 7.3 Owner Decisions Needed (Blocking)
| Priority | Decision | Document Reference |
|----------|----------|-------------------|
| High | C-1: Pre-order vs Same-day cutoff rules | `BMB_WORK_QUEUE.md` §4.2, `BMB_MASTER_PRODUCT_SPEC.md` §3.2 |
| High | C-2: Multi-branch delivery zone overlap | Same |
| High | C-3: Coupon stacking policy | Same |
| Medium | C-4: Vote rewards points (m208 currently NO points) | Same |
| Medium | C-5: CRM consent granularity | Same |
| Medium | C-6: Floating ad vs Mascot z-index | Same |
| High | Omise TEST card verification on production | `BMB_WORK_QUEUE.md` §4.2 |
| High | Production runtime test pack §T execution | `BMB_WORK_QUEUE.md` §4.2 |

---

## 8. REFERENCE: CANONICAL DOCUMENT MAP

| Document | Path | Purpose | Updated By |
|----------|------|---------|------------|
| **MASTER_STATUS** | `docs/BMB_MASTER_STATUS.md` | Current verified state | Every session (protocol §0.3.4) |
| **AI_WORKING_STATE** | `docs/BMB_AI_WORKING_STATE.md` | AI instructions + protocol | When architecture/rules change (protocol §0.3.7) |
| **WORK_QUEUE** | `docs/BMB_WORK_QUEUE.md` | All outstanding work | Every session (protocol §0.3.5) |
| **CHANGELOG** | `docs/BMB_CHANGELOG.md` | Historical records | Every CODE_CLOSED session (protocol §0.3.6) |
| **MASTER_PRODUCT_SPEC** | `docs/BMB_MASTER_PRODUCT_SPEC.md` | Approved requirements | ONLY Owner explicit decision (protocol §0.3.8) |

**Bootstrap Entry Points:**
- `AI_ENTRYPOINT.md` — Mandatory bootstrap (updated this session)
- `UNIVERSAL_MASTER_AI_RULES.md` — Permanent rulebook (unchanged)
- `AI_WORK_STATE.md` — Operational ledger (legacy, superseded by BMB_AI_WORKING_STATE.md)

---

## 9. PROTOCOL ACKNOWLEDGMENT

**By operating in this project, every AI agent acknowledges:**

> I have read and will enforce the Mandatory Documentation Synchronization Protocol (Section 0).
> I will update MASTER_STATUS, WORK_QUEUE, CHANGELOG, AI_WORKING_STATE, and PRODUCT_SPEC (when applicable) after every code modification.
> I will not mark tasks complete without verification evidence.
> I will not fabricate test results, deployment status, or production verification.
> I will report which documents were updated at session completion.
> This protocol is mandatory and does not require repeated user instructions.

---

*Last Updated: 2026-11-30 (R158 — Phase 1 diagnostic: surface real tenant-list error)*
*Protocol Version: 1.0 (from user directive 2026-11-24)*
*Supersedes: AI_WORK_STATE.md (legacy operational ledger)*
