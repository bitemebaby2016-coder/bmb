// ============================================
// Bite Me Baby — R246: useAiAlbum (hook กลางของคลังภาพ AI)
// ============================================
// แทนตัวโหลดคลังภาพที่เคยฝังใน ImageStudioPanel (loadAiAlbum) และสำเนาใน ContentTab/FloatingAdTab
//   · โหลดหน้าแรกอัตโนมัติเมื่อ mount
//   · loadMore() = ต่อหน้า (offset) → ภาพเก่าเกิน 60/โฟลเดอร์ไม่หายจากสายตา
//   · reload() = เริ่มใหม่ (เรียกหลังเจน/ลบ/ย้ายเข้า _disabled)
//   · aliveRef กัน setState หลัง unmount (บทเรียน R215 AdminOrders)
// ============================================
import { useCallback, useEffect, useRef, useState } from 'react'
import { AI_ALBUM_PAGE_SIZE, listAiAlbumPage, type AiAlbumItem } from '@/lib/aiAlbum'

export interface UseAiAlbumResult {
  items: AiAlbumItem[]
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  /** โหลดใหม่ตั้งแต่ต้น (หน้าแรก) */
  reload: () => Promise<void>
  /** โหลดหน้าถัดไปต่อท้ายรายการ */
  loadMore: () => Promise<void>
}

export function useAiAlbum(): UseAiAlbumResult {
  const [items, setItems] = useState<AiAlbumItem[]>([])
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const aliveRef = useRef(true)
  const busyRef = useRef(false)
  // จำนวนรายการที่โหลดมาแล้ว (offset ถัดไป) — ref เพราะ state อัปเดตไม่พร้อมกัน
  const offsetRef = useRef(0)

  useEffect(() => {
    aliveRef.current = true
    return () => { aliveRef.current = false }
  }, [])

  const reload = useCallback(async () => {
    if (busyRef.current) return
    busyRef.current = true
    setLoading(true)
    try {
      const page = await listAiAlbumPage({ offset: 0, limit: AI_ALBUM_PAGE_SIZE, includeDisabled: true })
      if (!aliveRef.current) return
      offsetRef.current = page.items.length
      setItems(page.items)
      setHasMore(page.hasMore)
    } finally {
      busyRef.current = false
      if (aliveRef.current) setLoading(false)
    }
  }, [])

  const loadMore = useCallback(async () => {
    if (busyRef.current) return
    busyRef.current = true
    setLoadingMore(true)
    try {
      const page = await listAiAlbumPage({ offset: offsetRef.current, limit: AI_ALBUM_PAGE_SIZE, includeDisabled: true })
      if (!aliveRef.current) return
      offsetRef.current += page.items.length
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p.path))
        return [...prev, ...page.items.filter((p) => !seen.has(p.path))]
      })
      setHasMore(page.hasMore)
    } finally {
      busyRef.current = false
      if (aliveRef.current) setLoadingMore(false)
    }
  }, [])

  useEffect(() => { void reload() }, [reload])

  return { items, loading, loadingMore, hasMore, reload, loadMore }
}
