// ============================================
// Bite Me Baby — Floating Ad Banners (overlay + presentational card)
// R80 (Owner 2026-11-20): โคลนข้อมูลตรงจากที่แอดมินเลือก (Exact Clone)
// - รับ promos มาจาก parent (HomePage) ที่ resolve ด้วย floatingAdResolver แล้ว
// - component นี้เป็น pure presentation + session dismissal เท่านั้น
//   (การเลือก/กรอง/จำกัดจำนวนทำที่ resolver ที่เดียว — ใช้ต้นทางเดียวกันกับ preview ด้วย)
// R142 (Owner 2026-11-29): แสดง "ทีละ 1 อัน" หมุนสลับการ์ดต่อผู้ใช้ (localStorage counter
//   keyed per user) ทุกครั้งที่ mount (โหลด/รีเฟรชหน้า /shop) + การ์ดแนวตั้งกลางจอ
//   ไม่เต็มจอ (เว้นขอบข้าง ~10%) · รูป object-fit:contain ไม่ครอป (ขนาดตามรูปจริง)
// ============================================

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { DEFAULT_SITE_COPY } from '@/lib/homePopular'
import { loadMascotOverrides, getOverrideUrl } from '@/lib/mascotService'
import { useAuthStore } from '@/store/authStore'
import { clampMascotSizePct } from '@/lib/floatingAdResolver'
import type { FloatingAdSourceType } from '@/types'

const DEFAULT_AD_NOTICE = DEFAULT_SITE_COPY.adNotice

// R142: คีย์เก็บตัวเลขหมุนการ์ดต่อ user (localStorage = คงอยู่ข้ามล็อกอิน/ปิดเบราว์เซอร์)
const ROTATION_KEY_BASE = 'bmb_floating_ad_rot'

/** R142 — คีย์ rotation แยกตาม user id (ถ้าไม่มี session = guest) */
export function rotationKey(userId?: string | null): string {
  return `${ROTATION_KEY_BASE}:${userId || 'guest'}`
}

/** R142 — อ่านค่าตัวเลขหมุนล่าสุด (กันค่าเสีย/ไม่เป็นตัวเลข) */
export function readRotationTick(key: string): number {
  try {
    const raw = localStorage.getItem(key)
    const n = raw ? parseInt(raw, 10) : 0
    return Number.isFinite(n) && n >= 0 ? n : 0
  } catch {
    return 0
  }
}

/** R142 — บันทึกค่าหมุน +1 กลับ localStorage (fail-safe ถ้า localStorage ถูกบล็อก) */
export function bumpRotationTick(key: string, next: number): void {
  try {
    localStorage.setItem(key, String(next))
  } catch {
    /* localStorage ถูกบล็อก = หมุนตามค่าที่อ่านได้ครั้งเดียวพอ */
  }
}

export interface FloatingBannerPromo {
  id: string
  title: string
  description?: string
  coupon?: string
  image?: string
  to?: string
  href?: string
  mascot?: string
  /** ประเภทแหล่งข้อมูล: promotion | post | product */
  sourceType?: FloatingAdSourceType
  /** R215: ขนาดมาสคอตประกอบบนรูป (% ของความสูงช่องรูป) — ไม่ระบุ = 46% เดิม */
  mascotSizePct?: number
  /** R215: ตำแหน่งมาสคอต 0=ขวาล่าง 1=ซ้ายล่าง 2=ขวาบน 3=ซ้ายบน — ไม่ระบุ = สลับตามลำดับโพส */
  mascotPos?: number
}

/** R58 (Owner 2026-11-02): เลือกภาพเจน "ด้านการตลาด/โปรโมชั่น (ไม่ใช่รูปเมนู)" จาก image_urls/URL เดียว
 *  - ต้องอยู่ใน ai-generated/ · ห้ามหมวด menu · ห้าม _disabled · เอาใบสุดท้ายที่ใช้ได้ (ใหม่สุดตอน insert) */
export function pickMarketingAiImage(images: unknown): string {
  const list = Array.isArray(images)
    ? images
    : typeof images === 'string' && images.trim()
      ? [images]
      : []
  const ok = list.filter((u): u is string =>
    typeof u === 'string' &&
    u.includes('/ai-generated/') &&
    !u.includes('/ai-generated/menu/') &&
    !u.includes('/_disabled/'),
  )
  return ok[ok.length - 1] || ''
}

/** R58: มาสคอตต่อโพส — สลับตามลำดับโพสไม่ให้ซ้ำกัน */
export const MASCOT_POSES = ['recommend', 'pointing', 'shopping', 'cooking'] as const

/** pure — รูปมาสคอตสำหรับลำดับโพสที่ pos */
export function mascotForPosition(pos: number): string {
  const i = Math.abs(Number.isFinite(pos) ? Math.trunc(pos) : 0) % MASCOT_POSES.length
  return getOverrideUrl(MASCOT_POSES[i]) || ''
}

/** pure — มุมของรูปที่วางมาสคอตต่อโพส */
export function mascotCornerForPosition(pos: number): number {
  return Math.abs(Number.isFinite(pos) ? Math.trunc(pos) : 0) % 4
}

function dismissKey(id: string): string {
  return 'bmb_banner_dismiss_' + id
}

function isDismissed(id: string): boolean {
  try {
    return sessionStorage.getItem(dismissKey(id)) === '1'
  } catch { return false }
}

/** pure — กรองเฉพาะการ์ดที่ถูก dismiss (state + sessionStorage) คงลำดับ input
 *  (การจำกัดจำนวน/ลำดับทำที่ resolver ตาม config.maxCount เท่านั้น) */
export function pickVisibleBannerPromos(
  promos: FloatingBannerPromo[],
  dismissed: ReadonlySet<string>,
): FloatingBannerPromo[] {
  return [...(promos || [])]
    .filter((p) => p.id && !dismissed.has(p.id) && !isDismissed(p.id))
}

/** R142 — pure: เลือกดัชนีการ์ดที่จะแสดงจากค่าหมุน (ทีละอัน) */
export function pickRotationIndex(tick: number, length: number): number {
  if (length <= 0) return -1
  const t = Number.isFinite(tick) && tick >= 0 ? Math.trunc(tick) : 0
  return t % length
}

const BADGE_LABELS: Record<FloatingAdSourceType, string> = {
  promotion: 'โปรโมชั่น',
  post: 'กิจกรรม',
  product: 'เมนูแนะนำ',
  menu: 'เมนูแนะนำ',
  // R215 (Owner): โฟลตติ้งภาพเจนไม่แสดงป้าย "ภาพ AI" — แสดงเฉพาะป้ายประเภทอื่น
  ai: '',
}
const BADGE_COLORS: Record<FloatingAdSourceType, string> = {
  promotion: 'bg-brand-primary text-white',
  product: 'bg-red-500 text-white',
  post: 'bg-amber-500 text-white',
  menu: 'bg-emerald-500 text-white',
  ai: 'bg-gray-500 text-white',
}

function sourceTypeOf(promo: FloatingBannerPromo): FloatingAdSourceType {
  if (promo.sourceType) return promo.sourceType
  return promo.id.startsWith('promo-')
    ? 'promotion'
    : promo.id.startsWith('prod-')
      ? 'product'
      : promo.id.startsWith('menu-')
        ? 'menu'
        : promo.id.startsWith('ai-')
          ? 'ai'
          : 'post'
}

export interface FloatingAdCardProps {
  promo: FloatingBannerPromo
  pos: number
  notice?: string
  /** รูปสำรองจากอัลบั้ม (ใช้เมื่อ promo.image ไม่มี) */
  albumImgs?: string[]
  /** ถ้าไม่ระบุ = โหมด preview (ไม่มีปุ่มปิด) */
  onClose?: () => void
}

/** การ์ดโฆษณาลอยแบบ presentational — ใช้ทั้ง overlay และ preview ให้หน้าตาเหมือนกัน */
export function FloatingAdCard({ promo, pos, notice, albumImgs, onClose }: FloatingAdCardProps) {
  const mediaSrc = promo.image || (albumImgs && albumImgs.length > 0 ? albumImgs[pos % albumImgs.length] : '')
  const sourceType = sourceTypeOf(promo)
  const badgeLabel = BADGE_LABELS[sourceType]
  const badgeColor = BADGE_COLORS[sourceType]
  const mascotSrc = mascotForPosition(pos)
  const promoMascot = promo.mascot || mascotSrc
  // R215: ตำแหน่ง/ขนาดมาสคอตจากแอดมินต่อการ์ด — ไม่ระบุ = สลับมุม/46% ตามเดิม
  const mascotCorner = promo.mascotPos != null ? Math.abs(Math.trunc(Number(promo.mascotPos)) || 0) % 4 : mascotCornerForPosition(pos)
  const mascotSizePct = clampMascotSizePct(promo.mascotSizePct)
  const noticeText = (notice ?? DEFAULT_AD_NOTICE).trim()

  return (
    <div className="flad-card" data-testid="floating-ad-banner">
      {badgeLabel && (
        <div className={`absolute top-2 left-2 z-10 text-xs px-2 py-0.5 rounded font-medium ${badgeColor}`} data-testid="floating-ad-badge">
          {badgeLabel}
        </div>
      )}

      <div className="flad-media">
        {mediaSrc ? (
          <>
            <img
              src={mediaSrc}
              alt=""
              loading="lazy"
              onError={(e) => {
                const el = e.currentTarget as HTMLImageElement
                if (!el.dataset.fbk) {
                  el.dataset.fbk = '1'
                  el.style.display = 'none'
                  el.parentElement?.classList.add('flad-media-fallback')
                  el.parentElement?.querySelector('.flad-mascot-composed')?.remove()
                }
              }}
            />
            {promoMascot && (promo.mascot || !mediaSrc.includes('/wm-')) && (
              <img
                src={promoMascot}
                alt=""
                loading="lazy"
                className={`flad-mascot-composed flad-mascot-pos-${mascotCorner}`}
                style={mascotSizePct != null ? { height: `${mascotSizePct}%` } : undefined}
                data-testid="floating-ad-mascot"
              />
            )}
          </>
        ) : (
          <div className="flad-media flad-media-fallback" aria-hidden="true">
            {promoMascot && (
              <img src={promoMascot} alt="" loading="lazy" className="flad-fallback-mascot" />
            )}
          </div>
        )}
      </div>

      <div className="flad-body">
        <div className="flad-title">{promo.title?.trim() || 'โปรโมชั่นพิเศษจาก Bite Me Baby'}</div>
        {promo.description?.trim() && <p className="flad-desc">{promo.description}</p>}

        <div className="flad-actions">
          {promo.coupon && (
            <span className="flad-coupon" data-testid="floating-ad-coupon">รหัสส่วนลด: {promo.coupon}</span>
          )}
          <Link to={promo.href || promo.to || '/promotions'} className="flad-cta">ดูดีลเลย →</Link>
        </div>

        {noticeText && (
          <p className="flad-notice" data-testid="floating-ad-notice">⚠️ {notice ?? DEFAULT_AD_NOTICE}</p>
        )}
      </div>

      {onClose && (
        <button
          type="button"
          className="flad-close"
          data-testid="floating-ad-close"
          aria-label={`ปิด ${promo.title}`}
          onClick={onClose}
        >
          ✕
        </button>
      )}
    </div>
  )
}

export function FloatingAdBanners({
  promos,
  notice,
}: {
  promos: FloatingBannerPromo[];
  notice?: string;
}) {
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set())
  const [mascotsLoaded, setMascotsLoaded] = useState(false)
  // R142: user id สำหรับ key counter หมุนการ์ด (guest ถ้าไม่มี session)
  const customerId = useAuthStore((s) => s.customer?.id ?? null)
  // R142: อ่านค่าหมุนครั้งเดียวตอน mount แล้วเลื่อน +1 (หมุนทุกครั้งที่โหลด/ล็อกอิน)
  const [rotationTick] = useState<number>(() => {
    const key = rotationKey(customerId)
    const t = readRotationTick(key)
    bumpRotationTick(key, t + 1)
    return t
  })

  // โหลด mascot overrides จาก Admin (bucket Bite_Mascot)
  useEffect(() => {
    let alive = true
    void loadMascotOverrides().then(() => {
      if (alive) setMascotsLoaded(true)
    })
    return () => { alive = false }
  }, [])

  // R58: fallback images จาก ai-generated album (promo/festival) — โหลดครั้งเดียว
  const [albumImgs, setAlbumImgs] = useState<string[]>([])
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const { supabase } = await import('@/lib/supabase')
        const found: Array<{ url: string; at: string }> = []
        for (const prefix of ['ai-generated/promo', 'ai-generated/festival']) {
          const { data, error } = await supabase.storage.from('bmb-images').list(prefix, { limit: 60 })
          if (error || !Array.isArray(data)) continue
          for (const f of data) {
            if (!f?.name || typeof f.name !== 'string') continue
            if (/\.(jpe?g|png|webp|avif)$/i.test(f.name)) {
              found.push({
                url: supabase.storage.from('bmb-images').getPublicUrl(`${prefix}/${f.name}`).data.publicUrl,
                at: String((f as { created_at?: string }).created_at || ''),
              })
            }
          }
        }
        if (alive && found.length > 0) {
          found.sort((a, b) => b.at.localeCompare(a.at))
          setAlbumImgs(found.map((f) => f.url))
        }
      } catch { /* zero-fake — ดึงไม่ได้ = การ์ดใช้ภาพตัวเอง/มาสคอตเดิม */ }
    })()
    return () => { alive = false }
  }, [])

  const visible = pickVisibleBannerPromos(promos, dismissedIds)
  // R142: เลือกการ์ดเดียวที่จะแสดงตามค่าหมุน (ทีละอัน)
  const showIndex = pickRotationIndex(rotationTick, visible.length)
  const shown = showIndex >= 0 ? visible[showIndex] : undefined
  const shownKey = shown?.id ?? ''

  function dismiss(id: string) {
    try { sessionStorage.setItem(dismissKey(id), '1') } catch { /* ignore */ }
    setDismissedIds((prev) => new Set(prev).add(id))
  }

  // D03/keyboard: Esc dismisses the currently shown banner
  useEffect(() => {
    if (!shownKey) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      dismiss(shownKey)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shownKey])

  // mascotsLoaded ใช้แค่บังคับ re-render หลังโหลด overrides (คงพฤติกรรมเดิม)
  void mascotsLoaded

  if (!shown) return null

  return (
    <div className="flad-overlay" role="dialog" aria-modal="true" aria-label="โปรโมชั่น" data-testid="floating-ad-banners">
      <div className="flad-backdrop" onClick={() => dismiss(shown.id)} />

      <div className="flad-stack">
        <FloatingAdCard
          key={shown.id}
          promo={shown}
          pos={showIndex}
          notice={notice}
          albumImgs={albumImgs}
          onClose={() => dismiss(shown.id)}
        />
      </div>
    </div>
  )
}