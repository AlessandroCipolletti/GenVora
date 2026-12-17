import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
} from '../types.js'

export const KLING_2_6_DEFAULT_ASPECT_RATIO = '9:16' as const
export const KLING_2_6_DEFAULT_DURATION = '5s' as const

export const Kling26AspectRatios = ['9:16', '1:1', '16:9'] as const
export const Kling26AspectRatioSchema = z.enum(Kling26AspectRatios)
export type Kling26AspectRatio = z.infer<typeof Kling26AspectRatioSchema>

export const Kling26Durations = ['5s', '10s'] as const
export const Kling26DurationSchema = z.enum(Kling26Durations)
export type Kling26Duration = z.infer<typeof Kling26DurationSchema>

export const Kling26ParamsSchema = z.object({
  aspectRatio: Kling26AspectRatioSchema.default(KLING_2_6_DEFAULT_ASPECT_RATIO),
  duration: Kling26DurationSchema.default(KLING_2_6_DEFAULT_DURATION),
})
export type Kling26Params = z.infer<typeof Kling26ParamsSchema>

/** Normalize duration from generic node (e.g. '8s' from Veo 3.1) to Kling 2.6 format ('5s'|'10s'). */
const Kling26DurationPreprocess = z.preprocess((val) => {
  if (typeof val !== 'string') return val
  return Kling26Durations.includes(val as (typeof Kling26Durations)[number])
    ? val
    : KLING_2_6_DEFAULT_DURATION
}, Kling26DurationSchema.default(KLING_2_6_DEFAULT_DURATION))

// Fal Kling 2.6 pro T2V + I2V: `prompt` maxLength 2500 (see OpenAPI).
export const Kling26GenerationInputSchema = z.object({
  prompt: z.string().min(1).max(2500),
  firstFrameAssetId: z.string().uuid().optional(),
  lastFrameAssetId: z.string().uuid().optional(),
  aspectRatio: Kling26AspectRatioSchema.default(KLING_2_6_DEFAULT_ASPECT_RATIO),
  duration: Kling26DurationPreprocess,
})
export type Kling26GenerationInput = z.infer<
  typeof Kling26GenerationInputSchema
>

const TEXT_TO_VIDEO_PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Kling26AspectRatios,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Kling26Durations,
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
    options: Kling26Durations,
  },
]

const KLING_2_6_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'lastFrame',
    visibleWhen: { allConnected: ['firstFrame'] },
  },
]

export const KLING_2_6_FEATURE: GenerationFeatureConfig<
  typeof Kling26GenerationInputSchema,
  'kling-2-6'
> = {
  featureId: 'kling-2-6',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'kling-2-6',
  displayName: 'Kling 2.6',
  description: 'nodeDesc.kling26',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      firstFrame: 'handleDesc.firstFrame.kling26',
      lastFrame: 'handleDesc.lastFrame.kling26',
    },
    output: 'handleDesc.outputVideo.kling26',
  },
  dynamicInputRules: KLING_2_6_DYNAMIC_INPUT_RULES,
  paramDefinitions: TEXT_TO_VIDEO_PARAMS,
  getParamDefinitions(context) {
    const hasFirstFrame = typeof context.input?.firstFrameAssetId === 'string'
    return hasFirstFrame ? IMAGE_TO_VIDEO_PARAMS : TEXT_TO_VIDEO_PARAMS
  },
  falModels: {
    textToImage: 'fal-ai/kling-video/v2.6/pro/text-to-video',
    imageToImage: 'fal-ai/kling-video/v2.6/pro/image-to-video',
  },
  generationInputSchema: Kling26GenerationInputSchema,
  providerPayloadAdapter: 'kling-2-6-image-to-video',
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
  inferAspectRatioFromFirstFrame: { allowedRatios: Kling26AspectRatios },
  getFalModelId(input) {
    return input.firstFrameAssetId
      ? 'fal-ai/kling-video/v2.6/pro/image-to-video'
      : 'fal-ai/kling-video/v2.6/pro/text-to-video'
  },
  buildFalPayload(input) {
    const durationRaw = input.duration ?? KLING_2_6_DEFAULT_DURATION
    // Kling API expects duration as numeric 5 or 10, not "5s"/"10s"
    const duration =
      typeof durationRaw === 'string' && durationRaw === '10s' ? 10 : 5
    // Kling 2.6 requires audio disabled when last frame is used
    const hasLastFrame = !!input.lastFrameAssetId
    const base = {
      prompt: input.prompt,
      duration,
      generate_audio: !hasLastFrame,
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
      aspect_ratio: input.aspectRatio ?? KLING_2_6_DEFAULT_ASPECT_RATIO,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const durationSeconds =
      Number.parseInt(
        String(input.duration ?? KLING_2_6_DEFAULT_DURATION),
        10,
      ) || 5
    return durationSeconds * 0.07
  },

  getPriceScenarios() {
    return [
      { labelKey: 'priceBreakdown.kling26.duration5', price: 0.35 },
      { labelKey: 'priceBreakdown.kling26.duration10', price: 0.7 },
    ]
  },
  getParamFootnote() {
    return 'paramFootnoteKling26LastFrameAudio'
  },
}
