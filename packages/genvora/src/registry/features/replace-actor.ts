import { z } from 'zod'
import { roundCredits, roundDollars } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem } from '../types.js'

export const REPLACE_ACTOR_FAL_MODEL_ID = 'fal-ai/wan/v2.2-14b/animate/replace'

/** Fixed output resolution (720p only; not exposed in node params). */
export const REPLACE_ACTOR_RESOLUTION = '720p' as const

/** Product: credits per second of input video duration. */
export const REPLACE_ACTOR_CREDITS_PER_SECOND = 15

/** Internal accounting: USD per second of input video duration. */
export const REPLACE_ACTOR_USD_PER_SECOND = 0.15

export const REPLACE_ACTOR_MODEL_LIMITATION_ITEMS: ReadonlyArray<ModelLimitationItem> =
  [
    { labelKey: 'modelLimitation.replaceActor.fixed720p' },
    { labelKey: 'modelLimitation.replaceActor.imageCenterCrop' },
  ]

export function getReplaceActorModelLimitationItems(): ModelLimitationItem[] {
  return [...REPLACE_ACTOR_MODEL_LIMITATION_ITEMS]
}

export const ReplaceActorGenerationInputSchema = z.object({
  imageAssetId: z.string().uuid(),
  videoAssetId: z.string().uuid(),
  /** Input video duration in seconds (from asset metadata). */
  videoDurationSeconds: z.number().positive().optional(),
})
export type ReplaceActorGenerationInput = z.infer<
  typeof ReplaceActorGenerationInputSchema
>

function inputVideoDurationSeconds(
  durationSeconds: number | undefined,
): number {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return 0
  }
  return durationSeconds
}

export function getReplaceActorCostInCredits(
  input: Pick<ReplaceActorGenerationInput, 'videoDurationSeconds'>,
): number {
  const seconds = inputVideoDurationSeconds(input.videoDurationSeconds)
  if (seconds === 0) return 0
  return roundCredits(seconds * REPLACE_ACTOR_CREDITS_PER_SECOND)
}

export function getReplaceActorCostInDollars(
  input: Pick<ReplaceActorGenerationInput, 'videoDurationSeconds'>,
): number {
  const seconds = inputVideoDurationSeconds(input.videoDurationSeconds)
  if (seconds === 0) return 0
  return roundDollars(seconds * REPLACE_ACTOR_USD_PER_SECOND)
}

export const REPLACE_ACTOR_FEATURE: GenerationFeatureConfig<
  typeof ReplaceActorGenerationInputSchema,
  'replace-actor'
> = {
  featureId: 'replace-actor',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'replace-actor',
  displayName: 'Replace Actor',
  description: 'nodeDesc.replaceActor',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      image: 'handleDesc.imageInputReplaceActor',
      video: 'handleDesc.videoInputReplaceActor',
    },
    output: 'handleDesc.outputVideo.replaceActor',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: REPLACE_ACTOR_FAL_MODEL_ID,
  },
  generationInputSchema: ReplaceActorGenerationInputSchema,
  inputRestrictions: {},
  getFalModelId() {
    return REPLACE_ACTOR_FAL_MODEL_ID
  },
  buildFalPayload(input) {
    return {
      imageAssetId: input.imageAssetId,
      videoAssetId: input.videoAssetId,
      resolution: REPLACE_ACTOR_RESOLUTION,
    }
  },
  costInCredits(input) {
    return getReplaceActorCostInCredits(input)
  },
  costInDollars(input) {
    return getReplaceActorCostInDollars(input)
  },
  getModelLimitationItems: getReplaceActorModelLimitationItems,
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.replaceActor.perSecond',
        price: 0,
        omitCreditsSuffix: true,
      },
    ]
  },
  requiresPrompt: false,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['imageAssetId', 'videoAssetId'],
  },
}
