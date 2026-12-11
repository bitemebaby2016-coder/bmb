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

interface DeliveryPolicyForm {
  freeShippingThreshold: number
  freeShippingEnforced: boolean
  biteDriveEnabled: boolean
  biteDriveRadiusKm: number
  tier2MarkupPct: number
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
    biteDriveRadiusKm: numOr(r.bite_drive_radius_km, 5),
    tier2MarkupPct: numOr(r.tier2_markup_pct, 0),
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
      showToast('รัศมีให้บริการต้องมากกว่า 0 กม.', 'error')
      return
    }
    if (!Number.isFinite(policy.tier2MarkupPct) || policy.tier2MarkupPct < 0) {
      showToast('ส่วนเพิ่มราคาชั้น 2 ต้องเป็นตัวเลข 0 ขึ้นไป', 'error')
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
        tier2_markup_pct: policy.tier2MarkupPct,
      }
      const ok = await setBusinessSetting('delivery_policy', merged)
      showToast(ok ? 'บันทึกค่าขนส่งแล้ว' : 'บันทึกไม่สำเร็จ — ลองใหม่', ok ? 'success' : 'error')
      if (ok) setPolicy(normalizeDeliveryPolicy(merged))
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
            ตอนนี้กฎเปิดใช้อยู่: สั่งครบ ฿{policy.freeShippingThreshold} ขึ้นไป = ค่าส่ง 0 บาท (ไบท์และแถบตะกร้าจะเชียร์ยอดที่เหลือให้อัตโนมัติ)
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
            <span className="font-medium text-slate-800">รัศมีให้บริการ (กม.)</span>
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
              เกินรัศมีนี้สั่งแบบส่งเองไม่ได้ (รัศมีเฉพาะสาขาใน AdminSettings มีสิทธิ์ทับค่านี้)
            </span>
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-800">ส่วนเพิ่มราคาชั้น 2 (%)</span>
            <input
              type="number"
              className="input mt-1"
              step="1"
              min={0}
              value={policy.tier2MarkupPct}
              data-testid="tier2-markup"
              onChange={(e) => setPolicy({ ...policy, tier2MarkupPct: Number(e.target.value) })}
            />
            <span className="block text-xs text-brand-muted mt-1">
              ปรับราคาสินค้าชั้นที่ 2 ของ Bite Drive ตามเปอร์เซ็นต์ที่ตั้ง (0 = ไม่บวกเพิ่ม)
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
