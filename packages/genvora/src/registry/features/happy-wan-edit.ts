import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition, PriceScenario } from '../types.js'
import {
  HAPPY_WAN_EDIT_REF_VIDEOS_MAX,
  HAPPY_WAN_PROMPT_MAX_LENGTH,
  HAPPY_WAN_REF_AUDIOS_MAX,
  HAPPY_WAN_REF_IMAGES_MAX,
  HAPPY_WAN_REF_TOTAL_MAX_SECONDS,
  HAPPY_WAN_VIDEO_INPUT_RESTRICTIONS,
} from './happy-wan-fal-limits.js'
import { HAPPY_WAN_USD_PER_SECOND, happyWanUsdPerSecond } from './happy-wan-pricing.js'
import {
  HAPPY_WAN_DEFAULT_RESOLUTION,
  HappyWanResolutions,
  HappyWanResolutionSchema,
  happyWanResolutionOf,
} from './happy-wan.js'

export const HAPPY_WAN_EDIT_FAL_MODEL = 'alibaba/happy-wan/edit-video'

const promptSchema = z
  .string()
  .min(1)
  .max(HAPPY_WAN_PROMPT_MAX_LENGTH)
  .refine((value) => /\S/.test(value))

export const HappyWanEditGenerationInputSchema = z.object({
  prompt: promptSchema,
  videoAssetId: z.string().uuid(),
  referenceImageAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_REF_IMAGES_MAX).optional(),
  referenceVideoAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_EDIT_REF_VIDEOS_MAX).optional(),
  referenceAudioAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_REF_AUDIOS_MAX).optional(),
  resolution: HappyWanResolutionSchema.default(HAPPY_WAN_DEFAULT_RESOLUTION),
  audio: z.boolean().default(true),
  videoDurationSeconds: z.number().nonnegative().optional(),
  referenceVideoTotalDurationSeconds: z.number().nonnegative().optional(),
})
export type HappyWanEditGenerationInput = z.infer<typeof HappyWanEditGenerationInputSchema>

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: HappyWanResolutions,
    defaultOption: HAPPY_WAN_DEFAULT_RESOLUTION,
  },
  {
    type: 'boolean',
    key: 'audio',
    label: 'paramLabel.generateAudio',
    booleanPresentation: 'toggle-inline',
  },
]

function knownSeconds(value: number | undefined): number {
  if (value == null || !Number.isFinite(value) || value <= 0) return 0
  return value
}

/** Output length follows the source. Output, source, and extra reference video share one per-second rate. */
export function happyWanEditCostInDollars(input: {
  resolution?: string
  videoDurationSeconds?: number
  referenceVideoTotalDurationSeconds?: number
}): number {
  const rate = happyWanUsdPerSecond(happyWanResolutionOf(input))
  const sourceSeconds = knownSeconds(input.videoDurationSeconds)
  const extraReference = knownSeconds(input.referenceVideoTotalDurationSeconds)
  return (sourceSeconds + sourceSeconds + extraReference) * rate
}

export function getHappyWanEditModelLimitationItems(): ModelLimitationItem[] {
  return [
    { labelKey: 'modelLimitation.happyWanEdit.outputFollowsSource' },
    {
      labelKey: 'modelLimitation.happyWanEdit.references',
      labelParams: {
        maxImages: HAPPY_WAN_REF_IMAGES_MAX,
        maxExtraVideos: HAPPY_WAN_EDIT_REF_VIDEOS_MAX,
        maxAudios: HAPPY_WAN_REF_AUDIOS_MAX,
        totalMaxSeconds: HAPPY_WAN_REF_TOTAL_MAX_SECONDS,
      },
    },
    { labelKey: 'modelLimitation.happyWanEdit.unifiedPerSecondBilling' },
  ]
}

export const HAPPY_WAN_EDIT_FEATURE: GenerationFeatureConfig<
  typeof HappyWanEditGenerationInputSchema,
  'happy-wan-edit'
> = {
  featureId: 'happy-wan-edit',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'happy-wan-edit',
  displayName: 'HappyWan Edit',
  description: 'nodeDesc.happyWanEdit',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo.happyWanEdit',
      video: 'handleDesc.videoInput.happyWanEdit',
      referenceImages: 'handleDesc.referenceImages.happyWanEdit',
      referenceVideos: 'handleDesc.referenceVideos.happyWanEdit',
      referenceAudios: 'handleDesc.referenceAudios.happyWanEdit',
    },
    output: 'handleDesc.outputVideo.happyWanEdit',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions() {
    return PARAMS
  },
  falModels: {
    textToImage: HAPPY_WAN_EDIT_FAL_MODEL,
    imageToImage: HAPPY_WAN_EDIT_FAL_MODEL,
  },
  generationInputSchema: HappyWanEditGenerationInputSchema,
  providerPayloadAdapter: 'happy-wan',
  inputRestrictions: {
    prompt: { maxLength: HAPPY_WAN_PROMPT_MAX_LENGTH },
    video: HAPPY_WAN_VIDEO_INPUT_RESTRICTIONS,
  },
  getModelLimitationItems: getHappyWanEditModelLimitationItems,
  getFalModelId() {
    return HAPPY_WAN_EDIT_FAL_MODEL
  },
  buildFalPayload(input) {
    return {
      prompt: input.prompt,
      videoAssetId: input.videoAssetId,
      resolution: happyWanResolutionOf(input),
      audio: input.audio !== false,
      ...(input.referenceImageAssetIds?.length ? { referenceImageAssetIds: input.referenceImageAssetIds } : {}),
      ...(input.referenceVideoAssetIds?.length ? { referenceVideoAssetIds: input.referenceVideoAssetIds } : {}),
      ...(input.referenceAudioAssetIds?.length ? { referenceAudioAssetIds: input.referenceAudioAssetIds } : {}),
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return happyWanEditCostInDollars(input)
  },
  getPriceScenarios(): PriceScenario[] {
    return [
      {
        labelKey: 'priceBreakdown.happyWan.perSecond480',
        price: HAPPY_WAN_USD_PER_SECOND['480p'],
        priceIsPerSecondUsd: true,
      },
      {
        labelKey: 'priceBreakdown.happyWan.perSecond720',
        price: HAPPY_WAN_USD_PER_SECOND['720p'],
        priceIsPerSecondUsd: true,
      },
      {
        labelKey: 'priceBreakdown.happyWan.perSecond1080',
        price: HAPPY_WAN_USD_PER_SECOND['1080p'],
        priceIsPerSecondUsd: true,
      },
    ]
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: [
      'prompt',
      'videoAssetId',
      'referenceImageAssetIds',
      'referenceVideoAssetIds',
      'referenceAudioAssetIds',
      'resolution',
      'audio',
    ],
  },
}