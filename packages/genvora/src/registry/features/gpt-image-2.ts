import { z } from 'zod'
import { roundCredits, roundDollars } from '../creditsMath.js'
import type {
  GenerationFeatureConfig,
  ParamDefinition,
  PriceScenario,
} from '../types.js'

/**
 * OpenAI GPT Image 2 on Fal (`openai/gpt-image-2`, `openai/gpt-image-2/edit`).
 * @see https://fal.ai/models/openai/gpt-image-2
 * @see https://fal.ai/models/openai/gpt-image-2/edit
 */

/**
 * Fal OpenAPI does not define maxItems for `image_urls` on the edit endpoint.
 * We cap reference slots in the UI and validation to keep requests predictable.
 */
export const GPT_IMAGE_2_REF_IMAGES_MAX = 16

/** Inclusive width/height bounds for reference images (provider edit API). */
export const GPT_IMAGE_2_REFERENCE_MIN_ASPECT_RATIO_WIDTH_OVER_HEIGHT = 1 / 3
export const GPT_IMAGE_2_REFERENCE_MAX_ASPECT_RATIO_WIDTH_OVER_HEIGHT = 3

/** Longer side of the output canvas we send as custom `image_size` (px). */
export const GPT_IMAGE_2_LONG_SIDE_PX = 2560

/** User-selectable aspect ratios (UI order: 2:1 first, then 16:9, 1:1, 9:16, 1:2 last). */
export const GptImage2AspectRatios = [
  '2:1',
  '16:9',
  '1:1',
  '9:16',
  '1:2',
] as const
export const GptImage2AspectRatioSchema = z.enum(GptImage2AspectRatios)
export type GptImage2AspectRatio = z.infer<typeof GptImage2AspectRatioSchema>

/** Provider `quality`: we only expose medium (default) and high via `highQuality`. */
export type GptImage2ApiQuality = 'medium' | 'high'

/** Flat credit pricing per generation (any aspect ratio). */
export const GPT_IMAGE_2_CREDITS_MEDIUM = 9
export const GPT_IMAGE_2_CREDITS_HIGH = 28

function gptImage2CreditsForInput(input: { highQuality?: boolean }): number {
  return input.highQuality
    ? GPT_IMAGE_2_CREDITS_HIGH
    : GPT_IMAGE_2_CREDITS_MEDIUM
}

export function getGptImage2OutputDimensions(
  aspectRatio: GptImage2AspectRatio,
): { width: number; height: number } {
  const L = GPT_IMAGE_2_LONG_SIDE_PX
  switch (aspectRatio) {
    case '2:1':
      return { width: L, height: L / 2 }
    case '16:9':
      return { width: L, height: (L * 9) / 16 }
    case '1:1':
      return { width: L, height: L }
    case '9:16':
      return { width: (L * 9) / 16, height: L }
    case '1:2':
      return { width: L / 2, height: L }
    default: {
      const _exhaustive: never = aspectRatio
      return _exhaustive
    }
  }
}

export const GptImage2ParamsSchema = z.object({
  aspectRatio: GptImage2AspectRatioSchema.default('9:16'),
  /** When false (default), API `quality` is `medium`; when true, `high`. */
  highQuality: z.boolean().default(false),
})
export type GptImage2Params = z.infer<typeof GptImage2ParamsSchema>

export const GptImage2GenerationInputSchema = z.object({
  prompt: z.string().min(2).max(32000),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(GPT_IMAGE_2_REF_IMAGES_MAX)
    .optional(),
  aspectRatio: GptImage2AspectRatioSchema.default('9:16'),
  highQuality: z.boolean().default(false),
})
export type GptImage2GenerationInput = z.infer<
  typeof GptImage2GenerationInputSchema
>

const PARAM_DEFS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: GptImage2AspectRatios,
  },
  {
    type: 'boolean',
    key: 'highQuality',
    label: 'paramLabel.highQuality',
    booleanPresentation: 'toggle-inline',
  },
]

export const GPT_IMAGE_2_FEATURE: GenerationFeatureConfig<
  typeof GptImage2GenerationInputSchema,
  'gpt-image-2'
> = {
  featureId: 'gpt-image-2',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'gpt-image-2',
  displayName: 'GPT Image 2',
  description: 'nodeDesc.gptImage2',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt',
      referenceImages: 'handleDesc.referenceImages.gptImage2',
    },
  },

  paramDefinitions: PARAM_DEFS,

  falModels: {
    textToImage: 'openai/gpt-image-2',
    imageToImage: 'openai/gpt-image-2/edit',
  },

  generationInputSchema: GptImage2GenerationInputSchema,

  inputRestrictions: {
    prompt: { minLength: 2, maxLength: 32000 },
    referenceImages: {
      minAspectRatioWidthOverHeight:
        GPT_IMAGE_2_REFERENCE_MIN_ASPECT_RATIO_WIDTH_OVER_HEIGHT,
      maxAspectRatioWidthOverHeight:
        GPT_IMAGE_2_REFERENCE_MAX_ASPECT_RATIO_WIDTH_OVER_HEIGHT,
    },
  },

  getFalModelId(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return hasRefImages ? 'openai/gpt-image-2/edit' : 'openai/gpt-image-2'
  },

  buildFalPayload(input) {
    const hasRefImages =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    const { width, height } = getGptImage2OutputDimensions(
      input.aspectRatio ?? '9:16',
    )
    const quality: GptImage2ApiQuality = input.highQuality ? 'high' : 'medium'

    const base: Record<string, unknown> = {
      prompt: input.prompt,
      image_size: { width, height },
      quality,
      num_images: 1,
      output_format: 'png',
    }

    if (hasRefImages) {
      return {
        ...base,
        referenceImageAssetIds: input.referenceImageAssetIds,
      }
    }

    return base
  },

  costInCredits(input) {
    return roundCredits(gptImage2CreditsForInput(input))
  },

  costInDollars(input) {
    return roundDollars(gptImage2CreditsForInput(input) / 100)
  },

  getPriceScenarios(): PriceScenario[] {
    return [
      {
        labelKey: 'priceBreakdown.gptImage2.qualityMedium',
        price: roundDollars(GPT_IMAGE_2_CREDITS_MEDIUM / 100),
        displayCredits: GPT_IMAGE_2_CREDITS_MEDIUM,
      },
      {
        labelKey: 'priceBreakdown.gptImage2.qualityHigh',
        price: roundDollars(GPT_IMAGE_2_CREDITS_HIGH / 100),
        displayCredits: GPT_IMAGE_2_CREDITS_HIGH,
      },
    ]
  },
}
