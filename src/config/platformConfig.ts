// ============================================
// Bite Me Baby — Multi-Tenant Global Configuration Engine
// ============================================
// Every layout value, distance, quota, cutoff, and theme is driven by this
// config engine so the platform supports White-Label tenants.
// Pure data + a reactive Zustand store. Components select slices with the
// `usePlatformConfig()` hook; pure functions receive a `PlatformConfig` slice
// as arguments (never import this file into pure logic).

import { create } from 'zustand'
import { ORDER_POLICY_DEFAULTS } from '@/lib/orderPolicy'
import { KITCHEN_LAT, KITCHEN_LNG } from '@/config/kitchenLocation'

// ---------------------------------------------------------------------------
// Config shape (strictly typed)
// ---------------------------------------------------------------------------

export type OrderMode = 'SAME_DAY' | 'PRE_ORDER'

/** Hero stage content (Food Theater) — admin-editable, no hardcoding in components. */
export interface HeroConfig {
  /** Small label above the headline (e.g. "🍽️ Bite Food Theater") */
  kicker: string
  /** Main hero headline */
  headline: string
  /** Sub text under the hero (mascot bubble) */
  subheadline: string
  /** Call-to-action button label */
  ctaLabel: string
  /** Single big hero banner image URL (empty = no banner, zero-fake) */
  heroImageUrl: string
}

/** Centralized hero defaults (single source — components must not hardcode these). */
export const DEFAULT_HERO_CONFIG: HeroConfig = {
  kicker: '🍽️ Bite Food Theater',
  headline: 'Bite เลือกเมนูมาให้แล้ววันนี้',
  subheadline: 'เลื่อนดูเมนูที่ Bite คัดสรรมาให้ · กดเพิ่มได้เลย',
  ctaLabel: 'ดูเมนูทั้งหมด',
  heroImageUrl: '',
}

/** Pure parse: raw business_settings.hero_config → HeroConfig (missing/blank = default). */
export function parseHeroConfig(value: unknown): HeroConfig {
  let raw: unknown = value
  if (typeof value === 'string') {
    try { raw = JSON.parse(value) } catch { raw = null }
  }
  const v = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>
  const str = (key: keyof HeroConfig): string => {
    const candidate = v[key]
    return typeof candidate === 'string' && candidate.trim() !== '' ? candidate : DEFAULT_HERO_CONFIG[key]
  }
  return {
    kicker: str('kicker'),
    headline: str('headline'),
    subheadline: str('subheadline'),
    ctaLabel: str('ctaLabel'),
    heroImageUrl: str('heroImageUrl'),
  }
}

export interface DeliveryConfig {
  /** Canonical: delivery_policy.bite_drive_radius_km + branch override branches.service_radius_km (hydrated — FC-3)
   *  R208: รัศมีไรเดอร์ร้าน (Bite Drive) — เกินค่านี้ร้านเรียกไรเดอร์นอกให้ (Tier 2) */
  biteDriveMaxDistanceKm: number
  /** Canonical: delivery_policy.max_service_km (hydrated — R208 migration 257)
   *  เพดานพื้นที่ให้บริการจัดส่งสูงสุด — เกินค่านี้สั่งแบบจัดส่งไม่ได้ ต้องรับที่ร้านเท่านั้น */
  maxServiceKm: number
  /** Canonical: delivery_policy.bite_drive_enabled — server gate (ERR_BITE_DRIVE_DISABLED, FC-5) */
  biteDriveEnabled: boolean
  /** Display default; ค่าจริง = delivery_zones ผ่าน fetchServerDeliveryFee (DistanceChecker ดึงตอนมีพิกัด) */
  biteDriveFlatFee: number
  /** Canonical: delivery_policy.tier2_markup_pct (hydrated — migration 114)
   *  R208: เลิกใช้ — ราคา Tier 2 = ราคาโซนที่แอดมินตั้งเป๊ะ ๆ ไม่มีบวก % เพิ่ม (คง field ไว้เพื่อ compat, ค่าเริ่มต้น 0) */
  tier2MarkupPct: number
  /** Canonical: delivery_policy.free_shipping_threshold (hydrated — migration 114)
   *  R222: เกณฑ์ส่งฟรีชั้นกว้าง (฿) — คู่กับระยะชั้นกว้างด้านล่าง/รัศมีไรเดอร์ร้าน */
  freeShippingThreshold: number
  /** R222 (Owner 2026-12-23): เกณฑ์ส่งฟรีชั้นแคบ (฿) — null = ไม่เปิดชั้นแคบ (พฤติกรรมเก่าเป๊ะ)
   *  Canonical: delivery_policy.free_shipping_threshold_narrow */
  freeShippingThresholdNarrow: number | null
  /** R222: ระยะสูงสุดส่งฟรีชั้นแคบ (กม.) — ต้องมีคู่กับเกณฑ์ชั้นแคบ
   *  Canonical: delivery_policy.free_shipping_radius_km_narrow */
  freeShippingRadiusKmNarrow: number | null
  /** R222: ระยะสูงสุดส่งฟรีชั้นกว้าง (กม.) — null = ใช้รัศมีไรเดอร์ร้าน
   *  Canonical: delivery_policy.free_shipping_radius_km_wide (เซิร์ฟเวอร์ clamp ไม่เกินรัศมีร้าน) */
  freeShippingRadiusKmWide: number | null
  /** ZERO-FAKE gate: server ยังไม่มีกฎ free-shipping ใน compute_delivery_fee —
   *  ห้ามสัญญา "ส่งฟรี" บน UI จนกว่าจะเปิดค่านี้ (delivery_policy.free_shipping_enforced)
   *  พร้อมกับนำกฎไปบังคับใช้ฝั่ง server จริง (ดูรายงาน closure 2026-10-18) */
  freeShippingEnforced: boolean
  /** Canonical: order_policy.cutoff_hours — enforce_pre_order_window/cancel อ่านอันเดียวกัน (FC-4) */
  cutoffHours: number
  /** Canonical: order_policy.daily_quota (hydrated — display/monitor) */
  dailyQuota: number
  /** R251 (Owner 2026-12-31): รัศมียอมรับผลค้นหาชื่อสถานที่ (กม.) — ครอบจันทบุรี/อย่างต่ำ 30 กม. รอบร้าน
   *  Canonical: delivery_policy.geocode_accept_km (ไม่ตั้ง = 60) · ใช้ทั้งเว็บและ worker
   *  ผลค้นหาที่อยู่นอกเขตร้าน = ไม่ใช้ (กันพิกัดข้ามจังหวัด → ระยะ/ค่าส่งมั่ว 200–600 กม.) */
  geocodeAcceptKm: number
  /** UX timing (ไม่ใช่ค่าขาย/ส่ง/brand) */
  debounceMs: number
}

export interface GlassTheme {
  /** CSS values จาก brands.theme_tokens.glass (hydrated — migration 114) */
  glassBg: string
  glassBlur: string
  glassBorder: string
  glassText: string
  depthShadow: string
}

export interface PlatformConfig {
  /** Tenant ID — resolved dynamically from brand context (TEN-06). Fallback on bootstrapping. */
  tenantId: string
  brandName: string
  /** Brand logo icon URL (brands.logo_url_icon) — hydrated at boot; fallback = bundled asset. */
  brandLogoUrl: string
  /** Hero stage content (Food Theater) — hydrated from business_settings.hero_config. */
  hero: HeroConfig
  /** R251: พิกัดร้าน (แหล่งเดียว) — hydrated from business_settings.kitchen_location
   *  ใช้คิดระยะ/ค่าส่ง/ตรวจขอบเขตค้นหาทุกจุด · fallback = src/config/kitchenLocation.ts */
  kitchen: { latitude: number; longitude: number }
  currency: string
  delivery: DeliveryConfig
  theme: GlassTheme
}

// ---------------------------------------------------------------------------
// Defaults (single-tenant fallback for bootstrapping before brand context resolves)
// TEN-06: tenantId is dynamically extracted from resolvedBrandStore at runtime.
// ---------------------------------------------------------------------------

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  tenantId: 'tenant-bmb-001', // Only used as bootstrapping fallback
  brandName: 'Bite Me Baby',
  brandLogoUrl: '/Head Logo.webp', // Bundled fallback — overridden by brands.logo_url_icon at boot
  hero: { ...DEFAULT_HERO_CONFIG }, // Overridden by business_settings.hero_config at boot
  kitchen: { latitude: KITCHEN_LAT, longitude: KITCHEN_LNG }, // Overridden by business_settings.kitchen_location at boot
  currency: 'THB',
  delivery: {
    // R208 fallback ก่อน hydrate = ค่าสเปกมาตรฐาน (แอดมินแก้ได้ที่ศูนย์ขนส่ง — ค่าจริงมาจาก delivery_policy)
    biteDriveMaxDistanceKm: 3.5,
    maxServiceKm: 10,
    biteDriveEnabled: true,
    biteDriveFlatFee: 25,
    tier2MarkupPct: 0,
    freeShippingThreshold: 300,
    // R222: ไม่เปิดชั้นแคบเป็นค่าเริ่มต้น (null = พฤติกรรมเก่า) — แอดมินเปิดที่ศูนย์ขนส่ง
    freeShippingThresholdNarrow: null,
    freeShippingRadiusKmNarrow: null,
    freeShippingRadiusKmWide: null,
    freeShippingEnforced: false,
    // D14 FIX (2026-10-26): default คัดลอกมาจาก canonical order_policy โดยตรง —
    // เดิมไฟล์นี้ hardcode 120 ขณะ server/OrderPolicyPanel ใช้ 100 ทำให้หน้าที่ยังไม่ hydrate
    // โชว์คนละค่ากับที่ server บังคับ (ค่าจริง runtime ยังคงมาจาก business_settings.order_policy
    // ผ่าน platformConfigBootstrap — บรรทัดนี้เป็นแค่ fallback ก่อน boot)
    cutoffHours: ORDER_POLICY_DEFAULTS.cutoff_hours,
    dailyQuota: ORDER_POLICY_DEFAULTS.daily_quota,
    // R251: รัศมียอมรับผลค้นหาชื่อสถานที่ (กม.) — fallback ก่อน hydrate (ครอบจันทบุรี)
    geocodeAcceptKm: 60,
    debounceMs: 500,
  },
  theme: {
    glassBg: 'rgba(255,255,255,0.7)',
    glassBlur: '12px',
    glassBorder: 'rgba(255,255,255,0.2)',
    glassText: '#1f2937',
    depthShadow: 'drop-shadow(0 15px 12px rgba(0,0,0,0.18))',
  },
}


/** Get dynamic tenantId from resolved brand context (TEN-06). */
function getDynamicTenantId(): string {
  return DEFAULT_PLATFORM_CONFIG.tenantId // Dynamically set via BrandProvider at runtime
}

export function getPlatformConfig(tenantId?: string, overrides: Partial<PlatformConfig> = {}): PlatformConfig {
  const effectiveTenant = tenantId || getDynamicTenantId()
  const base = { ...DEFAULT_PLATFORM_CONFIG, tenantId: effectiveTenant }
  return {
    ...base,
    ...overrides,
    delivery: { ...base.delivery, ...overrides.delivery },
    theme: { ...base.theme, ...overrides.theme },
  }
}

interface PlatformConfigStore {
  config: PlatformConfig
  setTenant: (tenantId?: string, overrides?: Partial<PlatformConfig>) => void
  setDeliveryOverrides: (overrides: Partial<DeliveryConfig>) => void
}

export const usePlatformConfigStore = create<PlatformConfigStore>((set) => ({
  config: DEFAULT_PLATFORM_CONFIG,
  setTenant: (tenantId?, overrides = {}) => set({ config: getPlatformConfig(tenantId, overrides) }),
  setDeliveryOverrides: (overrides) => set((state) => ({ config: { ...state.config, delivery: { ...state.config.delivery, ...overrides } } })),
}))

export function usePlatformConfig(): PlatformConfig {
  return usePlatformConfigStore((s) => s.config)
}
