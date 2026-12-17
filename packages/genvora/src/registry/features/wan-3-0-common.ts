import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
  PriceScenario,
} from '../types.js'

/** Fal OpenAPI: prompt max length on every Wan 3.0 route. */
export const WAN_PROMPT_MAX = 20000
export const WAN_REF_IMAGES_MAX = 10
export const WAN_REF_VIDEOS_MAX = 5
export const WAN_REF_AUDIOS_MAX = 5
/** Reference videos and audios may each total at most 15 seconds. */
export const WAN_REF_MEDIA_TOTAL_MAX_SECONDS = 15
/** Each reference video must be at least 16 fps. */
export const WAN_REF_VIDEO_MIN_FPS = 16
/** Small probe drift above the 15s cap is still accepted. */
export const WAN_REF_MEDIA_DURATION_TOLERANCE_SECONDS = 0.05

export const WAN_DEFAULT_RESOLUTION = '1080p' as const
export const WAN_DEFAULT_ASPECT_RATIO = '9:16' as const
export const WAN_DEFAULT_DURATION = '10' as const
export const WAN_DURATION_MIN_SECONDS = 2
export const WAN_DURATION_MAX_SECONDS = 30

export const WanResolutions = ['480p', '720p', '1080p'] as const
export const WanResolutionSchema = z.enum(WanResolutions)
export type WanResolution = z.infer<typeof WanResolutionSchema>

export const WanAspectRatios = ['16:9', '4:3', '1:1', '3:4', '9:16'] as const
export const WanAspectRatioSchema = z.enum(WanAspectRatios)
export type WanAspectRatio = z.infer<typeof WanAspectRatioSchema>

export const WanDurationOptionStrings = Array.from(
  {
    length: WAN_DURATION_MAX_SECONDS - WAN_DURATION_MIN_SECONDS + 1,
  },
  (_, i) => String(i + WAN_DURATION_MIN_SECONDS),
) as unknown as readonly [
  '2',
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
]
export const WanDurationStringSchema = z.enum(WanDurationOptionStrings)
export type WanDurationString = z.infer<typeof WanDurationStringSchema>

export const WAN_30_FEATURE_IDS = [
  'wan-3-0',
  'wan-3-0-prime',
] as const

export function isWan30FeatureId(featureId: string): boolean {
  return (
    featureId === 'wan-3-0' ||
    featureId === 'wan-3-0-prime'
  )
}

const WanResolutionPreprocess = z.preprocess((val) => {
  if (
    typeof val === 'string' &&
    WanResolutions.includes(val as WanResolution)
  ) {
    return val
  }
  return WAN_DEFAULT_RESOLUTION
}, WanResolutionSchema.default(WAN_DEFAULT_RESOLUTION))

const WanAspectRatioPreprocess = z.preprocess((val) => {
  if (
    typeof val === 'string' &&
    WanAspectRatios.includes(val as WanAspectRatio)
  ) {
    return val
  }
  return WAN_DEFAULT_ASPECT_RATIO
}, WanAspectRatioSchema.default(WAN_DEFAULT_ASPECT_RATIO))

export function resolveWanFalDurationSeconds(duration: unknown): number {
  if (typeof duration === 'number' && Number.isFinite(duration)) {
    return Math.min(
      WAN_DURATION_MAX_SECONDS,
      Math.max(WAN_DURATION_MIN_SECONDS, Math.round(duration)),
    )
  }
  if (typeof duration === 'string') {
    const n = Number.parseInt(duration.replace(/s$/i, '').trim(), 10)
    if (Number.isFinite(n)) {
      return Math.min(
        WAN_DURATION_MAX_SECONDS,
        Math.max(WAN_DURATION_MIN_SECONDS, n),
      )
    }
  }
  return Number.parseInt(WAN_DEFAULT_DURATION, 10)
}

const WanDurationPreprocess = z.preprocess((val) => {
  return String(resolveWanFalDurationSeconds(val))
}, WanDurationStringSchema.default(WAN_DEFAULT_DURATION))

const WanEnableAdvancedReasoningPreprocess = z.preprocess((val) => {
  if (val === true || val === 'true') return true
  return false
}, z.boolean().default(false))

export const WanParamsSchema = z.object({
  resolution: WanResolutionPreprocess,
  duration: WanDurationPreprocess,
  aspectRatio: WanAspectRatioPreprocess,
  enableAdvancedReasoning: WanEnableAdvancedReasoningPreprocess,
})
export type WanParams = z.infer<typeof WanParamsSchema>

const WanGenerationInputBaseSchema = z.object({
  prompt: z.string().min(1).max(WAN_PROMPT_MAX),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(WAN_REF_IMAGES_MAX)
    .optional(),
  referenceVideoAssetIds: z
    .array(z.string().uuid())
    .max(WAN_REF_VIDEOS_MAX)
    .optional(),
  referenceAudioAssetIds: z
    .array(z.string().uuid())
    .max(WAN_REF_AUDIOS_MAX)
    .optional(),
  firstFrameAssetId: z.string().uuid().optional(),
  lastFrameAssetId: z.string().uuid().optional(),
  resolution: WanResolutionPreprocess,
  duration: WanDurationPreprocess,
  aspectRatio: WanAspectRatioPreprocess,
  enableAdvancedReasoning: WanEnableAdvancedReasoningPreprocess,
})

export const WanGenerationInputSchema =
  WanGenerationInputBaseSchema.superRefine((data, ctx) => {
    const hasRefs = wanHasReferenceInput(data)
    const hasFrame = Boolean(data.firstFrameAssetId || data.lastFrameAssetId)
    if (hasRefs && hasFrame) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'Use either a start frame or reference media, not both (Wan API).',
        path: ['firstFrameAssetId'],
      })
    }
    if (data.lastFrameAssetId && !data.firstFrameAssetId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'End frame requires a start frame.',
        path: ['lastFrameAssetId'],
      })
    }
  })
export type WanGenerationInput = z.infer<typeof WanGenerationInputSchema>

export function wanHasReferenceInput(input: {
  referenceImageAssetIds?: string[] | undefined
  referenceVideoAssetIds?: string[] | undefined
  referenceAudioAssetIds?: string[] | undefined
}): boolean {
  return (
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0 ||
    (input.referenceAudioAssetIds?.length ?? 0) > 0
  )
}

export type WanReferenceClipMeta = {
  durationSeconds?: number
  frameRate?: number
}

export type WanReferenceMediaIssue =
  | { kind: 'video_fps'; minFps: number }
  | { kind: 'videos_total'; maxSeconds: number }
  | { kind: 'audios_total'; maxSeconds: number }

export function getWanReferenceMediaIssue(input: {
  videos: readonly WanReferenceClipMeta[]
  audios: readonly WanReferenceClipMeta[]
}): WanReferenceMediaIssue | null {
  for (const video of input.videos) {
    if (
      video.frameRate != null &&
      video.frameRate > 0 &&
      video.frameRate < WAN_REF_VIDEO_MIN_FPS
    ) {
      return { kind: 'video_fps', minFps: WAN_REF_VIDEO_MIN_FPS }
    }
  }
  const maxSeconds =
    WAN_REF_MEDIA_TOTAL_MAX_SECONDS + WAN_REF_MEDIA_DURATION_TOLERANCE_SECONDS
  const videoSeconds = input.videos.reduce(
    (sum, clip) =>
      sum +
      (clip.durationSeconds != null && clip.durationSeconds > 0
        ? clip.durationSeconds
        : 0),
    0,
  )
  if (videoSeconds > maxSeconds) {
    return {
      kind: 'videos_total',
      maxSeconds: WAN_REF_MEDIA_TOTAL_MAX_SECONDS,
    }
  }
  const audioSeconds = input.audios.reduce(
    (sum, clip) =>
      sum +
      (clip.durationSeconds != null && clip.durationSeconds > 0
        ? clip.durationSeconds
        : 0),
    0,
  )
  if (audioSeconds > maxSeconds) {
    return {
      kind: 'audios_total',
      maxSeconds: WAN_REF_MEDIA_TOTAL_MAX_SECONDS,
    }
  }
  return null
}

const WAN_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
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

const WAN_PARAM_DEFINITIONS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: WanResolutions,
    defaultOption: WAN_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: WanAspectRatios,
    defaultOption: WAN_DEFAULT_ASPECT_RATIO,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: WanDurationOptionStrings,
    defaultOption: WAN_DEFAULT_DURATION,
  },
  {
    type: 'boolean',
    key: 'enableAdvancedReasoning',
    label: 'paramLabel.enableAdvancedReasoning',
    booleanPresentation: 'toggle-inline',
  },
]

export type Wan30FeatureOptions = {
  nodeType: 'wan-3-0' | 'wan-3-0-prime'
  displayName: string
  descriptionKey: string
  handleKey: 'wan30' | 'wan30Prime'
  priceKey: 'wan30' | 'wan30Prime'
  falTextToVideo: string
  falImageToVideo: string
  falReferenceToVideo: string
  usdPerSecondByResolution: Record<WanResolution, number>
}

export function createWan30Feature(
  options: Wan30FeatureOptions,
): GenerationFeatureConfig<
  typeof WanGenerationInputSchema,
  'wan-3-0' | 'wan-3-0-prime'
> {
  const usdPerSecond = (resolution: string | undefined): number => {
    if (resolution === '480p') return options.usdPerSecondByResolution['480p']
    if (resolution === '720p') return options.usdPerSecondByResolution['720p']
    return options.usdPerSecondByResolution['1080p']
  }

  const costInDollars = (input: WanGenerationInput): number => {
    return (
      resolveWanFalDurationSeconds(input.duration) *
      usdPerSecond(input.resolution)
    )
  }

  return {
    featureId: options.nodeType,
    providerKind: 'fal-webhook',
    executionRoute: 'fal_prepare_and_submit',
    nodeType: options.nodeType,
    displayName: options.displayName,
    description: options.descriptionKey,
    outputAssetType: 'video',
    handleDescriptions: {
      inputs: {
        prompt: 'handleDesc.promptVideo',
        referenceImages: `handleDesc.referenceImages.${options.handleKey}`,
        referenceVideos: `handleDesc.referenceVideos.${options.handleKey}`,
        referenceAudios: `handleDesc.referenceAudios.${options.handleKey}`,
        firstFrame: `handleDesc.firstFrame.${options.handleKey}`,
        lastFrame: `handleDesc.lastFrame.${options.handleKey}`,
      },
      output: `handleDesc.outputVideo.${options.handleKey}`,
    },
    dynamicInputRules: WAN_DYNAMIC_INPUT_RULES,
    paramDefinitions: WAN_PARAM_DEFINITIONS,
    getParamDefinitions() {
      return WAN_PARAM_DEFINITIONS
    },
    falModels: {
      textToImage: options.falTextToVideo,
      imageToImage: options.falImageToVideo,
    },
    generationInputSchema: WanGenerationInputSchema,
    providerPayloadAdapter: 'wan-3-0',
    inputRestrictions: {
      prompt: { maxLength: WAN_PROMPT_MAX },
    },
    getFalModelId(input) {
      if (wanHasReferenceInput(input)) return options.falReferenceToVideo
      if (input.firstFrameAssetId) return options.falImageToVideo
      return options.falTextToVideo
    },
    buildFalPayload(input) {
      const base: Record<string, unknown> = {
        prompt: input.prompt,
        resolution: input.resolution ?? WAN_DEFAULT_RESOLUTION,
        aspect_ratio: input.aspectRatio ?? WAN_DEFAULT_ASPECT_RATIO,
        duration: resolveWanFalDurationSeconds(input.duration),
        audio: true,
        enable_thinking: input.enableAdvancedReasoning === true,
      }
      if (wanHasReferenceInput(input)) {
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
      return creditsFromUsd(costInDollars(input))
    },
    costInDollars,
    getPriceScenarios(): PriceScenario[] {
      const scenarios: PriceScenario[] = []
      const modes = ['textOnly', 'startFrame', 'references'] as const
      for (const mode of modes) {
        for (const resolution of WanResolutions) {
          const suffix =
            resolution === '480p'
              ? '480'
              : resolution === '720p'
                ? '720'
                : '1080'
          scenarios.push({
            labelKey: `priceBreakdown.${options.priceKey}.${mode}${suffix}`,
            price: usdPerSecond(resolution),
            priceIsPerSecondUsd: true,
          })
        }
      }
      return scenarios
    },
  }
}
