// ============================================
// Bite Me Baby — Shared Store Status / Menu Calendar lines (pure)
// ============================================
// R159 (Owner 2026-12-01): ดึงตรรกะ "STORE STATUS (สด)" + "MENU CALENDAR" จาก
//   shopContext.ts (server EF) มาไว้ที่นี่เป็น PURE helper เพื่อให้ client
//   (src/lib/aiDbContext.ts) และ server (supabase/functions/_shared/shopContext.ts)
//   ใช้ตรรกะชุดเดียวกัน — ปิดช่องว่าง "context builder สองทาง" (G5)
//
// ไฟล์นี้ห้ามมี Deno/EF API (fetch/Deno) — pure เท่านั้น เพื่อ bundle ได้ทั้งฝั่ง
//   client (Vite) และ EF (Deno). shopContext.ts import ด้วย relative `./` ·
//   aiDbContext.ts import ด้วย `../../supabase/functions/_shared/`
// ZERO-FAKE: ข้อมูลขาด/ดึงไม่ได้ = บอกตามจริง ห้ามเดา
// ============================================

export interface RoundStatusRow {
  status?: string | null
  display_name?: string | null
  cutoff_time?: string | null
  pre_order_cutoff?: string | null
  delivery_start?: string | null
  delivery_end?: string | null
  max_capacity?: number | string | null
  current_count?: number | string | null
  scheduled_date?: string | null
  round_key?: string | null
}

/** 'HH:mm' / 'HH:mm:ss' → ms-of-day หรือ null (Number('') = 0 ต้อง reject ก่อน — mirror deliveryRoundStatus) */
function msOfDayOf(value: string | null | undefined): number | null {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  const parts = raw.split(':')
  const h = Number(parts[0])
  const m = Number(parts[1] ?? 0)
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null
  return h * 3_600_000 + m * 60_000
}

/** Bangkok date key YYYY-MM-DD (UTC+7) */
function bkkDateKey(utcMs: number): string {
  return new Date(utcMs + 7 * 60 * 60_000).toISOString().slice(0, 10)
}

/** Bangkok date label: "วัน<ชื่อวัน>ที่ <วัน> <เดือน> <ปีพ.ศ.>" — ใช้เป็น anchor วันที่สำหรับ AI */
function bkkDateLabelThai(utcMs: number): string {
  const d = new Date(utcMs + 7 * 60 * 60_000)
  const dayNames = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
  const monthNames = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
  ]
  const day = d.getUTCDate()
  const month = monthNames[d.getUTCMonth()]
  const year = d.getUTCFullYear() + 543 // พ.ศ.
  return `วัน${dayNames[d.getUTCDay()]}ที่ ${day} ${month} ${year}`
}

/** Bangkok ms-of-day จาก UTC instant (UTC getters เท่านั้น — mirror bangkokTime) */
function bkkMsOfDay(utcMs: number): number | null {
  if (!Number.isFinite(utcMs)) return null
  const bkk = new Date(utcMs + 7 * 60 * 60_000)
  return bkk.getUTCHours() * 3_600_000 + bkk.getUTCMinutes() * 60_000 + bkk.getUTCSeconds() * 1000
}

/** อยู่ในเวลาเปิดร้านไหม (ไม่มีข้อมูล = true — ZERO-FAKE mirror shopHoursLogic) */
function withinShopHours(ms: number | null, hm: { openMs: number; closeMs: number } | null): boolean {
  if (ms === null || !hm) return true
  if (hm.closeMs <= hm.openMs) return ms >= hm.openMs || ms < hm.closeMs
  return ms >= hm.openMs && ms < hm.closeMs
}

/**
 * บรรทัดสถานะสดสำหรับ prompt — mirror การตัดสินของแถบสถานะเว็บ:
 *   sameDayOpen = มีรอบวันนี้ (active/open) ที่ว่าง + เปิดตาม operating_hours + อยู่ในเวลาเปิดร้าน
 *   รอบถัดไป   = live round ถัดไปที่ยังไม่เลย pre-order cutoff (pre_order_cutoff หรือ delivery_start−2ชม.)
 * ZERO-FAKE: rounds = null (ดึงไม่ได้) → บอกว่าดึงไม่ได้ ห้ามเดา · [] = ไม่มีรอบจริง → ปิด
 */
export function buildStoreStatusLines(
  rounds: RoundStatusRow[] | null | undefined,
  settings: Array<{ key: string; value: unknown }> | null | undefined,
  now: Date = new Date(),
): string[] {
  const utcMs = now.getTime()
  const bkk = new Date(utcMs + 7 * 3_600_000)
  const today = bkkDateKey(utcMs)
  const nowHm = bkk.toISOString().slice(11, 16)
  const thaiDateAnchor = bkkDateLabelThai(utcMs)

  const head = 'STORE STATUS (สด — คำนวณจาก delivery_rounds + business_settings ณ เวลานี้ · ถ้าขัดกับบรรทัด "เวลาเปิดร้าน" ข้างบน ให้ใช้บรรทัดนี้เสมอ):'
  const rule = '- กติกาตอบ: ถ้า sameDayOpen = false → ห้ามบอกว่า "สั่งวันนี้ได้ / เปิดถึงเวลาปิดร้าน" ให้ชวนสั่งพรีออเดอร์และบอกรอบถัดไป (ชื่อรอบ + วัน + ปิดรับ HH:MM) เท่านั้น · ถ้าทุกอย่างปิด = บอกปิดตามจริง · RULE (Owner 2026-11-08): เมนูพรีออเดอร์ที่เลยรอบไปแล้ว → ตอบตามจริงว่า "ปิดรับแล้ว" (บอกปิดรับ HH:MM ของวันนั้น) แล้วแนะนำเมนูอื่นที่ยังสั่งได้บนเว็บ = เซมเดย์ที่ยังเปิด + พรีออเดอร์วันถัดไปในปฎิทิน — ห้ามแนบลิงก์ตะกร้าของเมนูที่เลยรอบ · ทุกครั้งที่พูดถึงเวลา/รอบ/การจัดส่งต้องระบุ ประเภทออเดอร์ ให้ถูก (ส่งวันนี้ หรือ พรีออเดอร์)'
  const catalogRule = '- ชื่อสินค้า/เมนูที่พูดถึง ต้องมาจากบรรทัด MENU ด้านล่างเป๊ะ — ห้ามแต่งชื่อสินค้าใหม่ (ไม่พบในรายการ = บอกว่าไม่พบในเมนูปัจจุบันตามจริง)'
  if (!rounds) {
    return [
      head,
      `- แถบสถานะ ณ ${thaiDateAnchor} ${nowHm} น.: ดึงข้อมูลรอบจัดส่งไม่ได้ — ห้ามเดา ให้ตอบว่าเช็คสถานะไม่ได้ในตอนนี้`,
      rule,
      catalogRule,
    ]
  }

  // parse business_settings (mirror src/lib/shopHours.ts — parse ไม่ได้ = คง null ห้ามเดา)
  let hours: { open: string; close: string } | null = null
  let operating: Record<string, boolean> | null = null
  for (const row of settings || []) {
    try {
      const v = typeof row.value === 'string' ? JSON.parse(row.value) : row.value
      if (row.key === 'hours' && v && typeof (v as { open?: unknown }).open === 'string' && typeof (v as { close?: unknown }).close === 'string') {
        hours = { open: String((v as { open: string }).open), close: String((v as { close: string }).close) }
      }
      if (row.key === 'operating_hours' && v && typeof v === 'object') {
        const op: Record<string, boolean> = {}
        for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
          if (typeof val === 'boolean') op[k] = val
        }
        operating = op
      }
    } catch { /* ค่าเสีย = คง null (ห้ามเดาเวลาเปิดปิด) */ }
  }
  const openMs = hours ? msOfDayOf(hours.open) : null
  const closeMs = hours ? msOfDayOf(hours.close) : null
  const shopHoursMs = openMs !== null && closeMs !== null ? { openMs, closeMs } : null

  const live = rounds.filter((r) => {
    const s = String(r.status || '').toLowerCase()
    return s === 'active' || s === 'open'
  })
  const nowMs = bkkMsOfDay(utcMs)

  if (live.length === 0) {
    return [
      head,
      `- แถบสถานะ ณ ${thaiDateAnchor} ${nowHm} น.: ปิดรับออเดอร์ (ไม่มีรอบจัดส่งที่เปิดรับอยู่)`,
      '- sameDayOpen: false',
      rule,
      catalogRule,
    ]
  }

  const todayRows = live.filter((r) => {
    const d = r.scheduled_date ? String(r.scheduled_date).slice(0, 10) : null
    return d === null || d === today
  })
  // mirror roundBookability mode SAME_DAY (148: ไม่มีปิดรอบ → เหลือ full/closed/operating/shop hours)
  const bookableToday = todayRows.filter((r) => {
    const cap = Number(r.max_capacity)
    const used = Number(r.current_count)
    if (Number.isFinite(cap) && Number.isFinite(used) && cap > 0 && used >= cap) return false
    if (operating) {
      if (operating.same_day_open === false) return false
      const rk = String(r.round_key || '').trim()
      if (rk && operating[`${rk}_open`] === false) return false
    }
    if (shopHoursMs && !withinShopHours(nowMs, shopHoursMs)) return false
    return true
  })
  const sameDayOpen = bookableToday.length > 0

  // mirror homeProviders.nextPre: operating gates + cutoff (pre_order_cutoff หรือ delivery_start − 2 ชม.)
  const cutoffAtUtc = (r: RoundStatusRow): number | null => {
    const day = r.scheduled_date ? String(r.scheduled_date).slice(0, 10) : ''
    if (!day) return null
    const base = Date.parse(`${day}T00:00:00+07:00`)
    if (Number.isNaN(base)) return null
    const pre = msOfDayOf(r.pre_order_cutoff)
    if (pre !== null) return base + pre
    const start = msOfDayOf(r.delivery_start)
    if (start !== null) return base + start - 2 * 3_600_000
    return null
  }
  const preOpen = !operating || operating.pre_order_open !== false
  const nextPre = preOpen
    ? live
        .filter((r) => {
          if (operating) {
            const rk = String(r.round_key || '').trim()
            if (rk && operating[`${rk}_open`] === false) return false
          }
          const t = cutoffAtUtc(r)
          return t === null || utcMs < t
        })
        .sort((a, b) =>
          String(a.scheduled_date ?? '').localeCompare(String(b.scheduled_date ?? '')) ||
          String(a.delivery_start ?? '').localeCompare(String(b.delivery_start ?? '')),
        )[0] ?? null
    : null
  const futureRows = live.filter((r) => {
    const d = r.scheduled_date ? String(r.scheduled_date).slice(0, 10) : null
    return d !== null && d > today
  })

  const stateText = sameDayOpen
    ? 'เปิดรับออเดอร์ Same-Day (ส่งวันนี้) ได้'
    : (futureRows.length > 0 || nextPre)
      ? 'รอบวันนี้ปิดรับแล้ว — เปิดรับพรีออเดอร์เท่านั้น'
      : 'ปิดรับออเดอร์ (ไม่มีรอบที่เปิดรับอยู่)'
  const hoursLabel = hours ? `${hours.open}-${hours.close} น.` : 'ไม่ได้ตั้งค่า (ห้ามเดาเวลาเปิดร้าน)'
  const todayList = todayRows.length > 0
    ? todayRows.map((r) => {
        const ok = bookableToday.includes(r)
        const cut = cutoffAtUtc(r)
        const cutTxt = cut === null
          ? 'ปิดรับพรีออเดอร์: ไม่มีข้อมูล (ห้ามเดา)'
          : (utcMs < cut
              ? `ปิดรับพรีออเดอร์ ${new Date(cut + 7 * 3_600_000).toISOString().slice(11, 16)} น.`
              : 'ปิดรับพรีออเดอร์แล้ว')
        return `  · ${r.display_name || r.round_key || 'รอบ'} ${r.delivery_start || '—'}-${r.delivery_end || '—'} น.` +
          ` (สถานะ ${r.status}${ok ? ' — สั่งได้' : ' — ปิดรับ/เต็ม/นอกเวลาเปิดร้าน'} · ${cutTxt})`
      }).join('\n')
    : '  · ไม่มีรอบจัดส่งวันนี้'
  const preLabel = (() => {
    if (!nextPre) return 'ยังไม่เปิดรับรอบถัดไป'
    const t = cutoffAtUtc(nextPre)
    const cutoffLabel = t === null ? 'ไม่มีข้อมูลปิดรับ' : `${new Date(t + 7 * 3_600_000).toISOString().slice(11, 16)} น.`
    const day = nextPre.scheduled_date ? String(nextPre.scheduled_date).slice(0, 10) : ''
    const dayLabel = day ? `วัน ${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}` : ''
    const roundName = nextPre.display_name || 'รอบถัดไป'
    return `${roundName} ${dayLabel} (ปิดรับ ${cutoffLabel})`
  })()

  return [
    head,
    `- แถบสถานะ ณ ${thaiDateAnchor} ${nowHm} น.: ${stateText}`,
    `- sameDayOpen: ${sameDayOpen ? 'true' : 'false'} · เวลาเปิดร้านที่ตั้งไว้: ${hoursLabel}`,
    `- รอบวันนี้:\n${todayList}`,
    `- รอบถัดไป (พรีออเดอร์): ${preLabel}`,
    rule,
    catalogRule,
  ]
}

/**
 * R58: บรรทัดปฎิทินเมนูจริง (menu_schedule published) + กติกาบังคับ สำหรับ prompt AI
 * rows = null → ดึงไม่ได้ (ZERO-FAKE: ห้ามเดา) · [] → ยังไม่มีเมนูลงปฎิทิน
 */
export function buildMenuCalendarLines(
  rows: Array<{ scheduled_date?: string | null; product_name?: string | null }> | null,
  _now: Date = new Date(),
): string[] {
  const head = 'MENU CALENDAR (ปฎิทินเมนูจริงจาก menu_schedule — วันจองล่วงหน้า/พรีออเดอร์ต้องอ้างจากนี้เท่านั้น):'
  const rule = [
    'PRE-ORDER DATE RULES (กติกาวันจองล่วงหน้า):',
    '- วัน/เดือนของพรีออเดอร์ต้องมาจาก MENU CALENDAR ข้างบนเท่านั้น — ห้ามเดาวันเอง ห้ามเดาเดือนที่ไม่มีในปฎิทิน',
    '- เมนูที่ชื่อไม่อยู่ใน MENU CALENDAR = ยังไม่ลงปฎิทิน → ให้พูดว่า "เปิดจองล่วงหน้าเร็ว ๆ นี้" เท่านั้น — ห้ามบอกวันที่ ห้ามบอกว่าจองได้แล้วตอนนี้',
    '- ถ้าปฎิทินดึงไม่ได้ = ห้ามยืนยันวันพรีออเดอร์ใด ๆ ให้บอกตามจริงว่าเช็คปฎิทินไม่ได้ในตอนนี้ แล้วชวนดูที่ biteme-baby.com/shop',
  ].join('\n')
  if (rows === null) {
    return [head, '  - ดึงข้อมูลปฎิทินเมนูไม่ได้ในตอนนี้', rule]
  }
  const byDate = new Map<string, string[]>()
  for (const r of rows) {
    const day = String(r.scheduled_date || '').slice(0, 10)
    const name = String(r.product_name || '').trim()
    if (!day || !name) continue
    if (!byDate.has(day)) byDate.set(day, [])
    byDate.get(day)!.push(name)
  }
  const lines = [head]
  if (byDate.size === 0) {
    lines.push('  - (ยังไม่มีเมนูลงปฎิทิน — เมนูทั้งหมดยังไม่ลงปฎิทิน)')
  } else {
    for (const day of [...byDate.keys()].sort()) {
      lines.push(`  - ${day}: ${byDate.get(day)!.join(', ')}`)
    }
  }
  return [lines.join('\n'), rule]
}