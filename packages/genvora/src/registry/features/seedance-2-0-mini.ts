import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
  PriceScenario,
} from '../types.js'

/** Max reference images per product rules (Fal allows up to 9; we cap at 6). */
export const SEEDANCE_20_MINI_REF_IMAGES_MAX = 6
export const SEEDANCE_20_MINI_REF_VIDEOS_MAX = 3
export const SEEDANCE_20_MINI_REF_AUDIOS_MAX = 3
/** Max total reference files across images, videos, and audios (Fal). */
export const SEEDANCE_20_MINI_REF_TOTAL_MAX = 12

/** Internal fallback when aspect ratio is missing (not shown in UI). */
export const SEEDANCE_20_MINI_FALLBACK_ASPECT_RATIO = '9:16' as const
export const SEEDANCE_20_MINI_DURATION_AUTO = 'auto' as const
/** Fal `duration: "auto"` — billed internally as 10 seconds. */
export const SEEDANCE_20_MINI_AUTO_BILLABLE_DURATION = '10' as const

export const Seedance20MiniResolutions = ['480p', '720p'] as const
export const Seedance20MiniResolutionSchema = z.enum(Seedance20MiniResolutions)
export type Seedance20MiniResolution = z.infer<
  typeof Seedance20MiniResolutionSchema
>

/** Billable numeric durations (seconds) sent to Fal when not using auto. */
export const Seedance20MiniDurations = [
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
export type Seedance20MiniDuration = (typeof Seedance20MiniDurations)[number]

/** UI + schema values: auto first, then numeric seconds (no fixed default in UI). */
export const Seedance20MiniDurationParamOptions = [
  SEEDANCE_20_MINI_DURATION_AUTO,
  ...Seedance20MiniDurations,
] as const
export const Seedance20MiniDurationSchema = z.enum(
  Seedance20MiniDurationParamOptions,
)
export type Seedance20MiniDurationParam = z.infer<
  typeof Seedance20MiniDurationSchema
>

export const Seedance20MiniAspectRatios = [
  '21:9',
  '16:9',
  '4:3',
  '1:1',
  '3:4',
  '9:16',
] as const
export const Seedance20MiniAspectRatioSchema = z.enum(
  Seedance20MiniAspectRatios,
)
export type Seedance20MiniAspectRatio = z.infer<
  typeof Seedance20MiniAspectRatioSchema
>

const Seedance20MiniAspectRatioPreprocess = z.preprocess((val) => {
  if (val === 'auto' || val === undefined || val === null) {
    return SEEDANCE_20_MINI_FALLBACK_ASPECT_RATIO
  }
  return val
}, Seedance20MiniAspectRatioSchema.default(SEEDANCE_20_MINI_FALLBACK_ASPECT_RATIO))

const Seedance20MiniResolutionPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return Seedance20MiniResolutions[0]
  }
  if (
    typeof val === 'string' &&
    Seedance20MiniResolutions.includes(val as Seedance20MiniResolution)
  ) {
    return val
  }
  return Seedance20MiniResolutions[0]
}, Seedance20MiniResolutionSchema.default(Seedance20MiniResolutions[0]))

export function isSeedance20MiniAutoDuration(duration: unknown): boolean {
  return (
    typeof duration === 'string' &&
    duration.trim().toLowerCase() === SEEDANCE_20_MINI_DURATION_AUTO
  )
}

/** Value sent to Fal for `duration` (`"auto"` or `"4"`–`"15"`). */
export function resolveSeedance20MiniFalDuration(duration: unknown): string {
  if (isSeedance20MiniAutoDuration(duration)) {
    return SEEDANCE_20_MINI_DURATION_AUTO
  }
  if (typeof duration === 'number' && Number.isFinite(duration)) {
    const rounded = Math.round(duration)
    if (rounded >= 4 && rounded <= 15) {
      return String(rounded)
    }
  }
  if (typeof duration !== 'string') {
    return SEEDANCE_20_MINI_DURATION_AUTO
  }
  const trimmed = duration.trim()
  if (
    Seedance20MiniDurations.includes(
      trimmed as (typeof Seedance20MiniDurations)[number],
    )
  ) {
    return trimmed
  }
  const normalized = trimmed.endsWith('s') ? trimmed.slice(0, -1) : trimmed
  const num = Number.parseInt(normalized, 10)
  if (!Number.isFinite(num)) return SEEDANCE_20_MINI_DURATION_AUTO
  if (num < 4) return '4'
  if (num > 15) return '15'
  return String(num)
}

const Seedance20MiniDurationPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return SEEDANCE_20_MINI_DURATION_AUTO
  }
  if (isSeedance20MiniAutoDuration(val)) {
    return SEEDANCE_20_MINI_DURATION_AUTO
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return resolveSeedance20MiniFalDuration(val)
  }
  if (typeof val !== 'string') return val
  if (
    Seedance20MiniDurations.includes(
      val as (typeof Seedance20MiniDurations)[number],
    )
  ) {
    return val
  }
  return resolveSeedance20MiniFalDuration(val)
}, Seedance20MiniDurationSchema.default(SEEDANCE_20_MINI_DURATION_AUTO))

export const Seedance20MiniParamsBaseSchema = z.object({
  resolution: Seedance20MiniResolutionPreprocess,
  duration: Seedance20MiniDurationPreprocess,
  aspectRatio: Seedance20MiniAspectRatioPreprocess,
})

export const Seedance20MiniParamsSchema = Seedance20MiniParamsBaseSchema
export type Seedance20MiniParams = z.infer<typeof Seedance20MiniParamsSchema>

/** Fal text-to-video: prompt max length from OpenAPI-style docs. */
const SEEDANCE_MINI_PROMPT_MAX = 20000

const Seedance20MiniGenerationInputBaseSchema = z.object({
  prompt: z.string().min(1).max(SEEDANCE_MINI_PROMPT_MAX),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(SEEDANCE_20_MINI_REF_IMAGES_MAX)
    .optional(),
  referenceVideoAssetIds: z
    .array(z.string().uuid())
    .max(SEEDANCE_20_MINI_REF_VIDEOS_MAX)
    .optional(),
  referenceAudioAssetIds: z
    .array(z.string().uuid())
    .max(SEEDANCE_20_MINI_REF_AUDIOS_MAX)
    .optional(),
  firstFrameAssetId: z.string().uuid().optional(),
  lastFrameAssetId: z.string().uuid().optional(),
  resolution: Seedance20MiniResolutionPreprocess,
  duration: Seedance20MiniDurationPreprocess,
  aspectRatio: Seedance20MiniAspectRatioPreprocess,
})

export const Seedance20MiniGenerationInputSchema =
  Seedance20MiniGenerationInputBaseSchema
export type Seedance20MiniGenerationInput = z.infer<
  typeof Seedance20MiniGenerationInputSchema
>

const TEXT_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Seedance20MiniResolutions,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Seedance20MiniDurationParamOptions,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Seedance20MiniAspectRatios,
  },
]

const FIRST_FRAME_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Seedance20MiniResolutions,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Seedance20MiniDurationParamOptions,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatioAutomatic',
    options: ['auto'],
    disabled: true,
  },
]

function getSeedance20MiniParamDefinitions(context: {
  input?: Record<string, unknown> | null
  firstFrameHandleConnected?: boolean
}): ParamDefinition[] {
  const hasFirstFrame =
    context.firstFrameHandleConnected === true ||
    typeof context.input?.firstFrameAssetId === 'string'
  return hasFirstFrame ? FIRST_FRAME_PARAMS : TEXT_TO_VIDEO_PARAMS
}

const SEEDANCE_20_MINI_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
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
    handleId: 'referenceAudios',
    visibleWhen: { noneConnected: ['firstFrame'] },
    connectBlockedWhenConnected: ['firstFrame', 'lastFrame'],
  },
  {
    handleId: 'firstFrame',
    visibleWhen: {
      noneConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'],
    },
    connectBlockedWhenConnected: [
      'referenceImages',
      'referenceVideos',
      'referenceAudios',
    ],
  },
  {
    handleId: 'lastFrame',
    visibleWhen: {
      allConnected: ['firstFrame'],
      noneConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'],
    },
    connectBlockedWhenConnected: [
      'referenceImages',
      'referenceVideos',
      'referenceAudios',
    ],
  },
]

/** USD per second at 480p (Fal list pricing). */
const USD_PER_SEC_480 = 0.0721
/** USD per second at 720p (Fal list pricing). */
const USD_PER_SEC_720 = 0.1547
/** Reference-to-video with video inputs: per-second multiplier (Fal). */
const REF_VIDEO_RATE_MULTIPLIER = 0.6
const AUTO_BILLABLE_DURATION_SECONDS = Number.parseInt(
  SEEDANCE_20_MINI_AUTO_BILLABLE_DURATION,
  10,
)

function hasAnyReferenceInput(input: Seedance20MiniGenerationInput): boolean {
  return (
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0 ||
    (input.referenceAudioAssetIds?.length ?? 0) > 0
  )
}

/** Seconds used for credits/USD when duration is `auto` or invalid. */
export function getSeedance20MiniBillableDurationSeconds(
  duration: string | undefined,
): number {
  if (isSeedance20MiniAutoDuration(duration)) {
    return AUTO_BILLABLE_DURATION_SECONDS
  }
  const d = duration ?? SEEDANCE_20_MINI_DURATION_AUTO
  const n = Number.parseInt(String(d), 10)
  return Number.isFinite(n) && n > 0 ? n : AUTO_BILLABLE_DURATION_SECONDS
}

function billableDurationSeconds(input: Seedance20MiniGenerationInput): number {
  return getSeedance20MiniBillableDurationSeconds(input.duration)
}

function baseUsdPerSecond(input: Seedance20MiniGenerationInput): number {
  const res = input.resolution ?? Seedance20MiniResolutions[0]
  let rate = res === '720p' ? USD_PER_SEC_720 : USD_PER_SEC_480
  if (hasAnyReferenceInput(input)) {
    const hasRefVideo = (input.referenceVideoAssetIds?.length ?? 0) > 0
    if (hasRefVideo) rate *= REF_VIDEO_RATE_MULTIPLIER
  }
  return rate
}

function seedance20MiniCostInDollars(
  input: Seedance20MiniGenerationInput,
): number {
  return billableDurationSeconds(input) * baseUsdPerSecond(input)
}

function resolveFalAspectRatio(input: Seedance20MiniGenerationInput): string {
  if (input.firstFrameAssetId) {
    return 'auto'
  }
  return input.aspectRatio ?? SEEDANCE_20_MINI_FALLBACK_ASPECT_RATIO
}

export const SEEDANCE_20_MINI_FEATURE: GenerationFeatureConfig<
  typeof Seedance20MiniGenerationInputSchema,
  'seedance-2-0-mini'
> = {
  featureId: 'seedance-2-0-mini',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'seedance-2-0-mini',
  displayName: 'Seedance 2.0 Mini',
  description: 'nodeDesc.seedance20Mini',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.seedance20Mini',
      referenceVideos: 'handleDesc.referenceVideos.seedance20Mini',
      referenceAudios: 'handleDesc.referenceAudios.seedance20Mini',
      firstFrame: 'handleDesc.firstFrame.seedance20Mini',
      lastFrame: 'handleDesc.lastFrame.seedance20Mini',
    },
    output: 'handleDesc.outputVideo.seedance20Mini',
  },
  dynamicInputRules: SEEDANCE_20_MINI_DYNAMIC_INPUT_RULES,
  getParamDefinitions(context) {
    return getSeedance20MiniParamDefinitions(context)
  },
  falModels: {
    textToImage: 'bytedance/seedance-2.0/mini/text-to-video',
    imageToImage: 'bytedance/seedance-2.0/mini/image-to-video',
  },
  generationInputSchema: Seedance20MiniGenerationInputSchema,
  providerPayloadAdapter: 'seedance-2-0',
  inputRestrictions: {
    prompt: { maxLength: SEEDANCE_MINI_PROMPT_MAX },
  },
  getFalModelId(input) {
    if (hasAnyReferenceInput(input)) {
      return 'bytedance/seedance-2.0/mini/reference-to-video'
    }
    if (input.firstFrameAssetId) {
      return 'bytedance/seedance-2.0/mini/image-to-video'
    }
    return 'bytedance/seedance-2.0/mini/text-to-video'
  },
  buildFalPayload(input) {
    const resolution = input.resolution ?? Seedance20MiniResolutions[0]
    const duration = resolveSeedance20MiniFalDuration(input.duration)
    const aspectRatio = resolveFalAspectRatio(input)

    const base: Record<string, unknown> = {
      prompt: input.prompt,
      resolution,
      duration,
      aspect_ratio: aspectRatio,
      generate_audio: true,
    }

    if (hasAnyReferenceInput(input)) {
      return {
        ...base,
        ...(input.referenceImageAssetIds?.length
          ? { referenceImageAssetIds: input.referenceImageAssetIds }
          : {}),
        ...(input.referenceVideoAssetIds?.length
          ? { referenceVideoAssetIds: input.referenceVideoAssetIds }
          : {}),
        ...(input.referenceAudioAssetIds?.length
          ? { referenceAudioAssetIds: input.referenceAudioAssetIds }
          : {}),
        ...(input.firstFrameAssetId
          ? { firstFrameAssetId: input.firstFrameAssetId }
          : {}),
        ...(input.lastFrameAssetId
          ? { lastFrameAssetId: input.lastFrameAssetId }
          : {}),
      }
    }

    if (input.firstFrameAssetId) {
      return {
        ...base,
        firstFrameAssetId: input.firstFrameAssetId,
        ...(input.lastFrameAssetId
          ? { lastFrameAssetId: input.lastFrameAssetId }
          : {}),
      }
    }

    return base
  },
  costInCredits(input) {
    return creditsFromUsd(seedance20MiniCostInDollars(input))
  },
  costInDollars: seedance20MiniCostInDollars,
  getPriceScenarios() {
    const sampleImageId = '00000000-0000-4000-8000-000000000001'
    const sampleVideoId = '00000000-0000-4000-8000-000000000002'
    const scenarios: PriceScenario[] = []

    const resolutionVariants: Array<{
      resolution: (typeof Seedance20MiniResolutions)[number]
      keySuffix: string
    }> = [
      { resolution: '480p', keySuffix: '480' },
      { resolution: '720p', keySuffix: '720' },
    ]

    const pushPerSecondBlock = (
      labelPrefix: 'justPrompt' | 'withImages' | 'withVideo',
      extra: Partial<Seedance20MiniGenerationInput>,
    ) => {
      for (const { resolution, keySuffix } of resolutionVariants) {
        const input: Seedance20MiniGenerationInput = {
          prompt: 'x',
          resolution,
          duration: '10',
          aspectRatio: SEEDANCE_20_MINI_FALLBACK_ASPECT_RATIO,
          ...extra,
        }
        scenarios.push({
          labelKey: `priceBreakdown.seedance20Mini.${labelPrefix}${keySuffix}`,
          price: baseUsdPerSecond(input),
          priceIsPerSecondUsd: true,
        })
      }
    }

    const pushAutoDurationBlock = (
      labelPrefix: 'justPrompt' | 'withImages' | 'withVideo',
      extra: Partial<Seedance20MiniGenerationInput>,
    ) => {
      for (const { resolution, keySuffix } of resolutionVariants) {
        const input: Seedance20MiniGenerationInput = {
          prompt: 'x',
          resolution,
          duration: SEEDANCE_20_MINI_DURATION_AUTO,
          aspectRatio: SEEDANCE_20_MINI_FALLBACK_ASPECT_RATIO,
          ...extra,
        }
        scenarios.push({
          labelKey: `priceBreakdown.seedance20Mini.${labelPrefix}Auto${keySuffix}`,
          price: seedance20MiniCostInDollars(input),
        })
      }
    }

    pushPerSecondBlock('justPrompt', {})
    pushPerSecondBlock('withImages', {
      referenceImageAssetIds: [sampleImageId],
    })
    pushPerSecondBlock('withVideo', {
      referenceVideoAssetIds: [sampleVideoId],
    })
    pushAutoDurationBlock('justPrompt', {})
    pushAutoDurationBlock('withImages', {
      referenceImageAssetIds: [sampleImageId],
    })
    pushAutoDurationBlock('withVideo', {
      referenceVideoAssetIds: [sampleVideoId],
    })

    return scenarios
  },
}
