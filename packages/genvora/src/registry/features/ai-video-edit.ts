import { z } from 'zod'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ModelLimitationItem,
} from '../types.js'
import { roundDollars } from '../creditsMath.js'

/** Fal Kling O1 video-to-video edit (see https://fal.ai/models/fal-ai/kling-video/o1/video-to-video/edit). */
export const AI_VIDEO_EDIT_FAL_MODEL_ID =
  'fal-ai/kling-video/o1/video-to-video/edit'

/** Max segment length sent to the provider (seconds). OpenAPI allows up to ~10.05s. */
export const AI_VIDEO_EDIT_MAX_SEGMENT_SECONDS = 10

/** Provider minimum clip duration (seconds). */
export const AI_VIDEO_EDIT_MIN_SEGMENT_SECONDS = 3

/** Max reference images when no Elements are used (Fal: up to 4 total refs with video). */
export const AI_VIDEO_EDIT_REF_IMAGES_MAX = 4

/** OpenAPI maxLength on prompt. */
export const AI_VIDEO_EDIT_PROMPT_MAX_LENGTH = 2500

/** Provider minimum input frame size (pixels). */
export const AI_VIDEO_EDIT_MIN_INPUT_DIMENSION_PX = 720

/** Provider maximum longest side (pixels) for input video (e.g. Fal / Kling cap on height). */
export const AI_VIDEO_EDIT_MAX_INPUT_LONGEST_SIDE_PX = 2160

export const AI_VIDEO_EDIT_BYPASS_10S_PARAM_KEY = 'bypassTenSecondLimitation'

export const AiVideoEditParamsSchema = z.object({
  [AI_VIDEO_EDIT_BYPASS_10S_PARAM_KEY]: z.boolean().default(false),
})
export type AiVideoEditParams = z.infer<typeof AiVideoEditParamsSchema>

export const AiVideoEditGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(AI_VIDEO_EDIT_PROMPT_MAX_LENGTH),
  videoAssetId: z.string().uuid(),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(AI_VIDEO_EDIT_REF_IMAGES_MAX)
    .optional(),
  /** Set from source asset metadata for billing and validation when known. */
  videoDurationSeconds: z.number().positive().optional(),
  [AI_VIDEO_EDIT_BYPASS_10S_PARAM_KEY]: z.boolean().default(false),
})
export type AiVideoEditGenerationInput = z.infer<
  typeof AiVideoEditGenerationInputSchema
>

function billableInputSeconds(durationSeconds: number | undefined): number {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return 1
  }
  return Math.max(1, Math.ceil(durationSeconds))
}

/** Product: 20 credits per billable second of input video. */
export function getAiVideoEditCostInCredits(
  durationSeconds: number | undefined,
): number {
  return billableInputSeconds(durationSeconds) * 20
}

/** Internal estimate: $0.07 per billable second of input video. */
export function getAiVideoEditCostInDollars(
  durationSeconds: number | undefined,
): number {
  return roundDollars(billableInputSeconds(durationSeconds) * 0.07)
}

export function getAiVideoEditModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.aiVideoEdit.splitVisibleCuts',
      labelParams: { maxSeconds: AI_VIDEO_EDIT_MAX_SEGMENT_SECONDS },
    },
  ]
}

const AI_VIDEO_EDIT_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'referenceImages',
    visibleWhen: {},
  },
]

export const AI_VIDEO_EDIT_FEATURE: GenerationFeatureConfig<
  typeof AiVideoEditGenerationInputSchema,
  'ai-video-edit'
> = {
  featureId: 'ai-video-edit',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'ai-video-edit',
  displayName: 'Kling O1',
  description: 'nodeDesc.aiVideoEdit',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      video: 'handleDesc.videoInputAiVideoEdit',
      referenceImages: 'handleDesc.referenceImages.aiVideoEdit',
    },
    output: 'handleDesc.outputVideo.aiVideoEdit',
  },
  dynamicInputRules: AI_VIDEO_EDIT_DYNAMIC_INPUT_RULES,
  paramDefinitions: [
    {
      type: 'boolean',
      key: AI_VIDEO_EDIT_BYPASS_10S_PARAM_KEY,
      label: 'nodeSettings.bypass10SecondLimitation',
      hintKey: 'nodeSettings.bypass10SecondLimitationHint',
      optional: true,
    },
  ],
  falModels: {
    textToImage: AI_VIDEO_EDIT_FAL_MODEL_ID,
  },
  generationInputSchema: AiVideoEditGenerationInputSchema,
  inputRestrictions: {
    prompt: { minLength: 1, maxLength: AI_VIDEO_EDIT_PROMPT_MAX_LENGTH },
    referenceImages: {
      minWidth: 300,
      minHeight: 300,
      maxFileSizeBytes: 10 * 1024 * 1024,
    },
    video: {
      minDurationSeconds: AI_VIDEO_EDIT_MIN_SEGMENT_SECONDS,
      maxDurationSeconds: AI_VIDEO_EDIT_MAX_SEGMENT_SECONDS,
      maxDurationSecondsHandledBySplitting: true,
      maxDurationSplitOptInParamKey: AI_VIDEO_EDIT_BYPASS_10S_PARAM_KEY,
      minChunkDurationSeconds: AI_VIDEO_EDIT_MIN_SEGMENT_SECONDS,
      maxFileSizeBytes: 200 * 1024 * 1024,
      minWidth: AI_VIDEO_EDIT_MIN_INPUT_DIMENSION_PX,
      minHeight: AI_VIDEO_EDIT_MIN_INPUT_DIMENSION_PX,
      maxInputLongestSidePixels: AI_VIDEO_EDIT_MAX_INPUT_LONGEST_SIDE_PX,
    },
  },
  getFalModelId() {
    return AI_VIDEO_EDIT_FAL_MODEL_ID
  },
  buildFalPayload(input: AiVideoEditGenerationInput) {
    return {
      prompt: input.prompt,
      videoAssetId: input.videoAssetId,
      keep_audio: true,
      referenceImageAssetIds:
        input.referenceImageAssetIds && input.referenceImageAssetIds.length > 0
          ? input.referenceImageAssetIds
          : undefined,
    }
  },
  costInCredits(input) {
    return getAiVideoEditCostInCredits(input.videoDurationSeconds)
  },
  costInDollars(input) {
    return getAiVideoEditCostInDollars(input.videoDurationSeconds)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.aiVideoEdit',
        price: 0,
        omitCreditsSuffix: true,
      },
    ]
  },
  getModelLimitationItems: getAiVideoEditModelLimitationItems,
}
