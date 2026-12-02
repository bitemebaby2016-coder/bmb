// ============================================
// Bite Me Baby — Name Normalization (R173)
// ============================================
// Single source of truth for matching menu names across data sources
// (products, admin_portfolio_items, menu_schedule, uploads from other buckets).
//
// Problem: names come from many upload sources and don't match after copy/paste
//   "ยำเนื้อย่าง"  vs  "ยำเนื้อ ย่าง"  vs  "ยำเนื้อย่าง " (trailing/zero-width)
// These helpers produce a stable key so the theater / schedule can match
// a product even when product_id references are missing or stale.
//
// Pure functions only — no side effects, no DB, no hardcoded menu names.
// ============================================

/** Zero-width / format characters that commonly sneak in via copy-paste. */
const ZERO_WIDTH = /[\u200B-\u200D\uFEFF\u2060\u00AD]/g

/** Punctuation that is safe to drop when building a match key (keeps Thai/Latin/digits). */
const MATCH_STRIP = /[.,/\\|_–—:;!?'"()[\]{}ฯ-]/g

/**
 * Standard normalization — keeps single spaces, lowercases Latin, strips zero-width.
 * Use for display / dedupe / storage keys where spaces matter.
 */
export function normalizeName(input: string | null | undefined): string {
  if (!input) return ''
  let s = input.normalize('NFC')
  s = s.replace(ZERO_WIDTH, '')
  s = s.trim()
  s = s.replace(/\s+/g, ' ')
  s = s.toLowerCase()
  return s
}

/**
 * Aggressive match key — removes ALL whitespace + punctuation + zero-width, lowercases.
 * Use ONLY for identity matching (never for display). Two names that differ only by
 * spacing/punctuation/case will share the same key:
 *   "ยำเนื้อย่าง"  →  "ยำเนื้อย่าง"
 *   "ยำเนื้อ ย่าง" →  "ยำเนื้อย่าง"
 */
export function nameMatchKey(input: string | null | undefined): string {
  if (!input) return ''
  let s = input.normalize('NFC')
  s = s.replace(ZERO_WIDTH, '')
  s = s.toLowerCase()
  s = s.replace(MATCH_STRIP, '')
  s = s.replace(/\s+/g, '')
  return s
}

/**
 * Build a lookup index from a list of products: matchKey → product.
 * First product wins on collision (deterministic). Used as the name-fallback
 * tier when a theater item's product_id is null / stale.
 */
export function buildNameIndex<T extends { id: string; name: string }>(
  items: readonly T[],
): Map<string, T> {
  const map = new Map<string, T>()
  for (const it of items) {
    const key = nameMatchKey(it.name)
    if (key && !map.has(key)) map.set(key, it)
  }
  return map
}

/** Resolve a product by match key from a prebuilt index. */
export function findByMatchKey<T>(index: Map<string, T>, name: string | null | undefined): T | undefined {
  const key = nameMatchKey(name)
  return key ? index.get(key) : undefined
}