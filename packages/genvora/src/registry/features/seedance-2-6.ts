import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { DynamicInputRule, GenerationFeatureConfig, ModelLimitationItem, ParamDefinition, PriceScenario } from '../types.js'
import {
  SEEDANCE_26_DURATION_AUTO,
  SEEDANCE_26_DURATION_DEFAULT_SECONDS,
  SEEDANCE_26_DURATION_MAX_SECONDS,
  SEEDANCE_26_DURATION_MIN_SECONDS,
  SEEDANCE_26_IMAGE_INPUT_RESTRICTIONS,
  SEEDANCE_26_PROMPT_MAX_LENGTH,
  SEEDANCE_26_REF_AUDIOS_MAX,
  SEEDANCE_26_REF_AUDIO_MAX_FILE_BYTES,
  SEEDANCE_26_REF_CLIP_MAX_SECONDS,
  SEEDANCE_26_REF_CLIP_MIN_SECONDS,
  SEEDANCE_26_REF_IMAGES_MAX,
  SEEDANCE_26_REF_TOTAL_MAX,
  SEEDANCE_26_REF_TOTAL_MAX_SECONDS,
  SEEDANCE_26_REF_VIDEOS_MAX,
  SEEDANCE_26_REF_VIDEO_MAX_FILE_BYTES,
  SEEDANCE_26_REF_VIDEO_MAX_FPS,
  SEEDANCE_26_REF_VIDEO_MAX_SIDE_PX,
  SEEDANCE_26_REF_IMAGE_MAX_FILE_BYTES,
  SEEDANCE_26_REF_VIDEO_MIN_FPS,
  SEEDANCE_26_REF_VIDEO_MIN_SIDE_PX,
} from './seedance-2-6-fal-limits.js'
import { type Seedance26Resolution, seedance26UsdPerSecond } from './seedance-2-6-pricing.js'

export const SEEDANCE_26_DEFAULT_RESOLUTION = '1080p' as const
export const SEEDANCE_26_DEFAULT_DURATION = String(SEEDANCE_26_DURATION_DEFAULT_SECONDS) as '10'
export const SEEDANCE_26_DEFAULT_ASPECT_RATIO = '9:16' as const
export const SEEDANCE_26_FAL_MODEL_TEXT_TO_VIDEO = 'bytedance/seedance-2.6/text-to-video'
export const SEEDANCE_26_FAL_MODEL_IMAGE_TO_VIDEO = 'bytedance/seedance-2.6/image-to-video'
export const SEEDANCE_26_FAL_MODEL_REFERENCE_TO_VIDEO = 'bytedance/seedance-2.6/reference-to-video'

const durationLabels: string[] = []
for (
  let second = SEEDANCE_26_DURATION_MIN_SECONDS;
  second <= SEEDANCE_26_DURATION_MAX_SECONDS;
  second += 1
) {
  durationLabels.push(String(second))
}
export const Seedance26NumericDurations = durationLabels as [string, ...string[]]
export const Seedance26Durations = [SEEDANCE_26_DURATION_AUTO, ...Seedance26NumericDurations] as [
  string,
  ...string[],
]
export const Seedance26DurationSchema = z.enum(Seedance26Durations)

export const Seedance26Resolutions = ['720p', '1080p', '4k'] as const
export const Seedance26ResolutionSchema = z.enum(Seedance26Resolutions)

export const Seedance26AspectRatios = ['auto', '21:9', '16:9', '4:3', '1:1', '3:4', '9:16'] as const
export const Seedance26AspectRatioSchema = z.enum(Seedance26AspectRatios)
export type Seedance26AspectRatio = z.infer<typeof Seedance26AspectRatioSchema>

export function isSeedance26AutoDuration(duration: unknown): boolean {
  return typeof duration === 'string' && duration.trim().toLowerCase() === SEEDANCE_26_DURATION_AUTO
}

/** Value sent to Fal for `duration` (`"auto"` or `"4"`–`"30"`). */
export function resolveSeedance26FalDuration(duration: unknown): string {
  if (isSeedance26AutoDuration(duration)) return SEEDANCE_26_DURATION_AUTO
  const numeric =
    typeof duration === 'number' && Number.isFinite(duration)
      ? Math.round(duration)
      : typeof duration === 'string'
        ? Number.parseInt(duration.trim().endsWith('s') ? duration.trim().slice(0, -1) : duration.trim(), 10)
        : Number.NaN
  if (!Number.isFinite(numeric)) return SEEDANCE_26_DEFAULT_DURATION
  if (numeric < SEEDANCE_26_DURATION_MIN_SECONDS) return String(SEEDANCE_26_DURATION_MIN_SECONDS)
  if (numeric > SEEDANCE_26_DURATION_MAX_SECONDS) return String(SEEDANCE_26_DURATION_MAX_SECONDS)
  return String(numeric)
}

/** Seconds used for credits when duration is `auto` or invalid. */
export function getSeedance26BillableDurationSeconds(duration: string | undefined): number {
  if (isSeedance26AutoDuration(duration)) return SEEDANCE_26_DURATION_DEFAULT_SECONDS
  const parsed = Number.parseInt(String(duration ?? SEEDANCE_26_DEFAULT_DURATION), 10)
  if (parsed >= SEEDANCE_26_DURATION_MIN_SECONDS && parsed <= SEEDANCE_26_DURATION_MAX_SECONDS) return parsed
  return SEEDANCE_26_DURATION_DEFAULT_SECONDS
}

const DurationPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) return SEEDANCE_26_DEFAULT_DURATION
  if (isSeedance26AutoDuration(val)) return SEEDANCE_26_DURATION_AUTO
  if (Seedance26NumericDurations.includes(String(val))) return String(val)
  return resolveSeedance26FalDuration(val)
}, Seedance26DurationSchema.default(SEEDANCE_26_DEFAULT_DURATION))

const ResolutionPreprocess = z.preprocess((val) => {
  if (typeof val === 'string' && Seedance26Resolutions.includes(val as Seedance26Resolution)) return val
  return SEEDANCE_26_DEFAULT_RESOLUTION
}, Seedance26ResolutionSchema.default(SEEDANCE_26_DEFAULT_RESOLUTION))

const AspectPreprocess = z.preprocess((val) => {
  if (
    typeof val === 'string' &&
    Seedance26AspectRatios.includes(val as (typeof Seedance26AspectRatios)[number])
  ) {
    return val
  }
  return SEEDANCE_26_DEFAULT_ASPECT_RATIO
}, Seedance26AspectRatioSchema.default(SEEDANCE_26_DEFAULT_ASPECT_RATIO))

const promptSchema = z
  .string()
  .min(1)
  .max(SEEDANCE_26_PROMPT_MAX_LENGTH)
  .refine((value) => /\S/.test(value))

export const Seedance26GenerationInputSchema = z
  .object({
    prompt: promptSchema,
    referenceImageAssetIds: z.array(z.string().uuid()).max(SEEDANCE_26_REF_IMAGES_MAX).optional(),
    referenceVideoAssetIds: z.array(z.string().uuid()).max(SEEDANCE_26_REF_VIDEOS_MAX).optional(),
    referenceAudioAssetIds: z.array(z.string().uuid()).max(SEEDANCE_26_REF_AUDIOS_MAX).optional(),
    firstFrameAssetId: z.string().uuid().optional(),
    lastFrameAssetId: z.string().uuid().optional(),
    resolution: ResolutionPreprocess,
    duration: DurationPreprocess,
    aspectRatio: AspectPreprocess,
    referenceVideoTotalDurationSeconds: z.number().nonnegative().optional(),
  })
  .superRefine((data, ctx) => {
    const hasFrame = Boolean(data.firstFrameAssetId || data.lastFrameAssetId)
    const imageCount = data.referenceImageAssetIds?.length ?? 0
    const videoCount = data.referenceVideoAssetIds?.length ?? 0
    const audioCount = data.referenceAudioAssetIds?.length ?? 0
    const hasRefs = imageCount + videoCount + audioCount > 0
    if (hasFrame && hasRefs) {
      ctx.addIssue({
        code: 'custom',
        path: ['firstFrameAssetId'],
        message: 'Frames and references cannot be combined',
      })
    }
    if (data.lastFrameAssetId && !data.firstFrameAssetId) {
      ctx.addIssue({
        code: 'custom',
        path: ['lastFrameAssetId'],
        message: 'An end frame requires a start frame',
      })
    }
    if (imageCount + videoCount + audioCount > SEEDANCE_26_REF_TOTAL_MAX) {
      ctx.addIssue({
        code: 'custom',
        path: ['referenceImageAssetIds'],
        message: 'Reference files exceed the combined limit',
      })
    }
  })
export type Seedance26GenerationInput = z.infer<typeof Seedance26GenerationInputSchema>

export type Seedance26Mode = 'text-to-video' | 'image-to-video' | 'reference-to-video'

export function seedance26Mode(input: {
  firstFrameAssetId?: string
  lastFrameAssetId?: string
  referenceImageAssetIds?: string[]
  referenceVideoAssetIds?: string[]
  referenceAudioAssetIds?: string[]
}): Seedance26Mode {
  const hasRefs =
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0 ||
    (input.referenceAudioAssetIds?.length ?? 0) > 0
  if (hasRefs) return 'reference-to-video'
  if (input.firstFrameAssetId || input.lastFrameAssetId) return 'image-to-video'
  return 'text-to-video'
}

export function seedance26ResolutionOf(input: { resolution?: string }): Seedance26Resolution {
  return Seedance26Resolutions.includes(input.resolution as Seedance26Resolution)
    ? (input.resolution as Seedance26Resolution)
    : SEEDANCE_26_DEFAULT_RESOLUTION
}

function knownSeconds(value: number | undefined): number {
  if (value == null || !Number.isFinite(value) || value <= 0) return 0
  return value
}

/** Output seconds at the no-video token rate, or output plus reference-video seconds at the video rate. */
export function seedance26CostInDollars(input: {
  duration?: string
  resolution?: string
  referenceVideoAssetIds?: string[]
  referenceVideoTotalDurationSeconds?: number
}): number {
  const resolution = seedance26ResolutionOf(input)
  const outputSeconds = getSeedance26BillableDurationSeconds(input.duration)
  const hasVideoRefs = (input.referenceVideoAssetIds?.length ?? 0) > 0
  if (!hasVideoRefs) return outputSeconds * seedance26UsdPerSecond(resolution, false)
  const billedSeconds = outputSeconds + knownSeconds(input.referenceVideoTotalDurationSeconds)
  return billedSeconds * seedance26UsdPerSecond(resolution, true)
}

const RESOLUTION_PARAM: ParamDefinition = {
  type: 'select',
  key: 'resolution',
  label: 'paramLabel.resolution',
  options: Seedance26Resolutions,
  defaultOption: SEEDANCE_26_DEFAULT_RESOLUTION,
}

const DURATION_PARAM: ParamDefinition = {
  type: 'select',
  key: 'duration',
  label: 'paramLabel.duration',
  options: Seedance26Durations,
  defaultOption: SEEDANCE_26_DEFAULT_DURATION,
  searchable: true,
}

const ASPECT_PARAM: ParamDefinition = {
  type: 'select',
  key: 'aspectRatio',
  label: 'paramLabel.aspectRatio',
  options: Seedance26AspectRatios,
  defaultOption: SEEDANCE_26_DEFAULT_ASPECT_RATIO,
}

const SHARED_PARAMS: ParamDefinition[] = [RESOLUTION_PARAM, DURATION_PARAM]
const TEXT_PARAMS: ParamDefinition[] = [ASPECT_PARAM, ...SHARED_PARAMS]

const DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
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
    visibleWhen: { noneConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'] },
    connectBlockedWhenConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'],
  },
  {
    handleId: 'lastFrame',
    visibleWhen: {
      allConnected: ['firstFrame'],
      noneConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'],
    },
    connectBlockedWhenConnected: ['referenceImages', 'referenceVideos', 'referenceAudios'],
  },
]

export function getSeedance26ModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.seedance26.durationRange',
      labelParams: {
        minSeconds: SEEDANCE_26_DURATION_MIN_SECONDS,
        maxSeconds: SEEDANCE_26_DURATION_MAX_SECONDS,
        autoSeconds: SEEDANCE_26_DURATION_DEFAULT_SECONDS,
      },
    },
    {
      labelKey: 'modelLimitation.seedance26.promptMaxLength',
      labelParams: { maxLength: SEEDANCE_26_PROMPT_MAX_LENGTH },
    },
    {
      labelKey: 'modelLimitation.seedance26.references',
      labelParams: {
        maxImages: SEEDANCE_26_REF_IMAGES_MAX,
        maxVideos: SEEDANCE_26_REF_VIDEOS_MAX,
        maxAudios: SEEDANCE_26_REF_AUDIOS_MAX,
        totalMax: SEEDANCE_26_REF_TOTAL_MAX,
        minSeconds: SEEDANCE_26_REF_CLIP_MIN_SECONDS,
        maxSeconds: SEEDANCE_26_REF_CLIP_MAX_SECONDS,
        totalMaxSeconds: SEEDANCE_26_REF_TOTAL_MAX_SECONDS,
        imageMaxMb: SEEDANCE_26_REF_IMAGE_MAX_FILE_BYTES / (1024 * 1024),
        videoMaxMb: SEEDANCE_26_REF_VIDEO_MAX_FILE_BYTES / (1024 * 1024),
        audioMaxMb: SEEDANCE_26_REF_AUDIO_MAX_FILE_BYTES / (1024 * 1024),
        minSide: SEEDANCE_26_REF_VIDEO_MIN_SIDE_PX,
        maxSide: SEEDANCE_26_REF_VIDEO_MAX_SIDE_PX,
        minFps: SEEDANCE_26_REF_VIDEO_MIN_FPS,
        maxFps: SEEDANCE_26_REF_VIDEO_MAX_FPS,
      },
    },
    { labelKey: 'modelLimitation.seedance26.framesVsReferences' },
    { labelKey: 'modelLimitation.seedance26.videoInputBilledWithOutput' },
  ]
}

export const SEEDANCE_26_FEATURE: GenerationFeatureConfig<
  typeof Seedance26GenerationInputSchema,
  'seedance-2-6'
> = {
  featureId: 'seedance-2-6',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'seedance-2-6',
  displayName: 'Seedance 2.6',
  description: 'nodeDesc.seedance26',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo.seedance26',
      referenceImages: 'handleDesc.referenceImages.seedance26',
      referenceVideos: 'handleDesc.referenceVideos.seedance26',
      referenceAudios: 'handleDesc.referenceAudios.seedance26',
      firstFrame: 'handleDesc.firstFrame.seedance26',
      lastFrame: 'handleDesc.lastFrame.seedance26',
    },
    output: 'handleDesc.outputVideo.seedance26',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: TEXT_PARAMS,
  getParamDefinitions(context) {
    const input = context.input as Seedance26GenerationInput | undefined
    const mode = seedance26Mode({
      firstFrameAssetId: input?.firstFrameAssetId ?? (context.firstFrameHandleConnected ? 'connected' : undefined),
      lastFrameAssetId: input?.lastFrameAssetId,
      referenceImageAssetIds:
        input?.referenceImageAssetIds ??
        (context.referenceImagesHandleConnected || context.hasReferenceImages ? ['connected'] : undefined),
      referenceVideoAssetIds: input?.referenceVideoAssetIds,
      referenceAudioAssetIds: input?.referenceAudioAssetIds,
    })
    if (mode === 'image-to-video') return SHARED_PARAMS
    return TEXT_PARAMS
  },
  falModels: {
    textToImage: SEEDANCE_26_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: SEEDANCE_26_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: Seedance26GenerationInputSchema,
  providerPayloadAdapter: 'seedance-2-6',
  inputRestrictions: {
    prompt: { maxLength: SEEDANCE_26_PROMPT_MAX_LENGTH },
    referenceImages: SEEDANCE_26_IMAGE_INPUT_RESTRICTIONS,
    firstFrame: SEEDANCE_26_IMAGE_INPUT_RESTRICTIONS,
    lastFrame: SEEDANCE_26_IMAGE_INPUT_RESTRICTIONS,
  },
  getModelLimitationItems: getSeedance26ModelLimitationItems,
  getFalModelId(input) {
    const mode = seedance26Mode(input)
    if (mode === 'reference-to-video') return SEEDANCE_26_FAL_MODEL_REFERENCE_TO_VIDEO
    if (mode === 'image-to-video') return SEEDANCE_26_FAL_MODEL_IMAGE_TO_VIDEO
    return SEEDANCE_26_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const mode = seedance26Mode(input)
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      resolution: seedance26ResolutionOf(input),
      duration: resolveSeedance26FalDuration(input.duration),
      generate_audio: true,
    }
    if (mode === 'image-to-video') {
      return {
        ...base,
        aspect_ratio: 'auto',
        ...(input.firstFrameAssetId ? { firstFrameAssetId: input.firstFrameAssetId } : {}),
        ...(input.lastFrameAssetId ? { lastFrameAssetId: input.lastFrameAssetId } : {}),
      }
    }
    const withAspect = {
      ...base,
      aspect_ratio: input.aspectRatio ?? SEEDANCE_26_DEFAULT_ASPECT_RATIO,
    }
    if (mode === 'reference-to-video') {
      return {
        ...withAspect,
        ...(input.referenceImageAssetIds?.length ? { referenceImageAssetIds: input.referenceImageAssetIds } : {}),
        ...(input.referenceVideoAssetIds?.length ? { referenceVideoAssetIds: input.referenceVideoAssetIds } : {}),
        ...(input.referenceAudioAssetIds?.length ? { referenceAudioAssetIds: input.referenceAudioAssetIds } : {}),
      }
    }
    return withAspect
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return seedance26CostInDollars(input)
  },
  getPriceScenarios(): PriceScenario[] {
    const scenarios: PriceScenario[] = []
    for (const resolution of Seedance26Resolutions) {
      scenarios.push({
        labelKey: 'priceBreakdown.seedance26.perSecond',
        labelParams: { resolution },
        price: seedance26UsdPerSecond(resolution, false),
        priceIsPerSecondUsd: true,
      })
    }
    for (const resolution of Seedance26Resolutions) {
      scenarios.push({
        labelKey: 'priceBreakdown.seedance26.withVideoPerSecond',
        labelParams: { resolution },
        price: seedance26UsdPerSecond(resolution, true),
        priceIsPerSecondUsd: true,
      })
    }
    scenarios.push({
      labelKey: 'priceBreakdown.seedance26.autoBilledAsDefault',
      labelParams: { seconds: SEEDANCE_26_DURATION_DEFAULT_SECONDS },
      price: 0,
      omitCreditsSuffix: true,
    })
    return scenarios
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
    ],
  },
}
