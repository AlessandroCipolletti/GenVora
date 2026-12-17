import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig } from '../types.js'

/** Max reference images per Fal schema (image-to-image). */
export const KLING_IMAGE_O3_REF_IMAGES_MAX = 10

/** Minimum width/height in pixels for each reference image (Fal image-to-image). */
export const KLING_IMAGE_O3_REFERENCE_MIN_DIMENSION_PX = 300

/** Fal / Kling text-to-image prompt cap (see fal.ai model schema). */
export const KLING_IMAGE_O3_PROMPT_MAX_LENGTH = 2500

export function truncateKlingImageO3Prompt(prompt: string): string {
  if (prompt.length <= KLING_IMAGE_O3_PROMPT_MAX_LENGTH) return prompt
  return prompt.slice(0, KLING_IMAGE_O3_PROMPT_MAX_LENGTH)
}

const KlingImageO3PromptSchema = z
  .string()
  .min(1)
  .transform((s) => truncateKlingImageO3Prompt(s))

/** Text-to-image: fal-ai/kling-image/o3/text-to-image */
export const KlingImageO3AspectRatiosTextToImage = [
  '16:9',
  '9:16',
  '1:1',
  '4:3',
  '3:4',
  '3:2',
  '2:3',
  '21:9',
] as const

/** Image-to-image adds `auto` (default on API). */
export const KlingImageO3AspectRatiosImageToImage = [
  ...KlingImageO3AspectRatiosTextToImage,
  'auto',
] as const

export const KlingImageO3AspectRatioSchema = z.enum(
  KlingImageO3AspectRatiosImageToImage,
)
export type KlingImageO3AspectRatio = z.infer<
  typeof KlingImageO3AspectRatioSchema
>

export const KlingImageO3Resolutions = ['1K', '2K', '4K'] as const
export const KlingImageO3ResolutionSchema = z.enum(KlingImageO3Resolutions)
export type KlingImageO3Resolution = z.infer<
  typeof KlingImageO3ResolutionSchema
>

export const KlingImageO3ParamsSchema = z.object({
  aspectRatio: KlingImageO3AspectRatioSchema.default('9:16'),
  resolution: KlingImageO3ResolutionSchema.default('2K'),
})
export type KlingImageO3Params = z.infer<typeof KlingImageO3ParamsSchema>

export const KlingImageO3GenerationInputSchema = z.object({
  prompt: KlingImageO3PromptSchema,
  referenceImageAssetIds: z.array(z.string().uuid()).optional(),
  aspectRatio: KlingImageO3AspectRatioSchema.default('9:16'),
  resolution: KlingImageO3ResolutionSchema.default('2K'),
})
export type KlingImageO3GenerationInput = z.infer<
  typeof KlingImageO3GenerationInputSchema
>

const T2I_MODEL = 'fal-ai/kling-image/o3/text-to-image'
const I2I_MODEL = 'fal-ai/kling-image/o3/image-to-image'

/** Fal pricing: $0.028/image at 1K/2K; 2× at 4K (per fal.ai model page). */
const PRICE_1K_2K_USD = 0.028
const PRICE_4K_USD = 0.056

export const KLING_IMAGE_O3_FEATURE: GenerationFeatureConfig<
  typeof KlingImageO3GenerationInputSchema,
  'kling-image-o3'
> = {
  featureId: 'kling-image-o3',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'kling-image-o3',
  displayName: 'Kling o3 Image',
  description: 'nodeDesc.klingImageO3',

  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt',
      referenceImages: 'handleDesc.referenceImages.klingImageO3',
    },
  },

  getParamDefinitions({ hasReferenceImages }) {
    const aspectOptions = hasReferenceImages
      ? KlingImageO3AspectRatiosImageToImage
      : KlingImageO3AspectRatiosTextToImage
    return [
      {
        type: 'select',
        key: 'aspectRatio',
        label: 'paramLabel.aspectRatio',
        options: aspectOptions as unknown as readonly string[],
      },
      {
        type: 'select',
        key: 'resolution',
        label: 'paramLabel.resolution',
        options: KlingImageO3Resolutions,
      },
    ]
  },

  falModels: {
    textToImage: T2I_MODEL,
    imageToImage: I2I_MODEL,
  },

  generationInputSchema: KlingImageO3GenerationInputSchema,

  inputRestrictions: {
    prompt: { maxLength: KLING_IMAGE_O3_PROMPT_MAX_LENGTH },
    referenceImages: {
      minWidth: KLING_IMAGE_O3_REFERENCE_MIN_DIMENSION_PX,
      minHeight: KLING_IMAGE_O3_REFERENCE_MIN_DIMENSION_PX,
      maxFileSizeBytes: 10 * 1024 * 1024,
    },
  },

  getFalModelId(input) {
    const hasRef =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    return hasRef ? I2I_MODEL : T2I_MODEL
  },

  buildFalPayload(input) {
    const hasRef =
      input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
    const resolution = input.resolution ?? '2K'
    const aspect = input.aspectRatio ?? '9:16'
    const prompt = truncateKlingImageO3Prompt(input.prompt)

    if (!hasRef) {
      const aspectRatio = aspect === 'auto' ? '9:16' : aspect
      return {
        prompt,
        aspect_ratio: aspectRatio,
        resolution,
        output_format: 'png',
        num_images: 1,
        result_type: 'single',
      }
    }

    return {
      prompt,
      aspect_ratio: aspect,
      resolution,
      output_format: 'png',
      num_images: 1,
      result_type: 'single',
      referenceImageAssetIds: input.referenceImageAssetIds,
    }
  },

  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },

  costInDollars(input) {
    return input.resolution === '4K' ? PRICE_4K_USD : PRICE_1K_2K_USD
  },

  getPriceScenarios() {
    return [
      { labelKey: 'priceBreakdown.klingImageO3.1k2k', price: PRICE_1K_2K_USD },
      { labelKey: 'priceBreakdown.klingImageO3.4k', price: PRICE_4K_USD },
    ]
  },
}
