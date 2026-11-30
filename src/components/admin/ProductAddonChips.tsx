// ============================================
// Bite Me Baby — R154: Product card add-on chips (library → link)
// ============================================
// ปุ่ม "➕ จิ้มแอดออน" บนการ์ดเมนูใน /admin/products → popover ชิปกลุ่มจากคลัง
//   กดชิป = ผูก/ถอดกลุ่ม (linkGroup/unlinkGroup) → recompose products.addons อัตโนมัติ
// อ่านอย่างเดียวเมื่อ role ไม่ใช่ admin/tenant_admin (ตรง RLS m071)
// ============================================

import { useEffect, useState } from 'react'
import { listAddonLibrary, linkGroup, unlinkGroup, type AddonLibrary } from '@/lib/bmbAdminApi_addonLibrary'
import { useAuthStore } from '@/store/authStore'
import { showToast } from '@/components/ui/ToastContainer'

interface Props {
  productId: string
  productName: string
}

export function ProductAddonChips({ productId, productName }: Props) {
  const role = useAuthStore((s) => s.role)
  const canManage = role === 'admin' || role === 'tenant_admin'
  const [lib, setLib] = useState<AddonLibrary | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    void listAddonLibrary().then((l) => { if (alive) setLib(l) }).catch(() => { if (alive) setLib(null) })
    return () => { alive = false }
  }, [])

  const linkedIds = new Set(
    (lib?.links ?? [])
      .filter((l) => String(l.product_id) === String(productId) && l.is_active !== false)
      .map((l) => String(l.addon_group_id)),
  )
  const linkedCount = linkedIds.size

  async function reload() {
    const fresh = await listAddonLibrary().catch(() => null)
    if (fresh) setLib(fresh)
  }

  async function toggle(groupId: string) {
    if (!canManage) { showToast('สิทธิ์: อ่านอย่างเดียว (ติดต่อผู้ดูแลร้าน)', 'warning'); return }
    setBusy(true)
    const isLinked = linkedIds.has(groupId)
    const ok = isLinked ? await unlinkGroup(productId, groupId) : await linkGroup(productId, groupId)
    setBusy(false)
    if (!ok) { showToast('บันทึกไม่สำเร็จ — ตรวจสิทธิ์/เชื่อมต่อแล้วลองใหม่', 'error'); return }
    await reload()
  }

  return (
    <div className="relative inline-block" data-testid="product-addon-chips">
      <button
        type="button"
        className="btn btn-outline text-xs"
        data-testid="product-addon-chips-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        ➕ จิ้มแอดออน{linkedCount > 0 ? ` (${linkedCount})` : ''}
      </button>
      {open && (
        <div
          className="absolute z-30 mt-1 right-0 w-72 max-h-72 overflow-y-auto rounded-xl border border-brand-border bg-white shadow-lg p-2 space-y-1"
          data-testid="product-addon-chips-popover"
        >
          <p className="text-xs text-brand-muted px-1 pb-1 truncate">ผูกแอดออนให้: {productName}</p>
          {lib === null ? (
            <p className="text-xs text-brand-muted italic px-1">กำลังโหลดคลัง…</p>
          ) : lib.groups.length === 0 ? (
            <p className="text-xs text-brand-muted italic px-1">ยังไม่มีกลุ่มในคลัง — สร้างที่แท็บ “➕ แอดออน & อัพเซล” ก่อน</p>
          ) : (
            lib.groups.map((g) => {
              const on = linkedIds.has(g.id)
              return (
                <button
                  key={g.id}
                  type="button"
                  data-testid="product-addon-chip"
                  aria-pressed={on}
                  disabled={busy || !canManage}
                  onClick={() => void toggle(g.id)}
                  className={`w-full text-left rounded-full border px-3 py-1 text-xs transition ${
                    on ? 'border-brand-primary bg-brand-primary text-white' : 'border-brand-border bg-white text-brand-accent hover:bg-brand-bg'
                  } ${!canManage ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  {on ? '✓ ' : ''}{g.name} · ฿{g.price}
                </button>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}