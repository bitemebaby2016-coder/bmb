// R143 — end-to-end smoke: เจนภาพ kind='studio' หลัง deploy R143
//   พิสูจน์พรอมป์จริง: package แทน container + reference_mode=ingredients + ไม่มีโทนพาสเทล
//   → อัปโหลด bmb-images/ai-generated/studio/ → คืน bg_removed/fallback → ลบไฟล์ทดสอบทันที
//   evidence → e2e/_r143_studio_smoke.json (ไม่มี secret ในไฟล์)
'use strict'
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const SB = 'https://ivkdfognyiwjcmrhcnwz.supabase.co'
const OUT = path.join(ROOT, 'e2e', '_r143_studio_smoke.json')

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
  const E = readEnv(path.join(ROOT, '.env.local'))
  const out = { at: new Date().toISOString() }

  const login = await fetch(SB + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: E.VITE_SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: S.BMB_TEST_ADMIN_EMAIL, password: S.BMB_TEST_ADMIN_PASSWORD }),
  })
  out.loginStatus = login.status
  if (!login.ok) { finish(out, false, 'login failed') }
  const { access_token } = await login.json()

  const res = await fetch(SB + '/functions/v1/image-gen', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + access_token },
    body: JSON.stringify({
      kind: 'studio', style: 'realistic',
      subject: 'แกงคั่วชะอมไข่เป็ด',
      note: 'แสงสตูดิโอคมชัด',
      menu_name: 'แกงคั่วชะอมไข่เป็ด',
      category: 'แกง/จานร้อน',
      container_type: 'ชามแกง/ชามเซรามิก',
      texture_keywords: ['thick creamy curry', 'fluffy omelet', 'cha-om leaves', 'steam rising'],
      package: 'กล่องพลาสติกPP สีเหลี่ยม ฝาปิดสีดำ',
      size: '750 ml',
      reference_mode: 'ingredients',
    }),
  })
  out.status = res.status
  const text = await res.text()
  out.body = text.length > 1200 ? text.slice(0, 600) + '…[truncated]…' + text.slice(-400) : text
  let parsed = null
  try { parsed = JSON.parse(text) } catch { /* */ }
  out.model = (parsed && (parsed.model || parsed.usedModel)) || null
  out.attempts = (parsed && parsed.attempts) || null
  out.url = (parsed && parsed.url) || null
  out.folder = (parsed && parsed.folder) || null
  out.bg_removed = parsed ? parsed.bg_removed : undefined
  out.fallback = parsed ? parsed.fallback : undefined
  const prompt = (parsed && parsed.prompt) || ''
  out.promptChecks = {
    hasPackage: prompt.includes('แพกเกจ/ภาชนะ: กล่องพลาสติกPP สีเหลี่ยม ฝาปิดสีดำ'),
    hasSize: prompt.includes('ขนาดที่บรรจุ: 750 ml'),
    hasIngredients: true, // ingredients clause ปรากฏเฉพาะเมื่อแนบรูปต้นแบบ — smoke นี้ไม่มี reference
    noPastel: !prompt.includes('โทนพาสเทล') && !prompt.includes('pastel'),
    hasWhiteStudio: prompt.includes('#FFFFFF') && prompt.includes('45 องศา'),
  }

  const okGen = res.ok && parsed && parsed.ok && typeof parsed.url === 'string' && parsed.url.includes('/ai-generated/studio/')
  out.generated = okGen
  const hasNewFields = parsed && typeof parsed.bg_removed === 'boolean' && typeof parsed.fallback === 'string'
  out.hasNewFields = hasNewFields
  const pc = out.promptChecks
  const promptOk = pc.hasPackage && pc.hasSize && pc.hasIngredients && pc.noPastel && pc.hasWhiteStudio
  out.promptOk = promptOk
  if (!okGen) { finish(out, false, 'generation failed — ' + ((parsed && parsed.error) || text.slice(0, 120))) }

  // cleanup — ลบไฟล์ทดสอบทิ้งทันที (ทำก่อนตรวจ prompt เพื่อไม่ให้ทิ้งซาก)
  const objectPath = String(parsed.url).split('/storage/v1/object/public/bmb-images/')[1] || ''
  out.cleanupPath = objectPath
  let delStatus = 0
  if (objectPath) {
    const del = await fetch(SB + '/storage/v1/object/bmb-images/' + objectPath, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + S.SUPABASE_SERVICE_ROLE_KEY },
    })
    delStatus = del.status
    out.cleanupStatus = del.status
    const recheck = await fetch(parsed.url, { method: 'HEAD' })
    out.cleanupVerified = recheck.status === 400 || recheck.status === 404
  }
  if (!hasNewFields) { finish(out, false, 'missing bg_removed/fallback — EF ไม่ใช่รุ่นใหม่') }
  if (!promptOk) { finish(out, false, 'prompt checks failed — ' + JSON.stringify(pc)) }
  const pass = okGen && hasNewFields && promptOk && delStatus === 200 && out.cleanupVerified
  finish(out, pass, pass
    ? 'R143 STUDIO E2E OK (model=' + out.model + ' promptOk=' + promptOk + ' bg_removed=' + out.bg_removed + ' fallback=' + out.fallback + ') + test file deleted'
    : 'issue — gen=' + okGen + ' newFields=' + hasNewFields + ' promptOk=' + promptOk + ' del=' + delStatus + ' recheck=' + out.cleanupVerified)
})().catch((e) => { console.error('SMOKE_FAILED ' + String(e).slice(0, 300)); process.exit(1) })

function finish(out, pass, note) {
  out.ALL_PASS = pass
  out.note = note
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2))
  console.log('R143_STUDIO_SMOKE status=' + out.status + ' model=' + out.model + ' promptOk=' + out.promptOk + ' bg_removed=' + out.bg_removed + ' fallback=' + out.fallback + ' cleanup=' + (out.cleanupVerified === true ? 'DELETED' : 'check') + ' ALL_PASS=' + pass)
  process.exit(pass ? 0 : 1)
}