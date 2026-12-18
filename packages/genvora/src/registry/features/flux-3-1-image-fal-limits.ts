/**
 * Fal OpenAPI limits for FLUX 3.1 Image, quality and fast.
 * Source: https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=blackforestlabs/flux-3.1/edit-image
 * Text-to-image uses the same resolution, aspect, and layout limits. It has no reference images.
 */

import type { ImageInputRestrictions } from '../types.js'

export const FLUX_31_IMAGE_REF_IMAGES_MAX = 10
export const FLUX_31_IMAGE_REF_MIN_SIDE_PX = 256
/** Fal downscales a reference above this size and keeps its aspect ratio. */
export const FLUX_31_IMAGE_REF_DOWNSCALE_MEGAPIXELS = 4
export const FLUX_31_IMAGE_BOXES_MAX = 32
export const FLUX_31_IMAGE_BOX_DESCRIPTION_MAX_LENGTH = 500
export const FLUX_31_IMAGE_BOX_LABEL_MAX_LENGTH = 64
export const FLUX_31_IMAGE_BOX_LABEL_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/
export const FLUX_31_IMAGE_SAFETY_TOLERANCE = 2

export const FLUX_31_IMAGE_REFERENCE_RESTRICTIONS: ImageInputRestrictions = {
  minWidth: FLUX_31_IMAGE_REF_MIN_SIDE_PX,
  minHeight: FLUX_31_IMAGE_REF_MIN_SIDE_PX,
}
