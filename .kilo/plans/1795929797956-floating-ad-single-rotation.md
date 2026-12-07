# Plan: Floating Ad Banner — แสดงทีละอันสลับ 3 อัน ต่อผู้ใช้ (หมุนทุกล็อกอิน), ขนาดพอดีรูป กลางจอ

## 1. ปัญหาที่เจอ + สาเหตุที่ "แก้ขนาดแล้วไม่เปลี่ยน"

**ไม่ได้ผูกกับระบบเจนรูป/สร้างรูปอัตโนมัติ** ตามที่สงสัย ขนาดถูกกำหนดโดย **CSS ไฟล์เดียว** `src/index.css` ไม่มีคอนโทรลจากระบบสร้างภาพ:

- `.flad-card { width: min(78vw, 640px); }` (index.css:1235) → กว้างการ์ดตายตัว
- `.flad-media { width: 190px; height: 124px; }` (index.css:1249-1250); มือถือ `150x98` (index.css:1336) → กรอบรูปเล็กตายตัว
- `.flad-media img { width:100%; height:100%; object-fit: cover; }` → รูปถูกบีบ/ครอปใส่กรอบเดิม ดังนั้นการเปลี่ยนไฟล์รูปจากแอดมินจึงไม่ทำให้ขนาดแสดงเปลี่ยน

**การแสดงผลปัจจุบัน** (`FloatingAdBanners.tsx:264-275`): render **ทั้งหมด** ที่ resolve ได้ (สูงสุด `config.maxCount=3`) ซ้อนกันเป็นกองแนวตั้ง (`flad-stack`, `flex-direction: column`, `gap: 12px`) ไม่ได้สลับทีละอัน

ตำแหน่งอยู่กลางจอแล้วจาก `.flad-overlay` (fixed inset:0, align-items center, justify-content center) แต่การ์ดภายในเป็นแนวนอน (รูปซ้าย ข้อความขวา) ไม่ตรงกับรูปตัวอย่างที่เป็น popup แนวตั้ง

## 2. เป้าหมายหลังแก้ไข

1. **แสดงทีละ 1 อัน** (ไม่ซ้อนกัน) หมุนสลับกัน 3 อันต่อผู้ใช้
2. **วนทุกครั้งที่ล็อกอิน/โหลดหน้า** — ตัวนับอยู่ใน `localStorage` (คงอยู่หลังปิดเบราว์เซอร์/ล็อกอินใหม่) key ตาม user id ถ้ามี session
3. **ขนาดพอดีตามรูปจริง** — กรอบรูปไม่ถูกครอป (`object-fit: contain`), แสดงตามสัดส่วนภาพที่แอดมินอัปโหลด
4. **ไม่เต็มหน้าจอ** — เว้นช่องว่างด้านข้าง (ประมาณ 2-30% ตามที่ยืนยัน) ตรงกลางจอ มี backdrop มืด ปุ่มปิด (✕) มุมขวาบน

## 3. การออกแบบรายละเอียด (ตัดสินใจแล้ว)

### Rotation counter (เก็บใน localStorage)
- Key: `bmb_floating_ad_rot:<userId>` ถ้า login แล้ว, ถ้าไม่ login ใช้ `bmb_floating_ad_rot:guest`
- ทุกครั้งที่ `FloatingAdBanners` mount และมี `visible.length > 0`:
  - `showIndex = counter % visible.length`
  - แสดงเฉพาะ `visible[showIndex]`
  - บันทึก `counter + 1` กลับ localStorage
- ถ้าผู้ใช้กดปิด (✕ หรือ backdrop) → บันทึก dismissal ต่อ id นั้นลง `sessionStorage` (เดิม) กรองซ้ำ แล้วจึงไม่แสดงอีกจนกว่าจะหมด session (ติดใจ sessionStorage เดิมของ `dismissKey` ไว้)
- ถ้า `visible.length === 0` → render `null` (เดิม)

### Layout ใหม่ (แนวตั้ง กลางจอ ไม่เต็มจอ)
- `.flad-overlay`: คงเดิม (ติดกลางจอ, z-index 80)
- `.flad-card`: `flex-direction: column`, `width: min(90vw, 460px)` (เว้นช่องข้าง ~10% ตามยืนยัน), `max-height: 88vh`, `overflow-y: auto`, `padding: 0`, border-radius 18px คงเดิม
- `.flad-media`: `width: 100%; height: auto; max-height: min(52vh, 360px); border-radius: 12px 12px 0 0;` รูปเต็มกว้างการ์ด สูงตามสัดส่วนจริง
- `.flad-media img`: `object-fit: contain` (ไม่ครอป), `display: block`
- `.flad-body`: `padding: 12px 16px;` จัดชื่อ/คำอธิบาย/คูปอง/CTA แนวตั้ง
- `.flad-close`: ย้ายอยู่มุมขวาบนของการ์ด (absolute) คล้ายเดิม
- Mobile 480px: ลบ override `flad-media 150x98` เดิมทิ้ง (ใช้ responsive ข้างบนแทน)

### Resolver (`floatingAdResolver.ts`)
- **ไม่แก้** — ยังคืนการ์ดทั้งหมดตาม config.items/maxCount คอมโพเนนต์จะหยิบมาแสดงทีละอันเอง

### HomePage.tsx
- **ไม่แก้** — ส่ง `mergedBannerPromos` + `notice` เข้า `FloatingAdBanners` เหมือนเดิม

### FloatingAdTab (admin preview)
- **ไม่แก้บังคับ** — Preview ใช้ `FloatingAdCard` ตัวเดียวกันอยู่แล้ว แต่อาจแสดงซ้อนกันใน preview เท่านั้น (ไม่กระทบจริง) ถ้าต้องการให้ preview ตรงกันให้แก้ให้แสดงทีละอันเหมือนกัน (optional, mark เป็น nice-to-have)

## 4. ไฟล์ที่ต้องแก้ (ลำดับ)

1. `src/components/home/FloatingAdBanners.tsx`
   - เพิ่ม state `rotationCounter` (อ่าน/เขียน localStorage keyed per user)
   - `useEffect` บน mount: อ่าน counter, คำนวณ `showIndex = counter % visible.length`, เขียน `counter + 1` กลับ
   - เปลี่ยน `visible.map(...)` → render เฉพาะ `visible[showIndex]` (ตัวเดียว)
   - คงไว้ `pickVisibleBannerPromos` (กรอง dismissed), dismissal button, backdrop click, Esc key

2. `src/index.css`
   - แก้ `.flad-card` → แนวตั้ง column, width min(90vw,460px), max-height 88vh, overflow-y auto, padding 0
   - แก้ `.flad-media` → width 100%, height auto, max-height min(52vh,360px), border-radius 12px 12px 0 0
   - เปลี่ยน `.flad-media img` เป็น `object-fit: contain; height: auto;`
   - ลบ media query `.flad-media { width:150px; height:98px; }` (index.css:1336)
   - ปรับ `.flad-body` padding, `.flad-title` ตาม layout แนวตั้ง

3. (nice-to-have) `src/components/admin/FloatingAdTab.tsx` preview แสดงทีละอันเหมือนจริง (optional)

## 5. การทดสอบ / Validation

- `npm run typecheck:functions` (ถ้ามี script) ต้องผ่าน
- `npm run lint` ผ่าน
- รัน existing test `src/__tests__/floatingAdResolver.test.ts` ต้องยังเขียว (ไม่ได้แก้ resolver)
- Manual check บน `/shop`:
  - โหลดครั้งแรก แสดงการ์ดอันที่ 1 (ดูว่าเป็นแนวตั้ง กลางจอ เว้นขอบจอ)
  - รีเฟรช/โหลดใหม่ → แสดงอันที่ 2, แล้วอันที่ 3, แล้ววนกลับอันที่ 1 (ตรวจ localStorage counter)
  - กดปิดการ์ด → หายไปจนจบ session (sessionStorage dismissal)
  - เปิดในมือถือ/จอแคบ → การ์ดไม่เกินขอบจอ ไม่ครอปรูป

## 6. หมายเหตุ / ข้อสมมติ (resolve แล้ว)

- "ทุกครั้งที่ล็อกอิน" ถูกตีความว่า "ทุกครั้งที่คอมโพเนนต์ mount (โหลด/รีเฟรชหน้า /shop)" เพราะโค้ดไม่มี hook เฉพาะเหตุการณ์ login ตรงนี้ ถ้าต้องการผูกกับ auth event จริงให้อ่าน `useAuthStore((s)=>s.customer)` แล้ว key counter ตาม user id (แผนนี้ทำไว้แล้ว)
- localStorage เลือกเพื่อให้คงอยู่หลังปิดเบราว์เซอร์ (วนจริงข้ามล็อกอินครั้งถัดไป); sessionStorage เก็บเฉพาะ dismissal ต่อการ์ด (เดิม)
- "ขนาดตามรูป" = ใช้ `object-fit: contain` + `height: auto` ให้การ์ดสูงตามสัดส่วนภาพ ไม่บีบครอป ถ้าภาพแอดมินเป็นแนวตั้งการ์ดจะสูง ถ้าแนวนอนการ์ดจะกว้างขึ้นตามสัดส่วน (จำกัด max-height กันล้นจอ)
