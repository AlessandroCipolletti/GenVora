import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ParamDefinition } from '../types.js'

export const KLING_3_TURBO_DEFAULT_ASPECT_RATIO = '9:16' as const
export const KLING_3_TURBO_DEFAULT_DURATION = '5' as const
export const KLING_3_TURBO_PROMPT_MAX_LENGTH = 3072
export const KLING_3_TURBO_IMAGE_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024
export const KLING_3_TURBO_IMAGE_MIN_SIZE_PX = 300
export const KLING_3_TURBO_IMAGE_MIN_ASPECT_RATIO_WIDTH_OVER_HEIGHT = 0.4
export const KLING_3_TURBO_IMAGE_MAX_ASPECT_RATIO_WIDTH_OVER_HEIGHT = 2.5

export const Kling3TurboAspectRatios = ['9:16', '1:1', '16:9'] as const
export const Kling3TurboAspectRatioSchema = z.enum(Kling3TurboAspectRatios)
export type Kling3TurboAspectRatio = z.infer<
  typeof Kling3TurboAspectRatioSchema
>

export const Kling3TurboDurations = [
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
] as const
export const Kling3TurboDurationSchema = z.enum(Kling3TurboDurations)
export type Kling3TurboDuration = z.infer<typeof Kling3TurboDurationSchema>

export const Kling3TurboParamsSchema = z.object({
  aspectRatio: Kling3TurboAspectRatioSchema.default(
    KLING_3_TURBO_DEFAULT_ASPECT_RATIO,
  ),
  duration: Kling3TurboDurationSchema.default(KLING_3_TURBO_DEFAULT_DURATION),
  proMode: z.boolean().default(false),
})
export type Kling3TurboParams = z.infer<typeof Kling3TurboParamsSchema>

const Kling3TurboDurationPreprocess = z.preprocess((val) => {
  if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  if (typeof val !== 'string') return val
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  return Kling3TurboDurations.includes(
    normalized as (typeof Kling3TurboDurations)[number],
  )
    ? normalized
    : KLING_3_TURBO_DEFAULT_DURATION
}, Kling3TurboDurationSchema.default(KLING_3_TURBO_DEFAULT_DURATION))

export const Kling3TurboGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(KLING_3_TURBO_PROMPT_MAX_LENGTH),
  firstFrameAssetId: z.string().uuid().optional(),
  aspectRatio: Kling3TurboAspectRatioSchema.default(
    KLING_3_TURBO_DEFAULT_ASPECT_RATIO,
  ),
  duration: Kling3TurboDurationPreprocess,
  proMode: z.boolean().default(false),
})
export type Kling3TurboGenerationInput = z.infer<
  typeof Kling3TurboGenerationInputSchema
>

const TEXT_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Kling3TurboAspectRatios,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Kling3TurboDurations,
  },
  {
    type: 'boolean',
    key: 'proMode',
    label: 'paramLabel.proMode',
  },
]

const IMAGE_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatioAutomatic',
    options: ['auto'],
    disabled: true,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Kling3TurboDurations,
  },
  {
    type: 'boolean',
    key: 'proMode',
    label: 'paramLabel.proMode',
  },
]

const STANDARD_T2V = 'fal-ai/kling-video/v3/turbo/standard/text-to-video'
const STANDARD_I2V = 'fal-ai/kling-video/v3/turbo/standard/image-to-video'
const PRO_T2V = 'fal-ai/kling-video/v3/turbo/pro/text-to-video'
const PRO_I2V = 'fal-ai/kling-video/v3/turbo/pro/image-to-video'
const STANDARD_USD_PER_SECOND = 0.112
const PRO_USD_PER_SECOND = 0.14

export const KLING_3_TURBO_FEATURE: GenerationFeatureConfig<
  typeof Kling3TurboGenerationInputSchema,
  'kling-3-turbo'
> = {
  featureId: 'kling-3-turbo',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'kling-3-turbo',
  displayName: 'Kling 3.0 Turbo',
  description: 'nodeDesc.kling3Turbo',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      firstFrame: 'handleDesc.firstFrame.kling3Turbo',
    },
    output: 'handleDesc.outputVideo.kling3Turbo',
  },
  paramDefinitions: TEXT_TO_VIDEO_PARAMS,
  getParamDefinitions(context) {
    const hasFirstFrame = typeof context.input?.firstFrameAssetId === 'string'
    return hasFirstFrame ? IMAGE_TO_VIDEO_PARAMS : TEXT_TO_VIDEO_PARAMS
  },
  falModels: {
    textToImage: STANDARD_T2V,
    imageToImage: STANDARD_I2V,
  },
  generationInputSchema: Kling3TurboGenerationInputSchema,
  providerPayloadAdapter: 'kling-3-turbo',
  inputRestrictions: {
    prompt: { maxLength: KLING_3_TURBO_PROMPT_MAX_LENGTH },
    firstFrame: {
      minWidth: KLING_3_TURBO_IMAGE_MIN_SIZE_PX,
      minHeight: KLING_3_TURBO_IMAGE_MIN_SIZE_PX,
      maxFileSizeBytes: KLING_3_TURBO_IMAGE_MAX_FILE_SIZE_BYTES,
      minAspectRatioWidthOverHeight:
        KLING_3_TURBO_IMAGE_MIN_ASPECT_RATIO_WIDTH_OVER_HEIGHT,
      maxAspectRatioWidthOverHeight:
        KLING_3_TURBO_IMAGE_MAX_ASPECT_RATIO_WIDTH_OVER_HEIGHT,
    },
  },
  inferAspectRatioFromFirstFrame: { allowedRatios: Kling3TurboAspectRatios },
  getFalModelId(input) {
    const hasImageInput = !!input.firstFrameAssetId
    const isPro = input.proMode === true
    if (hasImageInput) return isPro ? PRO_I2V : STANDARD_I2V
    return isPro ? PRO_T2V : STANDARD_T2V
  },
  buildFalPayload(input) {
    const base = {
      prompt: input.prompt,
      duration: input.duration ?? KLING_3_TURBO_DEFAULT_DURATION,
    }
    if (input.firstFrameAssetId) {
      return {
        ...base,
        firstFrameAssetId: input.firstFrameAssetId,
      }
    }
    return {
      ...base,
      aspect_ratio: input.aspectRatio ?? KLING_3_TURBO_DEFAULT_ASPECT_RATIO,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const seconds =
      Number.parseInt(
        String(input.duration ?? KLING_3_TURBO_DEFAULT_DURATION),
        10,
      ) || Number.parseInt(KLING_3_TURBO_DEFAULT_DURATION, 10)
    const ratePerSecond =
      input.proMode === true ? PRO_USD_PER_SECOND : STANDARD_USD_PER_SECOND
    return seconds * ratePerSecond
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.kling3Turbo.standardPerSecond',
        price: STANDARD_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
      },
      {
        labelKey: 'priceBreakdown.kling3Turbo.proPerSecond',
        price: PRO_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
      },
    ]
  },
}
