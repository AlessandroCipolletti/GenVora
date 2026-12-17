import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition, PriceScenario } from '../types.js'

/** Fal extend-video. The output is only the new segment. */
export const HAPPY_WAN_EXTEND_FAL_MODEL_ID = 'alibaba/happy-wan/extend-video' as const

export const HAPPY_WAN_EXTEND_PROMPT_MAX = 25000
export const HAPPY_WAN_EXTEND_REF_VIDEOS_MAX = 9
/** Source clip plus reference videos. */
export const HAPPY_WAN_EXTEND_CLIPS_TOTAL_MAX_SECONDS = 45
export const HAPPY_WAN_EXTEND_DURATION_MIN = 2
export const HAPPY_WAN_EXTEND_DURATION_MAX = 45
export const HAPPY_WAN_EXTEND_DEFAULT_DURATION = '5'
export const HAPPY_WAN_EXTEND_DURATION_AUTO = 'auto'
/** Auto lets the provider choose the length. The preview bills this many new seconds. */
export const HAPPY_WAN_EXTEND_AUTO_BILLED_SECONDS = 5
export const HAPPY_WAN_EXTEND_DEFAULT_RESOLUTION = '1080p' as const

const USD_PER_SECOND_480P = 0.05
const USD_PER_SECOND_720P = 0.1
const USD_PER_SECOND_1080P = 0.2

export const HappyWanExtendResolutions = ['480p', '720p', '1080p'] as const
export const HappyWanExtendResolutionSchema = z.enum(HappyWanExtendResolutions)
export type HappyWanExtendResolution = z.infer<typeof HappyWanExtendResolutionSchema>

const HAPPY_WAN_EXTEND_DURATION_NUMBERS = Array.from(
  { length: HAPPY_WAN_EXTEND_DURATION_MAX - HAPPY_WAN_EXTEND_DURATION_MIN + 1 },
  (_, index) => String(HAPPY_WAN_EXTEND_DURATION_MIN + index),
)
export const HappyWanExtendDurations = [
  HAPPY_WAN_EXTEND_DURATION_AUTO,
  ...HAPPY_WAN_EXTEND_DURATION_NUMBERS,
] as const
export const HappyWanExtendDurationSchema = z.enum(HappyWanExtendDurations)

export const HappyWanExtendParamsSchema = z.object({
  resolution: HappyWanExtendResolutionSchema.default(HAPPY_WAN_EXTEND_DEFAULT_RESOLUTION),
  duration: HappyWanExtendDurationSchema.default(HAPPY_WAN_EXTEND_DEFAULT_DURATION),
  audio: z.boolean().default(true),
})
export type HappyWanExtendParams = z.infer<typeof HappyWanExtendParamsSchema>

export const HappyWanExtendGenerationInputSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(HAPPY_WAN_EXTEND_PROMPT_MAX)
    .refine((value) => /\S/.test(value)),
  videoAssetId: z.string().uuid(),
  referenceVideoAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_EXTEND_REF_VIDEOS_MAX).optional(),
  resolution: HappyWanExtendResolutionSchema.default(HAPPY_WAN_EXTEND_DEFAULT_RESOLUTION),
  duration: HappyWanExtendDurationSchema.default(HAPPY_WAN_EXTEND_DEFAULT_DURATION),
  audio: z.boolean().default(true),
  /** Filled from the source clip. Not sent to Fal. */
  videoDurationSeconds: z.number().positive().optional(),
  /** Filled from extra reference clips. Not sent to Fal. */
  referenceVideoTotalDurationSeconds: z.number().positive().optional(),
})
export type HappyWanExtendGenerationInput = z.infer<typeof HappyWanExtendGenerationInputSchema>

export function resolveHappyWanExtendFalDuration(value: unknown): number | null {
  if (
    value == null ||
    value === HAPPY_WAN_EXTEND_DURATION_AUTO ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return null
  }
  const parsed =
    typeof value === 'number' ? value : Number.parseInt(String(value).replace(/s$/i, '').trim(), 10)
  if (!Number.isFinite(parsed)) return HAPPY_WAN_EXTEND_AUTO_BILLED_SECONDS
  return Math.min(
    HAPPY_WAN_EXTEND_DURATION_MAX,
    Math.max(HAPPY_WAN_EXTEND_DURATION_MIN, Math.round(parsed)),
  )
}

export function getHappyWanExtendBillableOutputSeconds(value: unknown): number {
  return resolveHappyWanExtendFalDuration(value) ?? HAPPY_WAN_EXTEND_AUTO_BILLED_SECONDS
}

export function happyWanExtendClipsExceedMax(input: {
  sourceSeconds: number | undefined
  referenceSeconds: Array<number | undefined>
}): boolean {
  let total = 0
  let known = 0
  for (const seconds of [input.sourceSeconds, ...input.referenceSeconds]) {
    if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) continue
    total += seconds
    known += 1
  }
  if (known === 0) return false
  return total > HAPPY_WAN_EXTEND_CLIPS_TOTAL_MAX_SECONDS
}

function usdPerSecond(resolution: HappyWanExtendResolution): number {
  if (resolution === '480p') return USD_PER_SECOND_480P
  if (resolution === '720p') return USD_PER_SECOND_720P
  return USD_PER_SECOND_1080P
}

function happyWanExtendCostInDollars(input: HappyWanExtendGenerationInput): number {
  const outputSeconds = getHappyWanExtendBillableOutputSeconds(input.duration)
  const sourceSeconds =
    input.videoDurationSeconds != null &&
    Number.isFinite(input.videoDurationSeconds) &&
    input.videoDurationSeconds > 0
      ? input.videoDurationSeconds
      : 0
  const referenceSeconds =
    input.referenceVideoTotalDurationSeconds != null &&
    Number.isFinite(input.referenceVideoTotalDurationSeconds) &&
    input.referenceVideoTotalDurationSeconds > 0
      ? input.referenceVideoTotalDurationSeconds
      : 0
  return (outputSeconds + sourceSeconds + referenceSeconds) * usdPerSecond(input.resolution)
}

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: HappyWanExtendResolutions,
    defaultOption: HAPPY_WAN_EXTEND_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: HappyWanExtendDurations,
    defaultOption: HAPPY_WAN_EXTEND_DEFAULT_DURATION,
  },
  {
    type: 'boolean',
    key: 'audio',
    label: 'paramLabel.generateAudio',
    booleanPresentation: 'toggle-inline',
  },
]

function getHappyWanExtendModelLimitationItems(): ModelLimitationItem[] {
  return [
    { labelKey: 'modelLimitation.happyWanExtend.outputIsNewSegment' },
    {
      labelKey: 'modelLimitation.happyWanExtend.clipsTotal',
      labelParams: { maxSeconds: HAPPY_WAN_EXTEND_CLIPS_TOTAL_MAX_SECONDS },
    },
    {
      labelKey: 'modelLimitation.happyWanExtend.autoDuration',
      labelParams: { seconds: HAPPY_WAN_EXTEND_AUTO_BILLED_SECONDS },
    },
  ]
}

export const HAPPY_WAN_EXTEND_FEATURE: GenerationFeatureConfig<
  typeof HappyWanExtendGenerationInputSchema,
  'happy-wan-extend'
> = {
  featureId: 'happy-wan-extend',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'happy-wan-extend',
  displayName: 'Happy Wan',
  description: 'nodeDesc.happyWanExtend',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      video: 'handleDesc.videoInputHappyWanExtend',
      referenceVideos: 'handleDesc.referenceVideos.happyWanExtend',
    },
    output: 'handleDesc.outputVideo.happyWanExtend',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions() {
    return PARAMS
  },
  falModels: {
    textToImage: HAPPY_WAN_EXTEND_FAL_MODEL_ID,
    imageToImage: HAPPY_WAN_EXTEND_FAL_MODEL_ID,
  },
  generationInputSchema: HappyWanExtendGenerationInputSchema,
  providerPayloadAdapter: 'happy-wan-extend',
  inputRestrictions: {
    prompt: { maxLength: HAPPY_WAN_EXTEND_PROMPT_MAX },
    video: { maxDurationSeconds: HAPPY_WAN_EXTEND_CLIPS_TOTAL_MAX_SECONDS },
  },
  getFalModelId() {
    return HAPPY_WAN_EXTEND_FAL_MODEL_ID
  },
  buildFalPayload(input) {
    const duration = resolveHappyWanExtendFalDuration(input.duration)
    return {
      prompt: input.prompt,
      videoAssetId: input.videoAssetId,
      duration,
      resolution: input.resolution,
      audio: input.audio !== false,
      ...(input.referenceVideoAssetIds?.length
        ? { referenceVideoAssetIds: input.referenceVideoAssetIds }
        : {}),
    }
  },
  costInCredits(input) {
    return creditsFromUsd(happyWanExtendCostInDollars(input))
  },
  costInDollars: happyWanExtendCostInDollars,
  getPriceScenarios() {
    const scenarios: PriceScenario[] = [
      {
        labelKey: 'priceBreakdown.happyWanExtend.perSecond480',
        price: USD_PER_SECOND_480P,
        priceIsPerSecondUsd: true,
      },
      {
        labelKey: 'priceBreakdown.happyWanExtend.perSecond720',
        price: USD_PER_SECOND_720P,
        priceIsPerSecondUsd: true,
      },
      {
        labelKey: 'priceBreakdown.happyWanExtend.perSecond1080',
        price: USD_PER_SECOND_1080P,
        priceIsPerSecondUsd: true,
      },
    ]
    return scenarios
  },
  getModelLimitationItems: getHappyWanExtendModelLimitationItems,
}
