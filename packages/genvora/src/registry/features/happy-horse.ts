import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
  PriceScenario,
} from '../types.js'

/** Fal OpenAPI v1.1: prompt max 2500 characters (text / reference-to-video). */
export const HAPPY_HORSE_PROMPT_MAX = 2500
/** Reference-to-video: 1–9 images per Fal schema. */
export const HAPPY_HORSE_REF_IMAGES_MAX = 9
/** Reference-to-video requires at least one reference image when using that route. */
export const HAPPY_HORSE_REF_IMAGES_MIN = 1
/** Image-to-video: first frame max 20 MB (v1.1; v1.0 was 10 MB). */
export const HAPPY_HORSE_FIRST_FRAME_MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024
/** Image-to-video: aspect ratio width÷height must be within [1:2.5, 2.5:1]. */
export const HAPPY_HORSE_FIRST_FRAME_MIN_ASPECT_RATIO_WIDTH_OVER_HEIGHT =
  1 / 2.5
export const HAPPY_HORSE_FIRST_FRAME_MAX_ASPECT_RATIO_WIDTH_OVER_HEIGHT = 2.5

export const HAPPY_HORSE_FAL_MODEL_TEXT_TO_VIDEO =
  'alibaba/happy-horse/v1.1/text-to-video'
export const HAPPY_HORSE_FAL_MODEL_IMAGE_TO_VIDEO =
  'alibaba/happy-horse/v1.1/image-to-video'
export const HAPPY_HORSE_FAL_MODEL_REFERENCE_TO_VIDEO =
  'alibaba/happy-horse/v1.1/reference-to-video'

export const HAPPY_HORSE_DEFAULT_ASPECT_RATIO = '9:16' as const
export const HAPPY_HORSE_DEFAULT_RESOLUTION = '1080p' as const
export const HAPPY_HORSE_DEFAULT_DURATION = 10

/** Fal list pricing (v1.1): $/s of output video (720p vs 1080p). */
const USD_PER_SEC_720P = 0.14
const USD_PER_SEC_1080P = 0.18

export const HappyHorseAspectRatios = [
  '16:9',
  '9:16',
  '1:1',
  '4:3',
  '3:4',
  '21:9',
  '9:21',
  '5:4',
  '4:5',
] as const
export const HappyHorseAspectRatioSchema = z.enum(HappyHorseAspectRatios)
export type HappyHorseAspectRatio = z.infer<typeof HappyHorseAspectRatioSchema>

export const HappyHorseResolutions = ['720p', '1080p'] as const
export const HappyHorseResolutionSchema = z.enum(HappyHorseResolutions)
export type HappyHorseResolution = z.infer<typeof HappyHorseResolutionSchema>

export const HappyHorseDurationOptionStrings = [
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
] as const
export const HappyHorseDurationStringSchema = z.enum(
  HappyHorseDurationOptionStrings,
)
export type HappyHorseDurationString = z.infer<
  typeof HappyHorseDurationStringSchema
>

const HappyHorseDurationPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return String(HAPPY_HORSE_DEFAULT_DURATION)
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    const clamped = Math.min(15, Math.max(3, Math.round(val)))
    return String(clamped)
  }
  if (typeof val === 'string') {
    const n = Number.parseInt(val.replace(/s$/i, '').trim(), 10)
    if (Number.isFinite(n)) {
      return String(Math.min(15, Math.max(3, n)))
    }
  }
  return String(HAPPY_HORSE_DEFAULT_DURATION)
}, HappyHorseDurationStringSchema.default('10'))

function durationStringToInt(s: string | undefined): number {
  const n = Number.parseInt(String(s ?? HAPPY_HORSE_DEFAULT_DURATION), 10)
  if (!Number.isFinite(n)) return HAPPY_HORSE_DEFAULT_DURATION
  return Math.min(15, Math.max(3, n))
}

export const HappyHorseParamsSchema = z.object({
  aspectRatio: HappyHorseAspectRatioSchema.default(
    HAPPY_HORSE_DEFAULT_ASPECT_RATIO,
  ),
  resolution: HappyHorseResolutionSchema.default(
    HAPPY_HORSE_DEFAULT_RESOLUTION,
  ),
  duration: HappyHorseDurationPreprocess,
})
export type HappyHorseParams = z.infer<typeof HappyHorseParamsSchema>

export const HappyHorseGenerationInputSchema = z
  .object({
    prompt: z.string().min(1).max(HAPPY_HORSE_PROMPT_MAX),
    referenceImageAssetIds: z
      .array(z.string().uuid())
      .max(HAPPY_HORSE_REF_IMAGES_MAX)
      .optional(),
    firstFrameAssetId: z.string().uuid().optional(),
    aspectRatio: HappyHorseAspectRatioSchema.default(
      HAPPY_HORSE_DEFAULT_ASPECT_RATIO,
    ),
    resolution: HappyHorseResolutionSchema.default(
      HAPPY_HORSE_DEFAULT_RESOLUTION,
    ),
    duration: HappyHorseDurationPreprocess,
  })
  .refine(
    (data) => {
      const refCount = data.referenceImageAssetIds?.length ?? 0
      const hasFirst = Boolean(data.firstFrameAssetId)
      return !(refCount > 0 && hasFirst)
    },
    {
      message:
        'Use either start frame or reference images, not both (Happy Horse API).',
      path: ['firstFrameAssetId'],
    },
  )
export type HappyHorseGenerationInput = z.infer<
  typeof HappyHorseGenerationInputSchema
>

const HAPPY_HORSE_PARAM_FULL: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: HappyHorseAspectRatios,
    defaultOption: HAPPY_HORSE_DEFAULT_ASPECT_RATIO,
  },
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: HappyHorseResolutions,
    defaultOption: HAPPY_HORSE_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: HappyHorseDurationOptionStrings,
    defaultOption: String(HAPPY_HORSE_DEFAULT_DURATION),
  },
]

/** Image-to-video OpenAPI has no `aspect_ratio`; show automatic (disabled) when start frame is used. */
const HAPPY_HORSE_PARAM_I2V: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatioAutomatic',
    options: ['auto'],
    disabled: true,
  },
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: HappyHorseResolutions,
    defaultOption: HAPPY_HORSE_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: HappyHorseDurationOptionStrings,
    defaultOption: String(HAPPY_HORSE_DEFAULT_DURATION),
  },
]

function happyHorseUsesImageToVideoParams(context: {
  input: Record<string, unknown> | null
  firstFrameHandleConnected?: boolean
}): boolean {
  if (context.firstFrameHandleConnected === true) return true
  const firstFrameAssetId = context.input?.firstFrameAssetId
  return typeof firstFrameAssetId === 'string' && firstFrameAssetId.length > 0
}

const HAPPY_HORSE_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'referenceImages',
    visibleWhen: { noneConnected: ['firstFrame'] },
    connectBlockedWhenConnected: ['firstFrame'],
  },
  {
    handleId: 'firstFrame',
    visibleWhen: { noneConnected: ['referenceImages'] },
    connectBlockedWhenConnected: ['referenceImages'],
  },
]

function happyHorseUsdPerSecond(resolution: string | undefined): number {
  return resolution === '720p' ? USD_PER_SEC_720P : USD_PER_SEC_1080P
}

function happyHorseBillableSeconds(input: HappyHorseGenerationInput): number {
  return durationStringToInt(input.duration as string | undefined)
}

function happyHorseCostInDollars(input: HappyHorseGenerationInput): number {
  const res = input.resolution ?? HAPPY_HORSE_DEFAULT_RESOLUTION
  return happyHorseBillableSeconds(input) * happyHorseUsdPerSecond(res)
}

export const HAPPY_HORSE_FEATURE: GenerationFeatureConfig<
  typeof HappyHorseGenerationInputSchema,
  'happy-horse'
> = {
  featureId: 'happy-horse',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'happy-horse',
  displayName: 'Happy Horse',
  description: 'nodeDesc.happyHorse',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.happyHorse',
      firstFrame: 'handleDesc.firstFrame.happyHorse',
    },
    output: 'handleDesc.outputVideo.happyHorse',
  },
  dynamicInputRules: HAPPY_HORSE_DYNAMIC_INPUT_RULES,
  paramDefinitions: HAPPY_HORSE_PARAM_FULL,
  getParamDefinitions(context) {
    if (happyHorseUsesImageToVideoParams(context)) return HAPPY_HORSE_PARAM_I2V
    return HAPPY_HORSE_PARAM_FULL
  },
  falModels: {
    textToImage: HAPPY_HORSE_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: HAPPY_HORSE_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: HappyHorseGenerationInputSchema,
  providerPayloadAdapter: 'happy-horse',
  inputRestrictions: {
    prompt: { maxLength: HAPPY_HORSE_PROMPT_MAX },
    /** Fal: shortest side ≥ 400 px (720p+ recommended); enforce min 400×400 for validation. */
    referenceImages: {
      minWidth: 400,
      minHeight: 400,
      maxFileSizeBytes: 10 * 1024 * 1024,
    },
    /** Fal v1.1 I2V: dimensions ≥ 300 px; aspect ratio 1:2.5–2.5:1; max 20 MB. */
    firstFrame: {
      minWidth: 300,
      minHeight: 300,
      maxFileSizeBytes: HAPPY_HORSE_FIRST_FRAME_MAX_FILE_SIZE_BYTES,
      minAspectRatioWidthOverHeight:
        HAPPY_HORSE_FIRST_FRAME_MIN_ASPECT_RATIO_WIDTH_OVER_HEIGHT,
      maxAspectRatioWidthOverHeight:
        HAPPY_HORSE_FIRST_FRAME_MAX_ASPECT_RATIO_WIDTH_OVER_HEIGHT,
    },
  },
  getFalModelId(input) {
    const refCount = input.referenceImageAssetIds?.length ?? 0
    if (refCount > 0) return HAPPY_HORSE_FAL_MODEL_REFERENCE_TO_VIDEO
    if (input.firstFrameAssetId) return HAPPY_HORSE_FAL_MODEL_IMAGE_TO_VIDEO
    return HAPPY_HORSE_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const durationSec = durationStringToInt(
      input.duration as string | undefined,
    )
    const resolution = input.resolution ?? HAPPY_HORSE_DEFAULT_RESOLUTION
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      resolution,
      duration: durationSec,
      enable_safety_checker: true,
    }
    const refCount = input.referenceImageAssetIds?.length ?? 0
    if (refCount > 0) {
      return {
        ...base,
        aspect_ratio: input.aspectRatio ?? HAPPY_HORSE_DEFAULT_ASPECT_RATIO,
        referenceImageAssetIds: input.referenceImageAssetIds,
      }
    }
    if (input.firstFrameAssetId) {
      return {
        ...base,
        firstFrameAssetId: input.firstFrameAssetId,
      }
    }
    return {
      ...base,
      aspect_ratio: input.aspectRatio ?? HAPPY_HORSE_DEFAULT_ASPECT_RATIO,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(happyHorseCostInDollars(input))
  },
  costInDollars: happyHorseCostInDollars,
  getPriceScenarios(): PriceScenario[] {
    const scenarios: PriceScenario[] = []
    const pushBlock = (
      labelPrefix: 'textOnly' | 'startFrame' | 'referenceImages',
    ) => {
      for (const resolution of HappyHorseResolutions) {
        const suffix = resolution === '720p' ? '720' : '1080'
        scenarios.push({
          labelKey: `priceBreakdown.happyHorse.${labelPrefix}${suffix}`,
          price: happyHorseUsdPerSecond(resolution),
          priceIsPerSecondUsd: true,
        })
      }
    }
    pushBlock('textOnly')
    pushBlock('startFrame')
    pushBlock('referenceImages')
    return scenarios
  },
}
