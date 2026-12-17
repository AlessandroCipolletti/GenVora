import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig } from '../types.js'
import {
  NanoBananaProAspectRatioSchema,
  NanoBananaProAspectRatios,
} from './nano-banana-pro.js'

// ─── Reference images (array input) ────────────────────────────────────────

/**
 * Max reference image slots for edit mode. Fal `fal-ai/bytedance/seedream/v4.5/edit`
 * allows up to 10 `image_urls` (extras are truncated server-side).
 */
export const SEEDREAM_4_5_REF_IMAGES_MAX = 10

// ─── Node params schema (what the user configures in the node settings) ─────

export const Seedream45ParamsSchema = z.object({
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
})
export type Seedream45Params = z.infer<typeof Seedream45ParamsSchema>
export const Seedream45AspectRatios = NanoBananaProAspectRatios
export const Seedream45AspectRatioSchema = NanoBananaProAspectRatioSchema
export type Seedream45AspectRatio = z.infer<typeof Seedream45AspectRatioSchema>

// ─── Generation input (params + resolved inputs from connected nodes) ───────

// Fal T2I + edit: `prompt` is required; OpenAPI does not define minLength/maxLength.
export const Seedream45GenerationInputSchema = z.object({
  prompt: z.string().min(1),
  referenceImageAssetIds: z.array(z.string().uuid()).optional(),
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
})
export type Seedream45GenerationInput = z.infer<
  typeof Seedream45GenerationInputSchema
>

// ─── Feature configuration ──────────────────────────────────────────────────

export const SEEDREAM_4_5_FEATURE: GenerationFeatureConfig<
  typeof Seedream45GenerationInputSchema,
  'seedream-4-5'
> = {
  featureId: 'seedream-4-5',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'seedream-4-5',
  displayName: 'Seedream 4.5',
  description: 'nodeDesc.seedream45',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptEdit',
      referenceImages: 'handleDesc.referenceImages.seedream45',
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
    textToImage: 'fal-ai/bytedance/seedream/v4.5/text-to-image',
    imageToImage: 'fal-ai/bytedance/seedream/v4.5/edit',
  },

  generationInputSchema: Seedream45GenerationInputSchema,
  providerPayloadAdapter: 'seedream-4-5-custom-image-size',

  // No `prompt` min/max in Fal OpenAPI for v4.5 T2I or edit — only non-empty via Zod + graph checks.
  inputRestrictions: {},

  /**
   * Text-to-image is used only when prompt is connected and no reference images.
   * Edit model is used when reference images are connected (image-to-image).
   */
  getFalModelId(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return hasRefImages
      ? 'fal-ai/bytedance/seedream/v4.5/edit'
      : 'fal-ai/bytedance/seedream/v4.5/text-to-image'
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
    return 0.04
  },

  getPriceScenarios() {
    return [{ labelKey: 'priceBreakdown.seedream45.fixed', price: 0.04 }]
  },
}
