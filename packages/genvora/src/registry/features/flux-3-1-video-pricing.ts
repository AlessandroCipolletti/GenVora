/**
 * Fal list prices for FLUX 3.1 Video, before the temporary discount.
 * Text and image share a rate. Reference is a higher rate. References themselves are not billed.
 * Quality: https://fal.ai/models/blackforestlabs/flux-3.1/text-to-video
 * Fast: https://fal.ai/models/blackforestlabs/flux-3.1/fast/text-to-video
 * Reference: https://fal.ai/models/blackforestlabs/flux-3.1/reference-to-video
 */

export type Flux31VideoTier = 'quality' | 'fast'
export type Flux31VideoResolution = '720p' | '1080p' | '1440p' | '2160p'
export type Flux31VideoPriceMode = 'text-or-image' | 'reference'

export const FLUX_31_VIDEO_USD_PER_SECOND: Record<
  Flux31VideoTier,
  Record<Flux31VideoPriceMode, Record<Flux31VideoResolution, number>>
> = {
  quality: {
    'text-or-image': { '720p': 0.12, '1080p': 0.22, '1440p': 0.28, '2160p': 0.41 },
    reference: { '720p': 0.13, '1080p': 0.23, '1440p': 0.3, '2160p': 0.44 },
  },
  fast: {
    'text-or-image': { '720p': 0.1, '1080p': 0.2, '1440p': 0.26, '2160p': 0.39 },
    reference: { '720p': 0.11, '1080p': 0.21, '1440p': 0.28, '2160p': 0.42 },
  },
}

export function flux31VideoUsdPerSecond(
  tier: Flux31VideoTier,
  mode: Flux31VideoPriceMode,
  resolution: Flux31VideoResolution,
): number {
  return FLUX_31_VIDEO_USD_PER_SECOND[tier][mode][resolution]
}
