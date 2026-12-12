// ============================================
// Bite Me Baby — In-memory Supabase client mock
// ============================================
// Offline replacement for the real Supabase REST client, used by api.test.ts.
// Implements the postgrest-js fluent surface the app's API layer actually
// uses: from().select().eq().order().insert().update().delete().single().
//
// The seed data mirrors supabase/migrations/004_fix_uuid_to_text.sql, so the
// API tests exercise the real code paths deterministically without a DB.
// The user is planning a full Supabase reset + rebuild later (001→004); until
// then the whole suite must be green offline.

import { payloadFingerprint, hasControlChar } from '@/lib/orderSubmitKey'

export interface MockRow {
  [key: string]: any
}

// Canonical seed (TEXT ids — same rows as migration 004 Section 10)
export const seed: Record<string, MockRow[]> = {
  product_categories: [
    { id: 'cat-1', name: 'จานเดียว', slug: 'dish', icon: '🍜', sort_order: 1, is_active: true, created_at: new Date().toISOString() },
    { id: 'cat-2', name: 'ข้าว', slug: 'rice', icon: '🍚', sort_order: 2, is_active: true, created_at: new Date().toISOString() },
    { id: 'cat-3', name: 'แกง', slug: 'curry', icon: '', sort_order: 3, is_active: true, created_at: new Date().toISOString() },
    { id: 'cat-4', name: 'เครื่องดื่ม', slug: 'drink', icon: '🥤', sort_order: 4, is_active: true, created_at: new Date().toISOString() },
    { id: 'cat-5', name: 'ของหวาน', slug: 'dessert', icon: '🍰', sort_order: 5, is_active: true, created_at: new Date().toISOString() },
  ],
  delivery_rounds: [
    { id: 'round-1', round_key: 'morning', display_name: 'เช้า (06:00-09:00)', cutoff_time: '08:00', delivery_start: '06:00', delivery_end: '09:00', max_capacity: 60, current_count: 0, date: new Date().toISOString().slice(0, 10), scheduled_date: new Date().toISOString().slice(0, 10), name: 'morning', status: 'active', branch_id: 'branch-test-1' },
    { id: 'round-2', round_key: 'midday', display_name: 'เที่ยง (11:00-14:00)', cutoff_time: '10:30', delivery_start: '11:00', delivery_end: '14:00', max_capacity: 80, current_count: 0, date: new Date().toISOString().slice(0, 10), scheduled_date: new Date().toISOString().slice(0, 10), name: 'midday', status: 'active', branch_id: 'branch-test-1' },
    { id: 'round-3', round_key: 'evening', display_name: 'เย็น (17:00-20:00)', cutoff_time: '16:00', delivery_start: '17:00', delivery_end: '20:00', max_capacity: 100, current_count: 0, date: new Date().toISOString().slice(0, 10), scheduled_date: new Date().toISOString().slice(0, 10), name: 'evening', status: 'active', branch_id: 'branch-test-1' },
  ],
  products: [
    { id: 'prod-1', name: 'ผัดไทยกุ้งสด', description: 'ผัดไทยกุ้งสดสดใหม่', price: 65.00, category_id: 'cat-1', image_url: '', is_available: true, is_featured: true, is_preorder: true, available_same_day: true, available_preorder: true, prep_minutes: 15, sort_order: 1, delivery_round_id: null, scheduled_date: null },
    { id: 'prod-2', name: 'ข้าวหมูทอดกระเทียม', description: 'ข้าวหมูทอดกระเทียมหอมๆ', price: 70.00, category_id: 'cat-2', image_url: '', is_available: true, is_featured: false, is_preorder: false, available_same_day: true, available_preorder: false, prep_minutes: 10, sort_order: 2, delivery_round_id: null, scheduled_date: null },
    { id: 'prod-3', name: 'แกงเขียวหวานไก่', description: 'แกงเขียวหวานไก่ creamy', price: 75.00, category_id: 'cat-3', image_url: '', is_available: true, is_featured: true, is_preorder: false, available_same_day: true, available_preorder: false, prep_minutes: 20, sort_order: 3, delivery_round_id: null, scheduled_date: null },
    { id: 'prod-4', name: 'กาแฟเย็น', description: 'กาแฟเย็นหอมๆ', price: 35.00, category_id: 'cat-4', image_url: '', is_available: true, is_featured: false, is_preorder: false, available_same_day: true, available_preorder: false, prep_minutes: 5, sort_order: 4, delivery_round_id: null, scheduled_date: null },
    { id: 'prod-5', name: 'เมนูโหวต: ต้มยำกุ้งสด', description: 'โหวตเมนูนี้เพื่อจองล่วงหน้า — ส่งรอบหน้า', price: 85.00, category_id: 'cat-1', image_url: '', is_available: true, is_featured: true, is_preorder: true, available_same_day: false, available_preorder: true, prep_minutes: 25, sort_order: 5, delivery_round_id: 'round-2', scheduled_date: null },
    { id: 'prod-6', name: 'เมนูใหม่: ผัดไทยทะเล', description: 'โหวตเมนูนี้เพื่อจองล่วงหน้า — ส่งรอบหน้า', price: 95.00, category_id: 'cat-1', image_url: '', is_available: true, is_featured: true, is_preorder: true, available_same_day: false, available_preorder: true, prep_minutes: 20, sort_order: 6, delivery_round_id: 'round-3', scheduled_date: null },
  ],
  inventory: [
    { id: 'ing-1', name: 'ข้าว', category: 'carb', unit: 'kg', current_stock: 10, min_stock: 5, max_stock: 20, unit_price: 45.00, supplier_name: 'ร้านข้าวจันทบุรี', supplier_phone: '0812345678' },
    { id: 'ing-2', name: 'ไก่', category: 'protein', unit: 'kg', current_stock: 5, min_stock: 3, max_stock: 15, unit_price: 85.00, supplier_name: 'ฟาร์มไก่จันทบุรี', supplier_phone: '0812345679' },
    { id: 'ing-3', name: 'ไข่ไก่', category: 'protein', unit: 'piece', current_stock: 2, min_stock: 10, max_stock: 50, unit_price: 3.00, supplier_name: 'ฟาร์มไข่จันทบุรี', supplier_phone: '0812345680' },
    { id: 'ing-4', name: 'น้ำมัน', category: 'sauce', unit: 'liter', current_stock: 3, min_stock: 2, max_stock: 10, unit_price: 40.00, supplier_name: 'ร้านน้ำมันจันทบุรี', supplier_phone: '0812345681' },
  ],
  customers: [
    { id: 'cust-1', full_name: 'สมชาย รักดี', phone: '0812345678', email: 'somchai@example.com', address: '123 สุขสันต์ ซอย 1 กรุงเทพฯ 10100', loyalty_points: 50 },
    { id: 'cust-2', full_name: 'สมหญิง ดีใจ', phone: '0898765432', email: 'somying@example.com', address: '456 ใหม่ ถนนเพชรบุรี กรุงเทพฯ 10400', loyalty_points: 120 },
  ],
  orders: [],
  order_items: [],
  drivers: [],
  delivery_assignments: [],
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const NOT_FOUND = { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }
// Mock session user — used for JWT-bound driver identity in the 3B-2D RPCs (041).
let MOCK_USER = 'auth-test-user'

export function createSupabaseMock(opts?: { failReadTable?: string; noAdmin?: boolean }) {
  const tables: Record<string, MockRow[]> = clone(seed)
  // STEP 3B-2C: when true, order_ready_to_make behaves as the server does for a
  // NON-admin caller (ERR_FORBIDDEN) — mirrors is_admin() = false in migr 054.
  let mockNoAdmin = !!opts?.noAdmin
  // ===== migration 124 mirror — order_submissions (client submit key) =====
  // Reproduces create_order_with_items_i: R2 key policy (fail closed BEFORE
  // creating), R1 payload fingerprint conflict, R3 replay (stored identity +
  // CURRENT status + replay:true). Core creation delegates to the
  // create_order_with_items handler below (same server-authoritative rules).
  const orderSubmissions = new Map<string, { owner: string; fp: string; result: any }>()

  function from(table: string) {
    let filters: Array<{ col: string; val: any }> = []
    let gteFilters: Array<{ col: string; val: any }> = []
    let lteFilters: Array<{ col: string; val: any }> = []
    let inFilters: Array<{ col: string; vals: any[] }> = []
    // PostgREST or=(...) — mirror สำหรับรูปแบบที่ใช้จริง: 'col.eq.val,col.is.null'
    // (D-07: branch filter ต้องไม่ซ่อนออเดอร์ branch NULL)
    let orGroups: string[] = []
    let orderSpec: { col: string; ascending: boolean } | null = null
    let rangeSpec: { from: number; to: number } | null = null
    let countExact = false
    let headMode = false
    let action: { type: 'insert'; rows: MockRow[] } | { type: 'update'; patch: MockRow } | { type: 'delete' } | null = null
    let singleMode = false
    let maybeMode = false

    const orExprMatches = (row: MockRow, expr: string) =>
      expr.split(',').some((cond) => {
        const [col, op, ...rest] = cond.split('.')
        const val = rest.join('.')
        if (op === 'is' && val === 'null') return row[col] == null
        if (op === 'eq') return row[col] == val
        return false
      })

    const matches = (row: MockRow) =>
      filters.every(f => row[f.col] === f.val) &&
      gteFilters.every(f => {
        const a = row[f.col]
        const b = f.val
        return (typeof a === 'number' || typeof b === 'number') ? Number(a) >= Number(b) : String(a) >= String(b)
      }) &&
      lteFilters.every(f => {
        const a = row[f.col]
        const b = f.val
        return (typeof a === 'number' || typeof b === 'number') ? Number(a) <= Number(b) : String(a) <= String(b)
      }) &&
      inFilters.every(f => f.vals.includes(row[f.col])) &&
      orGroups.every(expr => orExprMatches(row, expr))

    async function run(): Promise<{ data: any; error: any; count?: number | null }> {
      if (action?.type === 'insert') {
        const arr = tables[table] || (tables[table] = [])
        arr.push(...clone(action.rows))
        if (singleMode) return { data: clone(arr[arr.length - 1]), error: null }
        return { data: null, error: null }
      }
      if (action?.type === 'delete') {
        if (tables[table]) tables[table] = tables[table].filter(r => !matches(r))
        return { data: null, error: null }
      }
      if (action?.type === 'update') {
        const rows = (tables[table] || []).filter(matches)
        for (const r of rows) Object.assign(r, clone(action.patch))
        if (singleMode) {
          if (rows.length === 1) return { data: clone(rows[0]), error: null }
          return { data: null, error: NOT_FOUND }
        }
        return { data: clone(rows), error: null }
      }
      // read path
      if (opts?.failReadTable && table === opts.failReadTable) {
        return { data: null, error: { code: 'FORCED_READ_FAILURE', message: 'forced read failure' } }
      }
      let rows = clone(tables[table] || [])
      rows = rows.filter(matches)
      if (orderSpec) {
        const { col, ascending } = orderSpec
        rows.sort((a, b) => {
          const av = a[col]
          const bv = b[col]
          const cmp = av < bv ? -1 : av > bv ? 1 : 0
          return ascending ? cmp : -cmp
        })
      }
      const matchedTotal = rows.length
      if (rangeSpec) rows = rows.slice(rangeSpec.from, rangeSpec.to + 1)
      if (singleMode) {
        if (rows.length === 1) return { data: rows[0], error: null }
        if (maybeMode) return { data: null, error: null }
        return { data: null, error: NOT_FOUND }
      }
      if (headMode) return { data: null, error: null, count: countExact ? matchedTotal : null }
      const result: { data: any; error: any; count?: number } = { data: rows, error: null }
      if (countExact) result.count = matchedTotal
      return result
    }

    const builder: any = {
      eq(col: string, val: any) { filters.push({ col, val }); return builder },
      or(expr: string) { orGroups.push(String(expr)); return builder },
      gte(col: string, val: any) { gteFilters.push({ col, val }); return builder },
      lte(col: string, val: any) { lteFilters.push({ col, val }); return builder },
      in(col: string, vals: any[]) { inFilters.push({ col, vals }); return builder },
      order(col: string, opts?: { ascending?: boolean }) { orderSpec = { col, ascending: opts?.ascending ?? true }; return builder },
      limit(_n: number) { return builder },
      range(from: number, to: number) { rangeSpec = { from, to }; return builder },
      select(_columns?: any, queryOpts?: { count?: 'exact'; head?: boolean }) {
        if (queryOpts?.count === 'exact') countExact = true
        if (queryOpts?.head) headMode = true
        return builder
      },
      insert(rows: MockRow | MockRow[]) { action = { type: 'insert', rows: Array.isArray(rows) ? rows : [rows] }; return builder },
      update(patch: MockRow) { action = { type: 'update', patch }; return builder },
      delete() { action = { type: 'delete' }; return builder },
      single() { singleMode = true; return builder },
      maybeSingle() { singleMode = true; maybeMode = true; return builder },
      then(resolve: any, reject: any) { run().then(resolve, reject) },
    }
    return builder
  }

  // RPC mock — mirrors migration 007 `create_order_with_items` server-authoritative
  // contract (for client-contract tests: client payload must NOT carry financial
  // fields; server always computes from products.price / delivery rules).
  // RPC mock — mirrors migrations 007/020/025 `create_order_with_items` (canonical v3):
  // client payload must NOT carry financial fields; server computes everything,
  // validates the order-mode gate / scheduled-date invariant / capacity.
  async function rpc(name: string, params: any): Promise<{ data: any; error: any }> {
    // ===== migration 124 — create_order_with_items_i (19-arg wrapper) =====
    if (name === 'create_order_with_items_i') {
      const rawKey = (params as any)?.p_client_submit_key
      const core: any = { ...(params ?? {}) }
      delete core.p_client_submit_key
      if (rawKey === undefined || rawKey === null) {
        // legacy contract: no key → original function, no idempotency
        return rpc('create_order_with_items', core)
      }
      // R2: btrim(spaces) + cap 128 + no control chars → fail closed BEFORE create
      const key = String(rawKey).replace(/^ +| +$/g, '')
      if (key === '' || key.length > 128 || hasControlChar(key)) {
        return { data: null, error: { code: 'ERR_IDEMPOTENCY_KEY_INVALID', message: 'ERR_IDEMPOTENCY_KEY_INVALID' } }
      }
      // R1 fingerprint over the canonical args (minus the key itself)
      const owner = `${MOCK_USER}|${(params as any)?.p_customer_ref ?? ''}`
      const fp = payloadFingerprint(core)
      const prev = orderSubmissions.get(key)
      if (prev) {
        if (prev.owner !== owner || prev.fp !== fp) {
          return { data: null, error: { code: 'ERR_IDEMPOTENCY_CONFLICT', message: 'ERR_IDEMPOTENCY_CONFLICT' } }
        }
        // R3 replay: stored identity + CURRENT status + replay:true (SELECT only)
        const replayed: any = { ...clone(prev.result), replay: true }
        const cur = (tables['orders'] || []).find((o: any) => o.order_number === prev.result.order_number)
        if (cur) {
          replayed.status = cur.status
          replayed.payment_status = cur.payment_status
        }
        return { data: replayed, error: null }
      }
      const created = await rpc('create_order_with_items', core)
      if (created.error) return created // failed → tx rollback → NO submission row
      if (!created.data || typeof created.data.order_number !== 'string' || String(created.data.order_number).trim() === '') {
        return { data: null, error: { code: 'ERR_IDEMPOTENCY_BAD_RESULT', message: 'ERR_IDEMPOTENCY_BAD_RESULT' } }
      }
      orderSubmissions.set(key, { owner, fp, result: clone(created.data) })
      return created
    }
    if (name === 'create_order_with_items') {
      const p: any = { ...(params ?? {}) }
      // Client sends p_* prefixed keys matching the real RPC signature (2026-09-19 fix).
      // Normalize so the rest of the mock (written against the old args) keeps working.
      if (params && !('items' in params) && typeof params === 'object') {
        for (const key of Object.keys(params)) {
          if (key.startsWith('p_')) p[key.slice(2)] = params[key]
        }
      }
      // === 025: canonical order mode (computed AFTER p_* normalization) ===
      const mode = String(p.order_mode || 'SAME_DAY').toUpperCase()
      if (mode !== 'SAME_DAY' && mode !== 'PRE_ORDER') {
        return { data: null, error: { code: 'ERR_INVALID_ORDER_MODE', message: 'ERR_INVALID_ORDER_MODE' } }
      }
      const today = new Date().toISOString().slice(0, 10)
      const items: any[] = Array.isArray(p.items) ? p.items : []
      if (items.length === 0) {
        return { data: null, error: { code: 'ERR_EMPTY_ORDER', message: 'ERR_EMPTY_ORDER' } }
      }
      if (!p.delivery_round_id) {
        return { data: null, error: { code: 'ERR_MISSING_ROUND', message: 'ERR_MISSING_ROUND' } }
      }
      const round = (tables['delivery_rounds'] || []).find((r: any) => r.id === p.delivery_round_id)
      if (!round) return { data: null, error: { code: 'ERR_ROUND_NOT_FOUND', message: 'ERR_ROUND_NOT_FOUND' } }
      if (round.status !== 'active') {
        return { data: null, error: { code: 'ERR_ROUND_CLOSED', message: 'ERR_ROUND_CLOSED' } }
      }
      if (Number(round.current_count) >= Number(round.max_capacity)) {
        return { data: null, error: { code: 'ERR_CAPACITY_FULL', message: 'ERR_CAPACITY_FULL' } }
      }
      // === 025 §4: mode-specific round / cutoff / scheduled-date rules ===
      if (mode === 'SAME_DAY') {
        if (String(round.scheduled_date) !== today) {
          return { data: null, error: { code: 'ERR_ROUND_DATE', message: 'ERR_ROUND_DATE' } }
        }
      } else {
        if (!p.scheduled_date) {
          return { data: null, error: { code: 'ERR_MISSING_SCHEDULED_DATE', message: 'ERR_MISSING_SCHEDULED_DATE' } }
        }
        if (String(p.scheduled_date) < today) {
          return { data: null, error: { code: 'ERR_SCHEDULED_DATE_INVALID', message: 'ERR_SCHEDULED_DATE_INVALID' } }
        }
        if (String(p.scheduled_date) !== String(round.scheduled_date)) {
          return { data: null, error: { code: 'ERR_ROUND_DATE_MISMATCH', message: 'ERR_ROUND_DATE_MISMATCH' } }
        }
        // === migration 143 (Owner 2026-10-24): พรีออเดอร์วันนี้ได้จนถึงปิดรอบ —
        // ปิดรอบ = order_policy.cutoff_hours ชม. ก่อน delivery_start (mirror
        // enforce_pre_order_window / FC-4) · ยกเลิก ERR_LEAD_TIME เดิม
        {
          const startRaw = String(round.delivery_start || round.cutoff_time || '')
          const startHM = /^\d{2}:\d{2}/.test(startRaw) ? startRaw.slice(0, 5) : ''
          const policyRow = (tables['business_settings'] || []).find((s: any) => s.key === 'order_policy')
          const rawHours = Number(policyRow?.value?.cutoff_hours)
          const hours = Number.isFinite(rawHours) && rawHours >= 0 ? rawHours : 2
          if (!startHM) {
            return { data: null, error: { code: 'ERR_PRE_ORDER_CUTOFF_UNKNOWN', message: 'ERR_PRE_ORDER_CUTOFF_UNKNOWN' } }
          }
          const startMs = new Date(`${String(p.scheduled_date)}T${startHM}:00+07:00`).getTime()
          if (Number.isFinite(startMs) && Date.now() > startMs - hours * 3_600_000) {
            return { data: null, error: { code: 'ERR_CUTOFF_PASSED', message: 'ERR_CUTOFF_PASSED' } }
          }
        }
        // === migration 142 (R5c Owner 2026-10-23): PRE_ORDER ต้องมี ≥1 เมนูจาก
        // ปฏิทินของวันนั้น (published) — ปิดช่อง API เลือกวันอิสระ
        //   · ตะกร้าไม่มีเมนูเลย = ERR_PRE_ORDER_REQUIRES_MENU
        //   · มีเมนูผูกวันแต่คนละวัน = ERR_PRODUCT_NOT_ON_MENU (§5-C เดิม)
        {
          const todayISO = new Date().toISOString().slice(0, 10)
          const msRows: any[] = tables['menu_schedule'] || []
          const onMenuForDate = (items as any[]).some((it) =>
            msRows.some((s: any) =>
              s.product_id === it.product_id && s.is_published &&
              String(s.scheduled_date) === String(p.scheduled_date) &&
              String(s.scheduled_date) >= todayISO))
          if (!onMenuForDate) {
            const anyFutureMenu = (items as any[]).some((it) =>
              msRows.some((s: any) =>
                s.product_id === it.product_id && s.is_published &&
                String(s.scheduled_date) >= todayISO))
            if (anyFutureMenu) {
              return { data: null, error: { code: 'ERR_PRODUCT_NOT_ON_MENU', message: 'ERR_PRODUCT_NOT_ON_MENU' } }
            }
            return { data: null, error: { code: 'ERR_PRE_ORDER_REQUIRES_MENU', message: 'ERR_PRE_ORDER_REQUIRES_MENU' } }
          }
        }
      }
      if (!p.customer_name || String(p.customer_name).trim() === '') {
        return { data: null, error: { code: 'ERR_MISSING_CUSTOMER_NAME', message: 'ERR_MISSING_CUSTOMER_NAME' } }
      }
      // authoritative price lookup from seeded products (ignores any client price)
      const products = tables['products'] || []
      // migration 055 (CAT-01): catalog visibility gate — archived product/category
      // or inactive governing section must be rejected server-side (CAT-D01=B).
      const cats = tables['product_categories'] || []
      const secs = tables['menu_sections'] || []
      let subtotal = 0
      let totalQty = 0
      for (const it of items) {
        const prod = products.find((x: any) => x.id === it.product_id)
        if (prod) {
          if (prod.archived) {
            return { data: null, error: { code: 'ERR_PRODUCT_ARCHIVED', message: 'ERR_PRODUCT_ARCHIVED' } }
          }
          const cat = cats.find((c: any) => c.id === prod.category_id)
          if (cat) {
            if (cat.archived) {
              return { data: null, error: { code: 'ERR_CATEGORY_ARCHIVED', message: 'ERR_CATEGORY_ARCHIVED' } }
            }
            if (cat.is_active === false) {
              return { data: null, error: { code: 'ERR_CATEGORY_CLOSED', message: 'ERR_CATEGORY_CLOSED' } }
            }
            if (cat.menu_section_id) {
              const sec = secs.find((s: any) => s.id === cat.menu_section_id)
              if (sec && sec.is_active === false) {
                return { data: null, error: { code: 'ERR_SECTION_CLOSED', message: 'ERR_SECTION_CLOSED' } }
              }
            }
          }
        }
        if (!prod) return { data: null, error: { code: 'ERR_PRODUCT_NOT_FOUND', message: 'ERR_PRODUCT_NOT_FOUND' } }
        if (!prod.is_available) return { data: null, error: { code: 'ERR_PRODUCT_UNAVAILABLE', message: 'ERR_PRODUCT_UNAVAILABLE' } }
        // === 039/141 trg_menu_gate mirror (R5 Owner 2026-10-23): เมนูรอบพิเศษผูก
        // วัน/รอบเฉพาะ "สินค้าในเมนู" — สินค้าทั่วไป (ไม่มีเมนูผูกวัน) ส่งร่วมรอบ
        // เดียวกับเมนูพรีออเดอร์ได้ · แถวเมนูที่ผ่านรอบจัดส่งแล้ว = archived ไม่ผูกมัด
        if (mode === 'PRE_ORDER' && p.scheduled_date) {
          const todayISO = new Date().toISOString().slice(0, 10)
          const rows = (tables['menu_schedule'] || []).filter(
            (s: any) => s.product_id === it.product_id && s.is_published)
          const active = rows.filter((s: any) => String(s.scheduled_date) >= todayISO)
          if (active.length > 0) {
            const roundKey = round?.round_key ?? round?.name ?? null
            const boundOk = active.some((s: any) =>
              String(s.scheduled_date) === String(p.scheduled_date) &&
              (!s.delivery_round_key || s.delivery_round_key === roundKey))
            if (!boundOk) {
              return { data: null, error: { code: 'ERR_PRODUCT_NOT_ON_MENU', message: 'ERR_PRODUCT_NOT_ON_MENU' } }
            }
          }
        }
        // === 039 trg_operating_hours mirror: mode/round open-close (business_settings) ===
        const oh = ((tables['business_settings'] || []).find((s: any) => s.key === 'operating_hours') || {}).value || {}
        if (mode === 'PRE_ORDER' && oh.pre_order_open === false) return { data: null, error: { code: 'ERR_ORDER_MODE_CLOSED', message: 'ERR_ORDER_MODE_CLOSED' } }
        if (mode === 'SAME_DAY' && oh.same_day_open === false) return { data: null, error: { code: 'ERR_ORDER_MODE_CLOSED', message: 'ERR_ORDER_MODE_CLOSED' } }
        const roundKeyForOh = round?.round_key ?? round?.name
        if (roundKeyForOh && oh[String(roundKeyForOh) + '_open'] === false) return { data: null, error: { code: 'ERR_ROUND_CLOSED', message: 'ERR_ROUND_CLOSED' } }
        // === 025 §5 / migration 141 (R5 Owner 2026-10-23): mode gate ===
        // PRE_ORDER รับสินค้า "ทุกตัว" (ยกเลิก gate available_preorder — สินค้าทั่วไป
        // ส่งร่วมรอบเดียวกับเมนูพรีออเดอร์ได้) · SAME_DAY ยังเช็ก available_same_day
        const sameDayOk = prod.available_same_day ?? true
        if (mode === 'SAME_DAY' && !sameDayOk) return { data: null, error: { code: 'ERR_PRODUCT_MODE_NOT_ALLOWED', message: 'ERR_PRODUCT_MODE_NOT_ALLOWED' } }
        const q = Number(it.quantity ?? 0)
        if (q <= 0 || q > 1000) return { data: null, error: { code: 'ERR_INVALID_QUANTITY', message: 'ERR_INVALID_QUANTITY' } }
        subtotal += q * Number(prod.price)
        totalQty += q
      }
      // delivery fee mirrors server rules (self_delivery = 30 + km*4 + items*2)
      const method = p.delivery_method || 'self_delivery'
      const dist = Number(p.distance_km ?? 0)
      const feeBase: Record<string, number> = {
        self_delivery: 30,
        grab_rider: 40,
        linemen_rider: 35,
        foodpanda_rider: 38,
      }
      const feePerKm: Record<string, number> = { self_delivery: 4, grab_rider: 8, linemen_rider: 7, foodpanda_rider: 7.5 }
      const delivery_fee = Math.min((feeBase[method] ?? 30) + dist * (feePerKm[method] ?? 4) + totalQty * 2, 9999)
      // authoritative promotion discount (mirrors migration 007 promotions table)
      let discount = 0
      if (p.promotion_code) {
        const promo = (tables['promotions'] || []).find((pr: any) =>
          String(pr.code || '').toUpperCase() === String(p.promotion_code).toUpperCase() && pr.is_active === true)
        if (promo) {
          if (subtotal >= Number(promo.min_order_amount || 0)) {
            if (promo.discount_type === 'percentage') {
              discount = Math.min(subtotal * Number(promo.discount_value || 0) / 100, subtotal)
            } else if (promo.discount_type === 'fixed_amount') {
              discount = Math.min(Number(promo.discount_value || 0), subtotal)
            }
          }
        }
      }
      const total = Math.max(0, subtotal - discount + delivery_fee)
      const orderId = `ord-test-${Date.now()}-${Math.floor(Math.random() * 1000)}`
      const schedDate = mode === 'PRE_ORDER' ? String(p.scheduled_date) : String(round.scheduled_date)
      // B-1 fix (migration 104): orders.order_number is DB-unique. The mock mirrors
      // the canonical contract — uniqueness is enforced and a collision regenerates
      // + retries instead of trusting a random draw (the old check-then-insert race).
      const takenNumbers = new Set((tables['orders'] || []).map((o: any) => String(o.order_number)))
      let orderNumber = ''
      let genAttempts = 0
      while (genAttempts < 200) {
        genAttempts++
        orderNumber = mode === 'PRE_ORDER'
          ? `PO-${schedDate.replace(/-/g, '')}-${String(Math.floor(Math.random() * 900) + 100)}`
          : `BMB-TEST-${String(Math.floor(Math.random() * 900) + 100)}`
        if (!takenNumbers.has(orderNumber)) break
      }
      if (takenNumbers.has(orderNumber)) {
        return { data: null, error: { code: 'ERR_ORDER_NUMBER_EXHAUSTED', message: 'ERR_ORDER_NUMBER_EXHAUSTED' } }
      }
      // atomic persist mirrors server: order + order_items + capacity increment
      const orderRow = {
        id: orderId,
        order_number: orderNumber,
        customer_id: 'auth-test-user',
        customer_name: String(p.customer_name ?? ''),
        customer_phone: String(p.customer_phone ?? ''),
        delivery_round_id: p.delivery_round_id,
        status: 'pending',
        delivery_method: method,
        dropoff_detail: String(p.delivery_address ?? ''),
        dropoff_latitude: p.dropoff_latitude,
        dropoff_longitude: p.dropoff_longitude,
        subtotal,
        delivery_fee,
        service_fee: 0,
        discount_amount: discount,
        tax_amount: 0,
        total_amount: total,
        payment_status: 'pending',
        payment_method: p.payment_method || 'promptpay_qr',
        order_mode: mode,
        scheduled_date: schedDate,
        branch_id: String(p.branch_id || 'branch-test-1'),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
      ;(tables['orders'] ||= []).push(clone(orderRow))
      const oi = tables['order_items'] || (tables['order_items'] = [])
      items.forEach((it: any, idx: number) => {
        const prod = products.find((x: any) => x.id === it.product_id)!
        oi.push(clone({
          id: `oi-test-${orderId}-${idx + 1}`,
          order_id: orderId,
          product_id: it.product_id,
          product_name: prod.name ?? '',
          quantity: Number(it.quantity),
          unit_price: Number(prod.price),
          customizations: it.options ?? {},
          special_request: it.special_request ?? '',
          item_total: Number(it.quantity) * Number(prod.price),
          created_at: new Date().toISOString(),
        }))
      })
      round.current_count = Number(round.current_count) + 1
      return {
        data: {
          id: orderId,
          order_number: orderNumber,
          status: 'pending',
          subtotal,
          discount_amount: discount,
          delivery_fee,
          service_fee: 0,
          tax_amount: 0,
          total_amount: total,
          payment_status: 'pending',
          payment_method: p.payment_method || 'promptpay_qr',
          order_mode: mode,
          scheduled_date: schedDate,
          delivery_round_id: p.delivery_round_id,
          customer_ref: 'auth-test-user',
        },
        error: null,
      }
    }
    // ============ P0-5 / P0-6 RPC handlers (migration 008 contract) ============
    // R3 (migration 138): canonical READ path — mirrors get_payment_intents_for_orders
    // (admin/staff = requested rows · customer = own orders only · no silent failure)
    if (name === 'get_payment_intents_for_orders') {
      const p = params ?? {}
      let rows = [...(tables['payment_intents'] || [])]
      if (p.p_intent_id) rows = rows.filter((x: any) => x.id === p.p_intent_id)
      if (Array.isArray(p.p_order_numbers)) rows = rows.filter((x: any) => p.p_order_numbers.includes(x.order_number))
      if (p.p_status) rows = rows.filter((x: any) => x.status === p.p_status)
      if (p.p_created_from) rows = rows.filter((x: any) => String(x.created_at) >= String(p.p_created_from))
      if (p.p_created_to) rows = rows.filter((x: any) => String(x.created_at) <= String(p.p_created_to))
      if (mockNoAdmin) {
        const own = new Set(
          ((tables['orders'] || []) as any[])
            .filter((o: any) => o.customer_ref === MOCK_USER)
            .map((o: any) => o.order_number),
        )
        rows = rows.filter((x: any) => own.has(x.order_number))
      }
      rows.sort((a: any, b: any) => (a.created_at > b.created_at ? -1 : 1))
      return { data: rows, error: null }
    }

    if (name === 'create_payment_intent_record') {
      const p = params ?? {}
      const order = (tables['orders'] || []).find((o: any) => o.order_number === p.p_order_number)
      if (!order) return { data: null, error: { code: 'ERR_ORDER_NOT_FOUND', message: 'ERR_ORDER_NOT_FOUND' } }
      if (Number(p.p_amount) !== Number(order.total_amount)) {
        return { data: null, error: { code: 'ERR_AMOUNT_MISMATCH', message: 'ERR_AMOUNT_MISMATCH' } }
      }
      // R3 (migration 138): server-side dedupe — NEVER a second ACTIVE intent for
      // the same (order_number, method); returns the existing row (idempotent).
      const method0 = p.p_method || 'promptpay_qr'
      const activeExisting = (tables['payment_intents'] || []).find(
        (x: any) => x.order_number === p.p_order_number && x.method === method0 && (x.status === 'pending' || x.status === 'processing'),
      )
      if (activeExisting) {
        return {
          data: {
            id: activeExisting.id,
            order_number: activeExisting.order_number,
            amount: activeExisting.amount,
            status: activeExisting.status,
            method: activeExisting.method,
            idempotent: true,
          },
          error: null,
        }
      }
      const piId = `pi-mock-${Date.now()}-${Math.floor(Math.random() * 1000)}`
      const row = {
        id: piId,
        order_number: p.p_order_number,
        amount: Number(p.p_amount),
        currency: 'thb',
        status: 'pending',
        method: p.p_method || 'promptpay_qr',
        provider: p.p_provider || 'promptpay',
        metadata: p.p_metadata || {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
      ;(tables['payment_intents'] ||= []).push(row)
      return {
        data: { id: piId, order_number: p.p_order_number, amount: Number(p.p_amount), status: 'pending', method: p.p_method || 'promptpay_qr', idempotent: false },
        error: null,
      }
    }

    if (name === 'submit_offline_payment_reference') {
      const p = params ?? {}
      const intents = tables['payment_intents'] || []
      const pi = intents.find((x: any) => x.order_number === p.p_order_number && x.method === 'promptpay_qr' && x.status === 'pending')
      if (!pi) return { data: null, error: { code: 'ERR_NO_PENDING_PROMPTPAY', message: 'ERR_NO_PENDING_PROMPTPAY' } }
      pi.status = 'processing'
      pi.metadata = { ...(pi.metadata || {}), reference: String(p.p_reference) }
      pi.updated_at = new Date().toISOString()
      return { data: { ok: true, order_number: p.p_order_number, intent_status: 'processing' }, error: null }
    }

    if (name === 'confirm_offline_payment') {
      const p = params ?? {}
      const order = (tables['orders'] || []).find((o: any) => o.order_number === p.p_order_number)
      if (!order) return { data: null, error: { code: 'ERR_ORDER_NOT_FOUND', message: 'ERR_ORDER_NOT_FOUND' } }
      if (order.payment_status === 'paid') {
        return { data: { ok: true, idempotent: true, order_number: p.p_order_number }, error: null }
      }
      if (order.payment_method === 'cash_on_delivery') {
        if (order.status !== 'delivered') {
          return { data: null, error: { code: 'ERR_COD_NOT_DELIVERED', message: 'ERR_COD_NOT_DELIVERED' } }
        }
      } else {
        const intents = tables['payment_intents'] || []
        const cands = intents
          .filter((x: any) => x.order_number === p.p_order_number && x.method === order.payment_method)
          .sort((a: any, b: any) => (a.created_at > b.created_at ? -1 : 1))
        // R3 (migration 138): prefer the 'processing' (evidence) row over a newer
        // 'completed' duplicate (the 841/205 trap) — mirror of ORDER BY
        // (status = 'processing') DESC, created_at DESC
        const pi = cands.find((x: any) => x.status === 'processing') ?? cands[0]
        if (!pi) return { data: null, error: { code: 'ERR_NO_PAYMENT_INTENT', message: 'ERR_NO_PAYMENT_INTENT' } }
        if (pi.status !== 'processing') {
          return { data: null, error: { code: 'ERR_INTENT_NOT_PROCESSING', message: 'ERR_INTENT_NOT_PROCESSING' } }
        }
        pi.status = 'completed'
        pi.completed_at = new Date().toISOString()
      }
      order.payment_status = 'paid'
      order.updated_at = new Date().toISOString()
      return { data: { ok: true, idempotent: false, order_number: p.p_order_number, payment_status: 'paid' }, error: null }
    }

    if (name === 'record_payment_result') {
      const p = params ?? {}
      const order = (tables['orders'] || []).find((o: any) => o.order_number === p.p_order_number)
      if (!order) return { data: null, error: { code: 'ERR_ORDER_NOT_FOUND', message: 'ERR_ORDER_NOT_FOUND' } }
      const intents = tables['payment_intents'] || []
      // 010: only a TERMINAL recorded result short-circuits (idempotent replay).
      // A row still pending (created by create-checkout without payment_intent_id,
      // or with one) must fall through so the first real webhook delivery applies.
      const existing = intents.find((x: any) => x.payment_intent_id === p.p_payment_intent_id && (x.status === 'completed' || x.status === 'failed'))
      if (existing) {
        return { data: { ok: true, idempotent: true, order_number: p.p_order_number, intent_status: existing.status }, error: null }
      }
      if (Number(p.p_amount) !== Number(order.total_amount)) {
        return { data: null, error: { code: 'ERR_AMOUNT_MISMATCH', message: 'ERR_AMOUNT_MISMATCH' } }
      }
      intents
        .filter((x: any) => x.order_number === p.p_order_number)
        .forEach((x: any) => {
          x.status = p.p_status || 'completed'
          x.payment_intent_id = p.p_payment_intent_id
          x.amount = Number(p.p_amount)
          if ((p.p_status || 'completed') === 'completed') x.completed_at = new Date().toISOString()
          if (p.p_failure_reason) x.failure_reason = p.p_failure_reason
          x.updated_at = new Date().toISOString()
        })
      order.payment_status = (p.p_status || 'completed') === 'completed' ? 'paid' : 'pending'
      order.updated_at = new Date().toISOString()
      return { data: { ok: true, idempotent: false, order_number: p.p_order_number, payment_status: order.payment_status }, error: null }
    }

    if (name === 'transition_order_status') {
      const p = params ?? {}
      const order = (tables['orders'] || []).find((o: any) => o.order_number === p.p_order_number)
      if (!order) return { data: null, error: { code: 'ERR_ORDER_NOT_FOUND', message: 'ERR_ORDER_NOT_FOUND' } }
      const from = String(order.status)
      const to = String(p.p_new_status)
      if (from === to) return { data: { ok: true, order_number: p.p_order_number, from, to }, error: null }
      const chain: Array<[string, string]> = [
        ['pending', 'confirmed'],
        ['confirmed', 'preparing'],
        ['preparing', 'ready_for_dispatch'],
        ['ready_for_dispatch', 'dispatched'],
        ['dispatched', 'in_transit'],
        ['in_transit', 'arrived'],
        ['arrived', 'delivered'],
      ]
      const cancelFrom = ['pending', 'confirmed', 'preparing', 'ready_for_dispatch', 'dispatched', 'in_transit', 'arrived']
      const adminOk =
        chain.some(([a, b]) => a === from && b === to) ||
        (cancelFrom.includes(from) && (to === 'cancelled' || to === 'failed'))
      if (!adminOk) {
        return { data: null, error: { code: 'ERR_INVALID_TRANSITION', message: `ERR_INVALID_TRANSITION: ${from} -> ${to}` } }
      }
      order.status = to
      order.updated_at = new Date().toISOString()
      return { data: { ok: true, order_number: p.p_order_number, from, to }, error: null }
    }

    // ============ STEP 3B-2C — order_ready_to_make (migration 054 mirror) ============
    if (name === 'order_ready_to_make') {
      const p = params ?? {}
      if (mockNoAdmin) return { data: null, error: { code: 'ERR_FORBIDDEN', message: 'ERR_FORBIDDEN' } }
      const order = (tables['orders'] || []).find((o: any) => o.order_number === p.p_order_number)
      if (!order) return { data: { ready: false, reason_code: 'ORDER_NOT_FOUND' }, error: null }
      if (['cancelled', 'failed', 'delivered'].includes(String(order.status))) {
        return { data: { ready: false, reason_code: 'TERMINAL_STATE', status: order.status }, error: null }
      }
      if (!['confirmed', 'preparing'].includes(String(order.status))) {
        return { data: { ready: false, reason_code: 'INVALID_ORDER_STATE', status: order.status }, error: null }
      }
      if (order.payment_status === 'refund') return { data: { ready: false, reason_code: 'PAYMENT_REFUNDED' }, error: null }
      const method = String(order.payment_method || '').trim()
      const ps = String(order.payment_status || '')
      if (method === 'cash_on_delivery') {
        if (!['pending', 'paid'].includes(ps)) return { data: { ready: false, reason_code: 'PAYMENT_NOT_READY', payment_status: ps }, error: null }
      } else {
        if (ps !== 'paid') {
          return { data: { ready: false, reason_code: method ? 'PAYMENT_NOT_PAID' : 'PAYMENT_METHOD_UNKNOWN', payment_status: ps, payment_method: order.payment_method }, error: null }
        }
      }
      const items = (tables['order_items'] || []).filter((i: any) => i.order_id === order.id)
      if (items.length === 0) return { data: { ready: false, reason_code: 'EMPTY_ORDER' }, error: null }
      if (order.order_mode === 'PRE_ORDER' && !order.scheduled_date) {
        return { data: { ready: false, reason_code: 'MISSING_SCHEDULE' }, error: null }
      }
      if (order.order_mode === 'PRE_ORDER' && order.scheduled_date) {
        const today = new Date().toISOString().split('T')[0]
        if (String(order.scheduled_date) < today) return { data: { ready: false, reason_code: 'SCHEDULE_PAST_DUE' }, error: null }
      }
      return { data: { ready: true, order_number: order.order_number, status: order.status, order_mode: order.order_mode, payment_status: order.payment_status, payment_method: order.payment_method, scheduled_date: order.scheduled_date ?? null }, error: null }
    }

    // ============ STEP 3B-2D — driver/dispatch RPCs (mirror 020/036/037/041) ============
    // Driver RPCs are JWT-bound: identity = drivers.user_id === MOCK_USER (041).
    if (name === 'driver_login') {
      const drv = (tables['drivers'] || []).find((d: any) => d.user_id === MOCK_USER)
      if (!drv) return { data: null, error: { code: 'ERR_NOT_A_DRIVER', message: 'ERR_NOT_A_DRIVER' } }
      drv.last_seen_at = new Date().toISOString()
      drv.updated_at = drv.last_seen_at
      return { data: { ok: true, driver: drv }, error: null }
    }
    if (name === 'list_drivers') {
      if (mockNoAdmin) return { data: null, error: { code: 'ERR_FORBIDDEN', message: 'ERR_FORBIDDEN' } }
      const drs = tables['drivers'] || []
      const asg = tables['delivery_assignments'] || []
      const rows = drs.map((d: any) => ({
        id: d.id, driver_name: d.name, phone_number: d.phone, status: d.status,
        max_capacity: null, current_latitude: d.current_latitude ?? null, current_longitude: d.current_longitude ?? null,
        last_seen_at: d.last_seen_at ?? null, // R46 (m180): ให้ UI ตัดสินตำแหน่งเก่า
        active_assignments: asg.filter((a: any) => a.driver_id === d.id && ['assigned', 'accepted', 'in_transit'].includes(a.status)).length,
        last_active: d.last_seen_at ?? null,
      })).sort((a: any, b: any) => String(a.driver_name).localeCompare(String(b.driver_name)))
      return { data: { ok: true, drivers: rows, count: rows.length }, error: null }
    }

    if (name === 'assign_driver') {
      const p = params ?? {}
      if (mockNoAdmin) return { data: null, error: { code: 'ERR_FORBIDDEN', message: 'ERR_FORBIDDEN' } }
      const order = (tables['orders'] || []).find((o: any) => o.order_number === p.p_order_number)
      if (!order) return { data: null, error: { code: 'ERR_ORDER_NOT_FOUND', message: 'ERR_ORDER_NOT_FOUND' } }
      if (!['ready_for_dispatch', 'dispatched', 'confirmed', 'preparing'].includes(String(order.status))) {
        return { data: null, error: { code: 'ERR_ORDER_NOT_DISPATCHABLE', message: 'ERR_ORDER_NOT_DISPATCHABLE' } }
      }
      const drv = (tables['drivers'] || []).find((d: any) => d.id === p.p_driver_id)
      if (!drv) return { data: null, error: { code: 'ERR_DRIVER_NOT_FOUND', message: 'ERR_DRIVER_NOT_FOUND' } }
      // deterministic ON CONFLICT (order_number) reassignment: reset to 'assigned'
      const asg = (tables['delivery_assignments'] ||= [])
      const existing = asg.find((a: any) => a.order_number === p.p_order_number)
      const now = new Date().toISOString()
      if (existing) {
        existing.driver_id = drv.id
        existing.status = 'assigned'
        existing.accepted_at = null; existing.picked_up_at = null; existing.in_transit_at = null; existing.delivered_at = null
        existing.updated_at = now
      } else {
        asg.push({ id: 'das-' + Math.random().toString(36).slice(2, 10), order_number: p.p_order_number, driver_id: drv.id, status: 'assigned', assigned_at: now, accepted_at: null, picked_up_at: null, in_transit_at: null, delivered_at: null, cancelled_at: null, notes: '', created_at: now, updated_at: now })
      }
      drv.status = 'busy'
      return { data: { ok: true, order_number: p.p_order_number, driver_id: drv.id, status: 'assigned' }, error: null }
    }

    if (name === 'upsert_driver') {
      const p = params ?? {}
      if (mockNoAdmin) return { data: null, error: { code: 'ERR_FORBIDDEN', message: 'ERR_FORBIDDEN' } }
      if (!p.p_name || !p.p_phone) return { data: null, error: { code: 'ERR_MISSING_DRIVER_INFO', message: 'ERR_MISSING_DRIVER_INFO' } }
      const drs = (tables['drivers'] ||= [])
      const existing = drs.find((d: any) => d.phone === String(p.p_phone))
      const now = new Date().toISOString()
      if (existing) {
        existing.name = p.p_name
        existing.vehicle_label = p.p_vehicle_label ?? existing.vehicle_label ?? ''
        existing.updated_at = now
      } else {
        drs.push({ id: 'drv-' + Math.random().toString(36).slice(2, 10), name: String(p.p_name), phone: String(p.p_phone), vehicle_label: p.p_vehicle_label ?? '', status: 'available', current_latitude: null, current_longitude: null, last_seen_at: now, created_at: now, updated_at: now, user_id: null })
      }
      return { data: { ok: true, driver_id: existing?.id ?? drs[drs.length - 1].id }, error: null }
    }

    if (name === 'link_driver_user') {
      const p = params ?? {}
      if (mockNoAdmin) return { data: null, error: { code: 'ERR_FORBIDDEN', message: 'ERR_FORBIDDEN' } }
      const drv = (tables['drivers'] || []).find((d: any) => d.id === p.p_driver_id)
      if (!drv) return { data: null, error: { code: 'ERR_DRIVER_NOT_FOUND', message: 'ERR_DRIVER_NOT_FOUND' } }
      const taken = (tables['drivers'] || []).some((d: any) => d.user_id === p.p_user_id && d.id !== p.p_driver_id)
      if (taken) return { data: null, error: { code: 'ERR_USER_ALREADY_LINKED', message: 'ERR_USER_ALREADY_LINKED' } }
      drv.user_id = p.p_user_id
      drv.updated_at = new Date().toISOString()
      return { data: { ok: true, driver_id: drv.id, user_id: p.p_user_id }, error: null }
    }

    if (name === 'driver_accept_assignment') {
      const p = params ?? {}
      const drv = (tables['drivers'] || []).find((d: any) => d.user_id === MOCK_USER)
      if (!drv) return { data: null, error: { code: 'ERR_NOT_A_DRIVER', message: 'ERR_NOT_A_DRIVER' } }
      // 210: offline gate
      if (drv.status === 'offline') {
        return { data: null, error: { code: 'ERR_DRIVER_OFFLINE', message: 'ERR_DRIVER_OFFLINE' } }
      }
      const asg = (tables['delivery_assignments'] || []).find((a: any) => a.order_number === p.p_order_number && a.driver_id === drv.id && a.status === 'assigned')
      if (!asg) return { data: null, error: { code: 'ERR_ASSIGNMENT_NOT_ACCEPTABLE', message: 'ERR_ASSIGNMENT_NOT_ACCEPTABLE' } }
      asg.status = 'accepted'
      asg.accepted_at = asg.accepted_at || new Date().toISOString()
      asg.updated_at = new Date().toISOString()
      drv.status = 'busy'
      return { data: { ok: true, order_number: p.p_order_number, status: 'accepted' }, error: null }
    }

    if (name === 'driver_update_delivery_status') {
      const p = params ?? {}
      if (!['picked_up', 'in_transit', 'delivered'].includes(String(p.p_status))) {
        return { data: null, error: { code: 'ERR_INVALID_DELIVERY_STATUS', message: 'ERR_INVALID_DELIVERY_STATUS' } }
      }
      const drv = (tables['drivers'] || []).find((d: any) => d.user_id === MOCK_USER)
      if (!drv) return { data: null, error: { code: 'ERR_NOT_A_DRIVER', message: 'ERR_NOT_A_DRIVER' } }
      const asg = (tables['delivery_assignments'] || []).find((a: any) => a.order_number === p.p_order_number && a.driver_id === drv.id)
      if (!asg) return { data: null, error: { code: 'ERR_ASSIGNMENT_NOT_FOUND', message: 'ERR_ASSIGNMENT_NOT_FOUND' } }
      if (asg.status === 'delivered') return { data: null, error: { code: 'ERR_ALREADY_DELIVERED', message: 'ERR_ALREADY_DELIVERED' } }
      // 132 (A4): งานที่ปิดไปแล้ว (declined/cancelled) เปลี่ยนสถานะไม่ได้
      if (['declined', 'cancelled'].includes(String(asg.status))) {
        return { data: null, error: { code: 'ERR_ASSIGNMENT_CLOSED', message: 'ERR_ASSIGNMENT_CLOSED' } }
      }
      // 132 (A3) 540: 'delivered' ต้องบันทึก POD แล้วเท่านั้น (ERR_POD_REQUIRED) —
      // เดิม mock ปล่อยผ่าน = เทสต์เขียวแต่ของจริงพัง (สัญญา 132 แท้)
      if (p.p_status === 'delivered' && !asg.proof_of_delivery_path) {
        return { data: null, error: { code: 'ERR_POD_REQUIRED', message: 'ERR_POD_REQUIRED' } }
      }
      const order = (tables['orders'] || []).find((o: any) => o.order_number === p.p_order_number)
      if (!order) return { data: null, error: { code: 'ERR_ORDER_NOT_FOUND', message: 'ERR_ORDER_NOT_FOUND' } }
      // forward-only multi-hop sync validated against the canonical chain (041)
      const target = String(p.p_status) === 'picked_up' ? 'dispatched' : String(p.p_status) === 'in_transit' ? 'in_transit' : 'delivered'
      if (!['cancelled', 'failed', 'delivered'].includes(String(order.status))) {
        let hop: string | null = String(order.status)
        while (hop !== target) {
          const next: Record<string, string> = { ready_for_dispatch: 'dispatched', dispatched: 'in_transit', in_transit: 'arrived', arrived: 'delivered' }
          hop = next[hop as string] ?? null
          if (!hop) return { data: null, error: { code: 'ERR_DELIVERY_SYNC_BLOCKED', message: 'ERR_DELIVERY_SYNC_BLOCKED' } }
          order.status = hop
        }
        order.updated_at = new Date().toISOString()
      }
      asg.status = String(p.p_status)
      if (p.p_status === 'picked_up') asg.picked_up_at = asg.picked_up_at || new Date().toISOString()
      if (p.p_status === 'in_transit') asg.in_transit_at = asg.in_transit_at || new Date().toISOString()
      if (p.p_status === 'delivered') asg.delivered_at = asg.delivered_at || new Date().toISOString()
      asg.updated_at = new Date().toISOString()
      drv.status = p.p_status === 'delivered' ? 'available' : 'busy'
      return { data: { ok: true, order_number: p.p_order_number, status: p.p_status }, error: null }
    }

    if (name === 'my_deliveries') {
      const drv = (tables['drivers'] || []).find((d: any) => d.user_id === MOCK_USER)
      if (!drv) return { data: null, error: { code: 'ERR_NOT_A_DRIVER', message: 'ERR_NOT_A_DRIVER' } }

      // 210: offline gate — ไรเดอร์ offline ห้ามเข้าถึงงาน
      if (drv.status === 'offline') {
        return { data: null, error: { code: 'ERR_DRIVER_OFFLINE', message: 'ERR_DRIVER_OFFLINE' } }
      }

      const rpcParams = params ?? {}
      const pAssignedFrom = rpcParams.p_assigned_from ? new Date(rpcParams.p_assigned_from) : null
      const pAssignedTo = rpcParams.p_assigned_to ? new Date(rpcParams.p_assigned_to) : null
      const pScheduledFrom = rpcParams.p_scheduled_from ? new Date(rpcParams.p_scheduled_from) : null
      const pScheduledTo = rpcParams.p_scheduled_to ? new Date(rpcParams.p_scheduled_to) : null

      const rows = (tables['delivery_assignments'] || [])
        .filter((a: any) => a.driver_id === drv.id && a.status !== 'cancelled')
        .filter((a: any) => {
          if (pAssignedFrom && new Date(a.assigned_at) < pAssignedFrom) return false
          if (pAssignedTo && new Date(a.assigned_at) > pAssignedTo) return false
          const o = (tables['orders'] || []).find((x: any) => x.order_number === a.order_number)
          const sched = o?.delivery_round_id ? (tables['delivery_rounds'] || []).find((r: any) => r.id === o.delivery_round_id)?.scheduled_date : null
          if (pScheduledFrom && sched && new Date(sched) < pScheduledFrom) return false
          if (pScheduledTo && sched && new Date(sched) > pScheduledTo) return false
          return true
        })
        .map((a: any) => {
          const o = (tables['orders'] || []).find((x: any) => x.order_number === a.order_number)
          const round = o?.delivery_round_id ? (tables['delivery_rounds'] || []).find((r: any) => r.id === o.delivery_round_id) : null
          return {
            order_number: a.order_number, assignment_status: a.status, assigned_at: a.assigned_at, accepted_at: a.accepted_at,
            dropoff_detail: o?.delivery_address ?? '', dropoff_latitude: o?.dropoff_latitude ?? null, dropoff_longitude: o?.dropoff_longitude ?? null,
            order_status: o?.status ?? null, total_amount: o?.total_amount ?? null, payment_status: o?.payment_status ?? null, payment_method: o?.payment_method ?? null,
            scheduled_date: round?.scheduled_date ?? null,
            items: (tables['order_items'] || []).filter((i: any) => i.order_id === o?.id).map((i: any) => ({ product_name: i.product_name, quantity: i.quantity })),
          }
        })
        .sort((a: any, b: any) => String(b.assigned_at).localeCompare(String(a.assigned_at)))

      // 135 §6: offers[] = งานประกาศที่ยังว่างและฉันยังไม่กด "ไม่รับ"
      const offers = (tables['dispatch_offers'] || [])
        .filter((of: any) => {
          if (of.status !== 'offered') return false
          const o = (tables['orders'] || []).find((x: any) => x.order_number === of.order_number)
          if (!o || ['cancelled', 'failed', 'delivered'].includes(String(o.status))) return false
          return !(tables['dispatch_offer_declines'] || [])
            .some((d2: any) => d2.offer_id === of.id && d2.driver_id === drv.id)
        })
        .filter((of: any) => {
          const o = (tables['orders'] || []).find((x: any) => x.order_number === of.order_number)
          const round = o?.delivery_round_id ? (tables['delivery_rounds'] || []).find((r: any) => r.id === o.delivery_round_id) : null
          if (pScheduledFrom && round?.scheduled_date && new Date(round.scheduled_date) < pScheduledFrom) return false
          if (pScheduledTo && round?.scheduled_date && new Date(round.scheduled_date) > pScheduledTo) return false
          return true
        })
        .map((of: any) => {
          const o = (tables['orders'] || []).find((x: any) => x.order_number === of.order_number)
          const round = o?.delivery_round_id ? (tables['delivery_rounds'] || []).find((r: any) => r.id === o.delivery_round_id) : null
          return {
            order_number: of.order_number, assignment_status: 'offered', assigned_at: of.created_at, accepted_at: null,
            dropoff_detail: o?.delivery_address ?? '', dropoff_latitude: o?.dropoff_latitude ?? null, dropoff_longitude: o?.dropoff_longitude ?? null,
            order_status: o?.status ?? null, total_amount: o?.total_amount ?? null, payment_status: o?.payment_status ?? null, payment_method: o?.payment_method ?? null,
            scheduled_date: round?.scheduled_date ?? null,
            items: (tables['order_items'] || []).filter((i: any) => i.order_id === o?.id).map((i: any) => ({ product_name: i.product_name, quantity: i.quantity })),
          }
        })
      return { data: { ok: true, driver: drv, assignments: rows, offers }, error: null }
    }

    // ============ migration 132 (driver_attach_pod) + 136 (heartbeat) ============
    // mirror สัญญา server จริง: identity = JWT (MOCK_USER) เท่านั้น,
    // path ต้องอยู่ใต้โฟลเดอร์ driver ของตน, heartbeat เขียน driver_location_history
    if (name === 'driver_attach_pod') {
      const p = params ?? {}
      const drv = (tables['drivers'] || []).find((d: any) => d.user_id === MOCK_USER)
      if (!drv) return { data: null, error: { code: 'ERR_NOT_A_DRIVER', message: 'ERR_NOT_A_DRIVER' } }
      const path = String(p.p_object_path || '')
      if (!path) return { data: null, error: { code: 'ERR_POD_MISSING', message: 'ERR_POD_MISSING' } }
      // 132 169-172: path ต้องอยู่ใต้โฟลเดอร์ driver ของตน '<driver_id>/<file>'
      if (path.split('/')[0] !== drv.id) {
        return { data: null, error: { code: 'ERR_POD_PATH_FORBIDDEN', message: 'ERR_POD_PATH_FORBIDDEN' } }
      }
      const asg = (tables['delivery_assignments'] || []).find((a: any) => a.order_number === p.p_order_number && a.driver_id === drv.id)
      if (!asg) return { data: null, error: { code: 'ERR_ASSIGNMENT_NOT_FOUND', message: 'ERR_ASSIGNMENT_NOT_FOUND' } }
      if (['delivered', 'declined', 'cancelled'].includes(String(asg.status))) {
        return { data: null, error: { code: 'ERR_ASSIGNMENT_CLOSED', message: 'ERR_ASSIGNMENT_CLOSED' } }
      }
      asg.proof_of_delivery_path = path
      asg.proof_of_delivery_url = path
      asg.pod_captured_at = new Date().toISOString()
      asg.pod_latitude = p.p_latitude ?? null
      asg.pod_longitude = p.p_longitude ?? null
      asg.updated_at = new Date().toISOString()
      return { data: { ok: true, order_number: p.p_order_number, proof_of_delivery_path: path }, error: null }
    }

    if (name === 'driver_update_location') {
      const p = params ?? {}
      const drv = (tables['drivers'] || []).find((d: any) => d.user_id === MOCK_USER)
      if (!drv) return { data: null, error: { code: 'ERR_NOT_A_DRIVER', message: 'ERR_NOT_A_DRIVER' } }
      if (p.p_latitude == null || p.p_longitude == null) {
        return { data: null, error: { code: 'ERR_MISSING_DRIVER_INFO', message: 'ERR_MISSING_DRIVER_INFO' } }
      }
      const now = new Date().toISOString()
      drv.current_latitude = Number(p.p_latitude)
      drv.current_longitude = Number(p.p_longitude)
      drv.last_seen_at = now
      drv.updated_at = now
      ;(tables['driver_location_history'] ||= []).push({
        id: 'loc-' + Math.random().toString(36).slice(2, 10),
        driver_id: drv.id,
        order_number: p.p_order_number ?? null,
        latitude: Number(p.p_latitude),
        longitude: Number(p.p_longitude),
        recorded_at: now,
      })
      return { data: { ok: true, driver_id: drv.id }, error: null }
    }

    // ============ migration 135 (dispatch_offers) — ประกาศ/รับงาน atomic ============
    if (name === 'dispatch_order') {
      const p = params ?? {}
      if (mockNoAdmin) return { data: null, error: { code: 'ERR_FORBIDDEN', message: 'ERR_FORBIDDEN' } }
      const order = (tables['orders'] || []).find((o: any) => o.order_number === p.p_order_number)
      if (!order) return { data: null, error: { code: 'ERR_ORDER_NOT_FOUND', message: 'ERR_ORDER_NOT_FOUND' } }
      if (!['ready_for_dispatch', 'dispatched', 'confirmed', 'preparing'].includes(String(order.status))) {
        return { data: null, error: { code: 'ERR_ORDER_NOT_DISPATCHABLE', message: 'ERR_ORDER_NOT_DISPATCHABLE' } }
      }
      const offers = (tables['dispatch_offers'] ||= [])
      const existing = offers.find((o2: any) => o2.order_number === p.p_order_number)
      const now = new Date().toISOString()
      const offerId = existing?.id || ('dsp-' + Math.random().toString(36).slice(2, 10))
      if (existing) {
        // 135 §2: รอบประกาศใหม่ = เคลียร์ claim/push + ประวัติปฏิเสธของรอบก่อน
        existing.status = 'offered'
        existing.claimed_by_driver_id = null
        existing.claimed_at = null
        existing.rider_pushed_at = null
        existing.updated_at = now
        tables['dispatch_offer_declines'] = (tables['dispatch_offer_declines'] || []).filter((d2: any) => d2.offer_id !== offerId)
      } else {
        offers.push({
          id: offerId, order_number: p.p_order_number, branch_id: order.branch_id || 'branch-tenant-bmb-001-main',
          status: 'offered', claimed_by_driver_id: null, claimed_at: null, rider_pushed_at: null,
          created_at: now, updated_at: now,
        })
      }
      return { data: { ok: true, order_number: p.p_order_number, offer_id: offerId, status: 'offered' }, error: null }
    }

    if (name === 'claim_dispatch_offer') {
      const p = params ?? {}
      const drv = (tables['drivers'] || []).find((d: any) => d.user_id === MOCK_USER)
      if (!drv) return { data: null, error: { code: 'ERR_NOT_A_DRIVER', message: 'ERR_NOT_A_DRIVER' } }
      // 210: offline gate
      if (drv.status === 'offline') {
        return { data: null, error: { code: 'ERR_DRIVER_OFFLINE', message: 'ERR_DRIVER_OFFLINE' } }
      }
      const order = (tables['orders'] || []).find((o: any) => o.order_number === p.p_order_number)
      if (!order) return { data: null, error: { code: 'ERR_ORDER_NOT_FOUND', message: 'ERR_ORDER_NOT_FOUND' } }
      if (!['ready_for_dispatch', 'dispatched', 'confirmed', 'preparing'].includes(String(order.status))) {
        return { data: null, error: { code: 'ERR_ORDER_NOT_DISPATCHABLE', message: 'ERR_ORDER_NOT_DISPATCHABLE' } }
      }
      const offers = (tables['dispatch_offers'] ||= [])
      const offer = offers.find((o2: any) => o2.order_number === p.p_order_number)
      // 135 §3: atomic คนแรกได้คนเดียว — ไม่มีประกาศ/ถูกจองแล้ว = ERR_OFFER_NOT_AVAILABLE
      if (!offer || offer.status !== 'offered') {
        return { data: null, error: { code: 'ERR_OFFER_NOT_AVAILABLE', message: 'ERR_OFFER_NOT_AVAILABLE' } }
      }
      const asgAll = (tables['delivery_assignments'] ||= [])
      const curAsg = asgAll.find((a: any) => a.order_number === p.p_order_number)
      if (curAsg && ['assigned', 'accepted', 'picked_up', 'in_transit'].includes(String(curAsg.status))) {
        return { data: null, error: { code: 'ERR_OFFER_NOT_AVAILABLE', message: 'ERR_OFFER_NOT_AVAILABLE' } }
      }
      const now = new Date().toISOString()
      offer.status = 'claimed'
      offer.claimed_by_driver_id = drv.id
      offer.claimed_at = now
      offer.updated_at = now
      if (curAsg) {
        // 135 §3 ON CONFLICT (order_number): claim = accept ในตัว + reset ของรอบก่อน
        Object.assign(curAsg, {
          driver_id: drv.id, status: 'accepted', assigned_at: now, accepted_at: now,
          picked_up_at: null, in_transit_at: null, delivered_at: null,
          proof_of_delivery_url: null, proof_of_delivery_path: null, pod_captured_at: null,
          declined_at: null, decline_reason: null, cancelled_at: null, cancel_reason: null,
          updated_at: now,
        })
      } else {
        asgAll.push({
          id: 'das-' + Math.random().toString(36).slice(2, 10), order_number: p.p_order_number, driver_id: drv.id,
          status: 'accepted', assigned_at: now, accepted_at: now, picked_up_at: null, in_transit_at: null,
          delivered_at: null, proof_of_delivery_url: null, proof_of_delivery_path: null, pod_captured_at: null,
          declined_at: null, decline_reason: null, cancelled_at: null, cancel_reason: null,
          notes: 'claimed by rider', created_at: now, updated_at: now,
        })
      }
      drv.status = 'busy'
      drv.last_seen_at = now
      return { data: { ok: true, order_number: p.p_order_number, driver_id: drv.id, status: 'accepted' }, error: null }
    }

    if (name === 'driver_decline_offer') {
      const p = params ?? {}
      const drv = (tables['drivers'] || []).find((d: any) => d.user_id === MOCK_USER)
      if (!drv) return { data: null, error: { code: 'ERR_NOT_A_DRIVER', message: 'ERR_NOT_A_DRIVER' } }
      const offers = (tables['dispatch_offers'] ||= [])
      const offer = offers.find((o2: any) => o2.order_number === p.p_order_number && o2.status === 'offered')
      if (!offer) return { data: null, error: { code: 'ERR_OFFER_NOT_AVAILABLE', message: 'ERR_OFFER_NOT_AVAILABLE' } }
      const declines = (tables['dispatch_offer_declines'] ||= [])
      if (!declines.some((d2: any) => d2.offer_id === offer.id && d2.driver_id === drv.id)) {
        declines.push({ offer_id: offer.id, driver_id: drv.id })
      }
      return { data: { ok: true, order_number: p.p_order_number, status: 'declined' }, error: null }
    }

    if (name === 'cancel_dispatch_offer') {
      const p = params ?? {}
      if (mockNoAdmin) return { data: null, error: { code: 'ERR_FORBIDDEN', message: 'ERR_FORBIDDEN' } }
      const offers = (tables['dispatch_offers'] ||= [])
      const offer = offers.find((o2: any) => o2.order_number === p.p_order_number && o2.status === 'offered')
      if (!offer) return { data: null, error: { code: 'ERR_OFFER_NOT_AVAILABLE', message: 'ERR_OFFER_NOT_AVAILABLE' } }
      offer.status = 'cancelled'
      offer.updated_at = new Date().toISOString()
      return { data: { ok: true, order_number: p.p_order_number, status: 'cancelled' }, error: null }
    }

    // ============ PHASE 3B handlers (migration 025 cancel_order + 024 ensure_rounds_for_date) ============
    if (name === 'cancel_order') {
      const p = params ?? {}
      const order = (tables['orders'] || []).find((o: any) => o.order_number === p.p_order_number)
      if (!order) return { data: null, error: { code: 'ERR_ORDER_NOT_FOUND', message: 'ERR_ORDER_NOT_FOUND' } }
      // mock context: authenticated user = 'auth-test-user' (owner semantics, admin unsupported here)
      if (order.customer_ref && order.customer_ref !== 'auth-test-user') {
        return { data: null, error: { code: 'ERR_FORBIDDEN', message: 'ERR_FORBIDDEN' } }
      }
      if (order.status === 'cancelled') {
        return { data: { ok: true, order_number: p.p_order_number, status: 'cancelled', idempotent: true }, error: null }
      }
      if (order.status !== 'pending') {
        return { data: null, error: { code: 'ERR_CANCEL_WINDOW_PASSED', message: 'ERR_CANCEL_WINDOW_PASSED' } }
      }
      // D-5 cancel window (order_policy cancel_window_minutes, default 5)
      const ageMin = (Date.now() - new Date(order.created_at).getTime()) / 60000
      if (ageMin > 5) {
        return { data: null, error: { code: 'ERR_CANCEL_WINDOW_PASSED', message: 'ERR_CANCEL_WINDOW_PASSED' } }
      }
      const previousStatus = String(order.status)
      order.status = 'cancelled'
      order.updated_at = new Date().toISOString()
      // capacity release (025 trigger semantics; mock has no corruption invariant)
      if (order.delivery_round_id) {
        const round = (tables['delivery_rounds'] || []).find((r: any) => r.id === order.delivery_round_id)
        if (round && Number(round.current_count) > 0) round.current_count = Number(round.current_count) - 1
      }
      return {
        data: {
          ok: true,
          order_number: p.p_order_number,
          status: 'cancelled',
          order_mode: order.order_mode || 'SAME_DAY',
          previous_status: previousStatus,
          capacity_released: !!order.delivery_round_id,
          inventory_restored: previousStatus === 'confirmed' || previousStatus === 'preparing',
          note: order.payment_status === 'paid'
            ? 'order was paid — refund via stripe-refund EF is an admin follow-up'
            : 'no payment captured',
        },
        error: null,
      }
    }

    if (name === 'ensure_rounds_for_date') {
      const p = params ?? {}
      const date = String(p.p_date || p.date || '')
      if (!date) return { data: null, error: { code: 'ERR_MISSING_DATE', message: 'ERR_MISSING_DATE' } }
      const today = new Date().toISOString().slice(0, 10)
      if (date < today) return { data: null, error: { code: 'ERR_DATE_IN_PAST', message: 'ERR_DATE_IN_PAST' } }
      const keys = ['morning', 'midday', 'evening'] as const
      const created: string[] = []
      for (const key of keys) {
        const id = `round-${date.replace(/-/g, '')}-${key}`
        if ((tables['delivery_rounds'] || []).some((r: any) => r.id === id)) continue
        // template = latest existing row for that round_key (deterministic instantiation)
        const tpl = (tables['delivery_rounds'] || [])
          .filter((r: any) => (r.round_key || r.name) === key)
          .sort((a: any, b: any) => String(b.scheduled_date).localeCompare(String(a.scheduled_date)))[0]
        if (!tpl) return { data: null, error: { code: 'ERR_ROUND_TEMPLATE_MISSING', message: 'ERR_ROUND_TEMPLATE_MISSING: ' + key } }
        ;(tables['delivery_rounds'] ||= []).push({
          ...clone(tpl),
          id,
          scheduled_date: date,
          date,
          current_count: 0,
          status: 'active',
          branch_id: tpl.branch_id || 'branch-test-1',
        })
        created.push(id)
      }
      return { data: { ok: true, created: created.length, rounds: created }, error: null }
    }

// ============ PHASE 1 RPC handlers (migration 017 pre-order + 018 audit) ============
    if (name === 'create_pre_order_with_items') {
      const p = params ?? {}
      const products = tables['products'] || []
      const prod = products.find((x: any) => x.id === p.p_product_id)
      if (!prod) return { data: null, error: { code: 'ERR_PRODUCT_NOT_FOUND', message: 'ERR_PRODUCT_NOT_FOUND' } }
      if (!prod.is_preorder) return { data: null, error: { code: 'ERR_NOT_PREORDER_PRODUCT', message: 'ERR_NOT_PREORDER_PRODUCT' } }
      if (!prod.is_available) return { data: null, error: { code: 'ERR_PRODUCT_UNAVAILABLE', message: 'ERR_PRODUCT_UNAVAILABLE' } }
      const qty = Number(p.p_quantity || 0)
      if (qty < 1) return { data: null, error: { code: 'ERR_QUANTITY_INVALID', message: 'ERR_QUANTITY_INVALID' } }
      const rounds = tables['delivery_rounds'] || []
      const round = rounds.find((r: any) => r.id === p.p_delivery_round_id)
      if (!round) return { data: null, error: { code: 'ERR_ROUND_NOT_FOUND', message: 'ERR_ROUND_NOT_FOUND' } }
      if (!['active', 'open', 'scheduled'].includes(String(round.status))) {
        return { data: null, error: { code: 'ERR_ROUND_CLOSED', message: 'ERR_ROUND_CLOSED' } }
      }
      if (Number(round.current_count) >= Number(round.max_capacity)) {
        return { data: null, error: { code: 'ERR_ROUND_FULL', message: 'ERR_ROUND_FULL' } }
      }
      // authoritative price from seeded products — client price (if any) is ignored
      const unit = Number(prod.price)
      const total = Math.round(unit * qty * 100) / 100
      const orderNumber = `PO-${String(p.p_scheduled_date || '').replace(/-/g, '')}-${String(Math.floor(Math.random() * 900) + 100)}`
      const row: any = {
        id: `po-test-${Date.now()}`,
        order_number: orderNumber,
        customer_id: 'auth-test-user',
        customer_ref: 'auth-test-user',
        customer_name: String(p.p_customer_name || 'Guest'),
        customer_phone: String(p.p_customer_phone || ''),
        product_id: prod.id,
        product_name: prod.name,
        quantity: qty,
        unit_price: unit,
        total_amount: total,
        delivery_round_id: String(p.p_delivery_round_id),
        scheduled_date: String(p.p_scheduled_date || round.scheduled_date || ''),
        delivery_latitude: p.p_delivery_latitude,
        delivery_longitude: p.p_delivery_longitude,
        delivery_address: String(p.p_delivery_address || ''),
        status: 'pending',
        special_instructions: String(p.p_special_instructions || ''),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
      ;(tables['pre_orders'] ||= []).push(clone(row))
      round.current_count = Number(round.current_count) + 1
      return {
        data: {
          id: row.id,
          order_number: orderNumber,
          product_id: prod.id,
          product_name: prod.name,
          quantity: qty,
          unit_price: unit,
          total_amount: total,
          delivery_round_id: String(p.p_delivery_round_id),
          round_display_name: round.display_name,
          scheduled_date: String(row.scheduled_date),
          status: 'pending',
          customer_ref: 'auth-test-user',
        },
        error: null,
      }
    }

    if (name === 'quote_pre_order') {
      const p = params ?? {}
      const prod = (tables['products'] || []).find((x: any) => x.id === p.p_product_id)
      if (!prod) return { data: null, error: { code: 'ERR_PRODUCT_NOT_FOUND', message: 'ERR_PRODUCT_NOT_FOUND' } }
      const q = Math.max(Number(p.p_quantity || 1), 1)
      const unit = Number(prod.price)
      return { data: { product_id: prod.id, unit_price: unit, quantity: q, total_amount: Math.round(unit * q * 100) / 100 }, error: null }
    }

    if (name === 'cancel_pre_order') {
      const p = params ?? {}
      const orders = tables['pre_orders'] || []
      const po = orders.find((o: any) => o.order_number === p.p_order_number)
      if (!po) return { data: null, error: { code: 'ERR_ORDER_NOT_FOUND', message: 'ERR_ORDER_NOT_FOUND' } }
      if (['cancelled', 'expired', 'delivered', 'picked_up'].includes(String(po.status))) {
        return { data: null, error: { code: 'ERR_ORDER_TERMINAL', message: 'ERR_ORDER_TERMINAL' } }
      }
      po.status = 'cancelled'
      po.cancelled_at = new Date().toISOString()
      po.updated_at = new Date().toISOString()
      if (po.delivery_round_id) {
        const round = (tables['delivery_rounds'] || []).find((r: any) => r.id === po.delivery_round_id)
        if (round) round.current_count = Math.max(Number(round.current_count) - 1, 0)
      }
      return { data: { ok: true, order_number: p.p_order_number, status: 'cancelled' }, error: null }
    }

    if (name === 'append_audit_log') {
      const p = params ?? {}
      ;(tables['audit_logs'] ||= []).push(clone({
        id: `alog-test-${Date.now()}`,
        user_id: 'auth-test-user',
        user_email: p.p_user_email || null,
        action: p.p_action,
        entity_type: p.p_entity_type || '',
        entity_id: p.p_entity_id || null,
        description: p.p_description || '',
        metadata: p.p_metadata || {},
        created_at: new Date().toISOString(),
      }))
      return { data: { ok: true, id: `alog-test-${Date.now()}`, user_id: 'auth-test-user' }, error: null }
    }
// ============ PHASE 2 KITCHEN RPC handlers (migration 019 contract) ============
    if (name === 'get_inventory_requirements') {
      const p = params ?? {}
      const prod = (tables['products'] || []).find((x: any) => x.id === p.p_product_id)
      if (!prod) return { data: null, error: { code: 'ERR_PRODUCT_NOT_FOUND', message: 'ERR_PRODUCT_NOT_FOUND' } }
      const qty = Math.max(Number(p.p_quantity || 1), 1)
      // DEMO recipe map (mirrors migration 019 seed) — prod-1 requires ing-1 0.25 + ing-3 1
      const reqs: Array<[string, number]> = prod.id === 'prod-1' ? [['ing-1', 0.25], ['ing-3', 1]] : []
      const requirements = reqs.map(([ing, per]) => {
        const inv = (tables['inventory'] || []).find((i: any) => i.id === ing)
        return {
          ingredient_id: ing,
          ingredient_name: inv ? inv.name : ing,
          unit: inv ? inv.unit : 'unit',
          quantity_per_unit: per,
          required: per * qty,
          current_stock: inv ? Number(inv.current_stock) : 0,
          min_stock: inv ? Number(inv.min_stock) : 0,
          feasible: inv ? Number(inv.current_stock) >= per * qty : false,
        }
      })
      return {
        data: {
          ok: true, product_id: prod.id, quantity: qty,
          feasible: requirements.every((r: any) => r.feasible),
          requirements,
        },
        error: null,
      }
    }

    if (name === 'kitchen_queue') {
      const p = params ?? {}
      const batches = (tables['production_batches'] || []).filter((b: any) =>
        (p.p_delivery_round_id == null || b.delivery_round_id === p.p_delivery_round_id))
      const items = tables['production_batch_items'] || []
      return {
        data: {
          ok: true,
          batches: batches.map((b: any) => ({
            batch_id: b.id,
            delivery_round_id: b.delivery_round_id,
            scheduled_date: b.scheduled_date,
            status: b.status,
            items: items.filter((i: any) => i.batch_id === b.id).map((i: any) => ({
              item_id: i.id, order_number: i.order_number, product_name: i.product_name,
              quantity: i.quantity, status: i.status,
            })),
          })),
        },
        error: null,
      }
    }

    if (name === 'create_production_batch') {
      const p = params ?? {}
      const round = (tables['delivery_rounds'] || []).find((r: any) => r.id === p.p_delivery_round_id)
      if (!round) return { data: null, error: { code: 'ERR_ROUND_NOT_FOUND', message: 'ERR_ROUND_NOT_FOUND' } }
      const batchId = `batch-mock-${Date.now()}`
      const orders = (tables['orders'] || []).filter((o: any) => o.delivery_round_id === p.p_delivery_round_id && (o.status === 'confirmed' || o.status === 'preparing'))
      let n = 0
      for (const o of orders) {
        for (const oi of (tables['order_items'] || []).filter((x: any) => x.order_id === o.id)) {
          ;(tables['production_batch_items'] ||= []).push({
            id: `pbi-${batchId}-${n}`, batch_id: batchId, order_id: o.id,
            order_number: o.order_number, product_id: oi.product_id,
            product_name: oi.product_name, quantity: oi.quantity, status: 'queued',
            created_at: new Date().toISOString(),
          })
          n++
        }
      }
      ;(tables['production_batches'] ||= []).push({
        id: batchId, delivery_round_id: p.p_delivery_round_id,
        scheduled_date: p.p_scheduled_date || new Date().toISOString().slice(0, 10),
        status: 'open', created_by: 'auth-test-user', created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      })
      return { data: { ok: true, batch_id: batchId, delivery_round_id: p.p_delivery_round_id, items_count: n }, error: null }
    }
if (name === 'deduct_inventory_for_order') {
      const p = params ?? {}
      const order = (tables['orders'] || []).find((o: any) => o.order_number === p.p_order_number)
      if (!order) return { data: null, error: { code: 'ERR_ORDER_NOT_FOUND', message: 'ERR_ORDER_NOT_FOUND' } }
      const already = (tables['inventory_transactions'] || []).some((t: any) => t.reference_type === 'order' && t.reference_id === p.p_order_number)
      if (already) return { data: { ok: true, idempotent: true, order_number: p.p_order_number }, error: null }
      for (const oi of (tables['order_items'] || []).filter((x: any) => x.order_id === order.id)) {
        if (oi.product_id === 'prod-1') {
          const ing = (tables['inventory'] || []).find((i: any) => i.id === 'ing-1')
          if (ing) {
            ing.current_stock = Number(ing.current_stock) - Number(oi.quantity) * 0.25
            ;(tables['inventory_transactions'] ||= []).push({
              id: `itx-${Date.now()}`, inventory_id: 'ing-1', type: 'out',
              quantity: Number(oi.quantity) * 0.25, reference_type: 'order',
              reference_id: p.p_order_number, notes: 'auto-deduct', created_by: 'auth-test-user',
              created_at: new Date().toISOString(),
            })
          }
        }
      }
      return { data: { ok: true, idempotent: false, order_number: p.p_order_number }, error: null }
    }

    if (name === 'restore_inventory_for_order') {
      const p = params ?? {}
      const tx = (tables['inventory_transactions'] || []).filter((t: any) => t.reference_type === 'order' && t.reference_id === p.p_order_number)
      if (tx.length === 0) return { data: { ok: true, idempotent: true, order_number: p.p_order_number, restored_amount: 0 }, error: null }
      for (const t of tx) {
        const ing = (tables['inventory'] || []).find((i: any) => i.id === t.inventory_id)
        if (ing) ing.current_stock = Number(ing.current_stock) + Number(t.quantity)
      }
      tables['inventory_transactions'] = (tables['inventory_transactions'] || []).filter((t: any) => !(t.reference_type === 'order' && t.reference_id === p.p_order_number))
      return { data: { ok: true, idempotent: false, order_number: p.p_order_number, restored_amount: tx.length }, error: null }
    }
// ============ PHASE 4 RPC handlers (migration 021 contract) ============
    if (name === 'get_ai_memory') {
      const mem = (tables['ai_customer_memory'] || []).find((m: any) => m.user_id === 'auth-test-user')
      return { data: { ok: true, memory: mem ? mem.memory : {} }, error: null }
    }

    if (name === 'save_ai_memory') {
      const p = params ?? {}
      const i = (tables['ai_customer_memory'] || []).findIndex((m: any) => m.user_id === 'auth-test-user')
      if (i >= 0) (tables['ai_customer_memory'] as any[])[i].memory = { ...((tables['ai_customer_memory'] as any[])[i].memory || {}), ...(p.p_memory || {}) }
      else (tables['ai_customer_memory'] ||= []).push({ user_id: 'auth-test-user', memory: { ...(p.p_memory || {}) }, updated_at: new Date().toISOString() })
      return { data: { ok: true, user_id: 'auth-test-user' }, error: null }
    }

    if (name === 'record_system_error') {
      const p = params ?? {}
      ;(tables['system_errors'] ||= []).push({
        id: `err-mock-${Date.now()}`, source: p.p_source || 'client', level: p.p_level || 'error',
        message: p.p_message || '', details: p.p_details || {}, user_id: 'auth-test-user',
        created_at: new Date().toISOString(),
      })
      return { data: { ok: true, id: `err-mock-${Date.now()}` }, error: null }
    }

    if (name === 'create_notification') {
      const p = params ?? {}
      ;(tables['notifications'] ||= []).push({
        id: `notif-mock-${Date.now()}`, customer_id: p.p_customer_id || 'auth-test-user',
        user_id: 'auth-test-user', title: p.p_title || '', message: p.p_message || '',
        is_read: false, notification_type: p.p_category || 'Transactional',
        category: p.p_category || 'Transactional', created_at: new Date().toISOString(),
      })
      return { data: { ok: true, id: `notif-mock-${Date.now()}`, suppressed: false, category: p.p_category || 'Transactional' }, error: null }
    }

    if (name === 'set_notification_pref') {
      return { data: { ok: true, channels: { [params?.p_channel || 'Marketing']: params?.p_enabled ?? true } }, error: null }
    }
if (name === 'customer_intelligence') {
      const p = params ?? {}
      const orders = tables['orders'] || []
      const mine = orders.filter((o: any) => o.customer_ref === 'auth-test-user' && o.payment_status === 'paid')
      const row = {
        user_id: 'auth-test-user', total_orders: mine.length, total_revenue: mine.reduce((s: number, o: any) => s + Number(o.total_amount || 0), 0),
        average_order_value: mine.length ? Math.round((mine.reduce((s: number, o: any) => s + Number(o.total_amount || 0), 0) / mine.length) * 100) / 100 : 0,
        days_since_last_order: mine.length ? 1 : null, last_order_at: mine.length ? mine[0].created_at : null,
        segment: mine.length >= 2 ? 'regular' : 'new',
      }
      if (p.p_user_id) return { data: { ok: true, customer: row }, error: null }
      return { data: { ok: true, customers: [row] }, error: null }
    }

    if (name === 'submit_content_for_approval') {
      const p = params ?? {}
      const id = `cap-mock-${Date.now()}`
      ;(tables['content_approvals'] ||= []).push({
        id, content_type: p.p_content_type || 'promotion', title: p.p_title || '', body: p.p_body || '',
        status: 'pending', created_by: 'auth-test-user', created_at: new Date().toISOString(),
      })
      return { data: { ok: true, id, status: 'pending' }, error: null }
    }

    if (name === 'review_content') {
      const p = params ?? {}
      const row = (tables['content_approvals'] || []).find((x: any) => x.id === p.p_approval_id)
      if (!row || row.status !== 'pending') return { data: null, error: { code: 'ERR_APPROVAL_NOT_PENDING', message: 'ERR_APPROVAL_NOT_PENDING' } }
      row.status = p.p_decision
      row.reviewed_at = new Date().toISOString()
      return { data: { ok: true, id: p.p_approval_id, status: p.p_decision }, error: null }
    }
    // ============ W5-1 / migration 050 — secure guest tracking RPC ============
    if (name === 'track_order') {
      const p = params ?? {}
      // migration 051 parity: canonicalize Thai local 0XXXXXXXXX → 66XXXXXXXXX
      const norm = (raw: any) => {
        const dig = String(raw || '').replace(/[^0-9]/g, '')
        return dig.length === 10 && dig.startsWith('0') ? '66' + dig.slice(1) : dig
      }
      const digits = norm(p.p_phone)
      if (!String(p.p_order_number || '').trim() || !digits) {
        return { data: { found: false }, error: null }
      }
      const order = (tables['orders'] || []).find(
        (o: any) =>
          String(o.order_number) === String(p.p_order_number).trim() &&
          norm(o.customer_phone) === digits,
      )
      if (!order) return { data: { found: false }, error: null }
      // tracking-scope fields ONLY — mirrors migration 050 contract
      const items = (tables['order_items'] || [])
        .filter((i: any) => i.order_id === order.id)
        .map((i: any) => ({
          product_id: i.product_id,
          product_name: i.product_name,
          quantity: i.quantity,
          unit_price: i.unit_price,
        }))
      const intent = (tables['payment_intents'] || [])
        .filter((x: any) => x.order_number === order.order_number)
        .sort((a: any, b: any) => String(b.created_at).localeCompare(String(a.created_at)))[0]
      return {
        data: {
          found: true,
          order: {
            order_number: order.order_number,
            status: order.status,
            order_mode: order.order_mode ?? 'SAME_DAY',
            payment_status: order.payment_status,
            delivery_method: order.delivery_method,
            delivery_round_id: order.delivery_round_id,
            scheduled_date: order.scheduled_date,
            total_amount: order.total_amount,
            created_at: order.created_at,
            receipt_url: intent?.receipt_url ?? null,
          },
          items,
        },
        error: null,
      }
    }
    // ============ CAT-02 / migration 039 — menu schedule RPCs ============
    if (name === 'set_menu_schedule') {
      const p = params ?? {}
      if (mockNoAdmin) return { data: null, error: { code: 'ERR_FORBIDDEN', message: 'ERR_FORBIDDEN' } }
      const pDate = String(p.p_scheduled_date || '')
      const today2 = new Date().toISOString().slice(0, 10)
      if (!pDate || pDate < today2) return { data: null, error: { code: 'ERR_INVALID_MENU_DATE', message: 'ERR_INVALID_MENU_DATE' } }
      if (!Array.isArray(p.p_items)) return { data: null, error: { code: 'ERR_INVALID_MENU_ITEMS', message: 'ERR_INVALID_MENU_ITEMS' } }
      const prods = tables['products'] || []
      for (const it of p.p_items) {
        if (!it.product_id || !prods.some((x: any) => x.id === it.product_id)) {
          return { data: null, error: { code: 'ERR_PRODUCT_NOT_FOUND', message: 'ERR_PRODUCT_NOT_FOUND' } }
        }
      }
      // Mirror migration 039 ON CONFLICT semantics: duplicate payload entries
      // for the same (date, product) collapse to one row (last wins).
      const byProduct = new Map<string, any>()
      for (const it of p.p_items) {
        byProduct.set(String(it.product_id), {
          id: `ms-${pDate}-${it.product_id}`,
          scheduled_date: pDate,
          product_id: it.product_id,
          delivery_round_key: it.delivery_round_key || null,
          is_published: false,
          note: it.note || '',
          created_by: 'auth-test-user',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
      }
      tables['menu_schedule'] = (tables['menu_schedule'] || []).filter((s: any) => s.scheduled_date !== pDate)
      for (const row of byProduct.values()) (tables['menu_schedule'] ||= []).push(row)
      return { data: { ok: true, date: pDate, items: byProduct.size, published: false }, error: null }
    }

    if (name === 'publish_menu_schedule') {
      const p = params ?? {}
      if (mockNoAdmin) return { data: null, error: { code: 'ERR_FORBIDDEN', message: 'ERR_FORBIDDEN' } }
      const pDate2 = String(p.p_scheduled_date || '')
      const rows = (tables['menu_schedule'] || []).filter((s: any) => s.scheduled_date === pDate2)
      // === Migration 256 mirror (R206 ceiling from order_policy; server remains the only authority) ===
      if (p.p_publish !== false) {
        if (rows.length === 0) {
          return { data: null, error: { code: 'ERR_MENU_NOT_FOUND', message: `ERR_MENU_NOT_FOUND: no schedule for ${pDate2}` } }
        }
        const policyRow = (tables['business_settings'] || []).find((s: any) => s.key === 'order_policy')
        const rawCeiling = Number(policyRow?.value?.preorder_menus_per_day)
        const ceiling = Number.isFinite(rawCeiling) ? Math.min(7, Math.max(1, Math.round(rawCeiling))) : 2
        if (rows.length > ceiling) {
          return { data: null, error: { code: 'ERR_MENU_COUNT_INVALID', message: `ERR_MENU_COUNT_INVALID: ${rows.length} entries for ${pDate2} (max ${ceiling} per day)` } }
        }
        const prods = tables['products'] || []
        const validCount = rows.filter((r: any) => {
          const prod = prods.find((x: any) => x.id === r.product_id)
          return !!prod && prod.is_available === true && (prod.available_preorder ?? prod.is_preorder ?? false) === true && prod.archived !== true
        }).length
        if (validCount !== rows.length) {
          return { data: null, error: { code: 'ERR_PRODUCT_INVALID', message: `ERR_PRODUCT_INVALID: ${validCount} valid PRE_ORDER menus (disabled/archived/non-preorder product in schedule)` } }
        }
      }
      for (const r of rows) r.is_published = p.p_publish !== false
      return { data: { ok: true, date: pDate2, rows: rows.length }, error: null }
    }

    return { data: null, error: { code: 'PGRST202', message: 'rpc not mocked' } }
  }

  // Test hook: simulate a non-admin authenticated caller for the 054 gate.
  function setNoAdmin(v: boolean) {
    mockNoAdmin = v
  }

  // ============ Edge Function mock (supabase.functions.invoke) ============
  const invokeHandlers: Record<string, (body: any) => Promise<{ data: any; error: any }>> = {}

  function setInvokeHandler(name: string, handler: (body: any) => Promise<{ data: any; error: any }>) {
    invokeHandlers[name] = handler
  }

  const functions = {
    async invoke(fnName: string, options: { body?: any } = {}): Promise<{ data: any; error: any }> {
      const handler = invokeHandlers[fnName]
      if (!handler) return { data: null, error: { message: `Function '${fnName}' not mocked` } }
      return handler(options?.body ?? {})
    },
  }

  // ============ CAT-03: Storage mock (bmb-images) ============
  const storageObjects: { bucket: string; path: string; data: any }[] = []

  const storage = {
    from(bucket: string) {
      return {
        async upload(path: string, file: any, _opts?: any) {
          // mirrors migration 011/057 policy: INSERT requires an authenticated caller
          if (mockNoAdmin) return { data: null, error: { message: 'ERR_FORBIDDEN (storage: anon write denied)' } }
          const blob = file instanceof Blob ? file : new Blob([String(file ?? '')])
          storageObjects.push({ bucket, path, data: blob })
          return { data: { path, id: path, fullPath: `${bucket}/${path}` }, error: null }
        },
        getPublicUrl(path: string) {
          return { data: { publicUrl: `https://storage.mock.local/object/public/${bucket}/${path}` } }
        },
        async remove(paths: string[]) {
          if (mockNoAdmin) return { data: null, error: { message: 'ERR_FORBIDDEN (storage: anon delete denied)' } }
          let removed = 0
          for (const p of paths) {
            const i = storageObjects.findIndex((o) => o.bucket === bucket && o.path === p)
            if (i >= 0) { storageObjects.splice(i, 1); removed++ }
          }
          return { data: removed > 0 ? [{ name: paths[0] }] : [], error: null }
        },
        async list(path = '') {
          return { data: storageObjects.filter((o) => o.bucket === bucket && o.path.startsWith(path)).map((o) => ({ name: o.path })), error: null }
        },
      }
    },
  }

  return {
    from,
    rpc,
    storage,
    functions,
    // Minimal auth surface — the mock session user is always MOCK_USER (041
    // driver identity tests rely on this).
    auth: {
      getSession: async () => ({ data: { session: { user: { id: MOCK_USER } } }, error: null }),
      getUser: async () => ({ data: { user: { id: MOCK_USER } }, error: null }),
    },
    __setInvokeHandler: setInvokeHandler,
    __setNoAdmin: setNoAdmin,
    __setMockUser: (userId: string) => { MOCK_USER = userId },
    __tables: tables,
    __reset() {
      orderSubmissions.clear()
      const fresh = clone(seed) as Record<string, MockRow[]>
      for (const k of Object.keys(fresh)) tables[k] = fresh[k]
      for (const k of Object.keys(tables)) {
        if (!(k in fresh)) delete tables[k]
      }
      mockNoAdmin = !!opts?.noAdmin
    },
  }
}