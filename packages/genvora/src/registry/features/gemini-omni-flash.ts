import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ModelLimitationItem,
  ParamDefinition,
  PriceScenario,
} from '../types.js'

/** Fal Gemini Omni Flash 1.1 endpoints. */
export const GEMINI_OMNI_FLASH_FAL_TEXT_TO_VIDEO =
  'google/gemini-omni-flash/v1.1/text-to-video'
export const GEMINI_OMNI_FLASH_FAL_IMAGE_TO_VIDEO =
  'google/gemini-omni-flash/v1.1/image-to-video'
export const GEMINI_OMNI_FLASH_FAL_REFERENCE_TO_VIDEO =
  'google/gemini-omni-flash/v1.1/reference-to-video'
export const GEMINI_OMNI_FLASH_FAL_EDIT = 'google/gemini-omni-flash/v1.1/edit'

/** Canonical model id for this feature (text-to-video Fal endpoint). */
export const GEMINI_OMNI_FLASH_MODEL_ID = GEMINI_OMNI_FLASH_FAL_TEXT_TO_VIDEO

/** Fal reference-to-video: max 10 images. */
export const GEMINI_OMNI_FLASH_REF_IMAGES_MAX = 10
/** Fal reference-to-video: max 3 videos, each at most 3 seconds. */
export const GEMINI_OMNI_FLASH_REF_VIDEOS_MAX = 3
export const GEMINI_OMNI_FLASH_REF_VIDEO_MAX_DURATION_SECONDS = 3

/** Fal OpenAPI prompt maxLength. */
export const GEMINI_OMNI_FLASH_MAX_PROMPT_LENGTH = 20_000

export const GEMINI_OMNI_FLASH_DEFAULT_ASPECT_RATIO = '16:9' as const
export const GEMINI_OMNI_FLASH_DEFAULT_DURATION = '10s' as const
export const GEMINI_OMNI_FLASH_DEFAULT_RESOLUTION = '1080p' as const

/** Fal 720p list rate; kept as the default-resolution alias. */
export const GEMINI_OMNI_FLASH_USD_PER_OUTPUT_SECOND = 0.1

export const GeminiOmniFlashAspectRatios = ['16:9', '9:16'] as const
export const GeminiOmniFlashAspectRatioSchema = z.enum(
  GeminiOmniFlashAspectRatios,
)
export type GeminiOmniFlashAspectRatio = z.infer<
  typeof GeminiOmniFlashAspectRatioSchema
>

export const GeminiOmniFlashResolutions = [
  '360p',
  '720p',
  '1080p',
  '4k',
] as const
export const GeminiOmniFlashResolutionSchema = z.enum(
  GeminiOmniFlashResolutions,
)
export type GeminiOmniFlashResolution = z.infer<
  typeof GeminiOmniFlashResolutionSchema
>

export const GeminiOmniFlashDurations = ['3s', '5s', '6s', '8s', '10s'] as const
export const GeminiOmniFlashDurationSchema = z.enum(GeminiOmniFlashDurations)
export type GeminiOmniFlashDuration = z.infer<
  typeof GeminiOmniFlashDurationSchema
>

export const GEMINI_OMNI_FLASH_USD_PER_SECOND_BY_RESOLUTION: Record<
  GeminiOmniFlashResolution,
  number
> = {
  '360p': 0.03,
  '720p': 0.1,
  '1080p': 0.15,
  '4k': 0.3,
}

export const GeminiOmniFlashDurationPreprocess = z.preprocess((val) => {
  if (typeof val !== 'string') return val
  if (
    GeminiOmniFlashDurations.includes(
      val as (typeof GeminiOmniFlashDurations)[number],
    )
  ) {
    return val
  }
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  const n = Number.parseInt(normalized, 10)
  if (n <= 3) return '3s'
  if (n <= 5) return '5s'
  if (n <= 6) return '6s'
  if (n <= 8) return '8s'
  return '10s'
}, GeminiOmniFlashDurationSchema.default(GEMINI_OMNI_FLASH_DEFAULT_DURATION))

export const GeminiOmniFlashResolutionPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return GEMINI_OMNI_FLASH_DEFAULT_RESOLUTION
  }
  if (
    typeof val === 'string' &&
    GeminiOmniFlashResolutions.includes(val as GeminiOmniFlashResolution)
  ) {
    return val
  }
  return GEMINI_OMNI_FLASH_DEFAULT_RESOLUTION
}, GeminiOmniFlashResolutionSchema.default(GEMINI_OMNI_FLASH_DEFAULT_RESOLUTION))

const GeminiOmniFlashAspectRatioPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null) {
    return GEMINI_OMNI_FLASH_DEFAULT_ASPECT_RATIO
  }
  if (
    typeof val === 'string' &&
    GeminiOmniFlashAspectRatios.includes(val as GeminiOmniFlashAspectRatio)
  ) {
    return val
  }
  return GEMINI_OMNI_FLASH_DEFAULT_ASPECT_RATIO
}, GeminiOmniFlashAspectRatioSchema.default(GEMINI_OMNI_FLASH_DEFAULT_ASPECT_RATIO))

export const GeminiOmniFlashParamsSchema = z.object({
  aspectRatio: GeminiOmniFlashAspectRatioPreprocess,
  targetDuration: GeminiOmniFlashDurationPreprocess,
  resolution: GeminiOmniFlashResolutionPreprocess,
})

export const GeminiOmniFlashGenerationInputSchema = z.object({
  prompt: z.string().trim().min(1).max(GEMINI_OMNI_FLASH_MAX_PROMPT_LENGTH),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(GEMINI_OMNI_FLASH_REF_IMAGES_MAX)
    .optional(),
  referenceVideoAssetIds: z
    .array(z.string().uuid())
    .max(GEMINI_OMNI_FLASH_REF_VIDEOS_MAX)
    .optional(),
  firstFrameAssetId: z.string().uuid().optional(),
  lastFrameAssetId: z.string().uuid().optional(),
  aspectRatio: GeminiOmniFlashAspectRatioPreprocess,
  targetDuration: GeminiOmniFlashDurationPreprocess,
  resolution: GeminiOmniFlashResolutionPreprocess,
})
export type GeminiOmniFlashGenerationInput = z.infer<
  typeof GeminiOmniFlashGenerationInputSchema
>

export type GeminiOmniFlashTask =
  | 'text_to_video'
  | 'image_to_video'
  | 'reference_to_video'

export function getGeminiOmniFlashDurationSeconds(
  duration: string | undefined,
): number {
  const normalized = duration ?? GEMINI_OMNI_FLASH_DEFAULT_DURATION
  const seconds = Number.parseInt(normalized.replace(/s$/, ''), 10)
  return Number.isFinite(seconds) ? Math.min(10, Math.max(3, seconds)) : 10
}

export function resolveGeminiOmniFlashResolution(
  resolution: string | undefined,
): GeminiOmniFlashResolution {
  if (
    resolution &&
    GeminiOmniFlashResolutions.includes(resolution as GeminiOmniFlashResolution)
  ) {
    return resolution as GeminiOmniFlashResolution
  }
  return GEMINI_OMNI_FLASH_DEFAULT_RESOLUTION
}

export function getGeminiOmniFlashUsdPerSecond(
  resolution: string | undefined,
): number {
  return GEMINI_OMNI_FLASH_USD_PER_SECOND_BY_RESOLUTION[
    resolveGeminiOmniFlashResolution(resolution)
  ]
}

export function inferGeminiOmniFlashTask(
  input: Pick<
    GeminiOmniFlashGenerationInput,
    'firstFrameAssetId' | 'referenceImageAssetIds' | 'referenceVideoAssetIds'
  >,
): GeminiOmniFlashTask {
  if (input.firstFrameAssetId) return 'image_to_video'
  if (
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0
  ) {
    return 'reference_to_video'
  }
  return 'text_to_video'
}

export function getGeminiOmniFlashFalModelId(
  input: Pick<
    GeminiOmniFlashGenerationInput,
    'firstFrameAssetId' | 'referenceImageAssetIds' | 'referenceVideoAssetIds'
  >,
): string {
  const task = inferGeminiOmniFlashTask(input)
  if (task === 'image_to_video') {
    return GEMINI_OMNI_FLASH_FAL_IMAGE_TO_VIDEO
  }
  if (task === 'reference_to_video') {
    return GEMINI_OMNI_FLASH_FAL_REFERENCE_TO_VIDEO
  }
  return GEMINI_OMNI_FLASH_FAL_TEXT_TO_VIDEO
}

export function getGeminiOmniFlashCostInDollars(
  duration: string | undefined,
  resolution?: string,
): number {
  const seconds = getGeminiOmniFlashDurationSeconds(duration)
  return seconds * getGeminiOmniFlashUsdPerSecond(resolution)
}

export function getGeminiOmniFlashCostInCredits(
  duration: string | undefined,
  resolution?: string,
): number {
  return creditsFromUsd(getGeminiOmniFlashCostInDollars(duration, resolution))
}

export function getGeminiOmniFlashModelLimitationItems(): ModelLimitationItem[] {
  return [
    { labelKey: 'modelLimitation.geminiOmniFlash.resolutions' },
    {
      labelKey: 'modelLimitation.geminiOmniFlash.refVideosMaxDuration',
      labelParams: {
        maxSeconds: GEMINI_OMNI_FLASH_REF_VIDEO_MAX_DURATION_SECONDS,
        maxVideos: GEMINI_OMNI_FLASH_REF_VIDEOS_MAX,
      },
    },
    { labelKey: 'modelLimitation.geminiOmniFlash.lastFrameI2V' },
    { labelKey: 'modelLimitation.geminiOmniFlash.synthId' },
  ]
}

const GEMINI_OMNI_FLASH_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: GeminiOmniFlashResolutions,
    defaultOption: GEMINI_OMNI_FLASH_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: GeminiOmniFlashAspectRatios,
  },
  {
    type: 'select',
    key: 'targetDuration',
    label: 'paramLabel.duration',
    options: GeminiOmniFlashDurations,
  },
]

const GEMINI_OMNI_FLASH_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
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
    handleId: 'firstFrame',
    visibleWhen: {
      noneConnected: ['referenceImages', 'referenceVideos'],
    },
    connectBlockedWhenConnected: ['referenceImages', 'referenceVideos'],
  },
  {
    handleId: 'lastFrame',
    visibleWhen: {
      allConnected: ['firstFrame'],
      noneConnected: ['referenceImages', 'referenceVideos'],
    },
    connectBlockedWhenConnected: ['referenceImages', 'referenceVideos'],
  },
]

export const GEMINI_OMNI_FLASH_FEATURE: GenerationFeatureConfig<
  typeof GeminiOmniFlashGenerationInputSchema,
  'gemini-omni-flash'
> = {
  featureId: 'gemini-omni-flash',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'gemini-omni-flash',
  displayName: 'Gemini Omni Flash',
  description: 'nodeDesc.geminiOmniFlash',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.geminiOmniFlash',
      referenceVideos: 'handleDesc.referenceVideos.geminiOmniFlash',
      firstFrame: 'handleDesc.firstFrame.geminiOmniFlash',
      lastFrame: 'handleDesc.lastFrame.geminiOmniFlash',
    },
    output: 'handleDesc.outputVideo.geminiOmniFlash',
  },
  dynamicInputRules: GEMINI_OMNI_FLASH_DYNAMIC_INPUT_RULES,
  paramDefinitions: GEMINI_OMNI_FLASH_PARAMS,
  falModels: {
    textToImage: GEMINI_OMNI_FLASH_FAL_TEXT_TO_VIDEO,
    imageToImage: GEMINI_OMNI_FLASH_FAL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: GeminiOmniFlashGenerationInputSchema,
  providerPayloadAdapter: 'gemini-omni-flash',
  inputRestrictions: {
    prompt: { minLength: 1, maxLength: GEMINI_OMNI_FLASH_MAX_PROMPT_LENGTH },
    referenceImages: {},
    firstFrame: {},
    lastFrame: {},
  },
  getFalModelId(input) {
    return getGeminiOmniFlashFalModelId(input)
  },
  buildFalPayload(input) {
    const resolution = resolveGeminiOmniFlashResolution(input.resolution)
    const duration = getGeminiOmniFlashDurationSeconds(input.targetDuration)
    const aspectRatio =
      input.aspectRatio ?? GEMINI_OMNI_FLASH_DEFAULT_ASPECT_RATIO
    const task = inferGeminiOmniFlashTask(input)

    const base: Record<string, unknown> = {
      prompt: input.prompt,
      resolution,
    }

    if (task === 'image_to_video') {
      return {
        ...base,
        aspect_ratio: aspectRatio,
        duration,
        firstFrameAssetId: input.firstFrameAssetId,
        ...(input.lastFrameAssetId
          ? { lastFrameAssetId: input.lastFrameAssetId }
          : {}),
      }
    }

    if (task === 'reference_to_video') {
      return {
        ...base,
        aspect_ratio: aspectRatio,
        duration,
        ...(input.referenceImageAssetIds?.length
          ? { referenceImageAssetIds: input.referenceImageAssetIds }
          : {}),
        ...(input.referenceVideoAssetIds?.length
          ? { referenceVideoAssetIds: input.referenceVideoAssetIds }
          : {}),
      }
    }

    return {
      ...base,
      aspect_ratio: aspectRatio,
      duration,
    }
  },
  costInCredits(input) {
    return getGeminiOmniFlashCostInCredits(
      input.targetDuration,
      input.resolution,
    )
  },
  costInDollars(input) {
    return getGeminiOmniFlashCostInDollars(
      input.targetDuration,
      input.resolution,
    )
  },
  getPriceScenarios() {
    const scenarios: PriceScenario[] = GeminiOmniFlashResolutions.map(
      (resolution) => ({
        labelKey: `priceBreakdown.geminiOmniFlash.${resolution}`,
        price: getGeminiOmniFlashUsdPerSecond(resolution),
        priceIsPerSecondUsd: true,
      }),
    )
    return scenarios
  },
  getModelLimitationItems: getGeminiOmniFlashModelLimitationItems,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'referenceImageAssetIds',
      'referenceVideoAssetIds',
      'firstFrameAssetId',
      'lastFrameAssetId',
      'aspectRatio',
      'targetDuration',
      'resolution',
    ],
  },
}
