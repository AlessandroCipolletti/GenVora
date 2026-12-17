import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'

const MOONDREAM2_VISUAL_QUERY_MODEL = 'fal-ai/moondream2/visual-query'

/** Fixed provider cost per successful run (internal estimate). */
export const DESCRIBE_IMAGE_FLAT_USD = 0.01

/** Fixed credits charged per run (product pricing). */
export const DESCRIBE_IMAGE_FLAT_CREDITS = 5

/** Prompt sent to Moondream2; user-facing node has no prompt field. */
export const DESCRIBE_IMAGE_MOONDREAM_PROMPT =
  'can you describe this image in great details ? all the necessary information to reproduce the same image with an ai text to image model'

export const DescribeImageParamsSchema = z.object({})
export type DescribeImageParams = z.infer<typeof DescribeImageParamsSchema>

export const DescribeImageGenerationInputSchema = z.object({
  imageAssetId: z.string().uuid(),
})
export type DescribeImageGenerationInput = z.infer<
  typeof DescribeImageGenerationInputSchema
>

export const DESCRIBE_IMAGE_FEATURE: GenerationFeatureConfig<
  typeof DescribeImageGenerationInputSchema,
  'describe-image'
> = {
  featureId: 'describe-image',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'describe-image',
  displayName: 'Describe Image',
  description: 'nodeDesc.describeImage',
  outputAssetType: 'text',
  handleDescriptions: {
    inputs: {
      image: 'handleDesc.imageInput',
    },
    output: 'handleDesc.outputText.describeImage',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: MOONDREAM2_VISUAL_QUERY_MODEL,
    imageToImage: MOONDREAM2_VISUAL_QUERY_MODEL,
  },
  generationInputSchema: DescribeImageGenerationInputSchema,
  // OpenAPI: `image_url` + `prompt` only; no documented dimension limits.
  inputRestrictions: {},
  getFalModelId() {
    return MOONDREAM2_VISUAL_QUERY_MODEL
  },
  buildFalPayload(input: DescribeImageGenerationInput) {
    return {
      imageAssetId: input.imageAssetId,
      prompt: DESCRIBE_IMAGE_MOONDREAM_PROMPT,
    }
  },
  costInCredits() {
    return DESCRIBE_IMAGE_FLAT_CREDITS
  },
  costInDollars() {
    return DESCRIBE_IMAGE_FLAT_USD
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.describeImage',
        price: 0,
        omitCreditsSuffix: true,
      },
    ]
  },
  requiresPrompt: false,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['imageAssetId'],
  },
}
