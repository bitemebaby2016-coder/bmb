// R143 — cleanup หาไฟล์ทดสอบที่ค้างใน ai-generated/studio/ (ลบด้วย service key)
'use strict'
const fs = require('fs')
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const SB = 'https://ivkdfognyiwjcmrhcnwz.supabase.co'
function readEnv(file) {
  const out = {}
  try {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (m && m[2] && !line.trim().startsWith('#')) out[m[1]] = m[2]
    }
  } catch { /* */ }
  return out
}
;(async () => {
  const S = readEnv(path.join(ROOT, 'supabase', 'secrets.local.env'))
  const targets = process.argv.slice(2)
  if (!targets.length) { console.log('R143_CLEANUP no targets'); process.exit(0) }
  for (const objectPath of targets) {
    const del = await fetch(SB + '/storage/v1/object/bmb-images/' + objectPath, {
      method: 'DELETE', headers: { Authorization: 'Bearer ' + S.SUPABASE_SERVICE_ROLE_KEY },
    })
    const recheck = await fetch(SB + '/storage/v1/object/public/bmb-images/' + objectPath, { method: 'HEAD' })
    const gone = recheck.status === 400 || recheck.status === 404
    console.log('R143_CLEANUP ' + objectPath + ' del=' + del.status + ' gone=' + gone)
  }
})().catch((e) => { console.error('CLEANUP_FAILED ' + String(e).slice(0, 200)); process.exit(1) })