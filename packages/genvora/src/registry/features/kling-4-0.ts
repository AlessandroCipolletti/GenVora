import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ModelLimitationItem,
  ParamDefinition,
} from '../types.js'
import {
  KLING_40_FAL_IMAGE_INPUT_RESTRICTIONS,
  KLING_40_FAL_PROMPT_MAX_LENGTH,
  KLING_40_FAL_REF_IMAGES_MAX,
  KLING_40_FAL_REF_VIDEOS_MAX,
} from './kling-4-0-fal-limits.js'
import {
  KLING_40_COMBINED_MEDIA_USD_PER_SECOND,
  KLING_40_STANDARD_USD_PER_SECOND,
  kling40CombinedMediaBillableSeconds,
} from './kling-4-0-pricing.js'

export const KLING_40_PROMPT_MAX_LENGTH = KLING_40_FAL_PROMPT_MAX_LENGTH
export const KLING_40_DEFAULT_DURATION = '10' as const
export const KLING_40_DEFAULT_ASPECT_RATIO = '9:16' as const
export const KLING_40_DEFAULT_RESOLUTION = '1080p' as const
export const KLING_40_FAL_MODEL_TEXT_TO_VIDEO = 'kling/v4/text-to-video'
export const KLING_40_FAL_MODEL_IMAGE_TO_VIDEO = 'kling/v4/image-to-video'
export const KLING_40_FAL_MODEL_REFERENCE_TO_VIDEO =
  'kling/v4/reference-to-video'
export const KLING_40_REF_IMAGES_MAX = KLING_40_FAL_REF_IMAGES_MAX
export const KLING_40_REF_VIDEOS_MAX = KLING_40_FAL_REF_VIDEOS_MAX
export const KLING_40_IMAGE_MAX_FILE_SIZE_BYTES =
  KLING_40_FAL_IMAGE_INPUT_RESTRICTIONS.maxFileSizeBytes!
export const KLING_40_IMAGE_MIN_SIZE_PX =
  KLING_40_FAL_IMAGE_INPUT_RESTRICTIONS.minWidth!
export const KLING_40_IMAGE_MIN_ASPECT_RATIO_WIDTH_OVER_HEIGHT =
  KLING_40_FAL_IMAGE_INPUT_RESTRICTIONS.minAspectRatioWidthOverHeight!
export const KLING_40_IMAGE_MAX_ASPECT_RATIO_WIDTH_OVER_HEIGHT =
  KLING_40_FAL_IMAGE_INPUT_RESTRICTIONS.maxAspectRatioWidthOverHeight!

export const Kling40Resolutions = ['720p', '1080p'] as const
export const Kling40ResolutionSchema = z.enum(Kling40Resolutions)
export type Kling40Resolution = z.infer<typeof Kling40ResolutionSchema>

export const Kling40AspectRatios = ['16:9', '9:16', '1:1', '21:9'] as const
export const Kling40AspectRatioSchema = z.enum(Kling40AspectRatios)

export const Kling40AspectRatiosWithAuto = [
  'auto',
  ...Kling40AspectRatios,
] as const
export const Kling40AspectRatioWithAutoSchema = z.enum(
  Kling40AspectRatiosWithAuto,
)

export const Kling40Durations = [
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '17',
  '18',
  '19',
  '20',
  '21',
  '22',
  '23',
  '24',
  '25',
  '26',
  '27',
  '28',
  '29',
  '30',
] as const
export const Kling40DurationSchema = z.enum(Kling40Durations)

const Kling40DurationPreprocess = z.preprocess((val) => {
  if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  if (typeof val !== 'string') return val
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  return Kling40Durations.includes(
    normalized as (typeof Kling40Durations)[number],
  )
    ? normalized
    : KLING_40_DEFAULT_DURATION
}, Kling40DurationSchema.default(KLING_40_DEFAULT_DURATION))

const Kling40AspectRatioPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return KLING_40_DEFAULT_ASPECT_RATIO
  }
  if (
    typeof val === 'string' &&
    Kling40AspectRatiosWithAuto.includes(
      val as (typeof Kling40AspectRatiosWithAuto)[number],
    )
  ) {
    return val
  }
  return KLING_40_DEFAULT_ASPECT_RATIO
}, Kling40AspectRatioWithAutoSchema.default(KLING_40_DEFAULT_ASPECT_RATIO))

export const Kling40ParamsSchema = z.object({
  aspectRatio: Kling40AspectRatioPreprocess,
  resolution: Kling40ResolutionSchema.default(KLING_40_DEFAULT_RESOLUTION),
  duration: Kling40DurationSchema.default(KLING_40_DEFAULT_DURATION),
})
export type Kling40Params = z.infer<typeof Kling40ParamsSchema>

export function kling40HasReferenceInput(input: {
  referenceImageAssetIds?: string[]
  referenceVideoAssetIds?: string[]
}): boolean {
  return (
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0
  )
}

export const Kling40GenerationInputSchema = z
  .object({
    prompt: z.string().min(1).max(KLING_40_PROMPT_MAX_LENGTH),
    referenceImageAssetIds: z
      .array(z.string().uuid())
      .max(KLING_40_REF_IMAGES_MAX)
      .optional(),
    referenceVideoAssetIds: z
      .array(z.string().uuid())
      .max(KLING_40_REF_VIDEOS_MAX)
      .optional(),
    firstFrameAssetId: z.string().uuid().optional(),
    lastFrameAssetId: z.string().uuid().optional(),
    aspectRatio: Kling40AspectRatioPreprocess,
    resolution: Kling40ResolutionSchema.default(KLING_40_DEFAULT_RESOLUTION),
    duration: Kling40DurationPreprocess,
    referenceVideoTotalDurationSeconds: z.number().nonnegative().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.lastFrameAssetId && !data.firstFrameAssetId) {
      ctx.addIssue({
        code: 'custom',
        path: ['lastFrameAssetId'],
        message: 'End frame requires a start frame',
      })
    }
    const hasFrame = Boolean(data.firstFrameAssetId || data.lastFrameAssetId)
    if (hasFrame && kling40HasReferenceInput(data)) {
      ctx.addIssue({
        code: 'custom',
        path: ['referenceImageAssetIds'],
        message: 'Frames and references cannot be combined',
      })
    }
  })
export type Kling40GenerationInput = z.infer<
  typeof Kling40GenerationInputSchema
>

const KLING_40_IMAGE_RESTRICTIONS = KLING_40_FAL_IMAGE_INPUT_RESTRICTIONS

export function getKling40ModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.kling40.durationRange',
      labelParams: { minSeconds: 3, maxSeconds: 30 },
    },
    {
      labelKey: 'modelLimitation.kling40.refImagesMax',
      labelParams: { maxImages: KLING_40_REF_IMAGES_MAX },
    },
    {
      labelKey: 'modelLimitation.kling40.refVideos',
      labelParams: {
        maxVideos: KLING_40_REF_VIDEOS_MAX,
        minSeconds: 3,
        maxSeconds: 30,
        totalMaxSeconds: 30,
      },
    },
    {
      labelKey: 'modelLimitation.kling40.promptMaxLength',
      labelParams: { maxLength: KLING_40_PROMPT_MAX_LENGTH },
    },
    { labelKey: 'modelLimitation.kling40.refVideoTechnical' },
    { labelKey: 'modelLimitation.kling40.framesVsReferences' },
    { labelKey: 'modelLimitation.kling40.elementsNotSupported' },
  ]
}

const TEXT_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Kling40AspectRatios,
  },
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

const IMAGE_TO_VIDEO_PARAMS: ParamDefinition[] = [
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

const REFERENCE_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Kling40AspectRatiosWithAuto,
  },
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

const DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'referenceImages',
    visibleWhen: { noneConnected: ['firstFrame'] },
    connectBlockedWhenConnected: ['firstFrame', 'lastFrame'],
  },
  {
    handleId: 'referenceVideos',
    visibleWhen: { noneConnected: ['firstFrame'] },
    connectBlockedWhenConnected: ['firstFrame', 'lastFrame'],
  },
  {
    handleId: 'firstFrame',
    visibleWhen: {
      noneConnected: ['referenceImages', 'referenceVideos'],
    },
    connectBlockedWhenConnected: ['referenceImages', 'referenceVideos'],
  },
  {
    handleId: 'lastFrame',
    visibleWhen: {
      allConnected: ['firstFrame'],
      noneConnected: ['referenceImages', 'referenceVideos'],
    },
    connectBlockedWhenConnected: ['referenceImages', 'referenceVideos'],
  },
]

function durationSeconds(input: { duration?: string }): number {
  const parsed = Number.parseInt(
    String(input.duration ?? KLING_40_DEFAULT_DURATION),
    10,
  )
  return parsed >= 3 && parsed <= 30 ? parsed : 5
}

function resolutionOf(input: { resolution?: string }): Kling40Resolution {
  return Kling40Resolutions.includes(input.resolution as Kling40Resolution)
    ? (input.resolution as Kling40Resolution)
    : KLING_40_DEFAULT_RESOLUTION
}

function hasReferenceVideos(input: {
  referenceVideoAssetIds?: string[]
}): boolean {
  return (input.referenceVideoAssetIds?.length ?? 0) > 0
}

export function kling40CostInDollars(input: {
  prompt?: string
  duration?: string
  resolution?: string
  referenceImageAssetIds?: string[]
  referenceVideoAssetIds?: string[]
  referenceVideoTotalDurationSeconds?: number
}): number {
  const resolution = resolutionOf(input)
  const outputSeconds = durationSeconds(input)
  if (!kling40HasReferenceInput(input)) {
    return outputSeconds * KLING_40_STANDARD_USD_PER_SECOND[resolution]
  }
  if (!hasReferenceVideos(input)) {
    return outputSeconds * KLING_40_STANDARD_USD_PER_SECOND[resolution]
  }
  const referenceInputSeconds =
    input.referenceVideoTotalDurationSeconds != null &&
    Number.isFinite(input.referenceVideoTotalDurationSeconds)
      ? input.referenceVideoTotalDurationSeconds
      : 0
  const billable = kling40CombinedMediaBillableSeconds(
    referenceInputSeconds,
    outputSeconds,
  )
  return billable * KLING_40_COMBINED_MEDIA_USD_PER_SECOND[resolution]
}

export const KLING_40_FEATURE: GenerationFeatureConfig<
  typeof Kling40GenerationInputSchema,
  'kling-4-0'
> = {
  featureId: 'kling-4-0',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'kling-4-0',
  displayName: 'Kling 4.0',
  description: 'nodeDesc.kling40',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.kling40',
      referenceVideos: 'handleDesc.referenceVideos.kling40',
      firstFrame: 'handleDesc.firstFrame.kling40',
      lastFrame: 'handleDesc.lastFrame.kling40',
    },
    output: 'handleDesc.outputVideo.kling40',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: TEXT_TO_VIDEO_PARAMS,
  getParamDefinitions(context) {
    const input = context.input as Kling40GenerationInput | undefined
    if (input && kling40HasReferenceInput(input)) {
      return REFERENCE_TO_VIDEO_PARAMS
    }
    const hasFirstFrame = typeof input?.firstFrameAssetId === 'string'
    return hasFirstFrame ? IMAGE_TO_VIDEO_PARAMS : TEXT_TO_VIDEO_PARAMS
  },
  falModels: {
    textToImage: KLING_40_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: KLING_40_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: Kling40GenerationInputSchema,
  providerPayloadAdapter: 'kling-4-0',
  inputRestrictions: {
    prompt: { maxLength: KLING_40_PROMPT_MAX_LENGTH },
    referenceImages: KLING_40_IMAGE_RESTRICTIONS,
    firstFrame: KLING_40_IMAGE_RESTRICTIONS,
    lastFrame: KLING_40_IMAGE_RESTRICTIONS,
  },
  getModelLimitationItems: getKling40ModelLimitationItems,
  getFalModelId(input) {
    if (kling40HasReferenceInput(input)) {
      return KLING_40_FAL_MODEL_REFERENCE_TO_VIDEO
    }
    return input.firstFrameAssetId
      ? KLING_40_FAL_MODEL_IMAGE_TO_VIDEO
      : KLING_40_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const duration = durationSeconds(input)
    const resolution = resolutionOf(input)
    const base = {
      prompt: input.prompt,
      duration,
      resolution,
    }

    if (kling40HasReferenceInput(input)) {
      return {
        ...base,
        aspect_ratio: input.aspectRatio ?? KLING_40_DEFAULT_ASPECT_RATIO,
        ...(input.referenceImageAssetIds?.length
          ? { referenceImageAssetIds: input.referenceImageAssetIds }
          : {}),
        ...(input.referenceVideoAssetIds?.length
          ? { referenceVideoAssetIds: input.referenceVideoAssetIds }
          : {}),
      }
    }

    if (input.firstFrameAssetId) {
      return {
        ...base,
        firstFrameAssetId: input.firstFrameAssetId,
        ...(input.lastFrameAssetId && {
          lastFrameAssetId: input.lastFrameAssetId,
        }),
      }
    }

    const aspectRatio = input.aspectRatio ?? KLING_40_DEFAULT_ASPECT_RATIO
    return {
      ...base,
      aspect_ratio:
        aspectRatio === 'auto' ? KLING_40_DEFAULT_ASPECT_RATIO : aspectRatio,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return kling40CostInDollars(input)
  },
  getPriceScenarios() {
    return [
      ...Kling40Resolutions.map((resolution) => ({
        labelKey: 'priceBreakdown.kling40.perSecond',
        labelParams: { resolution },
        price: KLING_40_STANDARD_USD_PER_SECOND[resolution],
        priceIsPerSecondUsd: true,
      })),
      ...Kling40Resolutions.map((resolution) => ({
        labelKey: 'priceBreakdown.kling40.withVideoRefPerSecond',
        labelParams: { resolution },
        price: KLING_40_COMBINED_MEDIA_USD_PER_SECOND[resolution],
        priceIsPerSecondUsd: true,
      })),
    ]
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'referenceImageAssetIds',
      'referenceVideoAssetIds',
      'firstFrameAssetId',
      'lastFrameAssetId',
      'aspectRatio',
      'duration',
      'resolution',
    ],
  },
}
