# BMB — HANDOFF NEXT SESSION (2026-11-29)

> เอกสารนี้สรุปสิ่งที่ทำในเซสซั่น 2026-11-28→29 + ปัญหาที่ค้าง + แนวทางที่ต้องคุยต่อ
> เพื่อไม่ให้หลุดบริบทเมื่อเปิดแชทใหม่ อ่านไฟล์นี้ก่อนเริ่มงาน

---

## 1. สิ่งที่ทำเสร็จแล้วในเซสซั่นนี้ (R136 + R137 — PUSHED `17e4f12`)

### R136 — Header โลโก้/ชื่อ + ฮีโร่หน้าแรก (ตัดฮาร์ดโค้ด) + แก้แท็บแบรนด์ stuck
- `Header.tsx` เคยฮาร์ดโค้ด `/Head Logo.webp` + "Bite Me Baby" → ดึง `brandLogoUrl`/`brandName` จาก platform config แทน
- ข้อความ hero (kicker/headline/subheadline/cta) ย้ายไป `business_settings.hero_config` (ห้ามฮาร์ดโค้ดใน `FoodTheater.tsx`)
- เพิ่ม `HeroSettingsPage` (แท็บ "🎭 ฮีโร่หน้าแรก" ในตั้งค่าร้าน) + รูป hero ใหญ่ตัวเดียว
- **แก้ `AdminBrands` stuck:** เดิม import `useEffect` แต่ไม่เรียก → `loading` ค้าง true → แท็บ "องค์กรและแบรนด์" กดอะไรไม่ตอบ → เพิ่ม `useEffect(() => { void loadAll() }, [])`

### R137 — ไอคอน "B" สีส้ม → โลโก้จริง
- `lib/runtimeBrandIcons.ts` + `components/RuntimeBrandIcons.tsx` ตั้ง favicon/apple-touch-icon/PWA manifest (blob) ตาม `brandLogoUrl` ตอน runtime
- `index.html` default ไอคอน = `/Head Logo.webp`
- แก้โลโก้ที่ "องค์กรและแบรนด์" ครั้งเดียว → ทุกไอคอนอัปเดตตาม ไม่ต้อง rebuild

### Gates ล่าสุด (ผ่านจริง 4/4)
- lint 0 · vitest **264 files/3,060 tests** 0 fail · tsc+build 0 · PUSHED `17e4f12`

---

## 2. โมเดลข้อมูล (ยืนยันจากโค้ด + migration แล้ว)

```
platform (ระบบหลัก Bite Me Baby)
 └── tenant-bmb-001 "Bite Me Baby"   ← องค์กรหลัก / ร้านค้าเดียวที่เปิดใช้จริง
       ├── brand ค่าเริ่มต้น (โลโก้ ชื่อแสดง สีธีม)   ← แก้ในแท็บ "แบรนด์"
       └── branch-bkk-central "สาขาหลัก" (รัศมีจัดส่ง+เวลาเปิด) ← แก้ใน "ตั้งค่าร้าน → สาขา"
```

| ชั้น | ตาราง | ปัจจุบัน | แก้ที่ไหน | ใครแก้ได้ |
|---|---|---|---|---|
| องค์กร/Tenant | `tenants` | `tenant-bmb-001` เดียว | องค์กรและแบรนด์ → แท็บ องค์กร/ร้านค้า | platform admin (`is_platform`) |
| สาขา/Branch | `branches` | `branch-bkk-central` (is_default) | ตั้งค่าร้าน → สาขา | แอดมินร้าน |
| แบรนด์/Brand | `brands` | ค่าเริ่มต้นของ tenant-bmb-001 | องค์กรและแบรนด์ → แท็บ แบรนด์ | platform admin |

**หลักฐาน:** `062_backfill_tenants.sql` (สร้าง tenant-bmb-001) · `095_seed_production_data.sql` (seed branch-bkk-central) · `073_brand_seeding.sql` (seed brand)

**สรุปคำถามที่ถาม:**
- เราเป็น `tenant-bmb-001` ใช่ไหม → **ใช่** (single tenant)
- branches ไม่มี → **ผิด** มี `branch-bkk-central` แล้ว (แต่ UI แยกอยู่ที่ตั้งค่าร้าน)
- แบรนด์ที่แอดมินปรับ = brands ของ tenant-bmb-001 → **ใช่**
- แยกเรากับผู้เช่ายังไง → ยังไม่มีผู้เช่าอื่นเปิดจริง มี tenant เดียว โครงสร้าง multi-tenant เขียนไว้แต่ยังไม่เปิดให้สมัคร

---

## 3. ปัญหาค้าง: กด "+ สร้าง Tenant" แล้วเงียบ (ไม่มีฟอร์มเด้ง)

### สาเหตุจริง (ยืนยันจากโค้ด)
- `src/lib/adminTenantContext.ts` มี `setPlatformAdminScope()` แต่ **ไม่มีที่ไหนในทั้งโปรเจกต์เรียกใช้** (grep ยืนยัน: มีแค่นิยามใน store ไม่มี caller)
- `isAdminScopePlatform` จึงค้าง `false` ตลอด
- `src/pages/admin/AdminTenants.tsx` บรรทัด 74:
  ```tsx
  <button onClick={()=>setShowForm(true)} disabled={!isAdminScopePlatform}>+ สร้าง Tenant</button>
  ```
  → ปุ่ม **disabled** เพราะ `isAdminScopePlatform=false` → คลิกแล้ว `onClick` ไม่ทำงาน → ไม่มีฟอร์มเด้ง = "เงียบ"
- ปุ่ม "แก้ไข"/"ปิดใช้งาน" ก็ซ่อนด้วย `{isAdminScopePlatform && ...}` (บรรทัด 85)

### ทำไม admin login ยังเป็น false
- `probeProfileRole()` (authStore.ts) ดึงแค่ `profiles.role` ไม่ดึง `is_platform`
- ไม่มีจุดไหน map `is_platform` → `setPlatformAdminScope(true)`
- ผู้ใช้เป็น admin (role=admin) แต่ `is_platform` flag ไม่เคยถูกอ่านเข้าฝั่ง client

### ข้อผิดพลาด BAD_REQUEST ที่เห็น
- ถ้าปุ่มกดได้ (หลังแก้) แล้วกรอกข้อมูลไม่ครบ → `tenant_create_admin` โยน `BAD_REQUEST: name and slug required.`
- แต่ตอนนี้ผู้ใช้ "กดปุ่มไม่ขึ้น ยังไม่ได้พิมพ์อะไร" = ฟอร์มไม่เปิด (disabled) ไม่ใช่ปัญหา validation

---

## 4. แนวทางปรับปรุง (ต้องคุยต่อ — ยังไม่ได้ลงมือ)

### A. แก้ "+Tenant เงียบ" (เร่งด่วน)
1. อ่าน `profiles.is_platform` ตอน admin probe แล้วเรียก `setPlatformAdminScope(isPlatform)`
   - ขยาย `probeProfileRole()` คืน `{ role, isPlatform }` หรือเพิ่ม probe แยก
   - เรียก `setPlatformAdminScope()` ใน `AdminRoute` effect (App.tsx)
2. ถ้าไม่มีสิทธิ์ ให้แสดงข้อความชัดเจนแทนปุ่ม disabled เงียบ (เช่น "ต้องมีสิทธิ์ platform admin")

### B. แยก UI ให้ชัด (ที่ผู้ใช้สับสน)
- ปัจจุบันสองแท็บใต้ "องค์กรและแบรนด์": "องค์กร/ร้านค้า" (tenants) vs "แบรนด์" (brands) → ป้ายชื่นคล้ายกัน ผู้ใช้สับสน
- ฟอร์มสร้าง tenant (ชื่อ/ชื่อย่อ/สถานะ) ต่างจากฟอร์มแบรนด์ (ชื่อแสดง/โลโก้/สโลแกน/Tenant) → คลิกผิดแท็บแล้วงง
- ข้อเสนอ: เปลี่ยนป้ายแท็บให้ชัด ("องค์กร (Tenant)" / "แบรนด์ (Brand)") + แยกปุ่มสร้างให้คนละสี/ข้อความ + เพิ่มส่วน "สาขา (Branch)" ให้เห็นชัด

### C. คำถามที่ต้องตัดสินใจในแชทหน้า
1. ต้องการสร้าง tenant ใหม่จริงไหม หรือยังใช้ tenant-bmb-001 เดียว? (ถ้ายังไม่เปิดผู้เช่า อาจซ่อนปุ่มสร้าง tenant ไว้ก่อน)
2. ถ้าจะเปิด multi-tenant ให้ผู้เช่าสมัคร ต้องมี flow: สมัคร → สร้าง brand ค่าเริ่มต้น → ผูกสาขา → โดเมน/ธีม
3. ผู้ใช้ปัจจุบัน (admin) ควรมี `is_platform=true` ไหม? ต้องเช็คใน DB ว่า profile ที่ login ตั้ง `is_platform` ไว้หรือยัง

---

## 5. วิธีเช็คด่วนในแชทหน้า
- เปิด Supabase → Table `profiles` → ดูแถวของผู้ใช้ admin ที่ login → เช็คคอลัมน์ `is_platform` = true/false
- ถ้า `is_platform=false` → เป็นเหตุผล + ต้องแก้ทั้งฝั่ง DB (set true) และ client (อ่านเข้า store)
- ทดสอบ: หลังแก้ → เปิด `/admin/tenants` → ปุ่ม `+ สร้าง Tenant` ควรกดได้ → ฟอร์มเด้ง → กรอก → บันทึกได้

---

## 6. ไฟล์ที่เกี่ยวข้อง (สำหรับผู้ที่จะแก้ต่อ)
- `src/lib/adminTenantContext.ts` — store (มี setPlatformAdminScope แต่ไม่มี caller)
- `src/pages/admin/AdminTenants.tsx` — ปุ่ม disabled บรรทัด 74
- `src/store/authStore.ts` — probeProfileRole (ดึงแค่ role)
- `src/App.tsx` — AdminRoute effect (จุดที่ควรเรียก setPlatformAdminScope)
- `supabase/migrations/079_tenant_crud_rpc_and_rls.sql` — tenant_create_admin RPC
- `docs/BMB_MASTER_STATUS.md` / `BMB_WORK_QUEUE.md` — canonical docs (มี R136/R137 แล้ว)