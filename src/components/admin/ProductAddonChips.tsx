// ============================================
// Bite Me Baby — R154: Product card add-on chips (library → link)
// ============================================
// ปุ่ม "➕ จิ้มแอดออน" บนการ์ดเมนูใน /admin/products → popover ชิปกลุ่มจากคลัง
//   กดชิป = ผูก/ถอดกลุ่ม (linkGroup/unlinkGroup) → recompose products.addons อัตโนมัติ
//   ลากชิปที่ผูกแล้ว = เรียงลำดับ sort_order (linkGroup with sortOrder)
// อ่านอย่างเดียวเมื่อ role ไม่ใช่ admin/tenant_admin (ตรง RLS m071)
// ============================================

import { useEffect, useState, useRef } from 'react'
import { listAddonLibrary, linkGroup, unlinkGroup, recomposeProductAddons, type AddonLibrary } from '@/lib/bmbAdminApi_addonLibrary'
import { useAuthStore } from '@/store/authStore'
import { showToast } from '@/components/ui/ToastContainer'

interface Props {
  productId: string
  productName: string
}

function numSort(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

export function ProductAddonChips({ productId, productName }: Props) {
  const role = useAuthStore((s) => s.role)
  const canManage = role === 'admin' || role === 'tenant_admin'
  const [lib, setLib] = useState<AddonLibrary | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [draggingId, setDraggingId] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    void listAddonLibrary().then((l) => { if (alive) setLib(l) }).catch(() => { if (alive) setLib(null) })
    return () => { alive = false }
  }, [])

  // R180: ลำดับที่โชว์ต้องตรงกับที่ composeProductAddons เขียนให้ฝั่งลูกค้าเสมอ —
  // เรียง link.sort_order → (tie) group.sort_order → (tie) id แบบเดียวกับ compose
  // (เดิม tie ทั้งคู่ = 0 แล้วโชว์ตามลำดับแถว DB ที่มั่ว → แอดมินเห็น #1/#2 หลอก ต่างจากหน้าลูกค้า)
  const groupSortById = new Map((lib?.groups ?? []).map((g) => [String(g.id), numSort(g.sort_order)]))
  const linkedLinks = (lib?.links ?? [])
    .filter((l) => String(l.product_id) === String(productId) && l.is_active !== false)
    .sort((a, b) => {
      const d = (a.sort_order ?? 0) - (b.sort_order ?? 0)
      if (d !== 0) return d
      const gd = (groupSortById.get(String(a.addon_group_id)) ?? 0) - (groupSortById.get(String(b.addon_group_id)) ?? 0)
      if (gd !== 0) return gd
      return String(a.addon_group_id).localeCompare(String(b.addon_group_id))
    })
  const linkedIds = new Set(linkedLinks.map((l) => String(l.addon_group_id)))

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

  async function handleDragStart(e: React.DragEvent, groupId: string) {
    if (!canManage) { e.preventDefault(); return }
    setDraggingId(groupId)
    // R180: ต้อง setData — ตามสเปก HTML5 DnD ถ้าไม่มี drag data เบราว์เซอร์จะไม่ยิง event `drop`
    // ให้ปลายทาง (Firefox ไม่เริ่ม drag เลย / Chromium หลายกรณี drop หลุด) → การลากดูทำงานแต่ไม่เคยบันทึก
    e.dataTransfer.setData('text/plain', groupId)
    e.dataTransfer.effectAllowed = 'move'
  }

  async function handleDragOver(e: React.DragEvent) {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  /** R180: ปล่อยนอกชิป (ช่องว่าง/ขอบลิสต์) = ไม่เกิดการเรียง แต่ต้อง preventDefault ไม่ให้เบราว์เซอร์ทำ default action */
  function handleContainerDrop(e: React.DragEvent) {
    e.preventDefault()
    setDraggingId(null)
  }

  async function handleDrop(e: React.DragEvent, targetGroupId: string) {
    e.preventDefault()
    if (!canManage || !draggingId || draggingId === targetGroupId) { setDraggingId(null); return }
    const fromIdx = linkedLinks.findIndex((l) => String(l.addon_group_id) === draggingId)
    const toIdx = linkedLinks.findIndex((l) => String(l.addon_group_id) === targetGroupId)
    if (fromIdx === -1 || toIdx === -1) { setDraggingId(null); return }
    const newLinks = [...linkedLinks]
    const [moved] = newLinks.splice(fromIdx, 1)
    newLinks.splice(toIdx, 0, moved)
    setBusy(true)
    // skipRecompose — อัปเดต sort_order ทุกลิงก์ก่อน แล้ว recompose ครั้งเดียวตอนจบ
    // (recompose ระหว่างลูปอ่านค่าเก่าแล้วเขียนทับ products.addons → ฝั่งลูกค้าไม่เปลี่ยนลำดับ)
    const failed: string[] = []
    for (let i = 0; i < newLinks.length; i++) {
      const ok = await linkGroup(productId, newLinks[i].addon_group_id, { sortOrder: i, skipRecompose: true })
      if (!ok) failed.push(newLinks[i].addon_group_id)
    }
    if (failed.length > 0) {
      // R180: ห้ามล้มเหลวแบบเงียบ — เดิม update ล้มแล้ว drop handler กลืน null ไป
      // (แอดมินเห็น #1/#2 จากลำดับ tie ของ DB แล้วเข้าใจว่าบันทึกสำเร็จ)
      showToast(`บันทึกลำดับไม่สำเร็จ (${failed.length} กลุ่ม) — ตรวจสิทธิ์/เชื่อมต่อแล้วลองใหม่`, 'error')
    }
    await recomposeProductAddons(productId)
    setBusy(false)
    setDraggingId(null)
    await reload()
  }

  function handleDragEnd() {
    setDraggingId(null)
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
        ➕ จิ้มแอดออน{linkedLinks.length > 0 ? ` (${linkedLinks.length})` : ''}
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
            <>
              {linkedLinks.length > 0 && (
                <div
                  className="px-1 pt-1 pb-2 border-b border-brand-border"
                  onDragOver={handleDragOver}
                  onDrop={handleContainerDrop}
                >
                  <p className="text-xs font-medium text-brand-accent mb-1">ลากเพื่อเรียงลำดับ (แสดงหน้าลูกค้าตามนี้)</p>
                  {linkedLinks.map((link, idx) => {
                    const g = lib.groups.find((gg) => String(gg.id) === String(link.addon_group_id))
                    if (!g) return null
                    return (
                      <div
                        key={g.id}
                        draggable={canManage}
                        data-testid="product-addon-chip-drag"
                        onDragStart={(e) => handleDragStart(e, g.id)}
                        onDragOver={handleDragOver}
                        onDrop={(e) => handleDrop(e, g.id)}
                        onDragEnd={handleDragEnd}
                        onMouseDown={(e) => e.stopPropagation()}
                        className={`w-full rounded-full border px-3 py-1.5 text-xs transition flex items-center gap-2 cursor-grab ${
                          draggingId === g.id ? 'opacity-50 rotate-1' : ''
                        } border-brand-primary bg-brand-primary/5 text-brand-accent`}
                      >
                        <span className="text-brand-muted" aria-hidden="true">⋮⋮</span>
                        <span className="flex-1 truncate">{g.name} · ฿{g.price}</span>
                        <span className="text-xs text-brand-muted">#{idx + 1}</span>
                      </div>
                    )
                  })}
                </div>
              )}
              <p className="text-xs text-brand-muted px-1 pb-1 truncate">คลังแอดออน (กดเพื่อผูก/ถอด)</p>
              {lib.groups.map((g) => {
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
              })}
            </>
          )}
        </div>
      )}
    </div>
  )
}