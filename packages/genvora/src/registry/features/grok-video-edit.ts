import { z } from 'zod'
import type { GenerationFeatureConfig, ModelLimitationItem } from '../types.js'
import { roundDollars } from '../creditsMath.js'

/** Fal xAI Grok Imagine Video edit endpoint (video-to-video). */
export const GROK_VIDEO_EDIT_FAL_MODEL_ID = 'xai/grok-imagine-video/edit-video'

/** Provider truncates input beyond this duration (seconds), so we enforce it upfront. */
export const GROK_VIDEO_EDIT_MAX_DURATION_SECONDS = 8

/** OpenAPI maxLength on prompt. */
export const GROK_VIDEO_EDIT_PROMPT_MAX_LENGTH = 4096

/**
 * Fixed output resolution for this node.
 * Product requirement: do not expose this param in UI.
 */
export const GROK_VIDEO_EDIT_FIXED_RESOLUTION = '720p' as const

export function getGrokVideoEditModelLimitationItems(): ModelLimitationItem[] {
  return [
    { labelKey: 'modelLimitation.grokVideoEdit.fixed720p' },
    {
      labelKey: 'modelLimitation.grokVideoEdit.maxInputDuration',
      labelParams: { maxSeconds: GROK_VIDEO_EDIT_MAX_DURATION_SECONDS },
    },
  ]
}

export const GrokVideoEditParamsSchema = z.object({})
export type GrokVideoEditParams = z.infer<typeof GrokVideoEditParamsSchema>

export const GrokVideoEditGenerationInputSchema = z.object({
  prompt: z.string().min(1).max(GROK_VIDEO_EDIT_PROMPT_MAX_LENGTH),
  videoAssetId: z.string().uuid(),
  /** Set from source asset metadata for billing when known. */
  videoDurationSeconds: z.number().positive().optional(),
})
export type GrokVideoEditGenerationInput = z.infer<
  typeof GrokVideoEditGenerationInputSchema
>

function billableInputSeconds(durationSeconds: number | undefined): number {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return 1
  }
  return Math.max(1, Math.ceil(durationSeconds))
}

/** Product pricing for now: 10 credits per billable second of input video. */
export function getGrokVideoEditCostInCredits(
  durationSeconds: number | undefined,
): number {
  return billableInputSeconds(durationSeconds) * 10
}

/** Internal estimate used for debit previews and logs. */
export function getGrokVideoEditCostInDollars(
  durationSeconds: number | undefined,
): number {
  return roundDollars(billableInputSeconds(durationSeconds) * 0.08)
}

export const GROK_VIDEO_EDIT_FEATURE: GenerationFeatureConfig<
  typeof GrokVideoEditGenerationInputSchema,
  'grok-video-edit'
> = {
  featureId: 'grok-video-edit',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'grok-video-edit',
  displayName: 'Grok Video Edit',
  description: 'nodeDesc.grokVideoEdit',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      video: 'handleDesc.videoInputGrokVideoEdit',
    },
    output: 'handleDesc.outputVideo.grokVideoEdit',
  },
  falModels: {
    textToImage: GROK_VIDEO_EDIT_FAL_MODEL_ID,
  },
  generationInputSchema: GrokVideoEditGenerationInputSchema,
  inputRestrictions: {
    prompt: { minLength: 1, maxLength: GROK_VIDEO_EDIT_PROMPT_MAX_LENGTH },
    video: {
      maxDurationSeconds: GROK_VIDEO_EDIT_MAX_DURATION_SECONDS,
      maxFileSizeBytes: 200 * 1024 * 1024,
    },
  },
  getFalModelId() {
    return GROK_VIDEO_EDIT_FAL_MODEL_ID
  },
  buildFalPayload(input: GrokVideoEditGenerationInput) {
    return {
      prompt: input.prompt,
      videoAssetId: input.videoAssetId,
      resolution: GROK_VIDEO_EDIT_FIXED_RESOLUTION,
    }
  },
  costInCredits(input) {
    return getGrokVideoEditCostInCredits(input.videoDurationSeconds)
  },
  costInDollars(input) {
    return getGrokVideoEditCostInDollars(input.videoDurationSeconds)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.grokVideoEdit',
        price: 0,
        omitCreditsSuffix: true,
      },
    ]
  },
  getModelLimitationItems: getGrokVideoEditModelLimitationItems,
}
