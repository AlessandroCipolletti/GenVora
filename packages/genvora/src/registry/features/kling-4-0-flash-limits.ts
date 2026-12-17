/**
 * Fal OpenAPI limits for Kling 4.0 Flash endpoints (kling/v4/flash/*).
 * Source: https://fal.ai/models/kling/v4/flash/…/api and the fal OpenAPI schemas.
 * Image/video file bounds match Kling 4.0 ({@link ./kling-4-0-fal-limits}).
 */

import {
  KLING_40_FAL_IMAGE_INPUT_RESTRICTIONS,
  KLING_40_FAL_PROMPT_MAX_LENGTH,
  KLING_40_FAL_REF_IMAGES_MAX,
  KLING_40_FAL_REF_VIDEOS_MAX,
} from './kling-4-0-fal-limits.js'

export const KLING_40_FLASH_FAL_PROMPT_MAX_LENGTH =
  KLING_40_FAL_PROMPT_MAX_LENGTH
export const KLING_40_FLASH_FAL_IMAGE_INPUT_RESTRICTIONS =
  KLING_40_FAL_IMAGE_INPUT_RESTRICTIONS

/** Output duration (T2V, I2V, R2V). */
export const KLING_40_FLASH_FAL_DURATION_MIN_SECONDS = 3
export const KLING_40_FLASH_FAL_DURATION_MAX_SECONDS = 20

/** R2V: up to 10 reference images and 5 reference videos. */
export const KLING_40_FLASH_FAL_REF_IMAGES_MAX = KLING_40_FAL_REF_IMAGES_MAX
export const KLING_40_FLASH_FAL_REF_VIDEOS_MAX = KLING_40_FAL_REF_VIDEOS_MAX

/** R2V reference videos: 3–20 s each, 20 s combined. */
export const KLING_40_FLASH_FAL_REF_VIDEO_MIN_SECONDS = 3
export const KLING_40_FLASH_FAL_REF_VIDEO_MAX_SECONDS = 20
export const KLING_40_FLASH_FAL_REF_VIDEO_TOTAL_MAX_SECONDS = 20
