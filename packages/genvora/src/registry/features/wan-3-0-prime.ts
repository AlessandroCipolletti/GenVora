import { createWan30Feature } from './wan-3-0-common.js'

export const WAN_30_PRIME_FAL_MODEL_TEXT_TO_VIDEO =
  'alibaba/wan-3.0-prime/text-to-video'
export const WAN_30_PRIME_FAL_MODEL_IMAGE_TO_VIDEO =
  'alibaba/wan-3.0-prime/image-to-video'
export const WAN_30_PRIME_FAL_MODEL_REFERENCE_TO_VIDEO =
  'alibaba/wan-3.0-prime/reference-to-video'

/** Fal list pricing: $/s at 480p, 720p, and 1080p. Same on every route. */
export const WAN_30_PRIME_USD_PER_SECOND = {
  '480p': 0.068,
  '720p': 0.14,
  '1080p': 0.28,
} as const

export const WAN_30_PRIME_FEATURE = createWan30Feature({
  nodeType: 'wan-3-0-prime',
  displayName: 'Wan 3.0 Prime',
  descriptionKey: 'nodeDesc.wan30Prime',
  handleKey: 'wan30Prime',
  priceKey: 'wan30Prime',
  falTextToVideo: WAN_30_PRIME_FAL_MODEL_TEXT_TO_VIDEO,
  falImageToVideo: WAN_30_PRIME_FAL_MODEL_IMAGE_TO_VIDEO,
  falReferenceToVideo: WAN_30_PRIME_FAL_MODEL_REFERENCE_TO_VIDEO,
  usdPerSecondByResolution: WAN_30_PRIME_USD_PER_SECOND,
})
