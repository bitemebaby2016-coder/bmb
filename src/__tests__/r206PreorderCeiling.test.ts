// ============================================
// R206 — เพดานเมนูพรีออเดอร์ต่อวัน ตั้งค่าได้ 1–7 (order_policy.preorder_menus_per_day)
// Source contracts: UI เตือนสด + ไม่มีกฎเป๊ะ-2 ตกค้างในจุดที่ R206 แทนที่
// พฤติกรรม publish (mock mirror/server) เทสต์ใน menuSchedule.test.ts + contracts_256
// ============================================

import { describe, it, expect } from 'vitest'
import adminMenuScheduleSrc from '../pages/admin/AdminMenuSchedule.tsx?raw'
import bmbMenuScheduleSrc from '../lib/bmbMenuSchedule.ts?raw'
import supabaseMockSrc from './helpers/supabaseMock.ts?raw'
import { ORDER_POLICY_DEFAULTS, ORDER_POLICY_FIELDS, normalizeOrderPolicy, validateOrderPolicy } from '../lib/orderPolicy'

describe('R206 · order_policy field (ตั้งค่าเพดาน 1–7)', () => {
  it('default 2 และ field ผูกช่วง 1–7', () => {
    expect(ORDER_POLICY_DEFAULTS.preorder_menus_per_day).toBe(2)
    const f = ORDER_POLICY_FIELDS.find((x) => x.key === 'preorder_menus_per_day')
    expect(f).toBeTruthy()
    expect(f!.min).toBe(1)
    expect(f!.max).toBe(7)
  })

  it('normalize: ขาด/พัง/เกินช่วง -> default 2, ค่าถูกต้องคงไว้', () => {
    expect(normalizeOrderPolicy({}).preorder_menus_per_day).toBe(2)
    expect(normalizeOrderPolicy({ preorder_menus_per_day: 99 }).preorder_menus_per_day).toBe(2)
    expect(normalizeOrderPolicy({ preorder_menus_per_day: 'มี7' }).preorder_menus_per_day).toBe(2)
    expect(normalizeOrderPolicy({ preorder_menus_per_day: 5 }).preorder_menus_per_day).toBe(5)
  })

  it('validate: 8 รายการต้องถูกปฏิเสธพร้อมช่วง 1–7', () => {
    const err = validateOrderPolicy({ ...ORDER_POLICY_DEFAULTS, preorder_menus_per_day: 8 })
    expect(err).toContain('1–7')
  })
})

describe('R206 · AdminMenuSchedule UI (เตือนเมื่อเกินเพดาน)', () => {
  it('มีแถบนับ draft สด + กล่องเตือน schedule-over-ceiling อ่านเพดานจาก state menusPerDay', () => {
    expect(adminMenuScheduleSrc).toContain('schedule-draft-count')
    expect(adminMenuScheduleSrc).toContain('schedule-over-ceiling')
    expect(adminMenuScheduleSrc).toContain('เกินเพดาน {menusPerDay}')
    expect(adminMenuScheduleSrc).toContain('clampMenusPerDay(policy.preorder_menus_per_day)')
    expect(adminMenuScheduleSrc).toContain('checkPublishReady(rows, isProductValid, menusPerDay)')
  })

  it('week strip ใช้ {rows}/{menusPerDay} — ไม่มี "/2" ตายตัวและไม่มีหัวข้อเลือก 2 เมนูเหลืออยู่', () => {
    expect(adminMenuScheduleSrc).toContain('{d.rows}/{menusPerDay}')
    expect(adminMenuScheduleSrc).not.toContain('{d.rows}/2')
    expect(adminMenuScheduleSrc).not.toContain('เลือก 2 เมนู')
    expect(adminMenuScheduleSrc).not.toContain('exactly 2')
  })
})

describe('R206 · lib + mock mirror ตรงกฎเพดาน (ไม่มี exactly-2 ตกค้าง)', () => {
  it('bmbMenuSchedule: clamp helper + reason เกินเพดาน', () => {
    expect(bmbMenuScheduleSrc).toContain('export function clampMenusPerDay')
    expect(bmbMenuScheduleSrc).toContain('PREORDER_MENUS_PER_DAY_MAX = 7')
    expect(bmbMenuScheduleSrc).toContain('เกินเพดาน ${ceiling} เมนู/วัน')
    expect(bmbMenuScheduleSrc).not.toContain('ต้องมี exactly 2 เมนู')
  })

  it('supabaseMock: อ่านเพดานจาก business_settings และ valid ต้องเท่าจำนวนแถวทั้งหมด', () => {
    expect(supabaseMockSrc).toContain("find((s: any) => s.key === 'order_policy')")
    expect(supabaseMockSrc).toContain('(max ${ceiling} per day)')
    expect(supabaseMockSrc).toContain('validCount !== rows.length')
    expect(supabaseMockSrc).not.toContain('exactly 2 required')
  })
})
