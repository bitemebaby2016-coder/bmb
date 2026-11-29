// ============================================
// Bite Me Baby — R145: useReferenceIngredients (shared hook)
// ============================================
// เมื่อมีรูปต้นแบบ (reference) และ enabled (studio/menu + refMode ≠ style) → สกัดวัตถุดิบ
// + ลักษณะอาหารบนจานอัตโนมัติจาก vision (ไม่ต้องกดปุ่ม) แล้วเติมลงช่องแก้ไขได้
// - แทน state/ฟังก์ชันซ้ำใน AdminMarketing + ContentTab (ตอบโจทย์ "หลีกเลี่ยงซ้ำซ้อน")
// - auto-trigger เมื่อ imageUrl เปลี่ยน (ไม่ใช่ทุก render) + debounce 400ms + guard busy
// - menuName เป็น grounding context อ่านจาก ref (เปลี่ยน menuName คนเดียวไม่รี-extract)
// - fail-closed: error → คงค่าเดิม + status error (ไม่ใส่ข้อความปลอมลง value)
// ============================================
import { useCallback, useEffect, useRef, useState } from 'react'
import { extractReferenceIngredients } from '@/lib/imageIngredients'

export type RefIngredientsStatus = 'idle' | 'loading' | 'ok' | 'error'

export interface UseReferenceIngredientsResult {
  ingredients: string
  setIngredients: (v: string) => void
  appearance: string
  setAppearance: (v: string) => void
  busy: boolean
  status: RefIngredientsStatus
  reason?: string
  reextract: () => void
}

const DEBOUNCE_MS = 400

export function useReferenceIngredients(opts: {
  imageUrl?: string
  menuName: string
  enabled: boolean
}): UseReferenceIngredientsResult {
  const { imageUrl, menuName, enabled } = opts

  const [ingredients, setIngredients] = useState('')
  const [appearance, setAppearance] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<RefIngredientsStatus>('idle')
  const [reason, setReason] = useState<string | undefined>(undefined)

  // เก็บ URL ล่าสุดที่สกัดแล้ว — กัน auto-fire ซ้ำต่อ imageUrl เดิม
  const lastRef = useRef<string | undefined>(undefined)
  // อ่าน menuName ล่าสุดตอน call จริง (กัน retrigger ตอน menuName เปลี่ยน + ค่าเก่า)
  const menuNameRef = useRef(menuName)
  menuNameRef.current = menuName
  // guard ไม่ให้ยิงซ้อนกัน (rate limit) + seq กันผลลัพธ์เก่าทับใหม่
  const busyRef = useRef(false)
  const seqRef = useRef(0)

  const run = useCallback(async (url: string) => {
    if (busyRef.current) return
    busyRef.current = true
    const seq = ++seqRef.current
    setBusy(true)
    setStatus('loading')
    setReason(undefined)
    try {
      const r = await extractReferenceIngredients({
        imageUrl: url,
        menuName: menuNameRef.current.trim() || 'เมนูแนะนำ',
      })
      if (seq !== seqRef.current) return // มี request ใหม่แล้ว — ทิ้งผลเก่า
      if (r.ok) {
        setIngredients(r.ingredients.join(', '))
        setAppearance(r.appearance)
        setStatus('ok')
      } else {
        // fail-closed: คงค่าเดิม/ว่าง + โชว์เหตุผล (ไม่ใส่ข้อความปลอมลง value)
        setStatus('error')
        setReason(r.reason || 'error')
      }
    } catch {
      if (seq === seqRef.current) {
        setStatus('error')
        setReason('invoke_failed')
      }
    } finally {
      if (seq === seqRef.current) setBusy(false)
      busyRef.current = false
    }
  }, [])

  // auto-trigger เมื่อ imageUrl เปลี่ยน (ไม่ใช่ทุก render) + debounce
  useEffect(() => {
    const url = (imageUrl || '').trim()
    if (!enabled || !url) return
    if (url === lastRef.current) return
    const t = window.setTimeout(() => {
      lastRef.current = url
      void run(url)
    }, DEBOUNCE_MS)
    return () => window.clearTimeout(t)
  }, [imageUrl, enabled, run])

  // สกัดใหม่ (retry) — ล้าง guard แล้วยิงใหม่ทันที
  const reextract = useCallback(() => {
    const url = (imageUrl || '').trim()
    if (!url || busyRef.current) return
    lastRef.current = url
    void run(url)
  }, [imageUrl, run])

  return { ingredients, setIngredients, appearance, setAppearance, busy, status, reason, reextract }
}