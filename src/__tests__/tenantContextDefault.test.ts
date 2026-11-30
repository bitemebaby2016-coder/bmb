// ============================================
// BMB — R157 tenant context behavior (Owner 2026-11-30)
// STATIC SOURCE-CONTRACT:
//   - AdminTenants: สร้าง tenant แล้ว platform owner อยู่ BMB (ไม่สลับ context อัตโนมัติ)
//   - AdminTenants: มีปุ่ม "กลับ về BMB" + ใช้ DEFAULT_TENANT_ID
//   - TenantSelector: default เป็น BMB (DEFAULT_TENANT_ID) เมื่อยังไม่เลือก
// ============================================

import { describe, it, expect } from 'vitest'
import adminTenantsSrc from '@/pages/admin/AdminTenants.tsx?raw'
import tenantSelectorSrc from '@/components/TenantSelector.tsx?raw'

describe('R157 — tenant context default BMB + no auto-switch', () => {
  it('AdminTenants ไม่สลับ context อัตโนมัติหลังสร้าง (ตัด setActiveTenant(r.tenant.id))', () => {
    expect(adminTenantsSrc).not.toContain('setActiveTenant(r.tenant.id)')
  })

  it('AdminTenants มีปุ่มกลับ về BMB + ใช้ DEFAULT_TENANT_ID', () => {
    expect(adminTenantsSrc).toContain('DEFAULT_TENANT_ID')
    expect(adminTenantsSrc).toMatch(/กลับ về BMB/)
    expect(adminTenantsSrc).toMatch(/setActiveTenant\(DEFAULT_TENANT_ID\)/)
  })

  it('TenantSelector default เป็น BMB เมื่อยังไม่มี activeTenantId', () => {
    expect(tenantSelectorSrc).toContain('DEFAULT_TENANT_ID')
    expect(tenantSelectorSrc).toMatch(/find\(t => t\.id === DEFAULT_TENANT_ID\)/)
  })
})