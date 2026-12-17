import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ModelLimitationItem } from '../types.js'
import {
  GEMINI_OMNI_FLASH_DEFAULT_RESOLUTION,
  GEMINI_OMNI_FLASH_FAL_EDIT,
  GEMINI_OMNI_FLASH_MAX_PROMPT_LENGTH,
  GeminiOmniFlashResolutionPreprocess,
  GeminiOmniFlashResolutions,
  getGeminiOmniFlashUsdPerSecond,
  resolveGeminiOmniFlashResolution,
} from './gemini-omni-flash.js'

export const GEMINI_OMNI_FLASH_EDIT_MAX_INPUT_DURATION_SECONDS = 10

/** ffprobe/container drift for nominal N-second clips (a few frames at 24–30 fps). */
export const GEMINI_OMNI_FLASH_EDIT_MAX_INPUT_DURATION_TOLERANCE_SECONDS = 0.15

export const GeminiOmniFlashEditParamsSchema = z.object({
  resolution: GeminiOmniFlashResolutionPreprocess,
})

export const GeminiOmniFlashEditGenerationInputSchema = z.object({
  prompt: z.string().trim().min(1).max(GEMINI_OMNI_FLASH_MAX_PROMPT_LENGTH),
  videoAssetId: z.string().uuid(),
  videoDurationSeconds: z.number().positive().optional(),
  resolution: GeminiOmniFlashResolutionPreprocess,
})
type GeminiOmniFlashEditGenerationInput = z.infer<
  typeof GeminiOmniFlashEditGenerationInputSchema
>

function billableEditSeconds(durationSeconds: number | undefined): number {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return 1
  }
  return Math.max(1, Math.ceil(durationSeconds))
}

export function isGeminiOmniFlashEditInputVideoTooLong(
  durationSeconds: number | undefined,
): boolean {
  if (durationSeconds == null || !Number.isFinite(durationSeconds)) {
    return false
  }
  return (
    durationSeconds >
    GEMINI_OMNI_FLASH_EDIT_MAX_INPUT_DURATION_SECONDS +
      GEMINI_OMNI_FLASH_EDIT_MAX_INPUT_DURATION_TOLERANCE_SECONDS
  )
}

export function getGeminiOmniFlashEditCostInDollars(
  input: Pick<
    GeminiOmniFlashEditGenerationInput,
    'videoDurationSeconds' | 'resolution'
  >,
): number {
  return (
    billableEditSeconds(input.videoDurationSeconds) *
    getGeminiOmniFlashUsdPerSecond(input.resolution)
  )
}

export function getGeminiOmniFlashEditCostInCredits(
  input: Pick<
    GeminiOmniFlashEditGenerationInput,
    'videoDurationSeconds' | 'resolution'
  >,
): number {
  return creditsFromUsd(getGeminiOmniFlashEditCostInDollars(input))
}

export function getGeminiOmniFlashEditModelLimitationItems(): ModelLimitationItem[] {
  return [
    {
      labelKey: 'modelLimitation.geminiOmniFlashEdit.maxInputDuration',
      labelParams: {
        maxSeconds: GEMINI_OMNI_FLASH_EDIT_MAX_INPUT_DURATION_SECONDS,
      },
    },
    { labelKey: 'modelLimitation.geminiOmniFlashEdit.resolutions' },
    { labelKey: 'modelLimitation.geminiOmniFlashEdit.billedByOutput' },
  ]
}

export const GEMINI_OMNI_FLASH_EDIT_FEATURE: GenerationFeatureConfig<
  typeof GeminiOmniFlashEditGenerationInputSchema,
  'gemini-omni-flash-edit'
> = {
  featureId: 'gemini-omni-flash-edit',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'gemini-omni-flash-edit',
  displayName: 'Gemini Omni Flash Edit',
  description: 'nodeDesc.geminiOmniFlashEdit',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      prompt: 'handleDesc.promptVideo',
      video: 'handleDesc.videoInputGeminiOmniFlashEdit',
    },
    output: 'handleDesc.outputVideo.geminiOmniFlashEdit',
  },
  paramDefinitions: [
    {
      type: 'select',
      key: 'resolution',
      label: 'paramLabel.resolution',
      options: GeminiOmniFlashResolutions,
      defaultOption: GEMINI_OMNI_FLASH_DEFAULT_RESOLUTION,
    },
  ],
  falModels: {
    textToImage: GEMINI_OMNI_FLASH_FAL_EDIT,
  },
  generationInputSchema: GeminiOmniFlashEditGenerationInputSchema,
  providerPayloadAdapter: 'gemini-omni-flash',
  inputRestrictions: {
    prompt: { minLength: 1, maxLength: GEMINI_OMNI_FLASH_MAX_PROMPT_LENGTH },
    video: {
      maxDurationSeconds: GEMINI_OMNI_FLASH_EDIT_MAX_INPUT_DURATION_SECONDS,
      maxDurationToleranceSeconds:
        GEMINI_OMNI_FLASH_EDIT_MAX_INPUT_DURATION_TOLERANCE_SECONDS,
    },
  },
  getFalModelId() {
    return GEMINI_OMNI_FLASH_FAL_EDIT
  },
  buildFalPayload(input) {
    return {
      prompt: input.prompt,
      videoAssetId: input.videoAssetId,
      resolution: resolveGeminiOmniFlashResolution(input.resolution),
    }
  },
  costInCredits(input) {
    return getGeminiOmniFlashEditCostInCredits(input)
  },
  costInDollars(input) {
    return getGeminiOmniFlashEditCostInDollars(input)
  },
  getPriceScenarios() {
    return GeminiOmniFlashResolutions.map((resolution) => ({
      labelKey: `priceBreakdown.geminiOmniFlash.${resolution}`,
      price: getGeminiOmniFlashUsdPerSecond(resolution),
      priceIsPerSecondUsd: true,
    }))
  },
  getModelLimitationItems: getGeminiOmniFlashEditModelLimitationItems,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['prompt', 'videoAssetId', 'resolution'],
  },
}
