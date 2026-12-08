# Plan: จัดระเบียบแท็บแอดมิน — ย้าย 🎭 Theater Control และ 🔥 เมนูยอดนิยม ไปแท็บใหม่ "เมนูยอดนิยมและเธียเตอร์"

## เป้าหมาย
ย้ายเซ็กชัน **🎭 ควบคุมเมนูที่จะโชว์ในเธียเตอร์** และ **🔥 เมนูยอดนิยม (หน้าแรก)** ออกจาก `AdminProducts` ไปอยู่ในแท็บใหม่ **เมนูยอดนิยมและเธียเตอร์** เป็นแท็บสุดท้าย และเรียงลำดับแท็บใหม่เป็น:
1. 🍽️ เมนู/สินค้า
2. 📅 ตารางเมนูรอบพิเศษ
3. ➕➕ แอดออน & อัพเซล
4. เมนูยอดนิยมและเธียเตอร์ (แท็บใหม่)

---

## ไฟล์ที่ต้องแก้ไข

### 1. สร้างคอมโพเนนต์ใหม่: `src/components/admin/HomeTheaterManager.tsx`
- รวม `TheaterMenuControl` + `HomePopularManager` ในไฟล์เดียว
- Props: `products: Product[]`, `categories: ProductCategory[]` (ส่งจาก MenuHub)
- Export เป็น default component

### 2. แก้ไข `src/components/admin/AdminHubs.tsx` — MenuHub
- Import `HomeTheaterManager` ใหม่
- เปลี่ยนลำดับ tabs เป็น:
  ```ts
  tabs: [
    { key: 'products', label: 'เมนู/สินค้า', icon: '🍽️', render: () => <AdminProducts /> },
    { key: 'schedule', label: 'ตารางเมนูรอบพิเศษ', icon: '📅', render: () => <AdminMenuSchedule /> },
    { key: 'addons', label: '➕➕ แอดออน & อัพเซล', icon: '➕', render: () => <AddonUpsellManager /> },
    { key: 'home-theater', label: 'เมนูยอดนิยมและเธียเตอร์', icon: '🎭', render: () => <HomeTheaterManager products={products} categories={categories} /> },
  ]
  ```
- **สังเกต**: ต้องส่ง `products` และ `categories` ให้ `HomeTheaterManager` → ต้องเพิ่ม state ใน MenuHub หรือยกไปดึงในคอมโพเนนต์ใหม่เลย (แนะนำ: ดึงใน HomeTheaterManager เอง เพื่อไม่ให้ MenuHub ซับซ้อน)

### 3. แก้ไข `src/pages/admin/AdminProducts.tsx`
- **ลบ import**: `HomePopularManager`, `TheaterMenuControl`
- **ลบ JSX**: `<TheaterMenuControl products={products} />` และ `<HomePopularManager products={products} categories={adminCats} />`
- เก็บส่วนอื่นๆ ไว้เหมือนเดิม (form, categories, product list, etc.)

### 4. แก้ไข `src/lib/adminUi.ts` — Nav label
- ปัจจุบัน: `{ to: '/admin/products', label: 'เมนูและตารางเมนู', icon: '🍽️' }`
- เปลี่ยน label เป็น: `'เมนูและตารางเมนู'` (คงเดิมได้ เพราะยังครอบคลุมเมนู/ตาราง/แอดออน/หน้าแรก)
- **ไม่ต้องเพิ่ม nav item ใหม่** เพราะยังอยู่หน้า `/admin/products` เดียวกัน (แค่เปลี่ยนแท็บภายใน)

### 5. แก้ไข test: `src/__tests__/theaterMenuControl.test.ts`
- Test เดิมเช็กว่า `TheaterMenuControl` อยู่ใน `AdminProducts` → **ลบ test นี้ออก** หรือแก้ให้เช็กใน `HomeTheaterManager` แทน
- Test `HomePage ไม่มี control` คงเดิม
- Test CSS toggle คงเดิม

---

## ขั้นตอนการทำงาน (ลำดับสำคัญ)

1. **สร้าง `HomeTheaterManager.tsx`** ใหม่ — copy logic จาก `TheaterMenuControl` + `HomePopularManager` มารวม
2. **แก้ `AdminHubs.tsx`** — เพิ่ม tab ใหม่, เปลี่ยนลำดับ, import ใหม่
3. **แก้ `AdminProducts.tsx`** — ลบ import และ JSX ของ 2 component ที่ย้าย
4. **แก้ `adminUi.ts`** — label (ถ้าต้องการ)
5. **แก้ `theaterMenuControl.test.ts`** — อัปเดต test
6. **รัน verification**:
   - `npm run lint` — ต้องผ่าน
   - `npx tsc --noEmit` — ต้องผ่าน
   - `npm run build` — ต้องผ่าน
   - `npm run test` — ต้องผ่านทั้งหมด (รวม test ใหม่)

---

## ข้อควรระวัง / Edge Cases

| เรื่อง | การจัดการ |
|--------|-----------|
| `HomeTheaterManager` ต้องการ `products` และ `categories` | ให้ดึงข้อมูลเองภายในคอมโพเนนต์ (ใช้ `getProducts`, `getCategoriesAdmin`) เพื่อไม่ให้ `MenuHub` ต้องจัดการ state เพิ่ม |
| `TheaterMenuControl` ใช้ `products` prop สำหรับแสดงรายการเมนูทั้งหมด | ใน `HomeTheaterManager` ให้ดึง `products` ใหม่เอง (เหมือน `AddonUpsellManager` ทำ) |
| `HomePopularManager` ใช้ `categories` prop สำหรับ dropdown จัดกลุ่ม | ใน `HomeTheaterManager` ให้ดึง `categories` ใหม่เอง (ใช้ `getCategoriesAdmin`) |
| URL deep-link `?tab=` | `HubShell` รองรับอยู่แล้ว — tab ใหม่ `home-theater` จะทำงานอัตโนมัติ |
| localStorage `bmb-hub-menu` | จะจำ tab ล่าสุดได้อัตโนมัติ (HubShell ใช้ storageKey เดิม) |
| Role-based nav (`navGroupsForRole`) | ไม่ต้องแก้ — ยังใช้ route `/admin/products` เดียวกัน |

---

## Validation Checklist

- [ ] แท็บแสดง 4 แท็บตามลำดับที่กำหนด
- [ ] แท็บ "เมนูยอดนิยมและเธียเตอร์" โหลดข้อมูล Theater และ Popular ได้ถูกต้อง
- [ ] Toggle เปิด/ปิด Theater ทำงาน (บันทึกลง portfolio)
- [ ] เมนูยอดนิยม: เพิ่ม/ลบ/เรียง/เปิด-ปิด/เปลี่ยนรูป ทำงาน
- [ ] บันทึกเมนูยอดนิยม + ข้อความหน้าเว็บ ได้
- [ ] แท็บ "เมนู/สินค้า" ไม่มี Theater/Popular sections แล้ว
- [ ] Deep-link `?tab=home-theater` เปิดแท็บใหม่ได้
- [ ] Refresh หน้า แท็บค้างไว้ถูกต้อง (localStorage)
- [ ] ทุก test ผ่าน (รวม test ที่อัปเดต)
- [ ] Lint, typecheck, build ผ่าน

---

## ไฟล์ที่เกี่ยวข้อง (สำหรับ reference)

| ไฟล์ | บทบาท |
|------|-------|
| `src/components/admin/AdminHubs.tsx` | MenuHub tabs definition |
| `src/pages/admin/AdminProducts.tsx` | หน้าจัดการเมนูหลัก (จะลบ Theater/Popular ออก) |
| `src/components/home/TheaterMenuControl.tsx` | ควบคุมเมนูเธียเตอร์ (ย้ายไป HomeTheaterManager) |
| `src/components/admin/HomePopularManager.tsx` | จัดการเมนูยอดนิยม (ย้ายไป HomeTheaterManager) |
| `src/lib/adminUi.ts` | Admin nav groups (label) |
| `src/__tests__/theaterMenuControl.test.ts` | Test ที่ต้องอัปเดต |

---

## หมายเหตุ
- **ไม่สร้างไฟล์ซ้ำ** — ใช้ logic เดิมจาก `TheaterMenuControl` และ `HomePopularManager` รวมใน `HomeTheaterManager`
- **ไม่เปลี่ยน API/backend** — frontend reorganization เท่านั้น
- **ไม่กระทบหน้าลูกค้า** — admin-only UI change