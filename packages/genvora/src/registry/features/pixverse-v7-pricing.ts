export type PixverseV7BillingResolution = '480p' | '720p' | '1080p' | '2k'

/**
 * Fal list price per billable second. Audio generation is included.
 * Reference video seconds are added after one ceil of the combined input length.
 * Image and audio references are not billed.
 * Source: https://fal.ai/models/pixverse/v7/reference-to-video
 */
export const PIXVERSE_V7_USD_PER_SECOND: Record<PixverseV7BillingResolution, number> = {
  '480p': 0.03552,
  '720p': 0.07104,
  '1080p': 0.14208,
  '2k': 0.2664,
}
