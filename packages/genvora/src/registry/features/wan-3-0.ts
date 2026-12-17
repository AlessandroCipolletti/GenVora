import { createWan30Feature } from './wan-3-0-common.js'

export const WAN_30_FAL_MODEL_TEXT_TO_VIDEO = 'alibaba/wan-3.0/text-to-video'
export const WAN_30_FAL_MODEL_IMAGE_TO_VIDEO = 'alibaba/wan-3.0/image-to-video'
export const WAN_30_FAL_MODEL_REFERENCE_TO_VIDEO =
  'alibaba/wan-3.0/reference-to-video'

/** Fal list pricing: $/s at 480p, 720p, and 1080p. Same on every route. */
export const WAN_30_USD_PER_SECOND = {
  '480p': 0.05,
  '720p': 0.1,
  '1080p': 0.2,
} as const

export const WAN_30_FEATURE = createWan30Feature({
  nodeType: 'wan-3-0',
  displayName: 'Wan 3.0',
  descriptionKey: 'nodeDesc.wan30',
  handleKey: 'wan30',
  priceKey: 'wan30',
  falTextToVideo: WAN_30_FAL_MODEL_TEXT_TO_VIDEO,
  falImageToVideo: WAN_30_FAL_MODEL_IMAGE_TO_VIDEO,
  falReferenceToVideo: WAN_30_FAL_MODEL_REFERENCE_TO_VIDEO,
  usdPerSecondByResolution: WAN_30_USD_PER_SECOND,
})
