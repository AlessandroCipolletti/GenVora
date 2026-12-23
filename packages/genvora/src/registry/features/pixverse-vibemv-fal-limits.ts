/**
 * Fal OpenAPI limits for PixVerse VibeMV.
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=pixverse/music-video/vibemv
 * Audio is MP3 or WAV, 10 seconds to 6 minutes. Image byte and pixel limits are not published.
 * Lyrics max length is 5000. Style image is used only with the Custom style.
 */

import type { AudioInputRestrictions } from '../types.js'

export const PIXVERSE_VIBEMV_AUDIO_MIN_SECONDS = 10
export const PIXVERSE_VIBEMV_AUDIO_MAX_SECONDS = 360
export const PIXVERSE_VIBEMV_LYRICS_MAX_LENGTH = 5000

export const PIXVERSE_VIBEMV_AUDIO_INPUT_RESTRICTIONS: AudioInputRestrictions = {
  minDurationSeconds: PIXVERSE_VIBEMV_AUDIO_MIN_SECONDS,
  maxDurationSeconds: PIXVERSE_VIBEMV_AUDIO_MAX_SECONDS,
}
