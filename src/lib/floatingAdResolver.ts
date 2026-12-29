// ============================================
// Bite Me Baby — Floating Ad resolver (single decision point)
// ============================================
// CANONICAL = config.items (FloatingAdTab). แหล่งอื่นเป็นเพียง "คลังวัตถุดิบ":
//   - promotions.is_banner / products.is_floating_ad / marketing_posts.is_floating_ad
//   → ใช้กดเพิ่มเข้า items ในแอดมินเท่านั้น ไม่แสดงผลโดยตรง
// resolver นี้เป็น pure function เดียวที่แปลง config + catalog → การ์ดที่จะแสดง
// ใช้ร่วมกันทั้ง HomePage (overlay) และ FloatingAdTab (preview) เพื่อไม่ให้เพี้ยนกัน
// ============================================

import type { FloatingAdConfig, FloatingAdSourceType, Product } from '@/types'
import type { PromotionRow } from './bmbAdminApi_promotions'
import type { MarketingPostRow } from './adminMarketing'

export interface FloatingAdCatalog {
  promotions: PromotionRow[]
  products: Product[]
  posts: MarketingPostRow[]
  /** ภาพเมนู AI (ai-generated/menu/) สำหรับการ์ด floating ประเภท menu */
  menu?: Array<{ id: string; name: string; url: string }>
  /** R143: ภาพ AI เจนทุกหมวด (ai-generated/<kind>/ + รูต) สำหรับการ์ดประเภท ai */
  ai?: Array<{ id: string; name: string; url: string }>
}

export interface ResolvedFloatingAd {
  /** id ที่ tokenize แล้ว (promo-/prod-/post-) — ใช้คงที่ dismissal key เดิม */
  id: string
  sourceType: FloatingAdSourceType
  title: string
  description?: string
  image?: string
  coupon?: string
  href: string
  mascot?: string
  /** R215: ขนาดมาสคอตประกอบบนรูป (% ความสูงช่องรูป) — undefined = 46% เดิม */
  mascotSizePct?: number
  /** R215: ตำแหน่งมาสคอต 0-3 — undefined = สลับตามลำดับโพสเดิม */
  mascotPos?: number
}

export interface ResolveFloatingAdArgs {
  config: FloatingAdConfig
  catalog: FloatingAdCatalog
  /** สกุลเงินไทย pvm ของวันนี้ (YYYY-MM-DD) สำหรับเช็คช่วงโปรโมชั่น */
  todayKey: string
  /** ชุดรูปที่อนุมัติแล้ว (content_approvals status=approved, content_type=banner) */
  approvedImages?: ReadonlySet<string>
  /**
   * R204 (Owner: อนุมัติแล้วแต่ Floating ไม่ขึ้น): ชุด approval_id ที่อนุมัติแล้ว —
   * gate หลักของการ์ดโปร ผูกกับ approval_id ของโปรโดยตรง ไม่พึ่งการเทียบ URL รูป
   * (รายการที่อนุมัติก่อน R203 ไม่เคยแนบ image_url เข้าคิว → เทียบรูปไม่ติดตลอดกาลทั้งที่อนุมัติแล้ว)
   * ถ้าไม่ส่งค่านี้ จะ fallback ไป gate ด้วย approvedImages แบบเดิม (backward compatible)
   */
  approvedApprovalIds?: ReadonlySet<string>
  /** id ที่ผู้ใช้ dismiss แล้ว (จะถูกกรองออก) */
  dismissed?: ReadonlySet<string>
}

function prefixOf(type: FloatingAdSourceType): string {
  return type === 'promotion'
    ? 'promo'
    : type === 'product'
      ? 'prod'
      : type === 'menu'
        ? 'menu'
        : type === 'ai'
          ? 'ai'
          : 'post'
}

/** R215: ลิงก์ปลายทางของการ์ดภาพ AI — รูปเมนู/สตูดิโอ → เมนู, ที่เหลือ (โปร/เทศกาล/รูต) → โปรโมชั่น */
function aiHref(idOrPath: string): string {
  const p = String(idOrPath || '')
  return p.includes('/menu/') || p.includes('/studio/') ? '/menu' : '/promotions'
}

/** R215 (Owner: โฟลตติ้งภาพเจนห้ามโชว์ชื่อไฟล์): ชื่อไฟล์ภาพ (wm-xxx.webp / gen-xxx.png)
 *  ที่แอดมินยังไม่ตั้งหัวข้อเอง ต้องไม่ถูกใช้เป็นหัวข้อการ์ดลูกค้า — คืน '' ให้การ์ดใช้หัวข้อเริ่มต้น
 *  (หัวข้อที่แอดมินตั้งเองจริง ๆ คงอยู่เหมือนเดิม) */
export function cleanAiAdTitle(rawTitle: string | undefined, fileName: string): string {
  const t = String(rawTitle ?? '').trim()
  if (!t) return ''
  if (t === String(fileName || '').trim()) return ''
  if (/\.(png|jpe?g|webp|avif|gif|svg)$/i.test(t) && !/\s/.test(t)) return ''
  return t
}

/** R215 (Owner: มาสคอตประกอบต้องพอดีกับภาพเจน) — pure: บีบขนาดมาสคอตเป็น % ความสูงช่องรูป (12–80)
 *  ค่าไม่ถูกต้อง/ไม่ระบุ = null → ใช้ขนาดเดิม 46% จาก CSS */
export function clampMascotSizePct(value: unknown): number | null {
  const n = Math.trunc(Number(value))
  if (!Number.isFinite(n)) return null
  return Math.min(80, Math.max(12, n))
}

/** R215 (Owner: กดลิงก์จากโฟลตติ้งภาพเจนต้องเห็นตามที่แสดง + ครบทุกใบ): pure — กรองภาพเจน
 *  หมวดที่การ์ดลอยลิงก์เข้าหน้าโปรโมชั่น (promo/festival/web + ไฟล์ชั้นรูต) — ไม่รวมเมนู/สตูดิโอ
 *  (อยู่ /menu) และไม่รวม _disabled · คงลำดับใหม่→เก่าของคลัง
 *  R246: เพิ่ม web (ภาพสำหรับเว็บ/การ์ดโฆษณาลอย) — ลิงก์ปลายทางของการ์ดคือ /promotions ต้องเห็นภาพนั้นจริง */
export function promoAiBannerFiles<T extends { path?: string }>(files: T[] | null | undefined): T[] {
  return (files || []).filter((f) => {
    const p = String(f?.path || '')
    if (!p || p.includes('_disabled')) return false
    if (p.startsWith('ai-generated/promo/') || p.startsWith('ai-generated/festival/')) return true
    if (p.startsWith('ai-generated/web/')) return true
    return /^ai-generated\/[^/]+\.(png|jpe?g|webp|avif|gif)$/i.test(p)
  })
}

function inDateRange(start?: string | null, end?: string | null, todayKey?: string): boolean {
  if (!todayKey) return true
  const s = String(start || '').slice(0, 10)
  const e = String(end || '').slice(0, 10)
  if (s && todayKey < s) return false
  if (e && todayKey > e) return false
  return true
}

/** pure — แปลง config.items + catalog เป็นการ์ดที่พร้อมแสดง (ตัด eligibility/override/dismiss/maxCount) */
export function resolveFloatingAdCards(args: ResolveFloatingAdArgs): ResolvedFloatingAd[] {
  const { config, catalog, todayKey, approvedImages, approvedApprovalIds, dismissed } = args

  if (!config.enabled) return []
  const items = config.items ?? []
  if (items.length === 0) return []

  const ordered = [...items]
    .filter((i) => i.enabled)
    .sort((a, b) => a.order - b.order)

  const out: ResolvedFloatingAd[] = []

  for (const item of ordered) {
    const id = `${prefixOf(item.type)}-${item.id}`

    if (item.type === 'promotion') {
      const p = catalog.promotions.find((r) => String(r.id) === String(item.id))
      if (!p) continue
      if (p.is_banner !== true || p.is_active === false) continue
      if (!inDateRange(p.start_date, p.end_date, todayKey)) continue
      // R204: gate ด้วย approval_id เป็นหลัก — approval ที่อนุมัติแล้วผ่านแม้รูปในคิวจะว่าง/ไม่ตรง URL
      // (fallback เดิมด้วย approvedImages ใช้เมื่อ caller ไม่ส่ง approvedApprovalIds)
      if (p.approval_id) {
        if (approvedApprovalIds) {
          if (!approvedApprovalIds.has(p.approval_id)) continue
        } else if (p.banner_image && approvedImages && !approvedImages.has(p.banner_image)) continue
      }
      out.push({
        id,
        sourceType: 'promotion',
        title: item.title ?? String(p.name || 'Promotion'),
        description: item.description ?? String(p.description || ''),
        image: item.image ?? p.banner_image ?? undefined,
        coupon: p.code ?? undefined,
        href: p.code ? `/menu?coupon=${encodeURIComponent(p.code)}` : '/menu',
        mascot: p.banner_mascot ?? undefined,
        mascotSizePct: item.mascotSizePct,
        mascotPos: item.mascotPos,
      })
      continue
    }

    if (item.type === 'product') {
      const p = catalog.products.find((r) => String(r.id) === String(item.id))
      if (!p) continue
      if (!p.is_floating_ad || !p.is_available || p.archived) continue
      out.push({
        id,
        sourceType: 'product',
        title: item.title ?? String(p.name || 'Menu'),
        description: item.description ?? String(p.description || ''),
        image: item.image ?? p.image_url ?? undefined,
        href: `/menu?product=${encodeURIComponent(String(p.id))}`,
        mascotSizePct: item.mascotSizePct,
        mascotPos: item.mascotPos,
      })
      continue
    }

    // menu — การ์ดภาพเมนู AI (ai-generated/menu/) ไม่มี eligibility นอกจากมีไฟล์จริง
    if (item.type === 'menu') {
      const m = (catalog.menu ?? []).find((r) => String(r.id) === String(item.id))
      if (!m) continue
      out.push({
        id,
        sourceType: 'menu',
        // R215: หัวข้อจากแอดมินเท่านั้น — ชื่อไฟล์เจนห้ามโชว์ (ใช้ 'เมนูแนะนำ')
        title: cleanAiAdTitle(item.title, m.name) || 'เมนูแนะนำ',
        description: item.description ?? '',
        image: item.image ?? m.url,
        href: '/menu',
        mascotSizePct: item.mascotSizePct,
        mascotPos: item.mascotPos,
      })
      continue
    }

    // R143 — การ์ดภาพ AI เจนทุกหมวด (ai-generated/<kind>/ + รูต) ไม่มี eligibility นอกจากมีไฟล์จริง
    if (item.type === 'ai') {
      const a = (catalog.ai ?? []).find((r) => String(r.id) === String(item.id))
      if (!a) continue
      out.push({
        id,
        sourceType: 'ai',
        // R215 (Owner): โฟลตติ้งภาพเจนห้ามโชว์ชื่อไฟล์ — ว่าง = การ์ดใช้หัวข้อเริ่มต้น
        title: cleanAiAdTitle(item.title, a.name),
        description: item.description ?? '',
        image: item.image ?? a.url,
        href: aiHref(String(item.id)),
        mascotSizePct: item.mascotSizePct,
        mascotPos: item.mascotPos,
      })
      continue
    }

    // post
    const p = catalog.posts.find((r) => String(r.id) === String(item.id))
    if (!p) continue
    if (!p.is_floating_ad || p.status !== 'published') continue
    out.push({
      id,
      sourceType: 'post',
      title: item.title ?? String(p.title || 'Post'),
      description: item.description ?? String(p.body || ''),
      image: item.image ?? (Array.isArray(p.image_urls) && p.image_urls.length > 0 ? p.image_urls[0] : undefined),
      href: '/promotions',
      mascotSizePct: item.mascotSizePct,
      mascotPos: item.mascotPos,
    })
  }

  const visible = dismissed && dismissed.size > 0 ? out.filter((c) => !dismissed.has(c.id)) : out
  return visible.slice(0, Math.max(1, config.maxCount))
}