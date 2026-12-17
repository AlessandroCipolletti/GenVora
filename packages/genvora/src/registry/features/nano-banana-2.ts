import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig } from '../types.js'
import {
  NanoBananaProAspectRatioSchema,
  NanoBananaProAspectRatios,
} from './nano-banana-pro.js'

// ─── Reference images (array input) ────────────────────────────────────────

/** Max number of reference image slots for the nano-banana-2 node (Fal supports up to 14). */
export const NANO_BANANA_2_REF_IMAGES_MAX = 14

// ─── Resolutions (Nano Banana 2 supports 0.5K, unlike Pro) ─────────────────

export const NanoBanana2Resolutions = ['0.5K', '1K', '2K', '4K'] as const
export const NanoBanana2ResolutionSchema = z.enum(NanoBanana2Resolutions)
export type NanoBanana2Resolution = z.infer<typeof NanoBanana2ResolutionSchema>

// ─── Node params schema (what the user configures in the node settings) ─────

export const NanoBanana2ParamsSchema = z.object({
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
  resolution: NanoBanana2ResolutionSchema.default('2K'),
})
export type NanoBanana2Params = z.infer<typeof NanoBanana2ParamsSchema>

// ─── Generation input (params + resolved inputs from connected nodes) ───────

export const NanoBanana2GenerationInputSchema = z.object({
  prompt: z.string().min(3).max(50000),
  referenceImageAssetIds: z.array(z.string().uuid()).optional(),
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
  resolution: NanoBanana2ResolutionSchema.default('2K'),
})
export type NanoBanana2GenerationInput = z.infer<
  typeof NanoBanana2GenerationInputSchema
>

// ─── Feature configuration ──────────────────────────────────────────────────

export const NANO_BANANA_2_FEATURE: GenerationFeatureConfig<
  typeof NanoBanana2GenerationInputSchema,
  'nano-banana-2'
> = {
  featureId: 'nano-banana-2',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'nano-banana-2',
  displayName: 'Nano Banana 2',
  description: 'nodeDesc.nanoBanana2',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt',
      referenceImages: 'handleDesc.referenceImages.nanoBanana2',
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
      options: NanoBanana2Resolutions,
    },
  ],

  falModels: {
    textToImage: 'fal-ai/nano-banana-2',
    imageToImage: 'fal-ai/nano-banana-2/edit',
  },

  generationInputSchema: NanoBanana2GenerationInputSchema,

  inputRestrictions: {
    prompt: { minLength: 3, maxLength: 50000 },
  },

  getFalModelId(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return hasRefImages ? 'fal-ai/nano-banana-2/edit' : 'fal-ai/nano-banana-2'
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
    return creditsFromUsd(this.costInDollars(input))
  },

  costInDollars(input) {
    // Nano Banana 2: $0.08 base (1K), 0.5K at 0.75x, 2K at 1.5x, 4K at 2x
    const res = input.resolution
    if (res === '4K') return 0.16
    if (res === '2K') return 0.12
    if (res === '0.5K') return 0.06
    return 0.08
  },

  getPriceScenarios() {
    return [
      { labelKey: 'priceBreakdown.nanoBanana2.05k', price: 0.06 },
      { labelKey: 'priceBreakdown.nanoBanana2.1k', price: 0.08 },
      { labelKey: 'priceBreakdown.nanoBanana2.2k', price: 0.12 },
      { labelKey: 'priceBreakdown.nanoBanana2.4k', price: 0.16 },
    ]
  },
}
