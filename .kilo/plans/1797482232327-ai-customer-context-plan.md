# AI Customer Context Plan — ระยะส่ง/ค่าส่ง/โปร ครบทุกช่องทาง (Rev 2)

Plan file: `.kilo/plans/1797482232327-ai-customer-context-plan.md` (แทนที่แผนเดิมทั้งหมด)

## เป้าหมาย
AI ทุกตัวที่โต้ตอบกับลูกค้า (Facebook โพสต์/คอมเมนต์, Facebook Messenger, LINE, Talk to Bite) ตอบ
"เช็คระยะ", "ค่าส่ง", "โปรโมชัน" ได้จากข้อมูลจริงใน DB เสมอ — ZERO-FAKE และแบบ schema-driven
(เมนู/โปร/โซนส่งเพิ่มหรือเปลี่ยนในอนาคต → context อัปเดตเอง ไม่ต้องแก้โค้ด/ไม่ hardcode ชื่อเมนู)
ทำงานถูกต้องทั้งสาขาหลักและผู้เช่า (brand-scoped)

## สถานะจากโค้ดจริง (verified)

| ส่วน | ไฟล์ canonical | สถานะปัจจุบัน | ที่ต้องเพิ่ม |
|---|---|---|---|
| Context ฝั่ง web chat | `src/lib/aiDbContext.ts` | มี MENU/STORE STATUS/PROMOTIONS(active)/SETTINGS, products brand-scoped (R166) | โซนค่าส่ง + quote ตามระยะ + brand-scope promotions |
| SYSTEM_PROMPT | `src/lib/aiService.ts:47` | มีกฎห้ามมโนราคา/เมนู | กฎตอบระยะ/ค่าส่ง/โปร + ขอพิกัดเมื่อจำเป็น |
| Context ฝั่ง server (FB/LINE) | `supabase/functions/_shared/shopContext.ts` | มี ORDER WINDOW/PROMOTIONS/STATUS, รับ brandId | โซนค่าส่ง (brand-scoped) |
| Social AI | `supabase/functions/social-ai-worker/index.ts` | ใช้ shopContext + grounding | ได้บล็อกค่าส่งผ่าน shopContext โดยอัตโนมัติ |
| ระยะทาง | `src/lib/deliveryRouter.ts` → `haversineDistanceKm` (canonical) | พร้อมใช้ | นำมาคำนวณเมื่อมีพิกัดลูกค้า |
| ค่าส่ง | `src/lib/deliveryFeeApi.ts` → `zoneFeeForDistance` (mirror) / `compute_delivery_fee_rpc` (authority) | พร้อมใช้ | ดึง `delivery_zones` เข้า context (branch_id/tenant_id มีในตารางแล้ว) |
| การบังคับโปร | `src/lib/promotionClient.ts` → `evaluateCoupon` / `fetchCouponEvaluation`; R203 `shouldShowApproval` | authority อยู่ที่ตะกร้า/checkout | AI ห้ามสัญญาโปรรออนุมัติ; กรองโปรตามวันที่+อนุมัติแล้วเท่านั้นใน context |

ข้อเท็จจริง: โซนที่ seed ไว้ = 0–3.5 กม. → 25฿ (ไรเดอร์ร้าน), 3.5–10 กม. → 45฿ (เรียกไรเดอร์ให้);
เกิน 10 กม. = นอกพื้นที่ (R208 ลบ zone-far แล้ว) — แต่ใน context ต้องอ่านจากตาราง `delivery_zones` เสมอ ไม่ hardcode

## งานที่ค้างจากรอบก่อน (รวมอยู่ในแผนนี้)
- SYSTEM_PROMPT ยังไม่ได้ขยาย (รอบก่อนแก้ไม่สำเร็จ) → Task 3
- aiDbContext ยังไม่มี delivery context / brand-scope promotions → Task 2
- shopContext (server) ยังไม่มี delivery zones → Task 4

---

## Task 1 — Shared helper บล็อกค่าส่ง (ใหม่)
ไฟล์ใหม่: `supabase/functions/_shared/deliveryZonesLines.ts`
- `export interface ZoneRow { name; min_distance_km; max_distance_km; fee; is_active }`
- `buildDeliveryZonesLines(zones: ZoneRow[] | null, distanceKm?: number | null): string[]`
  - `zones = null` (ดึงล้มเหลว) → คืน `['DELIVERY SERVICE: ยังดึงข้อมูลค่าส่งไม่ได้ — ห้ามเดาค่าส่ง ให้แนะนำเช็คที่หน้าร้าน']` (ZERO-FAKE)
  - `[]` → `'DELIVERY SERVICE: ขณะนี้ไม่มีโซนจัดส่งเปิดใช้ (แนะนำรับที่ร้าน)'`
  - ปกติ → `'DELIVERY SERVICE (โซนค่าส่งจริงจากแอดมิน):'` + บรรทัดต่อโซน `  - 0–3.5 กม.: 25฿ (ไรเดอร์ร้าน)` เรียงตาม min_km
  - ถ้ามี `distanceKm`: เพิ่ม `'DELIVERY QUOTE (ตามพิกัดลูกค้าปัจจุบัน): ระยะ X.X กม. → โซน "ชื่อ" → ค่าส่ง Y฿'`
  - ถ้า `distanceKm` ไม่ตรงโซนใด → `'DELIVERY QUOTE: ระยะ X.X กม. — อยู่นอกพื้นที่บริการ (เกินรัศมีส่ง) แนะนำรับที่ร้าน'`
- Pure function ทั้งไฟล์ (ไม่ import supabase) → ทดสอบได้ทั้งฝั่ง client/EF (pattern เดียวกับ `storeStatusLines.ts`)

## Task 2 — aiDbContext.ts (Talk to Bite)
1. เพิ่ม fetch: `delivery_zones` ผ่าน `safeSelect('delivery_zones', …)` select `name,min_distance_km,max_distance_km,fee,is_active,branch_id,tenant_id` `.eq('is_active', true)`
2. Brand/branch scope: กรองด้วย `resolveActiveBrandId()` (pattern เดียวกับ products R166) — แถวที่ branch/tenant ตรงตาม resolved brand เท่านั้น (NULL = shared)
3. เปลี่ยนลายเซ็น: `getDbContextPrompt(forceRefresh = false, opts?: { distanceKm?: number | null })`
   - เรียก `buildDeliveryZonesLines(zones, opts?.distanceKm)` ต่อท้ายบล็อก STORE SETTINGS
   - cache key แยกตาม `distanceKm` ปัดเป็น 0.5 กม. (กัน cache ซ้ำโดยค่าระยะต่างกัน) — หรือแยก quote ออกจาก cache แล้ว append ตอน return (แนะนำ: แยก เพราะ cache โซนใช้ร่วมได้)
4. Brand-scope promotions: เพิ่มคอลัมน์ `brand_id` ใน select promotions + กรองแบบเดียวกับ products (ถ้าตารางไม่มี brand_id → ข้าม และบันทึกใน CHANGELOG เป็น follow-up)
5. ปรับ PROMOTIONS กรองวันที่: `.gte('end_date', bkkToday())` (มีอยู่แล้วจากรอบก่อนหากแก้สำเร็จ — ตรวจซ้ำตอน implement)
6. Suffix กันมโน เพิ่ม: 'ตอบเรื่องระยะ/ค่าส่งจาก DELIVERY SERVICE/DELIVERY QUOTE เท่านั้น ห้ามเดาค่าส่งเอง โปรที่รออนุมัติห้ามบอกลูกค้า'

## Task 3 — aiService.ts (SYSTEM_PROMPT + สาย chat)
1. เพิ่ม section ใน `SYSTEM_PROMPT` (หลังบรรทัด Recommend popular dishes…):
```
DELIVERY & PROMO ANSWERING RULES (กฎตอบระยะ/ค่าส่ง/โปร):
- ตอบค่าส่ง/ระยะจากบล็อก "DELIVERY SERVICE" และ "DELIVERY QUOTE" ใน context เท่านั้น ห้ามคิดเลขเอง
- ลูกค้าถามค่าส่งถึงบ้านตัวเองแต่ยังไม่มี DELIVERY QUOTE → ขอพิกัด/ที่อยู่อย่างสุภาพ หรือแนะนำเลือกจุดส่งบนแผนที่หน้า /checkout
- ระยะเกินโซนสุดท้าย → บอกตามจริงว่าอยู่นอกพื้นที่บริการ แนะนำรับที่ร้าน (ห้ามเสนอค่าส่งเอง)
- โปรโมชัน: ตอบจาก PROMOTIONS (active) เท่านั้น โปรที่รออนุมัติห้ามบอกลูกค้า (จะแสดงเมื่ออนุมัติ)
- การใช้โปรจริงเกิดที่ตะกร้า/checkout — AI แค่บอกข้อมูลโปร ไม่อ้างว่าใช้แทนลูกค้าได้
- เมนู/ประเภทสินค้า/ประเภทออเดอร์ (Same-day, Pre-order)/ประเภทการส่ง: ตอบจาก context ที่ระบบดึงจาก DB ทุกครั้ง — แม้เมนูเพิ่ม/เปลี่ยนใหม่ก็ต้องใช้ชุดข้อมูลล่าสุดจาก context เท่านั้น
```
2. สาย chat (`chatWithAI` / `chatWithAIStream`): ดึงระยะจาก `locationStore` (dropoff ปัจจุบัน) + `KITCHEN_POINT` → `haversineDistanceKm` → ส่งเป็น `opts.distanceKm` เข้า `getDbContextPrompt`
   - คำนวณเฉพาะเมื่อมี dropoff ที่ valid; ไม่มี → ไม่ส่ง (AI ใช้ตารางโซนและขอพิกัดเอง)
   - ผ่านทาง `buildSystemMessage` ได้โดยคำนวณก่อนเรียก `getDbContextPrompt` (ไม่แก้ลายเซ็น buildSystemMessage)
3. ห้ามแตะ timeout/fallback ที่มีอยู่ (Chat-hang guard คงเดิมทุกอย่าง)

## Task 4 — shopContext.ts (FB โพสต์/คอมเมนต์, Messenger, LINE)
1. เพิ่ม fetch `delivery_zones` (brand-scoped เหมือน promotions/products ที่มี `brandId` อยู่แล้ว) ในชุด query ของ context builder
2. Append `buildDeliveryZonesLines(zones)` (ไม่มี per-customer distance — FB/LINE ไม่ส่งพิกัด; AI ใช้ตารางโซน + ถามพื้นที่/ที่อยู่ลูกค้า)
3. `social-ai-worker` ได้บล็อกค่าส่งโดยอัตโนมัติผ่าน shopContext — ไม่ต้องแก้ worker นอกจาก: ใน ORDER_EXTRACT_SYSTEM เพิ่มบรรทัด "ค่าส่งเป็นการประมาณตามโซน — ยอดสุดท้ายระบบคำนวณตอนสร้างออเดอร์" (กัน AI สัญญาราคาเก็บเงินปลายทางผิด)
4. socialOrderIntake ไม่เปลี่ยน schema/order path (create-only คงเดิม)

## Task 5 — บังคับโปรจริง (R203 + guardrail)
1. Context ฝั่ง client+server: โปรเข้า context เฉพาะ `is_active = true` + `end_date >= วันนี้ (BKK)` + สถานะอนุมัติแล้ว (ถ้ามีคอลัมน์สถานะอนุมัติ/approval — ตรวจ schema ตอน implement; R203 pending ห้ามหลุดเข้า context)
2. AI ไม่มีทาง "ประใช้" โปรเอง — authority คงอยู่ที่ `evaluateCoupon`/`fetchCouponEvaluation` ใน cartStore/CouponBox (ไม่แก้)
3. Guardrail มีอยู่แล้ว (AI-02: ห้าม bypass การชำระเงิน/ส่วนลด) — ไม่ต้องแก้ aiGuardrails

## Task 6 — Multi-tenant / สาขา
- ทุก read ใหม่ scope ตาม `brandId` (server: พารามิเตอร์เดิมของ shopContext; client: `resolveActiveBrandId()`)
- `delivery_zones` กรองตาม branch/tenant ที่ resolve ได้; เมนู/โปร/ปฏิทินตาม pattern R166/F-TEN1 เดิม
- เช็คเงื่อนไขผู้เช่า: tenant กำหนดโซน/ค่าส่ง/โปรของตัวเอง → AI ตอบถูกต่อ brand โดยไม่แชร์ข้าม (NULL brand = shared สาขาหลัก)

## Task 7 — ทดสอบรวมครั้งเดียวจบ (ตามที่ Owner ขอ)
ไฟล์ทดสอบใหม่/แก้:
1. `src/__tests__/deliveryZonesLines.test.ts` (ใหม่): โซนตรงระยะ / นอกรัศมี / null zones (ZERO-FAKE) / บรรทัด QUOTE
2. ต่อยอด `src/__tests__/aiDbContext*` ที่มี: บล็อก DELIVERY SERVICE ปรากฏ; promotions กรอง end_date; ส่ง distanceKm → บล็อก QUOTE
3. ต่อยอด contract test ของ shopContext (ชุด `contracts_*`/r100 เดิม): บล็อก DELIVERY SERVICE ใน server context
4. `aiService` test: SYSTEM_PROMPT มีกฎระยะ/ค่าส่ง/โปร; ส่ง distanceKm ผ่าน opts ได้โดยไม่พัง timeout guard
5. **รันรวมทีเดียว**: `npx tsc --noEmit` → `npx vitest run` (เต็มชุด) → `npm run build` — ผ่านทั้งหมดถึงอนุญาต commit/push + อัปเดตเอกสาร canonical 5 ไฟล์ (BMB_AI_WORKING_STATE, BMB_CHANGELOG เท่านั้น)

## Failure modes (ครอบคลุมแล้วในดีไซน์)
- ตารางดึงล้มเหลว → บล็อกนั้นหาย + failedTables + ข้อความห้ามเดา (ไม่พังทั้ง context)
- RPC/quote error → ไม่ quote ค่าส่งปลอม (A3/CR-2 pattern เดิมของ deliveryFeeApi)
- ระยะเกินโซน → "นอกพื้นที่บริการ" ไม่เดาค่าส่ง
- โปร pending อนุมัติ → ไม่เข้า context (แสดงเมื่ออนุมัติ = R203)
- FB/LINE ไม่มีพิกัด → AI ถามพื้นที่/ที่อยู่ แล้วตอบจากตารางโซน

## การตัดสินใจที่ตั้งไว้ (ค่าเริ่มต้นแนะนำ — ผู้ implement ใช้ได้ทันที)
- D1: AI ขอพิกัดเมื่อลูกค้าถามค่าส่งถึงบ้านตัวเองเท่านั้น (ไม่ spam ถามตอนอื่น) — แนะนำแล้วตาม Task 3
- D2: quote ระยะแยกนอก cache 7 นาที (โซน cache ร่วมได้ แต่ quote คำนวณต่อเรียก) — แนะนำแล้ว
- D3: promotions ถ้าตารางไม่มี brand_id → คง global แล้วบันทึก follow-up ใน CHANGELOG — แนะนำแล้ว
- Out of scope: แก้ evaluateCoupon, socialOrderIntake schema, ระบบตัดเงิน — ห้ามแตะ (guardrail AI-02)

## ลำดับ implement ที่แนะนำ
Task 1 → Task 2 → Task 4 → Task 3 → Task 5 (ส่วนกรอง) → Task 6 (scope ซ้ำตรวจ) → Task 7 (รันรวมทีเดียว)
