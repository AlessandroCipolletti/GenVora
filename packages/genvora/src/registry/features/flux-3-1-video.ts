import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ModelLimitationItem,
  ParamDefinition,
} from '../types.js'
import {
  FLUX_31_VIDEO_AUTO_QUOTE_SECONDS,
  FLUX_31_VIDEO_DISCOUNT_HALF_UNTIL,
  FLUX_31_VIDEO_DISCOUNT_QUARTER_UNTIL,
  FLUX_31_VIDEO_DURATION_MAX_SECONDS,
  FLUX_31_VIDEO_DURATION_MIN_SECONDS,
  FLUX_31_VIDEO_IMAGE_MAX_FILE_BYTES,
  FLUX_31_VIDEO_IMAGE_RESTRICTIONS,
  FLUX_31_VIDEO_REF_AUDIO_MAX_FILE_BYTES,
  FLUX_31_VIDEO_REF_AUDIO_MAX_SECONDS,
  FLUX_31_VIDEO_REF_TOTAL_MAX,
  FLUX_31_VIDEO_REF_USED_SECONDS,
  FLUX_31_VIDEO_REF_VIDEO_MAX_FILE_BYTES,
  FLUX_31_VIDEO_SAFETY_TOLERANCE,
} from './flux-3-1-video-fal-limits.js'
import {
  FLUX_31_VIDEO_USD_PER_SECOND,
  type Flux31VideoPriceMode,
  type Flux31VideoResolution,
  type Flux31VideoTier,
  flux31VideoUsdPerSecond,
} from './flux-3-1-video-pricing.js'

export const FLUX_31_VIDEO_DURATION_AUTO = 'auto'
export const FLUX_31_VIDEO_DEFAULT_DURATION = String(FLUX_31_VIDEO_AUTO_QUOTE_SECONDS)
export const FLUX_31_VIDEO_DEFAULT_RESOLUTION = '720p' as const
export const FLUX_31_VIDEO_DEFAULT_ASPECT_RATIO = 'auto' as const
export const FLUX_31_VIDEO_DEFAULT_TIER = 'quality' as const

const durationLabels: string[] = []
for (
  let second = FLUX_31_VIDEO_DURATION_MIN_SECONDS;
  second <= FLUX_31_VIDEO_DURATION_MAX_SECONDS;
  second += 1
) {
  durationLabels.push(String(second))
}
export const Flux31VideoExplicitDurations = durationLabels as [string, ...string[]]
export const Flux31VideoDurations = [FLUX_31_VIDEO_DURATION_AUTO, ...Flux31VideoExplicitDurations] as [
  string,
  ...string[],
]
export const Flux31VideoDurationSchema = z.enum(Flux31VideoDurations)

export const Flux31VideoResolutions = ['720p', '1080p', '1440p', '2160p'] as const
export const Flux31VideoResolutionSchema = z.enum(Flux31VideoResolutions)

export const Flux31VideoAspectRatios = [
  'auto',
  '21:9',
  '2:1',
  '16:9',
  '4:3',
  '1:1',
  '3:4',
  '9:16',
  '9:21',
] as const
export const Flux31VideoAspectRatioSchema = z.enum(Flux31VideoAspectRatios)

export const Flux31VideoTiers = ['quality', 'fast'] as const
export const Flux31VideoTierSchema = z.enum(Flux31VideoTiers)

const DurationPreprocess = z.preprocess((val) => {
  if (val === FLUX_31_VIDEO_DURATION_AUTO) return val
  if (typeof val === 'number' && Number.isFinite(val)) return String(Math.round(val))
  if (typeof val !== 'string') return val
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  return Flux31VideoDurations.includes(normalized) ? normalized : FLUX_31_VIDEO_DEFAULT_DURATION
}, Flux31VideoDurationSchema.default(FLUX_31_VIDEO_DEFAULT_DURATION))

const AspectPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) return FLUX_31_VIDEO_DEFAULT_ASPECT_RATIO
  if (typeof val === 'string' && Flux31VideoAspectRatios.includes(val as (typeof Flux31VideoAspectRatios)[number])) {
    return val
  }
  return FLUX_31_VIDEO_DEFAULT_ASPECT_RATIO
}, Flux31VideoAspectRatioSchema.default(FLUX_31_VIDEO_DEFAULT_ASPECT_RATIO))

export const Flux31VideoGenerationInputSchema = z
  .object({
    prompt: z.string().min(1),
    referenceImageAssetIds: z.array(z.string().uuid()).max(FLUX_31_VIDEO_REF_TOTAL_MAX).optional(),
    referenceVideoAssetIds: z.array(z.string().uuid()).max(FLUX_31_VIDEO_REF_TOTAL_MAX).optional(),
    referenceAudioAssetIds: z.array(z.string().uuid()).max(FLUX_31_VIDEO_REF_TOTAL_MAX).optional(),
    firstFrameAssetId: z.string().uuid().optional(),
    aspectRatio: AspectPreprocess,
    resolution: Flux31VideoResolutionSchema.default(FLUX_31_VIDEO_DEFAULT_RESOLUTION),
    duration: DurationPreprocess,
    tier: Flux31VideoTierSchema.default(FLUX_31_VIDEO_DEFAULT_TIER),
  })
  .superRefine((data, ctx) => {
    const refCount =
      (data.referenceImageAssetIds?.length ?? 0) +
      (data.referenceVideoAssetIds?.length ?? 0) +
      (data.referenceAudioAssetIds?.length ?? 0)
    if (refCount > FLUX_31_VIDEO_REF_TOTAL_MAX) {
      ctx.addIssue({
        code: 'custom',
        path: ['referenceImageAssetIds'],
        message: 'FLUX 3.1 Video accepts at most 8 references',
      })
    }
    if (data.firstFrameAssetId && refCount > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['firstFrameAssetId'],
        message: 'A start frame and references cannot be combined',
      })
    }
  })
export type Flux31VideoGenerationInput = z.infer<typeof Flux31VideoGenerationInputSchema>

export type Flux31VideoMode = 'text-to-video' | 'image-to-video' | 'reference-to-video'

export function flux31VideoMode(input: {
  firstFrameAssetId?: string
  referenceImageAssetIds?: string[]
  referenceVideoAssetIds?: string[]
  referenceAudioAssetIds?: string[]
}): Flux31VideoMode {
  const refCount =
    (input.referenceImageAssetIds?.length ?? 0) +
    (input.referenceVideoAssetIds?.length ?? 0) +
    (input.referenceAudioAssetIds?.length ?? 0)
  if (refCount > 0) return 'reference-to-video'
  if (input.firstFrameAssetId) return 'image-to-video'
  return 'text-to-video'
}

export function flux31VideoModelId(tier: Flux31VideoTier, mode: Flux31VideoMode): string {
  const speed = tier === 'fast' ? '/fast' : ''
  return `blackforestlabs/flux-3.1${speed}/${mode}`
}

export function flux31VideoBillableSeconds(duration: string | undefined): number {
  if (duration === FLUX_31_VIDEO_DURATION_AUTO) return FLUX_31_VIDEO_AUTO_QUOTE_SECONDS
  const parsed = Number.parseInt(String(duration ?? FLUX_31_VIDEO_DEFAULT_DURATION), 10)
  if (parsed >= FLUX_31_VIDEO_DURATION_MIN_SECONDS && parsed <= FLUX_31_VIDEO_DURATION_MAX_SECONDS) return parsed
  return FLUX_31_VIDEO_AUTO_QUOTE_SECONDS
}

export function flux31VideoDurationPayload(duration: string | undefined): number | 'auto' {
  if (duration === FLUX_31_VIDEO_DURATION_AUTO) return 'auto'
  return flux31VideoBillableSeconds(duration)
}

export function flux31VideoPriceMode(mode: Flux31VideoMode): Flux31VideoPriceMode {
  return mode === 'reference-to-video' ? 'reference' : 'text-or-image'
}

export function flux31VideoCostInDollars(input: {
  duration?: string
  resolution?: string
  tier?: string
  firstFrameAssetId?: string
  referenceImageAssetIds?: string[]
  referenceVideoAssetIds?: string[]
  referenceAudioAssetIds?: string[]
}): number {
  const tier: Flux31VideoTier = input.tier === 'fast' ? 'fast' : 'quality'
  const resolution = Flux31VideoResolutions.includes(input.resolution as Flux31VideoResolution)
    ? (input.resolution as Flux31VideoResolution)
    : FLUX_31_VIDEO_DEFAULT_RESOLUTION
  return (
    flux31VideoBillableSeconds(input.duration) *
    flux31VideoUsdPerSecond(tier, flux31VideoPriceMode(flux31VideoMode(input)), resolution)
  )
}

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
    handleId: 'referenceAudios',
    visibleWhen: { noneConnected: ['firstFrame'] },
    connectBlockedWhenConnected: ['firstFrame'],
  },
  {
    handleId: 'firstFrame',
    visibleWhen: { noneConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'] },
    connectBlockedWhenConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'],
  },
]

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'tier',
    label: 'paramLabel.flux31VideoTier',
    options: Flux31VideoTiers,
    defaultOption: FLUX_31_VIDEO_DEFAULT_TIER,
  },
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Flux31VideoResolutions,
    defaultOption: FLUX_31_VIDEO_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Flux31VideoDurations,
    defaultOption: FLUX_31_VIDEO_DEFAULT_DURATION,
    searchable: true,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Flux31VideoAspectRatios,
    defaultOption: FLUX_31_VIDEO_DEFAULT_ASPECT_RATIO,
  },
]

export function getFlux31VideoModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.flux31Video.durationRange',
      labelParams: {
        minSeconds: FLUX_31_VIDEO_DURATION_MIN_SECONDS,
        maxSeconds: FLUX_31_VIDEO_DURATION_MAX_SECONDS,
        autoQuoteSeconds: FLUX_31_VIDEO_AUTO_QUOTE_SECONDS,
      },
    },
    {
      labelKey: 'modelLimitation.flux31Video.references',
      labelParams: {
        maxReferences: FLUX_31_VIDEO_REF_TOTAL_MAX,
        imageMaxMb: FLUX_31_VIDEO_IMAGE_MAX_FILE_BYTES / (1024 * 1024),
        videoMaxMb: FLUX_31_VIDEO_REF_VIDEO_MAX_FILE_BYTES / (1024 * 1024),
        audioMaxMb: FLUX_31_VIDEO_REF_AUDIO_MAX_FILE_BYTES / (1024 * 1024),
        audioMaxSeconds: FLUX_31_VIDEO_REF_AUDIO_MAX_SECONDS,
        usedSeconds: FLUX_31_VIDEO_REF_USED_SECONDS,
      },
    },
    { labelKey: 'modelLimitation.flux31Video.soundIncluded' },
    { labelKey: 'modelLimitation.flux31Video.upscale' },
    { labelKey: 'modelLimitation.flux31Video.frameVsReferences' },
    {
      labelKey: 'modelLimitation.flux31Video.safetyFixed',
      labelParams: { tolerance: FLUX_31_VIDEO_SAFETY_TOLERANCE },
    },
    {
      labelKey: 'modelLimitation.flux31Video.listPrice',
      labelParams: {
        halfUntil: FLUX_31_VIDEO_DISCOUNT_HALF_UNTIL,
        quarterUntil: FLUX_31_VIDEO_DISCOUNT_QUARTER_UNTIL,
      },
    },
  ]
}

export const FLUX_31_VIDEO_FEATURE: GenerationFeatureConfig<
  typeof Flux31VideoGenerationInputSchema,
  'flux-3-1-video'
> = {
  featureId: 'flux-3-1-video',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'flux-3-1-video',
  displayName: 'FLUX 3.1 Video',
  description: 'nodeDesc.flux31Video',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo.flux31Video',
      referenceImages: 'handleDesc.referenceImages.flux31Video',
      referenceVideos: 'handleDesc.referenceVideos.flux31Video',
      referenceAudios: 'handleDesc.referenceAudios.flux31Video',
      firstFrame: 'handleDesc.firstFrame.flux31Video',
    },
    output: 'handleDesc.outputVideo.flux31Video',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: PARAMS,
  getParamDefinitions() {
    return PARAMS
  },
  falModels: {
    textToImage: flux31VideoModelId('quality', 'text-to-video'),
    imageToImage: flux31VideoModelId('quality', 'image-to-video'),
  },
  generationInputSchema: Flux31VideoGenerationInputSchema,
  providerPayloadAdapter: 'flux-3-1-video',
  inputRestrictions: {
    prompt: { minLength: 1 },
    firstFrame: FLUX_31_VIDEO_IMAGE_RESTRICTIONS,
    referenceImages: FLUX_31_VIDEO_IMAGE_RESTRICTIONS,
  },
  getModelLimitationItems: getFlux31VideoModelLimitationItems,
  getFalModelId(input) {
    const tier: Flux31VideoTier = input.tier === 'fast' ? 'fast' : 'quality'
    return flux31VideoModelId(tier, flux31VideoMode(input))
  },
  buildFalPayload(input) {
    const mode = flux31VideoMode(input)
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      duration: flux31VideoDurationPayload(input.duration),
      resolution: input.resolution ?? FLUX_31_VIDEO_DEFAULT_RESOLUTION,
      aspect_ratio: input.aspectRatio ?? FLUX_31_VIDEO_DEFAULT_ASPECT_RATIO,
      safety_tolerance: FLUX_31_VIDEO_SAFETY_TOLERANCE,
    }
    if (mode === 'image-to-video') {
      return { ...base, firstFrameAssetId: input.firstFrameAssetId }
    }
    if (mode === 'reference-to-video') {
      return {
        ...base,
        ...(input.referenceImageAssetIds?.length ? { referenceImageAssetIds: input.referenceImageAssetIds } : {}),
        ...(input.referenceVideoAssetIds?.length ? { referenceVideoAssetIds: input.referenceVideoAssetIds } : {}),
        ...(input.referenceAudioAssetIds?.length ? { referenceAudioAssetIds: input.referenceAudioAssetIds } : {}),
      }
    }
    return base
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return flux31VideoCostInDollars(input)
  },
  getPriceScenarios() {
    const rows = []
    for (const tier of Flux31VideoTiers) {
      for (const resolution of Flux31VideoResolutions) {
        rows.push({
          labelKey: 'priceBreakdown.flux31Video.textPerSecond',
          labelParams: { tier, resolution },
          price: FLUX_31_VIDEO_USD_PER_SECOND[tier]['text-or-image'][resolution],
          priceIsPerSecondUsd: true,
        })
        rows.push({
          labelKey: 'priceBreakdown.flux31Video.referencePerSecond',
          labelParams: { tier, resolution },
          price: FLUX_31_VIDEO_USD_PER_SECOND[tier].reference[resolution],
          priceIsPerSecondUsd: true,
        })
      }
    }
    return rows
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'referenceImageAssetIds',
      'referenceVideoAssetIds',
      'referenceAudioAssetIds',
      'firstFrameAssetId',
      'aspectRatio',
      'duration',
      'resolution',
      'tier',
    ],
  },
}
