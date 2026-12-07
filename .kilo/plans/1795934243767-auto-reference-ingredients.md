# R145 — Auto Reference Ingredients (สกัดวัตถุดิบ/ลักษณะอัตโนมัติ + แยกแพกเกจ)

## 1. เป้าหมาย (Goal)
- เมื่อมี **รูปต้นแบบ (reference)** และอยู่โหมด `studio`/`menu` (refMode ≠ style) → ระบบ **สกัดวัตถุดิบ + ลักษณะอาหารบนจานอัตโนมัติ** จาก vision (ไม่ต้องกดปุ่ม) แล้วเติมลงช่องแก้ไขได้
- **แพกเกจ/ภาชนะ (package)** เป็น field แยก ผู้ใช้กำหนดเอง — ไม่คัดลอกจาก appearance และไม่ปนกัน
- **ทุกเมนูเป็นแบบ generic** (ไม่ใช่แค่ "แกงคั่วชะอมไข่เป็ด") — ใช้ `subject` เป็นบริบท grounding ให้ vision ผ่าน `menuName`
- ลดขั้นตอนผู้ใช้: ไม่ต้องกดสกัดซ้ำ, ค่า default แก้ไขต่อได้, package แยกชัด

## 2. สถานะปัจจุบัน (verified จากโค้ด)
- `src/lib/imageIngredients.ts` — `extractReferenceIngredients({imageUrl,menuName})` → ai-proxy task `image_ingredients` → `{ingredients[],appearance}` (fail-closed) โมดล GLM 5.3 Flash / Qwen fallback (`aiPolicy.ts` ACTIVE, 800 tok, 30s, ไม่ block)
- `supabase/functions/image-gen/index.ts` — รับ `ingredients[]`/`appearance`/`package`/`reference_mode`/`subject`/`note`/`reference_image_url` แล้ว (R143/R144) · prompt `studioPrompt`/`menuPrompt` มีบล็อก `วัตถุดิบจากรูปต้นแบบ: … · ลักษณะ: …` · `effectiveReferenceMode` auto→ingredients เมื่อมี package
- UI ปัจจุบัน = **กดปุ่มเอง** `mk-ref-ingredients-btn` → `handleExtractIngredients()` เติม `ingIngredients`/`ingAppearance` (state ท้องถิ่นซ้ำกัน 2 หน้า: `AdminMarketing.tsx` L105-110/L511-522 และ `ContentTab.tsx` L52-55/L287-298)
- package/size แยกอยู่แล้ว (`genPackage`/`genSize` — `mk-studio-package-input`/`mk-studio-size-input`) แต่ยังไม่มี auto-extract และ label ทำให้เข้าใจผิดว่าซ้ำกับ appearance
- ไม่มี `src/hooks/` — ต้องเพิ่ม

## 3. การตัดสินใจออกแบบ (Design Decisions)
1. **Auto-trigger ที่ `imageUrl` เปลี่ยน** (ไม่ใช่ทุก render) — guard ด้วย ref เก็บ URL ล่าสุด + debounce ~400ms เพื่อไม่โดน rate limit
2. **Shared hook เดียว** `src/hooks/useReferenceIngredients.ts` แทน state/ฟังก์ชันซ้ำใน 2 หน้า (ตอบโจทย์ "หลีกเลี่ยงซ้ำซ้อน")
3. **menuName เป็น grounding context** ส่งเข้า vision เดิม (ไม่ต้องเดาเอง) — ไม่ hardcode วัตถุดิบจากชื่อ
4. **ไม่มีการ copy package→appearance** — appearance มาจาก vision เท่านั้น; package คงของผู้ใช้
5. **Fallback**: vision fail → เว้นค่าเดิม/ว่าง + โชว์สถานะ "สกัดไม่สำเร็จ — ใส่เองได้" (ไม่ใส่ข้อความปลอมลง value เพื่อไม่ให้ปนเปื้อน prompt) + ปุ่ม "สกัดใหม่" สำหรับ retry
6. **Client-only** — ไม่ต้องแก้ EF/migration (prompt รับ ingredients/appearance/package ครบแล้ว) → ไม่ deploy EF, ไม่มี migration

## 4. งานที่ต้องทำ (Ordered Tasks)

### T1. สร้าง shared hook `src/hooks/useReferenceIngredients.ts`
- Signature:
  ```ts
  useReferenceIngredients(opts: { imageUrl?: string; menuName: string; enabled: boolean }): {
    ingredients: string; setIngredients: (v: string) => void;
    appearance: string; setAppearance: (v: string) => void;
    busy: boolean; status: 'idle'|'loading'|'ok'|'error'; reason?: string;
    reextract: () => void;
  }
  ```
- `useEffect([imageUrl, enabled])`: ถ้า `enabled && imageUrl && imageUrl !== lastRef.current` → set loading, เรียก `extractReferenceIngredients({imageUrl, menuName})` (อ่าน menuName จาก ref กันค่าเก่า/ไม่ให้ retrigger ตอน menuName เปลี่ยน)
  - ok → set ingredients/appearance, status ok
  - fail → status error + reason (คงค่าเดิม)
- `lastRef` เก็บ URL ล่าสุด; `reextract()` ล้าง lastRef แล้วยิงใหม่; debounce 400ms + cleanup
- import จาก `@/lib/imageIngredients`

### T2. `src/pages/admin/AdminMarketing.tsx`
- ลบ state `ingIngredients/ingAppearance/ingBusy` (L108-110) + `handleExtractIngredients` (L511-522) → ใช้ hook แทน
- คำนวณ `enabled = (genKind==='studio'||genKind==='menu') && genRefMode!=='style'`; `imageUrl = images[images.length-1]`
- payload `handleGenerateImage` (L545-556) ใช้ `ingIngredients.split(',')`/`ingAppearance` จาก hook (โครงเดิม)
- UI (L875-887): ปุ่มเดิม → "🔍 สกัดใหม่" เรียก `reextract()`; เพิ่มบรรทัดสถานะ (`status==='loading'` → "กำลังสกัด…", `ok` → "สกัดแล้ว — แก้ไขได้", `error` → "สกัดไม่สำเร็จ (reason) — ใส่เองได้")
- label/placeholder ใหม่:
  - "วัตถุดิบจากรูปต้นแบบ (แก้ไขได้)" placeholder `ชะอม, ไข่เป็ด, กุ้ง` (คงเดิม)
  - "ลักษณะอาหารบนจาน (แก้ไขได้)" placeholder `ไข่เจียวสีเหลืองในน้ำแกงกะทิข้น โรยชะอม`
  - package (L842) → "แพกเกจ/ภาชนะ (กำหนดเอง)" placeholder `เช่น กล่องพลาสติก PP ฝาปิดสีดำ / ถุงซิป / ถาด`
  - help text: "แพกเกจ = ภาชนะบรรจุ (กำหนดเอง) · ลักษณะอาหารบนจาน = สกัดจากรูปอัตโนมัติ (แก้ได้)"

### T3. `src/components/admin/ContentTab.tsx`
- ทำเหมือน T2 ที่ state L52-55, `handleExtractIngredients` L287-298, payload L322-336, UI L954-964, package L918-940, subject L887-888

### T4. Pure helper + tests
- เพิ่มใน `imageIngredients.ts`: `shouldAutoExtract(kind: string, refMode: string, imageUrl?: string): boolean` (ใช้จริงใน hook)
- ใหม่ `src/__tests__/r145AutoReferenceIngredients.test.ts` (`.ts` + `?raw` source-contract ตาม pattern เดิม):
  - `shouldAutoExtract` ครบเคส (studio/menu+auto/ingredients+มีรูป = true; style/ไม่มีรูป/promo = false)
  - source-contract: ทั้งสองหน้า import `useReferenceIngredients` และไม่มี `handleExtractIngredients`/`ingIngredients` state เดิม
  - (ถ้า RTL พร้อมใช้: เพิ่ม 1 เคส hook auto-fire ครั้งเดียวต่อ imageUrl — ไม่บังคับ)

### T5. Gates + เอกสาร (ตาม bootstrap §0.3)
- `npm run typecheck:functions` (ถ้ามี) / `tsc --noEmit` 0 · `npm run lint` · `npm run test` (vitest) · `npm run build` ผ่าน 4/4
- อัปเดต canonical docs: `docs/BMB_CHANGELOG.md` (R145), `docs/BMB_MASTER_STATUS.md`, `docs/BMB_WORK_QUEUE.md` (ย้าย R144 live test / เพิ่ม R145), `docs/BMB_AI_WORKING_STATE.md` (handoff R145)

## 5. ไฟล์ที่กระทบ
- ใหม่: `src/hooks/useReferenceIngredients.ts`, `src/__tests__/r145AutoReferenceIngredients.test.ts`
- แก้: `src/lib/imageIngredients.ts` (+`shouldAutoExtract`), `src/pages/admin/AdminMarketing.tsx`, `src/components/admin/ContentTab.tsx`
- เอกสาร: `docs/BMB_CHANGELOG.md`, `docs/BMB_MASTER_STATUS.md`, `docs/BMB_WORK_QUEUE.md`, `docs/BMB_AI_WORKING_STATE.md`
- **ไม่แตะ**: `supabase/functions/*` (image-gen/ai-proxy/aiPolicy คงเดิม), migration, approval/review/schedule

## 6. ความเสี่ยง / Edge Cases
- Rate limit ถ้าแนบรูปถี่ → debounce 400ms + ยิงเฉพาะ URL ล่าสุด + guard `busy`
- เปลี่ยน kind ไป promo/festival → `enabled=false` คงค่าเดิม (ไม่ส่ง payload เพราะ gate เดิม)
- หลายรูป → ใช้รูปสุดท้ายเป็น reference (ตรงกับ `images[length-1]` เดิม)
- vision fail → ต้องไม่เติมข้อความปลอม; ให้ placeholder + สถานะ error
- menuName เปลี่ยนแต่ imageUrl เดิม → ไม่รี-extract (กันวนลูป)

## 7. การตรวจสอบ (Validation)
- Static: gates 4/4 + เทส `r145` ผ่าน
- Live (Owner): `/admin/marketing` (Studio) และ `/admin/marketing-promotions` → เลือก kind=studio/menu + แนบรูปเมนู (ทุกเมนู ไม่ใช่แค่ชะอม) → **ต้องเห็นสถานะ "กำลังสกัด…" แล้วเติม ingredients/appearance อัตโนมัติ** → แก้ได้ → ตั้งแพกเกจเอง → สร้างภาพ → ภาพให้วัตถุดิบจากจานจริงในแพกเกจที่ระบุ
- ยืนยัน: ไม่ต้องกดปุ่มสกัดก่อน; package ไม่โดน copy จาก appearance

## 8. ขอบเขตนอกแผน (Out of Scope)
- การปรับ prompt/model ใน `image-gen` (ถ้าภาพไม่ตรงจากคุณภาพโมเดล = งานถัดไปแยก)
- BEN2 background removal (รอ secret `BEN2_ENDPOINT`/`BEN2_API_KEY`)
- การอนุมัติ/จองตาราง/แนบอัตโนมัติ (ห้ามแตะ)
- migration / DB