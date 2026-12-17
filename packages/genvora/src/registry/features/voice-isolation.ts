import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'
import { roundDollars } from '../creditsMath.js'

/** Internal marker for registry / logs (not sent to Fal). */
export const ELEVENLABS_VOICE_ISOLATION_MODEL_ID = 'elevenlabs/voice-isolation'

/** Product credits per 30-second billable block of input audio. */
export const VOICE_ISOLATION_CREDITS_PER_30_SECONDS = 8

/** Minimum credits when input duration is unknown or invalid at debit time. */
export const VOICE_ISOLATION_MIN_CREDITS = 8

/**
 * Estimated provider USD from input duration (internal debit audit only).
 * Rough flat rate per billed 30s chunk.
 */
const VOICE_ISOLATION_USD_PER_BILLED_30S = 0.016

export function getVoiceIsolationCostInCreditsFromDurationSeconds(
  durationSeconds: number | undefined,
): number {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return VOICE_ISOLATION_MIN_CREDITS
  }
  const chunks = Math.ceil(durationSeconds / 30)
  const billedChunks = Math.max(1, chunks)
  return billedChunks * VOICE_ISOLATION_CREDITS_PER_30_SECONDS
}

export function getVoiceIsolationProviderCostUsd(
  durationSeconds: number | undefined,
): number {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return VOICE_ISOLATION_USD_PER_BILLED_30S
  }
  const chunks = Math.ceil(durationSeconds / 30)
  const billedChunks = Math.max(1, chunks)
  return billedChunks * VOICE_ISOLATION_USD_PER_BILLED_30S
}

export const VoiceIsolationParamsSchema = z.object({})
export type VoiceIsolationParams = z.infer<typeof VoiceIsolationParamsSchema>

export const VoiceIsolationGenerationInputSchema = z.object({
  audioAssetId: z.string().uuid(),
  audioDurationSeconds: z.number().positive().optional(),
})
export type VoiceIsolationGenerationInput = z.infer<
  typeof VoiceIsolationGenerationInputSchema
>

export const VOICE_ISOLATION_FEATURE: GenerationFeatureConfig<
  typeof VoiceIsolationGenerationInputSchema,
  'voice-isolation'
> = {
  featureId: 'voice-isolation',
  providerKind: 'elevenlabs',
  executionRoute: 'elevenlabs_voice_isolation',
  elevenLabsOperation: 'voice-isolation',
  buildElevenLabsRequest(input) {
    return {
      modelId: ELEVENLABS_VOICE_ISOLATION_MODEL_ID,
      payload: {
        endpoint: '/v1/audio-isolation',
        audioAssetId: input.audioAssetId,
      },
    }
  },
  nodeType: 'voice-isolation',
  displayName: 'Voice Isolation',
  description: 'nodeDesc.voiceIsolation',
  outputAssetType: 'audio',
  handleDescriptions: {
    inputs: {
      audio: 'handleDesc.audioInputVoiceIsolation',
    },
    output: 'handleDesc.outputAudio.voiceIsolation',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: ELEVENLABS_VOICE_ISOLATION_MODEL_ID,
    imageToImage: ELEVENLABS_VOICE_ISOLATION_MODEL_ID,
  },
  generationInputSchema: VoiceIsolationGenerationInputSchema,
  inputRestrictions: {},
  getFalModelId() {
    return ELEVENLABS_VOICE_ISOLATION_MODEL_ID
  },
  buildFalPayload(input: VoiceIsolationGenerationInput) {
    return {
      audioAssetId: input.audioAssetId,
    }
  },
  costInCredits(input) {
    return getVoiceIsolationCostInCreditsFromDurationSeconds(
      input.audioDurationSeconds,
    )
  },
  costInDollars(input) {
    return roundDollars(
      getVoiceIsolationProviderCostUsd(input.audioDurationSeconds),
    )
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.voiceIsolation',
        price: 0,
        omitCreditsSuffix: true,
      },
    ]
  },
  requiresPrompt: false,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['audioAssetId'],
  },
}
