import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig } from '../types.js'
import {
  NanoBananaProAspectRatioSchema,
  NanoBananaProAspectRatios,
} from './nano-banana-pro.js'

/** Recraft V4.1 Pro has no reference-image / edit endpoint on fal. */
export const RECRAFT_V41_PRO_REF_IMAGES_MAX = 0

/** Fal flat price per image. @see https://fal.ai/models/fal-ai/recraft/v4.1/pro/text-to-image */
export const RECRAFT_V41_PRO_PRICE_USD = 0.25

/** Long side for Pro custom image_size (up to 2048×2048). */
export const RECRAFT_V41_PRO_MAX_SIDE_PX = 2048

export const RECRAFT_V41_PRO_FAL_MODEL = 'fal-ai/recraft/v4.1/pro/text-to-image'

export const RecraftV41ProParamsSchema = z.object({
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
})
export type RecraftV41ProParams = z.infer<typeof RecraftV41ProParamsSchema>

export const RecraftV41ProGenerationInputSchema = z.object({
  prompt: z.string().min(1),
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
})
export type RecraftV41ProGenerationInput = z.infer<
  typeof RecraftV41ProGenerationInputSchema
>

export const RECRAFT_V41_PRO_FEATURE: GenerationFeatureConfig<
  typeof RecraftV41ProGenerationInputSchema,
  'recraft-v41-pro'
> = {
  featureId: 'recraft-v41-pro',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'recraft-v41-pro',
  displayName: 'Recraft V4.1 Pro',
  description: 'nodeDesc.recraftV41Pro',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt',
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
    textToImage: RECRAFT_V41_PRO_FAL_MODEL,
  },

  generationInputSchema: RecraftV41ProGenerationInputSchema,
  providerPayloadAdapter: 'recraft-v41-pro-image-size',

  inputRestrictions: {
    prompt: { minLength: 1 },
  },

  getFalModelId() {
    return RECRAFT_V41_PRO_FAL_MODEL
  },

  buildFalPayload(input) {
    return {
      prompt: input.prompt,
      enable_safety_checker: true,
    }
  },

  costInCredits() {
    return creditsFromUsd(RECRAFT_V41_PRO_PRICE_USD)
  },

  costInDollars() {
    return RECRAFT_V41_PRO_PRICE_USD
  },

  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.recraftV41Pro.fixed',
        price: RECRAFT_V41_PRO_PRICE_USD,
      },
    ]
  },
}
