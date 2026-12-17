import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
} from '../types.js'

export const KLING_30_4K_PROMPT_MAX_LENGTH = 2500
export const KLING_30_4K_DEFAULT_DURATION = '10' as const
export const KLING_30_4K_DEFAULT_ASPECT_RATIO = '9:16' as const
export const KLING_30_4K_USD_PER_SECOND = 0.42
export const KLING_30_4K_FAL_MODEL_TEXT_TO_VIDEO =
  'fal-ai/kling-video/v3/4k/text-to-video'
export const KLING_30_4K_FAL_MODEL_IMAGE_TO_VIDEO =
  'fal-ai/kling-video/v3/4k/image-to-video'

export const Kling30FourKAspectRatios = ['16:9', '9:16', '1:1'] as const
export const Kling30FourKAspectRatioSchema = z.enum(Kling30FourKAspectRatios)

export const Kling30FourKDurations = [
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
export const Kling30FourKDurationSchema = z.enum(Kling30FourKDurations)

export const Kling30FourKParamsSchema = z.object({
  aspectRatio: Kling30FourKAspectRatioSchema.default(
    KLING_30_4K_DEFAULT_ASPECT_RATIO,
  ),
  duration: Kling30FourKDurationSchema.default(KLING_30_4K_DEFAULT_DURATION),
  generateAudio: z.boolean().default(true),
})
export type Kling30FourKParams = z.infer<typeof Kling30FourKParamsSchema>

export const Kling30FourKGenerationInputSchema = z
  .object({
    prompt: z.string().min(1).max(KLING_30_4K_PROMPT_MAX_LENGTH),
    firstFrameAssetId: z.string().uuid().optional(),
    lastFrameAssetId: z.string().uuid().optional(),
    aspectRatio: Kling30FourKAspectRatioSchema.default(
      KLING_30_4K_DEFAULT_ASPECT_RATIO,
    ),
    duration: Kling30FourKDurationSchema.default(KLING_30_4K_DEFAULT_DURATION),
    generateAudio: z.boolean().default(true),
  })
  .refine((data) => !data.lastFrameAssetId || Boolean(data.firstFrameAssetId), {
    path: ['lastFrameAssetId'],
    message: 'End frame requires a start frame',
  })
export type Kling30FourKGenerationInput = z.infer<
  typeof Kling30FourKGenerationInputSchema
>

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Kling30FourKAspectRatios,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Kling30FourKDurations,
  },
  {
    type: 'boolean',
    key: 'generateAudio',
    label: 'paramLabel.generateAudio',
    booleanPresentation: 'toggle-inline',
  },
]

const DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'lastFrame',
    visibleWhen: { allConnected: ['firstFrame'] },
  },
]

function durationSeconds(input: { duration?: string }): number {
  const parsed = Number.parseInt(
    String(input.duration ?? KLING_30_4K_DEFAULT_DURATION),
    10,
  )
  return parsed >= 3 && parsed <= 15 ? parsed : 10
}

export const KLING_30_4K_FEATURE: GenerationFeatureConfig<
  typeof Kling30FourKGenerationInputSchema,
  'kling-3-0-4k'
> = {
  featureId: 'kling-3-0-4k',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'kling-3-0-4k',
  displayName: 'Kling 3.0 4K',
  description: 'nodeDesc.kling30FourK',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      firstFrame: 'handleDesc.firstFrame.kling30FourK',
      lastFrame: 'handleDesc.lastFrame.kling30FourK',
    },
    output: 'handleDesc.outputVideo.kling30FourK',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: PARAMS,
  falModels: {
    textToImage: KLING_30_4K_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: KLING_30_4K_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: Kling30FourKGenerationInputSchema,
  providerPayloadAdapter: 'kling-3-0-image-to-video',
  inputRestrictions: {
    prompt: { maxLength: KLING_30_4K_PROMPT_MAX_LENGTH },
  },
  getFalModelId(input) {
    return input.firstFrameAssetId
      ? KLING_30_4K_FAL_MODEL_IMAGE_TO_VIDEO
      : KLING_30_4K_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const duration = String(durationSeconds(input))
    const generate_audio = input.generateAudio !== false
    if (input.firstFrameAssetId) {
      return {
        prompt: input.prompt,
        duration,
        generate_audio,
        aspect_ratio: input.aspectRatio ?? KLING_30_4K_DEFAULT_ASPECT_RATIO,
        firstFrameAssetId: input.firstFrameAssetId,
        ...(input.lastFrameAssetId && {
          lastFrameAssetId: input.lastFrameAssetId,
        }),
      }
    }
    return {
      prompt: input.prompt,
      duration,
      generate_audio,
      aspect_ratio: input.aspectRatio ?? KLING_30_4K_DEFAULT_ASPECT_RATIO,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return durationSeconds(input) * KLING_30_4K_USD_PER_SECOND
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.kling30FourK.perSecond',
        price: KLING_30_4K_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
      },
    ]
  },
}
