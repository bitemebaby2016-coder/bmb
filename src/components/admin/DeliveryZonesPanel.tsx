// ============================================
// Bite Me Baby — Delivery Zones Panel (R208: บันทึกทั้งตาราง ปุ่มเดียว)
// ============================================
// R208 (Owner 2026-12-13): แอดมินตั้งราคาแต่ละโซนเองเป๊ะ ๆ — ระบบห้ามคำนวณสูตรเอง
// · แก้กี่แถวก็กด "บันทึกทั้งหมด" ครั้งเดียว (เดิมบันทึกทีละโซน)
// · เพิ่ม/ลบแถว + เปิด/ปิดโซนได้ในหน้าเดียวกัน
// · ก่อนบันทึก validate: ช่วงว่าง/ทับซ้อน/ค่าเพี้ยน ต้องผ่านก่อนถึงจะเขียน DB
// API/ตารางเดิม (delivery_zones + supabase upsert) ไม่แตะต้อง — เปลี่ยนแค่ UX การบันทึก

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { showToast } from '@/components/ui/ToastContainer'
import { validateDeliveryZones, type ZoneInterval } from '@/lib/deliveryTiers'

interface ZoneRow extends ZoneInterval {
  id: string
  tenant_id?: string | null
  branch_id?: string | null
  is_active: boolean
}

const num = (v: unknown): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : NaN
}

export function DeliveryZonesPanel() {
  const [zones, setZones] = useState<ZoneRow[] | null>(null)
  const [deletedIds, setDeletedIds] = useState<string[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  async function reload(): Promise<void> {
    const { data } = await supabase.from('delivery_zones').select('*').order('min_distance_km')
    const rows = ((data as Record<string, unknown>[] | null) ?? []).map((r) => ({
      id: String(r.id),
      name: typeof r.name === 'string' ? r.name : '',
      min_distance_km: num(r.min_distance_km),
      max_distance_km: num(r.max_distance_km),
      fee: num(r.fee),
      is_active: r.is_active !== false,
      tenant_id: (r.tenant_id as string | null) ?? null,
      branch_id: (r.branch_id as string | null) ?? null,
    }))
    setZones(rows)
    setDeletedIds([])
    setErrors([])
  }

  useEffect(() => { void reload() }, [])

  function patch(id: string, changes: Partial<ZoneRow>): void {
    setZones((zs) => (zs ?? []).map((x) => (x.id === id ? { ...x, ...changes } : x)))
  }

  function addZone(): void {
    const first = zones?.[0]
    const lastMax = zones && zones.length > 0 ? Math.max(...zones.map((z) => (Number.isFinite(z.max_distance_km) ? z.max_distance_km : 0))) : 0
    const fresh: ZoneRow = {
      id: `zone-r208-${Date.now()}`,
      name: '',
      min_distance_km: lastMax,
      max_distance_km: lastMax + 3.5,
      fee: 45,
      is_active: true,
      tenant_id: first?.tenant_id ?? 'tenant-bmb-001',
      branch_id: first?.branch_id ?? 'branch-bite-me-baby-main',
    }
    setZones((zs) => [...(zs ?? []), fresh])
  }

  function removeZone(z: ZoneRow): void {
    setZones((zs) => (zs ?? []).filter((x) => x.id !== z.id))
    // แถวที่เพิ่งเพิ่มในฟอร์ม (ยังไม่เคยลง DB) ไม่ต้องสั่งลบฝั่ง server
    if (!z.id.startsWith('zone-r208-')) setDeletedIds((d) => [...d, z.id])
  }

  async function saveAll(): Promise<void> {
    const rows = zones ?? []
    const errs = validateDeliveryZones(rows)
    setErrors(errs)
    if (errs.length > 0) {
      showToast(`ยังบันทึกไม่ได้ — มี ${errs.length} จุดที่ต้องแก้ (ดูรายการใต้ตาราง)`, 'error')
      return
    }
    setSaving(true)
    try {
      const payload = rows.map((z) => ({
        id: z.id,
        name: z.name?.trim() || z.id,
        min_distance_km: z.min_distance_km,
        max_distance_km: z.max_distance_km,
        fee: z.fee,
        is_active: z.is_active,
        tenant_id: z.tenant_id ?? 'tenant-bmb-001',
        branch_id: z.branch_id ?? 'branch-bite-me-baby-main',
      }))
      if (payload.length > 0) {
        const { error } = await supabase.from('delivery_zones').upsert(payload, { onConflict: 'id' })
        if (error) {
          showToast(`บันทึกโซนไม่สำเร็จ: ${error.message}`, 'error')
          return
        }
      }
      if (deletedIds.length > 0) {
        const { error } = await supabase.from('delivery_zones').delete().in('id', deletedIds)
        if (error) {
          showToast(`บันทึกโซนแล้ว แต่ลบแถวที่สั่งลบไม่สำเร็จ: ${error.message}`, 'error')
          return
        }
      }
      showToast(`บันทึกโซนทั้งหมดแล้ว (${rows.length} โซน${deletedIds.length > 0 ? `, ลบ ${deletedIds.length} แถว` : ''})`, 'success')
      await reload()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <h2 className="text-xl font-bold text-brand-accent">💰 ค่าส่งตามโซน (แอดมินตั้งเองเป๊ะ ๆ)</h2>
      <p className="text-sm text-brand-muted mt-1 mb-3">
        ราคาต่อช่วงระยะที่แอดมินกำหนดเอง — ลูกค้าเห็นและจ่ายราคานี้ครั้งเดียวก่อนสั่ง (ระบบไม่บวก % เพิ่ม)
        · เซิร์ฟเวอร์คำนวณค่าส่งจริงอีกครั้งตอนสร้างออเดอร์ (compute_delivery_fee) จากโซนที่เปิดใช้งานอยู่
      </p>
      {(zones ?? []).map((z) => (
        <div key={z.id} className={`card ${z.is_active ? '' : 'opacity-60'}`} data-testid={`zone-${z.id}`}>
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end">
            <label className="text-xs flex flex-col gap-1">ชื่อโซน
              <input className="input" value={z.name ?? ''}
                onChange={(e) => patch(z.id, { name: e.target.value })} />
            </label>
            <label className="text-xs flex flex-col gap-1">จาก (กม.)
              <input className="input" value={Number.isFinite(z.min_distance_km) ? String(z.min_distance_km) : ''}
                onChange={(e) => patch(z.id, { min_distance_km: num(e.target.value) })} />
            </label>
            <label className="text-xs flex flex-col gap-1">ถึง (กม.)
              <input className="input" value={Number.isFinite(z.max_distance_km) ? String(z.max_distance_km) : ''}
                onChange={(e) => patch(z.id, { max_distance_km: num(e.target.value) })} />
            </label>
            <label className="text-xs flex flex-col gap-1">ค่าส่ง (฿)
              <input className="input" value={Number.isFinite(z.fee) ? String(z.fee) : ''}
                onChange={(e) => patch(z.id, { fee: num(e.target.value) })} />
            </label>
            <label className="text-xs flex items-center gap-2 pb-2">
              <input type="checkbox" checked={z.is_active}
                onChange={(e) => patch(z.id, { is_active: e.target.checked })} />
              เปิดใช้งาน
            </label>
            <button onClick={() => removeZone(z)} className="btn btn-outline text-sm" data-testid={`zone-delete-${z.id}`}>
              🗑 ลบแถวนี้
            </button>
          </div>
        </div>
      ))}
      {zones !== null && zones.length === 0 && (
        <p className="text-sm text-brand-muted py-4 text-center">ยังไม่มีโซน — กด “เพิ่มโซน” เพื่อสร้างช่วงระยะแรก (เริ่มที่ 0 กม.)</p>
      )}
      {errors.length > 0 && (
        <div className="rounded-lg border border-red-300 bg-red-50 text-red-800 text-sm p-3 mb-3" data-testid="zones-validation-errors">
          <p className="font-bold mb-1">แก้จุดเหล่านี้ก่อนบันทึก:</p>
          <ul className="list-disc pl-5 space-y-0.5">
            {errors.map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        </div>
      )}
      <div className="flex gap-2 flex-wrap">
        <button onClick={addZone} className="btn btn-outline text-sm" data-testid="zones-add">➕ เพิ่มโซน</button>
        <button onClick={() => void saveAll()} disabled={saving || zones === null} className="btn btn-success text-sm disabled:opacity-50" data-testid="zones-save-all">
          {saving ? '⏳ กำลังบันทึก…' : '💾 บันทึกโซนทั้งหมด'}
        </button>
      </div>
    </div>
  )
}
