import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  RECAST_PRO_DURATION_MAX_SECONDS,
  RECAST_PRO_DURATION_MIN_SECONDS,
  RECAST_PRO_REF_IMAGES_MAX,
  RECAST_PRO_REF_IMAGES_MIN,
  RECAST_PRO_VIDEO_RESTRICTIONS,
} from './recast-fal-limits.js'
import { RECAST_PRO_USD_PER_SECOND, recastProCostInDollars } from './recast-pricing.js'

export const RECAST_PRO_FAL_MODEL = 'fal-ai/recast-pro'
export const RECAST_PRO_DEFAULT_RESOLUTION = '720p' as const
export const RecastProResolutions = ['480p', '720p', '1080p'] as const
export const RecastProResolutionSchema = z.enum(RecastProResolutions)

export const RecastProGenerationInputSchema = z
  .object({
    prompt: z.string().optional(),
    videoAssetId: z.string().uuid(),
    videoDurationSeconds: z.number().positive().optional(),
    referenceImageAssetIds: z
      .array(z.string().uuid())
      .min(RECAST_PRO_REF_IMAGES_MIN)
      .max(RECAST_PRO_REF_IMAGES_MAX),
    resolution: RecastProResolutionSchema.default(RECAST_PRO_DEFAULT_RESOLUTION),
    keepOriginalOutfit: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    const seconds = data.videoDurationSeconds
    if (seconds == null) return
    if (seconds < RECAST_PRO_DURATION_MIN_SECONDS || seconds > RECAST_PRO_DURATION_MAX_SECONDS) {
      ctx.addIssue({
        code: 'custom',
        path: ['videoDurationSeconds'],
        message: 'Recast Pro source video must be 5 to 45 seconds',
      })
    }
  })
export type RecastProGenerationInput = z.infer<typeof RecastProGenerationInputSchema>

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: RecastProResolutions,
    defaultOption: RECAST_PRO_DEFAULT_RESOLUTION,
  },
  {
    type: 'boolean',
    key: 'keepOriginalOutfit',
    label: 'paramLabel.recastKeepOriginalOutfit',
    booleanPresentation: 'toggle-inline',
    hintKey: 'paramHint.recastKeepOriginalOutfit',
  },
]

export function getRecastProModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.recastPro.duration',
      labelParams: {
        minSeconds: RECAST_PRO_DURATION_MIN_SECONDS,
        maxSeconds: RECAST_PRO_DURATION_MAX_SECONDS,
      },
    },
    {
      labelKey: 'modelLimitation.recastPro.references',
      labelParams: { minImages: RECAST_PRO_REF_IMAGES_MIN, maxImages: RECAST_PRO_REF_IMAGES_MAX },
    },
    { labelKey: 'modelLimitation.recastPro.promptNames' },
    { labelKey: 'modelLimitation.recastPro.soundKept' },
  ]
}

export const RECAST_PRO_FEATURE: GenerationFeatureConfig<
  typeof RecastProGenerationInputSchema,
  'recast-pro'
> = {
  featureId: 'recast-pro',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'recast-pro',
  displayName: 'Recast Pro',
  description: 'nodeDesc.recastPro',
  outputAssetType: 'video',
  requiresPrompt: false,
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.prompt.recastPro',
      video: 'handleDesc.video.recastPro',
      referenceImages: 'handleDesc.referenceImages.recastPro',
    },
    output: 'handleDesc.outputVideo.recastPro',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions() {
    return PARAMS
  },
  falModels: {
    textToImage: RECAST_PRO_FAL_MODEL,
    imageToImage: RECAST_PRO_FAL_MODEL,
  },
  generationInputSchema: RecastProGenerationInputSchema,
  providerPayloadAdapter: 'recast',
  inputRestrictions: {
    video: RECAST_PRO_VIDEO_RESTRICTIONS,
  },
  getModelLimitationItems: getRecastProModelLimitationItems,
  getFalModelId() {
    return RECAST_PRO_FAL_MODEL
  },
  buildFalPayload(input) {
    const prompt = input.prompt?.trim()
    return {
      ...(prompt ? { prompt } : {}),
      videoAssetId: input.videoAssetId,
      referenceImageAssetIds: input.referenceImageAssetIds,
      resolution: input.resolution ?? RECAST_PRO_DEFAULT_RESOLUTION,
      keep_original_outfit: input.keepOriginalOutfit === true,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return recastProCostInDollars(input)
  },
  getPriceScenarios() {
    return RecastProResolutions.map((resolution) => ({
      labelKey: 'priceBreakdown.recastPro.perSecond',
      labelParams: { resolution },
      price: RECAST_PRO_USD_PER_SECOND[resolution],
      priceIsPerSecondUsd: true,
    }))
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'videoAssetId',
      'referenceImageAssetIds',
      'resolution',
      'keepOriginalOutfit',
    ],
  },
}
