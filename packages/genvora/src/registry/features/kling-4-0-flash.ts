import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ModelLimitationItem,
  ParamDefinition,
} from '../types.js'
import {
  KLING_40_FLASH_FAL_DURATION_MAX_SECONDS,
  KLING_40_FLASH_FAL_DURATION_MIN_SECONDS,
  KLING_40_FLASH_FAL_IMAGE_INPUT_RESTRICTIONS,
  KLING_40_FLASH_FAL_PROMPT_MAX_LENGTH,
  KLING_40_FLASH_FAL_REF_IMAGES_MAX,
  KLING_40_FLASH_FAL_REF_VIDEOS_MAX,
  KLING_40_FLASH_FAL_REF_VIDEO_MAX_SECONDS,
  KLING_40_FLASH_FAL_REF_VIDEO_MIN_SECONDS,
  KLING_40_FLASH_FAL_REF_VIDEO_TOTAL_MAX_SECONDS,
} from './kling-4-0-flash-limits.js'
import {
  KLING_40_FLASH_COMBINED_MEDIA_USD_PER_SECOND,
  KLING_40_FLASH_STANDARD_USD_PER_SECOND,
  kling40CombinedMediaBillableSeconds,
} from './kling-4-0-pricing.js'

const KLING_40_FLASH_PROMPT_MAX_LENGTH = KLING_40_FLASH_FAL_PROMPT_MAX_LENGTH
export const KLING_40_FLASH_DEFAULT_DURATION = '5' as const
const KLING_40_FLASH_DEFAULT_ASPECT_RATIO = '9:16' as const
/** Flash is 720p only; always sent to Fal and not exposed as a node param. */
const KLING_40_FLASH_RESOLUTION = '720p' as const
export const KLING_40_FLASH_FAL_MODEL_TEXT_TO_VIDEO =
  'kling/v4/flash/text-to-video'
export const KLING_40_FLASH_FAL_MODEL_IMAGE_TO_VIDEO =
  'kling/v4/flash/image-to-video'
export const KLING_40_FLASH_FAL_MODEL_REFERENCE_TO_VIDEO =
  'kling/v4/flash/reference-to-video'

export const KLING_40_FLASH_REF_IMAGES_MAX = KLING_40_FLASH_FAL_REF_IMAGES_MAX
export const KLING_40_FLASH_REF_VIDEOS_MAX = KLING_40_FLASH_FAL_REF_VIDEOS_MAX

const Kling40FlashAspectRatios = [
  '16:9',
  '9:16',
  '1:1',
  '4:3',
  '3:4',
  '21:9',
] as const

/** Reference-to-video additionally accepts `auto` (adapts to the references). */
const Kling40FlashAspectRatiosWithAuto = [
  'auto',
  ...Kling40FlashAspectRatios,
] as const
const Kling40FlashAspectRatioWithAutoSchema = z.enum(
  Kling40FlashAspectRatiosWithAuto,
)

export const Kling40FlashDurations = [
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
] as const
const Kling40FlashDurationSchema = z.enum(Kling40FlashDurations)

const Kling40FlashDurationPreprocess = z.preprocess((val) => {
  if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  if (typeof val !== 'string') return val
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  return (Kling40FlashDurations as readonly string[]).includes(normalized)
    ? normalized
    : KLING_40_FLASH_DEFAULT_DURATION
}, Kling40FlashDurationSchema.default(KLING_40_FLASH_DEFAULT_DURATION))

const Kling40FlashAspectRatioPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return KLING_40_FLASH_DEFAULT_ASPECT_RATIO
  }
  if (
    typeof val === 'string' &&
    (Kling40FlashAspectRatiosWithAuto as readonly string[]).includes(val)
  ) {
    return val
  }
  return KLING_40_FLASH_DEFAULT_ASPECT_RATIO
}, Kling40FlashAspectRatioWithAutoSchema.default(KLING_40_FLASH_DEFAULT_ASPECT_RATIO))

export const Kling40FlashParamsSchema = z.object({
  aspectRatio: Kling40FlashAspectRatioPreprocess,
  duration: Kling40FlashDurationSchema.default(KLING_40_FLASH_DEFAULT_DURATION),
})
export type Kling40FlashParams = z.infer<typeof Kling40FlashParamsSchema>

export function kling40FlashHasReferenceInput(input: {
  referenceImageAssetIds?: string[]
  referenceVideoAssetIds?: string[]
}): boolean {
  return (
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0
  )
}

export const Kling40FlashGenerationInputSchema = z
  .object({
    prompt: z.string().min(1).max(KLING_40_FLASH_PROMPT_MAX_LENGTH),
    referenceImageAssetIds: z
      .array(z.string().uuid())
      .max(KLING_40_FLASH_REF_IMAGES_MAX)
      .optional(),
    referenceVideoAssetIds: z
      .array(z.string().uuid())
      .max(KLING_40_FLASH_REF_VIDEOS_MAX)
      .optional(),
    firstFrameAssetId: z.string().uuid().optional(),
    aspectRatio: Kling40FlashAspectRatioPreprocess,
    duration: Kling40FlashDurationPreprocess,
    referenceVideoTotalDurationSeconds: z.number().nonnegative().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.firstFrameAssetId && kling40FlashHasReferenceInput(data)) {
      ctx.addIssue({
        code: 'custom',
        path: ['referenceImageAssetIds'],
        message: 'Frames and references cannot be combined',
      })
    }
  })
export type Kling40FlashGenerationInput = z.infer<
  typeof Kling40FlashGenerationInputSchema
>

export function getKling40FlashModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.kling40.durationRange',
      labelParams: {
        minSeconds: KLING_40_FLASH_FAL_DURATION_MIN_SECONDS,
        maxSeconds: KLING_40_FLASH_FAL_DURATION_MAX_SECONDS,
      },
    },
    { labelKey: 'modelLimitation.kling40Flash.resolution720Only' },
    {
      labelKey: 'modelLimitation.kling40.refImagesMax',
      labelParams: { maxImages: KLING_40_FLASH_REF_IMAGES_MAX },
    },
    {
      labelKey: 'modelLimitation.kling40.refVideos',
      labelParams: {
        maxVideos: KLING_40_FLASH_REF_VIDEOS_MAX,
        minSeconds: KLING_40_FLASH_FAL_REF_VIDEO_MIN_SECONDS,
        maxSeconds: KLING_40_FLASH_FAL_REF_VIDEO_MAX_SECONDS,
        totalMaxSeconds: KLING_40_FLASH_FAL_REF_VIDEO_TOTAL_MAX_SECONDS,
      },
    },
    {
      labelKey: 'modelLimitation.kling40.promptMaxLength',
      labelParams: { maxLength: KLING_40_FLASH_PROMPT_MAX_LENGTH },
    },
    { labelKey: 'modelLimitation.kling40.refVideoTechnical' },
    { labelKey: 'modelLimitation.kling40Flash.noEndFrame' },
    { labelKey: 'modelLimitation.kling40.framesVsReferences' },
    { labelKey: 'modelLimitation.kling40.elementsNotSupported' },
  ]
}

const TEXT_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Kling40FlashAspectRatios,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Kling40FlashDurations,
  },
]

/** Image-to-video: the output aspect ratio follows the start frame. */
const IMAGE_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Kling40FlashDurations,
  },
]

const REFERENCE_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Kling40FlashAspectRatiosWithAuto,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Kling40FlashDurations,
  },
]

const DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'referenceImages',
    visibleWhen: { noneConnected: ['firstFrame'] },
    connectBlockedWhenConnected: ['firstFrame'],
  },
  {
    handleId: 'referenceVideos',
    visibleWhen: { noneConnected: ['firstFrame'] },
    connectBlockedWhenConnected: ['firstFrame'],
  },
  {
    handleId: 'firstFrame',
    visibleWhen: {
      noneConnected: ['referenceImages', 'referenceVideos'],
    },
    connectBlockedWhenConnected: ['referenceImages', 'referenceVideos'],
  },
]

function durationSeconds(input: { duration?: string }): number {
  const parsed = Number.parseInt(
    String(input.duration ?? KLING_40_FLASH_DEFAULT_DURATION),
    10,
  )
  return parsed >= KLING_40_FLASH_FAL_DURATION_MIN_SECONDS &&
    parsed <= KLING_40_FLASH_FAL_DURATION_MAX_SECONDS
    ? parsed
    : Number(KLING_40_FLASH_DEFAULT_DURATION)
}

export function kling40FlashCostInDollars(
  input: Kling40FlashGenerationInput,
): number {
  const outputSeconds = durationSeconds(input)
  if ((input.referenceVideoAssetIds?.length ?? 0) === 0) {
    return outputSeconds * KLING_40_FLASH_STANDARD_USD_PER_SECOND
  }
  const referenceInputSeconds =
    input.referenceVideoTotalDurationSeconds != null &&
    Number.isFinite(input.referenceVideoTotalDurationSeconds)
      ? input.referenceVideoTotalDurationSeconds
      : 0
  return (
    kling40CombinedMediaBillableSeconds(referenceInputSeconds, outputSeconds) *
    KLING_40_FLASH_COMBINED_MEDIA_USD_PER_SECOND
  )
}

export const KLING_40_FLASH_FEATURE: GenerationFeatureConfig<
  typeof Kling40FlashGenerationInputSchema,
  'kling-4-0-flash'
> = {
  featureId: 'kling-4-0-flash',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'kling-4-0-flash',
  displayName: 'Kling 4.0 Flash',
  description: 'nodeDesc.kling40Flash',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.kling40Flash',
      referenceVideos: 'handleDesc.referenceVideos.kling40Flash',
      firstFrame: 'handleDesc.firstFrame.kling40Flash',
    },
    output: 'handleDesc.outputVideo.kling40',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: TEXT_TO_VIDEO_PARAMS,
  getParamDefinitions(context) {
    const input = context.input as Kling40FlashGenerationInput | undefined
    if (input && kling40FlashHasReferenceInput(input)) {
      return REFERENCE_TO_VIDEO_PARAMS
    }
    const hasFirstFrame = typeof input?.firstFrameAssetId === 'string'
    return hasFirstFrame ? IMAGE_TO_VIDEO_PARAMS : TEXT_TO_VIDEO_PARAMS
  },
  falModels: {
    textToImage: KLING_40_FLASH_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: KLING_40_FLASH_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: Kling40FlashGenerationInputSchema,
  providerPayloadAdapter: 'kling-4-0',
  inputRestrictions: {
    prompt: { maxLength: KLING_40_FLASH_PROMPT_MAX_LENGTH },
    referenceImages: KLING_40_FLASH_FAL_IMAGE_INPUT_RESTRICTIONS,
    firstFrame: KLING_40_FLASH_FAL_IMAGE_INPUT_RESTRICTIONS,
  },
  getModelLimitationItems: getKling40FlashModelLimitationItems,
  /**
   * Text-to-video by default, image-to-video with a start frame, and
   * reference-to-video when reference images or videos are connected.
   */
  getFalModelId(input) {
    if (kling40FlashHasReferenceInput(input)) {
      return KLING_40_FLASH_FAL_MODEL_REFERENCE_TO_VIDEO
    }
    return input.firstFrameAssetId
      ? KLING_40_FLASH_FAL_MODEL_IMAGE_TO_VIDEO
      : KLING_40_FLASH_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const base = {
      prompt: input.prompt,
      duration: durationSeconds(input),
      resolution: KLING_40_FLASH_RESOLUTION,
    }

    if (kling40FlashHasReferenceInput(input)) {
      return {
        ...base,
        aspect_ratio: input.aspectRatio ?? KLING_40_FLASH_DEFAULT_ASPECT_RATIO,
        ...(input.referenceImageAssetIds?.length
          ? { referenceImageAssetIds: input.referenceImageAssetIds }
          : {}),
        ...(input.referenceVideoAssetIds?.length
          ? { referenceVideoAssetIds: input.referenceVideoAssetIds }
          : {}),
      }
    }

    if (input.firstFrameAssetId) {
      return { ...base, firstFrameAssetId: input.firstFrameAssetId }
    }

    const aspectRatio = input.aspectRatio ?? KLING_40_FLASH_DEFAULT_ASPECT_RATIO
    return {
      ...base,
      aspect_ratio:
        aspectRatio === 'auto'
          ? KLING_40_FLASH_DEFAULT_ASPECT_RATIO
          : aspectRatio,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return kling40FlashCostInDollars(input)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.kling40Flash.perSecond',
        price: KLING_40_FLASH_STANDARD_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
      },
      {
        labelKey: 'priceBreakdown.kling40Flash.withVideoRefPerSecond',
        price: KLING_40_FLASH_COMBINED_MEDIA_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
      },
    ]
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'referenceImageAssetIds',
      'referenceVideoAssetIds',
      'firstFrameAssetId',
      'aspectRatio',
      'duration',
    ],
  },
}
