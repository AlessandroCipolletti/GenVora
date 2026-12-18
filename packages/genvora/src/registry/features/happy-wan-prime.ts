import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ModelLimitationItem,
  ParamDefinition,
} from '../types.js'
import {
  HAPPY_WAN_PRIME_DISCOUNT_UNTIL,
  HAPPY_WAN_PRIME_DURATION_DEFAULT_SECONDS,
  HAPPY_WAN_PRIME_DURATION_MAX_SECONDS,
  HAPPY_WAN_PRIME_DURATION_MIN_SECONDS,
  HAPPY_WAN_PRIME_PROMPT_MAX_LENGTH,
  HAPPY_WAN_PRIME_REF_AUDIOS_MAX,
  HAPPY_WAN_PRIME_REF_AUDIO_MAX_FILE_BYTES,
  HAPPY_WAN_PRIME_REF_CLIP_MAX_SECONDS,
  HAPPY_WAN_PRIME_REF_CLIP_MIN_SECONDS,
  HAPPY_WAN_PRIME_REF_IMAGES_MAX,
  HAPPY_WAN_PRIME_REF_TOTAL_MAX_SECONDS,
  HAPPY_WAN_PRIME_REF_VIDEOS_MAX,
  HAPPY_WAN_PRIME_REF_VIDEO_MAX_FILE_BYTES,
  HAPPY_WAN_PRIME_REF_VIDEO_MAX_FPS,
  HAPPY_WAN_PRIME_REF_VIDEO_MIN_FPS,
} from './happy-wan-prime-fal-limits.js'
import {
  HAPPY_WAN_PRIME_INPUT_VIDEO_USD_PER_SECOND,
  HAPPY_WAN_PRIME_OUTPUT_USD_PER_SECOND,
  type HappyWanPrimeResolution,
  happyWanPrimeOutputUsdPerSecond,
} from './happy-wan-prime-pricing.js'

export const HAPPY_WAN_PRIME_DEFAULT_DURATION = String(HAPPY_WAN_PRIME_DURATION_DEFAULT_SECONDS)
export const HAPPY_WAN_PRIME_DURATION_AUTO = 'auto'
export const HAPPY_WAN_PRIME_DEFAULT_RESOLUTION = '1080p' as const
export const HAPPY_WAN_PRIME_DEFAULT_ASPECT_RATIO = 'adaptive' as const
export const HAPPY_WAN_PRIME_FAL_MODEL_TEXT_TO_VIDEO = 'alibaba/happy-wan/prime/text-to-video'
export const HAPPY_WAN_PRIME_FAL_MODEL_IMAGE_TO_VIDEO = 'alibaba/happy-wan/prime/image-to-video'
export const HAPPY_WAN_PRIME_FAL_MODEL_REFERENCE_TO_VIDEO = 'alibaba/happy-wan/prime/reference-to-video'

const durationLabels: string[] = []
for (
  let second = HAPPY_WAN_PRIME_DURATION_MIN_SECONDS;
  second <= HAPPY_WAN_PRIME_DURATION_MAX_SECONDS;
  second += 1
) {
  durationLabels.push(String(second))
}
export const HappyWanPrimeExplicitDurations = durationLabels as [string, ...string[]]
export const HappyWanPrimeDurations = [HAPPY_WAN_PRIME_DURATION_AUTO, ...HappyWanPrimeExplicitDurations] as [
  string,
  ...string[],
]
export const HappyWanPrimeDurationSchema = z.enum(HappyWanPrimeDurations)

export const HappyWanPrimeResolutions = ['480p', '720p', '1080p', '4k'] as const
export const HappyWanPrimeResolutionSchema = z.enum(HappyWanPrimeResolutions)

export const HappyWanPrimeAspectRatios = ['adaptive', '21:9', '16:9', '4:3', '1:1', '3:4', '9:16'] as const
export const HappyWanPrimeAspectRatioSchema = z.enum(HappyWanPrimeAspectRatios)

const DurationPreprocess = z.preprocess((val) => {
  if (val === HAPPY_WAN_PRIME_DURATION_AUTO) return val
  if (typeof val === 'number' && Number.isFinite(val)) return String(Math.round(val))
  if (typeof val !== 'string') return val
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  return HappyWanPrimeDurations.includes(normalized) ? normalized : HAPPY_WAN_PRIME_DEFAULT_DURATION
}, HappyWanPrimeDurationSchema.default(HAPPY_WAN_PRIME_DEFAULT_DURATION))

const AspectPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) return HAPPY_WAN_PRIME_DEFAULT_ASPECT_RATIO
  if (typeof val === 'string' && HappyWanPrimeAspectRatios.includes(val as (typeof HappyWanPrimeAspectRatios)[number])) {
    return val
  }
  return HAPPY_WAN_PRIME_DEFAULT_ASPECT_RATIO
}, HappyWanPrimeAspectRatioSchema.default(HAPPY_WAN_PRIME_DEFAULT_ASPECT_RATIO))

const promptSchema = z
  .string()
  .min(1)
  .max(HAPPY_WAN_PRIME_PROMPT_MAX_LENGTH)
  .refine((value) => /\S/.test(value))

export const HappyWanPrimeGenerationInputSchema = z
  .object({
    prompt: promptSchema,
    referenceImageAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_PRIME_REF_IMAGES_MAX).optional(),
    referenceVideoAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_PRIME_REF_VIDEOS_MAX).optional(),
    referenceAudioAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_PRIME_REF_AUDIOS_MAX).optional(),
    firstFrameAssetId: z.string().uuid().optional(),
    lastFrameAssetId: z.string().uuid().optional(),
    aspectRatio: AspectPreprocess,
    resolution: HappyWanPrimeResolutionSchema.default(HAPPY_WAN_PRIME_DEFAULT_RESOLUTION),
    duration: DurationPreprocess,
    audio: z.boolean().default(true),
    hdr: z.boolean().default(false),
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
export type HappyWanPrimeGenerationInput = z.infer<typeof HappyWanPrimeGenerationInputSchema>

export type HappyWanPrimeMode = 'text-to-video' | 'image-to-video' | 'reference-to-video'

export function happyWanPrimeMode(input: {
  firstFrameAssetId?: string
  lastFrameAssetId?: string
  referenceImageAssetIds?: string[]
  referenceVideoAssetIds?: string[]
  referenceAudioAssetIds?: string[]
}): HappyWanPrimeMode {
  const hasRefs =
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0 ||
    (input.referenceAudioAssetIds?.length ?? 0) > 0
  if (hasRefs) return 'reference-to-video'
  if (input.firstFrameAssetId || input.lastFrameAssetId) return 'image-to-video'
  return 'text-to-video'
}

export function happyWanPrimeResolutionOf(input: { resolution?: string; hdr?: boolean }): HappyWanPrimeResolution {
  if (input.hdr === true) return '4k'
  return HappyWanPrimeResolutions.includes(input.resolution as HappyWanPrimeResolution)
    ? (input.resolution as HappyWanPrimeResolution)
    : HAPPY_WAN_PRIME_DEFAULT_RESOLUTION
}

export function happyWanPrimeBillableOutputSeconds(duration: string | undefined): number {
  if (duration === HAPPY_WAN_PRIME_DURATION_AUTO) return HAPPY_WAN_PRIME_DURATION_DEFAULT_SECONDS
  const parsed = Number.parseInt(String(duration ?? HAPPY_WAN_PRIME_DEFAULT_DURATION), 10)
  if (parsed >= HAPPY_WAN_PRIME_DURATION_MIN_SECONDS && parsed <= HAPPY_WAN_PRIME_DURATION_MAX_SECONDS) return parsed
  return HAPPY_WAN_PRIME_DURATION_DEFAULT_SECONDS
}

export function happyWanPrimeDurationPayload(duration: string | undefined): number | null {
  if (duration === HAPPY_WAN_PRIME_DURATION_AUTO) return null
  return happyWanPrimeBillableOutputSeconds(duration)
}

export function happyWanPrimeNormalizeStoredParams(params: Record<string, unknown>): Record<string, unknown> {
  if (params.hdr === true) return { ...params, resolution: '4k' }
  if (params.resolution !== '4k') return { ...params, hdr: false }
  return params
}

function knownSeconds(value: number | undefined): number {
  if (value == null || !Number.isFinite(value) || value <= 0) return 0
  return value
}

export function happyWanPrimeCostInDollars(input: {
  duration?: string
  resolution?: string
  hdr?: boolean
  referenceVideoAssetIds?: string[]
  referenceVideoTotalDurationSeconds?: number
}): number {
  const resolution = happyWanPrimeResolutionOf(input)
  const output = happyWanPrimeBillableOutputSeconds(input.duration) * happyWanPrimeOutputUsdPerSecond(resolution, input.hdr === true)
  const hasVideoRefs = (input.referenceVideoAssetIds?.length ?? 0) > 0
  const inputVideo = hasVideoRefs
    ? knownSeconds(input.referenceVideoTotalDurationSeconds) * HAPPY_WAN_PRIME_INPUT_VIDEO_USD_PER_SECOND[resolution]
    : 0
  return output + inputVideo
}

const SHARED_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: HappyWanPrimeResolutions,
    defaultOption: HAPPY_WAN_PRIME_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: HappyWanPrimeDurations,
    defaultOption: HAPPY_WAN_PRIME_DEFAULT_DURATION,
    searchable: true,
  },
  {
    type: 'boolean',
    key: 'audio',
    label: 'paramLabel.generateAudio',
    booleanPresentation: 'toggle-inline',
  },
  {
    type: 'boolean',
    key: 'hdr',
    label: 'paramLabel.hdr',
    booleanPresentation: 'toggle-inline',
    hintKey: 'paramHint.happyWanPrimeHdr',
  },
]

const ASPECT_PARAM: ParamDefinition = {
  type: 'select',
  key: 'aspectRatio',
  label: 'paramLabel.aspectRatio',
  options: HappyWanPrimeAspectRatios,
  defaultOption: HAPPY_WAN_PRIME_DEFAULT_ASPECT_RATIO,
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

export function getHappyWanPrimeModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.happyWanPrime.durationRange',
      labelParams: {
        minSeconds: HAPPY_WAN_PRIME_DURATION_MIN_SECONDS,
        maxSeconds: HAPPY_WAN_PRIME_DURATION_MAX_SECONDS,
        autoSeconds: HAPPY_WAN_PRIME_DURATION_DEFAULT_SECONDS,
      },
    },
    {
      labelKey: 'modelLimitation.happyWanPrime.promptMaxLength',
      labelParams: { maxLength: HAPPY_WAN_PRIME_PROMPT_MAX_LENGTH },
    },
    {
      labelKey: 'modelLimitation.happyWanPrime.references',
      labelParams: {
        maxImages: HAPPY_WAN_PRIME_REF_IMAGES_MAX,
        maxVideos: HAPPY_WAN_PRIME_REF_VIDEOS_MAX,
        maxAudios: HAPPY_WAN_PRIME_REF_AUDIOS_MAX,
        minSeconds: HAPPY_WAN_PRIME_REF_CLIP_MIN_SECONDS,
        maxSeconds: HAPPY_WAN_PRIME_REF_CLIP_MAX_SECONDS,
        totalMaxSeconds: HAPPY_WAN_PRIME_REF_TOTAL_MAX_SECONDS,
        videoMaxMb: HAPPY_WAN_PRIME_REF_VIDEO_MAX_FILE_BYTES / (1024 * 1024),
        audioMaxMb: HAPPY_WAN_PRIME_REF_AUDIO_MAX_FILE_BYTES / (1024 * 1024),
        minFps: HAPPY_WAN_PRIME_REF_VIDEO_MIN_FPS,
        maxFps: HAPPY_WAN_PRIME_REF_VIDEO_MAX_FPS,
      },
    },
    { labelKey: 'modelLimitation.happyWanPrime.hdrRequires4k' },
    { labelKey: 'modelLimitation.happyWanPrime.framesVsReferences' },
    {
      labelKey: 'modelLimitation.happyWanPrime.listPrice',
      labelParams: { until: HAPPY_WAN_PRIME_DISCOUNT_UNTIL },
    },
  ]
}

export const HAPPY_WAN_PRIME_FEATURE: GenerationFeatureConfig<
  typeof HappyWanPrimeGenerationInputSchema,
  'happy-wan-prime'
> = {
  featureId: 'happy-wan-prime',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'happy-wan-prime',
  displayName: 'HappyWan Prime',
  description: 'nodeDesc.happyWanPrime',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo.happyWanPrime',
      referenceImages: 'handleDesc.referenceImages.happyWanPrime',
      referenceVideos: 'handleDesc.referenceVideos.happyWanPrime',
      referenceAudios: 'handleDesc.referenceAudios.happyWanPrime',
      firstFrame: 'handleDesc.firstFrame.happyWanPrime',
      lastFrame: 'handleDesc.lastFrame.happyWanPrime',
    },
    output: 'handleDesc.outputVideo.happyWanPrime',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: [ASPECT_PARAM, ...SHARED_PARAMS],
  getParamDefinitions() {
    return [ASPECT_PARAM, ...SHARED_PARAMS]
  },
  normalizeStoredParams: happyWanPrimeNormalizeStoredParams,
  falModels: {
    textToImage: HAPPY_WAN_PRIME_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: HAPPY_WAN_PRIME_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: HappyWanPrimeGenerationInputSchema,
  providerPayloadAdapter: 'happy-wan-prime',
  inputRestrictions: {
    prompt: { maxLength: HAPPY_WAN_PRIME_PROMPT_MAX_LENGTH },
  },
  getModelLimitationItems: getHappyWanPrimeModelLimitationItems,
  getFalModelId(input) {
    const mode = happyWanPrimeMode(input)
    if (mode === 'reference-to-video') return HAPPY_WAN_PRIME_FAL_MODEL_REFERENCE_TO_VIDEO
    if (mode === 'image-to-video') return HAPPY_WAN_PRIME_FAL_MODEL_IMAGE_TO_VIDEO
    return HAPPY_WAN_PRIME_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const mode = happyWanPrimeMode(input)
    const resolution = happyWanPrimeResolutionOf(input)
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      duration: happyWanPrimeDurationPayload(input.duration),
      resolution,
      aspect_ratio: input.aspectRatio ?? HAPPY_WAN_PRIME_DEFAULT_ASPECT_RATIO,
      audio: input.audio !== false,
      hdr: input.hdr === true && resolution === '4k',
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
    return happyWanPrimeCostInDollars(input)
  },
  getPriceScenarios() {
    return [
      ...HappyWanPrimeResolutions.map((resolution) => ({
        labelKey: 'priceBreakdown.happyWanPrime.outputPerSecond',
        labelParams: { resolution },
        price: HAPPY_WAN_PRIME_OUTPUT_USD_PER_SECOND[resolution],
        priceIsPerSecondUsd: true,
      })),
      {
        labelKey: 'priceBreakdown.happyWanPrime.hdrPerSecond',
        price: happyWanPrimeOutputUsdPerSecond('4k', true),
        priceIsPerSecondUsd: true,
      },
      ...HappyWanPrimeResolutions.map((resolution) => ({
        labelKey: 'priceBreakdown.happyWanPrime.inputVideoPerSecond',
        labelParams: { resolution },
        price: HAPPY_WAN_PRIME_INPUT_VIDEO_USD_PER_SECOND[resolution],
        priceIsPerSecondUsd: true,
      })),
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
      'hdr',
    ],
  },
}
