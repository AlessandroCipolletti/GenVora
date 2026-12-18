export type Kling45BillingResolution = '480p' | '1080p'

/**
 * Fal list price per output second.
 * 480p is Draft Mode. Finishing that draft at 1080p bills the 1080p rate again.
 * Source: https://fal.ai/models/kling/v4.5-preview/text-to-video
 */
export const KLING_45_USD_PER_SECOND: Record<Kling45BillingResolution, number> = {
  '480p': 0.049,
  '1080p': 0.197,
}

export const KLING_45_DRAFT_FINISH_USD_PER_SECOND = KLING_45_USD_PER_SECOND['1080p']
