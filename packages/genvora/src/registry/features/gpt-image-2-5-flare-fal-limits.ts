/**
 * Fal OpenAPI limits for GPT Image 2.5 Flare.
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=openai/gpt-image-2.5/flare/text-to-image
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=openai/gpt-image-2.5/flare/edit
 *
 * Text-to-image requires prompt. Edit requires prompt and image_urls, max 16.
 * Prompt length is 1–32,000 characters.
 * num_images is an integer 1–10, default 1.
 * output_compression is an integer 0–100 and is only valid for jpeg or webp.
 * Concrete image_size sides must be multiples of 16, max edge 3840, aspect <= 3:1,
 * and total pixels between 655,360 and 8,294,400.
 * OpenAPI ImageSize also allows 1–14142; the model-page concrete-size rules are tighter and win.
 * Preset pixels: Fal playground resolves landscape_4_3 to 1024×768. The other GPT Image 2.5
 * presets use sizes that stay inside the published concrete-size envelope.
 * Image byte and pixel limits for edit references are not published.
 * Mask is edit-only. White marks regions to edit and black marks regions to keep.
 */

export const GPT_IMAGE_25_FLARE_PROMPT_MIN_LENGTH = 1
export const GPT_IMAGE_25_FLARE_PROMPT_MAX_LENGTH = 32000
export const GPT_IMAGE_25_FLARE_NUM_IMAGES_MIN = 1
export const GPT_IMAGE_25_FLARE_NUM_IMAGES_MAX = 10
export const GPT_IMAGE_25_FLARE_REF_IMAGES_MAX = 16
export const GPT_IMAGE_25_FLARE_COMPRESSION_MIN = 0
export const GPT_IMAGE_25_FLARE_COMPRESSION_MAX = 100
export const GPT_IMAGE_25_FLARE_SIDE_MULTIPLE = 16
export const GPT_IMAGE_25_FLARE_MAX_EDGE = 3840
export const GPT_IMAGE_25_FLARE_MAX_ASPECT = 3
export const GPT_IMAGE_25_FLARE_MIN_PIXELS = 655_360
export const GPT_IMAGE_25_FLARE_MAX_PIXELS = 8_294_400

export const GptImage25FlareSizePresets = [
  'square_hd',
  'square',
  'portrait_4_3',
  'portrait_16_9',
  'landscape_4_3',
  'landscape_16_9',
  'auto',
] as const
export type GptImage25FlareSizePreset = (typeof GptImage25FlareSizePresets)[number]

export const GPT_IMAGE_25_FLARE_PRESET_DIMENSIONS: Record<
  Exclude<GptImage25FlareSizePreset, 'auto'>,
  { width: number; height: number }
> = {
  square_hd: { width: 1024, height: 1024 },
  square: { width: 1024, height: 1024 },
  portrait_4_3: { width: 768, height: 1024 },
  portrait_16_9: { width: 864, height: 1536 },
  landscape_4_3: { width: 1024, height: 768 },
  landscape_16_9: { width: 1536, height: 864 },
}

export function gptImage25FlareConcreteSizeIssue(width: number, height: number): string | undefined {
  if (width <= 0 || height <= 0) {
    return 'Width and height must be positive integers'
  }
  if (width % GPT_IMAGE_25_FLARE_SIDE_MULTIPLE !== 0 || height % GPT_IMAGE_25_FLARE_SIDE_MULTIPLE !== 0) {
    return 'Width and height must be multiples of 16'
  }
  if (width > GPT_IMAGE_25_FLARE_MAX_EDGE || height > GPT_IMAGE_25_FLARE_MAX_EDGE) {
    return 'The long edge cannot exceed 3840 pixels'
  }
  const aspect = Math.max(width, height) / Math.min(width, height)
  if (aspect > GPT_IMAGE_25_FLARE_MAX_ASPECT) {
    return 'Aspect ratio cannot exceed 3:1'
  }
  const pixels = width * height
  if (pixels < GPT_IMAGE_25_FLARE_MIN_PIXELS || pixels > GPT_IMAGE_25_FLARE_MAX_PIXELS) {
    return 'Total pixels must be between 655360 and 8294400'
  }
  return undefined
}
