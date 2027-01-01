// ============================================
// Bite Me Baby — Shop location panel (R251, Owner 2026-12-31)
// ============================================
// "ในเว็บร้านค้าตั้งอยู่ที่ไหน ทำไมแก้แล้วแก้อีก ที่โลเกชั่นร้านอยู่ที่ไหนไม่รู้"
// ต้นเหตุ: พิกัดร้านไม่มีหน้าจอตั้ง (มีแต่ JSON ดิบ) + เว็บใช้ค่าคงที่ตอน build
// → แก้: หน้านี้เขียน business_settings.kitchen_location (แหล่งเดียว) แล้ว hydrate
//   platformConfig.kitchen ใหม่ทันที → ระยะ/ค่าส่ง/แผนที่/แชท ใช้ค่าที่แอดมินตั้งเป๊ะ
// ฝั่งเซิร์ฟเวอร์ (compute_delivery_fee / create_order / Messenger worker) อ่านคีย์เดียวกันอยู่แล้ว
// ============================================

import { useEffect, useState } from 'react'
import { getBusinessSettings, setBusinessSetting } from '@/lib/bmbAdminApi_settings'
import { hydratePlatformConfigFromServer } from '@/lib/platformConfigBootstrap'
import { usePlatformConfig } from '@/config/platformConfig'
import { showToast } from '@/components/ui/ToastContainer'

export function ShopLocationPanel() {
  const live = usePlatformConfig().kitchen
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [address, setAddress] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void (async () => {
      const s = await getBusinessSettings()
      const kl = (s.kitchen_location ?? null) as { latitude?: unknown; longitude?: unknown; address?: unknown } | null
      if (kl && typeof kl === 'object') {
        setLatitude(kl.latitude != null ? String(kl.latitude) : '')
        setLongitude(kl.longitude != null ? String(kl.longitude) : '')
        setAddress(typeof kl.address === 'string' ? kl.address : '')
      }
      setLoaded(true)
    })()
  }, [])

  async function handleSave() {
    if (saving) return
    const lat = Number(latitude)
    const lng = Number(longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      showToast('พิกัดร้านไม่ถูกต้อง — กรอกตัวเลขละติจูด/ลองจิจูด', 'error')
      return
    }
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) {
      showToast('พิกัดร้านไม่ถูกต้อง — ค่าเกินช่วงหรือเป็น 0,0', 'error')
      return
    }
    setSaving(true)
    try {
      const s = await getBusinessSettings()
      const prev = (s.kitchen_location ?? null) as Record<string, unknown> | null
      const value = {
        ...(prev && typeof prev === 'object' ? prev : {}),
        latitude: lat,
        longitude: lng,
        ...(address.trim() ? { address: address.trim() } : {}),
      }
      const ok = await setBusinessSetting('kitchen_location', value)
      if (!ok) {
        showToast('บันทึกพิกัดร้านไม่สำเร็จ — ลองใหม่', 'error')
        return
      }
      // ให้ค่าใหม่มีผลทั้งเว็บทันที (ระยะ/ค่าส่ง/แผนที่/แชท อ่านจาก platformConfig.kitchen)
      await hydratePlatformConfigFromServer()
      showToast(`บันทึกพิกัดร้านแล้ว (${lat}, ${lng}) — ระบบใช้ค่าชุดนี้ทั้งเว็บและเซิร์ฟเวอร์`, 'success')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="card p-4 space-y-3" data-testid="shop-location-panel">
      <div>
        <h3 className="font-bold text-brand-accent text-sm">📍 ตำแหน่งร้าน (พิกัดที่ใช้คิดระยะ/ค่าส่ง)</h3>
        <p className="text-xs text-brand-muted mt-1">
          ค่านี้คือ <code>business_settings.kitchen_location</code> — แหล่งเดียวที่ทั้งเว็บและเซิร์ฟเวอร์ใช้
          (ระยะทาง/ค่าส่ง/แผนที่/แชท/ Messenger) · แก้แล้วมีผลทันทีไม่ต้อง deploy
        </p>
      </div>
      <p className="text-xs text-slate-600" data-testid="shop-location-current">
        ระบบกำลังใช้: <b>{live.latitude}, {live.longitude}</b>
      </p>
      {!loaded ? (
        <p className="text-sm text-brand-muted">กำลังโหลด…</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="font-medium text-slate-800">ละติจูด</span>
            <input
              type="number" step="any" className="input mt-1"
              value={latitude} onChange={(e) => setLatitude(e.target.value)}
              data-testid="shop-location-lat"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-800">ลองจิจูด</span>
            <input
              type="number" step="any" className="input mt-1"
              value={longitude} onChange={(e) => setLongitude(e.target.value)}
              data-testid="shop-location-lng"
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="font-medium text-slate-800">ชื่อ/ที่อยู่ร้าน (ไม่บังคับ)</span>
            <input
              type="text" className="input mt-1"
              value={address} onChange={(e) => setAddress(e.target.value)}
              placeholder="เช่น Bite Me Baby — ตัวเมืองจันทบุรี"
              data-testid="shop-location-address"
            />
          </label>
        </div>
      )}
      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled={!loaded || saving}
        onClick={() => void handleSave()}
        data-testid="shop-location-save"
      >
        {saving ? 'กำลังบันทึก…' : '💾 บันทึกตำแหน่งร้าน'}
      </button>
    </div>
  )
}
