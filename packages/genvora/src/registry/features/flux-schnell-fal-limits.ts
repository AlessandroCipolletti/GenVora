/**
 * Fal OpenAPI limits for FLUX.1 [schnell].
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=fal-ai/flux/schnell
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=fal-ai/flux/schnell/redux
 * Aliases with the same schemas: fal-ai/flux-1/schnell and fal-ai/flux-1/schnell/redux.
 * Canonical Redux is billed at $0.025 per megapixel. The flux-1 Redux alias page lists $0.003.
 * GenVora submits the canonical ids and quotes those canonical list prices.
 *
 * Text-to-image requires prompt. Redux requires image_url and has no prompt field.
 * num_inference_steps is an integer 1–12, default 4.
 * num_images is an integer 1–4, default 1.
 * guidance_scale is a number 1–20, default 3.5, text-to-image only.
 * Custom image_size sides are integers 1–14142.
 * Preset dimensions come from Fal common model arguments.
 * Prompt length, image byte, and image pixel limits are not published.
 * Seed is an integer with no published minimum or maximum.
 */

export const FLUX_SCHNELL_PROMPT_MIN_LENGTH = 1
export const FLUX_SCHNELL_STEPS_MIN = 1
export const FLUX_SCHNELL_STEPS_MAX = 12
export const FLUX_SCHNELL_STEPS_DEFAULT = 4
export const FLUX_SCHNELL_NUM_IMAGES_MIN = 1
export const FLUX_SCHNELL_NUM_IMAGES_MAX = 4
export const FLUX_SCHNELL_GUIDANCE_MIN = 1
export const FLUX_SCHNELL_GUIDANCE_MAX = 20
export const FLUX_SCHNELL_GUIDANCE_DEFAULT = 3.5
export const FLUX_SCHNELL_SIDE_MIN = 1
export const FLUX_SCHNELL_SIDE_MAX = 14142

export const FluxSchnellSizePresets = [
  'square_hd',
  'square',
  'portrait_4_3',
  'portrait_16_9',
  'landscape_4_3',
  'landscape_16_9',
] as const
export type FluxSchnellSizePreset = (typeof FluxSchnellSizePresets)[number]

export const FLUX_SCHNELL_PRESET_DIMENSIONS: Record<FluxSchnellSizePreset, { width: number; height: number }> = {
  square_hd: { width: 1024, height: 1024 },
  square: { width: 512, height: 512 },
  portrait_4_3: { width: 768, height: 1024 },
  portrait_16_9: { width: 576, height: 1024 },
  landscape_4_3: { width: 1024, height: 768 },
  landscape_16_9: { width: 1024, height: 576 },
}
