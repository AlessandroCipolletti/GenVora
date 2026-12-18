import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ModelLimitationItem,
  ParamDefinition,
} from '../types.js'
import {
  PIXVERSE_V7_FAL_DURATION_DEFAULT_SECONDS,
  PIXVERSE_V7_FAL_DURATION_MAX_SECONDS,
  PIXVERSE_V7_FAL_DURATION_MIN_SECONDS,
  PIXVERSE_V7_FAL_PROMPT_MAX_LENGTH,
  PIXVERSE_V7_FAL_REF_AUDIOS_MAX,
  PIXVERSE_V7_FAL_REF_AUDIO_MAX_FILE_BYTES,
  PIXVERSE_V7_FAL_REF_CLIP_MAX_SECONDS,
  PIXVERSE_V7_FAL_REF_CLIP_MIN_SECONDS,
  PIXVERSE_V7_FAL_REF_IMAGES_MAX,
  PIXVERSE_V7_FAL_REF_TOTAL_MAX_SECONDS,
  PIXVERSE_V7_FAL_REF_VIDEOS_MAX,
  PIXVERSE_V7_FAL_REF_VIDEO_MAX_FILE_BYTES,
  PIXVERSE_V7_FAL_REF_VIDEO_MAX_SIDE_PX,
} from './pixverse-v7-fal-limits.js'
import { PIXVERSE_V7_USD_PER_SECOND } from './pixverse-v7-pricing.js'
import { pixverseV7BillableReferenceVideoSeconds } from './pixverse-v7-reference-media.js'

export const PIXVERSE_V7_PROMPT_MAX_LENGTH = PIXVERSE_V7_FAL_PROMPT_MAX_LENGTH
export const PIXVERSE_V7_DEFAULT_DURATION = String(PIXVERSE_V7_FAL_DURATION_DEFAULT_SECONDS) as '5'
export const PIXVERSE_V7_DEFAULT_ASPECT_RATIO = '9:16' as const
export const PIXVERSE_V7_DEFAULT_RESOLUTION = '720p' as const
export const PIXVERSE_V7_REF_IMAGES_MAX = PIXVERSE_V7_FAL_REF_IMAGES_MAX
export const PIXVERSE_V7_REF_VIDEOS_MAX = PIXVERSE_V7_FAL_REF_VIDEOS_MAX
export const PIXVERSE_V7_REF_AUDIOS_MAX = PIXVERSE_V7_FAL_REF_AUDIOS_MAX
export const PIXVERSE_V7_FAL_MODEL_TEXT_TO_VIDEO = 'pixverse/v7/text-to-video'
export const PIXVERSE_V7_FAL_MODEL_IMAGE_TO_VIDEO = 'pixverse/v7/image-to-video'
export const PIXVERSE_V7_FAL_MODEL_REFERENCE_TO_VIDEO = 'pixverse/v7/reference-to-video'

const durationLabels: string[] = []
for (
  let second = PIXVERSE_V7_FAL_DURATION_MIN_SECONDS;
  second <= PIXVERSE_V7_FAL_DURATION_MAX_SECONDS;
  second += 1
) {
  durationLabels.push(String(second))
}
export const PixverseV7Durations = durationLabels as [string, ...string[]]
export const PixverseV7DurationSchema = z.enum(PixverseV7Durations)

export const PixverseV7Resolutions = ['480p', '720p', '1080p', '2k'] as const
export const PixverseV7ResolutionSchema = z.enum(PixverseV7Resolutions)
export type PixverseV7Resolution = z.infer<typeof PixverseV7ResolutionSchema>

export const PixverseV7AspectRatios = ['16:9', '4:3', '3:2', '21:9', '1:1', '9:16', '3:4', '2:3'] as const
export const PixverseV7AspectRatiosWithAuto = ['auto', ...PixverseV7AspectRatios] as const
export const PixverseV7AspectRatioWithAutoSchema = z.enum(PixverseV7AspectRatiosWithAuto)

const DurationPreprocess = z.preprocess((val) => {
  if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  if (typeof val !== 'string') return val
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  return PixverseV7Durations.includes(normalized) ? normalized : PIXVERSE_V7_DEFAULT_DURATION
}, PixverseV7DurationSchema.default(PIXVERSE_V7_DEFAULT_DURATION))

const AspectPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) return PIXVERSE_V7_DEFAULT_ASPECT_RATIO
  if (
    typeof val === 'string' &&
    PixverseV7AspectRatiosWithAuto.includes(val as (typeof PixverseV7AspectRatiosWithAuto)[number])
  ) {
    return val
  }
  return PIXVERSE_V7_DEFAULT_ASPECT_RATIO
}, PixverseV7AspectRatioWithAutoSchema.default(PIXVERSE_V7_DEFAULT_ASPECT_RATIO))

const sharedParams = {
  resolution: PixverseV7ResolutionSchema.default(PIXVERSE_V7_DEFAULT_RESOLUTION),
  duration: DurationPreprocess,
  generateAudio: z.boolean().default(false),
  seed: z.preprocess((val) => {
    if (val === undefined || val === null || val === '') return undefined
    if (typeof val === 'number' && Number.isInteger(val)) return val
    if (typeof val === 'string' && /^-?\d+$/.test(val.trim())) return Number(val.trim())
    return val
  }, z.number().int().optional()),
}

export const PixverseV7ParamsSchema = z.object({
  aspectRatio: AspectPreprocess,
  ...sharedParams,
})

export const PixverseV7GenerationInputSchema = z
  .object({
    prompt: z.string().max(PIXVERSE_V7_PROMPT_MAX_LENGTH).optional(),
    referenceImageAssetIds: z.array(z.string().uuid()).max(PIXVERSE_V7_REF_IMAGES_MAX).optional(),
    referenceVideoAssetIds: z.array(z.string().uuid()).max(PIXVERSE_V7_REF_VIDEOS_MAX).optional(),
    referenceAudioAssetIds: z.array(z.string().uuid()).max(PIXVERSE_V7_REF_AUDIOS_MAX).optional(),
    firstFrameAssetId: z.string().uuid().optional(),
    aspectRatio: AspectPreprocess,
    referenceVideoTotalDurationSeconds: z.number().nonnegative().optional(),
    ...sharedParams,
  })
  .superRefine((data, ctx) => {
    const hasFrame = Boolean(data.firstFrameAssetId)
    const hasImageRefs = (data.referenceImageAssetIds?.length ?? 0) > 0
    const hasVideoRefs = (data.referenceVideoAssetIds?.length ?? 0) > 0
    const hasAudioRefs = (data.referenceAudioAssetIds?.length ?? 0) > 0
    if (hasFrame && (hasImageRefs || hasVideoRefs || hasAudioRefs)) {
      ctx.addIssue({
        code: 'custom',
        path: ['firstFrameAssetId'],
        message: 'A start image cannot be combined with references',
      })
    }
    const prompt = data.prompt?.trim() ?? ''
    if (!hasFrame && prompt.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['prompt'],
        message: 'Text and reference to video require a prompt',
      })
    }
    if (!hasFrame && !hasImageRefs && !hasVideoRefs && hasAudioRefs) {
      ctx.addIssue({
        code: 'custom',
        path: ['referenceAudioAssetIds'],
        message: 'Audio references need an image or video reference',
      })
    }
  })
export type PixverseV7GenerationInput = z.infer<typeof PixverseV7GenerationInputSchema>

type PixverseMode = 'text-to-video' | 'image-to-video' | 'reference-to-video'

export function pixverseV7Mode(input: {
  firstFrameAssetId?: string
  referenceImageAssetIds?: string[]
  referenceVideoAssetIds?: string[]
  referenceAudioAssetIds?: string[]
}): PixverseMode {
  const hasRefs =
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0 ||
    (input.referenceAudioAssetIds?.length ?? 0) > 0
  if (hasRefs) return 'reference-to-video'
  if (input.firstFrameAssetId) return 'image-to-video'
  return 'text-to-video'
}

function resolutionOf(input: { resolution?: string }): PixverseV7Resolution {
  return PixverseV7Resolutions.includes(input.resolution as PixverseV7Resolution)
    ? (input.resolution as PixverseV7Resolution)
    : PIXVERSE_V7_DEFAULT_RESOLUTION
}

function durationSeconds(input: { duration?: string }): number {
  const parsed = Number.parseInt(String(input.duration ?? PIXVERSE_V7_DEFAULT_DURATION), 10)
  if (parsed >= PIXVERSE_V7_FAL_DURATION_MIN_SECONDS && parsed <= PIXVERSE_V7_FAL_DURATION_MAX_SECONDS) {
    return parsed
  }
  return PIXVERSE_V7_FAL_DURATION_DEFAULT_SECONDS
}

const SHARED_PARAM_DEFINITIONS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: PixverseV7Resolutions,
    defaultOption: PIXVERSE_V7_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: PixverseV7Durations,
    defaultOption: PIXVERSE_V7_DEFAULT_DURATION,
    searchable: true,
  },
  {
    type: 'boolean',
    key: 'generateAudio',
    label: 'paramLabel.generateAudio',
    booleanPresentation: 'toggle-inline',
  },
  {
    type: 'string',
    key: 'seed',
    label: 'paramLabel.seed',
    optional: true,
  },
]

const TEXT_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: PixverseV7AspectRatios,
    defaultOption: PIXVERSE_V7_DEFAULT_ASPECT_RATIO,
  },
  ...SHARED_PARAM_DEFINITIONS,
]

const REFERENCE_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: PixverseV7AspectRatiosWithAuto,
    defaultOption: 'auto',
  },
  ...SHARED_PARAM_DEFINITIONS,
]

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

export function pixverseV7CostInDollars(input: {
  duration?: string
  resolution?: string
  referenceVideoAssetIds?: string[]
  referenceVideoTotalDurationSeconds?: number
}): number {
  const outputSeconds = durationSeconds(input)
  const hasVideoRefs = (input.referenceVideoAssetIds?.length ?? 0) > 0
  const referenceSeconds = hasVideoRefs
    ? pixverseV7BillableReferenceVideoSeconds(input.referenceVideoTotalDurationSeconds ?? 0)
    : 0
  return (outputSeconds + referenceSeconds) * PIXVERSE_V7_USD_PER_SECOND[resolutionOf(input)]
}

export function getPixverseV7ModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.pixverseV7.durationRange',
      labelParams: {
        minSeconds: PIXVERSE_V7_FAL_DURATION_MIN_SECONDS,
        maxSeconds: PIXVERSE_V7_FAL_DURATION_MAX_SECONDS,
      },
    },
    {
      labelKey: 'modelLimitation.pixverseV7.promptMaxLength',
      labelParams: { maxLength: PIXVERSE_V7_PROMPT_MAX_LENGTH },
    },
    {
      labelKey: 'modelLimitation.pixverseV7.references',
      labelParams: {
        maxImages: PIXVERSE_V7_REF_IMAGES_MAX,
        maxVideos: PIXVERSE_V7_REF_VIDEOS_MAX,
        maxAudios: PIXVERSE_V7_REF_AUDIOS_MAX,
        minSeconds: PIXVERSE_V7_FAL_REF_CLIP_MIN_SECONDS,
        maxSeconds: PIXVERSE_V7_FAL_REF_CLIP_MAX_SECONDS,
        totalMaxSeconds: PIXVERSE_V7_FAL_REF_TOTAL_MAX_SECONDS,
        videoMaxMb: PIXVERSE_V7_FAL_REF_VIDEO_MAX_FILE_BYTES / (1024 * 1024),
        videoMaxSide: PIXVERSE_V7_FAL_REF_VIDEO_MAX_SIDE_PX,
        audioMaxMb: PIXVERSE_V7_FAL_REF_AUDIO_MAX_FILE_BYTES / (1024 * 1024),
      },
    },
    { labelKey: 'modelLimitation.pixverseV7.referenceNames' },
    { labelKey: 'modelLimitation.pixverseV7.frameVsReferences' },
    { labelKey: 'modelLimitation.pixverseV7.audioIncluded' },
  ]
}

function aspectForPayload(mode: PixverseMode, aspectRatio: string | undefined): string | undefined {
  if (mode === 'image-to-video') return undefined
  const value = aspectRatio ?? PIXVERSE_V7_DEFAULT_ASPECT_RATIO
  if (mode === 'text-to-video' && value === 'auto') return PIXVERSE_V7_DEFAULT_ASPECT_RATIO
  return value
}

export const PIXVERSE_V7_FEATURE: GenerationFeatureConfig<
  typeof PixverseV7GenerationInputSchema,
  'pixverse-v7'
> = {
  featureId: 'pixverse-v7',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'pixverse-v7',
  displayName: 'PixVerse V7',
  description: 'nodeDesc.pixverseV7',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo.pixverseV7',
      referenceImages: 'handleDesc.referenceImages.pixverseV7',
      referenceVideos: 'handleDesc.referenceVideos.pixverseV7',
      referenceAudios: 'handleDesc.referenceAudios.pixverseV7',
      firstFrame: 'handleDesc.firstFrame.pixverseV7',
    },
    output: 'handleDesc.outputVideo.pixverseV7',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: TEXT_PARAMS,
  getParamDefinitions(context) {
    const input = context.input as PixverseV7GenerationInput | undefined
    const mode = pixverseV7Mode({
      firstFrameAssetId: input?.firstFrameAssetId ?? (context.firstFrameHandleConnected ? 'connected' : undefined),
      referenceImageAssetIds:
        input?.referenceImageAssetIds ??
        (context.referenceImagesHandleConnected || context.hasReferenceImages ? ['connected'] : undefined),
      referenceVideoAssetIds: input?.referenceVideoAssetIds,
      referenceAudioAssetIds: input?.referenceAudioAssetIds,
    })
    if (mode === 'image-to-video') return SHARED_PARAM_DEFINITIONS
    if (mode === 'reference-to-video') return REFERENCE_PARAMS
    return TEXT_PARAMS
  },
  falModels: {
    textToImage: PIXVERSE_V7_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: PIXVERSE_V7_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: PixverseV7GenerationInputSchema,
  providerPayloadAdapter: 'pixverse-v7',
  inputRestrictions: {
    prompt: { maxLength: PIXVERSE_V7_PROMPT_MAX_LENGTH },
  },
  getModelLimitationItems: getPixverseV7ModelLimitationItems,
  getFalModelId(input) {
    const mode = pixverseV7Mode(input)
    if (mode === 'reference-to-video') return PIXVERSE_V7_FAL_MODEL_REFERENCE_TO_VIDEO
    if (mode === 'image-to-video') return PIXVERSE_V7_FAL_MODEL_IMAGE_TO_VIDEO
    return PIXVERSE_V7_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const mode = pixverseV7Mode(input)
    const prompt = input.prompt?.trim() ? input.prompt : undefined
    const aspectRatio = aspectForPayload(mode, input.aspectRatio)
    const base: Record<string, unknown> = {
      ...(prompt ? { prompt } : {}),
      duration: durationSeconds(input),
      resolution: resolutionOf(input),
      generate_audio_switch: input.generateAudio === true,
      ...(aspectRatio ? { aspect_ratio: aspectRatio } : {}),
      ...(input.seed != null ? { seed: input.seed } : {}),
    }
    if (mode === 'image-to-video') {
      return { ...base, firstFrameAssetId: input.firstFrameAssetId }
    }
    if (mode === 'reference-to-video') {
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
    return base
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return pixverseV7CostInDollars(input)
  },
  getPriceScenarios() {
    return [
      ...PixverseV7Resolutions.map((resolution) => ({
        labelKey: 'priceBreakdown.pixverseV7.perSecond',
        labelParams: { resolution },
        price: PIXVERSE_V7_USD_PER_SECOND[resolution],
        priceIsPerSecondUsd: true,
      })),
      {
        labelKey: 'priceBreakdown.pixverseV7.referenceVideoSameRate',
        price: 0,
        omitCreditsSuffix: true,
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
      'aspectRatio',
      'duration',
      'resolution',
      'generateAudio',
      'seed',
    ],
  },
}
