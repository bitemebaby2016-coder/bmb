// ============================================
// Bite Me Baby — Kitchen point resolver (R251)
// ============================================
// พิกัดร้าน "แหล่งเดียว" = business_settings.kitchen_location
// (platformConfigBootstrap hydrate → platformConfig.kitchen)
// ใช้ในโค้ดที่ไม่ใช่ React (service/quote/aiService) — ส่วน component ใช้
// usePlatformConfig().kitchen (reactive). ไม่มีค่า = fallback ค่าคงที่เดิม
// ============================================

import { usePlatformConfigStore } from '@/config/platformConfig'
import { KITCHEN_POINT } from '@/config/kitchenLocation'

export interface KitchenPoint { latitude: number; longitude: number }

export function getKitchenPoint(): KitchenPoint {
  const k = usePlatformConfigStore.getState().config.kitchen
  if (k && Number.isFinite(k.latitude) && Number.isFinite(k.longitude) && !(k.latitude === 0 && k.longitude === 0)) {
    return k
  }
  return KITCHEN_POINT
}
