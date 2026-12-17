import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
} from '../types.js'

/** Fal does not set a prompt max; match the other Seedance nodes. */
export const SEEDANCE_15_PROMPT_MAX_LENGTH = 20000
export const SEEDANCE_15_DEFAULT_DURATION = '10' as const
export const SEEDANCE_15_DEFAULT_ASPECT_RATIO = '9:16' as const
export const SEEDANCE_15_DEFAULT_RESOLUTION = '720p' as const
export const SEEDANCE_15_FPS = 24
export const SEEDANCE_15_USD_PER_MILLION_TOKENS_WITH_AUDIO = 2.4
export const SEEDANCE_15_USD_PER_MILLION_TOKENS_SILENT = 1.2
export const SEEDANCE_15_FAL_MODEL_TEXT_TO_VIDEO =
  'fal-ai/bytedance/seedance/v1.5/pro/text-to-video'
export const SEEDANCE_15_FAL_MODEL_IMAGE_TO_VIDEO =
  'fal-ai/bytedance/seedance/v1.5/pro/image-to-video'

export const Seedance15Resolutions = ['480p', '720p', '1080p'] as const
export const Seedance15ResolutionSchema = z.enum(Seedance15Resolutions)
export type Seedance15Resolution = z.infer<typeof Seedance15ResolutionSchema>

export const Seedance15AspectRatios = [
  '21:9',
  '16:9',
  '4:3',
  '1:1',
  '3:4',
  '9:16',
] as const
export const Seedance15AspectRatioSchema = z.enum(Seedance15AspectRatios)
export type Seedance15AspectRatio = z.infer<typeof Seedance15AspectRatioSchema>

export const Seedance15Durations = [
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
  '12',
] as const
export const Seedance15DurationSchema = z.enum(Seedance15Durations)

const SHORT_SIDE: Record<Seedance15Resolution, number> = {
  '480p': 480,
  '720p': 720,
  '1080p': 1080,
}

export const Seedance15ParamsSchema = z.object({
  resolution: Seedance15ResolutionSchema.default(
    SEEDANCE_15_DEFAULT_RESOLUTION,
  ),
  aspectRatio: Seedance15AspectRatioSchema.default(
    SEEDANCE_15_DEFAULT_ASPECT_RATIO,
  ),
  duration: Seedance15DurationSchema.default(SEEDANCE_15_DEFAULT_DURATION),
  generateAudio: z.boolean().default(true),
  cameraFixed: z.boolean().default(false),
})
export type Seedance15Params = z.infer<typeof Seedance15ParamsSchema>

export const Seedance15GenerationInputSchema = z
  .object({
    prompt: z.string().min(1).max(SEEDANCE_15_PROMPT_MAX_LENGTH),
    firstFrameAssetId: z.string().uuid().optional(),
    lastFrameAssetId: z.string().uuid().optional(),
    resolution: Seedance15ResolutionSchema.default(
      SEEDANCE_15_DEFAULT_RESOLUTION,
    ),
    aspectRatio: Seedance15AspectRatioSchema.default(
      SEEDANCE_15_DEFAULT_ASPECT_RATIO,
    ),
    duration: Seedance15DurationSchema.default(SEEDANCE_15_DEFAULT_DURATION),
    generateAudio: z.boolean().default(true),
    cameraFixed: z.boolean().default(false),
  })
  .refine((data) => !data.lastFrameAssetId || Boolean(data.firstFrameAssetId), {
    path: ['lastFrameAssetId'],
    message: 'End frame requires a start frame',
  })
export type Seedance15GenerationInput = z.infer<
  typeof Seedance15GenerationInputSchema
>

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Seedance15Resolutions,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Seedance15AspectRatios,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Seedance15Durations,
  },
  {
    type: 'boolean',
    key: 'generateAudio',
    label: 'paramLabel.generateAudio',
    booleanPresentation: 'toggle-inline',
  },
  {
    type: 'boolean',
    key: 'cameraFixed',
    label: 'paramLabel.fixCamera',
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
    String(input.duration ?? SEEDANCE_15_DEFAULT_DURATION),
    10,
  )
  return parsed >= 4 && parsed <= 12 ? parsed : 10
}

/** Short side matches the resolution; the long side is rounded to a multiple of 16. */
export function seedance15Dimensions(
  resolution: Seedance15Resolution,
  aspectRatio: Seedance15AspectRatio,
): { width: number; height: number } {
  const [aw, ah] = aspectRatio.split(':').map(Number)
  const shortSide = SHORT_SIDE[resolution]
  if (aw >= ah) {
    const height = shortSide
    const width = Math.round((shortSide * aw) / ah / 16) * 16
    return { width, height }
  }
  const width = shortSide
  const height = Math.round((shortSide * ah) / aw / 16) * 16
  return { width, height }
}

export function seedance15Usd(input: {
  resolution?: string
  aspectRatio?: string
  duration?: string
  generateAudio?: boolean
}): number {
  const resolution = Seedance15Resolutions.includes(
    input.resolution as Seedance15Resolution,
  )
    ? (input.resolution as Seedance15Resolution)
    : SEEDANCE_15_DEFAULT_RESOLUTION
  const aspectRatio = Seedance15AspectRatios.includes(
    input.aspectRatio as Seedance15AspectRatio,
  )
    ? (input.aspectRatio as Seedance15AspectRatio)
    : SEEDANCE_15_DEFAULT_ASPECT_RATIO
  const { width, height } = seedance15Dimensions(resolution, aspectRatio)
  const tokens =
    (width * height * SEEDANCE_15_FPS * durationSeconds(input)) / 1024
  const rate =
    input.generateAudio === false
      ? SEEDANCE_15_USD_PER_MILLION_TOKENS_SILENT
      : SEEDANCE_15_USD_PER_MILLION_TOKENS_WITH_AUDIO
  return (tokens / 1_000_000) * rate
}

export const SEEDANCE_15_FEATURE: GenerationFeatureConfig<
  typeof Seedance15GenerationInputSchema,
  'seedance-1-5'
> = {
  featureId: 'seedance-1-5',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'seedance-1-5',
  displayName: 'Seedance 1.5 Pro',
  description: 'nodeDesc.seedance15',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      firstFrame: 'handleDesc.firstFrame.seedance15',
      lastFrame: 'handleDesc.lastFrame.seedance15',
    },
    output: 'handleDesc.outputVideo.seedance15',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: PARAMS,
  falModels: {
    textToImage: SEEDANCE_15_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: SEEDANCE_15_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: Seedance15GenerationInputSchema,
  providerPayloadAdapter: 'seedance-1-5',
  inputRestrictions: {
    prompt: { maxLength: SEEDANCE_15_PROMPT_MAX_LENGTH },
  },
  getFalModelId(input) {
    return input.firstFrameAssetId
      ? SEEDANCE_15_FAL_MODEL_IMAGE_TO_VIDEO
      : SEEDANCE_15_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      resolution: input.resolution ?? SEEDANCE_15_DEFAULT_RESOLUTION,
      aspect_ratio: input.aspectRatio ?? SEEDANCE_15_DEFAULT_ASPECT_RATIO,
      duration: String(durationSeconds(input)),
      generate_audio: input.generateAudio !== false,
      camera_fixed: input.cameraFixed === true,
    }
    if (input.firstFrameAssetId) {
      return {
        ...base,
        firstFrameAssetId: input.firstFrameAssetId,
        ...(input.lastFrameAssetId && {
          lastFrameAssetId: input.lastFrameAssetId,
        }),
      }
    }
    return base
  },
  costInCredits(input) {
    return creditsFromUsd(seedance15Usd(input))
  },
  costInDollars(input) {
    return seedance15Usd(input)
  },
  getPriceScenarios() {
    const sample = seedance15Usd({
      resolution: '720p',
      aspectRatio: '16:9',
      duration: '5',
      generateAudio: true,
    })
    return [
      {
        labelKey: 'priceBreakdown.seedance15.withAudio',
        price: sample,
        omitCreditsSuffix: true,
      },
    ]
  },
}
