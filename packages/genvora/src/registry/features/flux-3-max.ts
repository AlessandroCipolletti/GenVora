import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ModelLimitationItem,
  ParamDefinition,
} from '../types.js'
import {
  FLUX_3_MAX_DEFAULT_DURATION_SECONDS,
  FLUX_3_MAX_DURATION_MAX_SECONDS,
  FLUX_3_MAX_DURATION_MIN_SECONDS,
  FLUX_3_MAX_FPS,
  FLUX_3_MAX_KEYFRAMES_MAX,
  FLUX_3_MAX_KEYFRAMES_MIN,
  FLUX_3_MAX_PROMPT_MIN_LENGTH,
  flux3MaxMaxFrameIndex,
} from './flux-3-max-fal-limits.js'
import {
  FLUX_3_MAX_USD_PER_SECOND,
  type Flux3MaxResolution,
  flux3MaxUsdPerSecond,
} from './flux-3-max-pricing.js'

export const FLUX_3_MAX_FAL_TEXT_TO_VIDEO = 'blackforestlabs/flux-3-max/text-to-video' as const
export const FLUX_3_MAX_FAL_IMAGE_TO_VIDEO = 'blackforestlabs/flux-3-max/image-to-video' as const
export const FLUX_3_MAX_FAL_KEYFRAMES_TO_VIDEO = 'blackforestlabs/flux-3-max/keyframes-to-video' as const

export const FLUX_3_MAX_DEFAULT_DURATION = '5' as const
export const FLUX_3_MAX_DEFAULT_RESOLUTION = '720p' as const
export const FLUX_3_MAX_DEFAULT_ASPECT_RATIO = 'auto' as const
export const FLUX_3_MAX_DEFAULT_REASONING = 'high' as const
export const FLUX_3_MAX_DEFAULT_GENERATE_AUDIO = true

export const Flux3MaxDurations = [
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
  '16',
  '17',
  '18',
  '19',
  '20',
] as const
export type Flux3MaxDuration = (typeof Flux3MaxDurations)[number]
export const Flux3MaxDurationSchema = z.enum(Flux3MaxDurations)

export const Flux3MaxResolutions = ['720p', '1080p', '2K', '4K'] as const
export const Flux3MaxResolutionSchema = z.enum(Flux3MaxResolutions)

export const Flux3MaxAspectRatios = ['auto', '21:9', '2:1', '16:9', '4:3', '1:1', '3:4', '9:16'] as const
export const Flux3MaxAspectRatioSchema = z.enum(Flux3MaxAspectRatios)

export const Flux3MaxReasoningLevels = ['low', 'high'] as const
export const Flux3MaxReasoningSchema = z.enum(Flux3MaxReasoningLevels)

const DurationPreprocess = z.preprocess((value) => {
  if (typeof value === 'number' && Number.isInteger(value)) return String(value)
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  return trimmed.endsWith('s') ? trimmed.slice(0, -1) : trimmed
}, Flux3MaxDurationSchema.default(FLUX_3_MAX_DEFAULT_DURATION))

function safeInteger(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!/^-?\d+$/.test(trimmed)) return undefined
  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) ? parsed : undefined
}

const SeedPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  return safeInteger(value) ?? value
}, z.number().int().optional())

const FrameIndexPreprocess = z.preprocess((value) => safeInteger(value) ?? value, z.number().int().min(0))

export const Flux3MaxKeyframeSchema = z.object({
  imageAssetId: z.string().uuid(),
  frameIndex: FrameIndexPreprocess,
})

export const Flux3MaxGenerationInputSchema = z
  .object({
    prompt: z.string().min(FLUX_3_MAX_PROMPT_MIN_LENGTH),
    firstFrameAssetId: z.string().uuid().optional(),
    lastFrameAssetId: z.string().uuid().optional(),
    keyframes: z.array(Flux3MaxKeyframeSchema).min(FLUX_3_MAX_KEYFRAMES_MIN).max(FLUX_3_MAX_KEYFRAMES_MAX).optional(),
    duration: DurationPreprocess,
    resolution: Flux3MaxResolutionSchema.default(FLUX_3_MAX_DEFAULT_RESOLUTION),
    aspectRatio: Flux3MaxAspectRatioSchema.default(FLUX_3_MAX_DEFAULT_ASPECT_RATIO),
    reasoningLevel: Flux3MaxReasoningSchema.default(FLUX_3_MAX_DEFAULT_REASONING),
    generateAudio: z.boolean().default(FLUX_3_MAX_DEFAULT_GENERATE_AUDIO),
    seed: SeedPreprocess,
  })
  .superRefine((data, ctx) => {
    const keyframes = data.keyframes ?? []
    if (keyframes.length > 0 && (data.firstFrameAssetId || data.lastFrameAssetId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['keyframes'],
        message: 'Keyframes cannot be combined with a start or end frame',
      })
    }
    if (data.lastFrameAssetId && !data.firstFrameAssetId) {
      ctx.addIssue({
        code: 'custom',
        path: ['lastFrameAssetId'],
        message: 'An end frame requires a start frame',
      })
    }
    const seen = new Set<number>()
    const maxIndex = flux3MaxMaxFrameIndex(flux3MaxDurationSeconds(data.duration))
    for (const [index, keyframe] of keyframes.entries()) {
      if (keyframe.frameIndex > maxIndex) {
        ctx.addIssue({
          code: 'custom',
          path: ['keyframes', index, 'frameIndex'],
          message: `Frame index must be at most duration times ${FLUX_3_MAX_FPS}`,
        })
      }
      if (seen.has(keyframe.frameIndex)) {
        ctx.addIssue({
          code: 'custom',
          path: ['keyframes', index, 'frameIndex'],
          message: 'Keyframe frame indexes must be unique',
        })
      }
      seen.add(keyframe.frameIndex)
    }
  })
export type Flux3MaxGenerationInput = z.infer<typeof Flux3MaxGenerationInputSchema>

export type Flux3MaxMode = 'text-to-video' | 'image-to-video' | 'keyframes-to-video'

export function flux3MaxMode(input: {
  firstFrameAssetId?: string
  lastFrameAssetId?: string
  keyframes?: readonly unknown[]
}): Flux3MaxMode {
  if ((input.keyframes?.length ?? 0) > 0) return 'keyframes-to-video'
  if (input.firstFrameAssetId || input.lastFrameAssetId) return 'image-to-video'
  return 'text-to-video'
}

export function flux3MaxModelId(mode: Flux3MaxMode): string {
  if (mode === 'keyframes-to-video') return FLUX_3_MAX_FAL_KEYFRAMES_TO_VIDEO
  if (mode === 'image-to-video') return FLUX_3_MAX_FAL_IMAGE_TO_VIDEO
  return FLUX_3_MAX_FAL_TEXT_TO_VIDEO
}

export function flux3MaxDurationSeconds(duration: string | number | undefined): number {
  const parsed = typeof duration === 'number' ? duration : Number.parseInt(String(duration ?? FLUX_3_MAX_DEFAULT_DURATION), 10)
  if (
    Number.isInteger(parsed) &&
    parsed >= FLUX_3_MAX_DURATION_MIN_SECONDS &&
    parsed <= FLUX_3_MAX_DURATION_MAX_SECONDS
  ) {
    return parsed
  }
  return FLUX_3_MAX_DEFAULT_DURATION_SECONDS
}

export function flux3MaxResolutionOf(resolution: string | undefined): Flux3MaxResolution {
  return Flux3MaxResolutions.includes(resolution as Flux3MaxResolution)
    ? (resolution as Flux3MaxResolution)
    : FLUX_3_MAX_DEFAULT_RESOLUTION
}

export function flux3MaxCostInDollars(input: { duration?: string | number; resolution?: string }): number {
  return flux3MaxDurationSeconds(input.duration) * flux3MaxUsdPerSecond(flux3MaxResolutionOf(input.resolution))
}

const DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  {
    handleId: 'firstFrame',
    visibleWhen: { noneConnected: ['keyframes'] },
    connectBlockedWhenConnected: ['keyframes'],
  },
  {
    handleId: 'lastFrame',
    visibleWhen: { allConnected: ['firstFrame'], noneConnected: ['keyframes'] },
    connectBlockedWhenConnected: ['keyframes'],
  },
  {
    handleId: 'keyframes',
    visibleWhen: { noneConnected: ['firstFrame', 'lastFrame'] },
    connectBlockedWhenConnected: ['firstFrame', 'lastFrame'],
  },
]

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Flux3MaxDurations,
    defaultOption: FLUX_3_MAX_DEFAULT_DURATION,
    searchable: true,
  },
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: Flux3MaxResolutions,
    defaultOption: FLUX_3_MAX_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'aspectRatio',
    label: 'paramLabel.aspectRatio',
    options: Flux3MaxAspectRatios,
    defaultOption: FLUX_3_MAX_DEFAULT_ASPECT_RATIO,
  },
  {
    type: 'select',
    key: 'reasoningLevel',
    label: 'paramLabel.reasoningLevel',
    options: Flux3MaxReasoningLevels,
    defaultOption: FLUX_3_MAX_DEFAULT_REASONING,
  },
  {
    type: 'boolean',
    key: 'generateAudio',
    label: 'paramLabel.generateAudio',
    booleanPresentation: 'toggle-inline',
  },
  {
    type: 'string',
    key: 'seed',
    label: 'paramLabel.seed',
    optional: true,
  },
]

export function getFlux3MaxModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.flux3Max.durationRange',
      labelParams: {
        minSeconds: FLUX_3_MAX_DURATION_MIN_SECONDS,
        maxSeconds: FLUX_3_MAX_DURATION_MAX_SECONDS,
      },
    },
    {
      labelKey: 'modelLimitation.flux3Max.keyframes',
      labelParams: {
        maxKeyframes: FLUX_3_MAX_KEYFRAMES_MAX,
        fps: FLUX_3_MAX_FPS,
      },
    },
    { labelKey: 'modelLimitation.flux3Max.endFrame' },
    { labelKey: 'modelLimitation.flux3Max.upscale' },
    { labelKey: 'modelLimitation.flux3Max.imageFormats' },
    { labelKey: 'modelLimitation.flux3Max.audioOptional' },
  ]
}

function sharedPayload(input: Flux3MaxGenerationInput): Record<string, unknown> {
  return {
    prompt: input.prompt,
    duration: flux3MaxDurationSeconds(input.duration),
    resolution: input.resolution,
    aspect_ratio: input.aspectRatio,
    reasoning_level: input.reasoningLevel,
    generate_audio: input.generateAudio,
    ...(input.seed != null ? { seed: input.seed } : {}),
  }
}

export const FLUX_3_MAX_FEATURE: GenerationFeatureConfig<typeof Flux3MaxGenerationInputSchema, 'flux-3-max'> = {
  featureId: 'flux-3-max',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'flux-3-max',
  displayName: 'FLUX 3 Max',
  description: 'nodeDesc.flux3Max',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo.flux3Max',
      firstFrame: 'handleDesc.firstFrame.flux3Max',
      lastFrame: 'handleDesc.lastFrame.flux3Max',
      keyframes: 'handleDesc.keyframes.flux3Max',
    },
    output: 'handleDesc.outputVideo.flux3Max',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: PARAMS,
  getParamDefinitions() {
    return PARAMS
  },
  falModels: {
    textToImage: FLUX_3_MAX_FAL_TEXT_TO_VIDEO,
    imageToImage: FLUX_3_MAX_FAL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: Flux3MaxGenerationInputSchema,
  providerPayloadAdapter: 'flux-3-max',
  inputRestrictions: {
    prompt: { minLength: FLUX_3_MAX_PROMPT_MIN_LENGTH },
  },
  getModelLimitationItems: getFlux3MaxModelLimitationItems,
  getFalModelId(input) {
    return flux3MaxModelId(flux3MaxMode(input))
  },
  buildFalPayload(input) {
    const mode = flux3MaxMode(input)
    const base = sharedPayload(input)
    if (mode === 'image-to-video') {
      return {
        ...base,
        firstFrameAssetId: input.firstFrameAssetId,
        ...(input.lastFrameAssetId ? { lastFrameAssetId: input.lastFrameAssetId } : {}),
      }
    }
    if (mode === 'keyframes-to-video') {
      return {
        ...base,
        keyframes: (input.keyframes ?? []).map((keyframe) => ({
          imageAssetId: keyframe.imageAssetId,
          frameIndex: keyframe.frameIndex,
        })),
      }
    }
    return base
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return flux3MaxCostInDollars(input)
  },
  getPriceScenarios() {
    return Flux3MaxResolutions.map((resolution) => ({
      labelKey: 'priceBreakdown.flux3Max.perSecond',
      labelParams: { resolution },
      price: FLUX_3_MAX_USD_PER_SECOND[resolution],
      priceIsPerSecondUsd: true,
    }))
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'firstFrameAssetId',
      'lastFrameAssetId',
      'keyframes',
      'duration',
      'resolution',
      'aspectRatio',
      'reasoningLevel',
      'generateAudio',
      'seed',
    ],
  },
}
