'use strict'
// QA (read-only): Admin shell layout on phone/tablet/desktop viewports.
// Verifies the flex-col stacking fix in AdminNav: on <1024px the mobile
// trigger bar must stack ABOVE full-width content (content must not be
// crushed to 0px), tables may scroll inside their own wrappers only.
// Prereq: dev server running (default http://127.0.0.1:5199). No mutations.
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const PROJ = path.join(__dirname, '..')
const BASE = process.env.QA_BASE || 'http://127.0.0.1:5199'
const OUT_DIR = path.join(PROJ, 'e2e', 'qa-admin-mobile')
const REPORT = path.join(PROJ, 'e2e', 'qa-admin-mobile-report.json')

const ROUTES = [
  '/admin', '/admin/orders', '/admin/products', '/admin/kitchen',
  '/admin/inventory', '/admin/purchase', '/admin/ocr', '/admin/recipes',
  '/admin/customers', '/admin/delivery', '/admin/marketing',
  '/admin/marketing-promotions', '/admin/media-portfolio',
  '/admin/notifications', '/admin/settings', '/admin/pos',
  '/admin/reports', '/admin/audit-log', '/admin/reviews',
  '/admin/tenants', '/admin/billing', '/admin/errors', '/admin/onboarding',
]

const VIEWPORTS = [
  { w: 390, h: 844, mobile: true },
  { w: 768, h: 1024 },
  { w: 820, h: 1180 },
  { w: 1023, h: 768 },
  { w: 1024, h: 768 },
  { w: 1280, h: 800 },
]

function loadTestAdmin() {
  try {
    const text = fs.readFileSync(path.join(PROJ, 'supabase', 'secrets.local.env'), 'utf8')
    const out = {}
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
      if (m && m[2]) out[m[1]] = m[2]
    }
    return { email: out.BMB_TEST_ADMIN_EMAIL || '', password: out.BMB_TEST_ADMIN_PASSWORD || '' }
  } catch { return { email: '', password: '' } }
}

async function login(page, creds) {
  await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.locator('input[type=email]').fill(creds.email)
  await page.locator('input[type=password]').fill(creds.password)
  await page.locator('button:has-text("เข้าสู่ระบบ"), button[type=submit]').first().click({ timeout: 8000 })
  // wait until password field disappears (login success) or timeout
  try {
    await page.waitForFunction(() => !document.querySelector('input[type=password]'), null, { timeout: 15000 })
    return true
  } catch { return false }
}

const MEASURE = () => {
  const rect = (el) => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), display: getComputedStyle(el).display }
  }
  const shell = document.querySelector('[data-testid="admin-shell"]')
  const sidebar = document.querySelector('[data-testid="admin-sidebar"]')
  const triggerBtn = document.querySelector('[data-testid="admin-drawer-trigger"]')
  const triggerBar = triggerBtn ? triggerBtn.parentElement.parentElement : null
  // content = last in-flow child div of shell (drawer, when open, is fixed — closed during measure)
  let content = null
  if (shell) {
    const kids = [...shell.children].filter((c) => getComputedStyle(c).position !== 'fixed')
    content = kids[kids.length - 1]
  }
  const main = document.querySelector('main.main-scroll')
  return {
    innerWidth: window.innerWidth,
    url: location.pathname,
    shell: rect(shell),
    sidebar: rect(sidebar),
    triggerBar: rect(triggerBar),
    triggerVisible: !!triggerBtn && triggerBtn.getBoundingClientRect().width > 0 && getComputedStyle(triggerBar).display !== 'none',
    content: rect(content),
    docScrollW: document.documentElement.scrollWidth,
    mainScrollW: main ? main.scrollWidth : null,
    mainClientW: main ? main.clientWidth : null,
  }
}

function judge(vp, m) {
  const fails = []
  if (!m.shell) return ['admin-shell ไม่พบ (อาจหลุดไป login หรือหน้าไม่โหลด)']
  const vw = vp.w
  const contentW = m.content ? m.content.w : 0
  const sidebarShown = m.sidebar && m.sidebar.display !== 'none' && m.sidebar.w > 0
  const triggerShown = m.triggerVisible
  if (vw < 1024) {
    if (sidebarShown) fails.push('sidebar โผล่ทั้งที่จอ <1024')
    if (!triggerShown) fails.push('ไม่เห็นปุ่มเมนูมือถือ (trigger)')
    if (contentW < vw - 24) fails.push(`เนื้อหากว้างแค่ ${contentW}px (จอ ${vw}px) — ถูกบีบ/ล้น`)
    if (m.content && m.triggerBar && m.triggerBar.display !== 'none' && m.content.y < m.triggerBar.y) {
      fails.push('เนื้อหาอยู่เหนือแถบเมนู (ต้องซ้อนใต้แถบเมนู)')
    }
  } else {
    if (!sidebarShown) fails.push('sidebar ไม่โผล่ทั้งที่จอ >=1024')
    if (triggerShown) fails.push('ปุ่มเมนูมือถือโผล่ทั้งที่จอ >=1024')
    if (contentW < vw - 300) fails.push(`เนื้อหากว้าง ${contentW}px ที่จอ ${vw}px ผิดปกติ`)
  }
  if (m.docScrollW > vw + 1) fails.push(`หน้าเลื่อนแนวนอน: docScrollW=${m.docScrollW} > innerWidth=${vw}`)
  return fails
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  let browser
  try { browser = await chromium.launch({ headless: true, channel: 'msedge' }) }
  catch { browser = await chromium.launch({ headless: true }) }

  const ev = { base: BASE, startedAt: new Date().toISOString(), loginAs: null, results: [], drawerTest: null, stickyTest: null, consoleErrors: [] }

  // --- login once, reuse storageState ---
  const demo = { email: 'admin@bmb.co_th', password: '' } // placeholder replaced below
  demo.email = 'admin@bmb.co.th'; demo.password = 'admin123'
  const testAdmin = loadTestAdmin()
  const ctx0 = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'th-TH' })
  const p0 = await ctx0.newPage()
  let ok = await login(p0, demo)
  if (ok) ev.loginAs = 'demo'
  if (!ok && testAdmin.email) { ok = await login(p0, testAdmin); if (ok) ev.loginAs = 'test-admin' }
  if (!ok) { console.log('LOGIN FAILED (demo+test-admin)'); await browser.close(); process.exit(2) }
  await p0.goto(BASE + '/admin', { waitUntil: 'domcontentloaded', timeout: 45000 })
  await p0.waitForSelector('[data-testid="admin-shell"]', { timeout: 30000 }).catch(() => {})
  const state = await ctx0.storageState()
  await ctx0.close()

  // --- sweep viewports x routes ---
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({
      viewport: { width: vp.w, height: vp.h }, locale: 'th-TH',
      isMobile: !!vp.mobile, hasTouch: !!vp.mobile, storageState: state,
    })
    const page = await ctx.newPage()
    page.on('console', (m) => { if (m.type() === 'error') ev.consoleErrors.push(`[${vp.w}] ` + m.text().slice(0, 200)) })
    page.on('pageerror', (e) => ev.consoleErrors.push(`[${vp.w}] PAGEERROR ` + String(e).slice(0, 200)))

    for (const route of ROUTES) {
      const rec = { viewport: vp.w, route, ok: false, fails: [], measure: null }
      try {
        await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 45000 })
        await page.waitForSelector('[data-testid="admin-shell"]', { timeout: 25000 })
        await page.waitForTimeout(1200)
        rec.measure = await page.evaluate(MEASURE)
        rec.fails = judge(vp, rec.measure)
        rec.ok = rec.fails.length === 0
        const shotFull = vp.w === 390 || vp.w === 768
        if (shotFull || route === '/admin') {
          await page.screenshot({ path: path.join(OUT_DIR, `${vp.w}-${route.replaceAll('/', '_')}.png`) })
        }
      } catch (e) {
        rec.fails = ['EXC ' + String(e).slice(0, 220)]
      }
      ev.results.push(rec)
      console.log(`${rec.ok ? 'PASS' : 'FAIL'} ${vp.w}px ${route}${rec.fails.length ? ' :: ' + rec.fails.join('; ') : ''}`)
    }

    // --- drawer + sticky tests at phone width ---
    if (vp.w === 390) {
      const dt = {}
      try {
        await page.goto(BASE + '/admin', { waitUntil: 'domcontentloaded', timeout: 45000 })
        await page.waitForSelector('[data-testid="admin-drawer-trigger"]', { timeout: 25000 })
        await page.waitForTimeout(1000)
        const trig = page.locator('[data-testid="admin-drawer-trigger"]')
        await trig.click({ timeout: 8000 })
        await page.waitForTimeout(500)
        dt.openByButton = (await page.locator('[data-testid="admin-drawer"]').count()) > 0
        // sticky: scroll main down, bar must stay in view
        const before = await page.evaluate(MEASURE)
        await page.evaluate(() => { const m = document.querySelector('main.main-scroll'); if (m) m.scrollTop = 700 })
        await page.waitForTimeout(500)
        const after = await page.evaluate(MEASURE)
        ev.stickyTest = { barYBefore: before.triggerBar && before.triggerBar.y, barYAfter: after.triggerBar && after.triggerBar.y, stuck: !!(after.triggerBar && after.triggerBar.y >= 0 && after.triggerBar.y < 160) }
        // close via backdrop
        await page.locator('[data-testid="admin-drawer-backdrop"]').click({ timeout: 8000, force: true })
        await page.waitForTimeout(400)
        dt.closeByBackdrop = (await page.locator('[data-testid="admin-drawer"]').count()) === 0
        // reopen -> Esc close
        await page.locator('[data-testid="admin-drawer-trigger"]').click({ timeout: 8000 })
        await page.waitForTimeout(400)
        await page.keyboard.press('Escape')
        await page.waitForTimeout(400)
        dt.closeByEsc = (await page.locator('[data-testid="admin-drawer"]').count()) === 0
        // reopen -> navigate closes
        await page.locator('[data-testid="admin-drawer-trigger"]').click({ timeout: 8000 })
        await page.waitForTimeout(400)
        await page.locator('[data-testid="admin-drawer"] a[href="/admin/orders"]').first().click({ timeout: 8000 })
        await page.waitForTimeout(1500)
        dt.navigateCloses = (await page.locator('[data-testid="admin-drawer"]').count()) === 0 && page.url().includes('/admin/orders')
        dt.finalUrl = page.url().replace(BASE, '')
      } catch (e) { dt.error = String(e).slice(0, 300) }
      ev.drawerTest = dt
      console.log('DRAWER@390', JSON.stringify(dt))
      console.log('STICKY@390', JSON.stringify(ev.stickyTest))
    }
    await ctx.close()
  }

  await browser.close()
  const failed = ev.results.filter((r) => !r.ok)
  console.log(`\nSUMMARY loginAs=${ev.loginAs} total=${ev.results.length} pass=${ev.results.length - failed.length} fail=${failed.length} consoleErrors=${ev.consoleErrors.length}`)
  fs.writeFileSync(REPORT, JSON.stringify(ev, null, 2), 'utf8')
  console.log('REPORT ' + REPORT)
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => { console.error('FATAL ' + String(e).slice(0, 400)); process.exit(3) })
