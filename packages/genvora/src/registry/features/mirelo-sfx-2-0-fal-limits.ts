/**
 * Fal OpenAPI limits for Mirelo SFX 2.0.
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=mirelo-ai/sfx2.0/text-to-audio
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=mirelo-ai/sfx2.0/video-to-audio
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=mirelo-ai/sfx2.0/video-to-video
 *
 * Text-to-audio requires prompt, 1 to 2,000 characters. Duration is 0.1 to 600 seconds, default 30.
 * Video-to-audio and video-to-video require video_url. Duration is 1 to 600 seconds, default 10,
 * and Fal clamps it to the video length. A video shorter than 1 second answers 400.
 * video_url may be an http(s) URL or a base64 data URI up to 8 MB.
 * Optional text_prompt is at most 2,000 characters. negative_prompt is at most 1,000.
 * num_samples is 1 to 4, default 2, and billed per sample.
 * Seed is an integer. -1 or unset is random. Fal publishes maxima above Number.MAX_SAFE_INTEGER,
 * so the library accepts -1 through Number.MAX_SAFE_INTEGER.
 * Audio outputs use wav, mp3, aac, or flac. Default wav.
 * mp3 bitrate is one of 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320.
 * aac bitrate is 32 to 256. Bitrate is refused with wav or flac.
 * preserve_speech defaults true on the video endpoints. return_speech defaults false and exists
 * only on video-to-audio.
 */

import type { VideoInputRestrictions } from '../types.js'

export const MIRELO_SFX_20_PROMPT_MIN_LENGTH = 1
export const MIRELO_SFX_20_PROMPT_MAX_LENGTH = 2000
export const MIRELO_SFX_20_NEGATIVE_PROMPT_MAX_LENGTH = 1000
export const MIRELO_SFX_20_TEXT_DURATION_MIN = 0.1
export const MIRELO_SFX_20_TEXT_DURATION_MAX = 600
export const MIRELO_SFX_20_TEXT_DURATION_DEFAULT = 30
export const MIRELO_SFX_20_VIDEO_DURATION_MIN = 1
export const MIRELO_SFX_20_VIDEO_DURATION_MAX = 600
export const MIRELO_SFX_20_VIDEO_DURATION_DEFAULT = 10
export const MIRELO_SFX_20_VIDEO_MIN_SECONDS = 1
export const MIRELO_SFX_20_VIDEO_MAX_FILE_BYTES = 8 * 1024 * 1024
export const MIRELO_SFX_20_NUM_SAMPLES_MIN = 1
export const MIRELO_SFX_20_NUM_SAMPLES_MAX = 4
export const MIRELO_SFX_20_NUM_SAMPLES_DEFAULT = 2
export const MIRELO_SFX_20_SEED_MIN = -1
export const MIRELO_SFX_20_SEED_MAX = Number.MAX_SAFE_INTEGER
export const MIRELO_SFX_20_AAC_BITRATE_MIN = 32
export const MIRELO_SFX_20_AAC_BITRATE_MAX = 256

export const MireloSfx20Mp3Bitrates = [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] as const

export const MIRELO_SFX_20_VIDEO_INPUT_RESTRICTIONS: VideoInputRestrictions = {
  minDurationSeconds: MIRELO_SFX_20_VIDEO_MIN_SECONDS,
  maxFileSizeBytes: MIRELO_SFX_20_VIDEO_MAX_FILE_BYTES,
}

export function mireloSfx20DurationBounds(mode: 'text-to-audio' | 'video-to-audio' | 'video-to-video'): {
  min: number
  max: number
  fallback: number
} {
  if (mode === 'text-to-audio') {
    return {
      min: MIRELO_SFX_20_TEXT_DURATION_MIN,
      max: MIRELO_SFX_20_TEXT_DURATION_MAX,
      fallback: MIRELO_SFX_20_TEXT_DURATION_DEFAULT,
    }
  }
  return {
    min: MIRELO_SFX_20_VIDEO_DURATION_MIN,
    max: MIRELO_SFX_20_VIDEO_DURATION_MAX,
    fallback: MIRELO_SFX_20_VIDEO_DURATION_DEFAULT,
  }
}
