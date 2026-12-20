# แผน R216 — เช็กระยะ/ค่าส่ง/โปรส่งฟรี ทุกช่องทาง (Dynamic Multi-Tenant, ตามสั่ง Owner 2026-12-20)

## หลักการ (กฎเหล็กของ Owner)
- NO REWRITE — ต่อยอดของเดิมทั้งหมด · NO HARDCODING ตัวเลขระยะ/ค่าส่ง/โปร (ทุกค่าจาก DB/admin config ณ เวลานั้น)
- ความจริงฝั่ง server: `compute_delivery_fee_rpc` (migration 020/114/127/255) = origin ครัวจาก
  `business_settings.kitchen_location` + โซน `delivery_zones` (tenant/branch scope) + waiver ส่งฟรี
  จาก `business_settings.delivery_policy` (free_shipping_enforced/threshold)
- ระยะทางระบบเดิม = haversine จากครัว (KITCHEN_POINT) — canonical `src/lib/deliveryRouter.haversineDistanceKm`
- PSID ห้ามวิ่งใน URL ดิบ (F-B3 ironclad) → ใช้ opaque token `?s=` (migration 245) เสมอ

## สิ่งที่มีอยู่แล้ว (ผลตรวจระบบเดิม — รายงานตามสั่ง Owner)
- **AI Entry Point (เว็บ):** `src/lib/aiService.ts` (SYSTEM_PROMPT + R213 DELIVERY rules + currentDropoffDistanceKm จาก locationStore) · `src/lib/aiDbContext.ts` (DELIVERY SERVICE/QUOTE จาก delivery_zones scope ตาม resolveActiveTenantId) · `src/lib/aiAdminGuide.ts` (R214) · `src/components/ai/TalkToBite.tsx` (chatWithAI + quick actions + message kinds)
- **AI Entry Point (Messenger/FB):** `supabase/functions/social-ai-worker/index.ts` (BITE_MESSENGER_SYSTEM + getShopContext + buildOrderWindowPrompt + intake) · `_shared/shopContext.ts` (มีบล็อก DELIVERY SERVICE จาก `_shared/deliveryZonesLines.ts` แล้ว — R213) · `_shared/socialOrderIntake.ts` (ลิงก์ ?s= token)
- **Multi-Tenant:** `src/lib/tenantScopedReads.ts` (resolveActiveTenantId จาก resolvedBrandStore) — หน้าลูกค้าไม่มี slug URL (route แบน) → micro-page ใช้ `/check-delivery` และ resolve tenant แบบเดียวกับหน้าอื่น; EF scope ผ่าน brandId ของ event
- **Config ค่าส่ง/โปรที่แอดมินแก้:** AdminSettings ศูนย์ขนส่ง (`DeliveryZonesPanel` → delivery_zones) + `DeliveryPolicyPanel` (delivery_policy JSONB ใน business_settings: bite_drive/max_service/free_shipping_*) + `platformConfig.ts` (hydrate ค่า) · ตารางโซนเข้า AI ทุกช่องทางแล้ว (R213)
- **ชิ้นส่วนเช็กระยะเดิม:** `DistanceChecker.tsx` (fee จาก fetchServerDeliveryFee) · `DeliveryMapPicker.tsx` (ปักหมุด/ค้นที่อยู่/manual — ทำงานใน FB WebView) · `locationStore` (CR-2 trusted gps/manual → CheckoutPage อ่านค่าพิกัดนี้อัตโนมัติ line 241/310) · `googleMaps.geocodeAddress`
- **ช่องว่างที่ต้องปิด:** (1) เว็บแชตไม่มีปุ่มขอพิกัด/แปลงชื่อสถานที่ (2) Messenger มีตารางโซนแต่ geocode ชื่อสถานที่+quote ต่อพิกัดไม่ได้ และพรอมป์ยังตอบ "ต้องถามทีมงานก่อน" (3) ไม่มีหน้าเช็กระยะเดี่ยวสำหรับลิงก์จาก Messenger (4) ไม่มี callback ยืนยันพิกัด → สรุปผลเข้าแชท

## งานที่จะแก้ไข (ไฟล์/ฟังก์ชัน — ไม่สร้างระบบใหม่ทับเดิม)
1. **_shared เดิมขยาย:** `_shared/deliveryZonesLines.ts` +ใหม่ `haversineKmPure` (pure) และไฟล์ใหม่
   `_shared/geocodePlace.ts` — pure: buildNominatimUrl / parseNominatimResponse / extractPlaceQuery
   (ตัดคำหมวดคำถามออก) / buildDeliveryCheckLines (สรุปผล DATA ภาษาไทย ใช้ร่วม worker + confirm EF)
   + `geocodePlaceTh()` (fetch Nominatim OSM — ไม่ต้องมี key · fail = null ZERO-FAKE ห้ามเดา)
2. **`social-ai-worker/index.ts`:** runDeliveryCheck — จับ intent (ค่าส่ง/ระยะ/จัดส่ง/ส่งฟรี/พิกัด)
   → geocode ชื่อสถานที่ → RPC compute_delivery_fee_rpc (service role) → อ่าน delivery_policy
   (ส่งฟรี) → แทรก DATA block + footer ลิงก์ `/check-delivery?s=<token>` (token เดิม migration 245,
   แนบเฉพาะ intent) · ปรับ BITE_MESSENGER_SYSTEM: ตอบจาก DATA, เสนอ 2 ทางเลือก (ลิงก์/พิมพ์ชื่อสถานที่),
   ห้ามบอก "ต้องถามทีมงานก่อน" เมื่อมีข้อมูล, โทน "ครับ", ห้ามเขียนลิงก์เอง
3. **EF ใหม่เล็ก `supabase/functions/social-location-confirm/index.ts`:** POST {token?, latitude, longitude,
   addressDetail?} — token (ไม่ consume) → PSID → RPC fee จริง → สรุปผล (buildDeliveryCheckLines) →
   ยิง Messenger กลับแชท (META_PAGE_ACCESS_TOKEN pattern เดิมของ worker/dispatcher) · พิกัดลูกค้า
   บันทึกฝั่งเครื่องลูกค้าด้วย locationStore (checkout ใช้ต่อ) — ไม่สร้างตารางใหม่
4. **`src/lib/aiService.ts`:** SYSTEM_PROMPT DELIVERY rules + กติกาปุ่มแชร์ตำแหน่งในแชท + ห้ามตอบ
   "ถามทีมงานก่อน" เมื่อมี QUOTE/DATA + ส่งฟรีตาม config
5. **`src/components/ai/TalkToBite.tsx`:** (a) quick action ใหม่ "📍 แชร์ตำแหน่งปัจจุบัน" (แสดงเมื่อยังไม่มี
   พิกัด trusted) → getCurrentPosition → locationStore(source 'gps') → auto-send "เช็คค่าส่งจากพิกัดที่แชร์"
   → AI ตอบด้วย QUOTE (R213 รองรับแล้ว) (b) pre-step geocode: ข้อความเจอ intent และยังไม่มีพิกัด →
   geocodeAddress(text หลังตัดคำถาม) สำเร็จ → locationStore(source 'manual', addressDetail=formatted) →
   ส่งข้อความเดิมต่อ (AI ได้ QUOTE ตามพิกัด) — ล้มเหลว = ปล่อยผ่านให้ AI ถามต่อ
6. **หน้าใหม่เพิ่มในระบบเดิม `src/pages/CheckDeliveryPage.tsx` + route `/check-delivery` (App.tsx, seo meta):**
   ปุ่ม GPS + DeliveryMapPicker (เลื่อนปักหมุด/ค้นชื่อที่อยู่ — ทำงานใน FB IAB) + DistanceChecker
   (ค่าส่งจาก server RPC) + บรรทัดส่งฟรีจาก usePlatformConfig (delivery_policy) + ยืนยันพิกัด →
   locationStore + (มี ?s= token) POST social-location-confirm → แสดงสรุป + CTA "ไปเลือกเมนูสั่งอาหาร" (/menu)
   · ไม่ต้องล็อกอิน/ไม่ต้องมีตะกร้า
7. **เทส `src/__tests__/r216CheckDelivery.test.ts`:** pure geocode/extractPlaceQuery/buildDeliveryCheckLines ·
   source-contract worker (intent/RPC/ลิงก์/พรอมป์/ห้ามถามทีมงาน) · confirm EF (token/PSID/RPC/ส่งแชท) ·
   หน้าเว็บ (route/GPS/DeliveryMapPicker/DistanceChecker/locationStore/CTA/token) · aiService rules ·
   TalkToBite chip/geocode pre-step · ห้าม hardcode ตัวเลขระยะ/ค่าส่ง/โปร
8. **docs canonical 4 ไฟล์** + commit + push · LIVE_TEST ของ Owner (WORK_QUEUE R216)

## Deployment note
- EF เปลี่ยน 2 ตัว (social-ai-worker + social-location-confirm ใหม่) ต้อง `supabase functions deploy` —
  บันทึกใน WORK_QUEUE/CHANGELOG ให้ Owner รัน (ตามธรรมเนียมเดิม EF deploy เป็นของ Owner)
