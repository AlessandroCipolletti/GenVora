import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
} from '../types.js'
import {
  MINIMAX_REF_AUDIOS_MAX,
  MINIMAX_REF_IMAGES_MAX,
  MINIMAX_REF_VIDEOS_MAX,
} from './minimax-reference.js'

export const MINIMAX_H3_MAX_DEFAULT_ASPECT_RATIO = '9:16' as const
export const MINIMAX_H3_MAX_DEFAULT_DURATION = '10' as const
export const MINIMAX_H3_MAX_PROMPT_MAX_LENGTH = 50000
export const MINIMAX_H3_MAX_DURATION_MIN_SECONDS = 5
export const MINIMAX_H3_MAX_DURATION_MAX_SECONDS = 15
/** Default resolution. Existing graphs stay on 768P and the regular $0.08/s rate. */
export const MINIMAX_H3_MAX_RESOLUTION = '768P' as const
export const MINIMAX_H3_MAX_PROMPT_EXPANSION_MODE = 'balanced' as const
export const MINIMAX_H3_MAX_FAL_MODEL_TEXT_TO_VIDEO =
  'minimax/h3-max/text-to-video'
export const MINIMAX_H3_MAX_FAL_MODEL_IMAGE_TO_VIDEO =
  'minimax/h3-max/image-to-video'
export const MINIMAX_H3_MAX_FAL_MODEL_REFERENCE_TO_VIDEO =
  'minimax/h3-max/reference-to-video'
export const MINIMAX_H3_MAX_REF_IMAGES_INCLUDED = 4
export const MINIMAX_H3_MAX_EXTRA_SQUARE_IMAGE_USD = 0.02048

/** Regular fal.ai 768P rate. Kept for callers that still read the default rate. */
export const MINIMAX_H3_MAX_USD_PER_SECOND = 0.08

export const MinimaxH3MaxResolutions = ['480P', '768P', '1080P'] as const
export const MinimaxH3MaxResolutionSchema = z.enum(MinimaxH3MaxResolutions)
export type MinimaxH3MaxResolution = z.infer<
  typeof MinimaxH3MaxResolutionSchema
>

const USD_PER_SECOND: Record<MinimaxH3MaxResolution, number> = {
  '480P': 0.05,
  '768P': 0.08,
  '1080P': 0.16,
}

export const MinimaxH3MaxAspectRatios = [
  '21:9',
  '16:9',
  '4:3',
  '1:1',
  '3:4',
  '9:16',
] as const
export const MinimaxH3MaxAspectRatioSchema = z.enum(MinimaxH3MaxAspectRatios)
export type MinimaxH3MaxAspectRatio = z.infer<
  typeof MinimaxH3MaxAspectRatioSchema
>

export const MinimaxH3MaxDurations = [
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
export const MinimaxH3MaxDurationSchema = z.enum(MinimaxH3MaxDurations)
export type MinimaxH3MaxDuration = z.infer<typeof MinimaxH3MaxDurationSchema>

export const MinimaxH3MaxParamsSchema = z.object({
  resolution: MinimaxH3MaxResolutionSchema.default(MINIMAX_H3_MAX_RESOLUTION),
  aspectRatio: MinimaxH3MaxAspectRatioSchema.default(
    MINIMAX_H3_MAX_DEFAULT_ASPECT_RATIO,
  ),
  duration: MinimaxH3MaxDurationSchema.default(MINIMAX_H3_MAX_DEFAULT_DURATION),
})
export type MinimaxH3MaxParams = z.infer<typeof MinimaxH3MaxParamsSchema>

const MinimaxH3MaxDurationPreprocess = z.preprocess((val) => {
  if (typeof val === 'number' && Number.isFinite(val)) {
    val = String(val)
  }
  if (typeof val !== 'string') {
    return val
  }
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  return MinimaxH3MaxDurations.includes(
    normalized as (typeof MinimaxH3MaxDurations)[number],
  )
    ? normalized
    : MINIMAX_H3_MAX_DEFAULT_DURATION
}, MinimaxH3MaxDurationSchema.default(MINIMAX_H3_MAX_DEFAULT_DURATION))

const MinimaxH3MaxAspectRatioPreprocess = z.preprocess((val) => {
  if (
    val === 'auto' ||
    val === 'adaptive' ||
    val === undefined ||
    val === null
  ) {
    return MINIMAX_H3_MAX_DEFAULT_ASPECT_RATIO
  }
  return MinimaxH3MaxAspectRatios.includes(
    val as (typeof MinimaxH3MaxAspectRatios)[number],
  )
    ? val
    : MINIMAX_H3_MAX_DEFAULT_ASPECT_RATIO
}, MinimaxH3MaxAspectRatioSchema.default(MINIMAX_H3_MAX_DEFAULT_ASPECT_RATIO))

const MinimaxH3MaxResolutionPreprocess = z.preprocess((val) => {
  return MinimaxH3MaxResolutions.includes(
    val as (typeof MinimaxH3MaxResolutions)[number],
  )
    ? val
    : MINIMAX_H3_MAX_RESOLUTION
}, MinimaxH3MaxResolutionSchema.default(MINIMAX_H3_MAX_RESOLUTION))

const uuidList = (max: number) => z.array(z.string().uuid()).max(max).optional()

export const MinimaxH3MaxGenerationInputSchema = z
  .object({
    prompt: z.string().min(1).max(MINIMAX_H3_MAX_PROMPT_MAX_LENGTH),
    firstFrameAssetId: z.string().uuid().optional(),
    lastFrameAssetId: z.string().uuid().optional(),
    referenceImageAssetIds: uuidList(MINIMAX_REF_IMAGES_MAX),
    referenceVideoAssetIds: uuidList(MINIMAX_REF_VIDEOS_MAX),
    referenceAudioAssetIds: uuidList(MINIMAX_REF_AUDIOS_MAX),
    resolution: MinimaxH3MaxResolutionPreprocess,
    aspectRatio: MinimaxH3MaxAspectRatioPreprocess,
    duration: MinimaxH3MaxDurationPreprocess,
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
export type MinimaxH3MaxGenerationInput = z.infer<
  typeof MinimaxH3MaxGenerationInputSchema
>

const RESOLUTION_PARAM: ParamDefinition = {
  type: 'select',
  key: 'resolution',
  label: 'paramLabel.resolution',
  options: MinimaxH3MaxResolutions,
}
const ASPECT_PARAM: ParamDefinition = {
  type: 'select',
  key: 'aspectRatio',
  label: 'paramLabel.aspectRatio',
  options: MinimaxH3MaxAspectRatios,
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
  options: MinimaxH3MaxDurations,
}

const FRAME_HANDLES = ['firstFrame', 'lastFrame'] as const
const REF_HANDLES = [
  'referenceImages',
  'referenceVideos',
  'referenceAudios',
] as const

export const MINIMAX_H3_MAX_DYNAMIC_INPUT_RULES: DynamicInputRule[] = [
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

function getDurationSeconds(input: { duration?: string | number }): number {
  const parsed = Number.parseInt(
    String(input.duration ?? MINIMAX_H3_MAX_DEFAULT_DURATION),
    10,
  )
  if (
    Number.isFinite(parsed) &&
    parsed >= MINIMAX_H3_MAX_DURATION_MIN_SECONDS &&
    parsed <= MINIMAX_H3_MAX_DURATION_MAX_SECONDS
  ) {
    return parsed
  }
  return Number.parseInt(MINIMAX_H3_MAX_DEFAULT_DURATION, 10)
}

function resolutionOf(input: { resolution?: string }): MinimaxH3MaxResolution {
  return MinimaxH3MaxResolutions.includes(
    input.resolution as MinimaxH3MaxResolution,
  )
    ? (input.resolution as MinimaxH3MaxResolution)
    : MINIMAX_H3_MAX_RESOLUTION
}

function hasReferences(input: MinimaxH3MaxGenerationInput): boolean {
  return (
    (input.referenceImageAssetIds?.length ?? 0) > 0 ||
    (input.referenceVideoAssetIds?.length ?? 0) > 0 ||
    (input.referenceAudioAssetIds?.length ?? 0) > 0
  )
}

function hasFrame(input: MinimaxH3MaxGenerationInput): boolean {
  return Boolean(input.firstFrameAssetId || input.lastFrameAssetId)
}

export function minimaxH3MaxUsd(input: MinimaxH3MaxGenerationInput): number {
  const base = getDurationSeconds(input) * USD_PER_SECOND[resolutionOf(input)]
  if (!hasReferences(input)) return base
  const extraImages = Math.max(
    0,
    (input.referenceImageAssetIds?.length ?? 0) -
      MINIMAX_H3_MAX_REF_IMAGES_INCLUDED,
  )
  return base + extraImages * MINIMAX_H3_MAX_EXTRA_SQUARE_IMAGE_USD
}

export const MINIMAX_H3_MAX_FEATURE: GenerationFeatureConfig<
  typeof MinimaxH3MaxGenerationInputSchema,
  'minimax-h3-max'
> = {
  featureId: 'minimax-h3-max',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'minimax-h3-max',
  displayName: 'MiniMax H3 Max',
  description: 'nodeDesc.minimaxH3Max',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      referenceImages: 'handleDesc.referenceImages.minimaxH3Max',
      referenceVideos: 'handleDesc.referenceVideos.minimaxH3Max',
      referenceAudios: 'handleDesc.referenceAudios.minimaxH3Max',
      firstFrame: 'handleDesc.firstFrame.minimaxH3Max',
      lastFrame: 'handleDesc.lastFrame.minimaxH3Max',
    },
    output: 'handleDesc.outputVideo.minimaxH3Max',
  },
  dynamicInputRules: MINIMAX_H3_MAX_DYNAMIC_INPUT_RULES,
  paramDefinitions: [RESOLUTION_PARAM, ASPECT_PARAM, DURATION_PARAM],
  getParamDefinitions(context) {
    const input = context.input as MinimaxH3MaxGenerationInput | undefined
    const lockAspect = input ? hasFrame(input) : false
    return [
      RESOLUTION_PARAM,
      lockAspect ? ASPECT_LOCKED : ASPECT_PARAM,
      DURATION_PARAM,
    ]
  },
  falModels: {
    textToImage: MINIMAX_H3_MAX_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: MINIMAX_H3_MAX_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: MinimaxH3MaxGenerationInputSchema,
  providerPayloadAdapter: 'minimax-h3-max',
  inputRestrictions: {
    prompt: { maxLength: MINIMAX_H3_MAX_PROMPT_MAX_LENGTH },
  },
  getFalModelId(input) {
    if (hasReferences(input)) return MINIMAX_H3_MAX_FAL_MODEL_REFERENCE_TO_VIDEO
    if (hasFrame(input)) return MINIMAX_H3_MAX_FAL_MODEL_IMAGE_TO_VIDEO
    return MINIMAX_H3_MAX_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      duration: getDurationSeconds(input),
      resolution: resolutionOf(input),
      prompt_expansion_mode: MINIMAX_H3_MAX_PROMPT_EXPANSION_MODE,
    }
    if (hasReferences(input)) {
      return {
        ...base,
        aspect_ratio: input.aspectRatio ?? MINIMAX_H3_MAX_DEFAULT_ASPECT_RATIO,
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
      aspect_ratio: input.aspectRatio ?? MINIMAX_H3_MAX_DEFAULT_ASPECT_RATIO,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(minimaxH3MaxUsd(input))
  },
  costInDollars(input) {
    return minimaxH3MaxUsd(input)
  },
  getPriceScenarios() {
    return MinimaxH3MaxResolutions.map((resolution) => ({
      labelKey: 'priceBreakdown.minimaxH3Max.perSecond',
      labelParams: { resolution },
      price: USD_PER_SECOND[resolution],
      priceIsPerSecondUsd: true,
    }))
  },
}
