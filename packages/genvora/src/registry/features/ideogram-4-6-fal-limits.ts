/**
 * Fal OpenAPI limits for Ideogram 4.6.
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=ideogram/v4.6
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=ideogram/v4.6/edit
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=ideogram/v4.6/layerize
 *
 * Text-to-image requires prompt. Edit requires prompt and image_url.
 * Layerize requires image_url. Layerize prompt is optional, 1–2048 if set.
 * Prompt length for generate and edit is 1–10,000 characters.
 * num_images is an integer 1–8, default 1.
 * quality is very_low, low, medium, or high. Default medium.
 * very_low renders at most 2K and rejects an explicit image_size larger than 2048×2048 in area.
 * image_size default auto. Named presets use standard fal dimensions.
 * Explicit dimensions: at least 256 per side, multiples of 32, at most 4096 per side,
 * aspect ratio within 1:6 and 6:1. Outputs larger than 2048×2048 in area bill at 4K.
 * The 2K tier covers up to 4,194,304 pixels.
 * Edit reference_image_urls max 4, or 3 when a mask is present.
 * Mask must match source dimensions. Black edits, white preserves.
 * Only unmasked regular edits accept named presets or custom sizes.
 * context_window auto requires a mask and high precision.
 * context_window_box requires high precision, cannot combine with auto,
 * sides at least 256, area at most 4,194,304, aspect within 1:6 and 6:1.
 * Layerize image is JPEG, PNG, or WebP, up to 50 MB.
 * Seed is an integer with no published minimum or maximum.
 * Image byte limits for edit references are not published.
 */

export const IDEOGRAM_46_PROMPT_MIN_LENGTH = 1
export const IDEOGRAM_46_PROMPT_MAX_LENGTH = 10_000
export const IDEOGRAM_46_LAYERIZE_PROMPT_MAX_LENGTH = 2048
export const IDEOGRAM_46_NUM_IMAGES_MIN = 1
export const IDEOGRAM_46_NUM_IMAGES_MAX = 8
export const IDEOGRAM_46_REF_IMAGES_MAX = 4
export const IDEOGRAM_46_REF_IMAGES_WITH_MASK_MAX = 3
export const IDEOGRAM_46_SIDE_MIN = 256
export const IDEOGRAM_46_SIDE_MAX = 4096
export const IDEOGRAM_46_SIDE_MULTIPLE = 32
export const IDEOGRAM_46_MAX_ASPECT = 6
export const IDEOGRAM_46_TWO_K_PIXELS = 4_194_304
export const IDEOGRAM_46_LAYERIZE_MAX_FILE_BYTES = 50 * 1024 * 1024
export const IDEOGRAM_46_CONTEXT_BOX_SIDE_MIN = 256
export const IDEOGRAM_46_CONTEXT_BOX_MAX_PIXELS = 4_194_304

export const Ideogram46SizePresets = [
  'auto',
  'square_hd',
  'square',
  'portrait_4_3',
  'portrait_16_9',
  'landscape_4_3',
  'landscape_16_9',
] as const
export type Ideogram46SizePreset = (typeof Ideogram46SizePresets)[number]

export const IDEOGRAM_46_PRESET_DIMENSIONS: Record<
  Exclude<Ideogram46SizePreset, 'auto'>,
  { width: number; height: number }
> = {
  square_hd: { width: 1024, height: 1024 },
  square: { width: 512, height: 512 },
  portrait_4_3: { width: 768, height: 1024 },
  portrait_16_9: { width: 576, height: 1024 },
  landscape_4_3: { width: 1024, height: 768 },
  landscape_16_9: { width: 1024, height: 576 },
}

export function ideogram46ConcreteSizeIssue(width: number, height: number): string | undefined {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) {
    return 'Width and height must be positive integers'
  }
  if (width < IDEOGRAM_46_SIDE_MIN || height < IDEOGRAM_46_SIDE_MIN) {
    return 'Width and height must be at least 256 pixels'
  }
  if (width % IDEOGRAM_46_SIDE_MULTIPLE !== 0 || height % IDEOGRAM_46_SIDE_MULTIPLE !== 0) {
    return 'Width and height must be multiples of 32'
  }
  if (width > IDEOGRAM_46_SIDE_MAX || height > IDEOGRAM_46_SIDE_MAX) {
    return 'Width and height cannot exceed 4096 pixels'
  }
  const aspect = Math.max(width, height) / Math.min(width, height)
  if (aspect > IDEOGRAM_46_MAX_ASPECT) {
    return 'Aspect ratio must stay within 1:6 and 6:1'
  }
  return undefined
}

export function ideogram46ContextBoxIssue(
  xMin: number,
  yMin: number,
  xMax: number,
  yMax: number,
): string | undefined {
  if (
    !Number.isSafeInteger(xMin) ||
    !Number.isSafeInteger(yMin) ||
    !Number.isSafeInteger(xMax) ||
    !Number.isSafeInteger(yMax)
  ) {
    return 'Context window box coordinates must be integers'
  }
  if (xMin < 0 || yMin < 0 || xMax < 0 || yMax < 0) {
    return 'Context window box coordinates cannot be negative'
  }
  if (xMax <= xMin || yMax <= yMin) {
    return 'Context window box needs exclusive max edges after the min edges'
  }
  const width = xMax - xMin
  const height = yMax - yMin
  if (width < IDEOGRAM_46_CONTEXT_BOX_SIDE_MIN || height < IDEOGRAM_46_CONTEXT_BOX_SIDE_MIN) {
    return 'Context window box must measure at least 256 pixels per side'
  }
  if (width * height > IDEOGRAM_46_CONTEXT_BOX_MAX_PIXELS) {
    return 'Context window box cannot cover more than 4,194,304 pixels'
  }
  const aspect = Math.max(width, height) / Math.min(width, height)
  if (aspect > IDEOGRAM_46_MAX_ASPECT) {
    return 'Context window box aspect ratio must stay within 1:6 and 6:1'
  }
  return undefined
}
