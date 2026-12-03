import { supabase } from './supabase'
import { resolveAdminTenantId } from './bmbAdminApi_products'
import { parseUtm } from './marketingGrowth'

let started = false

export function initMarketingTracking(): void {
  if (started || typeof window === 'undefined') return
  started = true
  const utm = parseUtm(window.location.search)
  if (!utm.source && !utm.medium && !utm.campaign) return
  void supabase.functions.invoke('marketing-measurement-worker', {
    body: {
      action: 'collect',
      tenant_id: resolveAdminTenantId(),
      event_name: 'landing_view',
      event_source: 'utm',
      utm,
      metadata: { path: window.location.pathname },
    },
  })
}