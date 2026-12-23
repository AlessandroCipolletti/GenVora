/**
 * Fal OpenAPI limits for FLUX 3 Max.
 * Text: https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=blackforestlabs/flux-3-max/text-to-video
 * Image: https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=blackforestlabs/flux-3-max/image-to-video
 * Keyframes: https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=blackforestlabs/flux-3-max/keyframes-to-video
 * Prompt length is not capped. Image byte and pixel limits are not published. Images are PNG, JPEG, or WebP.
 */

export const FLUX_3_MAX_DURATION_MIN_SECONDS = 5
export const FLUX_3_MAX_DURATION_MAX_SECONDS = 20
export const FLUX_3_MAX_DEFAULT_DURATION_SECONDS = 5
export const FLUX_3_MAX_FPS = 24
export const FLUX_3_MAX_KEYFRAMES_MIN = 1
export const FLUX_3_MAX_KEYFRAMES_MAX = 10
export const FLUX_3_MAX_PROMPT_MIN_LENGTH = 1

/** Highest legal frame index for a clip. Fal allows `duration * 24`. */
export function flux3MaxMaxFrameIndex(durationSeconds: number): number {
  return durationSeconds * FLUX_3_MAX_FPS
}
