// ============================================
// Bite Me Baby — UXSWEEP P0-1 (R210) การ์ดสินค้าแอดมินปุ่มเกยกันข้ามใบ
//   Owner (ภาพ iPad Pro 13 · 1032px · /admin/products): แถวปุ่ม QR/แก้ไข/จัดเก็บ/ลบ
//   ของแต่ละการ์ดล้นออกไปทับการ์ดข้างเคียง
//   ต้นเหตุที่พิสูจน์แล้ว: lg:grid-cols-3 โผล่พร้อม sidebar 256px ที่ 1024px ทำให้การ์ด
//   เหลือ ~237px (inner ~195px) แต่แถวปุ่ม .btn เต็ม 4 ปุ่มต้องการ ~390px min-content
//   แก้: 3 คอลัมน์เฉพาะ ≥1536px (2xl) + แถวปุ่มเป็น grid 2x2 ปุ่ม btn-sm + .btn-sm
//   นิยามจริงใน index.css (เดิม class ตาย ใช้กัน 40+ จุดโดยไม่มี CSS)
// ============================================
import { describe, it, expect } from 'vitest'
import adminProductsSrc from '../pages/admin/AdminProducts.tsx?raw'
import indexCssSrc from '../index.css?raw'

describe('R210 P0-1 — การ์ด /admin/products ไม่เกยกันทุกขนาดจอ', () => {
  it('grid เลื่อน 3 คอลัมน์ไป 2xl (1536px) — ไม่มี lg:grid-cols-3 ที่ชน sidebar อีก', () => {
    expect(adminProductsSrc).toContain('grid-cols-1 md:grid-cols-2 2xl:grid-cols-3')
    // ตรวจที่ className ของ grid การ์ดโดยตรง (คำว่า breakpoint เก่าอาจโผล่ในคอมเมนต์อธิบายได้)
    expect(adminProductsSrc).not.toContain('md:grid-cols-2 lg:grid-cols-3')
    expect(adminProductsSrc).toContain('min-h-[430px] min-w-0')
  })

  it('แถวปุ่มใต้การ์ดเป็น grid 2x2 ปุ่ม btn-sm — อยู่ในใบเดียวทุกขนาดจอ', () => {
    expect(adminProductsSrc).toContain('grid grid-cols-2 gap-2 mt-auto pt-2')
    const rowStart = adminProductsSrc.indexOf('grid grid-cols-2 gap-2 mt-auto pt-2')
    const row = adminProductsSrc.slice(rowStart, rowStart + 1200)
    // ปุ่มทั้ง 4 ต้องเป็น btn-sm (ไม่มี .btn ขนาดเต็มค้างในแถวนี้)
    expect(row).toContain('btn btn-outline btn-sm w-full')
    expect(row).not.toContain('text-sm flex-1')
    // หัวข้อการ์ด+ป้ายสถานะห่อบรรทัดได้ ไม่ดันล้นใบแคบ
    expect(adminProductsSrc).toContain('flex flex-wrap items-center gap-1.5 mb-2')
  })

  it('ปุ่มลบใช้ btn-danger ที่มีนิยามจริง (ไม่ใช่ text-red-500 ที่ .btn-outline ทับอยู่)', () => {
    expect(adminProductsSrc).toContain('btn btn-outline btn-sm btn-danger w-full')
    expect(indexCssSrc).toMatch(/\.btn-danger\s*\{[^}]*#DC2626/)
    expect(indexCssSrc).toMatch(/\.btn-danger:hover\s*\{[^}]*background:\s*#DC2626/)
  })

  it('.btn-sm/.btn-secondary/.btn-warning มีนิยามจริงใน index.css พร้อม touch floor 44px', () => {
    expect(indexCssSrc).toMatch(/\.btn-sm\s*\{[^}]*min-height:\s*44px/)
    expect(indexCssSrc).toMatch(/\.btn-sm\s*\{[^}]*min-width:\s*44px/)
    expect(indexCssSrc).toContain('.btn-secondary {')
    expect(indexCssSrc).toContain('.btn-warning {')
  })
})
