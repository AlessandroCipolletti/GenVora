/**
 * Fal list prices for HappyWan (non-Prime).
 * Output and reference video share the same per-second rate at the chosen resolution.
 * https://fal.ai/models/alibaba/happy-wan/text-to-video
 */

export type HappyWanResolution = '480p' | '720p' | '1080p'

export const HAPPY_WAN_USD_PER_SECOND: Record<HappyWanResolution, number> = {
  '480p': 0.05,
  '720p': 0.1,
  '1080p': 0.2,
}

export function happyWanUsdPerSecond(resolution: HappyWanResolution): number {
  return HAPPY_WAN_USD_PER_SECOND[resolution]
}