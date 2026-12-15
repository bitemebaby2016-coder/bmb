// Regression (UXSWEEP P0-1 / R210): ปุ่มใต้การ์ดสินค้า /admin/products ห้ามเกยข้ามใบ
// Owner screenshot (iPad Pro 13 · 1032×1376): แถวปุ่ม QR/แก้ไข/จัดเก็บ/ลบ ของแต่ละการ์ด
// ล้นออกไปทับการ์ดข้างเคียงทุกแถว — ต้นเหตุ: lg:grid-cols-3 + sidebar 256px ทำให้การ์ด
// เหลือ ~237px แต่แถวปุ่ม .btn เต็ม 4 ปุ่มต้องการ ~390px
// Fix: 3 คอลัมน์เฉพาะ ≥1536px (2xl) + แถวปุ่ม grid 2x2 ปุ่ม btn-sm
// สเปกนี้ตรวจเรขาคณิตจริงบนเบราว์เซอร์: ปุ่มทุกปุ่มต้องอยู่ในกรอบการ์ดตัวเอง ไม่ซ้อนกัน
// และจำนวนคอลัมน์ตรงสเปกแต่ละขนาดจอ — read-only: login + browse เท่านั้น ไม่มี mutation
// Prereq: dev server บน baseURL เดียวกับ admin-shell-mobile.spec (5199)
//   npm run dev -- --port 5199 --host 127.0.0.1
import { test, expect, chromium, type Browser, type Page, type StorageState } from '@playwright/test'
import * as fs from 'fs'
import * as path from 'path'

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:5199'

function loadTestAdmin(): { email: string; password: string } {
  try {
    const text = fs.readFileSync(path.join(process.cwd(), 'supabase', 'secrets.local.env'), 'utf8')
    const out: Record<string, string> = {}
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
      if (m && m[2]) out[m[1]] = m[2]
    }
    return { email: out.BMB_TEST_ADMIN_EMAIL || '', password: out.BMB_TEST_ADMIN_PASSWORD || '' }
  } catch {
    return { email: '', password: '' }
  }
}

async function login(page: Page): Promise<void> {
  const demo = { email: 'admin@bmb.co.th', password: 'admin123' }
  const testAdmin = loadTestAdmin()
  for (const creds of [testAdmin, demo]) {
    if (!creds.email) continue
    await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 45000 })
    await page.locator('input[type=email]').fill(creds.email)
    await page.locator('input[type=password]').fill(creds.password)
    await page.locator('button:has-text("เข้าสู่ระบบ"), button[type=submit]').first().click({ timeout: 8000 })
    try {
      await page.waitForFunction(() => !document.querySelector('input[type=password]'), null, { timeout: 15000 })
      return
    } catch { /* try next credential set */ }
  }
  throw new Error('login failed with demo and test-admin credentials')
}

let browser: Browser
let state: StorageState
test.beforeAll(async () => {
  try { browser = await chromium.launch({ headless: true, channel: 'msedge' }) }
  catch { browser = await chromium.launch({ headless: true }) }
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'th-TH' })
  const page = await ctx.newPage()
  await login(page)
  await page.goto(BASE + '/admin/products', { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForSelector('[data-testid^="admin-delete-product-"]', { timeout: 30000 })
  state = await ctx.storageState()
  await ctx.close()
})
test.afterAll(async () => { await browser?.close() })

interface CardGeom {
  cardLeft: number
  cardRight: number
  cardTop: number
  buttons: Array<{ left: number; right: number; top: number; bottom: number; label: string }>
}

async function measureCards(page: Page): Promise<CardGeom[]> {
  return page.evaluate(() => {
    const delBtns = Array.from(document.querySelectorAll('[data-testid^="admin-delete-product-"]'))
    return delBtns.map((del) => {
      const card = del.closest('.card') as HTMLElement | null
      const cr = card!.getBoundingClientRect()
      const buttons = Array.from(card!.querySelectorAll('button'))
        .filter((b) => b.offsetParent !== null)
        .map((b) => {
          const r = b.getBoundingClientRect()
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, label: (b.textContent || '').trim().slice(0, 20) }
        })
      return { cardLeft: cr.left, cardRight: cr.right, cardTop: cr.top, buttons }
    })
  })
}

function overlaps(a: CardGeom['buttons'][number], b: CardGeom['buttons'][number]): boolean {
  return a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
}

const viewports = [
  { name: 'iPad Pro 13 portrait 1032x1376 (ภาพ Owner)', width: 1032, height: 1376, firstRowCols: 2 },
  { name: 'มือถือ 390x844', width: 390, height: 844, firstRowCols: 1 },
  { name: 'เดสก์ท็อป 1920x1080', width: 1920, height: 1080, firstRowCols: 3 },
]

for (const vp of viewports) {
  test(`/admin/products @ ${vp.name}: ปุ่มอยู่ในการ์ด ไม่เกยใบข้าง ไม่ซ้อนกัน`, async () => {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, locale: 'th-TH', storageState: state })
    const page = await ctx.newPage()
    await page.goto(BASE + '/admin/products', { waitUntil: 'domcontentloaded', timeout: 45000 })
    await page.waitForSelector('[data-testid^="admin-delete-product-"]', { timeout: 30000 })

    const cards = await measureCards(page)
    expect(cards.length, 'ต้องมีอย่างน้อย 3 การ์ดให้ตรวจ').toBeGreaterThanOrEqual(3)

    // คอลัมน์แถวแรกตรงสเปก (นับการ์ดที่ top เท่ากัน ±4px กับใบแรก)
    const firstRow = cards.filter((c) => Math.abs(c.cardTop - cards[0].cardTop) <= 4).length
    expect(firstRow, `แถวแรกต้องมี ${vp.firstRowCols} คอลัมน์`).toBe(vp.firstRowCols)

    for (const [i, card] of cards.entries()) {
      expect(card.buttons.length, `การ์ดใบที่ ${i} ต้องมีปุ่มควบคุม`).toBeGreaterThanOrEqual(4)
      for (const b of card.buttons) {
        expect(b.left, `ปุ่ม "${b.label}" ใบที่ ${i} ห้ามยื่นซ้ายออกนอกการ์ด`).toBeGreaterThanOrEqual(card.cardLeft - 1)
        expect(b.right, `ปุ่ม "${b.label}" ใบที่ ${i} ห้ามยื่นขวาเกยใบข้าง`).toBeLessThanOrEqual(card.cardRight + 1)
      }
      for (let x = 0; x < card.buttons.length; x += 1) {
        for (let y = x + 1; y < card.buttons.length; y += 1) {
          expect(overlaps(card.buttons[x], card.buttons[y]), `ปุ่ม "${card.buttons[x].label}" ทับ "${card.buttons[y].label}" ใบที่ ${i}`).toBe(false)
        }
      }
      // ปุ่มแตะได้ไม่ต่ำกว่า 44px ทั้งกว้าง/สูง
      for (const b of card.buttons) {
        expect(b.right - b.left, `ปุ่ม "${b.label}" ใบที่ ${i} กว้างขั้นต่ำ 44px`).toBeGreaterThanOrEqual(44)
        expect(b.bottom - b.top, `ปุ่ม "${b.label}" ใบที่ ${i} สูงขั้นต่ำ 44px`).toBeGreaterThanOrEqual(44)
      }
    }

    // แถวหัวข้อเมนู (หมวดหมู่): ปุ่มต้องอยู่ในจอและไม่ถูกบีบแคบกว่า 44px (บั๊ก P0-1b ที่พบจากสเปกนี้รอบแรก)
    const catBtns = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-testid^="admin-delete-category-"]')).map((b) => {
        const r = b.getBoundingClientRect()
        return { right: r.right, width: r.width }
      }))
    expect(catBtns.length, 'ต้องมีแถวหัวข้อเมนูให้ตรวจ').toBeGreaterThanOrEqual(1)
    for (const b of catBtns) {
      expect(b.right, 'ปุ่มลบหัวข้อห้ามยื่นพ้นขอบจอ').toBeLessThanOrEqual(vp.width + 1)
      expect(b.width, 'ปุ่มลบหัวข้อห้ามถูกบีบต่ำกว่า 44px').toBeGreaterThanOrEqual(44)
    }

    // ไม่มี horizontal overflow ระดับเอกสาร
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, 'scrollWidth ห้ามเกินความกว้างจอ').toBeLessThanOrEqual(1)

    await ctx.close()
  })
}
