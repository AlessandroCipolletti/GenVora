import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
} from '../types.js'

export const GROK_VIDEO_REF_IMAGES_MAX = 1
export const GROK_VIDEO_DEFAULT_ASPECT_RATIO = '9:16' as const
export const GROK_VIDEO_DEFAULT_RESOLUTION = '720p' as const
export const GROK_VIDEO_DEFAULT_DURATION = '10s' as const

/** Text-to-video: 480p $0.05/s, 720p $0.07/s. Aspect ratios from fal.ai. */
export const GrokVideoT2VAspectRatios = [
  '16:9',
  '4:3',
  '3:2',
  '1:1',
  '2:3',
  '3:4',
  '9:16',
] as const
export const GrokVideoT2VAspectRatioSchema = z.enum(GrokVideoT2VAspectRatios)
export type GrokVideoT2VAspectRatio = z.infer<
  typeof GrokVideoT2VAspectRatioSchema
>

/** Image-to-video: aspect_ratio can be 'auto' or same as t2v. */
export const GrokVideoI2VAspectRatios = [
  'auto',
  '16:9',
  '4:3',
  '3:2',
  '1:1',
  '2:3',
  '3:4',
  '9:16',
] as const
export const GrokVideoI2VAspectRatioSchema = z.enum(GrokVideoI2VAspectRatios)
export type GrokVideoI2VAspectRatio = z.infer<
  typeof GrokVideoI2VAspectRatioSchema
>

export const GrokVideoResolutions = ['480p', '720p'] as const
export const GrokVideoResolutionSchema = z.enum(GrokVideoResolutions)
export type GrokVideoResolution = z.infer<typeof GrokVideoResolutionSchema>

/** Duration 1–15 seconds. */
export const GrokVideoDurations = [
  '4s',
  '6s',
  '8s',
  '10s',
  '12s',
  '15s',
] as const
export const GrokVideoDurationSchema = z.enum(GrokVideoDurations)
export type GrokVideoDuration = z.infer<typeof GrokVideoDurationSchema>

export const GrokVideoParamsSchema = z.object({
  aspectRatio: GrokVideoT2VAspectRatioSchema.default(
    GROK_VIDEO_DEFAULT_ASPECT_RATIO,
  ),
  resolution: GrokVideoResolutionSchema.default(GROK_VIDEO_DEFAULT_RESOLUTION),
  duration: GrokVideoDurationSchema.default(GROK_VIDEO_DEFAULT_DURATION),
})
export type GrokVideoParams = z.infer<typeof GrokVideoParamsSchema>

const GrokVideoDurationPreprocess = z.preprocess((val) => {
  if (typeof val !== 'string') return val
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  const num = Number.parseInt(normalized, 10)
  if (Number.isNaN(num) || num < 1) return GROK_VIDEO_DEFAULT_DURATION
  if (num <= 4) return '4s'
  if (num <= 6) return '6s'
  if (num <= 8) return '8s'
  if (num <= 10) return '10s'
  if (num <= 12) return '12s'
  return '15s'
}, GrokVideoDurationSchema.default(GROK_VIDEO_DEFAULT_DURATION))

const GrokVideoResolutionPreprocess = z.preprocess(
  (val) =>
    typeof val === 'string' &&
    GrokVideoResolutions.includes(val as (typeof GrokVideoResolutions)[number])
      ? val
      : GROK_VIDEO_DEFAULT_RESOLUTION,
  GrokVideoResolutionSchema.default(GROK_VIDEO_DEFAULT_RESOLUTION),
)

// Fal Grok Imagine Video T2V + I2V: `prompt` maxLength 4096 (OpenAPI).
export const GrokVideoGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(4096),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(GROK_VIDEO_REF_IMAGES_MAX)
    .optional(),
  aspectRatio: GrokVideoI2VAspectRatioSchema.default(
    GROK_VIDEO_DEFAULT_ASPECT_RATIO,
  ),
  resolution: GrokVideoResolutionPreprocess,
  duration: GrokVideoDurationPreprocess,
})
export type GrokVideoGenerationInput = z.infer<
  typeof GrokVideoGenerationInputSchema
>

const TEXT_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: GrokVideoResolutions,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: GrokVideoT2VAspectRatios,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: GrokVideoDurations,
  },
]

/** Image-to-video: resolution, aspect ratio (incl. auto), duration. */
const IMAGE_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: GrokVideoResolutions,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: GrokVideoI2VAspectRatios,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: GrokVideoDurations,
  },
]

const GROK_VIDEO_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'referenceImages',
    visibleWhen: {},
  },
]

export const GROK_VIDEO_FEATURE: GenerationFeatureConfig<
  typeof GrokVideoGenerationInputSchema,
  'grok-video'
> = {
  featureId: 'grok-video',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'grok-video',
  displayName: 'Grok Video',
  description: 'nodeDesc.grokVideo',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.grokVideo',
    },
    output: 'handleDesc.outputVideo.grokVideo',
  },
  dynamicInputRules: GROK_VIDEO_DYNAMIC_INPUT_RULES,
  paramDefinitions: TEXT_TO_VIDEO_PARAMS,
  getParamDefinitions(context) {
    const hasReferenceImages =
      Array.isArray(context.input?.referenceImageAssetIds) &&
      context.input.referenceImageAssetIds.length > 0
    return hasReferenceImages ? IMAGE_TO_VIDEO_PARAMS : TEXT_TO_VIDEO_PARAMS
  },
  falModels: {
    textToImage: 'xai/grok-imagine-video/text-to-video',
    imageToImage: 'xai/grok-imagine-video/image-to-video',
  },
  generationInputSchema: GrokVideoGenerationInputSchema,
  providerPayloadAdapter: 'grok-video-image-to-video',
  inputRestrictions: {
    prompt: { maxLength: 4096 },
  },
  getFalModelId(input) {
    const hasReferenceImages = (input.referenceImageAssetIds?.length ?? 0) > 0
    return hasReferenceImages
      ? 'xai/grok-imagine-video/image-to-video'
      : 'xai/grok-imagine-video/text-to-video'
  },
  buildFalPayload(input) {
    const hasReferenceImages = (input.referenceImageAssetIds?.length ?? 0) > 0
    const durationStr = String(input.duration ?? GROK_VIDEO_DEFAULT_DURATION)
    const durationNum = Number.parseInt(durationStr.replace(/s$/, ''), 10) || 6
    const rawAspectRatio = input.aspectRatio ?? GROK_VIDEO_DEFAULT_ASPECT_RATIO
    const aspectRatio =
      !hasReferenceImages && rawAspectRatio === 'auto'
        ? GROK_VIDEO_DEFAULT_ASPECT_RATIO
        : rawAspectRatio
    const resolution = input.resolution ?? GROK_VIDEO_DEFAULT_RESOLUTION

    if (hasReferenceImages) {
      return {
        prompt: input.prompt,
        referenceImageAssetIds: input.referenceImageAssetIds,
        duration: durationNum,
        aspect_ratio: aspectRatio,
        resolution,
      }
    }

    return {
      prompt: input.prompt,
      duration: durationNum,
      aspect_ratio: aspectRatio,
      resolution,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const hasReferenceImages = (input.referenceImageAssetIds?.length ?? 0) > 0
    const durationStr = String(input.duration ?? GROK_VIDEO_DEFAULT_DURATION)
    const durationNum = Number.parseInt(durationStr.replace(/s$/, ''), 10) || 6
    const resolution = input.resolution ?? GROK_VIDEO_DEFAULT_RESOLUTION
    const ratePerSecond = resolution === '720p' ? 0.07 : 0.05
    const imageCost = hasReferenceImages ? 0.002 : 0
    return durationNum * ratePerSecond + imageCost
  },
  getPriceScenarios() {
    return [
      { labelKey: 'priceBreakdown.grokVideo.t2v4s480p', price: 0.2 },
      { labelKey: 'priceBreakdown.grokVideo.t2v4s720p', price: 0.28 },
      { labelKey: 'priceBreakdown.grokVideo.t2v6s480p', price: 0.3 },
      { labelKey: 'priceBreakdown.grokVideo.t2v6s720p', price: 0.42 },
      { labelKey: 'priceBreakdown.grokVideo.t2v8s480p', price: 0.4 },
      { labelKey: 'priceBreakdown.grokVideo.t2v8s720p', price: 0.56 },
      { labelKey: 'priceBreakdown.grokVideo.t2v10s480p', price: 0.5 },
      { labelKey: 'priceBreakdown.grokVideo.t2v10s720p', price: 0.7 },
      { labelKey: 'priceBreakdown.grokVideo.t2v12s480p', price: 0.6 },
      { labelKey: 'priceBreakdown.grokVideo.t2v12s720p', price: 0.84 },
      { labelKey: 'priceBreakdown.grokVideo.t2v15s480p', price: 0.75 },
      { labelKey: 'priceBreakdown.grokVideo.t2v15s720p', price: 1.05 },
    ]
  },
}
