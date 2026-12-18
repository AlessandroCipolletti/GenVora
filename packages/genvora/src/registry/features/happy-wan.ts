import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ModelLimitationItem,
  ParamDefinition,
  PriceScenario,
} from '../types.js'
import {
  HAPPY_WAN_DURATION_DEFAULT_SECONDS,
  HAPPY_WAN_DURATION_MAX_SECONDS,
  HAPPY_WAN_DURATION_MIN_SECONDS,
  HAPPY_WAN_PROMPT_MAX_LENGTH,
  HAPPY_WAN_REF_AUDIOS_MAX,
  HAPPY_WAN_REF_AUDIO_MAX_FILE_BYTES,
  HAPPY_WAN_REF_CLIP_MAX_SECONDS,
  HAPPY_WAN_REF_CLIP_MIN_SECONDS,
  HAPPY_WAN_REF_IMAGES_MAX,
  HAPPY_WAN_REF_TOTAL_MAX_SECONDS,
  HAPPY_WAN_REF_VIDEOS_MAX,
  HAPPY_WAN_REF_VIDEO_MAX_FILE_BYTES,
  HAPPY_WAN_REF_VIDEO_MAX_FPS,
  HAPPY_WAN_REF_VIDEO_MIN_FPS,
} from './happy-wan-fal-limits.js'
import { HAPPY_WAN_USD_PER_SECOND, type HappyWanResolution, happyWanUsdPerSecond } from './happy-wan-pricing.js'

export const HAPPY_WAN_DEFAULT_DURATION = String(HAPPY_WAN_DURATION_DEFAULT_SECONDS)
export const HAPPY_WAN_DURATION_AUTO = 'auto'
export const HAPPY_WAN_DEFAULT_RESOLUTION = '1080p' as const
export const HAPPY_WAN_DEFAULT_ASPECT_RATIO = 'adaptive' as const
export const HAPPY_WAN_FAL_MODEL_TEXT_TO_VIDEO = 'alibaba/happy-wan/text-to-video'
export const HAPPY_WAN_FAL_MODEL_IMAGE_TO_VIDEO = 'alibaba/happy-wan/image-to-video'
export const HAPPY_WAN_FAL_MODEL_REFERENCE_TO_VIDEO = 'alibaba/happy-wan/reference-to-video'

const durationLabels: string[] = []
for (let second = HAPPY_WAN_DURATION_MIN_SECONDS; second <= HAPPY_WAN_DURATION_MAX_SECONDS; second += 1) {
  durationLabels.push(String(second))
}
export const HappyWanExplicitDurations = durationLabels as [string, ...string[]]
export const HappyWanDurations = [HAPPY_WAN_DURATION_AUTO, ...HappyWanExplicitDurations] as [string, ...string[]]
export const HappyWanDurationSchema = z.enum(HappyWanDurations)

export const HappyWanResolutions = ['480p', '720p', '1080p'] as const
export const HappyWanResolutionSchema = z.enum(HappyWanResolutions)

export const HappyWanAspectRatios = ['adaptive', '21:9', '16:9', '4:3', '1:1', '3:4', '9:16'] as const
export const HappyWanAspectRatioSchema = z.enum(HappyWanAspectRatios)

const DurationPreprocess = z.preprocess((val) => {
  if (val === HAPPY_WAN_DURATION_AUTO) return val
  if (typeof val === 'number' && Number.isFinite(val)) return String(Math.round(val))
  if (typeof val !== 'string') return val
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  return HappyWanDurations.includes(normalized) ? normalized : HAPPY_WAN_DEFAULT_DURATION
}, HappyWanDurationSchema.default(HAPPY_WAN_DEFAULT_DURATION))

const AspectPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) return HAPPY_WAN_DEFAULT_ASPECT_RATIO
  if (typeof val === 'string' && HappyWanAspectRatios.includes(val as (typeof HappyWanAspectRatios)[number])) {
    return val
  }
  return HAPPY_WAN_DEFAULT_ASPECT_RATIO
}, HappyWanAspectRatioSchema.default(HAPPY_WAN_DEFAULT_ASPECT_RATIO))

const promptSchema = z
  .string()
  .min(1)
  .max(HAPPY_WAN_PROMPT_MAX_LENGTH)
  .refine((value) => /\S/.test(value))

export const HappyWanGenerationInputSchema = z
  .object({
    prompt: promptSchema,
    referenceImageAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_REF_IMAGES_MAX).optional(),
    referenceVideoAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_REF_VIDEOS_MAX).optional(),
    referenceAudioAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_REF_AUDIOS_MAX).optional(),
    firstFrameAssetId: z.string().uuid().optional(),
    lastFrameAssetId: z.string().uuid().optional(),
    aspectRatio: AspectPreprocess,
    resolution: HappyWanResolutionSchema.default(HAPPY_WAN_DEFAULT_RESOLUTION),
    duration: DurationPreprocess,
    audio: z.boolean().default(true),
    referenceVideoTotalDurationSeconds: z.number().nonnegative().optional(),
  })
  .superRefine((data, ctx) => {
    const hasFrame = Boolean(data.firstFrameAssetId || data.lastFrameAssetId)
    const hasRefs =
      (data.referenceImageAssetIds?.length ?? 0) > 0 ||
      (data.referenceVideoAssetIds?.length ?? 0) > 0 ||
      (data.referenceAudioAssetIds?.length ?? 0) > 0
    if (hasFrame && hasRefs) {
      ctx.addIssue({
        code: 'custom',
        path: ['firstFrameAssetId'],
        message: 'Frames and references cannot be combined',
      })
    }
  })
export type HappyWanGenerationInput = z.infer<typeof HappyWanGenerationInputSchema>

export type HappyWanMode = 'text-to-video' | 'image-to-video' | 'reference-to-video'

export function happyWanMode(input: {
  firstFrameAssetId?: string
  lastFrameAssetId?: string
  referenceImageAssetIds?: string[]
  referenceVideoAssetIds?: string[]
  referenceAudioAssetIds?: string[]
}): HappyWanMode {
  const hasRefs =
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0 ||
    (input.referenceAudioAssetIds?.length ?? 0) > 0
  if (hasRefs) return 'reference-to-video'
  if (input.firstFrameAssetId || input.lastFrameAssetId) return 'image-to-video'
  return 'text-to-video'
}

export function happyWanResolutionOf(input: { resolution?: string }): HappyWanResolution {
  return HappyWanResolutions.includes(input.resolution as HappyWanResolution)
    ? (input.resolution as HappyWanResolution)
    : HAPPY_WAN_DEFAULT_RESOLUTION
}

export function happyWanBillableOutputSeconds(duration: string | undefined): number {
  if (duration === HAPPY_WAN_DURATION_AUTO) return HAPPY_WAN_DURATION_DEFAULT_SECONDS
  const parsed = Number.parseInt(String(duration ?? HAPPY_WAN_DEFAULT_DURATION), 10)
  if (parsed >= HAPPY_WAN_DURATION_MIN_SECONDS && parsed <= HAPPY_WAN_DURATION_MAX_SECONDS) return parsed
  return HAPPY_WAN_DURATION_DEFAULT_SECONDS
}

export function happyWanDurationPayload(duration: string | undefined): number | null {
  if (duration === HAPPY_WAN_DURATION_AUTO) return null
  return happyWanBillableOutputSeconds(duration)
}

function knownSeconds(value: number | undefined): number {
  if (value == null || !Number.isFinite(value) || value <= 0) return 0
  return value
}

/** Output and reference video share the same per-second rate at the chosen resolution. */
export function happyWanCostInDollars(input: {
  duration?: string
  resolution?: string
  referenceVideoAssetIds?: string[]
  referenceVideoTotalDurationSeconds?: number
}): number {
  const resolution = happyWanResolutionOf(input)
  const rate = happyWanUsdPerSecond(resolution)
  const output = happyWanBillableOutputSeconds(input.duration) * rate
  const hasVideoRefs = (input.referenceVideoAssetIds?.length ?? 0) > 0
  const referenceVideo = hasVideoRefs ? knownSeconds(input.referenceVideoTotalDurationSeconds) * rate : 0
  return output + referenceVideo
}

const SHARED_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: HappyWanResolutions,
    defaultOption: HAPPY_WAN_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: HappyWanDurations,
    defaultOption: HAPPY_WAN_DEFAULT_DURATION,
    searchable: true,
  },
  {
    type: 'boolean',
    key: 'audio',
    label: 'paramLabel.generateAudio',
    booleanPresentation: 'toggle-inline',
  },
]

const ASPECT_PARAM: ParamDefinition = {
  type: 'select',
  key: 'aspectRatio',
  label: 'paramLabel.aspectRatio',
  options: HappyWanAspectRatios,
  defaultOption: HAPPY_WAN_DEFAULT_ASPECT_RATIO,
}

const DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'referenceImages',
    visibleWhen: { noneConnected: ['firstFrame', 'lastFrame'] },
    connectBlockedWhenConnected: ['firstFrame', 'lastFrame'],
  },
  {
    handleId: 'referenceVideos',
    visibleWhen: { noneConnected: ['firstFrame', 'lastFrame'] },
    connectBlockedWhenConnected: ['firstFrame', 'lastFrame'],
  },
  {
    handleId: 'referenceAudios',
    visibleWhen: { noneConnected: ['firstFrame', 'lastFrame'] },
    connectBlockedWhenConnected: ['firstFrame', 'lastFrame'],
  },
  {
    handleId: 'firstFrame',
    visibleWhen: { noneConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'] },
    connectBlockedWhenConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'],
  },
  {
    handleId: 'lastFrame',
    visibleWhen: { noneConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'] },
    connectBlockedWhenConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'],
  },
]

export function getHappyWanModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.happyWan.durationRange',
      labelParams: {
        minSeconds: HAPPY_WAN_DURATION_MIN_SECONDS,
        maxSeconds: HAPPY_WAN_DURATION_MAX_SECONDS,
        autoSeconds: HAPPY_WAN_DURATION_DEFAULT_SECONDS,
      },
    },
    {
      labelKey: 'modelLimitation.happyWan.promptMaxLength',
      labelParams: { maxLength: HAPPY_WAN_PROMPT_MAX_LENGTH },
    },
    {
      labelKey: 'modelLimitation.happyWan.references',
      labelParams: {
        maxImages: HAPPY_WAN_REF_IMAGES_MAX,
        maxVideos: HAPPY_WAN_REF_VIDEOS_MAX,
        maxAudios: HAPPY_WAN_REF_AUDIOS_MAX,
        minSeconds: HAPPY_WAN_REF_CLIP_MIN_SECONDS,
        maxSeconds: HAPPY_WAN_REF_CLIP_MAX_SECONDS,
        totalMaxSeconds: HAPPY_WAN_REF_TOTAL_MAX_SECONDS,
        videoMaxMb: HAPPY_WAN_REF_VIDEO_MAX_FILE_BYTES / (1024 * 1024),
        audioMaxMb: HAPPY_WAN_REF_AUDIO_MAX_FILE_BYTES / (1024 * 1024),
        minFps: HAPPY_WAN_REF_VIDEO_MIN_FPS,
        maxFps: HAPPY_WAN_REF_VIDEO_MAX_FPS,
      },
    },
    { labelKey: 'modelLimitation.happyWan.framesVsReferences' },
    { labelKey: 'modelLimitation.happyWan.referenceVideoBilledAtOutputRate' },
  ]
}

export const HAPPY_WAN_FEATURE: GenerationFeatureConfig<
  typeof HappyWanGenerationInputSchema,
  'happy-wan'
> = {
  featureId: 'happy-wan',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'happy-wan',
  displayName: 'HappyWan',
  description: 'nodeDesc.happyWan',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo.happyWan',
      referenceImages: 'handleDesc.referenceImages.happyWan',
      referenceVideos: 'handleDesc.referenceVideos.happyWan',
      referenceAudios: 'handleDesc.referenceAudios.happyWan',
      firstFrame: 'handleDesc.firstFrame.happyWan',
      lastFrame: 'handleDesc.lastFrame.happyWan',
    },
    output: 'handleDesc.outputVideo.happyWan',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: [ASPECT_PARAM, ...SHARED_PARAMS],
  getParamDefinitions() {
    return [ASPECT_PARAM, ...SHARED_PARAMS]
  },
  falModels: {
    textToImage: HAPPY_WAN_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: HAPPY_WAN_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: HappyWanGenerationInputSchema,
  providerPayloadAdapter: 'happy-wan',
  inputRestrictions: {
    prompt: { maxLength: HAPPY_WAN_PROMPT_MAX_LENGTH },
  },
  getModelLimitationItems: getHappyWanModelLimitationItems,
  getFalModelId(input) {
    const mode = happyWanMode(input)
    if (mode === 'reference-to-video') return HAPPY_WAN_FAL_MODEL_REFERENCE_TO_VIDEO
    if (mode === 'image-to-video') return HAPPY_WAN_FAL_MODEL_IMAGE_TO_VIDEO
    return HAPPY_WAN_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const mode = happyWanMode(input)
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      duration: happyWanDurationPayload(input.duration),
      resolution: happyWanResolutionOf(input),
      aspect_ratio: input.aspectRatio ?? HAPPY_WAN_DEFAULT_ASPECT_RATIO,
      audio: input.audio !== false,
    }
    if (mode === 'image-to-video') {
      return {
        ...base,
        ...(input.firstFrameAssetId ? { firstFrameAssetId: input.firstFrameAssetId } : {}),
        ...(input.lastFrameAssetId ? { lastFrameAssetId: input.lastFrameAssetId } : {}),
      }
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
    return happyWanCostInDollars(input)
  },
  getPriceScenarios(): PriceScenario[] {
    return [
      {
        labelKey: 'priceBreakdown.happyWan.perSecond480',
        price: HAPPY_WAN_USD_PER_SECOND['480p'],
        priceIsPerSecondUsd: true,
      },
      {
        labelKey: 'priceBreakdown.happyWan.perSecond720',
        price: HAPPY_WAN_USD_PER_SECOND['720p'],
        priceIsPerSecondUsd: true,
      },
      {
        labelKey: 'priceBreakdown.happyWan.perSecond1080',
        price: HAPPY_WAN_USD_PER_SECOND['1080p'],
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
      'referenceAudioAssetIds',
      'firstFrameAssetId',
      'lastFrameAssetId',
      'aspectRatio',
      'duration',
      'resolution',
      'audio',
    ],
  },
}