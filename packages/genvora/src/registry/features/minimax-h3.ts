import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
  PriceScenario,
} from '../types.js'
import {
  MINIMAX_REF_AUDIOS_MAX,
  MINIMAX_REF_IMAGES_MAX,
  MINIMAX_REF_VIDEOS_MAX,
} from './minimax-reference.js'

export const MINIMAX_H3_PROMPT_MAX_LENGTH = 50000
export const MINIMAX_H3_DURATION_MIN_SECONDS = 5
export const MINIMAX_H3_DURATION_MAX_SECONDS = 15
export const MINIMAX_H3_DEFAULT_DURATION = '10' as const
export const MINIMAX_H3_DEFAULT_ASPECT_RATIO = '9:16' as const
export const MINIMAX_H3_DEFAULT_RESOLUTION = '2K' as const
export const MINIMAX_H3_PROMPT_EXPANSION_MODE = 'balanced' as const
export const MINIMAX_H3_REF_IMAGES_INCLUDED = 5
export const MINIMAX_H3_EXTRA_REF_IMAGE_USD = 0.08

export const MINIMAX_H3_FAL_MODEL_TEXT_TO_VIDEO = 'minimax/h3/text-to-video'
export const MINIMAX_H3_FAL_MODEL_IMAGE_TO_VIDEO = 'minimax/h3/image-to-video'
export const MINIMAX_H3_FAL_MODEL_REFERENCE_TO_VIDEO =
  'minimax/h3/reference-to-video'

export const MinimaxH3Resolutions = ['480P', '768P', '2K', '4K'] as const
export const MinimaxH3ResolutionSchema = z.enum(MinimaxH3Resolutions)
export type MinimaxH3Resolution = z.infer<typeof MinimaxH3ResolutionSchema>

export const MinimaxH3AspectRatios = [
  '21:9',
  '16:9',
  '4:3',
  '1:1',
  '3:4',
  '9:16',
] as const
export const MinimaxH3AspectRatioSchema = z.enum(MinimaxH3AspectRatios)
export type MinimaxH3AspectRatio = z.infer<typeof MinimaxH3AspectRatioSchema>

export const MinimaxH3Durations = [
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
export const MinimaxH3DurationSchema = z.enum(MinimaxH3Durations)
export type MinimaxH3Duration = z.infer<typeof MinimaxH3DurationSchema>

const USD_PER_SECOND: Record<MinimaxH3Resolution, number> = {
  '480P': 0.05,
  '768P': 0.06,
  '2K': 0.13,
  '4K': 0.16,
}

export const MinimaxH3ParamsSchema = z.object({
  resolution: MinimaxH3ResolutionSchema.default(MINIMAX_H3_DEFAULT_RESOLUTION),
  aspectRatio: MinimaxH3AspectRatioSchema.default(
    MINIMAX_H3_DEFAULT_ASPECT_RATIO,
  ),
  duration: MinimaxH3DurationSchema.default(MINIMAX_H3_DEFAULT_DURATION),
})
export type MinimaxH3Params = z.infer<typeof MinimaxH3ParamsSchema>

const durationPreprocess = z.preprocess((val) => {
  if (typeof val === 'number' && Number.isFinite(val)) val = String(val)
  if (typeof val !== 'string') return val
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  return MinimaxH3Durations.includes(
    normalized as (typeof MinimaxH3Durations)[number],
  )
    ? normalized
    : MINIMAX_H3_DEFAULT_DURATION
}, MinimaxH3DurationSchema.default(MINIMAX_H3_DEFAULT_DURATION))

const aspectPreprocess = z.preprocess((val) => {
  if (val === 'auto' || val === 'adaptive' || val == null) {
    return MINIMAX_H3_DEFAULT_ASPECT_RATIO
  }
  return MinimaxH3AspectRatios.includes(
    val as (typeof MinimaxH3AspectRatios)[number],
  )
    ? val
    : MINIMAX_H3_DEFAULT_ASPECT_RATIO
}, MinimaxH3AspectRatioSchema.default(MINIMAX_H3_DEFAULT_ASPECT_RATIO))

const resolutionPreprocess = z.preprocess((val) => {
  return MinimaxH3Resolutions.includes(
    val as (typeof MinimaxH3Resolutions)[number],
  )
    ? val
    : MINIMAX_H3_DEFAULT_RESOLUTION
}, MinimaxH3ResolutionSchema.default(MINIMAX_H3_DEFAULT_RESOLUTION))

const uuidList = (max: number) => z.array(z.string().uuid()).max(max).optional()

export const MinimaxH3GenerationInputSchema = z
  .object({
    prompt: z.string().min(1).max(MINIMAX_H3_PROMPT_MAX_LENGTH),
    firstFrameAssetId: z.string().uuid().optional(),
    lastFrameAssetId: z.string().uuid().optional(),
    referenceImageAssetIds: uuidList(MINIMAX_REF_IMAGES_MAX),
    referenceVideoAssetIds: uuidList(MINIMAX_REF_VIDEOS_MAX),
    referenceAudioAssetIds: uuidList(MINIMAX_REF_AUDIOS_MAX),
    resolution: resolutionPreprocess,
    aspectRatio: aspectPreprocess,
    duration: durationPreprocess,
  })
  .superRefine((data, ctx) => {
    const hasFrame = Boolean(data.firstFrameAssetId || data.lastFrameAssetId)
    const hasRefs =
      (data.referenceImageAssetIds?.length ?? 0) > 0 ||
      (data.referenceVideoAssetIds?.length ?? 0) > 0 ||
      (data.referenceAudioAssetIds?.length ?? 0) > 0
    if (hasFrame && hasRefs) {
      ctx.addIssue({
        code: 'custom',
        path: ['referenceImageAssetIds'],
        message: 'Frames and references cannot be combined',
      })
    }
  })
export type MinimaxH3GenerationInput = z.infer<
  typeof MinimaxH3GenerationInputSchema
>

const RESOLUTION_PARAM: ParamDefinition = {
  type: 'select',
  key: 'resolution',
  label: 'paramLabel.resolution',
  options: MinimaxH3Resolutions,
}
const ASPECT_PARAM: ParamDefinition = {
  type: 'select',
  key: 'aspectRatio',
  label: 'paramLabel.aspectRatio',
  options: MinimaxH3AspectRatios,
}
const ASPECT_LOCKED: ParamDefinition = {
  type: 'select',
  key: 'aspectRatio',
  label: 'paramLabel.aspectRatioAutomatic',
  options: ['auto'],
  disabled: true,
}
const DURATION_PARAM: ParamDefinition = {
  type: 'select',
  key: 'duration',
  label: 'paramLabel.duration',
  options: MinimaxH3Durations,
}

const FRAME_HANDLES = ['firstFrame', 'lastFrame'] as const
const REF_HANDLES = [
  'referenceImages',
  'referenceVideos',
  'referenceAudios',
] as const

export const MINIMAX_H3_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
  ...REF_HANDLES.map((handleId) => ({
    handleId,
    visibleWhen: { noneConnected: [...FRAME_HANDLES] },
    connectBlockedWhenConnected: [...FRAME_HANDLES],
  })),
  ...FRAME_HANDLES.map((handleId) => ({
    handleId,
    visibleWhen: { noneConnected: [...REF_HANDLES] },
    connectBlockedWhenConnected: [...REF_HANDLES],
  })),
]

function durationSeconds(input: { duration?: string | number }): number {
  const parsed = Number.parseInt(
    String(input.duration ?? MINIMAX_H3_DEFAULT_DURATION),
    10,
  )
  if (
    parsed >= MINIMAX_H3_DURATION_MIN_SECONDS &&
    parsed <= MINIMAX_H3_DURATION_MAX_SECONDS
  ) {
    return parsed
  }
  return Number.parseInt(MINIMAX_H3_DEFAULT_DURATION, 10)
}

function resolutionOf(input: { resolution?: string }): MinimaxH3Resolution {
  return MinimaxH3Resolutions.includes(input.resolution as MinimaxH3Resolution)
    ? (input.resolution as MinimaxH3Resolution)
    : MINIMAX_H3_DEFAULT_RESOLUTION
}

function hasReferences(input: MinimaxH3GenerationInput): boolean {
  return (
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0 ||
    (input.referenceAudioAssetIds?.length ?? 0) > 0
  )
}

function hasFrame(input: MinimaxH3GenerationInput): boolean {
  return Boolean(input.firstFrameAssetId || input.lastFrameAssetId)
}

export function minimaxH3Usd(input: MinimaxH3GenerationInput): number {
  const base = durationSeconds(input) * USD_PER_SECOND[resolutionOf(input)]
  if (!hasReferences(input)) return base
  const extraImages = Math.max(
    0,
    (input.referenceImageAssetIds?.length ?? 0) -
      MINIMAX_H3_REF_IMAGES_INCLUDED,
  )
  return base + extraImages * MINIMAX_H3_EXTRA_REF_IMAGE_USD
}

export const MINIMAX_H3_FEATURE: GenerationFeatureConfig<
  typeof MinimaxH3GenerationInputSchema,
  'minimax-h3'
> = {
  featureId: 'minimax-h3',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'minimax-h3',
  displayName: 'MiniMax H3',
  description: 'nodeDesc.minimaxH3',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.minimaxH3',
      referenceVideos: 'handleDesc.referenceVideos.minimaxH3',
      referenceAudios: 'handleDesc.referenceAudios.minimaxH3',
      firstFrame: 'handleDesc.firstFrame.minimaxH3',
      lastFrame: 'handleDesc.lastFrame.minimaxH3',
    },
    output: 'handleDesc.outputVideo.minimaxH3',
  },
  dynamicInputRules: MINIMAX_H3_DYNAMIC_INPUT_RULES,
  paramDefinitions: [RESOLUTION_PARAM, ASPECT_PARAM, DURATION_PARAM],
  getParamDefinitions(context) {
    const input = context.input as MinimaxH3GenerationInput | undefined
    const lockAspect = input ? hasFrame(input) : false
    return [
      RESOLUTION_PARAM,
      lockAspect ? ASPECT_LOCKED : ASPECT_PARAM,
      DURATION_PARAM,
    ]
  },
  falModels: {
    textToImage: MINIMAX_H3_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: MINIMAX_H3_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: MinimaxH3GenerationInputSchema,
  providerPayloadAdapter: 'minimax-h3-max',
  inputRestrictions: {
    prompt: { maxLength: MINIMAX_H3_PROMPT_MAX_LENGTH },
  },
  getFalModelId(input) {
    if (hasReferences(input)) return MINIMAX_H3_FAL_MODEL_REFERENCE_TO_VIDEO
    if (hasFrame(input)) return MINIMAX_H3_FAL_MODEL_IMAGE_TO_VIDEO
    return MINIMAX_H3_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      duration: durationSeconds(input),
      resolution: resolutionOf(input),
      prompt_expansion_mode: MINIMAX_H3_PROMPT_EXPANSION_MODE,
    }
    if (hasReferences(input)) {
      return {
        ...base,
        aspect_ratio: input.aspectRatio ?? MINIMAX_H3_DEFAULT_ASPECT_RATIO,
        referenceImageAssetIds: input.referenceImageAssetIds,
        referenceVideoAssetIds: input.referenceVideoAssetIds,
        referenceAudioAssetIds: input.referenceAudioAssetIds,
      }
    }
    if (hasFrame(input)) {
      return {
        ...base,
        ...(input.firstFrameAssetId && {
          firstFrameAssetId: input.firstFrameAssetId,
        }),
        ...(input.lastFrameAssetId && {
          lastFrameAssetId: input.lastFrameAssetId,
        }),
      }
    }
    return {
      ...base,
      aspect_ratio: input.aspectRatio ?? MINIMAX_H3_DEFAULT_ASPECT_RATIO,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(minimaxH3Usd(input))
  },
  costInDollars(input) {
    return minimaxH3Usd(input)
  },
  getPriceScenarios(): PriceScenario[] {
    return MinimaxH3Resolutions.map((resolution) => ({
      labelKey: 'priceBreakdown.minimaxH3.perSecond',
      labelParams: { resolution },
      price: USD_PER_SECOND[resolution],
      priceIsPerSecondUsd: true,
    }))
  },
}
