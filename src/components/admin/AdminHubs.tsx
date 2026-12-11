// ============================================
// Bite Me Baby — Admin Hubs (R4: ยุบรวมหน้าจอแอดมินที่ฟีเจอร์ซ้ำ/ใกล้เคียง)
// ============================================
// Owner directive 2026-10-23: อะไรโลจิกเหมือน/ใกล้เคียงกันให้ยุบรวม
// กลยุทธ์: compose หน้าเดิมใต้ Hub เดียวเป็นแท็บ — logic ไม่เปลี่ยนทุกประการ
// · เส้นทางเดิมยังเปิดได้จาก URL ตรง (bookmark ไม่ตาย)
//   OrdersHub = ออเดอร์+ชำระเงิน · DeliveryHub = จัดส่ง+เส้นทาง
//   SettingsHub = ตั้งค่าร้าน+เครื่องพิมพ์+มาสคอต
// R52 (12.3): คลิกแท็บ → smooth-scroll ไปยัง hub-content
// ============================================

import { useRef, useState, type ReactNode } from 'react'
import { AdminOrders } from '@/pages/admin/AdminOrders'
import { AdminPaymentExceptions } from '@/pages/admin/AdminPaymentExceptions'
import { AdminProducts } from '@/pages/admin/AdminProducts'
import { AdminMenuSchedule } from '@/pages/admin/AdminMenuSchedule'
// R152: แท็บรวม "แอดออน & อัพเซล" (ปรับจาก AddonsEditor/AddonMarginPolicyCard/HomePopularManager เดิม)
import { AddonUpsellManager } from '@/components/admin/AddonUpsellManager'
import { HomeTheaterManager } from '@/components/admin/HomeTheaterManager'
import { AdminTenants } from '@/pages/admin/AdminTenants'
import { AdminBrands } from '@/pages/admin/AdminBrands'
import { DeliveryManagement } from '@/pages/admin/DeliveryManagement'
import { RouteOptimizationPage } from '@/pages/admin/RouteOptimizationPage'
import { AdminSettings } from '@/pages/admin/AdminSettings'
import { AdminPrintSettings } from '@/pages/admin/AdminPrintSettings'
import { MascotSettingsPage } from '@/pages/admin/MascotSettingsPage'
import { StoreFrontSettingsPage } from '@/pages/admin/StoreFrontSettingsPage'
import { HeroSettingsPage } from '@/pages/admin/HeroSettingsPage'
import { BackgroundMusicSettingsPage } from '@/pages/admin/BackgroundMusicSettingsPage'
import { AdminRounds } from '@/pages/admin/AdminRounds'
import { DeliveryZonesPanel } from '@/components/admin/DeliveryZonesPanel'
import { DeliveryPolicyPanel } from '@/components/admin/DeliveryPolicyPanel'
import { TransportAvailabilityBoard } from '@/components/admin/TransportAvailabilityBoard'
import { SupplierPage } from '@/pages/admin/SupplierPage'
import { SupplierProductMappingPage } from '@/pages/admin/SupplierProductMappingPage'
import { PurchaseOrderPage } from '@/pages/admin/PurchaseOrderPage'
import { GoodsReceivingPage } from '@/pages/admin/GoodsReceivingPage'
import { PurchaseDashboardPage } from '@/pages/admin/PurchaseDashboardPage'

interface HubTab {
  key: string
  label: string
  icon: string
  render: () => ReactNode
}

function HubShell({ title, tabs, storageKey }: { title: string; tabs: HubTab[]; storageKey: string }) {
  const [active, setActive] = useState<string>(() => {
    // 1) ?tab= จาก URL (redirect ของหน้าเดิม) → 2) ค่าจำล่าสุด → 3) แท็บแรก
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('tab')
      if (fromUrl && tabs.some((t) => t.key === fromUrl)) return fromUrl
    } catch { /* no window */ }
    try {
      const saved = localStorage.getItem(storageKey)
      return saved && tabs.some((t) => t.key === saved) ? saved : tabs[0].key
    } catch {
      return tabs[0].key
    }
  })
  const current = tabs.find((t) => t.key === active) ?? tabs[0]
  // R52 rule 12.3: คลิกแท็บ → scroll ไปกล่องเนื้อหา
  const contentRef = useRef<HTMLDivElement>(null)
  return (
    <div data-testid={`admin-hub-${storageKey}`} className="px-4 lg:px-0">
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <h1 className="text-xl font-bold text-brand-accent mr-2">{title}</h1>
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            data-testid={`hub-tab-${t.key}`}
            onClick={() => {
              setActive(t.key)
              try { localStorage.setItem(storageKey, t.key) } catch { /* private mode */ }
              contentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
            className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
              t.key === current.key
                ? 'bg-brand-primary text-white shadow-sm'
                : 'text-brand-muted hover:text-brand-primary hover:bg-brand-bg border border-brand-border'
            }`}
          >
            <span aria-hidden="true" className="mr-1">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>
      <div ref={contentRef} data-testid="hub-content">
        {current.render()}
      </div>
    </div>
  )
}

export function OrdersHub() {
  return (
    <HubShell
      title="ออเดอร์และการชำระเงิน"
      storageKey="bmb-hub-orders"
      tabs={[
        { key: 'orders', label: 'ออเดอร์', icon: '📦', render: () => <AdminOrders /> },
        { key: 'payment', label: 'การชำระเงิน/ตรวจสลิป', icon: '💳', render: () => <AdminPaymentExceptions /> },
      ]}
    />
  )
}

export function DeliveryHub() {
  return (
    <HubShell
      title="การจัดการขนส่ง"
      storageKey="bmb-hub-delivery"
      tabs={[
        // D2 (2026-10-25): ศูนย์ขนส่งเดียว — ใช้ logic/API เดิมทั้งหมด
        // R199: แท็บตั้งค่าขนส่ง (ส่งฟรี/Bite Drive) มาก่อน — ค่าชุดเดียวกับที่ server อ่านตอนคิดค่าส่ง
        { key: 'policy', label: 'ตั้งค่าขนส่ง', icon: '⚙️', render: () => <DeliveryPolicyPanel /> },
        { key: 'rounds', label: 'รอบจัดส่ง & แพทเทิร์น', icon: '🕒', render: () => <AdminRounds /> },
        { key: 'availability', label: 'ความพร้อมรับออเดอร์', icon: '✅', render: () => <TransportAvailabilityBoard /> },
        { key: 'dispatch', label: 'จัดส่ง/มอบหมายงาน', icon: '🛵', render: () => <DeliveryManagement /> },
        { key: 'routes', label: 'วางแผนเส้นทาง', icon: '🗺️', render: () => <RouteOptimizationPage /> },
        { key: 'fees', label: 'ค่าส่ง/โซน', icon: '💰', render: () => <DeliveryZonesPanel /> },
      ]}
    />
  )
}

export function SettingsHub() {
  return (
    <HubShell
      title="ตั้งค่าร้าน"
      storageKey="bmb-hub-settings"
      tabs={[
        { key: 'store', label: 'ตั้งค่าร้าน/สาขา', icon: '⚙️', render: () => <AdminSettings /> },
        { key: 'print', label: 'เครื่องพิมพ์', icon: '🖨️', render: () => <AdminPrintSettings /> },
        { key: 'mascot', label: 'มาสคอต', icon: '🤖', render: () => <MascotSettingsPage /> },
        { key: 'music', label: 'เพลงพื้นหลัง', icon: '🎵', render: () => <BackgroundMusicSettingsPage /> },
        // N-8 (Owner 2026-11-05): แท็บหน้าร้าน — รูป+รายละเอียดร้านสำหรับเส้นทาง "รับที่ร้าน"
        { key: 'storefront', label: 'หน้าร้าน', icon: '🏪', render: () => <StoreFrontSettingsPage /> },
        // R136: แท็บฮีโร่หน้าแรก — ข้อความ+รูป hero (business_settings.hero_config)
        { key: 'hero', label: 'ฮีโร่หน้าแรก', icon: '🎭', render: () => <HeroSettingsPage /> },
      ]}
    />
  )
}

// ---- R5 (2026-10-23): ยุบรวมระลอก 2 — MenuHub / OrgHub (ชุดข้อมูลเดิม) ----

export function MenuHub() {
  return (
    <HubShell
      title="เมนูและตารางเมนู"
      storageKey="bmb-hub-menu"
      tabs={[
        { key: 'products', label: 'เมนู/สินค้า', icon: '🍽️', render: () => <AdminProducts /> },
        { key: 'schedule', label: 'ตารางเมนูรอบพิเศษ', icon: '📅', render: () => <AdminMenuSchedule /> },
        { key: 'addons', label: '➕➕ แอดออน & อัพเซล', icon: '➕', render: () => <AddonUpsellManager /> },
        { key: 'home-theater', label: 'เมนูยอดนิยมและเธียเตอร์', icon: '🎭', render: () => <HomeTheaterManager /> },
      ]}
    />
  )
}

export function OrgHub() {
  return (
    <HubShell
      title="องค์กรและแบรนด์"
      storageKey="bmb-hub-org"
      tabs={[
        { key: 'tenants', label: 'ผู้เช่า (Tenant)', icon: '🏢', render: () => <AdminTenants /> },
        { key: 'brands', label: 'แบรนด์ (Brand)', icon: '🏳️', render: () => <AdminBrands /> },
      ]}
    />
  )
}

// ---- Phase 1: Purchase Hub ----
// Supplier Master + Supplier Product Mapping in one hub per Owner directive

export function PurchaseHub() {
  return (
    <HubShell
      title="จัดซื้อและผู้ขาย"
      storageKey="bmb-hub-purchase"
      tabs={[
        { key: 'dashboard', label: 'Dashboard', icon: '📊', render: () => <PurchaseDashboardPage /> },
        { key: 'suppliers', label: 'ผู้ขาย (Supplier Master)', icon: '🏢', render: () => <SupplierPage /> },
        { key: 'mappings', label: 'จับคู่สินค้า (Mapping)', icon: '🔗', render: () => <SupplierProductMappingPage /> },
        { key: 'purchase_orders', label: 'ใบสั่งซื้อ (Purchase Order)', icon: '📝', render: () => <PurchaseOrderPage /> },
        { key: 'goods_receiving', label: 'รับสินค้า (Goods Receiving)', icon: '📦', render: () => <GoodsReceivingPage /> },
      ]}
    />
  )
}