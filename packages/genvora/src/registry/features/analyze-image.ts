import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'
import {
  DESCRIBE_IMAGE_FLAT_CREDITS,
  DESCRIBE_IMAGE_FLAT_USD,
} from './describe-image.js'
import { AI_VIDEO_EDIT_PROMPT_MAX_LENGTH } from './ai-video-edit.js'

const MOONDREAM2_VISUAL_QUERY_MODEL = 'fal-ai/moondream2/visual-query'

export const AnalyzeImageParamsSchema = z.object({})
export type AnalyzeImageParams = z.infer<typeof AnalyzeImageParamsSchema>

export const AnalyzeImageGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(AI_VIDEO_EDIT_PROMPT_MAX_LENGTH),
  imageAssetId: z.string().uuid(),
})
export type AnalyzeImageGenerationInput = z.infer<
  typeof AnalyzeImageGenerationInputSchema
>

export const ANALYZE_IMAGE_FEATURE: GenerationFeatureConfig<
  typeof AnalyzeImageGenerationInputSchema,
  'analyze-image'
> = {
  featureId: 'analyze-image',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'analyze-image',
  displayName: 'Analyze Image',
  description: 'nodeDesc.analyzeImage',
  outputAssetType: 'text',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptAnalyzeImage',
      image: 'handleDesc.imageInputAnalyzeImage',
    },
    output: 'handleDesc.outputText.analyzeImage',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: MOONDREAM2_VISUAL_QUERY_MODEL,
    imageToImage: MOONDREAM2_VISUAL_QUERY_MODEL,
  },
  generationInputSchema: AnalyzeImageGenerationInputSchema,
  inputRestrictions: {
    prompt: {
      minLength: 1,
      maxLength: AI_VIDEO_EDIT_PROMPT_MAX_LENGTH,
    },
  },
  getFalModelId() {
    return MOONDREAM2_VISUAL_QUERY_MODEL
  },
  buildFalPayload(input: AnalyzeImageGenerationInput) {
    return {
      imageAssetId: input.imageAssetId,
      prompt: input.prompt,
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
        labelKey: 'priceBreakdown.analyzeImage',
        price: 0,
        omitCreditsSuffix: true,
      },
    ]
  },
  requiresPrompt: true,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['imageAssetId', 'prompt'],
  },
}
