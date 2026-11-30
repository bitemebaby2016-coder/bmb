// ============================================
// Bite Me Baby — Admin Tenants Management (TEN-06)
import { useEffect, useState } from 'react'
import { listTenantsStrict, createTenant, updateTenant, setTenantStatus } from '@/lib/adminTenantApi'
import type { TenantItem } from '@/lib/adminTenantContext'
import { useAdminTenantContextStore } from '@/lib/adminTenantContext'
import { DEFAULT_TENANT_ID } from '@/lib/hostnameTenant'
import { showToast } from '@/components/ui/ToastContainer'
// R21d backlog: โหลด tenants ไม่สำเร็จต้องฟ้อง (ห้ามโชว์ "No tenants found." ปลอม)
import { LoadErrorBanner } from '@/components/ui/LoadErrorBanner'

interface TenantRow {
  id: string; name: string; slug: string; status: 'active'|'inactive'|'suspended'
}

export function AdminTenants() {
  const [tenants,setTenants] = useState<TenantRow[]>([])
  const [loading,setLoading] = useState(true)
  // R21d: โหลดล้มเหลว ≠ ไม่มี tenant
  const [loadError,setLoadError] = useState('')
  const [showForm,setShowForm] = useState(false)
  const [editingId,setEditingId] = useState<string|null>(null)
  const [formName,setFormName] = useState('')
  const [formSlug,setFormSlug] = useState('')
  const [formStatus,setFormStatus] = useState<'active'|'inactive'|'suspended'>('active')
  // C3/Q1 (audit D4): is_default = เจ้าของเดียว OrgHub → แท็บแบรนด์ (AdminBrands)
  const {isAdminScopePlatform,setActiveTenant,activeTenantId} = useAdminTenantContextStore()

  async function loadAll(): Promise<void> {
    try { setLoading(true); setLoadError(''); setTenants(await listTenantsStrict()) }
    catch(e: any){
      console.error('[AdminTenants]',e)
      // R158: อ่าน error จริงจาก RPC (ห้ามกลืนเงียบ) — แสดงบนหน้าเพื่อวินิจฉัย
      const msg = (typeof e === 'object' && e && 'message' in e) ? String(e.message) : String(e)
      setLoadError('โหลดรายการ tenants ไม่สำเร็จ: ' + msg)
    } finally{ setLoading(false) }
  }

  // โหลดรายการ tenant ตอน mount (เดิมขาด useEffect → loading ค้าง true → หน้าจอว่าง)
  useEffect(() => { void loadAll() }, [])

   
  async function handleSubmit(e: React.FormEvent<any>): Promise<void> {
    e.preventDefault()
    const n: string = formName || ''
    const s: string = formSlug || ''
    if (!n || !s) return
    try {
      if (editingId != null) {
        const r = await updateTenant(editingId, {name:n||undefined,slug:s||undefined,status:(formStatus==='active'?undefined:formStatus)})
        if(r.ok){ showToast('อัปเดต tenant แล้ว','success'); resetForm(); await loadAll() }
        else { showToast(String(r.error||'Update failed'),'error') }
      } else {
        const r = await createTenant(n, s)
        if(r.ok && r.tenant != null){
          // F-A1 follow-up (Owner 2026-11-30): platform owner stays on BMB —
          // do NOT auto-switch context to the new tenant. Admin switches manually.
          showToast('สร้าง '+String(r.tenant.name)+' แล้ว (ยังอยู่ที่ BMB — กด "เลือก" เพื่อสลับบริบท)','success')
          resetForm(); await loadAll()
        } else { showToast(String(r.error||'Create failed'),'error') }
      }
    } catch(e: any) { showToast((typeof e === 'object' && e && 'message' in e) ? String(e.message) : 'Failed','error') }
  }

  async function handleToggle(t: TenantRow): Promise<void> {
    const ns: 'active'|'inactive' = t.status==='active'?'inactive':'active'
    const r = await setTenantStatus(t.id, ns)
    if(r.ok){ showToast(ns,'success'); await loadAll() }
    else { showToast(String(r.error||'Status change failed'),'error') }
  }

  function startEdit(t: TenantRow): void { setEditingId(t.id); setFormName(t.name); setFormSlug(t.slug); setFormStatus(t.status); setShowForm(true) }
  function resetForm(): void { setShowForm(false); setEditingId(null); setFormName(''); setFormSlug(''); setFormStatus('active') }
   
  async function selectFor(id: string): Promise<void> { setActiveTenant(id); showToast('สลับบริบท tenant แล้ว','success') }
   

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-brand-text">จัดการผู้เช่า (Tenant)</h1>
        {isAdminScopePlatform ? (
          <button onClick={()=>setShowForm(true)} className="btn btn-primary">+ สร้าง Tenant</button>
        ) : (
          <span className="text-xs text-brand-muted px-3 py-1.5 rounded-lg bg-brand-surface border border-brand-border" data-testid="tenants-no-platform-hint">
            ต้องมีสิทธิ์ platform admin จึงจะสร้าง Tenant ได้
          </span>
        )}
      </div>
      {activeTenantId && <div className="mb-4 p-3 rounded-lg bg-brand-primary/5 border border-brand-primary/20 flex items-center justify-between gap-3"><div><span className="text-xs font-semibold text-brand-primary">บริบทที่ใช้งาน:</span>{' '}<span className="text-sm">{tenants.find(x=>x.id===activeTenantId)?.name || activeTenantId}</span></div>{activeTenantId !== DEFAULT_TENANT_ID && <button onClick={()=>{setActiveTenant(DEFAULT_TENANT_ID); showToast('กลับ về BMB แล้ว','success')}} className="btn btn-outline btn-sm shrink-0">กลับ về BMB</button>}</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {tenants.map(t=>(
          <div key={t.id} className={'card p-4 '+((t.id===activeTenantId?'border-2 border-brand-primary':''))}>
            <div className="flex items-start justify-between mb-2">
              <div><h3 className="font-bold">{t.name}</h3><p className="text-sm text-brand-muted">{t.slug}</p></div>
              <span className={'px-2 py-0.5 rounded-full text-xs '+(t.status==='active'?'bg-green-100 text-green-700':t.status==='inactive'?'bg-yellow-100 text-yellow-700':'bg-red-100 text-red-700')}>{t.status}</span>
            </div>
            <div className="flex gap-2 mt-3">
              <button onClick={()=>selectFor(t.id)} className="btn btn-outline btn-sm">เลือก</button>
              {isAdminScopePlatform && <><button onClick={()=>startEdit(t)} className="btn btn-outline btn-sm">แก้ไข</button><button onClick={()=>handleToggle(t)} className={'btn btn-sm '+(t.status==='active'?'btn-warning':'btn-success')}>{t.status==='active'?'ปิดใช้งาน':'เปิดใช้งาน'}</button></>}
            </div>
          </div>
        ))}
        {loadError&&!loading&&(
          <div className="col-span-full mb-3">
            <LoadErrorBanner message={loadError} onRetry={() => { void loadAll() }} testId="tenants-load-error" />
          </div>
        )}
        {tenants.length===0&&!loading&&!loadError&&<div className="col-span-full text-center py-16 text-brand-muted">ไม่พบ tenant</div>}
      </div>
      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={resetForm}>
          <div className="card max-w-md w-full" onClick={e=>e.stopPropagation()}>
            <h2 className="text-lg font-bold mb-4">{editingId?'แก้ไข Tenant':'Tenant ใหม่'}</h2>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div><label className="block text-sm font-medium mb-1">ชื่อ *</label><input type="text" value={formName} onChange={e=>setFormName(e.target.value)} className="input w-full" required /></div>
              <div><label className="block text-sm font-medium mb-1">Slug *</label><input type="text" value={formSlug} onChange={e=>setFormSlug(e.target.value)} className="input w-full" required /></div>
              {editingId!=null && <div><label className="block text-sm font-medium mb-1">สถานะ</label><select value={formStatus} onChange={e=>setFormStatus(e.target.value as 'active'|'inactive'|'suspended')} className="input w-full"><option value="active">ใช้งาน</option><option value="inactive">หยุดชั่วคราว</option><option value="suspended">ระงับ</option></select></div>}
              <div className="flex gap-2 justify-end pt-4"><button type="button" onClick={resetForm} className="btn btn-outline">ยกเลิก</button><button type="submit" className="btn btn-primary">{editingId?'อัปเดต':'สร้าง'}</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
