// ============================================
// Bite Me Baby — R244 (Owner 2026-12-28): ป๊อบอัพเตือนส่งออกแอพภายนอกเฉพาะ "ลิงก์เช็กระยะ"
// แยกขาดจาก InAppBrowserBanner (ตะกร้า) โดยตั้งใจ — ลิงก์เช็กระยะ (/check-delivery) ใช้ป๊อบอัพของมันเอง
// กติกา 3A: โชว์ทุกครั้งที่เปิดลิงก์เช็คระยะในแอพแชท (ห้ามปิดถาวรแบบเดิม) · ปุ่มเดียว "เข้าใจแล้ว → ไป Talk to Bite"
// เนื้อหา: ต้อนรับ + บอกให้กดปุ่มเช็คระยะในแชทต่อ (intent ขอสิทธิ์ใน WebView ไม่ได้ — ไม่แสร้งว่าใช้ GPS ในแชทได้)
// ============================================
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

export function CheckDeliveryExternalPopup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" data-testid="check-delivery-external-popup">
      <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl text-slate-800">
        <h3 className="font-bold text-brand-accent mb-2 text-lg">🌐 กำลังออกสู่แอพภายนอก</h3>
        <p className="text-sm mb-2">
          ยินดีต้อนรับครับ! ลิงก์นี้เป็นหน้า <b>เช็คระยะจัดส่ง</b> ของร้านโดยเฉพาะ
        </p>
        <p className="text-sm mb-4">
          ในแอพแชท ระบบขอสิทธิ์พิกัด GPS ไม่ได้โดยตรงครับ — กด <b>“เข้าใจแล้ว”</b> ด้านล่าง
          แล้วกลับไปที่แชท Talk to Bite จากนั้นกดปุ่ม <b>📍 แชร์ตำแหน่งปัจจุบันของฉัน</b> หรือพิมพ์ชื่อหมู่บ้าน/ซอย/จุดสังเกต
          ให้ Bite เช็คระยะกับค่าส่งให้ทันทีครับ
        </p>
        <button
          type="button"
          className="btn btn-primary w-full"
          data-testid="check-delivery-external-understood"
          onClick={() => { onClose(); navigate('/talk-to-bite') }}
        >
          เข้าใจแล้ว — ไป Talk to Bite
        </button>
      </div>
    </div>
  )
}
