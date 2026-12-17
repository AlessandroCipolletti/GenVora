import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem } from '../types.js'

// ─── Reference images (array input) ────────────────────────────────────────

/**
 * Max reference image slots for the nano-banana-2-lite edit endpoint.
 * Fal OpenAPI does not cap `image_urls`; aligned with Nano Banana 2 family (14).
 */
export const NANO_BANANA_2_LITE_REF_IMAGES_MAX = 14

// ─── Fal.ai aspect ratios (includes extreme ratios) ────────────────────────

export const NanoBanana2LiteAspectRatios = [
  '9:16',
  '1:1',
  '16:9',
  '21:9',
  '3:2',
  '4:3',
  '5:4',
  '4:5',
  '3:4',
  '2:3',
  '4:1',
  '1:4',
  '8:1',
  '1:8',
] as const
export const NanoBanana2LiteAspectRatioSchema = z.enum(
  NanoBanana2LiteAspectRatios,
)
export type NanoBanana2LiteAspectRatio = z.infer<
  typeof NanoBanana2LiteAspectRatioSchema
>

/** Fal flat price per 1K output image. @see https://fal.ai/models/google/nano-banana-2-lite */
export const NANO_BANANA_2_LITE_PRICE_USD = 0.034

export const NANO_BANANA_2_LITE_FAL_MODEL_TEXT_TO_IMAGE =
  'google/nano-banana-2-lite'
export const NANO_BANANA_2_LITE_FAL_MODEL_EDIT =
  'google/nano-banana-2-lite/edit'

// ─── Node params schema (what the user configures in the node settings) ─────

export const NanoBanana2LiteParamsSchema = z.object({
  aspectRatio: NanoBanana2LiteAspectRatioSchema.default('9:16'),
})
export type NanoBanana2LiteParams = z.infer<typeof NanoBanana2LiteParamsSchema>

// ─── Generation input (params + resolved inputs from connected nodes) ───────

export const NanoBanana2LiteGenerationInputSchema = z.object({
  prompt: z.string().min(3).max(50000),
  referenceImageAssetIds: z.array(z.string().uuid()).optional(),
  aspectRatio: NanoBanana2LiteAspectRatioSchema.default('9:16'),
})
export type NanoBanana2LiteGenerationInput = z.infer<
  typeof NanoBanana2LiteGenerationInputSchema
>

function getNanoBanana2LiteModelLimitationItems(): ModelLimitationItem[] {
  return [{ labelKey: 'modelLimitation.nanoBanana2Lite.fixed1k' }]
}

// ─── Feature configuration ──────────────────────────────────────────────────

export const NANO_BANANA_2_LITE_FEATURE: GenerationFeatureConfig<
  typeof NanoBanana2LiteGenerationInputSchema,
  'nano-banana-2-lite'
> = {
  featureId: 'nano-banana-2-lite',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'nano-banana-2-lite',
  displayName: 'Nano Banana 2 Lite',
  description: 'nodeDesc.nanoBanana2Lite',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptEdit',
      referenceImages: 'handleDesc.referenceImages.nanoBanana2Lite',
    },
  },

  paramDefinitions: [
    {
      type: 'select',
      key: 'aspectRatio',
      label: 'paramLabel.aspectRatio',
      options: NanoBanana2LiteAspectRatios,
    },
  ],

  falModels: {
    textToImage: NANO_BANANA_2_LITE_FAL_MODEL_TEXT_TO_IMAGE,
    imageToImage: NANO_BANANA_2_LITE_FAL_MODEL_EDIT,
  },

  generationInputSchema: NanoBanana2LiteGenerationInputSchema,

  inputRestrictions: {
    prompt: { minLength: 3, maxLength: 50000 },
  },

  getFalModelId(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return hasRefImages
      ? NANO_BANANA_2_LITE_FAL_MODEL_EDIT
      : NANO_BANANA_2_LITE_FAL_MODEL_TEXT_TO_IMAGE
  },

  /**
   * Builds the Fal payload. referenceImageAssetIds are resolved to image_urls
   * by the backend before sending to Fal. Output is always 1K (no resolution param).
   */
  buildFalPayload(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return {
      prompt: input.prompt,
      num_images: 1,
      aspect_ratio: input.aspectRatio ?? '9:16',
      output_format: 'png',
      limit_generations: true,
      ...(hasRefImages && {
        referenceImageAssetIds: input.referenceImageAssetIds,
      }),
    }
  },

  costInCredits() {
    return creditsFromUsd(NANO_BANANA_2_LITE_PRICE_USD)
  },

  costInDollars() {
    return NANO_BANANA_2_LITE_PRICE_USD
  },

  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.nanoBanana2Lite.fixed',
        price: NANO_BANANA_2_LITE_PRICE_USD,
      },
    ]
  },

  getModelLimitationItems: getNanoBanana2LiteModelLimitationItems,
}
