import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import { computeImageSizeFromAspectRatioAndPixels } from '../falImageSize.js'
import type { GenerationFeatureConfig } from '../types.js'
import {
  NanoBananaProAspectRatioSchema,
  NanoBananaProAspectRatios,
} from './nano-banana-pro.js'

// ─── Fal endpoints ──────────────────────────────────────────────────────────

export const SEEDREAM_5_5_FAL_MODEL_TEXT_TO_IMAGE =
  'bytedance/seedream/v5.5/text-to-image'
export const SEEDREAM_5_5_FAL_MODEL_EDIT = 'bytedance/seedream/v5.5/edit'

// ─── Reference images (array input) ────────────────────────────────────────

/**
 * Max reference image slots for edit mode. Fal `bytedance/seedream/v5.5/edit`
 * allows up to 10 `image_urls` (only the last 10 are used if more are sent).
 */
export const SEEDREAM_5_5_REF_IMAGES_MAX = 10

// ─── Output size ────────────────────────────────────────────────────────────

/** Fal output pixel bounds for Seedream 5.5 (`image_size` area, per fal schema). */
export const SEEDREAM_5_5_MIN_TOTAL_PIXELS = 921_600
export const SEEDREAM_5_5_MAX_TOTAL_PIXELS = 4_624_220

/** Fal `output_format` — always PNG; not exposed in node params. */
export const SEEDREAM_5_5_OUTPUT_FORMAT = 'png'

export const Seedream55Resolutions = ['1K', '1.5K', '2K'] as const
export const Seedream55ResolutionSchema = z.enum(Seedream55Resolutions)
export type Seedream55Resolution = z.infer<typeof Seedream55ResolutionSchema>

/** Target output area per resolution (matches fal `auto_1K` / `auto_1.5K` / `auto_2K`). */
export const SEEDREAM_5_5_TARGET_PIXELS: Record<Seedream55Resolution, number> =
  {
    '1K': 1024 * 1024,
    '1.5K': 1536 * 1536,
    '2K': 2048 * 2048,
  }

export const SEEDREAM_5_5_DEFAULT_RESOLUTION: Seedream55Resolution = '2K'

/** Custom `image_size` for the selected aspect ratio and resolution tier. */
export function getSeedream55ImageSize(
  aspectRatio: string,
  resolution: Seedream55Resolution,
): { width: number; height: number } {
  return computeImageSizeFromAspectRatioAndPixels(
    aspectRatio,
    SEEDREAM_5_5_TARGET_PIXELS[resolution],
  )
}

// ─── Pricing (fal.ai model pages) ───────────────────────────────────────────

/** Per output image at 1K or 1.5K (area up to 2,610,000 px). */
export const SEEDREAM_5_5_PRICE_1K_1_5K_USD = 0.03
/** Per output image at 2K (area above 2,610,000 px). */
export const SEEDREAM_5_5_PRICE_2K_USD = 0.0405
/** Edit endpoint adds this per input reference image, per output. */
export const SEEDREAM_5_5_PRICE_PER_INPUT_IMAGE_USD = 0.012

export function getSeedream55OutputPriceUsd(
  resolution: Seedream55Resolution,
): number {
  return resolution === '2K'
    ? SEEDREAM_5_5_PRICE_2K_USD
    : SEEDREAM_5_5_PRICE_1K_1_5K_USD
}

// ─── Node params schema (what the user configures in the node settings) ─────

export const Seedream55ParamsSchema = z.object({
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
  resolution: Seedream55ResolutionSchema.default(
    SEEDREAM_5_5_DEFAULT_RESOLUTION,
  ),
})
export type Seedream55Params = z.infer<typeof Seedream55ParamsSchema>
export const Seedream55AspectRatios = NanoBananaProAspectRatios
export const Seedream55AspectRatioSchema = NanoBananaProAspectRatioSchema
export type Seedream55AspectRatio = z.infer<typeof Seedream55AspectRatioSchema>

// ─── Generation input (params + resolved inputs from connected nodes) ───────

// Fal T2I + edit: `prompt` is required; the schema defines no length limits.
export const Seedream55GenerationInputSchema = z.object({
  prompt: z.string().min(1),
  referenceImageAssetIds: z.array(z.string().uuid()).optional(),
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
  resolution: Seedream55ResolutionSchema.default(
    SEEDREAM_5_5_DEFAULT_RESOLUTION,
  ),
})
export type Seedream55GenerationInput = z.infer<
  typeof Seedream55GenerationInputSchema
>

// ─── Feature configuration ──────────────────────────────────────────────────

export const SEEDREAM_5_5_FEATURE: GenerationFeatureConfig<
  typeof Seedream55GenerationInputSchema,
  'seedream-5-5'
> = {
  featureId: 'seedream-5-5',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'seedream-5-5',
  displayName: 'Seedream 5.5',
  description: 'nodeDesc.seedream55',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptEdit',
      referenceImages: 'handleDesc.referenceImages.seedream55',
    },
  },

  paramDefinitions: [
    {
      type: 'select',
      key: 'aspectRatio',
      label: 'paramLabel.aspectRatio',
      options: NanoBananaProAspectRatios,
    },
    {
      type: 'select',
      key: 'resolution',
      label: 'paramLabel.resolution',
      options: Seedream55Resolutions,
    },
  ],

  falModels: {
    textToImage: SEEDREAM_5_5_FAL_MODEL_TEXT_TO_IMAGE,
    imageToImage: SEEDREAM_5_5_FAL_MODEL_EDIT,
  },

  generationInputSchema: Seedream55GenerationInputSchema,

  // Fal OpenAPI defines no `prompt` min/max for Seedream 5.5 T2I or edit — only non-empty via Zod.
  inputRestrictions: {},

  /**
   * Text-to-image is used when no reference images are connected; the edit endpoint
   * (image-to-image, up to 10 references) when at least one is.
   */
  getFalModelId(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return hasRefImages
      ? SEEDREAM_5_5_FAL_MODEL_EDIT
      : SEEDREAM_5_5_FAL_MODEL_TEXT_TO_IMAGE
  },

  /**
   * Builds the Fal payload. referenceImageAssetIds are resolved to image_urls
   * by the backend before sending to Fal.
   */
  buildFalPayload(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return {
      prompt: input.prompt,
      num_images: 1,
      output_format: SEEDREAM_5_5_OUTPUT_FORMAT,
      image_size: getSeedream55ImageSize(
        input.aspectRatio ?? '9:16',
        input.resolution ?? SEEDREAM_5_5_DEFAULT_RESOLUTION,
      ),
      ...(hasRefImages && {
        referenceImageAssetIds: input.referenceImageAssetIds,
      }),
    }
  },

  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },

  costInDollars(input) {
    const refCount = Math.min(
      SEEDREAM_5_5_REF_IMAGES_MAX,
      input.referenceImageAssetIds?.length ?? 0,
    )
    const usd =
      getSeedream55OutputPriceUsd(
        input.resolution ?? SEEDREAM_5_5_DEFAULT_RESOLUTION,
      ) +
      refCount * SEEDREAM_5_5_PRICE_PER_INPUT_IMAGE_USD
    // Keep sub-cent precision for logs; credits round to whole cents via creditsFromUsd.
    return Math.round(usd * 10_000) / 10_000
  },

  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.seedream55.1k15k',
        price: SEEDREAM_5_5_PRICE_1K_1_5K_USD,
      },
      {
        labelKey: 'priceBreakdown.seedream55.2k',
        price: SEEDREAM_5_5_PRICE_2K_USD,
      },
      {
        labelKey: 'priceBreakdown.seedream55.withRefImages',
        price: SEEDREAM_5_5_PRICE_PER_INPUT_IMAGE_USD,
        omitCreditsSuffix: true,
      },
    ]
  },
}
