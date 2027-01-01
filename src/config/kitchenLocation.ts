// ============================================
// Bite Me Baby — Kitchen location (fallback constants)
// ============================================
// Owner fix 2026-10-19: เดิมหลายไฟล์ใช้ fallback (10.7016, 102.1429) ซึ่งไม่ใช่
// พิกัดครัวจริง → ปักหมุดที่ครัวแต่ระบบคิดระยะทางได้ 200+ กม. / ค่าจัดส่งมั่ว
// R251 (Owner 2026-12-31): แหล่งจริง = business_settings.kitchen_location
// (hydrate → platformConfig.kitchen · ฝั่งเซิร์ฟเวอร์/RPC/worker อ่านคีย์เดียวกัน)
// ค่าด้านล่าง = fallback สุดท้ายก่อน hydrate เท่านั้น — ห้ามใช้เป็นแหล่งจริงในโค้ดใหม่
// (อ่านผ่าน usePlatformConfig().kitchen หรือ getKitchenPoint())
// ============================================

export const KITCHEN_LAT = Number(import.meta.env.VITE_DELIVERY_KITCHEN_LAT ?? '12.615659')
export const KITCHEN_LNG = Number(import.meta.env.VITE_DELIVERY_KITCHEN_LNG ?? '102.098063')

export const KITCHEN_POINT: { latitude: number; longitude: number } = {
  latitude: KITCHEN_LAT,
  longitude: KITCHEN_LNG,
}