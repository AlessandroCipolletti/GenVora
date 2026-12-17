import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig } from '../types.js'

/**
 * Max reference images for `google/nano-banana-3/edit`.
 * Fal's OpenAPI leaves `image_urls` uncapped; the model guide allows up to 14.
 */
export const NANO_BANANA_3_REF_IMAGES_MAX = 14

export const NANO_BANANA_3_PROMPT_MIN_LENGTH = 3
export const NANO_BANANA_3_PROMPT_MAX_LENGTH = 50000

export const NanoBanana3AspectRatios = [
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
  'auto',
] as const
export const NanoBanana3AspectRatioSchema = z.enum(NanoBanana3AspectRatios)
export type NanoBanana3AspectRatio = z.infer<typeof NanoBanana3AspectRatioSchema>

export const NanoBanana3Resolutions = ['1K', '2K', '4K', '8K'] as const
export const NanoBanana3ResolutionSchema = z.enum(NanoBanana3Resolutions)
export type NanoBanana3Resolution = z.infer<typeof NanoBanana3ResolutionSchema>

export const NANO_BANANA_3_DEFAULT_ASPECT_RATIO: NanoBanana3AspectRatio = '9:16'
export const NANO_BANANA_3_DEFAULT_RESOLUTION: NanoBanana3Resolution = '2K'

export const NANO_BANANA_3_FAL_MODEL_TEXT_TO_IMAGE = 'google/nano-banana-3'
export const NANO_BANANA_3_FAL_MODEL_EDIT = 'google/nano-banana-3/edit'

/** Fal token rates (USD per million tokens). */
const NANO_BANANA_3_INPUT_USD_PER_MILLION = 1.764
const NANO_BANANA_3_OUTPUT_TEXT_USD_PER_MILLION = 8.823
const NANO_BANANA_3_OUTPUT_IMAGE_USD_PER_MILLION = 35.294

/** Google's output-image token counts by resolution tier. */
const NANO_BANANA_3_OUTPUT_IMAGE_TOKENS: Record<NanoBanana3Resolution, number> = {
  '1K': 1120,
  '2K': 1680,
  '4K': 3780,
  '8K': 11340,
}

/** Short-prompt baseline at the default medium thinking level. */
const NANO_BANANA_3_BASE_INPUT_TOKENS = 30
const NANO_BANANA_3_BASE_OUTPUT_TEXT_TOKENS = 200

/** Each reference image is billed as input tokens. 1,120 matches the 1K image token count. */
export const NANO_BANANA_3_INPUT_IMAGE_TOKENS = 1120

function usdFromTokens(tokens: number, usdPerMillion: number): number {
  return (tokens * usdPerMillion) / 1_000_000
}

export function nanoBanana3PriceUsdPerInputImage(): number {
  return usdFromTokens(NANO_BANANA_3_INPUT_IMAGE_TOKENS, NANO_BANANA_3_INPUT_USD_PER_MILLION)
}

export function nanoBanana3PriceUsdForResolution(resolution: NanoBanana3Resolution): number {
  return (
    usdFromTokens(NANO_BANANA_3_OUTPUT_IMAGE_TOKENS[resolution], NANO_BANANA_3_OUTPUT_IMAGE_USD_PER_MILLION) +
    usdFromTokens(NANO_BANANA_3_BASE_OUTPUT_TEXT_TOKENS, NANO_BANANA_3_OUTPUT_TEXT_USD_PER_MILLION) +
    usdFromTokens(NANO_BANANA_3_BASE_INPUT_TOKENS, NANO_BANANA_3_INPUT_USD_PER_MILLION)
  )
}

export const NanoBanana3ParamsSchema = z.object({
  aspectRatio: NanoBanana3AspectRatioSchema.default(NANO_BANANA_3_DEFAULT_ASPECT_RATIO),
  resolution: NanoBanana3ResolutionSchema.default(NANO_BANANA_3_DEFAULT_RESOLUTION),
})
export type NanoBanana3Params = z.infer<typeof NanoBanana3ParamsSchema>

export const NanoBanana3GenerationInputSchema = z.object({
  prompt: z.string().min(NANO_BANANA_3_PROMPT_MIN_LENGTH).max(NANO_BANANA_3_PROMPT_MAX_LENGTH),
  referenceImageAssetIds: z.array(z.string().uuid()).max(NANO_BANANA_3_REF_IMAGES_MAX).optional(),
  aspectRatio: NanoBanana3AspectRatioSchema.default(NANO_BANANA_3_DEFAULT_ASPECT_RATIO),
  resolution: NanoBanana3ResolutionSchema.default(NANO_BANANA_3_DEFAULT_RESOLUTION),
})
export type NanoBanana3GenerationInput = z.infer<typeof NanoBanana3GenerationInputSchema>

function nanoBanana3CostInDollars(input: NanoBanana3GenerationInput): number {
  const resolution = input.resolution ?? NANO_BANANA_3_DEFAULT_RESOLUTION
  const refCount = Math.min(NANO_BANANA_3_REF_IMAGES_MAX, input.referenceImageAssetIds?.length ?? 0)
  const usd = nanoBanana3PriceUsdForResolution(resolution) + refCount * nanoBanana3PriceUsdPerInputImage()
  return Math.round(usd * 10_000) / 10_000
}

export const NANO_BANANA_3_FEATURE: GenerationFeatureConfig<
  typeof NanoBanana3GenerationInputSchema,
  'nano-banana-3'
> = {
  featureId: 'nano-banana-3',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'nano-banana-3',
  displayName: 'Nano Banana 3',
  description: 'nodeDesc.nanoBanana3',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptEdit',
      referenceImages: 'handleDesc.referenceImages.nanoBanana3',
    },
  },
  paramDefinitions: [
    {
      type: 'select',
      key: 'aspectRatio',
      label: 'paramLabel.aspectRatio',
      options: NanoBanana3AspectRatios,
      defaultOption: NANO_BANANA_3_DEFAULT_ASPECT_RATIO,
    },
    {
      type: 'select',
      key: 'resolution',
      label: 'paramLabel.resolution',
      options: NanoBanana3Resolutions,
      defaultOption: NANO_BANANA_3_DEFAULT_RESOLUTION,
    },
  ],
  falModels: {
    textToImage: NANO_BANANA_3_FAL_MODEL_TEXT_TO_IMAGE,
    imageToImage: NANO_BANANA_3_FAL_MODEL_EDIT,
  },
  generationInputSchema: NanoBanana3GenerationInputSchema,
  inputRestrictions: {
    prompt: {
      minLength: NANO_BANANA_3_PROMPT_MIN_LENGTH,
      maxLength: NANO_BANANA_3_PROMPT_MAX_LENGTH,
    },
  },
  getFalModelId(input) {
    const hasRefImages = input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return hasRefImages ? NANO_BANANA_3_FAL_MODEL_EDIT : NANO_BANANA_3_FAL_MODEL_TEXT_TO_IMAGE
  },
  buildFalPayload(input) {
    const hasRefImages = input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return {
      prompt: input.prompt,
      num_images: 1,
      aspect_ratio: input.aspectRatio ?? NANO_BANANA_3_DEFAULT_ASPECT_RATIO,
      resolution: input.resolution ?? NANO_BANANA_3_DEFAULT_RESOLUTION,
      output_format: 'png',
      limit_generations: true,
      ...(hasRefImages && {
        referenceImageAssetIds: input.referenceImageAssetIds,
      }),
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return nanoBanana3CostInDollars(input)
  },
  getPriceScenarios() {
    return [
      { labelKey: 'priceBreakdown.nanoBanana3.1k', price: nanoBanana3PriceUsdForResolution('1K') },
      { labelKey: 'priceBreakdown.nanoBanana3.2k', price: nanoBanana3PriceUsdForResolution('2K') },
      { labelKey: 'priceBreakdown.nanoBanana3.4k', price: nanoBanana3PriceUsdForResolution('4K') },
      { labelKey: 'priceBreakdown.nanoBanana3.8k', price: nanoBanana3PriceUsdForResolution('8K') },
      {
        labelKey: 'priceBreakdown.nanoBanana3.withRefImages',
        price: nanoBanana3PriceUsdPerInputImage(),
        omitCreditsSuffix: true,
      },
    ]
  },
}
