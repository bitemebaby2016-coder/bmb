// R74 — apply migration 236 (print_jobs job_type 'sticker') ขึ้น production
//   1) apply SQL (sanitize BOM/CRLF/NUL + wrap BEGIN/COMMIT) ผ่าน Management API
//   2) record ledger row (version 236) idempotent
//   3) verify: CHECK constraint รับ sticker · enqueue_print_job รับ sticker · ledger มี 236
//   log ผ่าน fs เท่านั้น · ไม่พิมพ์ PAT · evidence → e2e/_r74_apply_236.log
// Usage: node e2e/_r74Apply236.cjs
'use strict'
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const REF = 'ivkdfognyiwjcmrhcnwz'
const LOG = path.join(__dirname, '_r74_apply_236.log')
fs.writeFileSync(LOG, 'APPLY_START ' + new Date().toISOString() + '\n')
const _log = console.log.bind(console)
console.log = (...a) => { try { fs.appendFileSync(LOG, a.join(' ') + '\n') } catch {} ; _log(...a) }

const lines = fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8').split(/\r?\n/)
const tokLine = lines.filter((l) => l.indexOf('SUPABASE_ACCESS_TOKEN=') === 0).pop()
const PAT = tokLine ? String(tokLine).substring(22).trim() : ''
if (!PAT) { console.log('NO_PAT'); process.exit(1) }

function sanitize(sql) {
  return sql.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\u0000/g, '')
}
function wrapTx(sql) {
  const s = sql.trim()
  if (/^BEGIN\b/m.test(s) && /COMMIT\s*;/m.test(s)) return s
  return 'BEGIN;\n' + s + '\n\nCOMMIT;'
}
async function q(sql) {
  const res = await fetch('https://api.supabase.com/v1/projects/' + REF + '/database/query', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + PAT, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql }),
  })
  const text = await res.text()
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + text.slice(0, 400))
  try { return JSON.parse(text) } catch { return text }
}

const raw = fs.readFileSync(path.join(ROOT, 'supabase', 'migrations', '236_print_jobs_sticker_type.sql'), 'utf8')
console.log('SQL_BYTES ' + raw.length)

;(async () => {
  // 1) apply migration (transaction-wrapped, idempotent)
  await q(wrapTx(sanitize(raw)))
  console.log('APPLY_236_OK')

  // 2) record ledger row (idempotent)
  await q("INSERT INTO supabase_migrations.schema_migrations (version, name, statements) VALUES ('236','236_print_jobs_sticker_type','{}'::text[]) ON CONFLICT (version) DO NOTHING")
  console.log('LEDGER_236_RECORDED')

  // 3) verify
  const con = await q("select pg_get_constraintdef(oid) as def from pg_constraint where conrelid = 'public.print_jobs'::regclass and conname = 'print_jobs_job_type_check'")
  const conDef = Array.isArray(con) ? String(con[0] && con[0].def || '') : ''
  const fn = await q("select (position('sticker' in pg_get_functiondef(p.oid)) > 0) as has_sticker from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'enqueue_print_job'")
  const fnOk = Array.isArray(fn) ? !!fn[0] && fn[0].has_sticker === true : false
  const led = await q("select version, name from supabase_migrations.schema_migrations where version = '236'")
  const ledOk = Array.isArray(led) && led.length === 1
  const tail = await q("select coalesce(string_agg(version, ',' order by version), '') as v from supabase_migrations.schema_migrations")
  const tailV = Array.isArray(tail) ? String(tail[0] && tail[0].v || '') : ''

  console.log('CONSTRAINT_DEF ' + conDef)
  console.log('ENQUEUE_HAS_STICKER ' + fnOk)
  console.log('LEDGER_236 ' + ledOk)
  console.log('LEDGER_TAIL ' + tailV.slice(-40))

  const ok = conDef.indexOf('sticker') !== -1 && fnOk && ledOk && tailV.split(',').indexOf('236') !== -1
  console.log(ok ? 'R74_APPLY_236_OK' : 'R74_APPLY_236_VERIFY_FAILED')
  process.exit(ok ? 0 : 1)
})().catch((e) => { console.log('R74_APPLY_236_ERROR ' + String(e).slice(0, 300)); process.exit(1) })