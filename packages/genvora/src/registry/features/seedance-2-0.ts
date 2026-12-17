import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
  PriceScenario,
} from '../types.js'

/** Max reference images per product rules (Fal allows up to 9; we cap at 6). */
export const SEEDANCE_20_REF_IMAGES_MAX = 6
export const SEEDANCE_20_REF_VIDEOS_MAX = 3
export const SEEDANCE_20_REF_AUDIOS_MAX = 3
/** Max total reference files across images, videos, and audios (Fal). */
export const SEEDANCE_20_REF_TOTAL_MAX = 12

export const SEEDANCE_20_DEFAULT_RESOLUTION = '1080p' as const
export const SEEDANCE_20_DEFAULT_DURATION = '10' as const
/** Fal `duration: "auto"` — billed internally as {@link SEEDANCE_20_DEFAULT_DURATION} seconds. */
export const SEEDANCE_20_DURATION_AUTO = 'auto' as const
export const SEEDANCE_20_DEFAULT_ASPECT_RATIO = '9:16' as const

export const Seedance20Resolutions = ['480p', '720p', '1080p', '4k'] as const
/** Fal fast-tier endpoints support 480p and 720p only (no 1080p or 4k). */
export const SEEDANCE_20_FAST_RESOLUTIONS = ['480p', '720p'] as const
/** Standard-tier resolutions unavailable when {@link SEEDANCE_20_FAST_RESOLUTIONS} is active. */
export const SEEDANCE_20_STANDARD_ONLY_RESOLUTIONS = ['1080p', '4k'] as const
export const Seedance20ResolutionSchema = z.enum(Seedance20Resolutions)
export type Seedance20Resolution = z.infer<typeof Seedance20ResolutionSchema>

export function isSeedance20FastIncompatibleResolution(
  resolution: string | undefined,
): boolean {
  return resolution === '1080p' || resolution === '4k' || resolution === '4K'
}

export function getSeedance20ResolutionOptions(
  fast: boolean,
): readonly Seedance20Resolution[] {
  return fast ? SEEDANCE_20_FAST_RESOLUTIONS : Seedance20Resolutions
}

export function coerceSeedance20FastResolution<
  T extends { fast?: boolean; resolution?: string },
>(params: T): T {
  if (
    params.fast === true &&
    isSeedance20FastIncompatibleResolution(params.resolution)
  ) {
    return { ...params, resolution: '720p' }
  }
  return params
}

export function normalizeSeedance20StoredParams(
  params: Record<string, unknown>,
): Record<string, unknown> {
  return coerceSeedance20FastResolution(params)
}

/** Billable numeric durations (seconds) sent to Fal when not using auto. */
export const Seedance20Durations = [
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
export type Seedance20Duration = (typeof Seedance20Durations)[number]

/** UI + schema values: auto first, then numeric seconds. Default remains `"10"`. */
export const Seedance20DurationParamOptions = [
  SEEDANCE_20_DURATION_AUTO,
  ...Seedance20Durations,
] as const
export const Seedance20DurationSchema = z.enum(Seedance20DurationParamOptions)
export type Seedance20DurationParam = z.infer<typeof Seedance20DurationSchema>

export const Seedance20AspectRatios = [
  '21:9',
  '16:9',
  '4:3',
  '1:1',
  '3:4',
  '9:16',
] as const
export const Seedance20AspectRatioSchema = z.enum(Seedance20AspectRatios)
export type Seedance20AspectRatio = z.infer<typeof Seedance20AspectRatioSchema>

const Seedance20AspectRatioPreprocess = z.preprocess((val) => {
  if (val === 'auto' || val === undefined || val === null) {
    return SEEDANCE_20_DEFAULT_ASPECT_RATIO
  }
  return val
}, Seedance20AspectRatioSchema.default(SEEDANCE_20_DEFAULT_ASPECT_RATIO))

const Seedance20ResolutionPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return SEEDANCE_20_DEFAULT_RESOLUTION
  }
  if (typeof val === 'string' && val.trim().toLowerCase() === '4k') {
    return '4k'
  }
  if (
    typeof val === 'string' &&
    Seedance20Resolutions.includes(val as Seedance20Resolution)
  ) {
    return val
  }
  return SEEDANCE_20_DEFAULT_RESOLUTION
}, Seedance20ResolutionSchema.default(SEEDANCE_20_DEFAULT_RESOLUTION))

export function isSeedance20AutoDuration(duration: unknown): boolean {
  return (
    typeof duration === 'string' &&
    duration.trim().toLowerCase() === SEEDANCE_20_DURATION_AUTO
  )
}

/** Value sent to Fal for `duration` ( `"auto"` or `"4"`–`"15"` ). */
export function resolveSeedance20FalDuration(duration: unknown): string {
  if (isSeedance20AutoDuration(duration)) {
    return SEEDANCE_20_DURATION_AUTO
  }
  if (typeof duration === 'number' && Number.isFinite(duration)) {
    const rounded = Math.round(duration)
    if (rounded >= 4 && rounded <= 15) {
      return String(rounded)
    }
  }
  if (typeof duration !== 'string') {
    return SEEDANCE_20_DEFAULT_DURATION
  }
  const trimmed = duration.trim()
  if (
    Seedance20Durations.includes(
      trimmed as (typeof Seedance20Durations)[number],
    )
  ) {
    return trimmed
  }
  const normalized = trimmed.endsWith('s') ? trimmed.slice(0, -1) : trimmed
  const num = Number.parseInt(normalized, 10)
  if (!Number.isFinite(num)) return SEEDANCE_20_DEFAULT_DURATION
  if (num < 4) return '4'
  if (num > 15) return '15'
  return String(num)
}

const Seedance20DurationPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return SEEDANCE_20_DEFAULT_DURATION
  }
  if (isSeedance20AutoDuration(val)) {
    return SEEDANCE_20_DURATION_AUTO
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return resolveSeedance20FalDuration(val)
  }
  if (typeof val !== 'string') return val
  if (
    Seedance20Durations.includes(val as (typeof Seedance20Durations)[number])
  ) {
    return val
  }
  return resolveSeedance20FalDuration(val)
}, Seedance20DurationSchema.default(SEEDANCE_20_DEFAULT_DURATION))

export const Seedance20ParamsBaseSchema = z.object({
  resolution: Seedance20ResolutionPreprocess,
  duration: Seedance20DurationPreprocess,
  aspectRatio: Seedance20AspectRatioPreprocess,
  fast: z.boolean().default(false),
})

export const Seedance20ParamsSchema = Seedance20ParamsBaseSchema.transform(
  coerceSeedance20FastResolution,
)
export type Seedance20Params = z.infer<typeof Seedance20ParamsSchema>

/** Fal text-to-video: prompt max length from OpenAPI-style docs. */
const SEEDANCE_PROMPT_MAX = 20000

const Seedance20GenerationInputBaseSchema = z.object({
  prompt: z.string().min(1).max(SEEDANCE_PROMPT_MAX),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(SEEDANCE_20_REF_IMAGES_MAX)
    .optional(),
  referenceVideoAssetIds: z
    .array(z.string().uuid())
    .max(SEEDANCE_20_REF_VIDEOS_MAX)
    .optional(),
  referenceAudioAssetIds: z
    .array(z.string().uuid())
    .max(SEEDANCE_20_REF_AUDIOS_MAX)
    .optional(),
  firstFrameAssetId: z.string().uuid().optional(),
  lastFrameAssetId: z.string().uuid().optional(),
  resolution: Seedance20ResolutionPreprocess,
  duration: Seedance20DurationPreprocess,
  aspectRatio: Seedance20AspectRatioPreprocess,
  fast: z.boolean().default(false),
})

export const Seedance20GenerationInputSchema =
  Seedance20GenerationInputBaseSchema.transform(coerceSeedance20FastResolution)
export type Seedance20GenerationInput = z.infer<
  typeof Seedance20GenerationInputSchema
>

function getSeedance20ParamDefinitions(context: {
  params?: Record<string, unknown>
}): ParamDefinition[] {
  const fast = context.params?.fast === true
  const resolutionOptions = getSeedance20ResolutionOptions(fast)
  return [
    {
      type: 'select',
      key: 'resolution',
      label: 'paramLabel.resolution',
      options: resolutionOptions,
      defaultOption: SEEDANCE_20_DEFAULT_RESOLUTION,
    },
    {
      type: 'select',
      key: 'duration',
      label: 'paramLabel.duration',
      options: Seedance20DurationParamOptions,
      defaultOption: SEEDANCE_20_DEFAULT_DURATION,
    },
    {
      type: 'select',
      key: 'aspectRatio',
      label: 'paramLabel.aspectRatio',
      options: Seedance20AspectRatios,
    },
    {
      type: 'boolean',
      key: 'fast',
      label: 'paramLabel.fast',
    },
  ]
}

const SEEDANCE_20_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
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

/** USD per second (720p, standard) — Fal list pricing (text / image / reference without video-input multiplier). */
const USD_PER_SEC_720_STD = 0.303
/** USD per second (720p, fast). */
const USD_PER_SEC_720_FAST = 0.242
/** 480p vs 720p ratio (approximate; Fal focuses list pricing on 720p). */
const RESOLUTION_480_FACTOR = 0.85
/**
 * 1080p vs 720p standard per-second ratio (Fal: ~$0.686/s at 1080p vs ~$0.303/s at 720p standard text-to-video).
 * Applied to whichever 720p base (standard or fast) is active so all endpoints stay consistent.
 */
const RESOLUTION_1080_TO_720_STD_RATIO = 0.686 / 0.303
/**
 * 4k vs 720p standard per-second ratio from Fal token pricing at 16:9
 * (3840×2160×24/1024 tokens/s × $0.008/1k vs $0.303/s list 720p).
 */
const RESOLUTION_4K_TO_720_STD_RATIO =
  (((3840 * 2160 * 24) / 1024) * (0.008 / 1000)) / USD_PER_SEC_720_STD
/** Reference-to-video with video inputs: per-second multiplier (Fal). */
const REF_VIDEO_RATE_MULTIPLIER = 0.6
const DEFAULT_DURATION_SECONDS = Number.parseInt(
  SEEDANCE_20_DEFAULT_DURATION,
  10,
)

function hasAnyReferenceInput(input: Seedance20GenerationInput): boolean {
  return (
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0 ||
    (input.referenceAudioAssetIds?.length ?? 0) > 0
  )
}

/** Seconds used for credits/USD when duration is `auto` or invalid (always {@link SEEDANCE_20_DEFAULT_DURATION}). */
export function getSeedance20BillableDurationSeconds(
  duration: string | undefined,
): number {
  if (isSeedance20AutoDuration(duration)) {
    return DEFAULT_DURATION_SECONDS
  }
  const d = duration ?? SEEDANCE_20_DEFAULT_DURATION
  const n = Number.parseInt(String(d), 10)
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_DURATION_SECONDS
}

function billableDurationSeconds(input: Seedance20GenerationInput): number {
  return getSeedance20BillableDurationSeconds(input.duration)
}

function baseUsdPerSecond(input: Seedance20GenerationInput): number {
  const res = input.resolution ?? SEEDANCE_20_DEFAULT_RESOLUTION
  const fast = input.fast === true
  const base720 = fast ? USD_PER_SEC_720_FAST : USD_PER_SEC_720_STD
  const resFactor =
    res === '480p'
      ? RESOLUTION_480_FACTOR
      : res === '1080p'
        ? RESOLUTION_1080_TO_720_STD_RATIO
        : res === '4k'
          ? RESOLUTION_4K_TO_720_STD_RATIO
          : 1
  let rate = base720 * resFactor
  if (hasAnyReferenceInput(input)) {
    const hasRefVideo = (input.referenceVideoAssetIds?.length ?? 0) > 0
    if (hasRefVideo) rate *= REF_VIDEO_RATE_MULTIPLIER
  }
  return rate
}

function seedance20CostInDollars(input: Seedance20GenerationInput): number {
  const coerced = coerceSeedance20FastResolution(input)
  return billableDurationSeconds(coerced) * baseUsdPerSecond(coerced)
}

export const SEEDANCE_20_FEATURE: GenerationFeatureConfig<
  typeof Seedance20GenerationInputSchema,
  'seedance-2-0'
> = {
  featureId: 'seedance-2-0',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'seedance-2-0',
  displayName: 'Seedance 2.0',
  description: 'nodeDesc.seedance20',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.seedance20',
      referenceVideos: 'handleDesc.referenceVideos.seedance20',
      referenceAudios: 'handleDesc.referenceAudios.seedance20',
      firstFrame: 'handleDesc.firstFrame.seedance20',
      lastFrame: 'handleDesc.lastFrame.seedance20',
    },
    output: 'handleDesc.outputVideo.seedance20',
  },
  dynamicInputRules: SEEDANCE_20_DYNAMIC_INPUT_RULES,
  getParamDefinitions(context) {
    return getSeedance20ParamDefinitions(context)
  },
  normalizeStoredParams: normalizeSeedance20StoredParams,
  falModels: {
    textToImage: 'bytedance/seedance-2.0/text-to-video',
    imageToImage: 'bytedance/seedance-2.0/image-to-video',
  },
  generationInputSchema: Seedance20GenerationInputSchema,
  providerPayloadAdapter: 'seedance-2-0',
  inputRestrictions: {
    prompt: { maxLength: SEEDANCE_PROMPT_MAX },
  },
  inferAspectRatioFromFirstFrame: { allowedRatios: Seedance20AspectRatios },
  getFalModelId(input) {
    const fast = input.fast === true
    const prefix = fast
      ? 'bytedance/seedance-2.0/fast'
      : 'bytedance/seedance-2.0'
    if (hasAnyReferenceInput(input)) {
      return `${prefix}/reference-to-video`
    }
    if (input.firstFrameAssetId) {
      return `${prefix}/image-to-video`
    }
    return `${prefix}/text-to-video`
  },
  buildFalPayload(input) {
    const coerced = coerceSeedance20FastResolution(input)
    const resolution = coerced.resolution ?? SEEDANCE_20_DEFAULT_RESOLUTION
    const duration = resolveSeedance20FalDuration(input.duration)
    const aspectRatio = input.aspectRatio ?? SEEDANCE_20_DEFAULT_ASPECT_RATIO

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
    return creditsFromUsd(seedance20CostInDollars(input))
  },
  costInDollars: seedance20CostInDollars,
  getPriceScenarios() {
    const sampleImageId = '00000000-0000-4000-8000-000000000001'
    const sampleVideoId = '00000000-0000-4000-8000-000000000002'
    const scenarios: PriceScenario[] = []

    const resolutionVariants: Array<{
      resolution: (typeof Seedance20Resolutions)[number]
      fast: boolean
      keySuffix: string
    }> = [
      { resolution: '480p', fast: false, keySuffix: '480' },
      { resolution: '480p', fast: true, keySuffix: '480Fast' },
      { resolution: '720p', fast: false, keySuffix: '720' },
      { resolution: '720p', fast: true, keySuffix: '720Fast' },
      { resolution: '1080p', fast: false, keySuffix: '1080' },
      { resolution: '4k', fast: false, keySuffix: '4k' },
    ]

    const pushPerSecondBlock = (
      labelPrefix: 'justPrompt' | 'withImages' | 'withVideo',
      extra: Partial<Seedance20GenerationInput>,
    ) => {
      for (const { resolution, fast, keySuffix } of resolutionVariants) {
        const input: Seedance20GenerationInput = {
          prompt: 'x',
          resolution,
          duration: SEEDANCE_20_DEFAULT_DURATION,
          aspectRatio: SEEDANCE_20_DEFAULT_ASPECT_RATIO,
          fast,
          ...extra,
        }
        scenarios.push({
          labelKey: `priceBreakdown.seedance20.${labelPrefix}${keySuffix}`,
          price: baseUsdPerSecond(input),
          priceIsPerSecondUsd: true,
        })
      }
    }

    const pushAutoDurationBlock = (
      labelPrefix: 'justPrompt' | 'withImages' | 'withVideo',
      extra: Partial<Seedance20GenerationInput>,
    ) => {
      for (const { resolution, fast, keySuffix } of resolutionVariants) {
        const input: Seedance20GenerationInput = {
          prompt: 'x',
          resolution,
          duration: SEEDANCE_20_DURATION_AUTO,
          aspectRatio: SEEDANCE_20_DEFAULT_ASPECT_RATIO,
          fast,
          ...extra,
        }
        scenarios.push({
          labelKey: `priceBreakdown.seedance20.${labelPrefix}Auto${keySuffix}`,
          price: seedance20CostInDollars(input),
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
