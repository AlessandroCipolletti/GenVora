/**
 * Fal OpenAPI limits for Seedance 2.6
 * (bytedance/seedance-2.6/text-to-video, image-to-video, reference-to-video).
 * Prompt max length is the Seedance family cap. The 2.6 schema does not publish one.
 */

import type { AudioInputRestrictions, ImageInputRestrictions, VideoInputRestrictions } from '../types.js'

export const SEEDANCE_26_PROMPT_MAX_LENGTH = 20000
export const SEEDANCE_26_DURATION_MIN_SECONDS = 4
export const SEEDANCE_26_DURATION_MAX_SECONDS = 30
export const SEEDANCE_26_DURATION_DEFAULT_SECONDS = 10
export const SEEDANCE_26_DURATION_AUTO = 'auto'

export const SEEDANCE_26_REF_IMAGES_MAX = 30
export const SEEDANCE_26_REF_VIDEOS_MAX = 10
export const SEEDANCE_26_REF_AUDIOS_MAX = 10
/** Images, videos, and audios together. */
export const SEEDANCE_26_REF_TOTAL_MAX = 50

export const SEEDANCE_26_REF_CLIP_MIN_SECONDS = 1.8
export const SEEDANCE_26_REF_CLIP_MAX_SECONDS = 30.2
export const SEEDANCE_26_REF_TOTAL_MAX_SECONDS = 30.2
export const SEEDANCE_26_REF_DURATION_TOLERANCE_SECONDS = 0.05

export const SEEDANCE_26_REF_IMAGE_MAX_FILE_BYTES = 30 * 1024 * 1024
export const SEEDANCE_26_REF_VIDEO_MAX_FILE_BYTES = 200 * 1024 * 1024
export const SEEDANCE_26_REF_AUDIO_MAX_FILE_BYTES = 15 * 1024 * 1024

export const SEEDANCE_26_REF_VIDEO_MIN_SIDE_PX = 300
export const SEEDANCE_26_REF_VIDEO_MAX_SIDE_PX = 6000
export const SEEDANCE_26_REF_VIDEO_MIN_ASPECT = 0.4
export const SEEDANCE_26_REF_VIDEO_MAX_ASPECT = 2.5
export const SEEDANCE_26_REF_VIDEO_MIN_FPS = 24
export const SEEDANCE_26_REF_VIDEO_MAX_FPS = 60

export const SEEDANCE_26_IMAGE_INPUT_RESTRICTIONS: ImageInputRestrictions = {
  maxFileSizeBytes: SEEDANCE_26_REF_IMAGE_MAX_FILE_BYTES,
}

export const SEEDANCE_26_VIDEO_INPUT_RESTRICTIONS: VideoInputRestrictions = {
  minDurationSeconds: SEEDANCE_26_REF_CLIP_MIN_SECONDS,
  maxDurationSeconds: SEEDANCE_26_REF_CLIP_MAX_SECONDS,
  maxDurationToleranceSeconds: SEEDANCE_26_REF_DURATION_TOLERANCE_SECONDS,
  maxFileSizeBytes: SEEDANCE_26_REF_VIDEO_MAX_FILE_BYTES,
  minWidth: SEEDANCE_26_REF_VIDEO_MIN_SIDE_PX,
  minHeight: SEEDANCE_26_REF_VIDEO_MIN_SIDE_PX,
  maxInputLongestSidePixels: SEEDANCE_26_REF_VIDEO_MAX_SIDE_PX,
  minAspectRatioWidthOverHeight: SEEDANCE_26_REF_VIDEO_MIN_ASPECT,
  maxAspectRatioWidthOverHeight: SEEDANCE_26_REF_VIDEO_MAX_ASPECT,
  minFrameRate: SEEDANCE_26_REF_VIDEO_MIN_FPS,
  maxFrameRate: SEEDANCE_26_REF_VIDEO_MAX_FPS,
}

export const SEEDANCE_26_AUDIO_INPUT_RESTRICTIONS: AudioInputRestrictions = {
  minDurationSeconds: SEEDANCE_26_REF_CLIP_MIN_SECONDS,
  maxDurationSeconds: SEEDANCE_26_REF_CLIP_MAX_SECONDS,
  maxFileSizeBytes: SEEDANCE_26_REF_AUDIO_MAX_FILE_BYTES,
}
