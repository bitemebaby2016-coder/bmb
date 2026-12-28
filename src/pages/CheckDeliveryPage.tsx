// ============================================
// Bite Me Baby — Check Delivery Page (R216, Owner 2026-12-20)
// ============================================
// หน้าเช็กระยะ/ค่าส่ง/สิทธิ์โปรส่งฟรี "หน้าเดียวจบ" — ไว้สำหรับลิงก์จาก Messenger
// (ลูกค้ากดปุ่มแชร์โลเคชั่นในแชทธุรกิจไม่ได้ — มีแค่ปุ่มกล้อง) และลูกค้าที่ตามมา
// จากแอด Facebook — เช็คระยะได้ในไม่กี่วินาที โดยไม่ต้องเข้าเมนู/ตะกร้า/ล็อกอิน
//
// ประกอบจากชิ้นส่วนเดิมทั้งหมด (NO REWRITE — ไม่มีระบบคำนวณใหม่):
//   - DeliveryMapPicker  (ปักหมุดเลื่อนได้/ค้นชื่อที่อยู่/พิกัดเอง — ทำงานใน FB WebView, R81-B5)
//   - DistanceChecker    (ระยะ + ค่าส่งจาก compute_delivery_fee_rpc — server authority)
//   - locationStore      (ยืนยันพิกัด → /checkout ดึงไปใช้อัตโนมัติ — ไม่ต้องปักหมุดซ้ำ)
//   - ?s= handoff token  (opaque F-B3) → social-location-confirm → ส่งสรุปผลเข้าแชท Messenger
// ค่าส่ง/เกณฑ์ส่งฟรีทั้งหมดจาก DB/config ของร้าน ณ เวลานั้น — ห้าม hardcode ตัวเลข
// ============================================

import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DeliveryMapPicker } from '@/components/delivery/DeliveryMapPicker'
import { DistanceChecker } from '@/components/delivery/DistanceChecker'
import { useLocationStore } from '@/store/locationStore'
// R228: ยืนยันพิกัดแล้วยังจำลงรายการที่จำให้เลือกใช้ครั้งต่อไป (ไม่ลบจุดอื่น)
import { rememberPlace } from '@/store/locationBook'
import { usePlatformConfig } from '@/config/platformConfig'
import { readSocialHandoff } from '@/lib/socialHandoff'
// R222: ข้อความส่งฟรี 2 ชั้นจาก config จริง (helper กลาง — ไม่ hardcode เกณฑ์)
import { describeFreeShippingFromConfig } from '@/lib/freeShippingTiers'
import { supabase } from '@/lib/supabase'
import { showToast } from '@/components/ui/ToastContainer'
import { GlassCard } from '@/components/ui/GlassCard'
// R244: ป๊อบอัพเตือนส่งออกแอพภายนอกเฉพาะลิงก์เช็กระยะ (แยกจากป๊อบอัพตะกร้า) — โชว์ทุกครั้งในแอพแชท (3A)
import { CheckDeliveryExternalPopup } from '@/components/delivery/CheckDeliveryExternalPopup'
import { useInAppBrowser } from '@/hooks/useInAppBrowser'

/** ผลยืนยันจาก social-location-confirm (ข้อความสรุปสำหรับลูกค้า — ระบบเขียนจากข้อมูลจริง) */
interface ConfirmResult {
  ok: boolean
  summary?: string
  messenger_sent?: boolean
  note?: string
}

export function CheckDeliveryPage() {
  const navigate = useNavigate()
  const config = usePlatformConfig()
  const locFromStore = useLocationStore((s) => s.location)
  const [latitude, setLatitude] = useState<number | null>(
    locFromStore && locFromStore.latitude !== 0 ? locFromStore.latitude : null,
  )
  const [longitude, setLongitude] = useState<number | null>(
    locFromStore && locFromStore.longitude !== 0 ? locFromStore.longitude : null,
  )
  const [gpsMsg, setGpsMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [result, setResult] = useState<ConfirmResult | null>(null)
  // R244 (3A): ป๊อบอัพปุ่มเดียวทุกครั้งที่เปิดลิงก์เช็กระยะในแอพแชท — ปิดเฉพาะรอบเปิดหน้านี้ (ไม่จำถาวร)
  const { isFB } = useInAppBrowser()
  const [externalPopupOpen, setExternalPopupOpen] = useState(false)
  useEffect(() => { if (isFB) setExternalPopupOpen(true) }, [isFB])

  const onPick = useCallback((lat: number, lng: number) => {
    setLatitude(lat)
    setLongitude(lng)
    setGpsMsg(null)
  }, [])

  /** ปุ่ม "📍 ใช้ตำแหน่งปัจจุบัน (GPS)" — FB In-App Browser อาจบล็อกสิทธิ์ →
   *  ล้มเหลว = ชวนเลื่อนปักหมุดบนแผนที่/ค้นชื่อที่อยู่ด้านล่างแทน (DeliveryMapPicker) */
  function handleGps(): void {
    if (!('geolocation' in navigator)) {
      setGpsMsg({ ok: false, text: 'เบราว์เซอร์นี้ขอตำแหน่งไม่ได้ — เลื่อนปักหมุดบนแผนที่ด้านล่างแทนได้เลยครับ' })
      return
    }
    setGpsMsg({ ok: true, text: 'กำลังขอพิกัดจาก GPS… ถ้าเด้งขอสิทธิ์ให้กดอนุญาตครับ' })
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos?.coords?.latitude
        const lng = pos?.coords?.longitude
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
          setGpsMsg({ ok: false, text: 'พิกัดที่ได้ไม่ถูกต้อง — เลื่อนปักหมุดบนแผนที่ด้านล่างแทนได้เลยครับ' })
          return
        }
        onPick(lat, lng)
        setGpsMsg({ ok: true, text: '✓ ได้พิกัดจาก GPS แล้ว — ตรวจสอบตำแหน่งบนแผนที่แล้วกดยืนยันด้านล่าง' })
      },
      () => {
        setGpsMsg({ ok: false, text: 'ดึง GPS ไม่สำเร็จ (สิทธิ์ถูกบล็อก) — เลื่อนปักหมุดบนแผนที่ หรือค้นชื่อหมู่บ้าน/ซอยด้านล่างแทนได้เลยครับ' })
      },
      // R228: สดใหม่ทุกครั้งที่กด (ไม่ใช้แคชพิกัดเก่า) + ความแม่นสูง
      { timeout: 10000, maximumAge: 0, enableHighAccuracy: true },
    )
  }

  /** ยืนยันพิกัด → เซฟ locationStore (checkout ใช้ต่อ) + มี ?s= token (มาจากแชท
   *  Messenger) → ยิง social-location-confirm ให้ระบบสรุปผลเข้าแชทให้เอง */
  async function handleConfirm(): Promise<void> {
    if (latitude == null || longitude == null || confirming) return
    setConfirming(true)
    try {
      useLocationStore.getState().setLocation({
        latitude,
        longitude,
        addressDetail: 'พิกัดจากหน้าเช็กระยะจัดส่ง',
        source: 'manual',
      })
      rememberPlace(useLocationStore.getState().location)
      const token = readSocialHandoff()?.h ?? null
      if (token) {
        const { data, error } = await supabase.functions.invoke<ConfirmResult>('social-location-confirm', {
          body: { token, latitude, longitude, placeText: readSocialHandoff()?.summary ?? null },
        })
        if (!error && data?.ok) {
          setResult(data)
        } else {
          // token/ช่องทางมีปัญหา = หน้าเว็บยังโชว์ผลเองได้ (ไม่บล็อกลูกค้า)
          setResult(null)
          showToast('บันทึกพิกัดแล้ว — ส่งสรุปเข้าแชทไม่สำเร็จ (ลิงก์อาจหมดอายุ) ลองขอลิงก์ใหม่จากแชทได้ครับ', 'error')        }
      }
      setConfirmed(true)
      showToast('✓ บันทึกพิกัดแล้ว — จะติดไปหน้าชำระเงินให้อัตโนมัติ', 'success')
    } finally {
      setConfirming(false)
    }
  }

  const hasPoint = latitude != null && longitude != null
  // R222: โชว์ 2 ชั้นเมื่อแอดมินตั้งชั้นแคบ (helper กลางตัดสินจาก config จริง)
  const freeShipping = config.delivery.freeShippingEnforced && config.delivery.freeShippingThreshold > 0

  return (
    <div className="max-w-2xl mx-auto w-full px-4 py-5 space-y-4" data-testid="check-delivery-page">
      <CheckDeliveryExternalPopup open={externalPopupOpen} onClose={() => setExternalPopupOpen(false)} />
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-brand-accent">📍 เช็คระยะจัดส่งและค่าส่ง</h1>
        <p className="text-sm text-brand-muted">เช็คได้ทันที ไม่ต้องล็อกอิน ไม่ต้องมีตะกร้า — ปักหมุดแล้วระบบคำนวณตามโซนที่ร้านตั้งให้ทันที</p>
      </header>

      {/* GPS + แผนที่ปักหมุดเอง (สำรองกัน In-App Browser บล็อกสิทธิ์ GPS) */}
      <GlassCard className="p-4 space-y-3">
        <button type="button" onClick={handleGps} className="btn btn-primary w-full" data-testid="check-delivery-gps">
          📍 ใช้ตำแหน่งปัจจุบัน (GPS)
        </button>
        {gpsMsg && (
          <p className={`text-xs ${gpsMsg.ok ? 'text-emerald-600' : 'text-amber-600'}`} data-testid="check-delivery-gps-msg">
            {gpsMsg.text}
          </p>
        )}
        <div data-testid="check-delivery-map">
          <DeliveryMapPicker latitude={latitude} longitude={longitude} onPick={onPick} />
        </div>
      </GlassCard>

      {/* ระยะ + ค่าส่งจากโซนที่แอดมินตั้ง (server คำนวณ — ค่าเดียวกับตอนสั่งจริง) */}
      <DistanceChecker destination={hasPoint ? { latitude: latitude as number, longitude: longitude as number } : null} label="ระยะทางและค่าจัดส่ง" />

      {/* ส่งฟรีตาม config ร้าน (delivery_policy — ยังไม่เปิดใช้ = ไม่สัญญา) */}
      <p className="text-xs text-brand-muted px-1" data-testid="check-delivery-free-shipping">
        {freeShipping
          ? `🎁 โปรส่งฟรี: ${describeFreeShippingFromConfig(config.delivery)} (ตัดให้อัตโนมัติตอนชำระเงิน)`
          : 'โปรส่งฟรี: ขณะนี้ร้านยังไม่เปิดใช้โปรส่งฟรี — ค่าส่งคิดตามโซนจริงที่แสดงด้านบน'}
      </p>

      {/* ยืนยันพิกัด → ติดไป checkout + สรุปผลเข้าแชท Messenger (เมื่อมาจากลิงก์ ?s=) */}
      <button type="button" onClick={() => void handleConfirm()} disabled={!hasPoint || confirming} className="btn btn-primary w-full" data-testid="check-delivery-confirm">
        {confirming ? 'กำลังยืนยัน…' : '✓ ยืนยันพิกัดนี้'}
      </button>

      {result?.summary && (
        <GlassCard className="p-4">
          <p className="text-sm whitespace-pre-line text-brand-text" data-testid="check-delivery-summary">{result.summary}</p>
          {result.messenger_sent && (
            <p className="text-xs text-emerald-600 mt-2" data-testid="check-delivery-messenger-sent">✓ ส่งสรุปผลเข้าแชท Messenger ของคุณแล้ว</p>
          )}
        </GlassCard>
      )}

      {confirmed && (
        <button type="button" onClick={() => navigate('/menu')} className="btn btn-outline w-full" data-testid="check-delivery-cta">
          🍽️ ไปเลือกเมนูสั่งอาหาร →
        </button>
      )}
    </div>
  )
}
