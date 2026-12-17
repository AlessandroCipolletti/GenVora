import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
} from '../types.js'

export const KLING_3_0_DEFAULT_ASPECT_RATIO = '9:16' as const
export const KLING_3_0_DEFAULT_DURATION = '10s' as const

export const Kling30AspectRatios = ['9:16', '1:1', '16:9'] as const
export const Kling30AspectRatioSchema = z.enum(Kling30AspectRatios)
export type Kling30AspectRatio = z.infer<typeof Kling30AspectRatioSchema>

export const Kling30Durations = ['5s', '10s'] as const
export const Kling30DurationSchema = z.enum(Kling30Durations)
export type Kling30Duration = z.infer<typeof Kling30DurationSchema>

export const Kling30ParamsSchema = z.object({
  aspectRatio: Kling30AspectRatioSchema.default(KLING_3_0_DEFAULT_ASPECT_RATIO),
  duration: Kling30DurationSchema.default(KLING_3_0_DEFAULT_DURATION),
  proMode: z.boolean().default(false),
})
export type Kling30Params = z.infer<typeof Kling30ParamsSchema>

/** Normalize duration from generic node (e.g. '8s' from Veo 3.1) to Kling 3.0 format ('5s'|'10s'). */
const Kling30DurationPreprocess = z.preprocess((val) => {
  if (typeof val !== 'string') return val
  return Kling30Durations.includes(val as (typeof Kling30Durations)[number])
    ? val
    : KLING_3_0_DEFAULT_DURATION
}, Kling30DurationSchema.default(KLING_3_0_DEFAULT_DURATION))

// Fal Kling v3 pro + standard (T2V + I2V): `prompt` maxLength 2500 when set (OpenAPI).
export const Kling30GenerationInputSchema = z.object({
  prompt: z.string().min(1).max(2500),
  firstFrameAssetId: z.string().uuid().optional(),
  lastFrameAssetId: z.string().uuid().optional(),
  aspectRatio: Kling30AspectRatioSchema.default(KLING_3_0_DEFAULT_ASPECT_RATIO),
  duration: Kling30DurationPreprocess,
  proMode: z.boolean().default(false),
})
export type Kling30GenerationInput = z.infer<
  typeof Kling30GenerationInputSchema
>

const TEXT_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Kling30AspectRatios,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Kling30Durations,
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
    options: Kling30Durations,
  },
  {
    type: 'boolean',
    key: 'proMode',
    label: 'paramLabel.proMode',
  },
]

const KLING_3_0_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'lastFrame',
    visibleWhen: { allConnected: ['firstFrame'] },
  },
]

const STANDARD_T2V = 'fal-ai/kling-video/v3/standard/text-to-video'
const STANDARD_I2V = 'fal-ai/kling-video/v3/standard/image-to-video'
const PRO_T2V = 'fal-ai/kling-video/v3/pro/text-to-video'
const PRO_I2V = 'fal-ai/kling-video/v3/pro/image-to-video'

export const KLING_3_0_FEATURE: GenerationFeatureConfig<
  typeof Kling30GenerationInputSchema,
  'kling-3-0'
> = {
  featureId: 'kling-3-0',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'kling-3-0',
  displayName: 'Kling 3.0',
  description: 'nodeDesc.kling30',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      firstFrame: 'handleDesc.firstFrame.kling30',
      lastFrame: 'handleDesc.lastFrame.kling30',
    },
    output: 'handleDesc.outputVideo.kling30',
  },
  dynamicInputRules: KLING_3_0_DYNAMIC_INPUT_RULES,
  paramDefinitions: TEXT_TO_VIDEO_PARAMS,
  getParamDefinitions(context) {
    const hasFirstFrame = typeof context.input?.firstFrameAssetId === 'string'
    return hasFirstFrame ? IMAGE_TO_VIDEO_PARAMS : TEXT_TO_VIDEO_PARAMS
  },
  falModels: {
    textToImage: STANDARD_T2V,
    imageToImage: STANDARD_I2V,
  },
  generationInputSchema: Kling30GenerationInputSchema,
  providerPayloadAdapter: 'kling-3-0-image-to-video',
  inputRestrictions: {
    prompt: { maxLength: 2500 },
    // I2V `start_image_url` / `end_image_url`: min 300×300, max 10 MB (Fal OpenAPI).
    firstFrame: {
      minWidth: 300,
      minHeight: 300,
      maxFileSizeBytes: 10 * 1024 * 1024,
    },
    lastFrame: {
      minWidth: 300,
      minHeight: 300,
      maxFileSizeBytes: 10 * 1024 * 1024,
    },
  },
  inferAspectRatioFromFirstFrame: { allowedRatios: Kling30AspectRatios },
  getFalModelId(input) {
    const hasImageInput = !!input.firstFrameAssetId
    const isPro = input.proMode === true
    if (hasImageInput) return isPro ? PRO_I2V : STANDARD_I2V
    return isPro ? PRO_T2V : STANDARD_T2V
  },
  buildFalPayload(input) {
    const durationRaw = input.duration ?? KLING_3_0_DEFAULT_DURATION
    const duration =
      typeof durationRaw === 'string' && durationRaw === '10s' ? 10 : 5
    const base = {
      prompt: input.prompt,
      duration: String(duration),
      generate_audio: true,
    }
    if (input.firstFrameAssetId) {
      return {
        ...base,
        aspect_ratio: 'auto',
        firstFrameAssetId: input.firstFrameAssetId,
        ...(input.lastFrameAssetId && {
          lastFrameAssetId: input.lastFrameAssetId,
        }),
      }
    }
    return {
      ...base,
      aspect_ratio: input.aspectRatio ?? KLING_3_0_DEFAULT_ASPECT_RATIO,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const durationSeconds =
      Number.parseInt(
        String(input.duration ?? KLING_3_0_DEFAULT_DURATION),
        10,
      ) || 5
    const isPro = input.proMode === true
    const ratePerSecond = isPro ? 0.336 : 0.252
    return durationSeconds * ratePerSecond
  },
  getPriceScenarios() {
    return [
      { labelKey: 'priceBreakdown.kling30.standard5', price: 1.26 },
      { labelKey: 'priceBreakdown.kling30.standard10', price: 2.52 },
      { labelKey: 'priceBreakdown.kling30.pro5', price: 1.68 },
      { labelKey: 'priceBreakdown.kling30.pro10', price: 3.36 },
    ]
  },
}
