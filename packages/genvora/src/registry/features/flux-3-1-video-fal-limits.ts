/**
 * Fal OpenAPI limits for FLUX 3.1 Video, quality and fast.
 * Source: https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=blackforestlabs/flux-3.1/reference-to-video
 * The fast reference, text, and image specs use the same limits.
 * Prompt length is not capped in the spec. Pixel limits are not published.
 */

import type { ImageInputRestrictions } from '../types.js'

export const FLUX_31_VIDEO_DURATION_MIN_SECONDS = 5
export const FLUX_31_VIDEO_DURATION_MAX_SECONDS = 20
/** Fal's price example is a 5-second clip. `auto` does not publish the length it picks. */
export const FLUX_31_VIDEO_AUTO_QUOTE_SECONDS = 5
/** Fal's own default. Sent on every request and not exposed as a control. */
export const FLUX_31_VIDEO_SAFETY_TOLERANCE = 2

export const FLUX_31_VIDEO_REF_TOTAL_MAX = 8
export const FLUX_31_VIDEO_IMAGE_MAX_FILE_BYTES = 20 * 1024 * 1024
export const FLUX_31_VIDEO_REF_VIDEO_MAX_FILE_BYTES = 50 * 1024 * 1024
export const FLUX_31_VIDEO_REF_AUDIO_MAX_FILE_BYTES = 20 * 1024 * 1024
export const FLUX_31_VIDEO_REF_AUDIO_MAX_SECONDS = 60
/** Fal uses the first 20 seconds of each reference video or audio clip. */
export const FLUX_31_VIDEO_REF_USED_SECONDS = 20

export const FLUX_31_VIDEO_DISCOUNT_HALF_UNTIL = '2026-12-23T08:00:00Z'
export const FLUX_31_VIDEO_DISCOUNT_QUARTER_UNTIL = '2027-01-06T08:00:00Z'

export const FLUX_31_VIDEO_IMAGE_RESTRICTIONS: ImageInputRestrictions = {
  maxFileSizeBytes: FLUX_31_VIDEO_IMAGE_MAX_FILE_BYTES,
}
