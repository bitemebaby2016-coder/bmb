// ============================================
// Bite Me Baby — R246: AI Album loader (แหล่งเดียวของคลังภาพ AI)
// ============================================
// เดิมมีตัวโหลดคลังภาพกระจาย 4 ชุด: ImageStudioPanel.loadAiAlbum (ใน panel),
// ContentTab (promoAlbum/bannerAlbum), FloatingAdTab (listAiAlbumFiles), AdminProducts (listAiAlbumFiles)
// → กฎไม่ตรงกัน (มี/ไม่มี _disabled, limit 60 ตายตัว ไม่มีโหลดเพิ่ม)
// R246: ที่เดียว — listAiAlbumPage() อ่านทุกโฟลเดอร์ ai-generated/<kind>/ (+ _disabled เมื่อขอ)
//   เรียงใหม่→เก่า รวมไฟล์ชั้นรูต (legacy) และรองรับ offset/limit (ปุ่ม "โหลดเพิ่ม")
// ============================================
import { supabase } from '@/lib/supabase'
import { AI_ALBUM_KINDS } from '@/lib/aiImageStudio'

export interface AiAlbumItem {
  name: string
  url: string
  path: string
  /** หมวดในคลัง (menu|studio|promo|festival|web) · 'legacy' = ไฟล์ชั้นรูตเดิม */
  kind: string
  disabled: boolean
  created_at?: string | null
}

export type AiAlbumTab = 'all' | 'disabled' | 'legacy' | 'menu' | 'studio' | 'promo' | 'festival' | 'web'

/** แท็บคลังภาพ (แหล่งเดียวของป้าย/ลำดับแท็บใน UI) */
export const AI_ALBUM_TABS: ReadonlyArray<{ key: AiAlbumTab; label: string }> = [
  { key: 'all', label: '🟢 ใช้งานได้' },
  { key: 'menu', label: '🍽️ เมนู' },
  { key: 'studio', label: '🍳 สตูดิโอ' },
  { key: 'promo', label: '📣 โปรโมต' },
  { key: 'festival', label: '🎉 เทศกาล' },
  { key: 'web', label: '🌐 เว็บ/โฆษณาลอย' },
  { key: 'disabled', label: '⚪ ปิดใช้งาน' },
  { key: 'legacy', label: '📁 รุ่นก่อน' },
]

export const AI_ALBUM_PAGE_SIZE = 60

/** กรองรายการตามแท็บที่เลือก (pure — UI ใช้ฟังก์ชันเดียวกัน ไม่มีสำเนา) */
export function filterAiAlbumByTab(items: AiAlbumItem[], tab: AiAlbumTab): AiAlbumItem[] {
  if (tab === 'all') return items.filter((a) => !a.disabled)
  if (tab === 'disabled') return items.filter((a) => a.disabled)
  if (tab === 'legacy') return items.filter((a) => a.kind === 'legacy')
  return items.filter((a) => a.kind === tab && !a.disabled)
}

export interface AiAlbumPage {
  items: AiAlbumItem[]
  hasMore: boolean
}

/**
 * อ่านคลังภาพ AI แบบแบ่งหน้า (offset/limit) — เรียงใหม่→เก่าข้ามทุกโฟลเดอร์
 * ภายในดึง "หัวรายการถึง offset+limit" ของแต่ละโฟลเดอร์แล้วจึง slice เป็นหน้า
 * (คลังเป็นไฟล์เก็บงานแอดมิน ไม่ใช่ตาราง DB — prefix read นี้พอเพียงและไม่ต้องมี index ฝั่ง storage)
 */
export async function listAiAlbumPage(opts: {
  offset?: number
  limit?: number
  includeDisabled?: boolean
} = {}): Promise<AiAlbumPage> {
  const offset = Math.max(0, opts.offset ?? 0)
  const limit = Math.max(1, opts.limit ?? AI_ALBUM_PAGE_SIZE)
  const includeDisabled = opts.includeDisabled ?? true
  const upto = offset + limit + 1
  try {
    const s = supabase.storage.from('bmb-images')
    const all: AiAlbumItem[] = []
    for (const kind of AI_ALBUM_KINDS) {
      const dirs: Array<[string, boolean]> = [[`ai-generated/${kind}`, false]]
      if (includeDisabled) dirs.push([`ai-generated/_disabled/${kind}`, true])
      for (const [dir, disabled] of dirs) {
        const { data, error } = await s.list(dir, { limit: upto, sortBy: { column: 'created_at', order: 'desc' } })
        if (error || !data) continue
        for (const f of data) {
          if (!f.name || f.name.startsWith('.')) continue
          all.push({
            name: f.name,
            path: `${dir}/${f.name}`,
            kind,
            disabled,
            url: s.getPublicUrl(`${dir}/${f.name}`).data.publicUrl,
            created_at: f.created_at,
          })
        }
      }
    }
    // ไฟล์ชั้นรูตจากรุ่นก่อน (id = null คือโฟลเดอร์ → ข้าม)
    const { data: root } = await s.list('ai-generated', { limit: upto, sortBy: { column: 'created_at', order: 'desc' } })
    for (const f of root || []) {
      if (!f.name || f.name.startsWith('.') || f.id == null) continue
      const p = `ai-generated/${f.name}`
      all.push({
        name: f.name,
        path: p,
        kind: 'legacy',
        disabled: false,
        url: s.getPublicUrl(p).data.publicUrl,
        created_at: f.created_at,
      })
    }
    all.sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())
    const items = all.slice(offset, offset + limit)
    return { items, hasMore: all.length > offset + limit }
  } catch {
    // list ไม่ได้ = ไม่มีภาพ (zero-fake — ไม่ fallback รูปอื่น)
    return { items: [], hasMore: false }
  }
}
