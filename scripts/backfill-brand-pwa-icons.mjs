// Backfill the m258 generated PWA icon columns for a brand.
// Run AFTER `supabase db push` has applied migration 258:
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/backfill-brand-pwa-icons.mjs
// Options:
//   --brand-id=brand-bmb-main   (default)
//   --source=Logo/Head Logo.png (default: bundled 500x500 artwork)
//   --use-current-logo          (generate from the brand's current logo_url_icon
//                                instead — prod BMB logo is only 160x160, so the
//                                bundled source is sharper; pick deliberately)
// Uploads unique-timestamp PNGs to Bite_Mascot brand-logos/{tenant}/icons/
// and updates the 4 generated columns. The service key comes from the
// environment only — never commit it.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { loadFlattenedPng, buildIconSetBuffers } from './_pwaIconLib.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=')
    return [k, v ?? true]
  }),
)
const brandId = args['brand-id'] || 'brand-bmb-main'
// โหลดค่าจาก .env.local แบบเงียบถ้า env ยังไม่มี (ค่าจะไม่ถูกพิมพ์/log ออกมา)
if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.SUPABASE_ACCESS_TOKEN) {
  try {
    const envText = readFileSync(join(root, '.env.local'), 'utf8')
    for (const line of envText.split(/\r?\n/)) {
      const m = line.match(/^(SUPABASE_SERVICE_ROLE_KEY|SUPABASE_URL|SUPABASE_ACCESS_TOKEN)=(.*)$/)
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '')
    }
  } catch {
    /* ไม่มี .env.local — อาศัย env ที่ตั้งไว้ภายนอกแทน */
  }
}
const supabaseUrl = process.env.SUPABASE_URL || 'https://ivkdfognyiwjcmrhcnwz.supabase.co'
let serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!serviceKey && process.env.SUPABASE_ACCESS_TOKEN) {
  // Fallback: Management API ดึง service_role key ด้วย access token ในเครื่อง (ไม่ log ค่า)
  const ref = new URL(supabaseUrl).host.split('.')[0]
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/api-keys`, {
    headers: { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}` },
  })
  if (res.ok) {
    const keys = await res.json()
    const hit = Array.isArray(keys)
      ? keys.find((k) => String(k.id ?? k.name ?? '').toLowerCase().includes('service'))
      : null
    serviceKey = hit?.api_key ?? null
  }
}
if (!serviceKey) {
  console.error('ต้องตั้ง SUPABASE_SERVICE_ROLE_KEY ใน environment (หรือ .env.local / SUPABASE_ACCESS_TOKEN) ก่อนรันสคริปต์นี้ (ห้าม commit key)')
  process.exit(1)
}
const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })

const { data: brand, error: brandErr } = await supabase
  .from('brands')
  .select('id, tenant_id, logo_url_icon')
  .eq('id', brandId)
  .maybeSingle()
if (brandErr || !brand) {
  console.error(`ไม่พบแบรนด์ ${brandId}:`, brandErr?.message ?? 'no row')
  process.exit(1)
}
console.log(`brand: ${brand.id} tenant=${brand.tenant_id} current logo=${brand.logo_url_icon}`)

let src
if (args['use-current-logo']) {
  if (!brand.logo_url_icon) {
    console.error('แบรนด์นี้ยังไม่มี logo_url_icon — ใช้ source ไฟล์ในเครื่องแทน (ตัด --use-current-logo ออก)')
    process.exit(1)
  }
  const res = await fetch(brand.logo_url_icon)
  if (!res.ok) {
    console.error(`โหลดโลโก้ปัจจุบันไม่สำเร็จ HTTP ${res.status}`)
    process.exit(1)
  }
  src = loadFlattenedPng(Buffer.from(await res.arrayBuffer()))
} else {
  const sourcePath = args.source ? join(root, String(args.source)) : join(root, 'Logo', 'Head Logo.png')
  src = loadFlattenedPng(readFileSync(sourcePath))
  console.log(`source: ${sourcePath}`)
}
console.log(`source size: ${src.width}x${src.height}`)
if (Math.min(src.width, src.height) < 192) {
  console.error('ไฟล์ต้นฉบับเล็กกว่า 192px — ไอคอน 512 จะเบลอมาก หยุดไว้ก่อน')
  process.exit(1)
}

const set = buildIconSetBuffers(src)
const ts = Date.now()
const parts = [
  ['logo_url_icon_192', set.icon192, `${ts}-192.png`],
  ['logo_url_icon_512', set.icon512, `${ts}-512.png`],
  ['logo_url_icon_512_maskable', set.icon512Maskable, `${ts}-512-maskable.png`],
  ['logo_apple_touch_180', set.appleTouch180, `${ts}-apple-touch-180.png`],
]
const cols = {}
for (const [column, buf, file] of parts) {
  const path = `brand-logos/${brand.tenant_id}/icons/${file}`
  const { error } = await supabase.storage.from('Bite_Mascot').upload(path, buf, {
    contentType: 'image/png',
    upsert: false,
  })
  if (error) {
    console.error(`upload ${column} failed:`, error.message)
    process.exit(1)
  }
  const { data: pub } = supabase.storage.from('Bite_Mascot').getPublicUrl(path)
  cols[column] = pub.publicUrl
  console.log(`${column} -> ${pub.publicUrl}`)
}

const { error: updErr } = await supabase.from('brands').update(cols).eq('id', brand.id)
if (updErr) {
  console.error('update brands failed (migration 258 applied แล้ว?):', updErr.message)
  process.exit(1)
}
console.log('backfill done — /manifest.webmanifest จะใช้ไอคอนชุดนี้ภายใน ~5 นาที (cache 300s)')
