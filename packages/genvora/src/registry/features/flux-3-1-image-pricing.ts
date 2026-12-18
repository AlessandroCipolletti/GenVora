/**
 * Fal list prices for FLUX 3.1 Image. Text and edit share a rate.
 * Reference count and aspect ratio do not change the price.
 * Quality: https://fal.ai/models/blackforestlabs/flux-3.1/text-to-image
 * Fast: https://fal.ai/models/blackforestlabs/flux-3.1/fast/text-to-image
 */

export type Flux31ImageTier = 'quality' | 'fast'
export type Flux31ImageResolution = '1k' | '2k' | '4k'

export const FLUX_31_IMAGE_USD_PER_IMAGE: Record<
  Flux31ImageTier,
  Record<Flux31ImageResolution, number>
> = {
  quality: { '1k': 0.03, '2k': 0.06, '4k': 0.28 },
  fast: { '1k': 0.015, '2k': 0.04, '4k': 0.11 },
}

export function flux31ImageUsd(tier: Flux31ImageTier, resolution: Flux31ImageResolution): number {
  return FLUX_31_IMAGE_USD_PER_IMAGE[tier][resolution]
}
