import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'

// ─── Reference images (array input) ────────────────────────────────────────

/** Max number of reference image slots for the nano-banana-pro node. */
export const NANO_BANANA_PRO_REF_IMAGES_MAX = 12

// ─── Fal.ai aspect ratios supported by Nano Banana Pro ─────────────────────

export const NanoBananaProAspectRatios = [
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
] as const
export const NanoBananaProAspectRatioSchema = z.enum(NanoBananaProAspectRatios)
export type NanoBananaProAspectRatio = z.infer<
  typeof NanoBananaProAspectRatioSchema
>

export const NanoBananaProResolutions = ['1K', '2K', '4K'] as const
export const NanoBananaProResolutionSchema = z.enum(NanoBananaProResolutions)
export type NanoBananaProResolution = z.infer<
  typeof NanoBananaProResolutionSchema
>

/** Credits debited per generation at 1K or 2K resolution. */
export const NANO_BANANA_PRO_CREDITS_1K_2K = 10
/** Credits debited per generation at 4K resolution. */
export const NANO_BANANA_PRO_CREDITS_4K = 25

function nanoBananaProCreditsForResolution(
  resolution: NanoBananaProResolution | undefined,
): number {
  return (resolution ?? '2K') === '4K'
    ? NANO_BANANA_PRO_CREDITS_4K
    : NANO_BANANA_PRO_CREDITS_1K_2K
}

// ─── Node params schema (what the user configures in the node settings) ─────

export const NanoBananaProParamsSchema = z.object({
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
  resolution: NanoBananaProResolutionSchema.default('2K'),
})
export type NanoBananaProParams = z.infer<typeof NanoBananaProParamsSchema>

// ─── Generation input (params + resolved inputs from connected nodes) ───────

export const NanoBananaProGenerationInputSchema = z.object({
  prompt: z.string().min(3).max(50000),
  referenceImageAssetIds: z.array(z.string().uuid()).optional(),
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
  resolution: NanoBananaProResolutionSchema.default('2K'),
})
export type NanoBananaProGenerationInput = z.infer<
  typeof NanoBananaProGenerationInputSchema
>

// ─── Feature configuration ──────────────────────────────────────────────────

export const NANO_BANANA_PRO_FEATURE: GenerationFeatureConfig<
  typeof NanoBananaProGenerationInputSchema,
  'nano-banana-pro'
> = {
  featureId: 'nano-banana-pro',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'nano-banana-pro',
  displayName: 'Nano Banana Pro',
  description: 'nodeDesc.nanoBananaPro',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt',
      referenceImages: 'handleDesc.referenceImages.nanoBananaPro',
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
      options: NanoBananaProResolutions,
    },
  ],

  falModels: {
    textToImage: 'fal-ai/nano-banana-pro',
    imageToImage: 'fal-ai/nano-banana-pro/edit',
  },

  generationInputSchema: NanoBananaProGenerationInputSchema,

  inputRestrictions: {
    prompt: { minLength: 3, maxLength: 50000 },
  },

  getFalModelId(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return hasRefImages
      ? 'fal-ai/nano-banana-pro/edit'
      : 'fal-ai/nano-banana-pro'
  },

  /**
   * Builds the Fal payload. referenceImageAssetIds are resolved to HD URLs
   * by the backend before sending to Fal.
   */
  buildFalPayload(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return {
      prompt: input.prompt,
      num_images: 1,
      aspect_ratio: input.aspectRatio ?? '9:16',
      resolution: input.resolution ?? '2K',
      output_format: 'png',
      ...(hasRefImages && {
        referenceImageAssetIds: input.referenceImageAssetIds,
      }),
    }
  },

  costInCredits(input) {
    return nanoBananaProCreditsForResolution(input.resolution)
  },

  costInDollars(input) {
    return nanoBananaProCreditsForResolution(input.resolution) / 100
  },

  getPriceScenarios() {
    return [
      { labelKey: 'priceBreakdown.nanoBananaPro.1k2k', price: 0.1 },
      { labelKey: 'priceBreakdown.nanoBananaPro.4k', price: 0.25 },
    ]
  },
}
