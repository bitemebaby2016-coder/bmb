// ============================================
// Admin — Delivery Policy panel (R199: ศูนย์ขนส่ง — ตั้งค่าขนส่งทั้งหมดที่เดียว)
// ============================================
// บันทึกลง business_settings.delivery_policy (คีย์เดียวกับที่ platformConfigBootstrap
// อ่านไปใช้ทั้งเว็บ และ compute_delivery_fee ฝั่ง server อ่านตอนคิดค่าส่งจริง)
// — เดิมต้องเปิดตัวแก้ไข JSON ดิบใน AdminSettings เท่านั้น (พิมพ์พลาด = ค่าพังทั้งระบบ)
// merge กับค่าปัจจุบันเสมอ (คีย์อื่นใน delivery_policy ที่ฟอร์มไม่แสดงต้องไม่หาย)

import { useEffect, useState } from 'react'
import { showToast } from '@/components/ui/ToastContainer'
import {
  getBusinessSettings,
  setBusinessSetting,
} from '@/lib/bmbAdminApi_settings'
import { supabase } from '@/lib/supabase'
import { hydratePlatformConfigFromServer } from '@/lib/platformConfigBootstrap'

interface DeliveryPolicyForm {
  freeShippingThreshold: number
  freeShippingEnforced: boolean
  biteDriveEnabled: boolean
  biteDriveRadiusKm: number
  /** R208: เพดานพื้นที่ให้บริการสูงสุด (กม.) — เกินค่านี้จัดส่งไม่ได้ ต้องรับที่ร้าน */
  maxServiceKm: number
  // R222 (Owner 2026-12-23): ส่งฟรี 2 ชั้นที่แอดมินปรับได้ — ว่าง (null) = ไม่เปิดชั้นนั้น
  /** เกณฑ์ชั้นแคบ (฿) — เช่น 150 · null = ไม่เปิดชั้นแคบ */
  freeShippingThresholdNarrow: number | null
  /** ระยะสูงสุดส่งฟรีชั้นแคบ (กม.) — เช่น 2.5 */
  freeShippingRadiusKmNarrow: number | null
  /** ระยะสูงสุดส่งฟรีชั้นกว้าง (กม.) — null = ใช้รัศมีไรเดอร์ร้าน */
  freeShippingRadiusKmWide: number | null
  /** R251 (Owner 2026-12-31): รัศมียอมรับผลค้นหาชื่อสถานที่ (กม.) — ครอบจันทบุรี/อย่างต่ำ 30 กม. รอบร้าน
   *  ผลค้นหาที่อยู่นอกเขตร้าน = ไม่ใช้ (กันพิกัดข้ามจังหวัด → ระยะ/ค่าส่งมั่ว 200–600 กม.) */
  geocodeAcceptKm: number
}

function numOr(v: unknown, def: number): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : def
}

function normalizeDeliveryPolicy(raw: unknown): DeliveryPolicyForm {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    freeShippingThreshold: numOr(r.free_shipping_threshold, 300),
    freeShippingEnforced: r.free_shipping_enforced === true,
    biteDriveEnabled: r.bite_drive_enabled !== false,
    biteDriveRadiusKm: numOr(r.bite_drive_radius_km, 3.5),
    maxServiceKm: numOr(r.max_service_km, 10),
    // R222: ไม่ตั้งใน DB = null (ไม่เปิดชั้นแคบ/ใช้รัศมีร้านเป็นชั้นกว้าง) — ห้ามเดาเปิดเอง
    freeShippingThresholdNarrow: r.free_shipping_threshold_narrow != null && Number.isFinite(Number(r.free_shipping_threshold_narrow)) ? Number(r.free_shipping_threshold_narrow) : null,
    freeShippingRadiusKmNarrow: r.free_shipping_radius_km_narrow != null && Number.isFinite(Number(r.free_shipping_radius_km_narrow)) ? Number(r.free_shipping_radius_km_narrow) : null,
    freeShippingRadiusKmWide: r.free_shipping_radius_km_wide != null && Number.isFinite(Number(r.free_shipping_radius_km_wide)) ? Number(r.free_shipping_radius_km_wide) : null,
    // R251: ไม่ตั้งใน DB = 60 (ครอบจันทบุรี — ค่าเดียวกับ platformConfig.delivery.geocodeAcceptKm)
    geocodeAcceptKm: numOr(r.geocode_accept_km, 60),
  }
}

export function DeliveryPolicyPanel() {
  const [policy, setPolicy] = useState<DeliveryPolicyForm | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void (async () => {
      const s = await getBusinessSettings()
      setPolicy(normalizeDeliveryPolicy(s.delivery_policy))
    })()
  }, [])

  async function handleSave() {
    if (!policy) return
    if (!Number.isFinite(policy.freeShippingThreshold) || policy.freeShippingThreshold < 0) {
      showToast('ยอดขั้นต่ำส่งฟรีต้องเป็นตัวเลข 0 ขึ้นไป', 'error')
      return
    }
    if (!Number.isFinite(policy.biteDriveRadiusKm) || policy.biteDriveRadiusKm <= 0) {
      showToast('รัศมีไรเดอร์ร้านต้องมากกว่า 0 กม.', 'error')
      return
    }
    if (!Number.isFinite(policy.maxServiceKm) || policy.maxServiceKm <= 0) {
      showToast('เพดานพื้นที่ให้บริการต้องมากกว่า 0 กม.', 'error')
      return
    }
    if (policy.maxServiceKm < policy.biteDriveRadiusKm) {
      showToast('เพดานสูงสุดต้องไม่น้อยกว่ารัศมีไรเดอร์ร้าน', 'error')
      return
    }
    // R251: รัศมียอมรับผลค้นหาที่อยู่ต้องไม่น้อยกว่าเพดานพื้นที่ให้บริการ
    if (!Number.isFinite(policy.geocodeAcceptKm) || policy.geocodeAcceptKm <= 0 || policy.geocodeAcceptKm < policy.maxServiceKm) {
      showToast('รัศมียอมรับผลค้นหาที่อยู่ต้องมากกว่า 0 และไม่น้อยกว่าเพดานพื้นที่ให้บริการ', 'error')
      return
    }
    // R222: ชั้นแคบต้องมาคู่กัน (เกณฑ์+ระยะ) และแคบกว่าชั้นกว้างจริง —
    // กรอกอย่างเดียว/กว้างกว่าชั้นกว้าง = พฤติกรรมกำกวม ห้ามบันทึก
    const narrowOn = policy.freeShippingThresholdNarrow != null || policy.freeShippingRadiusKmNarrow != null
    if (narrowOn) {
      if (policy.freeShippingThresholdNarrow == null || policy.freeShippingRadiusKmNarrow == null) {
        showToast('ส่งฟรีชั้นแคบ: กรอกทั้งยอดขั้นต่ำและระยะสูงสุดคู่กัน (หรือเว้นว่างทั้งคู่เพื่อปิด)', 'error')
        return
      }
      if (!Number.isFinite(policy.freeShippingThresholdNarrow) || policy.freeShippingThresholdNarrow < 0 ||
          !Number.isFinite(policy.freeShippingRadiusKmNarrow) || policy.freeShippingRadiusKmNarrow <= 0) {
        showToast('ส่งฟรีชั้นแคบ: ยอดต้องเป็น 0 ขึ้นไป และระยะต้องมากกว่า 0 กม.', 'error')
        return
      }
      if (policy.freeShippingRadiusKmNarrow >= policy.biteDriveRadiusKm) {
        showToast('ส่งฟรีชั้นแคบ: ระยะต้องไม่เกินรัศมีไรเดอร์ร้าน', 'error')
        return
      }
      if (policy.freeShippingThresholdNarrow >= policy.freeShippingThreshold) {
        showToast('ส่งฟรีชั้นแคบ: ยอดขั้นต่ำต้องน้อยกว่าชั้นกว้าง', 'error')
        return
      }
    }
    if (policy.freeShippingRadiusKmWide != null &&
        (!Number.isFinite(policy.freeShippingRadiusKmWide) || policy.freeShippingRadiusKmWide <= 0 || policy.freeShippingRadiusKmWide > policy.biteDriveRadiusKm)) {
      showToast('ส่งฟรีชั้นกว้าง: ระยะต้องมากกว่า 0 และไม่เกินรัศมีไรเดอร์ร้าน (เว้นว่าง = ใช้รัศมีร้าน)', 'error')
      return
    }
    // R199: เปิดกฎส่งฟรี = เงินจริงหายทันทีตอนลูกค้าสั่งครบยอด — ยืนยันอีกครั้งกันพลาด
    if (policy.freeShippingEnforced) {
      const ok = window.confirm(
        `เปิดใช้กฎ "สั่งครบ ฿${policy.freeShippingThreshold} ส่งฟรี" ใช่ไหมครับ?\n` +
        'เมื่อเปิด ลูกค้าที่สั่งถึงยอดนี้จะได้ค่าส่ง 0 บาททันทีทุกออเดอร์ (เซิร์ฟเวอร์บังคับใช้ให้อัตโนมัติ)',
      )
      if (!ok) return
    }
    setSaving(true)
    try {
      const s = await getBusinessSettings()
      // merge — คีย์อื่นใน delivery_policy (currency ฯลฯ) ที่ฟอร์มไม่แสดงต้องไม่หาย
      const merged = {
        ...(s.delivery_policy ?? {}),
        free_shipping_threshold: policy.freeShippingThreshold,
        // R222: ชั้นแคบ/ระยะชั้นกว้าง — ว่าง = null (ไม่เปิดชั้นแคบ / ใช้รัศมีร้าน)
        free_shipping_threshold_narrow: policy.freeShippingThresholdNarrow,
        free_shipping_radius_km_narrow: policy.freeShippingRadiusKmNarrow,
        free_shipping_radius_km_wide: policy.freeShippingRadiusKmWide,
        free_shipping_enforced: policy.freeShippingEnforced,
        bite_drive_enabled: policy.biteDriveEnabled,
        bite_drive_radius_km: policy.biteDriveRadiusKm,
        max_service_km: policy.maxServiceKm,
        // R251: รัศมียอมรับผลค้นหาชื่อสถานที่ (กม.) — ใช้ทั้งหน้าเว็บและ Messenger worker
        geocode_accept_km: policy.geocodeAcceptKm,
        // R208 (Owner 2026-12-13): ราคา Tier 2 = ราคาโซนที่แอดมินตั้งเป๊ะ ๆ — เลิกบวก % เพิ่ม
        tier2_markup_pct: 0,
      }
      const ok = await setBusinessSetting('delivery_policy', merged)
      if (!ok) {
        showToast('บันทึกไม่สำเร็จ — ลองใหม่', 'error')
        return
      }
      // R208 single-source: ซิงก์รัศมีไปสาขาหลัก (branches.service_radius_km) ให้ตรงกับ policy
      // — เดิม branch ทับ policy ตอน hydrate ทำให้แก้ที่หนึ่งอีกที่ไม่อัปเดต
      const { error: branchError } = await supabase
        .from('branches')
        .update({ service_radius_km: policy.biteDriveRadiusKm })
        .eq('is_default', true)
      showToast(
        branchError
          ? 'บันทึกค่าขนส่งแล้ว (แต่ซิงก์รัศมีไปสาขาหลักไม่สำเร็จ — ตรวจตาราง branches)'
          : 'บันทึกค่าขนส่ง + ซิงก์รัศมีสาขาหลักแล้ว',
        branchError ? 'error' : 'success',
      )
      setPolicy(normalizeDeliveryPolicy(merged))
      // R251: ให้ค่าใหม่ (รวม geocode_accept_km) มีผลกับ platformConfig ทันทีไม่ต้องรีโหลด
      await hydratePlatformConfigFromServer()
    } finally {
      setSaving(false)
    }
  }

  if (!policy) {
    return <div className="card mb-6 text-brand-muted text-sm">กำลังโหลดค่าขนส่ง…</div>
  }

  return (
    <div className="card mb-6" data-testid="delivery-policy-panel">
      <h2 className="text-xl font-bold text-brand-accent mb-1">⚙️ ตั้งค่าขนส่ง (ส่งฟรี + Bite Drive)</h2>
      <p className="text-sm text-brand-muted mb-4">
        ค่าชุดนี้ถูกใช้ทั้งหน้าเว็บและเซิร์ฟเวอร์ตอนคิดค่าส่งจริง — โซน/ราคาตามระยะตั้งที่แท็บ{' '}
        <b>ค่าส่ง/โซน</b> ข้าง ๆ นี้
      </p>

      <div className="rounded-xl border border-brand-border p-3 mb-4 space-y-3">
        <p className="font-bold text-brand-accent">🚚 เงื่อนไขส่งฟรีเมื่อสั่งครบยอด</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="text-sm">
            <span className="font-medium text-slate-800">ยอดขั้นต่ำ (บาท)</span>
            <input
              type="number"
              className="input mt-1"
              step="1"
              min={0}
              value={policy.freeShippingThreshold}
              data-testid="free-shipping-threshold"
              onChange={(e) => setPolicy({ ...policy, freeShippingThreshold: Number(e.target.value) })}
            />
            <span className="block text-xs text-brand-muted mt-1">
              ยอดรวมสินค้าถึงเกณฑ์นี้ = ส่งฟรี (ตั้ง 0 = ส่งฟรีทุกออเดอร์เมื่อเปิดใช้)
            </span>
          </label>
          <label className="text-sm flex items-start gap-2 pt-6">
            <input
              type="checkbox"
              className="mt-1"
              checked={policy.freeShippingEnforced}
              data-testid="free-shipping-enforced"
              onChange={(e) => setPolicy({ ...policy, freeShippingEnforced: e.target.checked })}
            />
            <span>
              <span className="font-medium text-slate-800">เปิดใช้กฎส่งฟรี (บังคับใช้จริง)</span>
              <span className="block text-xs text-brand-muted mt-1">
                ปิด (ค่าเริ่มต้น) = คิดค่าส่งตามโซนเสมอ และหน้าเว็บจะไม่สัญญาว่าส่งฟรี · เปิด = เซิร์ฟเวอร์ลดค่าส่งเป็น 0฿ ให้ทันทีเมื่อครบยอด
              </span>
            </span>
          </label>
        </div>
        {/* R222 (Owner 2026-12-23): ชั้นที่ 2 ของส่งฟรี — ปรับยอด+ระยะได้ทั้งคู่ ·
            เว้นว่างทั้งคู่ = ปิดชั้นแคบ (ใช้เกณฑ์เดียวแบบเดิม) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" data-testid="free-shipping-tiers">
          <label className="text-sm">
            <span className="font-medium text-slate-800">ชั้นแคบ: ยอดขั้นต่ำส่งฟรี (บาท)</span>
            <input
              type="number"
              className="input mt-1"
              step="1"
              min={0}
              value={policy.freeShippingThresholdNarrow ?? ''}
              data-testid="free-shipping-threshold-narrow"
              onChange={(e) => setPolicy({ ...policy, freeShippingThresholdNarrow: e.target.value === '' ? null : Number(e.target.value) })}
            />
            <span className="block text-xs text-brand-muted mt-1">เช่น 150 — เว้นว่าง = ไม่เปิดชั้นแคบ</span>
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-800">ชั้นแคบ: ส่งฟรีถึงระยะ (กม.)</span>
            <input
              type="number"
              className="input mt-1"
              step="0.5"
              min={0}
              value={policy.freeShippingRadiusKmNarrow ?? ''}
              data-testid="free-shipping-radius-narrow"
              onChange={(e) => setPolicy({ ...policy, freeShippingRadiusKmNarrow: e.target.value === '' ? null : Number(e.target.value) })}
            />
            <span className="block text-xs text-brand-muted mt-1">เช่น 2.5 กม. — ต้องไม่เกินรัศมีไรเดอร์ร้านด้านล่าง</span>
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-800">ชั้นกว้าง: ส่งฟรีถึงระยะ (กม.)</span>
            <input
              type="number"
              className="input mt-1"
              step="0.5"
              min={0}
              value={policy.freeShippingRadiusKmWide ?? ''}
              data-testid="free-shipping-radius-wide"
              onChange={(e) => setPolicy({ ...policy, freeShippingRadiusKmWide: e.target.value === '' ? null : Number(e.target.value) })}
            />
            <span className="block text-xs text-brand-muted mt-1">เว้นว่าง = ใช้รัศมีไรเดอร์ร้านด้านล่าง (เช่น 3.5 กม.)</span>
          </label>
        </div>
        {policy.freeShippingEnforced ? (
          <p className="text-xs rounded-lg bg-green-50 border border-green-200 text-green-800 px-3 py-2" data-testid="free-shipping-active-note">
            {policy.freeShippingThresholdNarrow != null && policy.freeShippingRadiusKmNarrow != null ? (
              <>ตอนนี้กฎเปิดใช้อยู่ (2 ชั้น): สั่งครบ ฿{policy.freeShippingThresholdNarrow} ขึ้นไป = ส่งฟรีเฉพาะระยะไม่เกิน {policy.freeShippingRadiusKmNarrow} กม. · สั่งครบ ฿{policy.freeShippingThreshold} ขึ้นไป = ส่งฟรีถึงระยะไม่เกิน {policy.freeShippingRadiusKmWide ?? policy.biteDriveRadiusKm} กม. (ไกลกว่านั้นจ่ายค่าส่งตามโซน — R208)</>
            ) : (
              <>ตอนนี้กฎเปิดใช้อยู่: สั่งครบ ฿{policy.freeShippingThreshold} ขึ้นไป = ค่าส่ง 0 บาท เฉพาะระยะไม่เกินรัศมีไรเดอร์ร้าน {policy.biteDriveRadiusKm} กม. (ไกลกว่านั้นจ่ายค่าส่งตามโซน — R208)</>
            )}
            <span className="block mt-1 text-amber-800">ต้อง apply migration <code>255_free_shipping_enforced</code> (+ <code>261_free_shipping_tiers_r222</code> สำหรับชั้นแคบ) บนฐานข้อมูลก่อนเปิดใช้ — ถ้ายังไม่ apply เซิร์ฟเวอร์ยังคิดตามโซนอยู่</span>
          </p>
        ) : (
          <p className="text-xs rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2">
            ตอนนี้กฎปิดอยู่: ลูกค้ายังจ่ายค่าส่งตามโซนทุกออเดอร์ และจะไม่เห็นคำเชียร์เรื่องส่งฟรีที่ไหนเลย
          </p>
        )}
      </div>

      <div className="rounded-xl border border-brand-border p-3 space-y-3">
        <p className="font-bold text-brand-accent">🛵 บริการจัดส่ง Bite Drive (ส่งเอง)</p>
        <label className="text-sm flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={policy.biteDriveEnabled}
            data-testid="bite-drive-enabled"
            onChange={(e) => setPolicy({ ...policy, biteDriveEnabled: e.target.checked })}
          />
          <span className="font-medium text-slate-800">เปิดใช้ Bite Drive</span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="text-sm">
            <span className="font-medium text-slate-800">รัศมีไรเดอร์ร้าน (กม.)</span>
            <input
              type="number"
              className="input mt-1"
              step="0.5"
              min={0}
              value={policy.biteDriveRadiusKm}
              data-testid="bite-drive-radius"
              onChange={(e) => setPolicy({ ...policy, biteDriveRadiusKm: Number(e.target.value) })}
            />
            <span className="block text-xs text-brand-muted mt-1">
              สเปก R208: ภายในรัศมีนี้ไรเดอร์ร้านส่งให้ (ใช้สิทธิ์ส่งฟรีได้) — เกินกว่านี้ลูกค้าเลือก “ร้านเรียกไรเดอร์ให้” (จ่ายตามโซน) หรือรับที่ร้านฟรี
            </span>
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-800">เพดานพื้นที่ให้บริการสูงสุด (กม.)</span>
            <input
              type="number"
              className="input mt-1"
              step="0.5"
              min={0}
              value={policy.maxServiceKm}
              data-testid="max-service-radius"
              onChange={(e) => setPolicy({ ...policy, maxServiceKm: Number(e.target.value) })}
            />
            <span className="block text-xs text-brand-muted mt-1">
              ไกลกว่านี้อยู่นอกพื้นที่จัดส่ง — สั่งแบบส่งไม่ได้ ต้องรับที่ร้าน ราคาชั้นไกลตั้งในตารางโซนด้านล่าง (ไม่มีบวก % อัตโนมัติ)
            </span>
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-800">รัศมียอมรับผลค้นหาชื่อสถานที่ (กม.)</span>
            <input
              type="number"
              className="input mt-1"
              step="1"
              min={0}
              value={policy.geocodeAcceptKm}
              data-testid="geocode-accept-km"
              onChange={(e) => setPolicy({ ...policy, geocodeAcceptKm: Number(e.target.value) })}
            />
            <span className="block text-xs text-brand-muted mt-1">
              ค้นหาชื่อหมู่บ้าน/ถนนจากลูกค้า (เว็บ + Messenger) ต้องได้พิกัดอยู่ในรัศมีนี้จากร้านเท่านั้น — นอกเขต = ไม่ใช้พิกัดนั้น (กันปักข้ามจังหวัดแล้วโชว์ระยะ 200–600 กม.) · ค่าเริ่มต้น 60 (ครอบจันทบุรี)
            </span>
          </label>
        </div>
      </div>

      <button onClick={() => void handleSave()} disabled={saving} className="btn btn-success mt-4" data-testid="delivery-policy-save">
        {saving ? 'กำลังบันทึก…' : 'บันทึกค่าขนส่ง'}
      </button>
    </div>
  )
}
