import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
  PriceScenario,
} from '../types.js'

/** Fal reference-to-video limits (OpenAPI). */
export const SEEDANCE_25_REF_IMAGES_MAX = 30
export const SEEDANCE_25_REF_VIDEOS_MAX = 10
export const SEEDANCE_25_REF_AUDIOS_MAX = 10
/** Max total reference files across images, videos, and audios (Fal). */
export const SEEDANCE_25_REF_TOTAL_MAX = 50

export const SEEDANCE_25_DEFAULT_RESOLUTION = '1080p' as const
export const SEEDANCE_25_DEFAULT_DURATION = '10' as const
/** Fal `duration: "auto"` — billed internally as {@link SEEDANCE_25_DEFAULT_DURATION} seconds. */
export const SEEDANCE_25_DURATION_AUTO = 'auto' as const
export const SEEDANCE_25_DEFAULT_ASPECT_RATIO = '9:16' as const

export const Seedance25Resolutions = ['480p', '720p', '1080p'] as const
export const Seedance25ResolutionSchema = z.enum(Seedance25Resolutions)
export type Seedance25Resolution = z.infer<typeof Seedance25ResolutionSchema>

export const SEEDANCE_25_DURATION_MIN_SECONDS = 4
export const SEEDANCE_25_DURATION_MAX_SECONDS = 30

/** Billable numeric durations (seconds) sent to Fal when not using auto. */
export const Seedance25Durations = Array.from(
  {
    length:
      SEEDANCE_25_DURATION_MAX_SECONDS - SEEDANCE_25_DURATION_MIN_SECONDS + 1,
  },
  (_, i) => String(i + SEEDANCE_25_DURATION_MIN_SECONDS),
) as unknown as readonly [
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
]
export type Seedance25Duration = (typeof Seedance25Durations)[number]

/** UI + schema values: auto first, then numeric seconds. Default remains `"10"`. */
export const Seedance25DurationParamOptions = [
  SEEDANCE_25_DURATION_AUTO,
  ...Seedance25Durations,
] as const
export const Seedance25DurationSchema = z.enum(Seedance25DurationParamOptions)
export type Seedance25DurationParam = z.infer<typeof Seedance25DurationSchema>

export const Seedance25AspectRatios = [
  'auto',
  '21:9',
  '16:9',
  '4:3',
  '1:1',
  '3:4',
  '9:16',
] as const
export const Seedance25AspectRatioSchema = z.enum(Seedance25AspectRatios)
export type Seedance25AspectRatio = z.infer<typeof Seedance25AspectRatioSchema>

export const Seedance25AspectRatioPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return SEEDANCE_25_DEFAULT_ASPECT_RATIO
  }
  if (
    typeof val === 'string' &&
    Seedance25AspectRatios.includes(val as Seedance25AspectRatio)
  ) {
    return val
  }
  return SEEDANCE_25_DEFAULT_ASPECT_RATIO
}, Seedance25AspectRatioSchema.default(SEEDANCE_25_DEFAULT_ASPECT_RATIO))

const Seedance25ResolutionPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return SEEDANCE_25_DEFAULT_RESOLUTION
  }
  if (
    typeof val === 'string' &&
    Seedance25Resolutions.includes(val as Seedance25Resolution)
  ) {
    return val
  }
  return SEEDANCE_25_DEFAULT_RESOLUTION
}, Seedance25ResolutionSchema.default(SEEDANCE_25_DEFAULT_RESOLUTION))

export function isSeedance25AutoDuration(duration: unknown): boolean {
  return (
    typeof duration === 'string' &&
    duration.trim().toLowerCase() === SEEDANCE_25_DURATION_AUTO
  )
}

/** Value sent to Fal for `duration` (`"auto"` or `"4"`–`"30"`). */
export function resolveSeedance25FalDuration(duration: unknown): string {
  if (isSeedance25AutoDuration(duration)) {
    return SEEDANCE_25_DURATION_AUTO
  }
  if (typeof duration === 'number' && Number.isFinite(duration)) {
    const rounded = Math.round(duration)
    if (
      rounded >= SEEDANCE_25_DURATION_MIN_SECONDS &&
      rounded <= SEEDANCE_25_DURATION_MAX_SECONDS
    ) {
      return String(rounded)
    }
  }
  if (typeof duration !== 'string') {
    return SEEDANCE_25_DEFAULT_DURATION
  }
  const trimmed = duration.trim()
  if (
    Seedance25Durations.includes(
      trimmed as (typeof Seedance25Durations)[number],
    )
  ) {
    return trimmed
  }
  const normalized = trimmed.endsWith('s') ? trimmed.slice(0, -1) : trimmed
  const num = Number.parseInt(normalized, 10)
  if (!Number.isFinite(num)) return SEEDANCE_25_DEFAULT_DURATION
  if (num < SEEDANCE_25_DURATION_MIN_SECONDS) {
    return String(SEEDANCE_25_DURATION_MIN_SECONDS)
  }
  if (num > SEEDANCE_25_DURATION_MAX_SECONDS) {
    return String(SEEDANCE_25_DURATION_MAX_SECONDS)
  }
  return String(num)
}

export const Seedance25DurationPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return SEEDANCE_25_DEFAULT_DURATION
  }
  if (isSeedance25AutoDuration(val)) {
    return SEEDANCE_25_DURATION_AUTO
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return resolveSeedance25FalDuration(val)
  }
  if (typeof val !== 'string') return val
  if (
    Seedance25Durations.includes(val as (typeof Seedance25Durations)[number])
  ) {
    return val
  }
  return resolveSeedance25FalDuration(val)
}, Seedance25DurationSchema.default(SEEDANCE_25_DEFAULT_DURATION))

export const Seedance25ParamsSchema = z.object({
  resolution: Seedance25ResolutionPreprocess,
  duration: Seedance25DurationPreprocess,
  aspectRatio: Seedance25AspectRatioPreprocess,
})
export type Seedance25Params = z.infer<typeof Seedance25ParamsSchema>

/** Fal text-to-video: prompt max length from OpenAPI-style docs. */
export const SEEDANCE_PROMPT_MAX = 20000

const Seedance25GenerationInputBaseSchema = z.object({
  prompt: z.string().min(1).max(SEEDANCE_PROMPT_MAX),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(SEEDANCE_25_REF_IMAGES_MAX)
    .optional(),
  referenceVideoAssetIds: z
    .array(z.string().uuid())
    .max(SEEDANCE_25_REF_VIDEOS_MAX)
    .optional(),
  referenceAudioAssetIds: z
    .array(z.string().uuid())
    .max(SEEDANCE_25_REF_AUDIOS_MAX)
    .optional(),
  firstFrameAssetId: z.string().uuid().optional(),
  lastFrameAssetId: z.string().uuid().optional(),
  resolution: Seedance25ResolutionPreprocess,
  duration: Seedance25DurationPreprocess,
  aspectRatio: Seedance25AspectRatioPreprocess,
})

export const Seedance25GenerationInputSchema =
  Seedance25GenerationInputBaseSchema
export type Seedance25GenerationInput = z.infer<
  typeof Seedance25GenerationInputSchema
>

function getSeedance25ParamDefinitions(): ParamDefinition[] {
  return [
    {
      type: 'select',
      key: 'resolution',
      label: 'paramLabel.resolution',
      options: Seedance25Resolutions,
      defaultOption: SEEDANCE_25_DEFAULT_RESOLUTION,
    },
    {
      type: 'select',
      key: 'duration',
      label: 'paramLabel.duration',
      options: Seedance25DurationParamOptions,
      defaultOption: SEEDANCE_25_DEFAULT_DURATION,
    },
    {
      type: 'select',
      key: 'aspectRatio',
      label: 'paramLabel.aspectRatio',
      options: Seedance25AspectRatios,
    },
  ]
}

export const SEEDANCE_25_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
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

/** USD per second (720p, 16:9) — Fal list pricing for text / image / reference without video-input multiplier. */
const USD_PER_SEC_720 = 0.473
/** USD per second (480p, 16:9). */
const USD_PER_SEC_480 = 0.2205
/**
 * 1080p vs 720p per-second ratio from Fal token pricing at 16:9
 * (1920×1080×24/1024 tokens/s × $0.0234/1k vs $0.473/s list 720p).
 */
const RESOLUTION_1080_TO_720_RATIO =
  (((1920 * 1080 * 24) / 1024) * (0.0234 / 1000)) / USD_PER_SEC_720
/** 480p vs 720p ratio (Fal 16:9 list rates). */
const RESOLUTION_480_FACTOR = USD_PER_SEC_480 / USD_PER_SEC_720
/** Reference-to-video with video inputs: per-second multiplier (Fal). */
const REF_VIDEO_RATE_MULTIPLIER = 0.6
const DEFAULT_DURATION_SECONDS = Number.parseInt(
  SEEDANCE_25_DEFAULT_DURATION,
  10,
)

function hasAnyReferenceInput(input: Seedance25GenerationInput): boolean {
  return (
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0 ||
    (input.referenceAudioAssetIds?.length ?? 0) > 0
  )
}

/** Seconds used for credits/USD when duration is `auto` or invalid (always {@link SEEDANCE_25_DEFAULT_DURATION}). */
export function getSeedance25BillableDurationSeconds(
  duration: string | undefined,
): number {
  if (isSeedance25AutoDuration(duration)) {
    return DEFAULT_DURATION_SECONDS
  }
  const d = duration ?? SEEDANCE_25_DEFAULT_DURATION
  const n = Number.parseInt(String(d), 10)
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_DURATION_SECONDS
}

function billableDurationSeconds(input: Seedance25GenerationInput): number {
  return getSeedance25BillableDurationSeconds(input.duration)
}

function baseUsdPerSecond(input: Seedance25GenerationInput): number {
  const res = input.resolution ?? SEEDANCE_25_DEFAULT_RESOLUTION
  const resFactor =
    res === '480p'
      ? RESOLUTION_480_FACTOR
      : res === '1080p'
        ? RESOLUTION_1080_TO_720_RATIO
        : 1
  let rate = USD_PER_SEC_720 * resFactor
  if (hasAnyReferenceInput(input)) {
    const hasRefVideo = (input.referenceVideoAssetIds?.length ?? 0) > 0
    if (hasRefVideo) rate *= REF_VIDEO_RATE_MULTIPLIER
  }
  return rate
}

function seedance25CostInDollars(input: Seedance25GenerationInput): number {
  return billableDurationSeconds(input) * baseUsdPerSecond(input)
}

export const SEEDANCE_25_FEATURE: GenerationFeatureConfig<
  typeof Seedance25GenerationInputSchema,
  'seedance-2-5'
> = {
  featureId: 'seedance-2-5',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'seedance-2-5',
  displayName: 'Seedance 2.5',
  description: 'nodeDesc.seedance25',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.seedance25',
      referenceVideos: 'handleDesc.referenceVideos.seedance25',
      referenceAudios: 'handleDesc.referenceAudios.seedance25',
      firstFrame: 'handleDesc.firstFrame.seedance25',
      lastFrame: 'handleDesc.lastFrame.seedance25',
    },
    output: 'handleDesc.outputVideo.seedance25',
  },
  dynamicInputRules: SEEDANCE_25_DYNAMIC_INPUT_RULES,
  getParamDefinitions() {
    return getSeedance25ParamDefinitions()
  },
  falModels: {
    textToImage: 'bytedance/seedance-2.5/text-to-video',
    imageToImage: 'bytedance/seedance-2.5/image-to-video',
  },
  generationInputSchema: Seedance25GenerationInputSchema,
  providerPayloadAdapter: 'seedance-2-5',
  inputRestrictions: {
    prompt: { maxLength: SEEDANCE_PROMPT_MAX },
  },
  inferAspectRatioFromFirstFrame: {
    allowedRatios: Seedance25AspectRatios.filter((r) => r !== 'auto'),
  },
  getFalModelId(input) {
    if (hasAnyReferenceInput(input)) {
      return 'bytedance/seedance-2.5/reference-to-video'
    }
    if (input.firstFrameAssetId) {
      return 'bytedance/seedance-2.5/image-to-video'
    }
    return 'bytedance/seedance-2.5/text-to-video'
  },
  buildFalPayload(input) {
    const resolution = input.resolution ?? SEEDANCE_25_DEFAULT_RESOLUTION
    const duration = resolveSeedance25FalDuration(input.duration)
    const aspectRatio = input.aspectRatio ?? SEEDANCE_25_DEFAULT_ASPECT_RATIO

    const base: Record<string, unknown> = {
      prompt: input.prompt,
      resolution,
      duration,
      generate_audio: true,
    }

    if (hasAnyReferenceInput(input)) {
      return {
        ...base,
        aspect_ratio: aspectRatio,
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
        aspect_ratio: 'auto',
        firstFrameAssetId: input.firstFrameAssetId,
        ...(input.lastFrameAssetId
          ? { lastFrameAssetId: input.lastFrameAssetId }
          : {}),
      }
    }

    return {
      ...base,
      aspect_ratio: aspectRatio,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(seedance25CostInDollars(input))
  },
  costInDollars: seedance25CostInDollars,
  getPriceScenarios() {
    const sampleImageId = '00000000-0000-4000-8000-000000000001'
    const sampleVideoId = '00000000-0000-4000-8000-000000000002'
    const scenarios: PriceScenario[] = []

    const resolutionVariants: Array<{
      resolution: (typeof Seedance25Resolutions)[number]
      keySuffix: string
    }> = [
      { resolution: '480p', keySuffix: '480' },
      { resolution: '720p', keySuffix: '720' },
      { resolution: '1080p', keySuffix: '1080' },
    ]

    const pushPerSecondBlock = (
      labelPrefix: 'justPrompt' | 'withImages' | 'withVideo',
      extra: Partial<Seedance25GenerationInput>,
    ) => {
      for (const { resolution, keySuffix } of resolutionVariants) {
        const sampleInput: Seedance25GenerationInput = {
          prompt: 'x',
          resolution,
          duration: SEEDANCE_25_DEFAULT_DURATION,
          aspectRatio: SEEDANCE_25_DEFAULT_ASPECT_RATIO,
          ...extra,
        }
        scenarios.push({
          labelKey: `priceBreakdown.seedance25.${labelPrefix}${keySuffix}`,
          price: baseUsdPerSecond(sampleInput),
          priceIsPerSecondUsd: true,
        })
      }
    }

    const pushAutoDurationBlock = (
      labelPrefix: 'justPrompt' | 'withImages' | 'withVideo',
      extra: Partial<Seedance25GenerationInput>,
    ) => {
      for (const { resolution, keySuffix } of resolutionVariants) {
        const sampleInput: Seedance25GenerationInput = {
          prompt: 'x',
          resolution,
          duration: SEEDANCE_25_DURATION_AUTO,
          aspectRatio: SEEDANCE_25_DEFAULT_ASPECT_RATIO,
          ...extra,
        }
        scenarios.push({
          labelKey: `priceBreakdown.seedance25.${labelPrefix}Auto${keySuffix}`,
          price: seedance25CostInDollars(sampleInput),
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
