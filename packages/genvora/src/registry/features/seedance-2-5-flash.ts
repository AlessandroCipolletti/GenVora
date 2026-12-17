import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  GenerationFeatureConfig,
  ParamDefinition,
  PriceScenario,
} from '../types.js'
import {
  SEEDANCE_25_DEFAULT_ASPECT_RATIO,
  SEEDANCE_25_DEFAULT_DURATION,
  SEEDANCE_25_DURATION_AUTO,
  SEEDANCE_25_DYNAMIC_INPUT_RULES,
  SEEDANCE_PROMPT_MAX,
  Seedance25AspectRatioPreprocess,
  Seedance25AspectRatios,
  Seedance25DurationParamOptions,
  Seedance25DurationPreprocess,
  getSeedance25BillableDurationSeconds,
  resolveSeedance25FalDuration,
} from './seedance-2-5.js'

/** Fal reference-to-video limits for the Flash tier (OpenAPI). */
export const SEEDANCE_25_FLASH_REF_IMAGES_MAX = 10
export const SEEDANCE_25_FLASH_REF_VIDEOS_MAX = 5
export const SEEDANCE_25_FLASH_REF_AUDIOS_MAX = 5
/** Fal documents no combined cap for Flash; it is the sum of the per-type caps. */
export const SEEDANCE_25_FLASH_REF_TOTAL_MAX =
  SEEDANCE_25_FLASH_REF_IMAGES_MAX +
  SEEDANCE_25_FLASH_REF_VIDEOS_MAX +
  SEEDANCE_25_FLASH_REF_AUDIOS_MAX

export const SEEDANCE_25_FLASH_DEFAULT_RESOLUTION = '720p' as const

const SEEDANCE_25_FLASH_FAL_MODEL_TEXT_TO_VIDEO =
  'bytedance/seedance-2.5/flash/text-to-video'
const SEEDANCE_25_FLASH_FAL_MODEL_IMAGE_TO_VIDEO =
  'bytedance/seedance-2.5/flash/image-to-video'
const SEEDANCE_25_FLASH_FAL_MODEL_REFERENCE_TO_VIDEO =
  'bytedance/seedance-2.5/flash/reference-to-video'

/** Flash renders at 480p or 720p only (no 1080p). */
const Seedance25FlashResolutions = ['480p', '720p'] as const
const Seedance25FlashResolutionSchema = z.enum(Seedance25FlashResolutions)
type Seedance25FlashResolution = z.infer<typeof Seedance25FlashResolutionSchema>

const Seedance25FlashResolutionPreprocess = z.preprocess(
  (val) =>
    typeof val === 'string' &&
    Seedance25FlashResolutions.includes(val as Seedance25FlashResolution)
      ? val
      : SEEDANCE_25_FLASH_DEFAULT_RESOLUTION,
  Seedance25FlashResolutionSchema.default(SEEDANCE_25_FLASH_DEFAULT_RESOLUTION),
)

export const Seedance25FlashParamsSchema = z.object({
  resolution: Seedance25FlashResolutionPreprocess,
  duration: Seedance25DurationPreprocess,
  aspectRatio: Seedance25AspectRatioPreprocess,
})

export const Seedance25FlashGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(SEEDANCE_PROMPT_MAX),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(SEEDANCE_25_FLASH_REF_IMAGES_MAX)
    .optional(),
  referenceVideoAssetIds: z
    .array(z.string().uuid())
    .max(SEEDANCE_25_FLASH_REF_VIDEOS_MAX)
    .optional(),
  referenceAudioAssetIds: z
    .array(z.string().uuid())
    .max(SEEDANCE_25_FLASH_REF_AUDIOS_MAX)
    .optional(),
  firstFrameAssetId: z.string().uuid().optional(),
  lastFrameAssetId: z.string().uuid().optional(),
  resolution: Seedance25FlashResolutionPreprocess,
  duration: Seedance25DurationPreprocess,
  aspectRatio: Seedance25AspectRatioPreprocess,
})
type Seedance25FlashGenerationInput = z.infer<
  typeof Seedance25FlashGenerationInputSchema
>

const PARAM_DEFINITIONS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Seedance25FlashResolutions,
    defaultOption: SEEDANCE_25_FLASH_DEFAULT_RESOLUTION,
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

/**
 * Fal list pricing at 16:9: $0.014 per 1,000 tokens → $0.3024/s at 720p and $0.1345/s at 480p.
 * With reference videos the per-second rate is multiplied by 0.614 (≈ $0.1857/s at 720p).
 */
const USD_PER_SEC_720 = 0.3024
const USD_PER_SEC_480 = 0.1345
const REF_VIDEO_RATE_MULTIPLIER = 0.614

function hasAnyReferenceInput(input: Seedance25FlashGenerationInput): boolean {
  return (
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0 ||
    (input.referenceAudioAssetIds?.length ?? 0) > 0
  )
}

function usdPerSecond(input: Seedance25FlashGenerationInput): number {
  const base =
    (input.resolution ?? SEEDANCE_25_FLASH_DEFAULT_RESOLUTION) === '480p'
      ? USD_PER_SEC_480
      : USD_PER_SEC_720
  return (input.referenceVideoAssetIds?.length ?? 0) > 0
    ? base * REF_VIDEO_RATE_MULTIPLIER
    : base
}

/** `duration: "auto"` is billed as the default duration (same rule as Seedance 2.5). */
function seedance25FlashCostInDollars(
  input: Seedance25FlashGenerationInput,
): number {
  return (
    getSeedance25BillableDurationSeconds(input.duration) * usdPerSecond(input)
  )
}

export const SEEDANCE_25_FLASH_FEATURE: GenerationFeatureConfig<
  typeof Seedance25FlashGenerationInputSchema,
  'seedance-2-5-flash'
> = {
  featureId: 'seedance-2-5-flash',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'seedance-2-5-flash',
  displayName: 'Seedance 2.5 Flash',
  description: 'nodeDesc.seedance25Flash',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.seedance25Flash',
      referenceVideos: 'handleDesc.referenceVideos.seedance25Flash',
      referenceAudios: 'handleDesc.referenceAudios.seedance25Flash',
      firstFrame: 'handleDesc.firstFrame.seedance25',
      lastFrame: 'handleDesc.lastFrame.seedance25',
    },
    output: 'handleDesc.outputVideo.seedance25',
  },
  dynamicInputRules: SEEDANCE_25_DYNAMIC_INPUT_RULES,
  getParamDefinitions() {
    return PARAM_DEFINITIONS
  },
  falModels: {
    textToImage: SEEDANCE_25_FLASH_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: SEEDANCE_25_FLASH_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: Seedance25FlashGenerationInputSchema,
  providerPayloadAdapter: 'seedance-2-5',
  inputRestrictions: {
    prompt: { maxLength: SEEDANCE_PROMPT_MAX },
  },
  inferAspectRatioFromFirstFrame: {
    allowedRatios: Seedance25AspectRatios.filter((r) => r !== 'auto'),
  },
  /**
   * Text-to-video by default, image-to-video with a start (and optional end) frame,
   * reference-to-video when reference images, videos or audio are connected.
   */
  getFalModelId(input) {
    if (hasAnyReferenceInput(input)) {
      return SEEDANCE_25_FLASH_FAL_MODEL_REFERENCE_TO_VIDEO
    }
    if (input.firstFrameAssetId) {
      return SEEDANCE_25_FLASH_FAL_MODEL_IMAGE_TO_VIDEO
    }
    return SEEDANCE_25_FLASH_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      resolution: input.resolution ?? SEEDANCE_25_FLASH_DEFAULT_RESOLUTION,
      duration: resolveSeedance25FalDuration(input.duration),
      generate_audio: true,
    }
    const aspectRatio = input.aspectRatio ?? SEEDANCE_25_DEFAULT_ASPECT_RATIO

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

    // Image-to-video: Fal fixes aspect_ratio to "auto" (follows the start frame).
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

    return { ...base, aspect_ratio: aspectRatio }
  },
  costInCredits(input) {
    return creditsFromUsd(seedance25FlashCostInDollars(input))
  },
  costInDollars: seedance25FlashCostInDollars,
  /** Reuses the Seedance 2.5 price labels (same scenarios; Flash has no 1080p). */
  getPriceScenarios() {
    const sampleImageId = '00000000-0000-4000-8000-000000000001'
    const sampleVideoId = '00000000-0000-4000-8000-000000000002'
    const scenarios: PriceScenario[] = []
    const variants: Array<{
      resolution: Seedance25FlashResolution
      keySuffix: string
    }> = [
      { resolution: '480p', keySuffix: '480' },
      { resolution: '720p', keySuffix: '720' },
    ]
    const blocks: Array<{
      prefix: 'justPrompt' | 'withImages' | 'withVideo'
      extra: Partial<Seedance25FlashGenerationInput>
    }> = [
      { prefix: 'justPrompt', extra: {} },
      {
        prefix: 'withImages',
        extra: { referenceImageAssetIds: [sampleImageId] },
      },
      {
        prefix: 'withVideo',
        extra: { referenceVideoAssetIds: [sampleVideoId] },
      },
    ]
    const sample = (
      resolution: Seedance25FlashResolution,
      duration: string,
      extra: Partial<Seedance25FlashGenerationInput>,
    ): Seedance25FlashGenerationInput => ({
      prompt: 'x',
      resolution,
      duration: duration as Seedance25FlashGenerationInput['duration'],
      aspectRatio: SEEDANCE_25_DEFAULT_ASPECT_RATIO,
      ...extra,
    })

    for (const { prefix, extra } of blocks) {
      for (const { resolution, keySuffix } of variants) {
        scenarios.push({
          labelKey: `priceBreakdown.seedance25.${prefix}${keySuffix}`,
          price: usdPerSecond(
            sample(resolution, SEEDANCE_25_DEFAULT_DURATION, extra),
          ),
          priceIsPerSecondUsd: true,
        })
      }
    }
    for (const { prefix, extra } of blocks) {
      for (const { resolution, keySuffix } of variants) {
        scenarios.push({
          labelKey: `priceBreakdown.seedance25.${prefix}Auto${keySuffix}`,
          price: seedance25FlashCostInDollars(
            sample(resolution, SEEDANCE_25_DURATION_AUTO, extra),
          ),
        })
      }
    }
    return scenarios
  },
}
