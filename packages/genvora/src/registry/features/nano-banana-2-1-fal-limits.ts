/**
 * Fal OpenAPI limits for Nano Banana 2.1.
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=google/nano-banana-2.1
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=google/nano-banana-2.1/edit
 *
 * Edit requires at least one of image_urls, video_url, or pdf_url.
 * OpenAPI leaves image_urls uncapped. The model guide allows up to 14 reference images.
 * A video file or PDF is downloaded inline and must be at most 15 MB.
 * A YouTube URL is passed through and is not downloaded.
 * Image byte and pixel limits are not published.
 * Seed is an integer with no published minimum or maximum.
 */

import type { VideoInputRestrictions } from '../types.js'

export const NANO_BANANA_21_PROMPT_MIN_LENGTH = 3
export const NANO_BANANA_21_PROMPT_MAX_LENGTH = 50000
export const NANO_BANANA_21_SYSTEM_PROMPT_MAX_LENGTH = 50000
export const NANO_BANANA_21_NUM_IMAGES_MIN = 1
export const NANO_BANANA_21_NUM_IMAGES_MAX = 4
export const NANO_BANANA_21_REF_IMAGES_MAX = 14
export const NANO_BANANA_21_CONTEXT_MAX_FILE_BYTES = 15 * 1024 * 1024

export const NanoBanana21Resolutions = ['1K', '2K', '4K'] as const
export type NanoBanana21Resolution = (typeof NanoBanana21Resolutions)[number]

export const NANO_BANANA_21_VIDEO_INPUT_RESTRICTIONS: VideoInputRestrictions = {
  maxFileSizeBytes: NANO_BANANA_21_CONTEXT_MAX_FILE_BYTES,
}
