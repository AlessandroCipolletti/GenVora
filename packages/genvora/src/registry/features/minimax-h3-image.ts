import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import { computeImageSizeFromAspectRatioAndPixels } from '../falImageSize.js'
import type { GenerationFeatureConfig } from '../types.js'
import {
  NanoBananaProAspectRatioSchema,
  NanoBananaProAspectRatios,
} from './nano-banana-pro.js'

// ─── Fal endpoints ──────────────────────────────────────────────────────────

export const MINIMAX_H3_IMAGE_FAL_MODEL_TEXT_TO_IMAGE =
  'minimax/h3-image/text-to-image'
export const MINIMAX_H3_IMAGE_FAL_MODEL_EDIT = 'minimax/h3-image/edit'

// ─── Limits (fal schema + MiniMax platform docs) ────────────────────────────

/** MiniMax prompt cap (Unicode characters). Fal does not restate it. */
export const MINIMAX_H3_IMAGE_PROMPT_MAX_LENGTH = 32000

/** Fal edit: at most 16 reference images. */
export const MINIMAX_H3_IMAGE_REF_IMAGES_MAX = 16

/** Fal edit: each reference image side must be 128–8192 px. */
const MINIMAX_H3_IMAGE_REF_MIN_DIMENSION_PX = 128
const MINIMAX_H3_IMAGE_REF_MAX_DIMENSION_PX = 8192

/** Fal `image_size` area bounds (inclusive) and 3:1 aspect-ratio cap. */
export const MINIMAX_H3_IMAGE_MIN_TOTAL_PIXELS = 655_360
export const MINIMAX_H3_IMAGE_MAX_TOTAL_PIXELS = 20_000_000

/** MiniMax renders output on a 32 px grid (one image token per 32×32 px). */
const MINIMAX_H3_IMAGE_SIZE_MULTIPLE_PX = 32

/** Fal `output_format` — always PNG; not exposed in node params. */
const MINIMAX_H3_IMAGE_OUTPUT_FORMAT = 'png'

// ─── Params ─────────────────────────────────────────────────────────────────

export const MinimaxH3ImageResolutions = ['1K', '2K', '4K'] as const
export const MinimaxH3ImageResolutionSchema = z.enum(MinimaxH3ImageResolutions)
export type MinimaxH3ImageResolution = z.infer<
  typeof MinimaxH3ImageResolutionSchema
>
export const MINIMAX_H3_IMAGE_DEFAULT_RESOLUTION: MinimaxH3ImageResolution =
  '2K'

/** Target output area per resolution (matches MiniMax `area` 1K / 2K / 4K). */
export const MINIMAX_H3_IMAGE_TARGET_PIXELS: Record<
  MinimaxH3ImageResolution,
  number
> = {
  '1K': 1024 * 1024,
  '2K': 2048 * 2048,
  '4K': 4096 * 4096,
}

/** Text-to-image aspect ratios (all inside the 1:3–3:1 API range). */
export const MinimaxH3ImageAspectRatiosTextToImage = NanoBananaProAspectRatios

/** Edit adds `auto`: keeps the first reference image's aspect ratio (2K area). */
export const MinimaxH3ImageAspectRatiosEdit = [
  ...NanoBananaProAspectRatios,
  'auto',
] as const

export const MinimaxH3ImageAspectRatioSchema = z.union([
  NanoBananaProAspectRatioSchema,
  z.literal('auto'),
])
export type MinimaxH3ImageAspectRatio = z.infer<
  typeof MinimaxH3ImageAspectRatioSchema
>

export const MinimaxH3ImageParamsSchema = z.object({
  aspectRatio: MinimaxH3ImageAspectRatioSchema.default('9:16'),
  resolution: MinimaxH3ImageResolutionSchema.default(
    MINIMAX_H3_IMAGE_DEFAULT_RESOLUTION,
  ),
})
export type MinimaxH3ImageParams = z.infer<typeof MinimaxH3ImageParamsSchema>

export const MinimaxH3ImageGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(MINIMAX_H3_IMAGE_PROMPT_MAX_LENGTH),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(MINIMAX_H3_IMAGE_REF_IMAGES_MAX)
    .optional(),
  aspectRatio: MinimaxH3ImageAspectRatioSchema.default('9:16'),
  resolution: MinimaxH3ImageResolutionSchema.default(
    MINIMAX_H3_IMAGE_DEFAULT_RESOLUTION,
  ),
})
export type MinimaxH3ImageGenerationInput = z.infer<
  typeof MinimaxH3ImageGenerationInputSchema
>

/** Custom `image_size` for the selected aspect ratio and resolution tier. */
export function getMinimaxH3ImageSize(
  aspectRatio: string,
  resolution: MinimaxH3ImageResolution,
): { width: number; height: number } {
  return computeImageSizeFromAspectRatioAndPixels(
    aspectRatio,
    MINIMAX_H3_IMAGE_TARGET_PIXELS[resolution],
    MINIMAX_H3_IMAGE_SIZE_MULTIPLE_PX,
  )
}

// ─── Pricing ────────────────────────────────────────────────────────────────

/**
 * Fal bills MiniMax tokens: $2.30/M input text, $1.50/M input image, $3.80/M output image.
 * Prompt expansion (always on) adds text tokens, so a request is not a fixed price. The
 * estimates below follow MiniMax's published per-image examples (standard model, expansion
 * included): $0.0233 at 1K/2K and $0.0688 at 4K; each 1K reference image adds ≈$0.005.
 * Values are rounded up slightly to cover prompt-length variance (1 credit = $0.01).
 */
export const MINIMAX_H3_IMAGE_PRICE_UP_TO_2K_USD = 0.025
export const MINIMAX_H3_IMAGE_PRICE_4K_USD = 0.07
export const MINIMAX_H3_IMAGE_PRICE_PER_REF_IMAGE_USD = 0.006

/** `auto` aspect on edit is generated at a 2048×2048 area (2K tier). */
export function getMinimaxH3ImageOutputPriceUsd(
  resolution: MinimaxH3ImageResolution,
  aspectRatio: string,
  hasReferenceImages: boolean,
): number {
  if (hasReferenceImages && aspectRatio === 'auto') {
    return MINIMAX_H3_IMAGE_PRICE_UP_TO_2K_USD
  }
  return resolution === '4K'
    ? MINIMAX_H3_IMAGE_PRICE_4K_USD
    : MINIMAX_H3_IMAGE_PRICE_UP_TO_2K_USD
}

// ─── Feature configuration ──────────────────────────────────────────────────

export const MINIMAX_H3_IMAGE_FEATURE: GenerationFeatureConfig<
  typeof MinimaxH3ImageGenerationInputSchema,
  'minimax-h3-image'
> = {
  featureId: 'minimax-h3-image',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'minimax-h3-image',
  displayName: 'MiniMax H3 Image',
  description: 'nodeDesc.minimaxH3Image',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptEdit',
      referenceImages: 'handleDesc.referenceImages.minimaxH3Image',
    },
  },

  getParamDefinitions(context) {
    const referenceActive =
      context.hasReferenceImages ||
      Boolean(context.referenceImagesHandleConnected)
    return [
      {
        type: 'select',
        key: 'aspectRatio',
        label: 'paramLabel.aspectRatio',
        options: (referenceActive
          ? MinimaxH3ImageAspectRatiosEdit
          : MinimaxH3ImageAspectRatiosTextToImage) as unknown as readonly string[],
      },
      {
        type: 'select',
        key: 'resolution',
        label: 'paramLabel.resolution',
        options: MinimaxH3ImageResolutions,
      },
    ]
  },

  falModels: {
    textToImage: MINIMAX_H3_IMAGE_FAL_MODEL_TEXT_TO_IMAGE,
    imageToImage: MINIMAX_H3_IMAGE_FAL_MODEL_EDIT,
  },

  generationInputSchema: MinimaxH3ImageGenerationInputSchema,

  inputRestrictions: {
    prompt: { maxLength: MINIMAX_H3_IMAGE_PROMPT_MAX_LENGTH },
    referenceImages: {
      minWidth: MINIMAX_H3_IMAGE_REF_MIN_DIMENSION_PX,
      minHeight: MINIMAX_H3_IMAGE_REF_MIN_DIMENSION_PX,
      maxWidth: MINIMAX_H3_IMAGE_REF_MAX_DIMENSION_PX,
      maxHeight: MINIMAX_H3_IMAGE_REF_MAX_DIMENSION_PX,
    },
  },

  /**
   * Text-to-image when no reference images are connected; the edit endpoint
   * (image-to-image / multi-image composition, up to 16 references) otherwise.
   */
  getFalModelId(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return hasRefImages
      ? MINIMAX_H3_IMAGE_FAL_MODEL_EDIT
      : MINIMAX_H3_IMAGE_FAL_MODEL_TEXT_TO_IMAGE
  },

  /**
   * Builds the Fal payload. referenceImageAssetIds are resolved to image_urls
   * by the backend before sending to Fal. Prompt expansion stays at the Fal default (on).
   */
  buildFalPayload(input) {
    const hasRefImages = Boolean(
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0,
    )
    const aspect = input.aspectRatio ?? '9:16'
    const resolution = input.resolution ?? MINIMAX_H3_IMAGE_DEFAULT_RESOLUTION
    const base = {
      prompt: input.prompt,
      num_images: 1,
      output_format: MINIMAX_H3_IMAGE_OUTPUT_FORMAT,
    }
    if (hasRefImages) {
      return {
        ...base,
        image_size:
          aspect === 'auto'
            ? 'auto'
            : getMinimaxH3ImageSize(aspect, resolution),
        referenceImageAssetIds: input.referenceImageAssetIds,
      }
    }
    return {
      ...base,
      image_size: getMinimaxH3ImageSize(
        aspect === 'auto' ? '9:16' : aspect,
        resolution,
      ),
    }
  },

  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },

  costInDollars(input) {
    const refCount = Math.min(
      MINIMAX_H3_IMAGE_REF_IMAGES_MAX,
      input.referenceImageAssetIds?.length ?? 0,
    )
    const usd =
      getMinimaxH3ImageOutputPriceUsd(
        input.resolution ?? MINIMAX_H3_IMAGE_DEFAULT_RESOLUTION,
        input.aspectRatio ?? '9:16',
        refCount > 0,
      ) +
      refCount * MINIMAX_H3_IMAGE_PRICE_PER_REF_IMAGE_USD
    return Math.round(usd * 10_000) / 10_000
  },

  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.minimaxH3Image.upTo2k',
        price: MINIMAX_H3_IMAGE_PRICE_UP_TO_2K_USD,
      },
      {
        labelKey: 'priceBreakdown.minimaxH3Image.4k',
        price: MINIMAX_H3_IMAGE_PRICE_4K_USD,
      },
      {
        labelKey: 'priceBreakdown.minimaxH3Image.withRefImages',
        price: MINIMAX_H3_IMAGE_PRICE_PER_REF_IMAGE_USD,
        omitCreditsSuffix: true,
      },
    ]
  },
}
