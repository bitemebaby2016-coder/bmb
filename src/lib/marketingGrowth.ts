export interface UtmData {
  source: string
  medium: string
  campaign: string
  content: string
  term: string
}

export function parseUtm(search: string): UtmData {
  const q = new URLSearchParams(search)
  return {
    source: (q.get('utm_source') || '').trim(),
    medium: (q.get('utm_medium') || '').trim(),
    campaign: (q.get('utm_campaign') || '').trim(),
    content: (q.get('utm_content') || '').trim(),
    term: (q.get('utm_term') || '').trim(),
  }
}

export function videoModelCandidates(raw?: string): string[] {
  return (raw || 'bytedance/seedance-2.5-flash,minimax/hailuo-3')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export interface AdDraftGuardInput {
  campaignStatus: string
  ownerApprovalStatus: string | null
  budgetCap: number | null
  requestedBudget: number
}

export function assertAdDraftAllowed(input: AdDraftGuardInput): void {
  if (!['planned', 'active'].includes(input.campaignStatus)) throw new Error('ERR_CAMPAIGN_NOT_ACTIVE')
  if (input.ownerApprovalStatus !== 'approved') throw new Error('ERR_OWNER_APPROVAL_REQUIRED')
  if (input.budgetCap !== null && input.requestedBudget > input.budgetCap) throw new Error('ERR_BUDGET_CAP_EXCEEDED')
  if (input.requestedBudget < 0) throw new Error('ERR_INVALID_BUDGET')
}

export function capiEndpoint(pixelId: string): string {
  return `https://graph.facebook.com/v21.0/${encodeURIComponent(pixelId)}/events`
}