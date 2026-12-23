/**
 * Fal OpenAPI limits for LTX 2.5 audio-to-video.
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=lightricks/ltx-2.5/audio-to-video/pro
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=lightricks/ltx-2.5/audio-to-video/fast
 *
 * audio_url is required. Duration must be between 2 and 20 seconds.
 * Pro models support a maximum of 10 seconds.
 * OpenAPI requires only audio_url. Official examples submit audio_url alone.
 * Field docs also say prompt is required when image_url is missing. The library follows
 * the OpenAPI required list and the official examples, so audio alone is enough.
 * Prompt is 1 to 5,000 characters when set. image_url is an optional first frame.
 * When image_url is provided, prompt describes how the image should be animated.
 * aspect_ratio is auto, 16:9, or 9:16. Default auto.
 * Playground audio types: mp3, ogg, wav, m4a, aac.
 * Playground image types: jpg, jpeg, png, webp, gif, avif, heic, heif.
 * Image and audio byte limits are not published.
 */

import type { AudioInputRestrictions } from '../types.js'

export const LTX_25_A2V_AUDIO_MIN_SECONDS = 2
export const LTX_25_A2V_AUDIO_MAX_SECONDS = 20
export const LTX_25_A2V_PRO_AUDIO_MAX_SECONDS = 10
export const LTX_25_A2V_PROMPT_MIN_LENGTH = 1
export const LTX_25_A2V_PROMPT_MAX_LENGTH = 5000

export const LTX_25_A2V_AUDIO_INPUT_RESTRICTIONS: AudioInputRestrictions = {
  minDurationSeconds: LTX_25_A2V_AUDIO_MIN_SECONDS,
  maxDurationSeconds: LTX_25_A2V_AUDIO_MAX_SECONDS,
}

export function ltx25AudioToVideoMaxSeconds(variant: 'pro' | 'fast'): number {
  return variant === 'pro' ? LTX_25_A2V_PRO_AUDIO_MAX_SECONDS : LTX_25_A2V_AUDIO_MAX_SECONDS
}
