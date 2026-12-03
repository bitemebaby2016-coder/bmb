import { useCallback, useEffect, useState } from 'react'
import { showToast } from '@/components/ui/ToastContainer'
import { listRegistryAssets, type RegistryAssetRow } from '@/lib/bmbAdminApi_media'
import { listContentPillars, updateMediaAiMetadata, type ContentPillarRow } from '@/lib/bmbAdminApi_marketingFoundation'

const ASSET_TYPES = ['food', 'video', 'review', 'brand', 'product', 'behind', 'promotion', 'other']
const RIGHTS = ['reference_only', 'licensed', 'original', 'ai_generated', 'unknown']
const USAGE = ['available', 'used', 'archived', 'blocked']

export function MediaAiMetadataPanel() {
  const [assets, setAssets] = useState<RegistryAssetRow[]>([])
  const [pillars, setPillars] = useState<ContentPillarRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [a, p] = await Promise.all([listRegistryAssets(), listContentPillars()])
      setAssets(a)
      setPillars(p)
    } catch (e) {
      showToast('โหลด metadata ไม่สำเร็จ: ' + String((e as Error)?.message || e).slice(0, 120), 'error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function save(id: string, patch: Record<string, unknown>) {
    setBusyId(id)
    try {
      await updateMediaAiMetadata(id, patch)
      showToast('บันทึก metadata แล้ว', 'success')
      await load()
    } catch (e) {
      showToast('บันทึกไม่สำเร็จ: ' + String((e as Error)?.message || e).slice(0, 160), 'error')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <div className="card p-4 text-sm text-brand-muted">กำลังโหลด metadata…</div>
  if (assets.length === 0) return null

  return (
    <div className="card p-4 mb-6">
      <h2 className="text-lg font-bold text-brand-accent mb-2">🧠 Metadata สำหรับ AI</h2>
      <p className="text-xs text-brand-muted mb-3">กำหนด Content Pillar, ประเภทสื่อ, สิทธิ์ และสถานะการใช้งาน</p>
      <div className="space-y-3">
        {assets.map((a) => (
          <div key={a.id} className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end border-b border-black/5 pb-3 last:border-0">
            <div className="md:col-span-2 min-w-0">
              <div className="text-sm font-medium truncate">{a.alt || a.asset_key || a.id}</div>
              <div className="text-xs text-brand-muted truncate">{a.url}</div>
            </div>
            <select
              className="select select-bordered select-sm"
              defaultValue={a.content_pillar_id || ''}
              disabled={busyId === a.id}
              onChange={(e) => void save(a.id, { content_pillar_id: e.target.value || null })}
              data-testid={`media-pillar-${a.id}`}
            >
              <option value="">ไม่ระบุ</option>
              {pillars.map((p) => <option key={p.id} value={p.id}>{p.name_th}</option>)}
            </select>
            <select
              className="select select-bordered select-sm"
              defaultValue={a.asset_type || ''}
              disabled={busyId === a.id}
              onChange={(e) => void save(a.id, { asset_type: e.target.value || null })}
              data-testid={`media-type-${a.id}`}
            >
              <option value="">ไม่ระบุ</option>
              {ASSET_TYPES.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
            <select
              className="select select-bordered select-sm"
              defaultValue={a.rights_status || 'unknown'}
              disabled={busyId === a.id}
              onChange={(e) => void save(a.id, { rights_status: e.target.value })}
              data-testid={`media-rights-${a.id}`}
            >
              {RIGHTS.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
            <select
              className="select select-bordered select-sm"
              defaultValue={a.usage_status || 'available'}
              disabled={busyId === a.id}
              onChange={(e) => void save(a.id, { usage_status: e.target.value })}
              data-testid={`media-usage-${a.id}`}
            >
              {USAGE.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
        ))}
      </div>
    </div>
  )
}