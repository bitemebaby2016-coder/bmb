// ============================================
// Bite Me Baby Admin API — Branches (TEN-06 + TEN-07)
// Multi-branch management for tenant admins and platform admins
// ============================================

import { supabase } from './supabase'
import { maybeSingleQuery, logAndReturn, AdminApiResult } from './adminApiHelpers'
import type { BranchItem } from './adminTenantContext'

const SOURCE = 'bmbAdminApi_branches'

export async function getBranchesForTenant(tenantId?: string): Promise<BranchItem[]> {
  try {
    const query = supabase.from('branches').select('*')
    
    if (tenantId) {
      query.eq('tenant_id', tenantId)
    } else {
      query.eq('status', 'active')
    }

    const { data, error } = await query.order('name')
    if (error) {
      return logAndReturn(error, 'getBranchesForTenant', SOURCE, []) as unknown as BranchItem[]
    }
    return (data || []) as BranchItem[]
  } catch (error) {
    return logAndReturn(error, 'getBranchesForTenant', SOURCE, []) as unknown as BranchItem[]
  }
}

export async function getBranchById(branchId: string): Promise<BranchItem | null> {
  try {
    const result = await maybeSingleQuery<BranchItem>(
      supabase.from('branches').select('*').eq('id', branchId),
      SOURCE,
      'getBranchById'
    )
    return result.data
  } catch (error) {
    logAndReturn(error, 'getBranchById', SOURCE, null)
    return null
  }
}

