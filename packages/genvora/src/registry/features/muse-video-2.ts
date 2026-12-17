import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ModelLimitationItem,
  ParamDefinition,
  PriceScenario,
} from '../types.js'

/** Fal reference-to-video and video-to-video image cap (OpenAPI). */
export const MUSE_VIDEO_2_REF_IMAGES_MAX = 20
/** Fal video-to-video clip cap (OpenAPI). */
export const MUSE_VIDEO_2_REF_VIDEOS_MAX = 5
/** Fal reference audio cap (OpenAPI). */
export const MUSE_VIDEO_2_REF_AUDIOS_MAX = 5

export const MUSE_VIDEO_2_REF_VIDEO_MIN_SECONDS = 4
export const MUSE_VIDEO_2_REF_VIDEOS_TOTAL_MAX_SECONDS = 30
/** Provider keeps only the first 30 seconds of each reference audio clip. */
export const MUSE_VIDEO_2_REF_AUDIO_USED_SECONDS = 30
/** Probe drift allowed around the documented duration bounds. */
const MUSE_VIDEO_2_DURATION_TOLERANCE_SECONDS = 0.05

export const MUSE_VIDEO_2_PROMPT_MAX = 10000
/** Image-to-video prompt cap is shorter than the other routes (OpenAPI). */
export const MUSE_VIDEO_2_IMAGE_PROMPT_MAX = 9964

export const MUSE_VIDEO_2_RESOLUTION = '720p' as const
export const MUSE_VIDEO_2_DEFAULT_DURATION = '5' as const
export const MUSE_VIDEO_2_DEFAULT_ASPECT_RATIO = '16:9' as const
export const MUSE_VIDEO_2_ASPECT_AUTO = 'auto' as const

export const MUSE_VIDEO_2_DURATION_MIN_SECONDS = 4
export const MUSE_VIDEO_2_DURATION_MAX_SECONDS = 30

export const MUSE_VIDEO_2_FAL_TEXT_TO_VIDEO = 'meta/muse-video-2/text-to-video' as const
export const MUSE_VIDEO_2_FAL_IMAGE_TO_VIDEO = 'meta/muse-video-2/image-to-video' as const
export const MUSE_VIDEO_2_FAL_REFERENCE_TO_VIDEO = 'meta/muse-video-2/reference-to-video' as const
export const MUSE_VIDEO_2_FAL_VIDEO_TO_VIDEO = 'meta/muse-video-2/video-to-video' as const

/** USD per generated second. Video-to-video also bills each input second at this rate. */
export const MUSE_VIDEO_2_USD_PER_SECOND = 0.08

export const MuseVideo2Durations = Array.from(
  {
    length: MUSE_VIDEO_2_DURATION_MAX_SECONDS - MUSE_VIDEO_2_DURATION_MIN_SECONDS + 1,
  },
  (_, i) => String(i + MUSE_VIDEO_2_DURATION_MIN_SECONDS),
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
export type MuseVideo2Duration = (typeof MuseVideo2Durations)[number]
export const MuseVideo2DurationSchema = z.enum(MuseVideo2Durations)

export const MuseVideo2AspectRatios = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'] as const
export type MuseVideo2AspectRatio = (typeof MuseVideo2AspectRatios)[number]

export const MuseVideo2AspectRatioParamOptions = [
  MUSE_VIDEO_2_ASPECT_AUTO,
  ...MuseVideo2AspectRatios,
] as const
export const MuseVideo2AspectRatioParamSchema = z.enum(MuseVideo2AspectRatioParamOptions)
export type MuseVideo2AspectRatioParam = z.infer<typeof MuseVideo2AspectRatioParamSchema>

export type MuseVideo2Mode = 'text-to-video' | 'image-to-video' | 'reference-to-video' | 'video-to-video'

export type MuseVideo2ReferenceMediaIssue = 'clip_too_short' | 'videos_total'

const MuseVideo2DurationPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return MUSE_VIDEO_2_DEFAULT_DURATION
  }
  return resolveMuseVideo2DurationParam(val)
}, MuseVideo2DurationSchema.default(MUSE_VIDEO_2_DEFAULT_DURATION))

const MuseVideo2AspectRatioPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return MUSE_VIDEO_2_DEFAULT_ASPECT_RATIO
  }
  if (val === MUSE_VIDEO_2_ASPECT_AUTO) {
    return MUSE_VIDEO_2_ASPECT_AUTO
  }
  if (typeof val === 'string' && MuseVideo2AspectRatios.includes(val as MuseVideo2AspectRatio)) {
    return val
  }
  return MUSE_VIDEO_2_DEFAULT_ASPECT_RATIO
}, MuseVideo2AspectRatioParamSchema.default(MUSE_VIDEO_2_DEFAULT_ASPECT_RATIO))

export function resolveMuseVideo2DurationParam(duration: unknown): string {
  if (typeof duration === 'number' && Number.isFinite(duration)) {
    return clampMuseVideo2Duration(Math.round(duration))
  }
  if (typeof duration !== 'string') {
    return MUSE_VIDEO_2_DEFAULT_DURATION
  }
  const trimmed = duration.trim()
  if (MuseVideo2Durations.includes(trimmed as (typeof MuseVideo2Durations)[number])) {
    return trimmed
  }
  const normalized = trimmed.endsWith('s') ? trimmed.slice(0, -1) : trimmed
  const num = Number.parseInt(normalized, 10)
  if (!Number.isFinite(num)) {
    return MUSE_VIDEO_2_DEFAULT_DURATION
  }
  return clampMuseVideo2Duration(num)
}

function clampMuseVideo2Duration(seconds: number): string {
  if (seconds < MUSE_VIDEO_2_DURATION_MIN_SECONDS) {
    return String(MUSE_VIDEO_2_DURATION_MIN_SECONDS)
  }
  if (seconds > MUSE_VIDEO_2_DURATION_MAX_SECONDS) {
    return String(MUSE_VIDEO_2_DURATION_MAX_SECONDS)
  }
  return String(seconds)
}

/** Integer seconds sent to Fal (`4`–`30`). */
export function resolveMuseVideo2FalDuration(duration: unknown): number {
  return Number.parseInt(resolveMuseVideo2DurationParam(duration), 10)
}

export function getMuseVideo2BillableDurationSeconds(duration: string | number | undefined): number {
  return resolveMuseVideo2FalDuration(duration)
}

export const MuseVideo2ParamsSchema = z.object({
  duration: MuseVideo2DurationPreprocess,
  aspectRatio: MuseVideo2AspectRatioPreprocess,
})
export type MuseVideo2Params = z.infer<typeof MuseVideo2ParamsSchema>

const MuseVideo2GenerationInputBaseSchema = z.object({
  prompt: z.string().min(1).max(MUSE_VIDEO_2_PROMPT_MAX),
  referenceImageAssetIds: z.array(z.string().uuid()).max(MUSE_VIDEO_2_REF_IMAGES_MAX).optional(),
  referenceVideoAssetIds: z.array(z.string().uuid()).max(MUSE_VIDEO_2_REF_VIDEOS_MAX).optional(),
  referenceAudioAssetIds: z.array(z.string().uuid()).max(MUSE_VIDEO_2_REF_AUDIOS_MAX).optional(),
  firstFrameAssetId: z.string().uuid().optional(),
  duration: MuseVideo2DurationPreprocess,
  aspectRatio: MuseVideo2AspectRatioPreprocess,
  /** Filled from source clip metadata. Not sent to Fal. */
  referenceVideoTotalDurationSeconds: z.number().nonnegative().optional(),
})

export const MuseVideo2GenerationInputSchema = MuseVideo2GenerationInputBaseSchema.superRefine((value, ctx) => {
  const hasFrame = typeof value.firstFrameAssetId === 'string' && value.firstFrameAssetId.length > 0
  const hasReferences =
    (value.referenceImageAssetIds?.length ?? 0) > 0 ||
    (value.referenceVideoAssetIds?.length ?? 0) > 0 ||
    (value.referenceAudioAssetIds?.length ?? 0) > 0
  if (hasFrame && hasReferences) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Start frame cannot be combined with reference images, videos, or audio',
      path: ['firstFrameAssetId'],
    })
  }
  if (museVideo2Mode(value) === 'image-to-video' && value.prompt.length > MUSE_VIDEO_2_IMAGE_PROMPT_MAX) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Image-to-video prompt must be at most ${MUSE_VIDEO_2_IMAGE_PROMPT_MAX} characters`,
      path: ['prompt'],
    })
  }
})
export type MuseVideo2GenerationInput = z.infer<typeof MuseVideo2GenerationInputSchema>

export function museVideo2Mode(
  input: Pick<
    MuseVideo2GenerationInput,
    'firstFrameAssetId' | 'referenceImageAssetIds' | 'referenceVideoAssetIds' | 'referenceAudioAssetIds'
  >,
): MuseVideo2Mode {
  if ((input.referenceVideoAssetIds?.length ?? 0) > 0) {
    return 'video-to-video'
  }
  if (input.firstFrameAssetId) {
    return 'image-to-video'
  }
  if ((input.referenceImageAssetIds?.length ?? 0) > 0 || (input.referenceAudioAssetIds?.length ?? 0) > 0) {
    return 'reference-to-video'
  }
  return 'text-to-video'
}

/**
 * Mode from canvas connections, before asset ids exist.
 * A non-empty marker is enough for {@link museVideo2Mode}.
 */
export function museVideo2ModeInputFromConnections(connections: {
  firstFrameConnected: boolean
  referenceImageCount: number
  referenceVideoCount: number
  referenceAudioCount: number
}): Pick<
  MuseVideo2GenerationInput,
  'firstFrameAssetId' | 'referenceImageAssetIds' | 'referenceVideoAssetIds' | 'referenceAudioAssetIds'
> {
  const marker = 'connected'
  return {
    firstFrameAssetId: connections.firstFrameConnected ? marker : undefined,
    referenceImageAssetIds: connections.referenceImageCount > 0 ? [marker] : undefined,
    referenceVideoAssetIds: connections.referenceVideoCount > 0 ? [marker] : undefined,
    referenceAudioAssetIds: connections.referenceAudioCount > 0 ? [marker] : undefined,
  }
}

export function getMuseVideo2FalModelId(
  input: Pick<
    MuseVideo2GenerationInput,
    'firstFrameAssetId' | 'referenceImageAssetIds' | 'referenceVideoAssetIds' | 'referenceAudioAssetIds'
  >,
): string {
  const mode = museVideo2Mode(input)
  if (mode === 'video-to-video') return MUSE_VIDEO_2_FAL_VIDEO_TO_VIDEO
  if (mode === 'image-to-video') return MUSE_VIDEO_2_FAL_IMAGE_TO_VIDEO
  if (mode === 'reference-to-video') return MUSE_VIDEO_2_FAL_REFERENCE_TO_VIDEO
  return MUSE_VIDEO_2_FAL_TEXT_TO_VIDEO
}

function aspectRatioForPayload(
  mode: MuseVideo2Mode,
  aspectRatio: MuseVideo2AspectRatioParam | undefined,
): string | undefined {
  const value = aspectRatio ?? MUSE_VIDEO_2_DEFAULT_ASPECT_RATIO
  if (value === MUSE_VIDEO_2_ASPECT_AUTO) {
    if (mode === 'image-to-video' || mode === 'video-to-video') {
      return undefined
    }
    return MUSE_VIDEO_2_DEFAULT_ASPECT_RATIO
  }
  return value
}

export function getMuseVideo2ReferenceMediaIssue(input: {
  referenceVideos?: Array<{ durationSeconds?: number | null }>
}): MuseVideo2ReferenceMediaIssue | null {
  const min = MUSE_VIDEO_2_REF_VIDEO_MIN_SECONDS - MUSE_VIDEO_2_DURATION_TOLERANCE_SECONDS
  let total = 0
  for (const clip of input.referenceVideos ?? []) {
    const seconds = clip.durationSeconds
    if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) {
      continue
    }
    if (seconds < min) {
      return 'clip_too_short'
    }
    total += seconds
  }
  const maxTotal = MUSE_VIDEO_2_REF_VIDEOS_TOTAL_MAX_SECONDS + MUSE_VIDEO_2_DURATION_TOLERANCE_SECONDS
  if (total > maxTotal) {
    return 'videos_total'
  }
  return null
}

function getMuseVideo2ParamDefinitions(context: {
  input: Record<string, unknown> | null
  firstFrameHandleConnected?: boolean
}): ParamDefinition[] {
  const input = context.input
  const videoIds = input?.referenceVideoAssetIds
  const hasVideos = Array.isArray(videoIds) && videoIds.length > 0
  const hasFirstFrame =
    context.firstFrameHandleConnected === true ||
    (typeof input?.firstFrameAssetId === 'string' && input.firstFrameAssetId.length > 0)
  const aspectOptions = hasVideos || hasFirstFrame ? MuseVideo2AspectRatioParamOptions : MuseVideo2AspectRatios
  return [
    {
      type: 'select',
      key: 'duration',
      label: 'paramLabel.duration',
      options: MuseVideo2Durations,
      defaultOption: MUSE_VIDEO_2_DEFAULT_DURATION,
    },
    {
      type: 'select',
      key: 'aspectRatio',
      label: 'paramLabel.aspectRatio',
      options: aspectOptions,
      defaultOption: MUSE_VIDEO_2_DEFAULT_ASPECT_RATIO,
    },
  ]
}

export const MUSE_VIDEO_2_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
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
    visibleWhen: {
      noneConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'],
    },
    connectBlockedWhenConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'],
  },
]

function museVideo2CostInDollars(input: MuseVideo2GenerationInput): number {
  const outputSeconds = getMuseVideo2BillableDurationSeconds(input.duration)
  if (museVideo2Mode(input) !== 'video-to-video') {
    return outputSeconds * MUSE_VIDEO_2_USD_PER_SECOND
  }
  const inputSeconds = input.referenceVideoTotalDurationSeconds
  const knownInput = inputSeconds != null && Number.isFinite(inputSeconds) && inputSeconds > 0 ? inputSeconds : 0
  return (outputSeconds + knownInput) * MUSE_VIDEO_2_USD_PER_SECOND
}

function getMuseVideo2ModelLimitationItems(): ModelLimitationItem[] {
  return [
    { labelKey: 'modelLimitation.museVideo2.fixed720p' },
    {
      labelKey: 'modelLimitation.museVideo2.videos',
      labelParams: {
        minSeconds: MUSE_VIDEO_2_REF_VIDEO_MIN_SECONDS,
        totalMaxSeconds: MUSE_VIDEO_2_REF_VIDEOS_TOTAL_MAX_SECONDS,
        maxVideos: MUSE_VIDEO_2_REF_VIDEOS_MAX,
      },
    },
    {
      labelKey: 'modelLimitation.museVideo2.audioTrim',
      labelParams: { seconds: MUSE_VIDEO_2_REF_AUDIO_USED_SECONDS },
    },
    {
      labelKey: 'modelLimitation.museVideo2.imagePrompt',
      labelParams: { maxLength: MUSE_VIDEO_2_IMAGE_PROMPT_MAX },
    },
  ]
}

export const MUSE_VIDEO_2_FEATURE: GenerationFeatureConfig<typeof MuseVideo2GenerationInputSchema, 'muse-video-2'> = {
  featureId: 'muse-video-2',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'muse-video-2',
  displayName: 'Muse Video 2',
  description: 'nodeDesc.museVideo2',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.museVideo2',
      referenceVideos: 'handleDesc.referenceVideos.museVideo2',
      referenceAudios: 'handleDesc.referenceAudios.museVideo2',
      firstFrame: 'handleDesc.firstFrame.museVideo2',
    },
    output: 'handleDesc.outputVideo.museVideo2',
  },
  dynamicInputRules: MUSE_VIDEO_2_DYNAMIC_INPUT_RULES,
  getParamDefinitions(context) {
    return getMuseVideo2ParamDefinitions(context)
  },
  falModels: {
    textToImage: MUSE_VIDEO_2_FAL_TEXT_TO_VIDEO,
    imageToImage: MUSE_VIDEO_2_FAL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: MuseVideo2GenerationInputSchema,
  providerPayloadAdapter: 'muse-video-2',
  inputRestrictions: {
    prompt: { maxLength: MUSE_VIDEO_2_PROMPT_MAX },
  },
  resolveInputRestrictions(input) {
    if (museVideo2Mode(input) !== 'image-to-video') {
      return undefined
    }
    return { prompt: { maxLength: MUSE_VIDEO_2_IMAGE_PROMPT_MAX } }
  },
  getFalModelId(input) {
    return getMuseVideo2FalModelId(input)
  },
  buildFalPayload(input) {
    const mode = museVideo2Mode(input)
    const aspectRatio = aspectRatioForPayload(mode, input.aspectRatio)
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      duration: resolveMuseVideo2FalDuration(input.duration),
      resolution: MUSE_VIDEO_2_RESOLUTION,
      ...(aspectRatio ? { aspect_ratio: aspectRatio } : {}),
    }

    if (mode === 'video-to-video') {
      return {
        ...base,
        referenceVideoAssetIds: input.referenceVideoAssetIds,
        ...(input.referenceImageAssetIds?.length ? { referenceImageAssetIds: input.referenceImageAssetIds } : {}),
        ...(input.referenceAudioAssetIds?.length ? { referenceAudioAssetIds: input.referenceAudioAssetIds } : {}),
      }
    }

    if (mode === 'image-to-video') {
      return {
        ...base,
        firstFrameAssetId: input.firstFrameAssetId,
      }
    }

    if (mode === 'reference-to-video') {
      return {
        ...base,
        ...(input.referenceImageAssetIds?.length ? { referenceImageAssetIds: input.referenceImageAssetIds } : {}),
        ...(input.referenceAudioAssetIds?.length ? { referenceAudioAssetIds: input.referenceAudioAssetIds } : {}),
      }
    }

    return base
  },
  costInCredits(input) {
    return creditsFromUsd(museVideo2CostInDollars(input))
  },
  costInDollars: museVideo2CostInDollars,
  getPriceScenarios() {
    const scenarios: PriceScenario[] = [
      {
        labelKey: 'priceBreakdown.museVideo2.generatedPerSecond',
        price: MUSE_VIDEO_2_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
      },
      {
        labelKey: 'priceBreakdown.museVideo2.inputVideoPerSecond',
        price: MUSE_VIDEO_2_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
      },
    ]
    return scenarios
  },
  getModelLimitationItems: getMuseVideo2ModelLimitationItems,
}
