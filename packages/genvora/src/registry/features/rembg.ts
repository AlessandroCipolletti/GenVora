import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig } from '../types.js'

const REMBG_MODEL = 'fal-ai/imageutils/rembg'

/** Fal bills ~$0.00111/compute second; duration unknown — use a flat internal estimate per run. */
const REMBG_FLAT_USD = 0.01

export const RembgGenerationInputSchema = z.object({
  imageAssetId: z.string().uuid(),
})
export type RembgGenerationInput = z.infer<typeof RembgGenerationInputSchema>

export const RembgParamsSchema = z.object({})
export type RembgParams = z.infer<typeof RembgParamsSchema>

export const REMBG_FEATURE: GenerationFeatureConfig<
  typeof RembgGenerationInputSchema,
  'remove-background'
> = {
  featureId: 'remove-background',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'remove-background',
  displayName: 'Remove image background',
  description: 'nodeDesc.removeBackground',
  outputAssetType: 'image',
  handleDescriptions: {
    inputs: {
      image: 'handleDesc.imageInput',
    },
    output: 'handleDesc.outputImage.removeBackground',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: REMBG_MODEL,
    imageToImage: REMBG_MODEL,
  },
  generationInputSchema: RembgGenerationInputSchema,
  // Fal `ImageutilsRembgInput`: requires `image_url` only; OpenAPI does not define image dimension limits.
  inputRestrictions: {},
  getFalModelId() {
    return REMBG_MODEL
  },
  buildFalPayload(input) {
    return {
      imageAssetId: input.imageAssetId,
      crop_to_bbox: false,
    }
  },
  costInCredits() {
    return creditsFromUsd(REMBG_FLAT_USD)
  },
  costInDollars() {
    return REMBG_FLAT_USD
  },
  getPriceScenarios() {
    return [
      { labelKey: 'priceBreakdown.removeBackground', price: REMBG_FLAT_USD },
    ]
  },
  requiresPrompt: false,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['imageAssetId'],
  },
}
