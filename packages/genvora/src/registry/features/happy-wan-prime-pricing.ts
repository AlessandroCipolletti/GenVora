/**
 * Fal list prices for HappyWan Prime, before the temporary discount.
 * Output: https://fal.ai/models/alibaba/happy-wan/prime/text-to-video
 * Reference and source video: https://fal.ai/models/alibaba/happy-wan/prime/reference-to-video
 * 4K HDR changes the output rate only. Input video stays on the 4K input rate.
 */

export type HappyWanPrimeResolution = '480p' | '720p' | '1080p' | '4k'

export const HAPPY_WAN_PRIME_OUTPUT_USD_PER_SECOND: Record<HappyWanPrimeResolution, number> = {
  '480p': 0.068,
  '720p': 0.14,
  '1080p': 0.28,
  '4k': 0.51,
}

export const HAPPY_WAN_PRIME_HDR_OUTPUT_USD_PER_SECOND = 0.59

export const HAPPY_WAN_PRIME_INPUT_VIDEO_USD_PER_SECOND: Record<HappyWanPrimeResolution, number> = {
  '480p': 0.0408,
  '720p': 0.084,
  '1080p': 0.168,
  '4k': 0.31,
}

export function happyWanPrimeOutputUsdPerSecond(
  resolution: HappyWanPrimeResolution,
  hdr: boolean,
): number {
  if (hdr && resolution === '4k') return HAPPY_WAN_PRIME_HDR_OUTPUT_USD_PER_SECOND
  return HAPPY_WAN_PRIME_OUTPUT_USD_PER_SECOND[resolution]
}
