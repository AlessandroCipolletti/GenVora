import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  H3_MAX_RECAST_DURATION_MAX_SECONDS,
  H3_MAX_RECAST_DURATION_MIN_SECONDS,
  H3_MAX_RECAST_FREE_TOKENS,
  H3_MAX_RECAST_MIN_SHOT_SECONDS,
  H3_MAX_RECAST_REF_IMAGES_MAX,
  H3_MAX_RECAST_REF_IMAGES_MIN,
  H3_MAX_RECAST_SHOT_MAX_SECONDS,
  H3_MAX_RECAST_TOKENS_PER_SECOND,
  H3_MAX_RECAST_USD_PER_1000_TOKENS,
  H3_MAX_RECAST_VIDEO_RESTRICTIONS,
} from './recast-fal-limits.js'
import { H3_MAX_RECAST_USD_PER_SECOND, h3MaxRecastCostInDollars } from './recast-pricing.js'

export const H3_MAX_RECAST_FAL_MODEL = 'minimax/h3-max/recast'
export const H3_MAX_RECAST_DEFAULT_RESOLUTION = '1080P' as const
export const H3MaxRecastResolutions = ['768P', '1080P'] as const
export const H3MaxRecastResolutionSchema = z.enum(H3MaxRecastResolutions)

const SeedPreprocess = z.preprocess((value) => {
  if (value == null || value === '') return undefined
  if (typeof value === 'number' && Number.isInteger(value)) return value
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return Number.parseInt(value.trim(), 10)
  return value
}, z.number().int().optional())

export const H3MaxRecastGenerationInputSchema = z
  .object({
    prompt: z.string().optional(),
    videoAssetId: z.string().uuid(),
    videoDurationSeconds: z.number().positive().optional(),
    referenceImageAssetIds: z
      .array(z.string().uuid())
      .min(H3_MAX_RECAST_REF_IMAGES_MIN)
      .max(H3_MAX_RECAST_REF_IMAGES_MAX),
    resolution: H3MaxRecastResolutionSchema.default(H3_MAX_RECAST_DEFAULT_RESOLUTION),
    enhanceRealism: z.boolean().default(false),
    seed: SeedPreprocess,
    shotCount: z.number().int().min(1).optional(),
  })
  .superRefine((data, ctx) => {
    const seconds = data.videoDurationSeconds
    if (seconds == null) return
    if (seconds < H3_MAX_RECAST_DURATION_MIN_SECONDS || seconds > H3_MAX_RECAST_DURATION_MAX_SECONDS) {
      ctx.addIssue({
        code: 'custom',
        path: ['videoDurationSeconds'],
        message: 'H3 Max Recast source video must be 5 to 30 seconds',
      })
    }
  })
export type H3MaxRecastGenerationInput = z.infer<typeof H3MaxRecastGenerationInputSchema>

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: H3MaxRecastResolutions,
    defaultOption: H3_MAX_RECAST_DEFAULT_RESOLUTION,
  },
  {
    type: 'boolean',
    key: 'enhanceRealism',
    label: 'paramLabel.h3MaxRecastEnhanceRealism',
    booleanPresentation: 'toggle-inline',
    hintKey: 'paramHint.h3MaxRecastEnhanceRealism',
  },
  {
    type: 'string',
    key: 'seed',
    label: 'paramLabel.seed',
    optional: true,
  },
  {
    type: 'number',
    key: 'shotCount',
    label: 'paramLabel.h3MaxRecastShotCount',
    min: 1,
    step: 1,
    optional: true,
    hintKey: 'paramHint.h3MaxRecastShotCount',
  },
]

export function getH3MaxRecastModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.h3MaxRecast.duration',
      labelParams: {
        minSeconds: H3_MAX_RECAST_DURATION_MIN_SECONDS,
        maxSeconds: H3_MAX_RECAST_DURATION_MAX_SECONDS,
        shotMaxSeconds: H3_MAX_RECAST_SHOT_MAX_SECONDS,
        minShotSeconds: H3_MAX_RECAST_MIN_SHOT_SECONDS,
      },
    },
    {
      labelKey: 'modelLimitation.h3MaxRecast.references',
      labelParams: { minImages: H3_MAX_RECAST_REF_IMAGES_MIN, maxImages: H3_MAX_RECAST_REF_IMAGES_MAX },
    },
    {
      labelKey: 'modelLimitation.h3MaxRecast.tokens',
      labelParams: {
        tokensPerSecond: H3_MAX_RECAST_TOKENS_PER_SECOND,
        freeTokens: H3_MAX_RECAST_FREE_TOKENS,
        usdPerThousand: H3_MAX_RECAST_USD_PER_1000_TOKENS,
      },
    },
    { labelKey: 'modelLimitation.h3MaxRecast.soundKept' },
  ]
}

export const H3_MAX_RECAST_FEATURE: GenerationFeatureConfig<
  typeof H3MaxRecastGenerationInputSchema,
  'h3-max-recast'
> = {
  featureId: 'h3-max-recast',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'h3-max-recast',
  displayName: 'H3 Max Recast',
  description: 'nodeDesc.h3MaxRecast',
  outputAssetType: 'video',
  requiresPrompt: false,
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt.h3MaxRecast',
      video: 'handleDesc.video.h3MaxRecast',
      referenceImages: 'handleDesc.referenceImages.h3MaxRecast',
    },
    output: 'handleDesc.outputVideo.h3MaxRecast',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions() {
    return PARAMS
  },
  falModels: {
    textToImage: H3_MAX_RECAST_FAL_MODEL,
    imageToImage: H3_MAX_RECAST_FAL_MODEL,
  },
  generationInputSchema: H3MaxRecastGenerationInputSchema,
  providerPayloadAdapter: 'recast',
  inputRestrictions: {
    video: H3_MAX_RECAST_VIDEO_RESTRICTIONS,
  },
  getModelLimitationItems: getH3MaxRecastModelLimitationItems,
  getFalModelId() {
    return H3_MAX_RECAST_FAL_MODEL
  },
  buildFalPayload(input) {
    const prompt = input.prompt?.trim()
    return {
      ...(prompt ? { prompt } : {}),
      videoAssetId: input.videoAssetId,
      referenceImageAssetIds: input.referenceImageAssetIds,
      resolution: input.resolution ?? H3_MAX_RECAST_DEFAULT_RESOLUTION,
      enhance_realism: input.enhanceRealism === true,
      ...(input.seed != null ? { seed: input.seed } : {}),
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return h3MaxRecastCostInDollars(input)
  },
  getPriceScenarios() {
    return [
      ...H3MaxRecastResolutions.map((resolution) => ({
        labelKey: 'priceBreakdown.h3MaxRecast.perSecond',
        labelParams: { resolution },
        price: H3_MAX_RECAST_USD_PER_SECOND[resolution],
        priceIsPerSecondUsd: true,
      })),
      {
        labelKey: 'priceBreakdown.h3MaxRecast.perThousandTokens',
        price: H3_MAX_RECAST_USD_PER_1000_TOKENS,
      },
    ]
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'videoAssetId',
      'referenceImageAssetIds',
      'resolution',
      'enhanceRealism',
      'seed',
      'shotCount',
    ],
  },
}
