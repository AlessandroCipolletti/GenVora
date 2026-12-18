/**
 * Fal OpenAPI limits for HappyWan (alibaba/happy-wan/*, not Prime).
 */

import type { AudioInputRestrictions, VideoInputRestrictions } from '../types.js'

export const HAPPY_WAN_PROMPT_MAX_LENGTH = 25000
export const HAPPY_WAN_DURATION_MIN_SECONDS = 2
export const HAPPY_WAN_DURATION_MAX_SECONDS = 45
export const HAPPY_WAN_DURATION_DEFAULT_SECONDS = 5

export const HAPPY_WAN_REF_IMAGES_MAX = 50
export const HAPPY_WAN_REF_VIDEOS_MAX = 10
export const HAPPY_WAN_REF_AUDIOS_MAX = 10
export const HAPPY_WAN_EDIT_REF_VIDEOS_MAX = 9

export const HAPPY_WAN_REF_CLIP_MIN_SECONDS = 2
export const HAPPY_WAN_REF_CLIP_MAX_SECONDS = 45
export const HAPPY_WAN_REF_TOTAL_MAX_SECONDS = 45
export const HAPPY_WAN_REF_VIDEO_MIN_FPS = 24
export const HAPPY_WAN_REF_VIDEO_MAX_FPS = 60
export const HAPPY_WAN_REF_VIDEO_MAX_FILE_BYTES = 100 * 1024 * 1024
export const HAPPY_WAN_REF_AUDIO_MAX_FILE_BYTES = 15 * 1024 * 1024
export const HAPPY_WAN_REF_DURATION_TOLERANCE_SECONDS = 0.05

export const HAPPY_WAN_VIDEO_INPUT_RESTRICTIONS: VideoInputRestrictions = {
  minDurationSeconds: HAPPY_WAN_REF_CLIP_MIN_SECONDS,
  maxDurationSeconds: HAPPY_WAN_REF_CLIP_MAX_SECONDS,
  maxDurationToleranceSeconds: HAPPY_WAN_REF_DURATION_TOLERANCE_SECONDS,
  maxFileSizeBytes: HAPPY_WAN_REF_VIDEO_MAX_FILE_BYTES,
  minFrameRate: HAPPY_WAN_REF_VIDEO_MIN_FPS,
  maxFrameRate: HAPPY_WAN_REF_VIDEO_MAX_FPS,
}

export const HAPPY_WAN_AUDIO_INPUT_RESTRICTIONS: AudioInputRestrictions = {
  minDurationSeconds: HAPPY_WAN_REF_CLIP_MIN_SECONDS,
  maxDurationSeconds: HAPPY_WAN_REF_CLIP_MAX_SECONDS,
  maxFileSizeBytes: HAPPY_WAN_REF_AUDIO_MAX_FILE_BYTES,
}