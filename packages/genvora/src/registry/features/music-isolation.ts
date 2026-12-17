import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'
import { roundDollars } from '../creditsMath.js'

/** Internal marker for registry / logs (not sent to Fal). */
export const ELEVENLABS_MUSIC_ISOLATION_MODEL_ID = 'elevenlabs/music-isolation'

/** ElevenLabs stem variation: vocals + instrumental. */
export const ELEVENLABS_STEM_SEPARATION_TWO_STEMS = 'two_stems_v1' as const

/** Product credits per 30-second billable block of input audio. */
export const MUSIC_ISOLATION_CREDITS_PER_30_SECONDS = 8

/** Minimum credits when input duration is unknown or invalid at debit time. */
export const MUSIC_ISOLATION_MIN_CREDITS = 8

/**
 * Estimated provider USD from input duration (internal debit audit only).
 * Rough flat rate per billed 30s chunk.
 */
const MUSIC_ISOLATION_USD_PER_BILLED_30S = 0.016

export function getMusicIsolationCostInCreditsFromDurationSeconds(
  durationSeconds: number | undefined,
): number {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return MUSIC_ISOLATION_MIN_CREDITS
  }
  const chunks = Math.ceil(durationSeconds / 30)
  const billedChunks = Math.max(1, chunks)
  return billedChunks * MUSIC_ISOLATION_CREDITS_PER_30_SECONDS
}

export function getMusicIsolationProviderCostUsd(
  durationSeconds: number | undefined,
): number {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return MUSIC_ISOLATION_USD_PER_BILLED_30S
  }
  const chunks = Math.ceil(durationSeconds / 30)
  const billedChunks = Math.max(1, chunks)
  return billedChunks * MUSIC_ISOLATION_USD_PER_BILLED_30S
}

export const MusicIsolationParamsSchema = z.object({})
export type MusicIsolationParams = z.infer<typeof MusicIsolationParamsSchema>

export const MusicIsolationGenerationInputSchema = z.object({
  audioAssetId: z.string().uuid(),
  audioDurationSeconds: z.number().positive().optional(),
})
export type MusicIsolationGenerationInput = z.infer<
  typeof MusicIsolationGenerationInputSchema
>

export const MUSIC_ISOLATION_FEATURE: GenerationFeatureConfig<
  typeof MusicIsolationGenerationInputSchema,
  'music-isolation'
> = {
  featureId: 'music-isolation',
  providerKind: 'elevenlabs',
  executionRoute: 'elevenlabs_music_isolation',
  elevenLabsOperation: 'music-isolation',
  buildElevenLabsRequest(input) {
    return {
      modelId: ELEVENLABS_STEM_SEPARATION_TWO_STEMS,
      payload: {
        endpoint: '/v1/music/stem-separation',
        output_format: 'mp3_44100_128',
        stem_variation_id: ELEVENLABS_STEM_SEPARATION_TWO_STEMS,
        audioAssetId: input.audioAssetId,
      },
    }
  },
  nodeType: 'music-isolation',
  displayName: 'Music isolation',
  description: 'nodeDesc.musicIsolation',
  outputAssetType: 'audio',
  handleDescriptions: {
    inputs: {
      audio: 'handleDesc.audioInputMusicIsolation',
    },
    output: 'handleDesc.outputAudio.musicIsolation',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: ELEVENLABS_MUSIC_ISOLATION_MODEL_ID,
    imageToImage: ELEVENLABS_MUSIC_ISOLATION_MODEL_ID,
  },
  generationInputSchema: MusicIsolationGenerationInputSchema,
  inputRestrictions: {},
  getFalModelId() {
    return ELEVENLABS_MUSIC_ISOLATION_MODEL_ID
  },
  buildFalPayload(input: MusicIsolationGenerationInput) {
    return {
      audioAssetId: input.audioAssetId,
    }
  },
  costInCredits(input) {
    return getMusicIsolationCostInCreditsFromDurationSeconds(
      input.audioDurationSeconds,
    )
  },
  costInDollars(input) {
    return roundDollars(
      getMusicIsolationProviderCostUsd(input.audioDurationSeconds),
    )
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.musicIsolation',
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
