import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
} from '../types.js'

export const VEO_3_1_REF_IMAGES_MAX = 3
export const VEO_3_1_DEFAULT_ASPECT_RATIO = '9:16' as const
export const VEO_3_1_DEFAULT_RESOLUTION = '1080p' as const
export const VEO_3_1_DEFAULT_DURATION = '8s' as const

/** Credits for Veo 3.1 fast: 8s @ 1080p (see `costInDollars`; used by billing plan card copy). */
export const VEO_31_FAST_8S_1080P_CREDITS = 100

export const Veo31AspectRatios = ['9:16', '16:9'] as const
export const Veo31AspectRatioSchema = z.enum(Veo31AspectRatios)
export type Veo31AspectRatio = z.infer<typeof Veo31AspectRatioSchema>

export const Veo31Resolutions = ['720p', '1080p', '4k'] as const
export const Veo31ResolutionSchema = z.enum(Veo31Resolutions)
export type Veo31Resolution = z.infer<typeof Veo31ResolutionSchema>

export const Veo31PresetDurations = ['4s', '6s', '8s'] as const
export const Veo31PresetDurationSchema = z.enum(Veo31PresetDurations)
export type Veo31PresetDuration = z.infer<typeof Veo31PresetDurationSchema>

export const Veo31ReferenceOnlyDuration = '8s' as const

export const Veo31ParamsSchema = z.object({
  aspectRatio: Veo31AspectRatioSchema.default(VEO_3_1_DEFAULT_ASPECT_RATIO),
  resolution: Veo31ResolutionSchema.default(VEO_3_1_DEFAULT_RESOLUTION),
  duration: Veo31PresetDurationSchema.default(VEO_3_1_DEFAULT_DURATION),
  fast: z.boolean().default(false),
})
export type Veo31Params = z.infer<typeof Veo31ParamsSchema>

/** Normalize duration from generic node (e.g. '8' from Sora 2, '5s' from Kling) to Veo 3.1 format ('4s'|'6s'|'8s'). */
const Veo31DurationPreprocess = z.preprocess((val) => {
  if (typeof val !== 'string') return val
  if (
    Veo31PresetDurations.includes(val as (typeof Veo31PresetDurations)[number])
  )
    return val
  const num = val.endsWith('s') ? val.slice(0, -1) : val
  const n = Number.parseInt(num, 10)
  if (n <= 4) return '4s'
  if (n <= 6) return '6s'
  return '8s'
}, Veo31PresetDurationSchema.default(VEO_3_1_DEFAULT_DURATION))

// Fal Veo 3.1 (T2V, I2V, fast T2V, fast I2V, etc.): `prompt` maxLength 20000 in OpenAPI.
export const Veo31GenerationInputSchema = z.object({
  prompt: z.string().min(1).max(20000),
  referenceImageAssetIds: z
    .array(z.string().uuid())
    .max(VEO_3_1_REF_IMAGES_MAX)
    .optional(),
  firstFrameAssetId: z.string().uuid().optional(),
  lastFrameAssetId: z.string().uuid().optional(),
  aspectRatio: Veo31AspectRatioSchema.default(VEO_3_1_DEFAULT_ASPECT_RATIO),
  resolution: Veo31ResolutionSchema.default(VEO_3_1_DEFAULT_RESOLUTION),
  duration: Veo31DurationPreprocess,
  fast: z.boolean().default(false),
})
export type Veo31GenerationInput = z.infer<typeof Veo31GenerationInputSchema>

const TEXT_AND_FRAME_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Veo31AspectRatios,
  },
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Veo31Resolutions,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Veo31PresetDurations,
  },
  {
    type: 'boolean',
    key: 'fast',
    label: 'paramLabel.fast',
  },
]

const FIRST_FRAME_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatioAutomatic',
    options: ['auto'],
    disabled: true,
  },
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Veo31Resolutions,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Veo31PresetDurations,
  },
  {
    type: 'boolean',
    key: 'fast',
    label: 'paramLabel.fast',
  },
]

const REFERENCE_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Veo31AspectRatios,
  },
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Veo31Resolutions,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: [Veo31ReferenceOnlyDuration],
    disabled: true,
  },
  {
    type: 'boolean',
    key: 'fast',
    label: 'paramLabel.fast',
    disabled: true,
  },
]

const VEO_3_1_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'referenceImages',
    visibleWhen: { noneConnected: ['firstFrame'] },
    connectBlockedWhenConnected: ['firstFrame', 'lastFrame'],
  },
  {
    handleId: 'firstFrame',
    visibleWhen: { noneConnected: ['referenceImages'] },
    connectBlockedWhenConnected: ['referenceImages'],
  },
  {
    handleId: 'lastFrame',
    visibleWhen: {
      allConnected: ['firstFrame'],
      noneConnected: ['referenceImages'],
    },
    connectBlockedWhenConnected: ['referenceImages'],
  },
]

export const VEO_3_1_FEATURE: GenerationFeatureConfig<
  typeof Veo31GenerationInputSchema,
  'veo-3-1'
> = {
  featureId: 'veo-3-1',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'veo-3-1',
  displayName: 'Veo 3.1',
  description: 'nodeDesc.veo31',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.veo31',
      firstFrame: 'handleDesc.firstFrame.veo31',
      lastFrame: 'handleDesc.lastFrame.veo31',
    },
    output: 'handleDesc.outputVideo.veo31',
  },
  dynamicInputRules: VEO_3_1_DYNAMIC_INPUT_RULES,
  paramDefinitions: TEXT_AND_FRAME_PARAMS,
  getParamDefinitions(context) {
    const hasFirstFrame = typeof context.input?.firstFrameAssetId === 'string'
    const hasReferenceImages =
      Array.isArray(context.input?.referenceImageAssetIds) &&
      context.input.referenceImageAssetIds.length > 0
    if (hasFirstFrame) return FIRST_FRAME_PARAMS
    if (hasReferenceImages) return REFERENCE_TO_VIDEO_PARAMS
    return TEXT_AND_FRAME_PARAMS
  },
  falModels: {
    textToImage: 'fal-ai/veo3.1',
    imageToImage: 'fal-ai/veo3.1/reference-to-video',
  },
  generationInputSchema: Veo31GenerationInputSchema,
  inputRestrictions: {
    prompt: { maxLength: 20000 },
  },
  inferAspectRatioFromFirstFrame: { allowedRatios: Veo31AspectRatios },
  getFalModelId(input) {
    const hasFirstFrame = !!input.firstFrameAssetId
    const hasLastFrame = !!input.lastFrameAssetId
    const hasReferenceImages = (input.referenceImageAssetIds?.length ?? 0) > 0
    const fast = input.fast === true

    if (hasFirstFrame && hasLastFrame) {
      return fast
        ? 'fal-ai/veo3.1/fast/first-last-frame-to-video'
        : 'fal-ai/veo3.1/first-last-frame-to-video'
    }
    if (hasFirstFrame) {
      return fast
        ? 'fal-ai/veo3.1/fast/image-to-video'
        : 'fal-ai/veo3.1/image-to-video'
    }
    if (hasReferenceImages) {
      return 'fal-ai/veo3.1/reference-to-video'
    }
    return fast ? 'fal-ai/veo3.1/fast' : 'fal-ai/veo3.1'
  },
  buildFalPayload(input) {
    const hasFirstFrame = !!input.firstFrameAssetId
    const hasLastFrame = !!input.lastFrameAssetId
    const hasReferenceImages = (input.referenceImageAssetIds?.length ?? 0) > 0
    const base = {
      prompt: input.prompt,
      resolution: input.resolution ?? VEO_3_1_DEFAULT_RESOLUTION,
      duration: input.duration ?? VEO_3_1_DEFAULT_DURATION,
      generate_audio: true,
    }

    if (hasFirstFrame && hasLastFrame) {
      return {
        ...base,
        aspect_ratio: 'auto',
        firstFrameAssetId: input.firstFrameAssetId,
        lastFrameAssetId: input.lastFrameAssetId,
      }
    }
    if (hasFirstFrame) {
      return {
        ...base,
        aspect_ratio: 'auto',
        firstFrameAssetId: input.firstFrameAssetId,
      }
    }
    if (hasReferenceImages) {
      return {
        ...base,
        aspect_ratio: input.aspectRatio ?? VEO_3_1_DEFAULT_ASPECT_RATIO,
        duration: Veo31ReferenceOnlyDuration,
        referenceImageAssetIds: input.referenceImageAssetIds,
      }
    }
    return {
      ...base,
      aspect_ratio: input.aspectRatio ?? VEO_3_1_DEFAULT_ASPECT_RATIO,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const durationSeconds =
      Number.parseInt(String(input.duration ?? '8s'), 10) || 8
    const is4k = input.resolution === '4k'
    const isFast = input.fast === true
    if (
      isFast &&
      !is4k &&
      input.resolution === '1080p' &&
      durationSeconds === 8
    ) {
      return VEO_31_FAST_8S_1080P_CREDITS / 100
    }
    if (isFast) {
      const ratePerSecond = is4k ? 0.35 : 0.15
      return durationSeconds * ratePerSecond
    }
    const ratePerSecond = is4k ? 0.6 : 0.4
    return durationSeconds * ratePerSecond
  },

  getPriceScenarios() {
    return [
      { labelKey: 'priceBreakdown.veo31.4s720p', price: 1.6 },
      { labelKey: 'priceBreakdown.veo31.4s1080p', price: 1.6 },
      { labelKey: 'priceBreakdown.veo31.4s4k', price: 2.4 },
      { labelKey: 'priceBreakdown.veo31.8s720p', price: 3.2 },
      { labelKey: 'priceBreakdown.veo31.8s1080p', price: 3.2 },
      { labelKey: 'priceBreakdown.veo31.8s4k', price: 4.8 },
      { labelKey: 'priceBreakdown.veo31.4s720pFast', price: 0.6 },
      { labelKey: 'priceBreakdown.veo31.4s1080pFast', price: 0.6 },
      { labelKey: 'priceBreakdown.veo31.4s4kFast', price: 1.4 },
      { labelKey: 'priceBreakdown.veo31.8s720pFast', price: 1.2 },
      { labelKey: 'priceBreakdown.veo31.8s1080pFast', price: 1.0 },
      { labelKey: 'priceBreakdown.veo31.8s4kFast', price: 2.8 },
    ]
  },
}
