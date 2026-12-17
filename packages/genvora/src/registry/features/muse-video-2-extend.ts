import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition, PriceScenario } from '../types.js'
import {
  MUSE_VIDEO_2_DEFAULT_DURATION,
  MUSE_VIDEO_2_PROMPT_MAX,
  MUSE_VIDEO_2_REF_AUDIOS_MAX,
  MUSE_VIDEO_2_REF_AUDIO_USED_SECONDS,
  MUSE_VIDEO_2_REF_IMAGES_MAX,
  MUSE_VIDEO_2_REF_VIDEO_MIN_SECONDS,
  MUSE_VIDEO_2_RESOLUTION,
  MUSE_VIDEO_2_USD_PER_SECOND,
  MuseVideo2AspectRatios,
  MuseVideo2DurationSchema,
  MuseVideo2Durations,
  resolveMuseVideo2FalDuration,
} from './muse-video-2.js'

/** Fal continue-video. The output is only the new clip. */
export const MUSE_VIDEO_2_EXTEND_FAL_MODEL_ID = 'meta/muse-video-2/continue-video' as const

export const MUSE_VIDEO_2_EXTEND_REF_IMAGES_MAX = MUSE_VIDEO_2_REF_IMAGES_MAX
export const MUSE_VIDEO_2_EXTEND_REF_AUDIOS_MAX = MUSE_VIDEO_2_REF_AUDIOS_MAX
export const MUSE_VIDEO_2_EXTEND_SOURCE_MIN_SECONDS = MUSE_VIDEO_2_REF_VIDEO_MIN_SECONDS
/** Provider sends only the last 30 seconds, and bills at most that much source video. */
export const MUSE_VIDEO_2_EXTEND_SOURCE_USED_SECONDS = 30
export const MUSE_VIDEO_2_EXTEND_DEFAULT_DURATION = MUSE_VIDEO_2_DEFAULT_DURATION
export const MUSE_VIDEO_2_EXTEND_ASPECT_AUTO = 'auto' as const

export const MuseVideo2ExtendAspectRatioOptions = [
  MUSE_VIDEO_2_EXTEND_ASPECT_AUTO,
  ...MuseVideo2AspectRatios,
] as const
export const MuseVideo2ExtendAspectRatioSchema = z.enum(MuseVideo2ExtendAspectRatioOptions)

export const MuseVideo2ExtendParamsSchema = z.object({
  duration: MuseVideo2DurationSchema.default(MUSE_VIDEO_2_EXTEND_DEFAULT_DURATION),
  aspectRatio: MuseVideo2ExtendAspectRatioSchema.default(MUSE_VIDEO_2_EXTEND_ASPECT_AUTO),
})
export type MuseVideo2ExtendParams = z.infer<typeof MuseVideo2ExtendParamsSchema>

export const MuseVideo2ExtendGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(MUSE_VIDEO_2_PROMPT_MAX),
  videoAssetId: z.string().uuid(),
  referenceImageAssetIds: z.array(z.string().uuid()).max(MUSE_VIDEO_2_EXTEND_REF_IMAGES_MAX).optional(),
  referenceAudioAssetIds: z.array(z.string().uuid()).max(MUSE_VIDEO_2_EXTEND_REF_AUDIOS_MAX).optional(),
  duration: MuseVideo2DurationSchema.default(MUSE_VIDEO_2_EXTEND_DEFAULT_DURATION),
  aspectRatio: MuseVideo2ExtendAspectRatioSchema.default(MUSE_VIDEO_2_EXTEND_ASPECT_AUTO),
  /** Filled from the source clip. Not sent to Fal. */
  videoDurationSeconds: z.number().positive().optional(),
})
export type MuseVideo2ExtendGenerationInput = z.infer<typeof MuseVideo2ExtendGenerationInputSchema>

export function getMuseVideo2ExtendBillableSourceSeconds(seconds: number | undefined): number {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) {
    return 0
  }
  return Math.min(seconds, MUSE_VIDEO_2_EXTEND_SOURCE_USED_SECONDS)
}

function museVideo2ExtendCostInDollars(input: MuseVideo2ExtendGenerationInput): number {
  const outputSeconds = resolveMuseVideo2FalDuration(input.duration)
  const sourceSeconds = getMuseVideo2ExtendBillableSourceSeconds(input.videoDurationSeconds)
  return (outputSeconds + sourceSeconds) * MUSE_VIDEO_2_USD_PER_SECOND
}

function aspectRatioForPayload(aspectRatio: string | undefined): string | undefined {
  if (!aspectRatio || aspectRatio === MUSE_VIDEO_2_EXTEND_ASPECT_AUTO) {
    return undefined
  }
  return aspectRatio
}

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: MuseVideo2Durations,
    defaultOption: MUSE_VIDEO_2_EXTEND_DEFAULT_DURATION,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: MuseVideo2ExtendAspectRatioOptions,
    defaultOption: MUSE_VIDEO_2_EXTEND_ASPECT_AUTO,
  },
]

function getMuseVideo2ExtendModelLimitationItems(): ModelLimitationItem[] {
  return [
    { labelKey: 'modelLimitation.museVideo2Extend.fixed720p' },
    {
      labelKey: 'modelLimitation.museVideo2Extend.sourceClip',
      labelParams: {
        minSeconds: MUSE_VIDEO_2_EXTEND_SOURCE_MIN_SECONDS,
        usedSeconds: MUSE_VIDEO_2_EXTEND_SOURCE_USED_SECONDS,
      },
    },
    {
      labelKey: 'modelLimitation.museVideo2Extend.outputIsNewClip',
    },
    {
      labelKey: 'modelLimitation.museVideo2Extend.audioTrim',
      labelParams: { seconds: MUSE_VIDEO_2_REF_AUDIO_USED_SECONDS },
    },
  ]
}

export const MUSE_VIDEO_2_EXTEND_FEATURE: GenerationFeatureConfig<
  typeof MuseVideo2ExtendGenerationInputSchema,
  'muse-video-2-extend'
> = {
  featureId: 'muse-video-2-extend',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'muse-video-2-extend',
  displayName: 'Muse Video 2',
  description: 'nodeDesc.museVideo2Extend',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      video: 'handleDesc.videoInputMuseVideo2Extend',
      referenceImages: 'handleDesc.referenceImages.museVideo2Extend',
      referenceAudios: 'handleDesc.referenceAudios.museVideo2Extend',
    },
    output: 'handleDesc.outputVideo.museVideo2Extend',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions() {
    return PARAMS
  },
  falModels: {
    textToImage: MUSE_VIDEO_2_EXTEND_FAL_MODEL_ID,
    imageToImage: MUSE_VIDEO_2_EXTEND_FAL_MODEL_ID,
  },
  generationInputSchema: MuseVideo2ExtendGenerationInputSchema,
  providerPayloadAdapter: 'muse-video-2-extend',
  inputRestrictions: {
    prompt: { maxLength: MUSE_VIDEO_2_PROMPT_MAX },
    video: {
      minDurationSeconds: MUSE_VIDEO_2_EXTEND_SOURCE_MIN_SECONDS,
    },
  },
  getFalModelId() {
    return MUSE_VIDEO_2_EXTEND_FAL_MODEL_ID
  },
  buildFalPayload(input) {
    const aspectRatio = aspectRatioForPayload(input.aspectRatio)
    return {
      prompt: input.prompt,
      videoAssetId: input.videoAssetId,
      duration: resolveMuseVideo2FalDuration(input.duration),
      resolution: MUSE_VIDEO_2_RESOLUTION,
      ...(aspectRatio ? { aspect_ratio: aspectRatio } : {}),
      ...(input.referenceImageAssetIds?.length
        ? { referenceImageAssetIds: input.referenceImageAssetIds }
        : {}),
      ...(input.referenceAudioAssetIds?.length
        ? { referenceAudioAssetIds: input.referenceAudioAssetIds }
        : {}),
    }
  },
  costInCredits(input) {
    return creditsFromUsd(museVideo2ExtendCostInDollars(input))
  },
  costInDollars: museVideo2ExtendCostInDollars,
  getPriceScenarios() {
    const scenarios: PriceScenario[] = [
      {
        labelKey: 'priceBreakdown.museVideo2Extend.generatedPerSecond',
        price: MUSE_VIDEO_2_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
      },
      {
        labelKey: 'priceBreakdown.museVideo2Extend.sourceVideoPerSecond',
        price: MUSE_VIDEO_2_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
      },
    ]
    return scenarios
  },
  getModelLimitationItems: getMuseVideo2ExtendModelLimitationItems,
}
