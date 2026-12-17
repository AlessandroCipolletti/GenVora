import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  DynamicInputRule,
  GenerationFeatureConfig,
  ParamDefinition,
} from '../types.js'

export const MINIMAX_H3_MAX_TURBO_PROMPT_MAX_LENGTH = 50000
export const MINIMAX_H3_MAX_TURBO_DEFAULT_DURATION = '10' as const
export const MINIMAX_H3_MAX_TURBO_DEFAULT_ASPECT_RATIO = '9:16' as const
export const MINIMAX_H3_MAX_TURBO_DEFAULT_RESOLUTION = '768P' as const
export const MINIMAX_H3_MAX_TURBO_PROMPT_EXPANSION_MODE = 'balanced' as const
export const MINIMAX_H3_MAX_TURBO_FAL_MODEL_TEXT_TO_VIDEO =
  'minimax/h3-max-turbo/text-to-video'
export const MINIMAX_H3_MAX_TURBO_FAL_MODEL_IMAGE_TO_VIDEO =
  'minimax/h3-max-turbo/image-to-video'

export const MinimaxH3MaxTurboResolutions = ['480P', '768P', '1080P'] as const
export const MinimaxH3MaxTurboResolutionSchema = z.enum(
  MinimaxH3MaxTurboResolutions,
)
export type MinimaxH3MaxTurboResolution = z.infer<
  typeof MinimaxH3MaxTurboResolutionSchema
>

export const MinimaxH3MaxTurboAspectRatios = [
  '21:9',
  '16:9',
  '4:3',
  '1:1',
  '3:4',
  '9:16',
] as const
export const MinimaxH3MaxTurboAspectRatioSchema = z.enum(
  MinimaxH3MaxTurboAspectRatios,
)

export const MinimaxH3MaxTurboDurations = [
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
export const MinimaxH3MaxTurboDurationSchema = z.enum(
  MinimaxH3MaxTurboDurations,
)

const USD_PER_SECOND: Record<MinimaxH3MaxTurboResolution, number> = {
  '480P': 0.025,
  '768P': 0.04,
  '1080P': 0.08,
}

export const MinimaxH3MaxTurboParamsSchema = z.object({
  resolution: MinimaxH3MaxTurboResolutionSchema.default(
    MINIMAX_H3_MAX_TURBO_DEFAULT_RESOLUTION,
  ),
  aspectRatio: MinimaxH3MaxTurboAspectRatioSchema.default(
    MINIMAX_H3_MAX_TURBO_DEFAULT_ASPECT_RATIO,
  ),
  duration: MinimaxH3MaxTurboDurationSchema.default(
    MINIMAX_H3_MAX_TURBO_DEFAULT_DURATION,
  ),
})
export type MinimaxH3MaxTurboParams = z.infer<
  typeof MinimaxH3MaxTurboParamsSchema
>

export const MinimaxH3MaxTurboGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(MINIMAX_H3_MAX_TURBO_PROMPT_MAX_LENGTH),
  firstFrameAssetId: z.string().uuid().optional(),
  lastFrameAssetId: z.string().uuid().optional(),
  resolution: MinimaxH3MaxTurboResolutionSchema.default(
    MINIMAX_H3_MAX_TURBO_DEFAULT_RESOLUTION,
  ),
  aspectRatio: MinimaxH3MaxTurboAspectRatioSchema.default(
    MINIMAX_H3_MAX_TURBO_DEFAULT_ASPECT_RATIO,
  ),
  duration: MinimaxH3MaxTurboDurationSchema.default(
    MINIMAX_H3_MAX_TURBO_DEFAULT_DURATION,
  ),
})
export type MinimaxH3MaxTurboGenerationInput = z.infer<
  typeof MinimaxH3MaxTurboGenerationInputSchema
>

const RESOLUTION_PARAM: ParamDefinition = {
  type: 'select',
  key: 'resolution',
  label: 'paramLabel.resolution',
  options: MinimaxH3MaxTurboResolutions,
}
const ASPECT_PARAM: ParamDefinition = {
  type: 'select',
  key: 'aspectRatio',
  label: 'paramLabel.aspectRatio',
  options: MinimaxH3MaxTurboAspectRatios,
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
  options: MinimaxH3MaxTurboDurations,
}

const DYNAMIC_INPUT_RULES: DynamicInputRule[] = []

function durationSeconds(input: { duration?: string }): number {
  const parsed = Number.parseInt(
    String(input.duration ?? MINIMAX_H3_MAX_TURBO_DEFAULT_DURATION),
    10,
  )
  return parsed >= 5 && parsed <= 15 ? parsed : 10
}

function resolutionOf(input: {
  resolution?: string
}): MinimaxH3MaxTurboResolution {
  return MinimaxH3MaxTurboResolutions.includes(
    input.resolution as MinimaxH3MaxTurboResolution,
  )
    ? (input.resolution as MinimaxH3MaxTurboResolution)
    : MINIMAX_H3_MAX_TURBO_DEFAULT_RESOLUTION
}

function hasFrame(input: MinimaxH3MaxTurboGenerationInput): boolean {
  return Boolean(input.firstFrameAssetId || input.lastFrameAssetId)
}

export const MINIMAX_H3_MAX_TURBO_FEATURE: GenerationFeatureConfig<
  typeof MinimaxH3MaxTurboGenerationInputSchema,
  'minimax-h3-max-turbo'
> = {
  featureId: 'minimax-h3-max-turbo',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'minimax-h3-max-turbo',
  displayName: 'MiniMax H3 Max Turbo',
  description: 'nodeDesc.minimaxH3MaxTurbo',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      firstFrame: 'handleDesc.firstFrame.minimaxH3MaxTurbo',
      lastFrame: 'handleDesc.lastFrame.minimaxH3MaxTurbo',
    },
    output: 'handleDesc.outputVideo.minimaxH3MaxTurbo',
  },
  dynamicInputRules: DYNAMIC_INPUT_RULES,
  paramDefinitions: [RESOLUTION_PARAM, ASPECT_PARAM, DURATION_PARAM],
  getParamDefinitions(context) {
    const input = context.input as MinimaxH3MaxTurboGenerationInput | undefined
    const lockAspect = input ? hasFrame(input) : false
    return [
      RESOLUTION_PARAM,
      lockAspect ? ASPECT_LOCKED : ASPECT_PARAM,
      DURATION_PARAM,
    ]
  },
  falModels: {
    textToImage: MINIMAX_H3_MAX_TURBO_FAL_MODEL_TEXT_TO_VIDEO,
    imageToImage: MINIMAX_H3_MAX_TURBO_FAL_MODEL_IMAGE_TO_VIDEO,
  },
  generationInputSchema: MinimaxH3MaxTurboGenerationInputSchema,
  providerPayloadAdapter: 'minimax-h3-max',
  inputRestrictions: {
    prompt: { maxLength: MINIMAX_H3_MAX_TURBO_PROMPT_MAX_LENGTH },
  },
  getFalModelId(input) {
    return hasFrame(input)
      ? MINIMAX_H3_MAX_TURBO_FAL_MODEL_IMAGE_TO_VIDEO
      : MINIMAX_H3_MAX_TURBO_FAL_MODEL_TEXT_TO_VIDEO
  },
  buildFalPayload(input) {
    const base: Record<string, unknown> = {
      prompt: input.prompt,
      duration: durationSeconds(input),
      resolution: resolutionOf(input),
      prompt_expansion_mode: MINIMAX_H3_MAX_TURBO_PROMPT_EXPANSION_MODE,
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
      aspect_ratio:
        input.aspectRatio ?? MINIMAX_H3_MAX_TURBO_DEFAULT_ASPECT_RATIO,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return durationSeconds(input) * USD_PER_SECOND[resolutionOf(input)]
  },
  getPriceScenarios() {
    return MinimaxH3MaxTurboResolutions.map((resolution) => ({
      labelKey: 'priceBreakdown.minimaxH3MaxTurbo.perSecond',
      labelParams: { resolution },
      price: USD_PER_SECOND[resolution],
      priceIsPerSecondUsd: true,
    }))
  },
}
