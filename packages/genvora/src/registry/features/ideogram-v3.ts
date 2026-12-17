import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig } from '../types.js'
import {
  NanoBananaProAspectRatioSchema,
  NanoBananaProAspectRatios,
} from './nano-banana-pro.js'

/** Cap style-reference slots (schema has no max count; 10 MB total across refs). */
export const IDEOGRAM_V3_REF_IMAGES_MAX = 10

/** Fal: maximum total size across all style reference images. */
export const IDEOGRAM_V3_STYLE_REFS_MAX_TOTAL_BYTES = 10 * 1024 * 1024

export const IDEOGRAM_V3_FAL_MODEL = 'fal-ai/ideogram/v3'

export const IdeogramV3RenderingSpeeds = [
  'TURBO',
  'BALANCED',
  'QUALITY',
] as const
export const IdeogramV3RenderingSpeedSchema = z.enum(IdeogramV3RenderingSpeeds)
export type IdeogramV3RenderingSpeed = z.infer<
  typeof IdeogramV3RenderingSpeedSchema
>

export const IDEOGRAM_V3_DEFAULT_RENDERING_SPEED = 'BALANCED' as const

const IDEOGRAM_V3_PRICE_BY_SPEED: Record<IdeogramV3RenderingSpeed, number> = {
  TURBO: 0.03,
  BALANCED: 0.06,
  QUALITY: 0.09,
}

export const IdeogramV3ParamsSchema = z.object({
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
  renderingSpeed: IdeogramV3RenderingSpeedSchema.default(
    IDEOGRAM_V3_DEFAULT_RENDERING_SPEED,
  ),
})
export type IdeogramV3Params = z.infer<typeof IdeogramV3ParamsSchema>

export const IdeogramV3GenerationInputSchema = z.object({
  prompt: z.string().min(1),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(IDEOGRAM_V3_REF_IMAGES_MAX)
    .optional(),
  aspectRatio: NanoBananaProAspectRatioSchema.default('9:16'),
  renderingSpeed: IdeogramV3RenderingSpeedSchema.default(
    IDEOGRAM_V3_DEFAULT_RENDERING_SPEED,
  ),
})
export type IdeogramV3GenerationInput = z.infer<
  typeof IdeogramV3GenerationInputSchema
>

export const IDEOGRAM_V3_FEATURE: GenerationFeatureConfig<
  typeof IdeogramV3GenerationInputSchema,
  'ideogram-v3'
> = {
  featureId: 'ideogram-v3',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'ideogram-v3',
  displayName: 'Ideogram V3',
  description: 'nodeDesc.ideogramV3',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt',
      referenceImages: 'handleDesc.referenceImages.ideogramV3',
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
      key: 'renderingSpeed',
      label: 'paramLabel.renderingSpeed',
      options: IdeogramV3RenderingSpeeds,
      defaultOption: IDEOGRAM_V3_DEFAULT_RENDERING_SPEED,
    },
  ],

  falModels: {
    textToImage: IDEOGRAM_V3_FAL_MODEL,
  },

  generationInputSchema: IdeogramV3GenerationInputSchema,
  providerPayloadAdapter: 'ideogram-v3-payload',

  inputRestrictions: {
    prompt: { minLength: 1 },
    referenceImages: {
      maxFileSizeBytes: IDEOGRAM_V3_STYLE_REFS_MAX_TOTAL_BYTES,
    },
  },

  getFalModelId() {
    return IDEOGRAM_V3_FAL_MODEL
  },

  buildFalPayload(input) {
    const hasRef =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return {
      prompt: input.prompt,
      rendering_speed:
        input.renderingSpeed ?? IDEOGRAM_V3_DEFAULT_RENDERING_SPEED,
      expand_prompt: true,
      num_images: 1,
      negative_prompt: '',
      ...(hasRef && {
        referenceImageAssetIds: input.referenceImageAssetIds,
      }),
    }
  },

  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },

  costInDollars(input) {
    const speed = input.renderingSpeed ?? IDEOGRAM_V3_DEFAULT_RENDERING_SPEED
    return IDEOGRAM_V3_PRICE_BY_SPEED[speed]
  },

  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.ideogramV3.turbo',
        price: IDEOGRAM_V3_PRICE_BY_SPEED.TURBO,
      },
      {
        labelKey: 'priceBreakdown.ideogramV3.balanced',
        price: IDEOGRAM_V3_PRICE_BY_SPEED.BALANCED,
      },
      {
        labelKey: 'priceBreakdown.ideogramV3.quality',
        price: IDEOGRAM_V3_PRICE_BY_SPEED.QUALITY,
      },
    ]
  },
}
