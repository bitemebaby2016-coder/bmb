// ============================================
// Bite Me Baby — categoryDiversity (R179 · Owner 2026-12-06)
// ============================================
// "ห้ามให้สินค้าจากหมวดเดียวกันแสดงอยู่ติดกัน" — จัดลำดับรายการใหม่ให้
// สินค้าจากหมวดเดียวกันไม่ติดกัน (best-effort) เฉพาะการแสดงผล (pure display)
// ไม่กระทบ eligibility / การคัดเลือก / จำนวนรายการ
//
// อัลกอริทึม: round-robin แบบ greedy (เหมือน task-scheduler ย่นย่นเวลางาน)
//   - ทุกขั้นหยิบจาก "หมวดที่ยังเหลือมากที่สุด" โดยข้ามหมวดที่เพิ่งใส่ล่าสุด
//     ถ้ายังมีหมวดอื่นเหลืออยู่ → กระจายหมวดให้สลับกัน (ไม่ให้ติดกัน)
//   - ถ้าหมวดที่เหลือทั้งหมดเป็นหมวดเดียวกับตัวล่าสุด (เลี่ยงไม่ได้จริง ๆ)
//     = ต้องติดกัน → เอาออกมาตามลำดับเดิม (ทำได้เท่าที่ทำได้)
//   - รายการที่ไม่มี category (null/undefined/'') = ถือเป็นตัวแยกกัน ไม่ถูกจับว่า
//     "หมวดเดียวกัน" (ไม่ over-restrict เมนูที่ไม่ระบุหมวด)
//
// ใช้: เธียเตอร์ (FoodTheater picks / pickTheaterStage) + เซกชันเมนูแนะนำ
//     (resolvePopularItems) — ห้ามสินค้าหมวดเดียวกันขึ้นอยู่ติดกันบนหน้าแรก
// ============================================

/** ดึงค่าหมวดของรายการ — คืน string = หมวด · null/undefined/'' = ไม่มีหมวด */
export type CategoryOf<T> = (item: T, index: number) => string | null | undefined

/**
 * จัดลำดับใหม่ให้ไม่มีสินค้าจากหมวดเดียวกันติดกัน (best-effort)
 * - คงสมาชิกทุกตัวเดิม (ไม่ตัด/ไม่เพิ่ม/ไม่ซ้ำ) เปลี่ยนแค่ลำดับ
 * - ถ้าทำให้ไม่ติดกันไม่ได้จริง (เช่น หมวดเดียวหมด) → คงลำดับเดิม
 */
export function diversifyByCategory<T>(items: readonly T[], categoryOf: CategoryOf<T>): T[] {
  const n = items.length
  if (n <= 1) return items.slice()

  // จัดกลุ่มตามหมวด (คงลำดับการปรากฏครั้งแรกของหมวด) — รายการไร้หมวด = key เดียวต่อตัว
  const groups = new Map<string, T[]>()
  const order: string[] = []
  let hasRealCategory = false
  for (let i = 0; i < n; i++) {
    const raw = categoryOf(items[i], i)
    const hasCat = raw != null && raw !== ''
    if (hasCat) hasRealCategory = true
    const key = hasCat ? String(raw) : `__none_${i}__`
    let arr = groups.get(key)
    if (!arr) {
      arr = []
      groups.set(key, arr)
      order.push(key)
    }
    arr.push(items[i])
  }
  // ไม่มีหมวดจริงเลย หรือมีหมวดเดียว → ไม่มีอะไรให้กระจาย
  if (!hasRealCategory || groups.size <= 1) return items.slice()

  const result: T[] = []
  let lastKey: string | null = null
  let remaining = n
  while (remaining > 0) {
    // หมวดที่ยังเหลือมากที่สุด โดยข้ามหมวดล่าสุดถ้ามีหมวดอื่นเหลือ
    let bestKey: string | null = null
    let bestLen = -1
    for (const k of order) {
      const arr = groups.get(k)!
      if (arr.length === 0 || k === lastKey) continue
      if (arr.length > bestLen) {
        bestLen = arr.length
        bestKey = k
      }
    }
    if (bestKey === null) {
      // เหลือเฉพาะหมวดล่าสุด = เลี่ยงไม่ได้ ให้หยิบทีละตัวตามลำดับเดิม
      for (const k of order) {
        const arr = groups.get(k)!
        if (arr.length === 0) continue
        result.push(arr.shift()!)
        lastKey = k
        remaining--
        break
      }
      continue
    }
    result.push(groups.get(bestKey)!.shift()!)
    lastKey = bestKey
    remaining--
  }
  return result
}