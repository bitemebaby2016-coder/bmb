// ============================================
// Bite Me Baby — QrDuplicateConfirm (QR-to-Cart)
// ============================================
// Owner-approved: สแกน QR เมนู/ตัวเลือกเดิมซ้ำ → ถามยืนยันก่อนเพิ่มจำนวน
// (ห้ามบวกเงียบจากการสแกนพลาด/reload) — ยืนยัน = +qty ตามที่สแกน, ยกเลิก = ไม่แตะตะกร้า
// Pattern เดียวกับ OrderModeNoticeModal (backdrop + การ์ดกลาง, z สูงกว่า builder)
// ============================================

interface QrDuplicateConfirmProps {
  productName: string
  existingQty: number
  addQty: number
  onConfirm: () => void
  onCancel: () => void
}

export function QrDuplicateConfirm({ productName, existingQty, addQty, onConfirm, onCancel }: QrDuplicateConfirmProps) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50"
      role="alertdialog"
      aria-modal="true"
      aria-label="เมนูนี้มีในตะกร้าแล้ว"
      data-testid="qr-duplicate-confirm"
      onClick={onCancel}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-brand-accent">🛒 เมนูนี้มีในตะกร้าแล้ว</h3>
        <p className="mt-3 text-sm text-brand-muted">
          “{productName}” มีอยู่ {existingQty} ชิ้นในตะกร้าแล้ว
          {addQty > 1 ? ` — ต้องการเพิ่มอีก ${addQty} ชิ้นไหม?` : ' — ต้องการเพิ่มอีก 1 ชิ้นไหม?'}
        </p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            className="btn btn-outline flex-1"
            onClick={onCancel}
            data-testid="qr-duplicate-cancel"
          >
            ไม่เพิ่ม
          </button>
          <button
            type="button"
            className="btn btn-primary flex-1"
            onClick={onConfirm}
            data-testid="qr-duplicate-confirm-btn"
          >
            เพิ่มอีก {addQty > 1 ? `${addQty} ชิ้น` : '1 ชิ้น'}
          </button>
        </div>
      </div>
    </div>
  )
}
