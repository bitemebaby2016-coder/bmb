// ============================================
// Bite Me Baby — ProductQrPanel (Admin QR-to-Order)
// ============================================
// สร้าง QR รายเมนูจาก catalog จริง — URL จาก qrCartLink (contract ?add= แบบ additive
// แยกจาก ?cart= ของ Social AI) · client-side ด้วย dependency `qrcode` เดิม
// (pattern เดียวกับ printService/stickerPng) — ไม่มีตาราง/analytics ใหม่
// เมนูที่สั่งไม่ได้ (ปิดขาย/archived/ไม่มีสิทธิ์โหมด) = preview ได้แต่ดาวน์โหลด/พิมพ์ไม่ได้
// ============================================

import { useEffect, useMemo, useState } from 'react'
import type { Product } from '@/types'
import { qrProductUrl, isQrProductOrderable } from '@/lib/qrCartLink'
import { deriveOrderMode } from '@/lib/talkToBite'
import { showToast } from '@/components/ui/ToastContainer'

interface ProductQrPanelProps {
  products: Product[]
  selectedId: string
  onSelect: (id: string) => void
}

async function buildQrDataUrl(text: string): Promise<string> {
  const QR = await import('qrcode')
  return QR.toDataURL(text, { width: 1024, margin: 2, errorCorrectionLevel: 'M' })
}

/** ภาพพิมพ์สำเร็จรูป: พื้นขาว + QR กลางใบ + ชื่อเมนู + URL ด้านล่าง (สแกนจากกระดาษได้ง่าย) */
async function buildPrintablePng(product: Product, url: string): Promise<string> {
  const qrDataUrl = await buildQrDataUrl(url)
  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('qr image load failed'))
    img.src = qrDataUrl
  })
  const W = 1200
  const H = 1500
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  const qrSize = 900
  ctx.drawImage(qrImg, (W - qrSize) / 2, 120, qrSize, qrSize)
  ctx.fillStyle = '#111827'
  ctx.textAlign = 'center'
  ctx.font = 'bold 64px sans-serif'
  ctx.fillText(product.name, W / 2, 1150, W - 120)
  ctx.font = '36px sans-serif'
  ctx.fillStyle = '#4b5563'
  ctx.fillText('สแกนเพื่อสั่งเมนูนี้ · Bite Me Baby', W / 2, 1240)
  ctx.font = '28px sans-serif'
  ctx.fillText(url, W / 2, 1310, W - 80)
  return canvas.toDataURL('image/png')
}

export function ProductQrPanel({ products, selectedId, onSelect }: ProductQrPanelProps) {
  const product = useMemo(() => products.find((p) => p.id === selectedId) ?? null, [products, selectedId])
  const url = useMemo(() => (product ? qrProductUrl(product.id) : ''), [product])
  const orderable = isQrProductOrderable(product)
  const mode = product ? deriveOrderMode(product) : null
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    if (!url) { setQrDataUrl(''); return }
    void buildQrDataUrl(url)
      .then((d) => { if (alive) setQrDataUrl(d) })
      .catch(() => { if (alive) setQrDataUrl('') })
    return () => { alive = false }
  }, [url])

  async function handleDownload() {
    if (!product || !orderable) return
    setBusy(true)
    try {
      const png = await buildPrintablePng(product, url)
      const a = document.createElement('a')
      a.href = png
      a.download = `bmb-qr-${product.id}.png`
      a.click()
      showToast(`ดาวน์โหลด QR ของ “${product.name}” แล้ว`, 'success')
    } catch {
      showToast('สร้างรูป QR ไม่สำเร็จ — ลองอีกครั้ง', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handlePrint() {
    if (!product || !orderable) return
    setBusy(true)
    try {
      const png = await buildPrintablePng(product, url)
      const win = window.open('', '_blank', 'noopener,noreferrer')
      if (!win) {
        showToast('เบราว์เซอร์บล็อกหน้าต่างพิมพ์ — ใช้ปุ่มดาวน์โหลด PNG แทน', 'warning')
        return
      }
      win.document.write(`<!doctype html><html><head><title>QR ${product.name}</title><style>body{margin:24px;text-align:center;font-family:sans-serif}img{max-width:100%;height:auto}</style></head><body><img src="${png}" alt="QR ${product.name}"/><script>window.onload=()=>window.print()</script></body></html>`)
      win.document.close()
    } catch {
      showToast('สร้างหน้าพิมพ์ QR ไม่สำเร็จ — ลองอีกครั้ง', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card mb-6" data-testid="product-qr-panel">
      <h3 className="font-bold text-brand-accent mb-1">📷 QR สั่งเมนูรายจาน</h3>
      <p className="text-sm text-brand-muted mb-3">
        เลือกเมนูจากแคตตาล็อกจริง → พรีวิว → ดาวน์โหลด/พิมพ์ไปแปะหน้าร้าน ลูกค้าสแกนแล้วเมนูลงตะกร้าเดิมทันที
        (เมนูมีแอดออนจะเปิดตัวเลือกก่อนลงตะกร้าให้อัตโนมัติ)
      </p>
      <label className="block text-sm font-medium mb-1" htmlFor="qr-product-select">เมนู</label>
      <select
        id="qr-product-select"
        className="input mb-3"
        value={selectedId}
        onChange={(e) => onSelect(e.target.value)}
        data-testid="qr-product-select"
      >
        <option value="">— เลือกเมนู —</option>
        {products.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}{p.archived ? ' (จัดเก็บแล้ว)' : !p.is_available ? ' (ปิดขาย)' : ''}
          </option>
        ))}
      </select>

      {product ? (
        <div className="flex flex-col sm:flex-row gap-4 items-start">
          <div className="text-center shrink-0">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt={`QR สั่ง ${product.name}`} className="w-48 h-48 rounded-xl border border-brand-border bg-white p-1" data-testid="qr-preview" />
            ) : (
              <div className="w-48 h-48 rounded-xl border border-brand-border bg-brand-bg flex items-center justify-center text-sm text-brand-muted" data-testid="qr-preview">กำลังสร้าง QR…</div>
            )}
        </div>
          <div className="min-w-0">
            <div className="font-bold">{product.name}</div>
            <div className="text-xs text-brand-muted break-all mt-1" data-testid="qr-url">{url}</div>
            <div className="mt-2 flex flex-wrap gap-2 items-center">
              <span className={`badge ${orderable ? 'badge-success' : 'badge-danger'}`} data-testid="qr-orderable-badge">
                {orderable ? (mode === 'PRE_ORDER' ? '📅 จองล่วงหน้า' : '🛒 ส่งวันนี้') : '❌ สั่งไม่ได้ตอนนี้'}
              </span>
              {product.archived && <span className="badge badge-danger">📦 Archived</span>}
            </div>
            {!orderable && (
              <p className="text-sm text-brand-danger mt-2" data-testid="qr-not-orderable-note">
                เมนูนี้ปิดขาย/จัดเก็บแล้วหรือไม่มีสิทธิ์ขายทั้งสองโหมด — สร้าง QR แจกไม่ได้ เปิดขายก่อนจึงจะใช้ได้
              </p>
            )}
            <div className="flex flex-wrap gap-2 mt-3">
              <button type="button" className="btn btn-primary" disabled={!orderable || busy || !qrDataUrl} onClick={() => void handleDownload()} data-testid="qr-download">
                ⬇ ดาวน์โหลด PNG
              </button>
              <button type="button" className="btn btn-outline" disabled={!orderable || busy || !qrDataUrl} onClick={() => void handlePrint()} data-testid="qr-print">
                🖨 พิมพ์ QR
              </button>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-sm text-brand-muted" data-testid="qr-empty-note">ยังไม่ได้เลือกเมนู — เลือกจากรายการด้านบน หรือกดปุ่ม “📷 QR” บนการ์ดเมนู</p>
      )}
    </div>
  )
}
