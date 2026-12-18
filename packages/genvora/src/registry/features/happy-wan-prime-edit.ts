import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  HAPPY_WAN_PRIME_DISCOUNT_UNTIL,
  HAPPY_WAN_PRIME_EXTEND_REF_VIDEOS_MAX,
  HAPPY_WAN_PRIME_PROMPT_MAX_LENGTH,
  HAPPY_WAN_PRIME_REF_AUDIOS_MAX,
  HAPPY_WAN_PRIME_REF_IMAGES_MAX,
  HAPPY_WAN_PRIME_REF_TOTAL_MAX_SECONDS,
  HAPPY_WAN_PRIME_VIDEO_INPUT_RESTRICTIONS,
} from './happy-wan-prime-fal-limits.js'
import {
  HAPPY_WAN_PRIME_INPUT_VIDEO_USD_PER_SECOND,
  happyWanPrimeOutputUsdPerSecond,
} from './happy-wan-prime-pricing.js'
import {
  HAPPY_WAN_PRIME_DEFAULT_RESOLUTION,
  HappyWanPrimeResolutions,
  HappyWanPrimeResolutionSchema,
  happyWanPrimeNormalizeStoredParams,
  happyWanPrimeResolutionOf,
} from './happy-wan-prime.js'

export const HAPPY_WAN_PRIME_EDIT_FAL_MODEL = 'alibaba/happy-wan/prime/edit-video'

const promptSchema = z
  .string()
  .min(1)
  .max(HAPPY_WAN_PRIME_PROMPT_MAX_LENGTH)
  .refine((value) => /\S/.test(value))

export const HappyWanPrimeEditGenerationInputSchema = z.object({
  prompt: promptSchema,
  videoAssetId: z.string().uuid(),
  referenceImageAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_PRIME_REF_IMAGES_MAX).optional(),
  referenceVideoAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_PRIME_EXTEND_REF_VIDEOS_MAX).optional(),
  referenceAudioAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_PRIME_REF_AUDIOS_MAX).optional(),
  resolution: HappyWanPrimeResolutionSchema.default(HAPPY_WAN_PRIME_DEFAULT_RESOLUTION),
  audio: z.boolean().default(true),
  hdr: z.boolean().default(false),
  videoDurationSeconds: z.number().nonnegative().optional(),
  referenceVideoTotalDurationSeconds: z.number().nonnegative().optional(),
})
export type HappyWanPrimeEditGenerationInput = z.infer<typeof HappyWanPrimeEditGenerationInputSchema>

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: HappyWanPrimeResolutions,
    defaultOption: HAPPY_WAN_PRIME_DEFAULT_RESOLUTION,
  },
  {
    type: 'boolean',
    key: 'audio',
    label: 'paramLabel.generateAudio',
    booleanPresentation: 'toggle-inline',
  },
  {
    type: 'boolean',
    key: 'hdr',
    label: 'paramLabel.hdr',
    booleanPresentation: 'toggle-inline',
    hintKey: 'paramHint.happyWanPrimeHdr',
  },
]

function knownSeconds(value: number | undefined): number {
  if (value == null || !Number.isFinite(value) || value <= 0) return 0
  return value
}

/** Output length follows the source. Source and extra reference video are billed on top. */
export function happyWanPrimeEditCostInDollars(input: {
  resolution?: string
  hdr?: boolean
  videoDurationSeconds?: number
  referenceVideoTotalDurationSeconds?: number
}): number {
  const resolution = happyWanPrimeResolutionOf(input)
  const sourceSeconds = knownSeconds(input.videoDurationSeconds)
  const output = sourceSeconds * happyWanPrimeOutputUsdPerSecond(resolution, input.hdr === true)
  const inputVideo =
    (sourceSeconds + knownSeconds(input.referenceVideoTotalDurationSeconds)) *
    HAPPY_WAN_PRIME_INPUT_VIDEO_USD_PER_SECOND[resolution]
  return output + inputVideo
}

export function getHappyWanPrimeEditModelLimitationItems(): ModelLimitationItem[] {
  return [
    { labelKey: 'modelLimitation.happyWanPrimeEdit.outputFollowsSource' },
    {
      labelKey: 'modelLimitation.happyWanPrimeEdit.references',
      labelParams: {
        maxImages: HAPPY_WAN_PRIME_REF_IMAGES_MAX,
        maxExtraVideos: HAPPY_WAN_PRIME_EXTEND_REF_VIDEOS_MAX,
        maxAudios: HAPPY_WAN_PRIME_REF_AUDIOS_MAX,
        totalMaxSeconds: HAPPY_WAN_PRIME_REF_TOTAL_MAX_SECONDS,
      },
    },
    { labelKey: 'modelLimitation.happyWanPrime.hdrRequires4k' },
    {
      labelKey: 'modelLimitation.happyWanPrime.listPrice',
      labelParams: { until: HAPPY_WAN_PRIME_DISCOUNT_UNTIL },
    },
  ]
}

export const HAPPY_WAN_PRIME_EDIT_FEATURE: GenerationFeatureConfig<
  typeof HappyWanPrimeEditGenerationInputSchema,
  'happy-wan-prime-edit'
> = {
  featureId: 'happy-wan-prime-edit',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'happy-wan-prime-edit',
  displayName: 'HappyWan Prime Edit',
  description: 'nodeDesc.happyWanPrimeEdit',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo.happyWanPrimeEdit',
      video: 'handleDesc.videoInput.happyWanPrimeEdit',
      referenceImages: 'handleDesc.referenceImages.happyWanPrimeEdit',
      referenceVideos: 'handleDesc.referenceVideos.happyWanPrimeEdit',
      referenceAudios: 'handleDesc.referenceAudios.happyWanPrimeEdit',
    },
    output: 'handleDesc.outputVideo.happyWanPrimeEdit',
  },
  paramDefinitions: PARAMS,
  getParamDefinitions() {
    return PARAMS
  },
  normalizeStoredParams: happyWanPrimeNormalizeStoredParams,
  falModels: {
    textToImage: HAPPY_WAN_PRIME_EDIT_FAL_MODEL,
    imageToImage: HAPPY_WAN_PRIME_EDIT_FAL_MODEL,
  },
  generationInputSchema: HappyWanPrimeEditGenerationInputSchema,
  providerPayloadAdapter: 'happy-wan-prime',
  inputRestrictions: {
    prompt: { maxLength: HAPPY_WAN_PRIME_PROMPT_MAX_LENGTH },
    video: HAPPY_WAN_PRIME_VIDEO_INPUT_RESTRICTIONS,
  },
  getModelLimitationItems: getHappyWanPrimeEditModelLimitationItems,
  getFalModelId() {
    return HAPPY_WAN_PRIME_EDIT_FAL_MODEL
  },
  buildFalPayload(input) {
    const resolution = happyWanPrimeResolutionOf(input)
    return {
      prompt: input.prompt,
      videoAssetId: input.videoAssetId,
      resolution,
      audio: input.audio !== false,
      hdr: input.hdr === true && resolution === '4k',
      ...(input.referenceImageAssetIds?.length ? { referenceImageAssetIds: input.referenceImageAssetIds } : {}),
      ...(input.referenceVideoAssetIds?.length ? { referenceVideoAssetIds: input.referenceVideoAssetIds } : {}),
      ...(input.referenceAudioAssetIds?.length ? { referenceAudioAssetIds: input.referenceAudioAssetIds } : {}),
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return happyWanPrimeEditCostInDollars(input)
  },
  getPriceScenarios() {
    return [
      ...HappyWanPrimeResolutions.map((resolution) => ({
        labelKey: 'priceBreakdown.happyWanPrime.outputPerSecond',
        labelParams: { resolution },
        price: happyWanPrimeOutputUsdPerSecond(resolution, false),
        priceIsPerSecondUsd: true,
      })),
      {
        labelKey: 'priceBreakdown.happyWanPrime.hdrPerSecond',
        price: happyWanPrimeOutputUsdPerSecond('4k', true),
        priceIsPerSecondUsd: true,
      },
      ...HappyWanPrimeResolutions.map((resolution) => ({
        labelKey: 'priceBreakdown.happyWanPrimeEdit.inputVideoPerSecond',
        labelParams: { resolution },
        price: HAPPY_WAN_PRIME_INPUT_VIDEO_USD_PER_SECOND[resolution],
        priceIsPerSecondUsd: true,
      })),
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
      'hdr',
    ],
  },
}
