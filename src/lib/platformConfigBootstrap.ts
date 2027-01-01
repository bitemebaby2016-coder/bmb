// ============================================
// FINAL CONFIG CLOSURE — server config → platform config projection (loader ONLY)
// ============================================
// Canonical sources (หน้าเดียวต่อค่า — ไม่สร้าง source ใหม่):
//   biteDriveMaxDistanceKm ← branches.service_radius_km (default branch, FC-3) else delivery_policy.bite_drive_radius_km
//   biteDriveEnabled       ← delivery_policy.bite_drive_enabled (FC-5 — server gate เดียวกัน)
//   tier2MarkupPct         ← delivery_policy.tier2_markup_pct (114)
//   freeShippingThreshold  ← delivery_policy.free_shipping_threshold (114)
//   freeShippingThresholdNarrow/RadiusKmNarrow/RadiusKmWide ← delivery_policy.* (R222 — null = ไม่ตั้ง)
//   cutoffHours            ← order_policy.cutoff_hours (FC-4 — enforce_pre_order_* อ่านอันเดียวกัน)
//   dailyQuota             ← order_policy.daily_quota (114)
//   currency               ← delivery_policy.currency
//   brandName/tenantId     ← brands default
//   theme (glass)          ← brands.theme_tokens.glass (114)
//   biteDriveFlatFee       ← delivery_zones ผ่าน fetchServerDeliveryFee (DistanceChecker ดึงตอนมีพิกัด)
// โหลด fail = เงียบ คง bootstrap fallback ไว้ (ค่า default = ค่า DB ปัจจุบัน)

import { getBusinessSettings } from './bmbAdminApi_settings'
import { supabase } from './supabase'
import { resolveTenantByHostname, DEFAULT_TENANT_ID } from './hostnameTenant'
import {
  usePlatformConfigStore,
  DEFAULT_PLATFORM_CONFIG,
  parseHeroConfig,
  type PlatformConfig,
  type GlassTheme,
  type HeroConfig,
} from '@/config/platformConfig'

export interface ConfigOverrides {
  tenantId?: string
  brandName?: string
  brandLogoUrl?: string
  currency?: string
  theme?: GlassTheme
  hero?: HeroConfig
  /** R251: พิกัดร้าน — business_settings.kitchen_location (แหล่งเดียวกับ server RPC/worker) */
  kitchen?: { latitude: number; longitude: number }
  delivery?: Partial<PlatformConfig['delivery']>
}

function num(v: unknown): number | null {
  if (v == null) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

/** โลโก้ต้องเป็น URL รูปภาพจริง — กันค่าผิดอย่าง URL หน้า Supabase Dashboard ที่แอดมินเคยวางลงไปผิดช่อง */
function isValidLogoUrl(url: string | null | undefined): boolean {
  if (!url || !url.trim()) return false
  let parsed: URL
  try { parsed = new URL(url.trim()) } catch { return false }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
  if (/supabase\.com\/dashboard/i.test(parsed.href)) return false
  return true
}

/** Pure mapping — settings + default brand/branch rows → config overrides (missing = คง fallback). */
export function mapServerConfigToOverrides(
  settings: Record<string, unknown> | null | undefined,
  brand: { display_name?: string | null; name?: string | null; tenant_id?: string | null; logo_url_icon?: string | null; theme_tokens?: Record<string, any> | null } | null | undefined,
  branch: { service_radius_km?: number | string | null } | null | undefined,
): ConfigOverrides {
  const overrides: ConfigOverrides = {}
  const dp = (settings?.delivery_policy ?? {}) as Record<string, unknown>
  const op = (settings?.order_policy ?? {}) as Record<string, unknown>
  const delivery: Partial<PlatformConfig['delivery']> = {}

  // FC-3: branch radius override ชนะ global (ค่า branch ปัจจุบัน = 5 = policy — พฤติกรรมเดิม)
  const branchRadius = num(branch?.service_radius_km)
  const policyRadius = num(dp.bite_drive_radius_km)
  const radius = branchRadius != null && branchRadius > 0 ? branchRadius : policyRadius
  if (radius != null && radius > 0) delivery.biteDriveMaxDistanceKm = radius

  // R208 (migration 257): เพดานพื้นที่ให้บริการสูงสุด — เกินค่านี้จัดส่งไม่ได้ ต้องรับที่ร้าน
  const maxService = num(dp.max_service_km)
  if (maxService != null && maxService > 0) delivery.maxServiceKm = maxService

  if (dp.bite_drive_enabled != null) delivery.biteDriveEnabled = Boolean(dp.bite_drive_enabled)
  const markup = num(dp.tier2_markup_pct)
  if (markup != null && markup >= 0) delivery.tier2MarkupPct = markup
  const freeship = num(dp.free_shipping_threshold)
  if (freeship != null && freeship >= 0) delivery.freeShippingThreshold = freeship
  // R222: ชั้นแคบ/ระยะชั้นกว้าง — ไม่ตั้งใน DB = null (ไม่เปิดชั้นแคบ ห้ามเดาเปิดเอง)
  const freeshipNarrow = num(dp.free_shipping_threshold_narrow)
  if (freeshipNarrow != null && freeshipNarrow >= 0) delivery.freeShippingThresholdNarrow = freeshipNarrow
  const radiusNarrow = num(dp.free_shipping_radius_km_narrow)
  if (radiusNarrow != null && radiusNarrow > 0) delivery.freeShippingRadiusKmNarrow = radiusNarrow
  const radiusWide = num(dp.free_shipping_radius_km_wide)
  if (radiusWide != null && radiusWide > 0) delivery.freeShippingRadiusKmWide = radiusWide
  // ZERO-FAKE gate: เปิดสัญญา "ส่งฟรี" บน UI เมื่อ server บังคับใช้กฎจริงเท่านั้น
  if (dp.free_shipping_enforced != null) delivery.freeShippingEnforced = Boolean(dp.free_shipping_enforced)
  const cutoff = num(op.cutoff_hours)
  if (cutoff != null && cutoff >= 0) delivery.cutoffHours = cutoff
  const quota = num(op.daily_quota)
  if (quota != null && quota >= 0) delivery.dailyQuota = quota
  if (Object.keys(delivery).length > 0) overrides.delivery = delivery

  if (dp.currency != null && String(dp.currency).trim() !== '') overrides.currency = String(dp.currency)
  // R251: รัศมียอมรับผลค้นหาที่อยู่ (กม.) — แอดมินตั้งที่ศูนย์ขนส่ง; ไม่ตั้ง = ไม่ override (ใช้ fallback 60)
  const acceptKm = num(dp.geocode_accept_km)
  if (acceptKm != null && acceptKm > 0) delivery.geocodeAcceptKm = acceptKm

  // R251: พิกัดร้านแหล่งเดียว (business_settings.kitchen_location) — เดิมเว็บใช้ค่าคงที่ตอน build
  // → แอดมินแก้พิกัดร้านใน DB แล้วเว็บไม่เปลี่ยน (แก้แล้วแก้อีก) · ค่าไม่ครบ/0,0 = ไม่ override
  const kl = (settings?.kitchen_location ?? null) as Record<string, unknown> | null
  if (kl && typeof kl === 'object') {
    const kLat = num(kl.latitude)
    const kLng = num(kl.longitude)
    if (kLat != null && kLng != null && !(kLat === 0 && kLng === 0)) {
      overrides.kitchen = { latitude: kLat, longitude: kLng }
    }
  }
  const brandName = brand?.display_name || brand?.name
  if (brandName && brandName.trim() !== '') overrides.brandName = brandName
  if (brand?.tenant_id) overrides.tenantId = brand.tenant_id
  const logoUrl = brand?.logo_url_icon
  if (isValidLogoUrl(logoUrl)) overrides.brandLogoUrl = String(logoUrl).trim()

  // Hero stage (Food Theater) — present key = override (parse fills defaults for missing fields)
  if (settings && typeof settings === 'object' && 'hero_config' in settings) {
    overrides.hero = parseHeroConfig((settings as Record<string, unknown>).hero_config)
  }

  const glass = (brand?.theme_tokens as Record<string, any> | null | undefined)?.glass
  if (glass && typeof glass === 'object') {
    overrides.theme = {
      ...DEFAULT_PLATFORM_CONFIG.theme,
      ...(glass.bg ? { glassBg: String(glass.bg) } : {}),
      ...(glass.blur ? { glassBlur: String(glass.blur) } : {}),
      ...(glass.border ? { glassBorder: String(glass.border) } : {}),
      ...(glass.text ? { glassText: String(glass.text) } : {}),
      ...(glass.shadow ? { depthShadow: String(glass.shadow) } : {}),
    }
  }
  return overrides
}

const BRAND_SELECT = 'display_name, name, tenant_id, logo_url_icon, theme_tokens'

/** m258: default brand ของ tenant นี้เท่านั้น (เดิม query is_default ทั่วระบบแบบ maybeSingle
 *  พังเงียบเมื่อมี default เกินหนึ่งแถว) — order+limit(1) ทนทานเสมอ ไม่มีแถว = null จริง
 *  fallback: tenants.default_brand_id ชี้ไปแบรนด์ไหน เอาตัวนั้น (ตรรกะเดียวกับ manifest endpoint) */
async function fetchDefaultBrand(tenantId: string): Promise<Record<string, any> | null> {
  const byFlag = await supabase
    .from('brands').select(BRAND_SELECT)
    .eq('is_default', true).eq('tenant_id', tenantId)
    .order('created_at', { ascending: true }).limit(1)
  if (byFlag.error) {
    console.error('[platformConfigBootstrap] default brand query failed:', byFlag.error.message)
    return null
  }
  if (byFlag.data && byFlag.data.length > 0) return byFlag.data[0] as Record<string, any>
  const tenantRes = await supabase.from('tenants').select('default_brand_id').eq('id', tenantId).limit(1)
  const pointer = tenantRes.data?.[0]?.default_brand_id as string | null | undefined
  if (!pointer) return null
  const byId = await supabase.from('brands').select(BRAND_SELECT).eq('id', pointer).limit(1)
  if (byId.error) {
    console.error('[platformConfigBootstrap] brand by pointer failed:', byId.error.message)
    return null
  }
  return (byId.data?.[0] as Record<string, any> | undefined) ?? null
}

/** ยิงตอน boot (main.tsx) — ดึงค่าปกครองจาก server แล้วทับ config store. */
export async function hydratePlatformConfigFromServer(): Promise<void> {
  try {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : ''
    const tenantId = (await resolveTenantByHostname(hostname)) ?? DEFAULT_TENANT_ID
    const [settings, brand, branchRes] = await Promise.all([
      getBusinessSettings(),
      fetchDefaultBrand(tenantId),
      supabase.from('branches').select('service_radius_km').eq('is_default', true).eq('status', 'active').maybeSingle(),
    ])
    const branch = branchRes.error ? null : branchRes.data
    const overrides = mapServerConfigToOverrides(settings, brand, branch)
    const store = usePlatformConfigStore.getState()
    const hasIdentity = Boolean(overrides.brandName || overrides.brandLogoUrl || overrides.currency || overrides.tenantId || overrides.theme || overrides.hero || overrides.kitchen)
    const hasDelivery = Boolean(overrides.delivery && Object.keys(overrides.delivery).length > 0)
    // setTenant rebuilds config from defaults → ต้อง setDeliveryOverrides ทีหลัง
    if (hasIdentity) {
      const identity: Partial<PlatformConfig> = {}
      if (overrides.brandName) identity.brandName = overrides.brandName
      if (overrides.brandLogoUrl) identity.brandLogoUrl = overrides.brandLogoUrl
      if (overrides.currency) identity.currency = overrides.currency
      if (overrides.theme) identity.theme = overrides.theme
      if (overrides.hero) identity.hero = overrides.hero
      if (overrides.kitchen) identity.kitchen = overrides.kitchen
      store.setTenant(overrides.tenantId, identity)
    }
    if (hasDelivery) store.setDeliveryOverrides(overrides.delivery!)
  } catch (err) {
    // fallback ยังใช้งานได้ แต่ห้ามเงียบ — error นี้เคยกลืน brand ทั้งก้อนจนโลโก้ไม่เปลี่ยน
    console.error('[platformConfigBootstrap] hydrate failed, using bootstrap fallback:', err)
  }
}
