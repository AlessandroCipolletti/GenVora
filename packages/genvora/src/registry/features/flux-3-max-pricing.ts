/**
 * Fal list prices for FLUX 3 Max. Text, image, and keyframe endpoints share one per-second rate.
 * https://fal.ai/models/blackforestlabs/flux-3-max/text-to-video
 * 1080p, 2K, and 4K are upscaled from the 720p generation. Audio does not change the rate.
 */

export type Flux3MaxResolution = '720p' | '1080p' | '2K' | '4K'

export const FLUX_3_MAX_USD_PER_SECOND: Record<Flux3MaxResolution, number> = {
  '720p': 0.17,
  '1080p': 0.29,
  '2K': 0.4,
  '4K': 0.8,
}

export function flux3MaxUsdPerSecond(resolution: Flux3MaxResolution): number {
  return FLUX_3_MAX_USD_PER_SECOND[resolution]
}
