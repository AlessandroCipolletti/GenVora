import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
} from '../types.js'

export const SORA_2_REF_IMAGES_MAX = 1
export const SORA_2_DEFAULT_ASPECT_RATIO = '9:16' as const
export const SORA_2_DEFAULT_RESOLUTION = '1080p' as const
export const SORA_2_DEFAULT_DURATION = '8s' as const

/** Text-to-video Pro: 720p $0.30/s, 1080p $0.50/s. Aspect ratios 9:16, 16:9. */
export const Sora2T2VAspectRatios = ['9:16', '16:9'] as const
export const Sora2T2VAspectRatioSchema = z.enum(Sora2T2VAspectRatios)
export type Sora2T2VAspectRatio = z.infer<typeof Sora2T2VAspectRatioSchema>

export const Sora2T2VResolutions = ['720p', '1080p'] as const
export const Sora2T2VResolutionSchema = z.enum(Sora2T2VResolutions)
export type Sora2T2VResolution = z.infer<typeof Sora2T2VResolutionSchema>

export const Sora2Durations = ['4s', '8s', '12s'] as const
export const Sora2DurationSchema = z.enum(Sora2Durations)
export type Sora2Duration = z.infer<typeof Sora2DurationSchema>

export const Sora2ParamsSchema = z.object({
  aspectRatio: Sora2T2VAspectRatioSchema.default(SORA_2_DEFAULT_ASPECT_RATIO),
  resolution: Sora2T2VResolutionSchema.default(SORA_2_DEFAULT_RESOLUTION),
  duration: Sora2DurationSchema.default(SORA_2_DEFAULT_DURATION),
})
export type Sora2Params = z.infer<typeof Sora2ParamsSchema>

/** Normalize duration from generic node (e.g. '8s' from Veo 3.1) to Sora 2 format ('4s'|'8s'|'12s'). */
const Sora2DurationPreprocess = z.preprocess((val) => {
  if (typeof val !== 'string') return val
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  const num = Number.parseInt(normalized, 10)
  if (Number.isNaN(num) || num < 1) return SORA_2_DEFAULT_DURATION
  if (num <= 4) return '4s'
  if (num <= 8) return '8s'
  return '12s'
}, Sora2DurationSchema.default(SORA_2_DEFAULT_DURATION))

/** Normalize resolution from generic node (e.g. '4k' from Veo 3.1) to Sora 2 format ('720p'|'1080p'). */
const Sora2ResolutionPreprocess = z.preprocess(
  (val) =>
    typeof val === 'string' &&
    Sora2T2VResolutions.includes(val as (typeof Sora2T2VResolutions)[number])
      ? val
      : SORA_2_DEFAULT_RESOLUTION,
  Sora2T2VResolutionSchema.default(SORA_2_DEFAULT_RESOLUTION),
)

// Fal Sora 2 T2V + I2V: `prompt` minLength 1, maxLength 5000 (OpenAPI).
export const Sora2GenerationInputSchema = z.object({
  prompt: z.string().min(1).max(5000),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(SORA_2_REF_IMAGES_MAX)
    .optional(),
  aspectRatio: Sora2T2VAspectRatioSchema.default(SORA_2_DEFAULT_ASPECT_RATIO),
  resolution: Sora2ResolutionPreprocess,
  duration: Sora2DurationPreprocess,
})
export type Sora2GenerationInput = z.infer<typeof Sora2GenerationInputSchema>

/** Text-to-video: resolution, aspect ratio, duration. */
const TEXT_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Sora2T2VResolutions,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Sora2T2VAspectRatios,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Sora2Durations,
  },
]

/** Image-to-video: resolution disabled (inferred 720p from image), aspect ratio 9:16/16:9 (no auto), duration. */
const IMAGE_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: ['720p'],
    disabled: true,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Sora2T2VAspectRatios,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Sora2Durations,
  },
]

const SORA_2_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'referenceImages',
    visibleWhen: {},
  },
]

export const SORA_2_FEATURE: GenerationFeatureConfig<
  typeof Sora2GenerationInputSchema,
  'sora-2'
> = {
  featureId: 'sora-2',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'sora-2',
  displayName: 'Sora 2',
  description: 'nodeDesc.sora2',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.sora2',
    },
    output: 'handleDesc.outputVideo.sora2',
  },
  dynamicInputRules: SORA_2_DYNAMIC_INPUT_RULES,
  paramDefinitions: TEXT_TO_VIDEO_PARAMS,
  getParamDefinitions(context) {
    const hasReferenceImages =
      Array.isArray(context.input?.referenceImageAssetIds) &&
      context.input.referenceImageAssetIds.length > 0
    return hasReferenceImages ? IMAGE_TO_VIDEO_PARAMS : TEXT_TO_VIDEO_PARAMS
  },
  falModels: {
    textToImage: 'fal-ai/sora-2/text-to-video/pro',
    imageToImage: 'fal-ai/sora-2/image-to-video',
  },
  generationInputSchema: Sora2GenerationInputSchema,
  providerPayloadAdapter: 'sora-2-image-to-video',
  inputRestrictions: {
    prompt: { minLength: 1, maxLength: 5000 },
  },
  getFalModelId(input) {
    const hasReferenceImages = (input.referenceImageAssetIds?.length ?? 0) > 0
    return hasReferenceImages
      ? 'fal-ai/sora-2/image-to-video'
      : 'fal-ai/sora-2/text-to-video/pro'
  },
  buildFalPayload(input) {
    const hasReferenceImages = (input.referenceImageAssetIds?.length ?? 0) > 0
    const durationStr = String(input.duration ?? SORA_2_DEFAULT_DURATION)
    const durationNum = Number.parseInt(durationStr.replace(/s$/, ''), 10) || 4

    if (hasReferenceImages) {
      return {
        prompt: input.prompt,
        referenceImageAssetIds: input.referenceImageAssetIds,
        resolution: 'auto',
        aspect_ratio: input.aspectRatio ?? SORA_2_DEFAULT_ASPECT_RATIO,
        duration: durationNum,
        delete_video: true,
        model: 'sora-2',
      }
    }

    return {
      prompt: input.prompt,
      resolution: input.resolution ?? SORA_2_DEFAULT_RESOLUTION,
      aspect_ratio: input.aspectRatio ?? SORA_2_DEFAULT_ASPECT_RATIO,
      duration: durationNum,
      delete_video: true,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const hasReferenceImages = (input.referenceImageAssetIds?.length ?? 0) > 0
    const durationStr = String(input.duration ?? SORA_2_DEFAULT_DURATION)
    const durationNum = Number.parseInt(durationStr.replace(/s$/, ''), 10) || 4

    if (hasReferenceImages) {
      return durationNum * 0.1
    }

    const resolution = input.resolution ?? SORA_2_DEFAULT_RESOLUTION
    const ratePerSecond = resolution === '1080p' ? 0.5 : 0.3
    return durationNum * ratePerSecond
  },
  getParamFootnote() {
    return 'paramFootnoteSora2HumanModeration'
  },
  getPriceScenarios() {
    return [
      { labelKey: 'priceBreakdown.sora2.t2v4s720p', price: 1.2 },
      { labelKey: 'priceBreakdown.sora2.t2v4s1080p', price: 2 },
      { labelKey: 'priceBreakdown.sora2.t2v8s720p', price: 2.4 },
      { labelKey: 'priceBreakdown.sora2.t2v8s1080p', price: 4 },
      { labelKey: 'priceBreakdown.sora2.t2v12s720p', price: 3.6 },
      { labelKey: 'priceBreakdown.sora2.t2v12s1080p', price: 6 },
      { labelKey: 'priceBreakdown.sora2.i2v4s', price: 0.4 },
      { labelKey: 'priceBreakdown.sora2.i2v8s', price: 0.8 },
      { labelKey: 'priceBreakdown.sora2.i2v12s', price: 1.2 },
    ]
  },
}
