// QR-to-Cart E2E (mobile viewport) — Owner-approved flow 2026-12-12.
// Covers: bare add → /cart, reload ไม่บวกซ้ำ, สแกนซ้ำถามยืนยัน (ยกเลิก/ยืนยัน),
// เมนูที่สอง append ตะกร้าเดิม, เมนูมีแอดออนเปิด builder ก่อน, QR ไม่ถูกต้องไม่แตะตะกร้า,
// Checkout → เพิ่มเมนูอื่น continuity.
// Catalog ถูกจำลองที่ network layer (products/categories/schedule/settings)
// เพื่อไม่ผูกกับข้อมูล production และไม่สร้างออเดอร์จริง — UI/store/handler คือของจริงทั้งหมด
// Prereq: dev server บน baseURL ใน playwright.config.ts (localhost:5199)
import { test, expect, chromium, type Browser, type BrowserContext, type Page } from '@playwright/test'

// 127.0.0.1: matches the proven QA path (admin-shell-mobile.spec.ts) — Vite bound there
const BASE = 'http://127.0.0.1:5199'

function encodeQrParam(id: string): string {
  return Buffer.from(JSON.stringify({ v: 1, id }), 'utf8').toString('base64url')
}

const BARE_A = {
  id: 'qr-test-a', name: 'QR TEST เมนูเอ', price: 79, description: 'test', category_id: 'cat-1',
  image_url: '', is_available: true, is_featured: false, is_preorder: false,
  available_same_day: true, available_preorder: false, prep_minutes: 10, sort_order: 1,
  created_at: '2026-01-01T00:00:00Z', addons: [], archived: false,
  tenant_id: 'tenant-bmb-001', brand_id: 'brand-bmb-main',
}
const BARE_B = { ...BARE_A, id: 'qr-test-b', name: 'QR TEST เมนูบี', sort_order: 2 }
const WITH_ADDON = {
  ...BARE_A, id: 'qr-test-addon', name: 'QR TEST เมนูแอดออน', sort_order: 3,
  addons: [{ id: 'ag-1', name: 'ไข่เพิ่ม', type: 'checkbox', options: ['ไข่ดาว'], max_selections: 1, price: 10, is_active: true }],
}
const UNAVAILABLE = { ...BARE_A, id: 'qr-test-off', name: 'QR TEST ปิดขาย', is_available: false, sort_order: 4 }
const CATALOG = [BARE_A, BARE_B, WITH_ADDON, UNAVAILABLE]

// ctx.route (ไม่ใช่ page.route): request จาก Service Worker ของแอปต้องโดน intercept ด้วย
async function mockCatalog(ctx: BrowserContext): Promise<void> {
  // brands/tenants mock ให้ BrandProvider resolve context (tenant/brand) สำเร็จทันที —
  // ไม่งั้นบน devbrand resolve ช้ากว่า products แบบ instant → cart ที่ restore ถูก context-clear ทิ้งก่อน
  await ctx.route('**/rest/v1/brands*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 'brand-bmb-main', tenant_id: 'tenant-bmb-001', slug: 'bmb', display_name: 'Bite Me Baby', tagline: '', is_published: true, status: 'active', is_default: true, created_at: '2026-01-01T00:00:00Z', theme_tokens: {}, logo_url_icon: null }]) }))
  await ctx.route('**/rest/v1/tenants*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 'tenant-bmb-001', default_brand_id: 'brand-bmb-main' }]) }))
  await ctx.route('**/rest/v1/branches*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
  await ctx.route('**/rest/v1/products*', async (route) => {
    await new Promise((r) => setTimeout(r, 700)) // catalog = network จริงช้ากว่า brand resolve เสมอ (ลำดับ production)
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(CATALOG) })
  })
  await ctx.route('**/rest/v1/product_categories*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 'cat-1', name: 'หมวดทดสอบ', icon: '🍽️', is_active: true, sort_order: 0 }]) }))
  await ctx.route('**/rest/v1/menu_schedule*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
  await ctx.route('**/rest/v1/business_settings*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
  await ctx.route('**/rest/v1/delivery_rounds*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
}

async function storedCart(page: Page): Promise<{ items: Array<{ productId: string; quantity: number }> } | null> {
  const raw = await page.evaluate(() => {
    try { return JSON.parse(window.localStorage.getItem('bmb-cart-v1') || 'null') } catch { return null }
  }) as { items?: Array<{ productId?: string; quantity?: number }> } | null
  if (!raw?.items) return null
  return { items: raw.items.map((i) => ({ productId: String(i.productId ?? ''), quantity: Number(i.quantity ?? 0) })) }
}

let browser: Browser
test.beforeAll(async () => {
  try { browser = await chromium.launch({ headless: true, channel: 'msedge' }) }
  catch { browser = await chromium.launch({ headless: true }) }
})
test.afterAll(async () => { await browser?.close() })

async function newMobilePage() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'th-TH' })
  const page = await ctx.newPage()
  await ctx.addInitScript(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister())).catch(() => undefined)
    }
  })
  await mockCatalog(ctx)
  return { ctx, page }
}

test('bare QR: สแกนเมนูเอ → ลงตะกร้าเดิม + ไป /cart แสดงรายการ', async () => {
  const { ctx, page } = await newMobilePage()
  await page.goto(`${BASE}/shop?add=${encodeQrParam('qr-test-a')}`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForURL('**/cart', { timeout: 30000 })
  await expect(page.getByText('QR TEST เมนูเอ')).toBeVisible()
  await page.waitForTimeout(600) // debounce persist 200ms
  const cart = await storedCart(page)
  expect(cart?.items).toEqual([{ productId: 'qr-test-a', quantity: 1 }])
  await ctx.close()
})

test('reload หลัง add ไม่บวกซ้ำ (param ถูก strip แล้ว)', async () => {
  const { ctx, page } = await newMobilePage()
  await page.goto(`${BASE}/shop?add=${encodeQrParam('qr-test-a')}`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForURL('**/cart', { timeout: 30000 })
  await page.waitForTimeout(900) // รอ debounce persist ลง localStorage ก่อน reload (ไม่งั้น race กับตัวเขียนตะกร้า)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1500)
  const cart = await storedCart(page)
  expect(cart?.items).toEqual([{ productId: 'qr-test-a', quantity: 1 }])
  await ctx.close()
})

test('สแกนซ้ำเมนูเดิม: ถามยืนยัน — ยกเลิกไม่เปลี่ยน, ยืนยัน +1', async () => {
  const { ctx, page } = await newMobilePage()
  await page.goto(`${BASE}/shop?add=${encodeQrParam('qr-test-a')}`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForURL('**/cart', { timeout: 30000 })
  await page.waitForTimeout(900)
  // สแกนซ้ำครั้งที่ 1 → ยกเลิก
  await page.goto(`${BASE}/shop?add=${encodeQrParam('qr-test-a')}`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await expect(page.getByTestId('qr-duplicate-confirm')).toBeVisible({ timeout: 20000 })
  await page.getByTestId('qr-duplicate-cancel').click()
  await page.waitForTimeout(900)
  let cart = await storedCart(page)
  expect(cart?.items).toEqual([{ productId: 'qr-test-a', quantity: 1 }])
  // สแกนซ้ำครั้งที่ 2 → ยืนยัน
  await page.goto(`${BASE}/shop?add=${encodeQrParam('qr-test-a')}`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await expect(page.getByTestId('qr-duplicate-confirm')).toBeVisible({ timeout: 20000 })
  await page.getByTestId('qr-duplicate-confirm-btn').click()
  await page.waitForURL('**/cart', { timeout: 20000 })
  await page.waitForTimeout(600)
  cart = await storedCart(page)
  expect(cart?.items).toEqual([{ productId: 'qr-test-a', quantity: 2 }])
  await ctx.close()
})

test('สแกนเมนูที่สอง append ตะกร้าเดิม (A ยังอยู่ + B เพิ่ม)', async () => {
  const { ctx, page } = await newMobilePage()
  await page.goto(`${BASE}/shop?add=${encodeQrParam('qr-test-a')}`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForURL('**/cart', { timeout: 30000 })
  await page.waitForTimeout(900)
  await page.goto(`${BASE}/shop?add=${encodeQrParam('qr-test-b')}`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForURL('**/cart', { timeout: 30000 })
  await page.waitForTimeout(900)
  const cart = await storedCart(page)
  expect(cart?.items.map((i) => i.productId).sort()).toEqual(['qr-test-a', 'qr-test-b'])
  await ctx.close()
})

test('เมนูมีแอดออน: เปิดตัวเลือกก่อน ยืนยันแล้วจึงลงตะกร้า', async () => {
  const { ctx, page } = await newMobilePage()
  await page.goto(`${BASE}/shop?add=${encodeQrParam('qr-test-addon')}`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  // mode-notice gate (ถ้าขึ้น) → เห็นด้วย — รอให้ modal โผล่จริงก่อนเช็ก (กัน race ตอน mount)
  const noticeBtn = page.getByTestId('order-mode-notice-accept')
  try { await noticeBtn.waitFor({ state: 'visible', timeout: 5000 }); await noticeBtn.click() } catch { /* ไม่ขึ้น = ผ่านต่อได้ */ }
  await expect(page.getByTestId('ob-confirm')).toBeVisible({ timeout: 30000 })
  await page.getByTestId('ob-confirm').click()
  await page.waitForURL('**/cart', { timeout: 20000 })
  await page.waitForTimeout(900)
  const cart = await storedCart(page)
  expect(cart?.items).toEqual([{ productId: 'qr-test-addon', quantity: 1 }])
  await ctx.close()
})

test('QR ไม่ถูกต้อง/เมนูปิดขาย: ไม่แตะตะกร้าและไม่พาไป checkout', async () => {
  const { ctx, page } = await newMobilePage()
  await page.goto(`${BASE}/shop?add=${encodeQrParam('qr-test-a')}`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForURL('**/cart', { timeout: 30000 })
  await page.waitForTimeout(900)
  await page.goto(`${BASE}/shop?add=${encodeQrParam('qr-test-off')}`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForTimeout(2500)
  expect(page.url()).not.toContain('/checkout')
  await page.waitForTimeout(600)
  const cart = await storedCart(page)
  expect(cart?.items).toEqual([{ productId: 'qr-test-a', quantity: 1 }])
  await page.goto(`${BASE}/shop?add=garbage!!!`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForTimeout(2000)
  const cart2 = await storedCart(page)
  expect(cart2?.items).toEqual([{ productId: 'qr-test-a', quantity: 1 }])
  await ctx.close()
})

test('Checkout continuity: /cart → /checkout เห็นปุ่มเพิ่มเมนูอื่น → /menu', async () => {
  const { ctx, page } = await newMobilePage()
  await page.goto(`${BASE}/shop?add=${encodeQrParam('qr-test-a')}`, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForURL('**/cart', { timeout: 30000 })
  await page.waitForTimeout(900)
  await page.getByTestId('go-checkout').click()
  await page.waitForURL('**/checkout', { timeout: 20000 })
  await expect(page.getByTestId('checkout-add-more')).toBeVisible({ timeout: 20000 })
  await page.getByTestId('checkout-add-more').click()
  await page.waitForURL('**/menu', { timeout: 20000 })
  await ctx.close()
})
