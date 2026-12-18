/**
 * Fal OpenAPI limits for PixVerse V7 (pixverse/v7/*).
 * Source: https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=pixverse/v7/text-to-video
 * and the image-to-video and reference-to-video specs.
 */

import type { AudioInputRestrictions, VideoInputRestrictions } from '../types.js'

export const PIXVERSE_V7_FAL_PROMPT_MAX_LENGTH = 20000
export const PIXVERSE_V7_FAL_DURATION_MIN_SECONDS = 3
export const PIXVERSE_V7_FAL_DURATION_MAX_SECONDS = 60
export const PIXVERSE_V7_FAL_DURATION_DEFAULT_SECONDS = 5

export const PIXVERSE_V7_FAL_REF_IMAGES_MAX = 30
export const PIXVERSE_V7_FAL_REF_VIDEOS_MAX = 5
export const PIXVERSE_V7_FAL_REF_AUDIOS_MAX = 5

export const PIXVERSE_V7_FAL_REF_CLIP_MIN_SECONDS = 3
export const PIXVERSE_V7_FAL_REF_CLIP_MAX_SECONDS = 30
export const PIXVERSE_V7_FAL_REF_TOTAL_MAX_SECONDS = 30
export const PIXVERSE_V7_FAL_REF_DURATION_TOLERANCE_SECONDS = 0.05

export const PIXVERSE_V7_FAL_REF_VIDEO_MAX_FILE_BYTES = 50 * 1024 * 1024
export const PIXVERSE_V7_FAL_REF_VIDEO_MAX_SIDE_PX = 1920
export const PIXVERSE_V7_FAL_REF_AUDIO_MAX_FILE_BYTES = 15 * 1024 * 1024

export const PIXVERSE_V7_FAL_VIDEO_INPUT_RESTRICTIONS: VideoInputRestrictions = {
  minDurationSeconds: PIXVERSE_V7_FAL_REF_CLIP_MIN_SECONDS,
  maxDurationSeconds: PIXVERSE_V7_FAL_REF_CLIP_MAX_SECONDS,
  maxDurationToleranceSeconds: PIXVERSE_V7_FAL_REF_DURATION_TOLERANCE_SECONDS,
  maxFileSizeBytes: PIXVERSE_V7_FAL_REF_VIDEO_MAX_FILE_BYTES,
  maxInputLongestSidePixels: PIXVERSE_V7_FAL_REF_VIDEO_MAX_SIDE_PX,
}

export const PIXVERSE_V7_FAL_AUDIO_INPUT_RESTRICTIONS: AudioInputRestrictions = {
  minDurationSeconds: PIXVERSE_V7_FAL_REF_CLIP_MIN_SECONDS,
  maxDurationSeconds: PIXVERSE_V7_FAL_REF_CLIP_MAX_SECONDS,
  maxFileSizeBytes: PIXVERSE_V7_FAL_REF_AUDIO_MAX_FILE_BYTES,
}
