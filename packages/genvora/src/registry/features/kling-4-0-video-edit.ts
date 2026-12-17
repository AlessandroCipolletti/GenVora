import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  GenerationFeatureConfig,
  ModelLimitationItem,
  ParamDefinition,
} from '../types.js'
import {
  KLING_40_FAL_IMAGE_INPUT_RESTRICTIONS,
  KLING_40_FAL_PROMPT_MAX_LENGTH,
  KLING_40_FAL_PROVIDER_VIDEO_RESTRICTIONS,
  KLING_40_FAL_REF_IMAGES_MAX,
} from './kling-4-0-fal-limits.js'
import {
  Kling40Durations,
  Kling40DurationSchema,
  Kling40ResolutionSchema,
  Kling40Resolutions,
  KLING_40_DEFAULT_DURATION,
  KLING_40_DEFAULT_RESOLUTION,
  KLING_40_PROMPT_MAX_LENGTH,
} from './kling-4-0.js'
import {
  KLING_40_COMBINED_MEDIA_USD_PER_SECOND,
  kling40CombinedMediaBillableSeconds,
} from './kling-4-0-pricing.js'

export const KLING_40_VIDEO_EDIT_FAL_MODEL_ID = 'kling/v4/video-to-video/edit'
export const KLING_40_VIDEO_EDIT_REF_IMAGES_MAX = KLING_40_FAL_REF_IMAGES_MAX
export const KLING_40_VIDEO_EDIT_MIN_SECONDS =
  KLING_40_FAL_PROVIDER_VIDEO_RESTRICTIONS.minDurationSeconds!
export const KLING_40_VIDEO_EDIT_MAX_SECONDS =
  KLING_40_FAL_PROVIDER_VIDEO_RESTRICTIONS.maxDurationSeconds!
export const KLING_40_VIDEO_EDIT_MIN_DIMENSION_PX =
  KLING_40_FAL_PROVIDER_VIDEO_RESTRICTIONS.minWidth!
export const KLING_40_VIDEO_EDIT_MAX_DIMENSION_PX =
  KLING_40_FAL_PROVIDER_VIDEO_RESTRICTIONS.maxInputLongestSidePixels!
export const KLING_40_VIDEO_EDIT_MAX_FILE_BYTES =
  KLING_40_FAL_PROVIDER_VIDEO_RESTRICTIONS.maxFileSizeBytes!

export const Kling40VideoEditParamsSchema = z.object({
  resolution: Kling40ResolutionSchema.default(KLING_40_DEFAULT_RESOLUTION),
  duration: Kling40DurationSchema.default(KLING_40_DEFAULT_DURATION),
})
export type Kling40VideoEditParams = z.infer<typeof Kling40VideoEditParamsSchema>

export const Kling40VideoEditGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(KLING_40_FAL_PROMPT_MAX_LENGTH),
  videoAssetId: z.string().uuid(),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(KLING_40_VIDEO_EDIT_REF_IMAGES_MAX)
    .optional(),
  videoDurationSeconds: z.number().positive().optional(),
  resolution: Kling40ResolutionSchema.default(KLING_40_DEFAULT_RESOLUTION),
  duration: Kling40DurationSchema.default(KLING_40_DEFAULT_DURATION),
})
export type Kling40VideoEditGenerationInput = z.infer<
  typeof Kling40VideoEditGenerationInputSchema
>

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Kling40Resolutions,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Kling40Durations,
  },
]

function outputDurationSeconds(input: { duration?: string }): number {
  const parsed = Number.parseInt(
    String(input.duration ?? KLING_40_DEFAULT_DURATION),
    10,
  )
  return parsed >= 3 && parsed <= 30 ? parsed : 5
}

function resolutionOf(input: {
  resolution?: string
}): (typeof Kling40Resolutions)[number] {
  return Kling40Resolutions.includes(
    input.resolution as (typeof Kling40Resolutions)[number],
  )
    ? (input.resolution as (typeof Kling40Resolutions)[number])
    : KLING_40_DEFAULT_RESOLUTION
}

export function kling40VideoEditUsd(
  input: Pick<
    Kling40VideoEditGenerationInput,
    'duration' | 'resolution' | 'videoDurationSeconds'
  >,
): number {
  const outputSeconds = outputDurationSeconds(input)
  const inputSeconds =
    input.videoDurationSeconds != null &&
    Number.isFinite(input.videoDurationSeconds) &&
    input.videoDurationSeconds > 0
      ? input.videoDurationSeconds
      : outputSeconds
  const billable = kling40CombinedMediaBillableSeconds(
    inputSeconds,
    outputSeconds,
  )
  return billable * KLING_40_COMBINED_MEDIA_USD_PER_SECOND[resolutionOf(input)]
}

export function getKling40VideoEditModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.kling40VideoEdit.sourceVideo',
      labelParams: {
        minSeconds: KLING_40_VIDEO_EDIT_MIN_SECONDS,
        maxSeconds: KLING_40_VIDEO_EDIT_MAX_SECONDS,
        minPx: KLING_40_VIDEO_EDIT_MIN_DIMENSION_PX,
        maxPx: KLING_40_VIDEO_EDIT_MAX_DIMENSION_PX,
        maxMb: Math.round(KLING_40_VIDEO_EDIT_MAX_FILE_BYTES / (1024 * 1024)),
      },
    },
    {
      labelKey: 'modelLimitation.kling40VideoEdit.refImagesMax',
      labelParams: { maxImages: KLING_40_VIDEO_EDIT_REF_IMAGES_MAX },
    },
    {
      labelKey: 'modelLimitation.kling40VideoEdit.promptMaxLength',
      labelParams: { maxLength: KLING_40_PROMPT_MAX_LENGTH },
    },
    { labelKey: 'modelLimitation.kling40VideoEdit.elementsNotSupported' },
  ]
}

export const KLING_40_VIDEO_EDIT_FEATURE: GenerationFeatureConfig<
  typeof Kling40VideoEditGenerationInputSchema,
  'kling-4-0-video-edit'
> = {
  featureId: 'kling-4-0-video-edit',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'kling-4-0-video-edit',
  displayName: 'Kling 4.0 Edit',
  description: 'nodeDesc.kling40VideoEdit',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      video: 'handleDesc.videoInputKling40VideoEdit',
      referenceImages: 'handleDesc.referenceImages.kling40VideoEdit',
    },
    output: 'handleDesc.outputVideo.kling40VideoEdit',
  },
  paramDefinitions: PARAMS,
  falModels: {
    textToImage: KLING_40_VIDEO_EDIT_FAL_MODEL_ID,
  },
  generationInputSchema: Kling40VideoEditGenerationInputSchema,
  providerPayloadAdapter: 'kling-4-0-video-edit',
  inputRestrictions: {
    prompt: { maxLength: KLING_40_FAL_PROMPT_MAX_LENGTH },
    video: KLING_40_FAL_PROVIDER_VIDEO_RESTRICTIONS,
    referenceImages: KLING_40_FAL_IMAGE_INPUT_RESTRICTIONS,
  },
  getModelLimitationItems: getKling40VideoEditModelLimitationItems,
  getFalModelId() {
    return KLING_40_VIDEO_EDIT_FAL_MODEL_ID
  },
  buildFalPayload(input) {
    return {
      prompt: input.prompt,
      videoAssetId: input.videoAssetId,
      duration: outputDurationSeconds(input),
      resolution: resolutionOf(input),
      ...(input.referenceImageAssetIds?.length
        ? { referenceImageAssetIds: input.referenceImageAssetIds }
        : {}),
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return kling40VideoEditUsd(input)
  },
  getPriceScenarios() {
    return Kling40Resolutions.map((resolution) => ({
      labelKey: 'priceBreakdown.kling40VideoEdit.perSecond',
      labelParams: { resolution },
      price: KLING_40_COMBINED_MEDIA_USD_PER_SECOND[resolution],
      priceIsPerSecondUsd: true,
    }))
  },
}
