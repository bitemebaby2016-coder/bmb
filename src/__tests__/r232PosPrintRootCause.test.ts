// ============================================
// Bite Me Baby — R232 tests (Owner 2026-12-26, plan approved)
// Root cause proven in code: getOrder used .single() → THROWS on duplicate
// order_numbers (PGRST116). updateOrderStatus called getOrder FIRST, so POS
// confirm/print died before the RPC: order created OK, stayed pending,
// no kitchen job, nothing printed, screen never cleared, error swallowed
// by the catch-all console.warn. Plus: map canvas unmounted exactly when
// status='unavailable' → Leaflet fallback could never draw; address search
// had NO OSM fallback; POS had no agreed-fee entry; Orders had no exact
// order-number search and hid filters.
// ============================================
import { describe, it, expect } from 'vitest'
import adminPosSrc from '@/pages/admin/AdminPos.tsx?raw'
import adminOrdersSrc from '@/pages/admin/AdminOrders.tsx?raw'
import ordersApiSrc from '@/lib/bmbAdminApi_orders.ts?raw'
import posApiSrc from '@/lib/posApi.ts?raw'
import printSrc from '@/lib/printService.ts?raw'
import pickerSrc from '@/components/delivery/DeliveryMapPicker.tsx?raw'
import googleMapsSrc from '@/lib/googleMaps.ts?raw'
import mig264Src from '../../supabase/migrations/264_pos_agreed_delivery_fee_r232.sql?raw'

describe('R232 · ต้นเหตุตายตัว — getOrder ห้ามโยนเมื่อเลขออเดอร์ซ้ำ', () => {
  it('getOrder ใช้ limit(1) + created_at desc แทน .single() และห่อ try/catch กันโยน', () => {
    const fn = ordersApiSrc.slice(ordersApiSrc.indexOf('export async function getOrder('))
    expect(fn).toContain('.limit(1)')
    expect(fn).toContain("order('created_at', { ascending: false })")
    expect(fn.slice(0, 2200)).not.toContain('.single()')
    expect(fn.slice(0, 2200)).toContain('catch (e)')
  })

  it('updateOrderStatus: อ่านก่อนหน้าเป็น best-effort — พังต้องไม่บล็อก RPC เปลี่ยนสถานะ', () => {
    expect(ordersApiSrc).toContain('try { oldOrder = await getOrder(orderNumber) } catch { oldOrder = null }')
  })
})

describe('R232 · POS หลังขายห้ามเงียบ + เปิดงานใบครัวเอง + เหตุผลสร้างออเดอร์', () => {
  it('สร้างออเดอร์ใช้ createPosOrderDetailed + แปล ERR_* เป็นไทยที่บอกวิธีแก้', () => {
    expect(adminPosSrc).toContain('createPosOrderDetailed({ ...input, client_submit_key: submitKey }')
    expect(adminPosSrc).toContain('describeOrderSubmitError(outcome.errorCode ?? undefined)')
    expect(posApiSrc).toContain('export async function createPosOrderDetailed')
    expect(posApiSrc).toContain('createOrderDetailed(orderInput)')
  })

  it('หลังยืนยัน: เปิดงาน kitchen_ticket เองผ่าน enqueuePrintJob ก่อนพิมพ์ (ไม่พึ่ง trigger อย่างเดียว)', () => {
    expect(adminPosSrc).toContain("enqueuePrintJob(result.order_number, 'kitchen_ticket')")
    expect(adminPosSrc).toContain('เปิดงานพิมพ์ใบสั่งครัวของ')
    expect(printSrc).toContain('export async function enqueuePrintJob(')
  })

  it('catch หลังขายเด้ง toast พร้อมเลขออเดอร์ + เหตุผล (ไม่เหลือ console อย่างเดียว)', () => {
    expect(adminPosSrc).toContain('ขั้นตอนยืนยัน/พิมพ์อัตโนมัติสะดุด')
    expect(adminPosSrc).toContain('ออเดอร์ #${result.order_number} สร้างแล้ว')
  })
})

describe('R232 · ป้ายงานพิมพ์ล่าสุดมีปุ่มพิมพ์ซ้ำใบครัว + ลิงก์เปิดออเดอร์นี้ (ค้นหา ?q=)', () => {
  it('wiring ครบ', () => {
    expect(adminPosSrc).toContain('พิมพ์คิวครัวซ้ำ')
    expect(adminPosSrc).toContain('`/admin/orders?q=${encodeURIComponent(lastResult.order_number)}`')
  })
})

describe('R232 · ค่าขนส่งตกลงหน้าร้าน (เฉพาะ POS ไม่ปักพิกัด — server บันทึกจริง 264)', () => {
  it('UI: ช่องป้อนเฉพาะยังไม่ปักพิกัด + แถบค่าส่ง + ยอดรวมพรีวิว + เคลียร์หลังขาย', () => {
    expect(adminPosSrc).toContain('data-testid="pos-agreed-fee"')
    expect(adminPosSrc).toContain('setAgreedFeeText(\'\')')
    expect(adminPosSrc).toContain('setAgreedDeliveryFee(result.order_number, agreedFee)')
  })

  it('client wrapper ส่ง RPC 264 และคืน error ชัดเจนเมื่อยังไม่ apply', () => {
    expect(posApiSrc).toContain("supabase.rpc('set_pos_agreed_delivery_fee'")
    expect(posApiSrc).toContain('export async function setAgreedDeliveryFee(')
  })

  it('migration 264: แคบเฉพาะ POS ไม่มีพิกัด + ยังไม่จ่าย + audit (ไม่แตะตัวสร้างออเดอร์หลัก)', () => {
    expect(mig264Src).toContain('CREATE OR REPLACE FUNCTION public.set_pos_agreed_delivery_fee(')
    expect(mig264Src).toContain("COALESCE(v_order.source_channel, '') <> 'POS'")
    expect(mig264Src).toContain('ERR_ORDER_HAS_COORDS')
    expect(mig264Src).toContain('ERR_ORDER_PAID')
    expect(mig264Src).toContain('pos_agreed_delivery_fee')
    expect(mig264Src).not.toContain('CREATE OR REPLACE FUNCTION public.create_order_with_items(')
  })
})

describe('R232 · แผนที่ 3 ชั้น (canvas ไม่หายตอน unavailable + ค้นหาชื่อมีสำรอง OSM)', () => {
  it('canvas เรนเดอร์เสมอ — Leaflet fallback มี div ให้วาดเสมอ', () => {
    expect(pickerSrc).toContain('data-testid="delivery-map-canvas"')
    expect(pickerSrc).not.toContain("{status !== 'unavailable' || mode === 'leaflet') && (")
  })

  it('ข้อความ unavailable ชุดเดียวไม่ซ้อนสองกล่อง + บอกเหตุ Google ตรง ๆ', () => {
    const hits = pickerSrc.match(/data-testid="map-unavailable"/g) ?? []
    expect(hits).toHaveLength(1)
    expect(pickerSrc).toContain('แผนที่หลัก (Google) ยังไม่พร้อมใช้งาน')
    expect(pickerSrc).toContain('data-testid="map-manual-fallback"')
  })

  it('geocodeAddress: Google ก่อน → Nominatim สำรอง (ประเทศ th) — ไม่ใช้คีย์ก็ตอบได้', () => {
    expect(googleMapsSrc).toContain('nominatim.openstreetmap.org/search')
    expect(googleMapsSrc).toContain('countrycodes=th')
  })
})

describe('R232 · ศูนย์ออเดอร์หาออเดอร์เจอ (ค้นเลขเป๊ะ ๆ + แถบบอกตัวกรอง)', () => {
  it('AdminOrders: ช่องค้นหาเลข + preset ?q= + แถบบอกเงื่อนไขที่เปิดอยู่', () => {
    expect(adminOrdersSrc).toContain('data-testid="admin-orders-order-query"')
    expect(adminOrdersSrc).toContain("searchParams.get('q')")
    expect(adminOrdersSrc).toContain('data-testid="admin-orders-filter-banner"')
    expect(adminOrdersSrc).toContain('orderNumber: orderQuery.trim() || undefined')
  })

  it('getOrdersPaged: eq เลขตรงฝั่ง server + ข้ามตัวกรองวันที่เมื่อค้นหาเลข', () => {
    expect(ordersApiSrc).toContain("q.eq('order_number', opts.orderNumber)")
    expect(ordersApiSrc).toContain('opts.dateScope && !opts.orderNumber')
  })
})

describe('R232 · ป้ายบังคับกรอกเบอร์ให้เห็นตั้งแต่ก่อนกดขาย', () => {
  it('ช่องเบอร์มีเครื่องหมายบังคับกรอก', () => {
    expect(adminPosSrc).toContain('placeholder="เบอร์โทร *"')
  })
})

