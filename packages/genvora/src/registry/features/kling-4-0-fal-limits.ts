/**
 * Fal OpenAPI limits for Kling 4.0 endpoints (kling/v4/*).
 * Source: https://fal.ai/models/kling/v4/…/api and modelschemas upstream spec.
 */

import type { ImageInputRestrictions, VideoInputRestrictions } from '../types.js'

/** All Kling 4.0 text prompts (T2V, I2V, R2V, edit). */
export const KLING_40_FAL_PROMPT_MAX_LENGTH = 26000

/** Start/end frame and reference images (I2V + R2V + edit image_urls). */
export const KLING_40_FAL_IMAGE_MIN_SIZE_PX = 300
export const KLING_40_FAL_IMAGE_MAX_FILE_BYTES = 30 * 1024 * 1024
export const KLING_40_FAL_IMAGE_MIN_ASPECT_RATIO = 0.4
export const KLING_40_FAL_IMAGE_MAX_ASPECT_RATIO = 2.5

/** Reference videos (R2V) and edit source video share the same Fal video input bounds. */
export const KLING_40_FAL_VIDEO_MIN_SECONDS = 3
export const KLING_40_FAL_VIDEO_MAX_SECONDS = 30
/** Fal allows up to 30.05s; use with {@link VideoInputRestrictions.maxDurationToleranceSeconds}. */
export const KLING_40_FAL_VIDEO_MAX_DURATION_TOLERANCE_SECONDS = 0.05
export const KLING_40_FAL_VIDEO_MIN_DIMENSION_PX = 700
export const KLING_40_FAL_VIDEO_MAX_DIMENSION_PX = 4553
export const KLING_40_FAL_VIDEO_MAX_FILE_BYTES = 300 * 1024 * 1024
export const KLING_40_FAL_VIDEO_MIN_FPS = 23.9
export const KLING_40_FAL_VIDEO_MAX_FPS = 60.05
export const KLING_40_FAL_VIDEO_MIN_ASPECT_RATIO = 0.4
export const KLING_40_FAL_VIDEO_MAX_ASPECT_RATIO = 2.5

export const KLING_40_FAL_REF_IMAGES_MAX = 10
export const KLING_40_FAL_REF_VIDEOS_MAX = 5
export const KLING_40_FAL_REF_VIDEO_TOTAL_MAX_SECONDS = 30
export const KLING_40_FAL_ELEMENTS_MAX = 7

export const KLING_40_FAL_IMAGE_INPUT_RESTRICTIONS: ImageInputRestrictions = {
  minWidth: KLING_40_FAL_IMAGE_MIN_SIZE_PX,
  minHeight: KLING_40_FAL_IMAGE_MIN_SIZE_PX,
  maxFileSizeBytes: KLING_40_FAL_IMAGE_MAX_FILE_BYTES,
  minAspectRatioWidthOverHeight: KLING_40_FAL_IMAGE_MIN_ASPECT_RATIO,
  maxAspectRatioWidthOverHeight: KLING_40_FAL_IMAGE_MAX_ASPECT_RATIO,
}

/** Provider source clip (edit video_url or R2V video_urls item). */
export const KLING_40_FAL_PROVIDER_VIDEO_RESTRICTIONS: VideoInputRestrictions =
  {
    minDurationSeconds: KLING_40_FAL_VIDEO_MIN_SECONDS,
    maxDurationSeconds: KLING_40_FAL_VIDEO_MAX_SECONDS,
    maxDurationToleranceSeconds:
      KLING_40_FAL_VIDEO_MAX_DURATION_TOLERANCE_SECONDS,
    maxFileSizeBytes: KLING_40_FAL_VIDEO_MAX_FILE_BYTES,
    minWidth: KLING_40_FAL_VIDEO_MIN_DIMENSION_PX,
    minHeight: KLING_40_FAL_VIDEO_MIN_DIMENSION_PX,
    maxInputLongestSidePixels: KLING_40_FAL_VIDEO_MAX_DIMENSION_PX,
    minFrameRate: KLING_40_FAL_VIDEO_MIN_FPS,
    maxFrameRate: KLING_40_FAL_VIDEO_MAX_FPS,
    minAspectRatioWidthOverHeight: KLING_40_FAL_VIDEO_MIN_ASPECT_RATIO,
    maxAspectRatioWidthOverHeight: KLING_40_FAL_VIDEO_MAX_ASPECT_RATIO,
  }
