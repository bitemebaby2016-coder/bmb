// ============================================
// Bite Me Baby — Admin Brand Management (TEN-05)
// Platform/Tenant admin CRUD for brands table
// Owner decisions applied: TEN-D01 (tenant-owned catalog), TEN-D06 (brand vs ops split)
// ====================================================

import { useState, useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'
import { MASCOT_BUCKET } from '@/lib/mascotService'
import { showToast } from '@/components/ui/ToastContainer'
// R21d backlog: โหลดแบรนด์ไม่สำเร็จต้องฟ้อง (ห้ามโชว์ "No brands found." ปลอม)
import { LoadErrorBanner } from '@/components/ui/LoadErrorBanner'

interface BrandRow {
  id: string
  tenant_id: string
  name: string
  slug: string
  display_name: string
  tagline: string
  description: string
  logo_url_icon: string
  status: 'active' | 'inactive' | 'suspended'
  is_default: boolean
  is_published: boolean
  theme_tokens: any
  created_at: string
  updated_at: string
}

export function AdminBrands() {
  const [brands, setBrands] = useState<BrandRow[]>([])
  const [tenants, setTenants] = useState<{ id: string; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  // R21d: โหลดล้มเหลว ≠ ไม่มีแบรนด์
  const [loadError, setLoadError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formName, setFormName] = useState('')
  const [formDisplayName, setFormDisplayName] = useState('')
  const [formTagline, setFormTagline] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const [formLogoUrlIcon, setFormLogoUrlIcon] = useState('')
  const [formTenantId, setFormTenantId] = useState('tenant-bmb-001')
  const [formDataStatus, setFormDataStatus] = useState<'active' | 'inactive' | 'suspended'>('active')
  const [formDataIsDefault, setFormDataIsDefault] = useState(false)
  const [formDataIsPublished, setFormDataIsPublished] = useState(true)
  const [logoUploading, setLogoUploading] = useState(false)
  const logoRef = useRef<HTMLInputElement>(null)

  /** อัปโหลดไฟล์โลโก้เข้าซีเกต Supabase Storage แล้วใส่ลิงก์รูปโดยตรงให้อัตโนมัติ
      (กันแอดมินต้องมานั่งคัดลอก URL Dashboard ซึ่งไม่ใช่ลิงก์รูปภาพโดยตรง) */
  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { showToast('กรุณาเลือกไฟล์รูปภาพ', 'error'); return }
    setLogoUploading(true)
    setLogoError('')
    try {
      const ext = file.name.split('.').pop() ?? 'webp'
      const path = `brand-logos/${formTenantId}/logo-${Date.now()}.${ext}`
      const { error: upErr } = await supabase.storage.from(MASCOT_BUCKET).upload(path, file, {
        contentType: file.type,
        upsert: false,
      })
      if (upErr) throw upErr
      const { data: pub } = supabase.storage.from(MASCOT_BUCKET).getPublicUrl(path)
      setFormLogoUrlIcon(pub.publicUrl)
    } catch (err: any) {
      setLogoError('อัปโหลดภาพโลโก้ไม่สำเร็จ: ' + (err?.message ?? String(err)))
    } finally {
      setLogoUploading(false)
      e.target.value = ''
    }
  }
  const [logoError, setLogoError] = useState('')

  /** โลโก้ต้องเป็น URL รูปภาพจริง — กันบันทึก URL หน้า Supabase Dashboard ที่วางผิดช่อง */
  function isValidLogoUrl(url: string): boolean {
    if (!url || !url.trim()) return true // ว่าง = ใช้ค่าเริ่มต้นของระบบ (อนุญาต)
    let parsed: URL
    try { parsed = new URL(url.trim()) } catch { return false }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
    if (/supabase\.com\/dashboard/i.test(parsed.href)) return false
    return true
  }

  async function loadAll() {
    try {
      setLoading(true)
      setLoadError('')
      const tRes = await supabase.from('tenants').select('id, name').order('name')
      if (tRes.data) setTenants(tRes.data as any)
      const bRes = await supabase.from('brands').select('*').order('is_default', { ascending: false })
      if (bRes.error) {
        console.error('[AdminBrands] Error:', bRes.error)
        // R21d: เดิม return เงียบ ๆ → หน้าโชว์ "No brands found." ทั้งที่ query พัง
        setLoadError('โหลดแบรนด์ไม่สำเร็จ — ตรวจสอบการเชื่อมต่อแล้วกด "ลองใหม่"')
        return
      }
      setBrands(bRes.data as BrandRow[])
    } catch (err) {
      console.error('[AdminBrands] Load error:', err)
      setLoadError('โหลดแบรนด์ไม่สำเร็จ — ตรวจสอบการเชื่อมต่อแล้วกด "ลองใหม่"')
    }
    finally { setLoading(false) }
  }

  // R136: เดิมไม่มี effect เรียก loadAll → loading ค้าง true ตลอด
  // (หน้านี้ค้าง "กำลังโหลด..." กดปุ่ม/ฟอร์มไม่ตอบสนอง) → ต้องโหลดตอน mount
  useEffect(() => { void loadAll() }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!isValidLogoUrl(formLogoUrlIcon)) {
      setLogoError('Logo URL ต้องเป็นลิงก์รูปภาพจริง (ขึ้นต้น https://) — ห้ามใช้ URL หน้า Supabase Dashboard')
      return
    }
    setLogoError('')
    const brandData = {
      name: formName.trim(),
      slug: formName.trim().toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-'),
      display_name: formDisplayName || formName.trim(),
      tagline: formTagline.trim(),
      description: formDescription.trim(),
      logo_url_icon: formLogoUrlIcon.trim() || null,
      tenant_id: formTenantId,
      status: formDataStatus,
      is_default: formDataIsDefault,
      is_published: formDataIsPublished,
      theme_tokens: JSON.parse(JSON.stringify({
        primary_color: '#FF5E1E', secondary_color: '#FBBF24', accent_color: '#92400E',
        bg_base: '#FFF7ED', surface_color: '#FFFFFF', text_base: '#1C1917',
        font_display: 'Nunito', font_body: 'Quicksand'
      }))
    }
    try {
      if (editingId) {
        const { error } = await supabase.from('brands').update(brandData).eq('id', editingId)
        if (error) throw error
        showToast('อัปเดตแบรนด์แล้ว', 'success')
      } else {
        const id = `brand-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        const { error } = await supabase.from('brands').insert({ ...brandData, id })
        if (error) throw error
        showToast('สร้างแบรนด์แล้ว', 'success')
      }
      resetForm(); await loadAll()
    } catch (err: any) {
      console.error('[AdminBrands] Submit error:', err)
      showToast(err.message || 'บันทึกแบรนด์ไม่สำเร็จ', 'error')
    }
  }

  function resetForm() {
    setShowForm(false); setEditingId(null)
    setFormName(''); setFormDisplayName(''); setFormTagline(''); setFormDescription('')
    setFormLogoUrlIcon(''); setFormTenantId('tenant-bmb-001')
    setLogoError('')
    setFormDataStatus('active'); setFormDataIsDefault(false); setFormDataIsPublished(true)
  }

  function startEdit(b: BrandRow) {
    setEditingId(b.id); setFormName(b.name); setFormDisplayName(b.display_name)
    setFormTagline(b.tagline); setFormDescription(b.description)
    setFormLogoUrlIcon(b.logo_url_icon); setFormTenantId(b.tenant_id!)
    setFormDataStatus(b.status); setFormDataIsDefault(b.is_default); setFormDataIsPublished(b.is_published)
    setShowForm(true)
  }

  async function togglePublish(b: BrandRow) {
    const np = !b.is_published
    const { error } = await supabase.from('brands').update({ is_published: np }).eq('id', b.id)
    if (error) { showToast(`Failed to ${np ? 'เผยแพร่' : 'ยกเลิกเผยแพร่'}: ${error.message}`, 'error'); return }
    showToast(`แบรนด์ ${np ? 'เผยแพร่' : 'ยกเลิกเผยแพร่'} แล้ว`, 'success'); await loadAll()
  }

  async function updateStatus(b: BrandRow, s: 'active'|'inactive'|'suspended') {
    const { error } = await supabase.from('brands').update({ status: s }).eq('id', b.id)
    if (error) { showToast(`Update failed: ${error.message}`, 'error'); return }
    showToast(`สถานะแบรนด์: ${s}`, 'success'); await loadAll()
  }

  if (loading) return <div className="p-6">กำลังโหลด...</div>

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div><h1 className="text-xl font-bold text-brand-accent">จัดการแบรนด์</h1><p className="text-sm text-brand-muted">จัดการการนำเสนอแบรนด์ การเผยแพร่ และสถานะ</p></div>
        <button onClick={() => { resetForm(); setShowForm(true) }} className="btn btn-primary">+ แบรนด์ใหม่</button>
      </div>
      <div className="space-y-4">
        {brands.map(b => (
          <div key={b.id} className="card"><div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg">{b.display_name}</span>
                <span className={`px-2 py-0.5 rounded-full text-xs ${b.status==='active'?'bg-green-100 text-green-800':b.status==='suspended'?'bg-red-100 text-red-800':'bg-gray-100'}`}>{b.status}</span>
                {b.is_published ? <span className="px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-800">เผยแพร่แล้ว</span> : <span className="px-2 py-0.5 rounded-full text-xs bg-yellow-100 text-yellow-800">ยังไม่เผยแพร่</span>}
                {b.is_default && <span className="px-2 py-0.5 rounded-full text-xs bg-purple-100 text-purple-800">ค่าเริ่มต้น</span>}
              </div>
              <p className="text-sm text-brand-muted mt-1"><strong>Tenant:</strong> {b.tenant_id} · <strong>Slug:</strong> {b.slug}</p>
              {b.tagline && <p className="text-sm text-brand-muted italic mt-1">{b.tagline}</p>}
            </div>
            <div className="flex gap-2">
              <button onClick={() => startEdit(b)} className="btn btn-outline">แก้ไข</button>
              <button onClick={() => togglePublish(b)} className="btn btn-outline">เผยแพร่</button>
              <select value={b.status} onChange={e => updateStatus(b, e.target.value as any)} className="input text-sm" style={{width:'auto'}}>
                <option value="active">ใช้งาน</option><option value="inactive">หยุดชั่วคราว</option><option value="suspended">ระงับ</option>
              </select>
            </div>
          </div></div>
        ))}
        {loadError && (
          <div className="mb-4">
            <LoadErrorBanner message={loadError} onRetry={() => { void loadAll() }} testId="brands-load-error" />
          </div>
        )}
        {!loadError && brands.length === 0 && <div className="text-center py-16 text-brand-muted">ไม่พบแบรนด์</div>}
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={resetForm}>
          <div className="card max-w-xl w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h2 className="text-lg font-bold mb-4">{editingId ? 'แก้ไขแบรนด์' : 'แบรนด์ใหม่'}</h2>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div><label className="block text-sm font-medium mb-1">ชื่อ *</label><input type="text" value={formName} onChange={e=>setFormName(e.target.value)} className="input w-full" required /></div>
              <div><label className="block text-sm font-medium mb-1">ชื่อแสดง</label><input type="text" value={formDisplayName} onChange={e=>setFormDisplayName(e.target.value)} className="input w-full" /></div>
              <div><label className="block text-sm font-medium mb-1">สโลแกน</label><input type="text" value={formTagline} onChange={e=>setFormTagline(e.target.value)} className="input w-full" /></div>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <label className="block text-sm font-medium mb-1 shrink-0">Logo URL Icon</label>
                  <button
                    type="button"
                    onClick={() => { setFormLogoUrlIcon(''); setLogoError('') }}
                    disabled={!formLogoUrlIcon}
                    className="btn btn-outline btn-xs shrink-0"
                  >
                    ล้างโลโก้
                  </button>
                </div>
                <input
                  type="url"
                  value={formLogoUrlIcon}
                  onChange={(e) => { setFormLogoUrlIcon(e.target.value); setLogoError('') }}
                  className="input w-full"
                  placeholder="https://cdn.example.com/logo.png"
                />
                <button
                  type="button"
                  onClick={() => logoRef.current?.click()}
                  disabled={logoUploading}
                  className="btn btn-outline btn-sm mt-2 w-full"
                >
                  {logoUploading ? 'กำลังอัปโหลด…' : '📤 อัปโหลดรูปโลโก้จากเครื่อง'}
                </button>
                <input
                  ref={logoRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleLogoUpload}
                />
                {logoError && <p className="text-xs text-red-600">{logoError}</p>}
                {formLogoUrlIcon.trim() && (
                  <img
                    src={formLogoUrlIcon}
                    alt="ตัวอย่างโลโก้"
                    className="w-24 h-24 object-cover rounded-lg border border-brand-border"
                    onError={(e) => { (e.target as HTMLImageElement).src = ''; setLogoError('ไม่สามารถโหลดภาพจากลิงก์นี้ได้ — ตรวจสอบว่าเป็นลิงก์รูปภาพโดยตรง') }}
                  />
                )}
              </div>
              <div><label className="block text-sm font-medium mb-1">Tenant *</label>
                <select value={formTenantId} onChange={e=>setFormTenantId(e.target.value)} className="input w-full">
                  {tenants.map(t=><option key={t.id} value={t.id}>{t.name} ({t.id})</option>)}
                </select>
              </div>
              <div className="flex gap-4"><label><input type="checkbox" checked={formDataIsDefault} onChange={e=>setFormDataIsDefault(e.target.checked)}/> แบรนด์ค่าเริ่มต้น</label><label><input type="checkbox" checked={formDataIsPublished} onChange={e=>setFormDataIsPublished(e.target.checked)}/> เผยแพร่</label></div>
              <div className="flex gap-2 justify-end pt-4">
                <button type="button" onClick={resetForm} className="btn btn-outline">ยกเลิก</button>
                <button type="submit" className="btn btn-primary">{editingId ? 'อัปเดต' : 'สร้าง'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}