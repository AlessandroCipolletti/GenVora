import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type {
  GenerationFeatureConfig,
  ModelLimitationItem,
  ParamDefinition,
} from '../types.js'
import {
  KLING_45_FAL_DRAFT_FINISH_WINDOW_DAYS,
  KLING_45_FAL_DURATION_MAX_SECONDS,
  KLING_45_FAL_DURATION_MIN_SECONDS,
} from './kling-4-5-fal-limits.js'
import { KLING_45_DRAFT_FINISH_USD_PER_SECOND } from './kling-4-5-pricing.js'
import { KLING_45_DEFAULT_DURATION, Kling45ExplicitDurations } from './kling-4-5.js'

export const KLING_45_DRAFT_FAL_MODEL = 'kling/v4.5-preview/draft-to-video'

const Kling45DraftDurationSchema = z.enum(Kling45ExplicitDurations)

const Kling45DraftDurationPreprocess = z.preprocess((val) => {
  if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  if (typeof val !== 'string') return val
  const normalized = val.endsWith('s') ? val.slice(0, -1) : val
  return Kling45ExplicitDurations.includes(normalized) ? normalized : KLING_45_DEFAULT_DURATION
}, Kling45DraftDurationSchema.default(KLING_45_DEFAULT_DURATION))

export const Kling45DraftParamsSchema = z.object({
  draftId: z.string().trim().min(1),
  duration: Kling45DraftDurationPreprocess,
})

export const Kling45DraftGenerationInputSchema = z.object({
  draftId: z.string().trim().min(1),
  duration: Kling45DraftDurationPreprocess,
})
export type Kling45DraftGenerationInput = z.infer<typeof Kling45DraftGenerationInputSchema>

const DRAFT_PARAMS: ParamDefinition[] = [
  {
    type: 'string',
    key: 'draftId',
    label: 'paramLabel.kling45DraftId',
  },
  {
    type: 'select',
    key: 'duration',
    label: 'paramLabel.duration',
    options: Kling45ExplicitDurations,
    defaultOption: KLING_45_DEFAULT_DURATION,
    hintKey: 'paramHint.kling45DraftDuration',
    searchable: true,
  },
]

function draftSeconds(input: { duration?: string }): number {
  const parsed = Number.parseInt(String(input.duration ?? KLING_45_DEFAULT_DURATION), 10)
  if (
    parsed >= KLING_45_FAL_DURATION_MIN_SECONDS &&
    parsed <= KLING_45_FAL_DURATION_MAX_SECONDS
  ) {
    return parsed
  }
  return Number.parseInt(KLING_45_DEFAULT_DURATION, 10)
}

export function kling45DraftCostInDollars(input: { duration?: string }): number {
  return draftSeconds(input) * KLING_45_DRAFT_FINISH_USD_PER_SECOND
}

export function getKling45DraftModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.kling45Draft.window',
      labelParams: { days: KLING_45_FAL_DRAFT_FINISH_WINDOW_DAYS },
    },
    {
      labelKey: 'modelLimitation.kling45Draft.billing',
      labelParams: {
        minSeconds: KLING_45_FAL_DURATION_MIN_SECONDS,
        maxSeconds: KLING_45_FAL_DURATION_MAX_SECONDS,
      },
    },
  ]
}

export const KLING_45_DRAFT_FEATURE: GenerationFeatureConfig<
  typeof Kling45DraftGenerationInputSchema,
  'kling-4-5-draft'
> = {
  featureId: 'kling-4-5-draft',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'kling-4-5-draft',
  displayName: 'Kling 4.5 Preview Draft',
  description: 'nodeDesc.kling45Draft',
  outputAssetType: 'video',
  requiresPrompt: false,
  handleDescriptions: {
    output: 'handleDesc.outputVideo.kling45Draft',
  },
  paramDefinitions: DRAFT_PARAMS,
  falModels: {
    textToImage: KLING_45_DRAFT_FAL_MODEL,
  },
  generationInputSchema: Kling45DraftGenerationInputSchema,
  providerPayloadAdapter: 'kling-4-5',
  getModelLimitationItems: getKling45DraftModelLimitationItems,
  getFalModelId() {
    return KLING_45_DRAFT_FAL_MODEL
  },
  buildFalPayload(input) {
    return { draft_id: input.draftId.trim() }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    return kling45DraftCostInDollars(input)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.kling45Draft.perSecond',
        price: KLING_45_DRAFT_FINISH_USD_PER_SECOND,
        priceIsPerSecondUsd: true,
      },
    ]
  },
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['draftId', 'duration'],
  },
}
