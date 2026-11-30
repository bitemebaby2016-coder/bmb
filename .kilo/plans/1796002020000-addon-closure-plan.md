# R151 — Add-on / Topping / Upsell Closure Plan (ปิดช่องว่างทุกเส้นทาง)

> **สถานะ 2026-11-30:** ระยะ 1 (client-only) + ระยะ 2 (migration 237 + contract) = **CODE_CLOSED + GATES PASS**
> (tsc 0 · lint 674 · vitest 275 ไฟล์/3,174 tests · build 0) · migration 237 = **APPLIED PROD + LEDGER 237/237 (db push 2026-11-30)**
> รายละเอียด: `docs/BMB_CHANGELOG.md` R151 · `docs/BMB_MASTER_STATUS.md` R151 · `docs/BMB_WORK_QUEUE.md` R151

> Bootstrap: AI_ENTRYPOINT → UNIVERSAL_MASTER_AI_RULES → BMB_AI_WORKING_STATE → MASTER_STATUS → WORK_QUEUE → PRODUCT_SPEC
> Source of truth: โค้ดจริง + migration จริง (เอกสารเก่าที่ขัด = DOC DRIFT)
> กฎที่บังคับ: Atomic (ไฟล์เดียวต่อครั้ง) · No placeholder · No hardcode · ใช้โครงสร้าง/JSON เดิม · migration ใหม่ได้เฉพาะเมื่อจำเป็น + ต้องมี contract test (17.6) · ไม่แก้ migration ที่ apply แล้ว · ไม่ apply prod โดย Owner อนุมัติ

## 0. ขอบเขต (Scope)
ปิดช่องว่างของ add-on/topping/upsell ตั้งแต่ตะกร้า → ครัว → สติกเกอร์ → หน้าติดตาม → ฝั่งแอดมิน โดย:
- ใช้ `products.addons` (JSONB เดิม) เป็นแหล่งข้อมูลเดียว — เพิ่มฟิลด์ใน JSON ได้โดยไม่ต้องสร้างตาราง
- แอดมินตั้งค่า/เพิ่ม/ลบ/ปิดใช้งาน/ตั้งราคาต่อตัวเลือกได้เอง ไม่มีฮาร์ดโค้ดรายการ
- รายละเอียด add-on/upsell พิมพ์ลง ORDER LIST ของสติกเกอร์ (กติกา 4 บรรทัด × 24 ตัวอักษร + ตัดด้วย '…' เดิม)
- Server ยังคงเป็นตัวตัดสินราคา (compute_addons_price) — client เป็น display ล้วน

## 1. การออกแบบ "ไม่ฮาร์ดโค้ด" (Admin-configurable)
`ProductAddon` JSON เพิ่มฟิลด์ optional (backward compatible — ไม่มี = พฤติกรรมเดิม):
- `option_prices?: Record<string, number>` — ราคา/หน่วยของแต่ละตัวเลือก (**ทับ/override** ราคากลุ่ม) · ไม่มี = ใช้ราคากลุ่มเดิม
- `is_active?: boolean` — default true (ปิดขายชั่วคราวได้)
- `cross_sell?: boolean` — default true (เลือกได้ว่าจะโชว์ในแผง cross-sell หรือไม่)
- `max_len?: number` — เพดานความยาว note (text)
- `addonName` ใน snapshot `order_items.customizations.addOns[]` — ชื่อที่ใช้แสดงผล (ราคายัง server คิด)

ราคา/ตัวเลือก/กลุ่ม เพิ่ม-ลบ-แก้ ทั้งหมดผ่าน `AddonsEditor` (ฟอร์มเดิม) → `addonDraftsToJson` → `createProduct/updateProduct`

## 2. ระยะที่ 1 — Client-only (ไม่มี migration / ไม่ deploy EF)
| Task | ไฟล์ | สาระ |
|---|---|---|
| R151-1 | `src/lib/addonDisplay.ts` | ราคาใช้ `effectiveAddonPrice` (promo) + รองรับ `option_prices` + เพิ่ม `lineTotal` (ราคาบรรทัด = unit×qty) · คงฟังก์ชันเดิมไว้ครบ |
| R151-2 | `src/types/index.ts` | `OrderItemCustomizations` + `ProductAddon` ฟิลด์ใหม่ (optional) |
| R151-3 | `src/store/cartStore.ts` | subtotal ใช้ addon unit price ชุดเดียว (ผ่าน addonDisplay) — ตรวจว่าไม่คูณซ้ำ |
| R151-4 | `src/pages/CartPage.tsx` | แสดงราคาท็อปปิ้งเป็น "ราคาบรรทัด" (คูณ qty) ให้ตัวเลขลงตัว |
| R151-5 | `src/pages/CheckoutPage.tsx` | สรุปออเดอร์ใช้ `lineTotal` + ส่ง `addonCostTotal` จริงเข้า guard (กันกฎตาย) |
| R151-6 | `src/lib/kitchenQueueView.ts` | `addonText` อ่านจาก snapshot (ชื่อ+ตัวเลือก) แทน `[object Object]` |
| R151-7 | `src/components/cart/AddonCrossSellStrip.tsx` | เก็บ cost/margin_weight → เรียงกำไรจริง · กดชิป = เปิด OrderBuilder พร้อมพรีติ๊ก · `useEffect` แทน `useMemo` |
| R151-8 | `src/store/orderBuilderStore.ts` | เพิ่ม `preselectAddonId` (สำหรับ cross-sell เปิดกล่องแล้วติ๊กให้) |
| R151-9 | `src/components/order/OrderBuilderModal.tsx` | ใช้ราคาชุดเดียว (option_prices) · โชว์เฉพาะ `is_active` · ไทย 100% · `aria-pressed` · รองรับ preselect |
| R151-10 | `src/components/admin/AddonsEditor.tsx` | ราคาต่อตัวเลือก + toggle `is_active`/`cross_sell` + `max_len` (แอดมินจัดการเอง ไม่ฮาร์ดโค้ด) |
| R151-11 | `src/lib/orderEntry.ts` | snapshot มี `addonName` (สำหรับพิมพ์/ครัว/ติดตาม) |
| R151-12 | `src/pages/OrderTrackPage.tsx` | ลูกค้าเห็นรายการ add-on ในหน้าติดตาม |
| R151-13 | `src/lib/stickerForm.ts` | ORDER LIST พิมพ์รายละเอียด add-on/upsell ต่อเนื่องในกรอบ 4 บรรทัด (24 ตัว/บรรทัด + '…') |
| R151-14 | เทส | อัปเดต `addonDisplay.test.ts` + เพิ่ม `r151AddonClosure.test.ts` (promo×qty, option_prices, kitchen text, cross-sell sort, sticker 4-line) |

## 3. ระยะที่ 2 — Server hardening (migration ใหม่ 237 + contract test)
| Task | รายละเอียด |
|---|---|
| R151-20 | `supabase/migrations/237_addon_pricing_v2.sql` — redefine `compute_addons_price` เท่านั้น (ยืดฐาน 181): ราคา/ตัวเลือก (`option_prices`) · promo_price · `LEAST(count, max_selections)` · กรองเฉพาะ selection ที่อยู่ใน `options` · ข้าม `is_active=false` · text คิด 1 ครั้งตาม note (จำกัด max_len) |
| R151-21 | `e2e/contracts_237_addon_pricing.sql` — contract test ตาม 17.6 (schema/function/validation/idempotency) |
| R151-22 | อัปเดตเอกสาร: MASTER_STATUS / WORK_QUEUE / CHANGELOG / AI_WORKING_STATE (หลัง gates ผ่าน) |

## 4. เกณฑ์ปิด (DoD)
- gates 4/4: `tsc --noEmit` 0 · `npm run lint` 0 errors · `npx vitest run` 0 fail · `npm run build` 0
- migration 237: มีไฟล์ + contract test · **ไม่ apply prod** จนกว่า Owner จะอนุมัติ (สถานะ MIGRATION_PENDING)
- ทุกเส้นทางที่แก้: ตะกร้า/เช็คเอาท์/ครัว/สติกเกอร์/ติดตาม/แอดมิน อ่านราคาและชื่อ add-on จากที่�าเดียวกัน
- ไม่มีรายการ add-on/upsell แบบฮาร์ดโค้ดในโค้ด (ทุกอย่างมาจาก `products.addons`)

## 5. ลำดับทำงาน (Atomic — ไฟล์เดียวต่อครั้ง)
R151-1 → R151-2 → … → R151-14 → (gates) → R151-20 → R151-21 → (gates) → docs