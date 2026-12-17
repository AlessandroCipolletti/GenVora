import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'
import {
  NanoBananaProAspectRatioSchema,
  NanoBananaProAspectRatios,
} from './nano-banana-pro.js'

// ─── Reference images (array input) ────────────────────────────────────────

/**
 * Max reference image slots for edit mode. Fal `bytedance/seedream/v5/pro/edit`
 * allows up to 10 `image_urls` (extras are truncated server-side).
 */
export const SEEDREAM_5_PRO_REF_IMAGES_MAX = 10

/** Fal output pixel bounds for Seedream 5 Pro (OpenAPI min/max area). */
export const SEEDREAM_5_PRO_MIN_TOTAL_PIXELS = 1024 * 1024
export const SEEDREAM_5_PRO_MAX_TOTAL_PIXELS = 2048 * 2048

/** Long side for 2K custom `image_size` derived from aspect ratio. */
export const SEEDREAM_5_PRO_MAX_SIDE_PX = 2048

/** Fal `output_format` — always PNG; not exposed in node params. */
export const SEEDREAM_5_PRO_OUTPUT_FORMAT = 'png'

/** Flat workspace billing per generation (text-to-image or edit). */
export const SEEDREAM_5_PRO_CREDITS = 20

/** Internal USD estimate for billing logs (100 credits per $1). */
export const SEEDREAM_5_PRO_PRICE_USD = 0.2

// ─── Node params schema (what the user configures in the node settings) ─────

export const Seedream5ProParamsSchema = z.object({
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
})
export type Seedream5ProParams = z.infer<typeof Seedream5ProParamsSchema>
export const Seedream5ProAspectRatios = NanoBananaProAspectRatios
export const Seedream5ProAspectRatioSchema = NanoBananaProAspectRatioSchema
export type Seedream5ProAspectRatio = z.infer<
  typeof Seedream5ProAspectRatioSchema
>

// ─── Generation input (params + resolved inputs from connected nodes) ───────

// Fal T2I + edit: `prompt` is required; OpenAPI does not define minLength/maxLength.
export const Seedream5ProGenerationInputSchema = z.object({
  prompt: z.string().min(1),
  referenceImageAssetIds: z.array(z.string().uuid()).optional(),
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
})
export type Seedream5ProGenerationInput = z.infer<
  typeof Seedream5ProGenerationInputSchema
>

// ─── Feature configuration ──────────────────────────────────────────────────

export const SEEDREAM_5_PRO_FEATURE: GenerationFeatureConfig<
  typeof Seedream5ProGenerationInputSchema,
  'seedream-5-pro'
> = {
  featureId: 'seedream-5-pro',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'seedream-5-pro',
  displayName: 'Seedream 5 Pro',
  description: 'nodeDesc.seedream5Pro',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptEdit',
      referenceImages: 'handleDesc.referenceImages.seedream5Pro',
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
    textToImage: 'bytedance/seedream/v5/pro/text-to-image',
    imageToImage: 'bytedance/seedream/v5/pro/edit',
  },

  generationInputSchema: Seedream5ProGenerationInputSchema,
  providerPayloadAdapter: 'seedream-5-pro-custom-image-size',

  // No `prompt` min/max in Fal OpenAPI for v5 pro T2I or edit — only non-empty via Zod + graph checks.
  inputRestrictions: {},

  /**
   * Text-to-image is used only when prompt is connected and no reference images.
   * Edit model is used when reference images are connected (image-to-image).
   */
  getFalModelId(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return hasRefImages
      ? 'bytedance/seedream/v5/pro/edit'
      : 'bytedance/seedream/v5/pro/text-to-image'
  },

  /**
   * Builds the Fal payload. referenceImageAssetIds are resolved to image_urls
   * by the backend before sending to Fal. `image_size` is set by the provider adapter.
   */
  buildFalPayload(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return {
      prompt: input.prompt,
      num_images: 1,
      output_format: SEEDREAM_5_PRO_OUTPUT_FORMAT,
      ...(hasRefImages && {
        referenceImageAssetIds: input.referenceImageAssetIds,
      }),
    }
  },

  costInCredits(_input) {
    return SEEDREAM_5_PRO_CREDITS
  },

  costInDollars(_input) {
    return SEEDREAM_5_PRO_PRICE_USD
  },

  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.seedream5Pro.fixed',
        price: SEEDREAM_5_PRO_PRICE_USD,
        omitCreditsSuffix: true,
      },
    ]
  },
}
