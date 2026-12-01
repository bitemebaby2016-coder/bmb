// ============================================
// Bite Me Baby — Tenant/Brand scoped reads helper (R166 Phase 7 / F-TEN1)
// ============================================
// เป้าหมาย (Owner 2026-12-01): "ทุก brand เห็นเมนูของตัวเองที่เพิ่มเอง"
//   - brand_id NULL  = เมนูร่วมทุก brand (legacy 46 รายการ — backward compatible)
//   - brand_id = <id> = เฉพาะ brand เจ้าของ
//
// PURE + generic: ใช้กับ Supabase query builder ได้ทั้ง client (resolvedBrandStore)
//   และ server (ส่ง brandId เข้ามา) — ห้าม fetch เอง
// ============================================

import { useBrandContextStore } from '@/store/resolvedBrandStore'

/** brand id ที่ resolve แล้ว (null = brand routing OFF / ยังไม่ resolve) */
export function resolveActiveBrandId(): string | null {
  return useBrandContextStore.getState().resolved?.brand_id ?? null
}

/** tenant id ที่ resolve แล้ว (null = ยังไม่ resolve) */
export function resolveActiveTenantId(): string | null {
  return useBrandContextStore.getState().resolved?.tenant_id ?? null
}

/**
 * Supabase `.or()` filter สำหรับ catalog ที่ brand-scoped:
 *   brand_id = <id> OR brand_id IS NULL (shared)
 * คืน null เมื่อไม่มี brandId (ไม่ต้อง filter = เห็นเท่าที่เดิม/RLS คุม)
 */
export function brandScopeOr(brandId: string | null | undefined): string | null {
  if (!brandId) return null
  return `brand_id.eq.${brandId},brand_id.is.null`
}

/** ใช้ brand scope กับ query builder แบบ generic (คงชนิด builder เดิม) */
export function scopeByBrand<T>(query: T, brandId: string | null | undefined): T {
  const or = brandScopeOr(brandId)
  if (!or) return query
  return (query as unknown as { or: (filter: string) => T }).or(or)
}