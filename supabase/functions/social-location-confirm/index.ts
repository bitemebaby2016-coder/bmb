// ============================================
// Bite Me Baby — social-location-confirm (R216, Owner 2026-12-20)
// ============================================
// หน้า /check-delivery ยืนยันพิกัด → Backend คำนวณค่าส่งจาก config จริงแล้วส่ง
// สรุปผลกลับเข้าแชท Messenger ของลูกค้าอัตโนมัติ (แก้ปัญหาลูกค้ากดปุ่มแชร์
// โลเคชั่นในแชทธุรกิจไม่ได้ — ใช้หน้าเว็บปักหมุดแทน)
//
// Flow: ลูกค้าเปิดลิงก์ /check-delivery?s=<opaque token> จากแชท (F-B3: token
// → PSID map ฝั่ง server — ห้ามมี PSID ดิบใน URL) → ปักหมุด GPS/แผนที่ → กดยืนยัน
// → POST ที่นี่ → อ่าน social_handoff_tokens (token ยังไม่หมดอายุ — ไม่ consume
// เพื่อให้ลิงก์ตะกร้าในแชทเดิมยังใช้ได้) → PSID + page_id ล่าสุดของผู้ส่ง →
// compute_delivery_fee_rpc (server authority — โซน delivery_zones + waiver ส่งฟรี
// ตาม delivery_policy ที่แอดมินตั้ง ณ เวลานั้น · ห้าม hardcode ตัวเลขทุกชนิด) →
// ยิงสรุปผลเข้าแชท + คืนสรุปเดียวกันให้หน้าเว็บแสดงทันที
//
// ZERO-FAKE: RPC ล้ม = บอกตามจริงว่าคำนวณไม่ได้ (ไม่เดาค่าส่ง) · token หมดอายุ/
// ไม่มี = ไม่ส่งแชท (หน้าเว็บยังโชว์ผลให้ลูกค้าได้) · ไม่ echo PSID/token กลับ response
// ============================================

import {
  buildDeliveryCheckCustomerText,
  feeStateFromError,
  haversineKmPure,
  type GeocodePoint,
} from '../_shared/geocodePlace.ts'

const SB_URL = Deno.env.get('SUPABASE_URL') || ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const META_PAGE = Deno.env.get('META_PAGE_ACCESS_TOKEN') || ''

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Content-Type': 'application/json',
    },
  })
}

async function rest(method: string, path: string, body?: unknown): Promise<{ status: number; j: any }> {
  const r = await fetch(SB_URL + path, {
    method,
    headers: {
      apikey: SERVICE,
      Authorization: 'Bearer ' + SERVICE,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await r.text()
  let j: any = null
  try { j = JSON.parse(text) } catch { /* empty */ }
  return { status: r.status, j }
}

/** ส่งข้อความ Messenger (pattern เดียวกับ social-ai-worker / notification-dispatcher) */
async function sendMessengerText(pageId: string, psid: string, text: string): Promise<{ ok: boolean; reason?: string }> {
  if (!META_PAGE) return { ok: false, reason: 'meta_not_configured' }
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${pageId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: psid },
        message: { text: text.slice(0, 1800) },
        messaging_type: 'UPDATE',
      }),
    })
    if (r.ok) return { ok: true }
    return { ok: false, reason: 'meta_' + r.status }
  } catch (e) {
    return { ok: false, reason: 'meta_exception:' + String(e).slice(0, 80) }
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return json({ ok: true })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)
  if (!SB_URL || !SERVICE) return json({ error: 'not configured' }, 500)

  let payload: { token?: unknown; latitude?: unknown; longitude?: unknown; addressDetail?: unknown; placeText?: unknown }
  try { payload = await req.json() } catch { return json({ error: 'invalid json' }, 400) }

  const lat = Number(payload.latitude)
  const lng = Number(payload.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) {
    return json({ ok: false, reason: 'invalid_coordinates' }, 400)
  }
  const addressDetail = String(payload.addressDetail ?? '').trim().slice(0, 200)
  const placeText = String(payload.placeText ?? '').trim().slice(0, 120) || null
  const token = typeof payload.token === 'string' && payload.token.length >= 8 ? payload.token : null

  // --- ค่าส่งจาก server authority (ค่าเดียวกับตอนสั่งจริง — โซน + waiver ตาม config ปัจจุบัน) ---
  let fee: number | null = null
  let feeMsg: string | null = null
  const rpc = await rest('POST', '/rest/v1/rpc/compute_delivery_fee', {
    p_dropoff_latitude: lat,
    p_dropoff_longitude: lng,
    p_delivery_method: 'self_delivery',
    p_items_count: 1,
    p_distance_km: null,
    p_branch_id: null,
    p_subtotal: null,
  })
  if (rpc.status === 200 && typeof rpc.j === 'number') fee = rpc.j
  else feeMsg = String((rpc.j as { message?: unknown } | null)?.message ?? null)

  // ระยะ (โชว์ประกอบ) + เกณฑ์ส่งฟรี — business_settings (single source เดียวกับ server)
  let distanceKm: number | null = null
  // R222: อ่านชั้นแคบ/ระยะจาก delivery_policy จริง (ไม่ตั้ง = เกณฑ์เดียวแบบเดิม)
  let freeShipping: { enforced: boolean; threshold: number | null; thresholdNarrow: number | null; radiusKmNarrow: number | null; radiusKmWide: number | null; shopRadiusKm: number | null } | null = null
  const settings = await rest('GET', `/rest/v1/business_settings?select=key,value&key=in.("delivery_policy","kitchen_location")`)
  if (settings.status === 200 && Array.isArray(settings.j)) {
    for (const row of settings.j as Array<{ key?: string; value?: Record<string, unknown> }>) {
      if (row?.key === 'kitchen_location' && row.value && typeof row.value === 'object') {
        const kLat = Number(row.value.latitude)
        const kLng = Number(row.value.longitude)
        if (Number.isFinite(kLat) && Number.isFinite(kLng)) distanceKm = haversineKmPure(kLat, kLng, lat, lng)
      }
      if (row?.key === 'delivery_policy' && row.value && typeof row.value === 'object') {
        freeShipping = {
          enforced: row.value.free_shipping_enforced === true,
          threshold: Number.isFinite(Number(row.value.free_shipping_threshold))
            ? Number(row.value.free_shipping_threshold)
            : null,
          thresholdNarrow: row.value.free_shipping_threshold_narrow == null || !Number.isFinite(Number(row.value.free_shipping_threshold_narrow)) ? null : Number(row.value.free_shipping_threshold_narrow),
          radiusKmNarrow: row.value.free_shipping_radius_km_narrow == null || !Number.isFinite(Number(row.value.free_shipping_radius_km_narrow)) ? null : Number(row.value.free_shipping_radius_km_narrow),
          radiusKmWide: row.value.free_shipping_radius_km_wide == null || !Number.isFinite(Number(row.value.free_shipping_radius_km_wide)) ? null : Number(row.value.free_shipping_radius_km_wide),
          shopRadiusKm: row.value.bite_drive_radius_km == null || !Number.isFinite(Number(row.value.bite_drive_radius_km)) ? null : Number(row.value.bite_drive_radius_km),
        }
      }
    }
  }

  const point: GeocodePoint = {
    latitude: lat,
    longitude: lng,
    formattedAddress: addressDetail || 'พิกัดที่ลูกค้ายืนยันจากหน้าเช็กระยะ',
  }
  // ข้อความสำหรับลูกค้า (หน้าเว็บ + แชท Messenger) — ไม่มีหัวข้อ DATA/กติกา AI
  const customerText = buildDeliveryCheckCustomerText({
    placeText,
    point,
    distanceKm,
    deliveryFee: fee,
    feeSource: fee !== null ? 'server' : feeStateFromError(feeMsg),
    freeShipping,
  })

  // --- ส่งสรุปเข้าแชท Messenger (เมื่อมี token ที่ยังไม่หมดอายุ) ---
  let messengerSent = false
  let note = 'no_token'
  if (token) {
    const tok = await rest('GET', `/rest/v1/social_handoff_tokens?select=channel,external_id,expires_at&token=eq.${encodeURIComponent(token)}&limit=1`)
    const row = (tok.status === 200 && Array.isArray(tok.j) ? tok.j[0] : null) as { channel?: string; external_id?: string; expires_at?: string } | null
    if (!row || !row.external_id) {
      note = 'token_not_found'
    } else if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
      note = 'token_expired'
    } else {
      // page_id ล่าสุดของผู้ส่ง (social_events เก็บ page ที่คุยด้วย — ไม่เก็บใน token row)
      const evq = await rest('GET', `/rest/v1/social_events?sender_id=eq.${encodeURIComponent(row.external_id)}&select=page_id&order=received_at.desc&limit=1`)
      const pageId = (evq.status === 200 && Array.isArray(evq.j) && evq.j[0]?.page_id) as string | undefined
      if (!pageId) {
        note = 'page_unknown'
      } else {
        // R228: เขียนพิกัดที่ยืนยันกลับเข้าเธรด (แถวปิดงาน SUCCEEDED — worker จะข้ามเพราะ claim เฉพาะ RECEIVED)
        // รูปแบบ "(พิกัดจาก Messenger: lat,long)" คือรูปแบบที่ resolveMapPointFromText/parseBareCoordsFromText อ่านได้อยู่แล้ว
        // → รอบหน้าถาม Messenger = ใช้พิกัดใหม่ ไม่ใช่พินเก่า 1.9 กม.
        await rest('POST', '/rest/v1/social_events', {
          event_id: 'loc-confirm-' + encodeURIComponent(token).slice(0, 60) + '-' + Date.now(),
          platform: (row.channel || 'messenger').toUpperCase(),
          page_id: pageId,
          event_type: 'message',
          sender_id: row.external_id,
          content: `(พิกัดจาก Messenger: ${lat},${lng})`,
          status: 'SUCCEEDED',
          tenant_id: 'tenant-bmb-001',
        })
        const sent = await sendMessengerText(pageId, row.external_id, customerText)
        messengerSent = sent.ok
        note = sent.ok ? 'sent' : (sent.reason || 'send_failed')
      }
    }
  }

  return json({
    ok: true,
    delivery_fee: fee,
    fee_state: fee !== null ? 'server' : feeStateFromError(feeMsg),
    distance_km: distanceKm != null ? Math.round(distanceKm * 100) / 100 : null,
    free_shipping: freeShipping,
    summary: customerText,
    messenger_sent: messengerSent,
    note,
  })
})
