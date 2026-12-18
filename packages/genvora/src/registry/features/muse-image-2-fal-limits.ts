/**
 * Fal OpenAPI limits for Muse Image 2.
 * Source: https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=meta/muse-image-2
 * and meta/muse-image-2/edit.
 * Input images have no published pixel or file-size limit.
 */

export const MUSE_IMAGE_2_USD_PER_IMAGE = 0.01
export const MUSE_IMAGE_2_NUM_IMAGES_MIN = 1
export const MUSE_IMAGE_2_NUM_IMAGES_MAX = 10
export const MUSE_IMAGE_2_REF_IMAGES_MAX = 10
export const MUSE_IMAGE_2_PROMPT_MIN_LENGTH = 1

/** Each side is rounded up to a multiple of 16 before the pixel check. */
export const MUSE_IMAGE_2_SIZE_MULTIPLE = 16
export const MUSE_IMAGE_2_MIN_PIXELS = 262_144
export const MUSE_IMAGE_2_MAX_PIXELS = 4_608_000
export const MUSE_IMAGE_2_MIN_ASPECT = 1 / 4
export const MUSE_IMAGE_2_MAX_ASPECT = 4

export const MUSE_IMAGE_2_SIZE_PRESETS = [
  'square_hd',
  'square',
  'portrait_4_3',
  'portrait_16_9',
  'landscape_4_3',
  'landscape_16_9',
] as const
