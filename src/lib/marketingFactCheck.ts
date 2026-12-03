export interface FactProduct {
  id: string
  name: string
  price: number
  is_available?: boolean
  is_preorder?: boolean
}

export interface FactPromotion {
  id: string
  name: string
  code?: string | null
  start_date?: string | null
  end_date?: string | null
  is_active?: boolean
}

export interface FactPillar {
  id: string
  key: string
  is_active?: boolean
}

export interface FactMediaAsset {
  id: string
  url?: string | null
  rights_status?: string | null
  usage_status?: string | null
  is_active?: boolean
}

export interface ManagerPlanItem {
  pillar_key?: string
  title?: string
  body?: string
  image_url?: string
  asset_id?: string
  campaign_id?: string
  menu_item_id?: string
  hashtags?: string[]
  platform?: string
  scheduled_at?: string
}

export interface ManagerPlan {
  week_start?: string
  summary?: string
  items?: ManagerPlanItem[]
  gaps?: string[]
}

export interface FactCheckResult {
  ok: boolean
  item: ManagerPlanItem
  reasons: string[]
}

function finiteNumber(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function factCheckManagerPlanItem(
  item: ManagerPlanItem,
  products: FactProduct[],
  pillars: FactPillar[],
  assets: FactMediaAsset[],
  promotions: FactPromotion[] = [],
): FactCheckResult {
  const reasons: string[] = []
  const productById = new Map(products.map((p) => [p.id, p]))
  const pillarByKey = new Map(pillars.map((p) => [p.key, p]))
  const assetById = new Map(assets.map((a) => [a.id, a]))

  if (!item || typeof item !== 'object') return { ok: false, item, reasons: ['item_not_object'] }
  if (!item.title || !String(item.title).trim()) reasons.push('missing_title')
  if (!item.body || !String(item.body).trim()) reasons.push('missing_body')

  const pillar = item.pillar_key ? pillarByKey.get(item.pillar_key) : undefined
  if (!item.pillar_key) reasons.push('missing_pillar')
  else if (!pillar) reasons.push('unknown_pillar')
  else if (pillar.is_active === false) reasons.push('inactive_pillar')

  if (item.menu_item_id) {
    const product = productById.get(item.menu_item_id)
    if (!product) reasons.push('unknown_menu_item')
    else if (product.is_available === false) reasons.push('unavailable_menu_item')
  }

  if (item.asset_id) {
    const asset = assetById.get(item.asset_id)
    if (!asset) reasons.push('unknown_asset')
    else {
      if (asset.is_active === false) reasons.push('inactive_asset')
      if (asset.usage_status === 'blocked' || asset.usage_status === 'archived') reasons.push('asset_not_usable')
      if (asset.rights_status === 'reference_only') reasons.push('asset_reference_only')
    }
  }

  if (item.image_url && !/^https?:\/\//i.test(String(item.image_url))) reasons.push('invalid_image_url')

  const scheduled = item.scheduled_at ? Date.parse(String(item.scheduled_at)) : NaN
  if (!Number.isFinite(scheduled)) reasons.push('invalid_scheduled_at')

  if (item.campaign_id && !/^[A-Za-z0-9._:-]+$/.test(String(item.campaign_id))) reasons.push('invalid_campaign_id')

  if (promotions.length > 0) {
    const body = `${item.title ?? ''} ${item.body ?? ''}`
    for (const promo of promotions) {
      if (promo.code && body.includes(promo.code) && promo.is_active === false) reasons.push('inactive_promotion')
    }
  }

  const price = finiteNumber((item as unknown as Record<string, unknown>).price)
  if (price !== null && price < 0) reasons.push('invalid_price')

  return { ok: reasons.length === 0, item, reasons }
}

export function factCheckManagerPlan(
  plan: ManagerPlan,
  products: FactProduct[],
  pillars: FactPillar[],
  assets: FactMediaAsset[],
  promotions: FactPromotion[] = [],
): { valid: ManagerPlanItem[]; blocked: FactCheckResult[] } {
  const valid: ManagerPlanItem[] = []
  const blocked: FactCheckResult[] = []
  for (const item of Array.isArray(plan?.items) ? plan.items : []) {
    const result = factCheckManagerPlanItem(item, products, pillars, assets, promotions)
    if (result.ok) valid.push(item)
    else blocked.push(result)
  }
  return { valid, blocked }
}