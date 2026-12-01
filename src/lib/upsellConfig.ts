// ============================================
// Bite Me Baby — R152/R166: Upsell / Cross-sell configuration (re-export)
// ============================================
// R166 (Owner 2026-12-01): pure core ย้ายไป `supabase/functions/_shared/upsellConfig.ts`
//   เป็นแหล่งเดียว (single-source) ใช้ได้ทั้ง client (Vite) และ server EF
//   (social-ai-worker / social-post-worker) — ปิดช่องว่าง "upsell_config มีแค่เว็บ"
//   ไฟล์นี้ re-export core เดิม + คง helper ระดับแอดมิน (collectAddonGroups) ที่ใช้
//   ชนิด Product/ProductAddon ฝั่ง @/types เท่านั้น
// pure = ไม่ fetch ตัวเอง · อ่านค่าไม่พัง = default (พฤติกรรมเดิม) · ออเดอร์เก่าไม่กระทบ
// ============================================

import type { Product, ProductAddon } from '@/types'

export * from '../../supabase/functions/_shared/upsellConfig.ts'

/** รวมแอดออนทั้งหมดในร้าน (สำหรับตัวเลือก allowlist cross-sell ในหน้าแอดมิน) */
export function collectAddonGroups(products: Product[]): Array<{ addon: ProductAddon; productId: string; productName: string }> {
  const out: Array<{ addon: ProductAddon; productId: string; productName: string }> = []
  for (const p of products || []) {
    const list = Array.isArray(p.addons) ? p.addons : []
    for (const a of list) {
      if (!a || !a.id) continue
      if ((a as unknown as Record<string, unknown>).is_active === false) continue
      out.push({ addon: a, productId: p.id, productName: p.name })
    }
  }
  return out
}