import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem, ParamDefinition } from '../types.js'
import {
  HAPPY_WAN_PRIME_DISCOUNT_UNTIL,
  HAPPY_WAN_PRIME_EXTEND_REF_VIDEOS_MAX,
  HAPPY_WAN_PRIME_PROMPT_MAX_LENGTH,
  HAPPY_WAN_PRIME_REF_TOTAL_MAX_SECONDS,
  HAPPY_WAN_PRIME_VIDEO_INPUT_RESTRICTIONS,
} from './happy-wan-prime-fal-limits.js'
import {
  HAPPY_WAN_PRIME_INPUT_VIDEO_USD_PER_SECOND,
  happyWanPrimeOutputUsdPerSecond,
} from './happy-wan-prime-pricing.js'
import {
  HAPPY_WAN_PRIME_DEFAULT_DURATION,
  HAPPY_WAN_PRIME_DEFAULT_RESOLUTION,
  HappyWanPrimeDurations,
  HappyWanPrimeDurationSchema,
  HappyWanPrimeResolutions,
  HappyWanPrimeResolutionSchema,
  happyWanPrimeBillableOutputSeconds,
  happyWanPrimeDurationPayload,
  happyWanPrimeNormalizeStoredParams,
  happyWanPrimeResolutionOf,
} from './happy-wan-prime.js'

export const HAPPY_WAN_PRIME_EXTEND_FAL_MODEL = 'alibaba/happy-wan/prime/extend-video'
export const HAPPY_WAN_PRIME_EXTEND_REF_VIDEOS_MAX_COUNT = HAPPY_WAN_PRIME_EXTEND_REF_VIDEOS_MAX

const promptSchema = z
  .string()
  .min(1)
  .max(HAPPY_WAN_PRIME_PROMPT_MAX_LENGTH)
  .refine((value) => /\S/.test(value))

const DurationPreprocess = z.preprocess((val) => {
  if (val === 'auto') return val
  if (typeof val === 'number' && Number.isFinite(val)) return String(Math.round(val))
  if (typeof val !== 'string') return val
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  return HappyWanPrimeDurations.includes(normalized) ? normalized : HAPPY_WAN_PRIME_DEFAULT_DURATION
}, HappyWanPrimeDurationSchema.default(HAPPY_WAN_PRIME_DEFAULT_DURATION))

export const HappyWanPrimeExtendGenerationInputSchema = z.object({
  prompt: promptSchema,
  videoAssetId: z.string().uuid(),
  referenceVideoAssetIds: z.array(z.string().uuid()).max(HAPPY_WAN_PRIME_EXTEND_REF_VIDEOS_MAX).optional(),
  resolution: HappyWanPrimeResolutionSchema.default(HAPPY_WAN_PRIME_DEFAULT_RESOLUTION),
  duration: DurationPreprocess,
  audio: z.boolean().default(true),
  hdr: z.boolean().default(false),
  videoDurationSeconds: z.number().nonnegative().optional(),
  referenceVideoTotalDurationSeconds: z.number().nonnegative().optional(),
})
export type HappyWanPrimeExtendGenerationInput = z.infer<typeof HappyWanPrimeExtendGenerationInputSchema>

const PARAMS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'resolution',
    label: 'paramLabel.resolution',
    options: HappyWanPrimeResolutions,
    defaultOption: HAPPY_WAN_PRIME_DEFAULT_RESOLUTION,
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: HappyWanPrimeDurations,
    defaultOption: HAPPY_WAN_PRIME_DEFAULT_DURATION,
    searchable: true,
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

export function happyWanPrimeExtendCostInDollars(input: {
  duration?: string
  resolution?: string
  hdr?: boolean
  videoDurationSeconds?: number
  referenceVideoTotalDurationSeconds?: number
}): number {
  const resolution = happyWanPrimeResolutionOf(input)
  const output =
    happyWanPrimeBillableOutputSeconds(input.duration) * happyWanPrimeOutputUsdPerSecond(resolution, input.hdr === true)
  const inputVideo =
    (knownSeconds(input.videoDurationSeconds) + knownSeconds(input.referenceVideoTotalDurationSeconds)) *
    HAPPY_WAN_PRIME_INPUT_VIDEO_USD_PER_SECOND[resolution]
  return output + inputVideo
}

export function getHappyWanPrimeExtendModelLimitationItems(): ModelLimitationItem[] {
  return [
    { labelKey: 'modelLimitation.happyWanPrimeExtend.outputIsNewSegment' },
    {
      labelKey: 'modelLimitation.happyWanPrimeExtend.clipsTotal',
      labelParams: {
        maxSeconds: HAPPY_WAN_PRIME_REF_TOTAL_MAX_SECONDS,
        maxExtraVideos: HAPPY_WAN_PRIME_EXTEND_REF_VIDEOS_MAX,
      },
    },
    { labelKey: 'modelLimitation.happyWanPrime.hdrRequires4k' },
    {
      labelKey: 'modelLimitation.happyWanPrime.listPrice',
      labelParams: { until: HAPPY_WAN_PRIME_DISCOUNT_UNTIL },
    },
  ]
}

export const HAPPY_WAN_PRIME_EXTEND_FEATURE: GenerationFeatureConfig<
  typeof HappyWanPrimeExtendGenerationInputSchema,
  'happy-wan-prime-extend'
> = {
  featureId: 'happy-wan-prime-extend',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'happy-wan-prime-extend',
  displayName: 'HappyWan Prime Extend',
  description: 'nodeDesc.happyWanPrimeExtend',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo.happyWanPrimeExtend',
      video: 'handleDesc.videoInput.happyWanPrimeExtend',
      referenceVideos: 'handleDesc.referenceVideos.happyWanPrimeExtend',
    },
    output: 'handleDesc.outputVideo.happyWanPrimeExtend',
  },
  paramDefinitions: PARAMS,
  normalizeStoredParams: happyWanPrimeNormalizeStoredParams,
  falModels: {
    textToImage: HAPPY_WAN_PRIME_EXTEND_FAL_MODEL,
  },
  generationInputSchema: HappyWanPrimeExtendGenerationInputSchema,
  providerPayloadAdapter: 'happy-wan-prime',
  inputRestrictions: {
    prompt: { maxLength: HAPPY_WAN_PRIME_PROMPT_MAX_LENGTH },
    video: HAPPY_WAN_PRIME_VIDEO_INPUT_RESTRICTIONS,
  },
  getModelLimitationItems: getHappyWanPrimeExtendModelLimitationItems,
  getFalModelId() {
    return HAPPY_WAN_PRIME_EXTEND_FAL_MODEL
  },
  buildFalPayload(input) {
    const resolution = happyWanPrimeResolutionOf(input)
    return {
      prompt: input.prompt,
      videoAssetId: input.videoAssetId,
      duration: happyWanPrimeDurationPayload(input.duration),
      resolution,
      audio: input.audio !== false,
      hdr: input.hdr === true && resolution === '4k',
      ...(input.referenceVideoAssetIds?.length ? { referenceVideoAssetIds: input.referenceVideoAssetIds } : {}),
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return happyWanPrimeExtendCostInDollars(input)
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
        labelKey: 'priceBreakdown.happyWanPrimeExtend.inputVideoPerSecond',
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
      'referenceVideoAssetIds',
      'duration',
      'resolution',
      'audio',
      'hdr',
    ],
  },
}
