import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'
import {
  DESCRIBE_VIDEO_MAX_INPUT_FILE_BYTES,
  DESCRIBE_VIDEO_MAX_INPUT_LONGEST_SIDE_PX,
  getDescribeVideoCostInCredits,
  getDescribeVideoCostInDollars,
  getDescribeVideoModelLimitationItems,
} from './describe-video.js'
import { buildDescribeSceneFixedPrompt } from './scene-type-definitions.js'

const VIDEO_UNDERSTANDING_MODEL = 'fal-ai/video-understanding'

/** Fixed prompt; not editable in the workflow UI. */
export const DESCRIBE_SCENE_FIXED_PROMPT = buildDescribeSceneFixedPrompt()

export const DescribeSceneParamsSchema = z.object({})
export type DescribeSceneParams = z.infer<typeof DescribeSceneParamsSchema>

export const DescribeSceneGenerationInputSchema = z.object({
  videoAssetId: z.string().uuid(),
  videoDurationSeconds: z.number().positive().optional(),
})
export type DescribeSceneGenerationInput = z.infer<
  typeof DescribeSceneGenerationInputSchema
>

export const DESCRIBE_SCENE_FEATURE: GenerationFeatureConfig<
  typeof DescribeSceneGenerationInputSchema,
  'describe-scene'
> = {
  featureId: 'describe-scene',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'describe-scene',
  displayName: 'Describe Scene',
  description: 'nodeDesc.describeScene',
  outputAssetType: 'text',
  handleDescriptions: {
    inputs: {
      video: 'handleDesc.videoInputDescribe',
    },
    output: 'handleDesc.outputText.describeScene',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: VIDEO_UNDERSTANDING_MODEL,
    imageToImage: VIDEO_UNDERSTANDING_MODEL,
  },
  generationInputSchema: DescribeSceneGenerationInputSchema,
  inputRestrictions: {
    video: {
      maxFileSizeBytes: DESCRIBE_VIDEO_MAX_INPUT_FILE_BYTES,
      maxInputLongestSidePixels: DESCRIBE_VIDEO_MAX_INPUT_LONGEST_SIDE_PX,
    },
  },
  getFalModelId() {
    return VIDEO_UNDERSTANDING_MODEL
  },
  buildFalPayload(input: DescribeSceneGenerationInput) {
    return {
      videoAssetId: input.videoAssetId,
      prompt: buildDescribeSceneFixedPrompt(input),
      detailed_analysis: true,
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
        labelKey: 'priceBreakdown.describeScene',
        price: 0,
        omitCreditsSuffix: true,
      },
    ]
  },
  getModelLimitationItems: getDescribeVideoModelLimitationItems,
  requiresPrompt: false,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['videoAssetId'],
  },
}
