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

interface DeliveryPolicyForm {
  freeShippingThreshold: number
  freeShippingEnforced: boolean
  biteDriveEnabled: boolean
  biteDriveRadiusKm: number
  /** R208: เพดานพื้นที่ให้บริการสูงสุด (กม.) — เกินค่านี้จัดส่งไม่ได้ ต้องรับที่ร้าน */
  maxServiceKm: number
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
        free_shipping_enforced: policy.freeShippingEnforced,
        bite_drive_enabled: policy.biteDriveEnabled,
        bite_drive_radius_km: policy.biteDriveRadiusKm,
        max_service_km: policy.maxServiceKm,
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
        {policy.freeShippingEnforced ? (
          <p className="text-xs rounded-lg bg-green-50 border border-green-200 text-green-800 px-3 py-2" data-testid="free-shipping-active-note">
            ตอนนี้กฎเปิดใช้อยู่: สั่งครบ ฿{policy.freeShippingThreshold} ขึ้นไป = ค่าส่ง 0 บาท เฉพาะระยะไม่เกินรัศมีไรเดอร์ร้าน {policy.biteDriveRadiusKm} กม. (ไกลกว่านั้นจ่ายค่าส่งตามโซน — R208)
            <span className="block mt-1 text-amber-800">ต้อง apply migration <code>255_free_shipping_enforced</code> บนฐานข้อมูลก่อนเปิดใช้ — ถ้ายังไม่ apply เซิร์ฟเวอร์ยังคิดตามโซนอยู่</span>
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
        </div>
      </div>

      <button onClick={() => void handleSave()} disabled={saving} className="btn btn-success mt-4" data-testid="delivery-policy-save">
        {saving ? 'กำลังบันทึก…' : 'บันทึกค่าขนส่ง'}
      </button>
    </div>
  )
}
