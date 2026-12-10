// Regression: admin shell must render on phone/tablet (<1024px).
// Bug history: AdminNav shell was a single flex ROW at every width — the
// mobile trigger bar (w-full) sat beside `flex-1` content (basis 0%), free
// space = 0, so content collapsed to 0px and admin rendered nothing below lg.
// Fix: flex-col lg:flex-row + content lg:flex-1 (AdminNav.tsx), HubShell px-4 lg:px-0.
// Prereq: dev server on the configured baseURL, e.g.
//   npm run dev -- --port 5199 --host 127.0.0.1
// Read-only: login + browse only, no mutations.
import { test, expect, chromium, type Browser, type Page, type StorageState } from '@playwright/test'
import * as fs from 'fs'
import * as path from 'path'

// 127.0.0.1 (not localhost): matches the proven QA path (adminMobileQa.cjs);
// Vite is bound to 127.0.0.1 in the documented dev command below.
const BASE = 'http://127.0.0.1:5199'

function loadTestAdmin(): { email: string; password: string } {
  try {
    // process.cwd() = project root (specs are transpiled; __dirname is unreliable there)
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
  const demo = { email: 'admin@bmb.co.th', password: 'admin123' } // displayed on /login (see prodAuditPhase4.cjs)
  const testAdmin = loadTestAdmin()
  // Test-admin FIRST: demo creds are rejected by this Supabase project
  // (verified 2026-12-10), and every failed password attempt counts toward
  // auth rate limits — don't burn one on demo before the working account.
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
  // Login ONCE and share the session (repeated password logins trip Supabase
  // auth rate limits when specs run back-to-back — same pattern as adminMobileQa.cjs).
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'th-TH' })
  const page = await ctx.newPage()
  await login(page)
  await page.goto(BASE + '/admin', { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForSelector('[data-testid="admin-shell"]', { timeout: 30000 })
  state = await ctx.storageState()
  await ctx.close()
})
test.afterAll(async () => { await browser?.close() })

async function shellBoxes(page: Page) {
  return page.evaluate(() => {
    const rect = (el: Element | null) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, w: r.width, h: r.height, display: getComputedStyle(el).display }
    }
    const shell = document.querySelector('[data-testid="admin-shell"]')
    const sidebar = document.querySelector('[data-testid="admin-sidebar"]')
    const triggerBtn = document.querySelector('[data-testid="admin-drawer-trigger"]')
    const triggerBar = triggerBtn ? triggerBtn.parentElement!.parentElement : null
    let content: Element | null = null
    if (shell) {
      const kids = [...shell.children].filter((c) => getComputedStyle(c).position !== 'fixed')
      content = kids[kids.length - 1]
    }
    return { shell: rect(shell), sidebar: rect(sidebar), triggerBar: rect(triggerBar), content: rect(content) }
  })
}

test('phone 390px: content full-width under trigger bar, hub title not clipped', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'th-TH', storageState: state })
  const page = await ctx.newPage()
  await page.goto(BASE + '/admin/orders', { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForSelector('[data-testid="admin-shell"]', { timeout: 30000 })
  await page.waitForTimeout(1000)

  await expect(page.locator('[data-testid="admin-sidebar"]')).toBeHidden()
  await expect(page.locator('[data-testid="admin-drawer-trigger"]')).toBeVisible()

  const b = await shellBoxes(page)
  expect(b.content, 'content box exists').toBeTruthy()
  expect(b.content!.w, 'content width ≈ viewport (not crushed to 0px)').toBeGreaterThan(366)
  expect(b.triggerBar, 'trigger bar exists').toBeTruthy()
  expect(b.content!.y, 'content stacks below trigger bar').toBeGreaterThanOrEqual(b.triggerBar!.y + b.triggerBar!.h - 1)

  // HubShell title must not be clipped at the left edge (px-4 on small screens)
  const titleBox = await page.locator('[data-testid="admin-hub-bmb-hub-orders"] h1').first().boundingBox()
  expect(titleBox, 'hub title visible').toBeTruthy()
  expect(titleBox!.x, 'hub title inset from edge').toBeGreaterThanOrEqual(8)
  await ctx.close()
})

test('phone 390px: drawer opens via trigger, closes via Esc and backdrop', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'th-TH', storageState: state })
  const page = await ctx.newPage()
  await page.goto(BASE + '/admin', { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForSelector('[data-testid="admin-drawer-trigger"]', { timeout: 30000 })

  await page.locator('[data-testid="admin-drawer-trigger"]').click()
  await expect(page.locator('[data-testid="admin-drawer"]')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(page.locator('[data-testid="admin-drawer"]')).toHaveCount(0)

  await page.locator('[data-testid="admin-drawer-trigger"]').click()
  await expect(page.locator('[data-testid="admin-drawer"]')).toBeVisible()
  await page.locator('[data-testid="admin-drawer-backdrop"]').click({ force: true })
  await expect(page.locator('[data-testid="admin-drawer"]')).toHaveCount(0)
  await ctx.close()
})

test('desktop 1280px: sidebar visible, mobile trigger hidden', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'th-TH', storageState: state })
  const page = await ctx.newPage()
  await page.goto(BASE + '/admin', { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.waitForSelector('[data-testid="admin-shell"]', { timeout: 30000 })
  await page.waitForTimeout(1000)

  await expect(page.locator('[data-testid="admin-sidebar"]')).toBeVisible()
  await expect(page.locator('[data-testid="admin-drawer-trigger"]')).toBeHidden()
  const b = await shellBoxes(page)
  expect(b.content!.w, 'desktop content takes remaining width').toBeGreaterThan(800)
  await ctx.close()
})
