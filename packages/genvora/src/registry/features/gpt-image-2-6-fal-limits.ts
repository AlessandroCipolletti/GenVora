/**
 * Fal OpenAPI limits for GPT Image 2.6.
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=openai/gpt-image-2.6/flare/text-to-image
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=openai/gpt-image-2.6/flare/edit
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=openai/gpt-image-2.6/sunburst/text-to-image
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=openai/gpt-image-2.6/sunburst/edit
 *
 * Flare and Sunburst share one API surface. Text-to-image requires prompt.
 * Edit requires prompt and image_urls, max 16.
 * Prompt length is 1–32,000 characters.
 * num_images is an integer 1–10, default 1, and must be 1 for SVG.
 * output_compression is an integer 0–100 and is only valid for jpeg or webp.
 * Text-to-image output_format is jpeg, png, webp, gif, or svg. Edit has no svg.
 * GIF frame_count is 2–16, default 9. frame_duration_ms is 20–2000, default 200, rounded to 10 ms.
 * SVG svg_model defaults to gpt-6-astra.
 * Concrete image_size sides must be multiples of 16, max edge 3840, aspect <= 3:1,
 * and total pixels between 655,360 and 8,294,400.
 * GIF frames share a request pixel budget. Fal does not publish that budget as a number.
 * Mask and markup are edit-only and cannot be combined.
 * Markup must match the first reference image dimensions.
 * Image byte limits for edit references are not published.
 */

export const GPT_IMAGE_26_PROMPT_MIN_LENGTH = 1
export const GPT_IMAGE_26_PROMPT_MAX_LENGTH = 32000
export const GPT_IMAGE_26_NUM_IMAGES_MIN = 1
export const GPT_IMAGE_26_NUM_IMAGES_MAX = 10
export const GPT_IMAGE_26_REF_IMAGES_MAX = 16
export const GPT_IMAGE_26_COMPRESSION_MIN = 0
export const GPT_IMAGE_26_COMPRESSION_MAX = 100
export const GPT_IMAGE_26_FRAME_COUNT_MIN = 2
export const GPT_IMAGE_26_FRAME_COUNT_MAX = 16
export const GPT_IMAGE_26_FRAME_COUNT_DEFAULT = 9
export const GPT_IMAGE_26_FRAME_DURATION_MIN = 20
export const GPT_IMAGE_26_FRAME_DURATION_MAX = 2000
export const GPT_IMAGE_26_FRAME_DURATION_DEFAULT = 200
export const GPT_IMAGE_26_SIDE_MULTIPLE = 16
export const GPT_IMAGE_26_MAX_EDGE = 3840
export const GPT_IMAGE_26_MAX_ASPECT = 3
export const GPT_IMAGE_26_MIN_PIXELS = 655_360
export const GPT_IMAGE_26_MAX_PIXELS = 8_294_400

export const GptImage26SizePresets = [
  'square_hd',
  'square',
  'portrait_4_3',
  'portrait_16_9',
  'landscape_4_3',
  'landscape_16_9',
  'auto',
] as const
export type GptImage26SizePreset = (typeof GptImage26SizePresets)[number]

export const GPT_IMAGE_26_PRESET_DIMENSIONS: Record<
  Exclude<GptImage26SizePreset, 'auto'>,
  { width: number; height: number }
> = {
  square_hd: { width: 1024, height: 1024 },
  square: { width: 1024, height: 1024 },
  portrait_4_3: { width: 768, height: 1024 },
  portrait_16_9: { width: 864, height: 1536 },
  landscape_4_3: { width: 1024, height: 768 },
  landscape_16_9: { width: 1536, height: 864 },
}

export function gptImage26ConcreteSizeIssue(width: number, height: number): string | undefined {
  if (width <= 0 || height <= 0) {
    return 'Width and height must be positive integers'
  }
  if (width % GPT_IMAGE_26_SIDE_MULTIPLE !== 0 || height % GPT_IMAGE_26_SIDE_MULTIPLE !== 0) {
    return 'Width and height must be multiples of 16'
  }
  if (width > GPT_IMAGE_26_MAX_EDGE || height > GPT_IMAGE_26_MAX_EDGE) {
    return 'The long edge cannot exceed 3840 pixels'
  }
  const aspect = Math.max(width, height) / Math.min(width, height)
  if (aspect > GPT_IMAGE_26_MAX_ASPECT) {
    return 'Aspect ratio cannot exceed 3:1'
  }
  const pixels = width * height
  if (pixels < GPT_IMAGE_26_MIN_PIXELS || pixels > GPT_IMAGE_26_MAX_PIXELS) {
    return 'Total pixels must be between 655360 and 8294400'
  }
  return undefined
}
