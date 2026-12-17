import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'
import {
  DESCRIBE_VIDEO_MAX_INPUT_FILE_BYTES,
  DESCRIBE_VIDEO_MAX_INPUT_LONGEST_SIDE_PX,
  getDescribeVideoCostInCredits,
  getDescribeVideoCostInDollars,
  getDescribeVideoModelLimitationItems,
} from './describe-video.js'
import { buildClassifySceneFixedPrompt } from './scene-type-definitions.js'

const VIDEO_UNDERSTANDING_MODEL = 'fal-ai/video-understanding'

/** Fixed prompt; not editable in the workflow UI. */
export const CLASSIFY_SCENE_FIXED_PROMPT = buildClassifySceneFixedPrompt()

export const ClassifySceneParamsSchema = z.object({})
export type ClassifySceneParams = z.infer<typeof ClassifySceneParamsSchema>

export const ClassifySceneGenerationInputSchema = z.object({
  videoAssetId: z.string().uuid(),
  videoDurationSeconds: z.number().positive().optional(),
})
export type ClassifySceneGenerationInput = z.infer<
  typeof ClassifySceneGenerationInputSchema
>

export const CLASSIFY_SCENE_FEATURE: GenerationFeatureConfig<
  typeof ClassifySceneGenerationInputSchema,
  'classify-scene'
> = {
  featureId: 'classify-scene',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'classify-scene',
  displayName: 'Classify Scene',
  description: 'nodeDesc.classifyScene',
  outputAssetType: 'text',
  handleDescriptions: {
    inputs: {
      video: 'handleDesc.videoInputDescribe',
    },
    output: 'handleDesc.outputText.classifyScene',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: VIDEO_UNDERSTANDING_MODEL,
    imageToImage: VIDEO_UNDERSTANDING_MODEL,
  },
  generationInputSchema: ClassifySceneGenerationInputSchema,
  inputRestrictions: {
    video: {
      maxFileSizeBytes: DESCRIBE_VIDEO_MAX_INPUT_FILE_BYTES,
      maxInputLongestSidePixels: DESCRIBE_VIDEO_MAX_INPUT_LONGEST_SIDE_PX,
    },
  },
  getFalModelId() {
    return VIDEO_UNDERSTANDING_MODEL
  },
  buildFalPayload(input: ClassifySceneGenerationInput) {
    return {
      videoAssetId: input.videoAssetId,
      prompt: buildClassifySceneFixedPrompt(input),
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
        labelKey: 'priceBreakdown.classifyScene',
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
