import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig } from '../types.js'
import {
  NanoBananaProAspectRatioSchema,
  NanoBananaProAspectRatios,
} from './nano-banana-pro.js'

// ─── Reference images (array input) ────────────────────────────────────────

/**
 * Max reference image slots for edit mode. Fal `fal-ai/bytedance/seedream/v5/lite/edit`
 * allows up to 10 `image_urls` (extras are truncated server-side).
 */
export const SEEDREAM_5_LITE_REF_IMAGES_MAX = 10

// ─── Node params schema (what the user configures in the node settings) ─────

export const Seedream5LiteParamsSchema = z.object({
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
})
export type Seedream5LiteParams = z.infer<typeof Seedream5LiteParamsSchema>
export const Seedream5LiteAspectRatios = NanoBananaProAspectRatios
export const Seedream5LiteAspectRatioSchema = NanoBananaProAspectRatioSchema
export type Seedream5LiteAspectRatio = z.infer<
  typeof Seedream5LiteAspectRatioSchema
>

// ─── Generation input (params + resolved inputs from connected nodes) ───────

// Fal T2I + edit: `prompt` is required; OpenAPI does not define minLength/maxLength.
export const Seedream5LiteGenerationInputSchema = z.object({
  prompt: z.string().min(1),
  referenceImageAssetIds: z.array(z.string().uuid()).optional(),
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
})
export type Seedream5LiteGenerationInput = z.infer<
  typeof Seedream5LiteGenerationInputSchema
>

// ─── Feature configuration ──────────────────────────────────────────────────

export const SEEDREAM_5_LITE_FEATURE: GenerationFeatureConfig<
  typeof Seedream5LiteGenerationInputSchema,
  'seedream-5-lite'
> = {
  featureId: 'seedream-5-lite',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'seedream-5-lite',
  displayName: 'Seedream 5 Lite',
  description: 'nodeDesc.seedream5Lite',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptEdit',
      referenceImages: 'handleDesc.referenceImages.seedream5Lite',
    },
  },

  paramDefinitions: [
    {
      type: 'select',
      key: 'aspectRatio',
      label: 'paramLabel.aspectRatio',
      options: NanoBananaProAspectRatios,
    },
  ],

  falModels: {
    textToImage: 'fal-ai/bytedance/seedream/v5/lite/text-to-image',
    imageToImage: 'fal-ai/bytedance/seedream/v5/lite/edit',
  },

  generationInputSchema: Seedream5LiteGenerationInputSchema,
  providerPayloadAdapter: 'seedream-5-lite-custom-image-size',

  // No `prompt` min/max in Fal OpenAPI for v5 lite T2I or edit — only non-empty via Zod + graph checks.
  inputRestrictions: {},

  /**
   * Text-to-image is used only when prompt is connected and no reference images.
   * Edit model is used when reference images are connected (image-to-image).
   */
  getFalModelId(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return hasRefImages
      ? 'fal-ai/bytedance/seedream/v5/lite/edit'
      : 'fal-ai/bytedance/seedream/v5/lite/text-to-image'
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
      ...(hasRefImages && {
        referenceImageAssetIds: input.referenceImageAssetIds,
      }),
    }
  },

  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },

  costInDollars(_input) {
    return 0.035
  },

  getPriceScenarios() {
    return [{ labelKey: 'priceBreakdown.seedream5Lite.fixed', price: 0.035 }]
  },
}
