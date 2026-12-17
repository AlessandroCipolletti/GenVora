import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'
import {
  DESCRIBE_VIDEO_MAX_INPUT_FILE_BYTES,
  DESCRIBE_VIDEO_MAX_INPUT_LONGEST_SIDE_PX,
  getDescribeVideoCostInCredits,
  getDescribeVideoCostInDollars,
  getDescribeVideoModelLimitationItems,
} from './describe-video.js'
import { AI_VIDEO_EDIT_PROMPT_MAX_LENGTH } from './ai-video-edit.js'

const VIDEO_UNDERSTANDING_MODEL = 'fal-ai/video-understanding'

export const AnalyzeVideoParamsSchema = z.object({})
export type AnalyzeVideoParams = z.infer<typeof AnalyzeVideoParamsSchema>

export const AnalyzeVideoGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(AI_VIDEO_EDIT_PROMPT_MAX_LENGTH),
  videoAssetId: z.string().uuid(),
  videoDurationSeconds: z.number().positive().optional(),
})
export type AnalyzeVideoGenerationInput = z.infer<
  typeof AnalyzeVideoGenerationInputSchema
>

export const ANALYZE_VIDEO_FEATURE: GenerationFeatureConfig<
  typeof AnalyzeVideoGenerationInputSchema,
  'analyze-video'
> = {
  featureId: 'analyze-video',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'analyze-video',
  displayName: 'Analyze Video',
  description: 'nodeDesc.analyzeVideo',
  outputAssetType: 'text',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptAnalyzeVideo',
      video: 'handleDesc.videoInputAnalyzeVideo',
    },
    output: 'handleDesc.outputText.analyzeVideo',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: VIDEO_UNDERSTANDING_MODEL,
    imageToImage: VIDEO_UNDERSTANDING_MODEL,
  },
  generationInputSchema: AnalyzeVideoGenerationInputSchema,
  inputRestrictions: {
    prompt: {
      minLength: 1,
      maxLength: AI_VIDEO_EDIT_PROMPT_MAX_LENGTH,
    },
    video: {
      maxFileSizeBytes: DESCRIBE_VIDEO_MAX_INPUT_FILE_BYTES,
      maxInputLongestSidePixels: DESCRIBE_VIDEO_MAX_INPUT_LONGEST_SIDE_PX,
    },
  },
  getFalModelId() {
    return VIDEO_UNDERSTANDING_MODEL
  },
  buildFalPayload(input: AnalyzeVideoGenerationInput) {
    return {
      videoAssetId: input.videoAssetId,
      prompt: input.prompt,
    }
  },
  costInCredits(input) {
    return getDescribeVideoCostInCredits(input.videoDurationSeconds)
  },
  costInDollars(input) {
    return getDescribeVideoCostInDollars(input.videoDurationSeconds)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.analyzeVideo',
        price: 0,
        omitCreditsSuffix: true,
      },
    ]
  },
  getModelLimitationItems: getDescribeVideoModelLimitationItems,
  requiresPrompt: true,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['videoAssetId', 'prompt'],
  },
}
