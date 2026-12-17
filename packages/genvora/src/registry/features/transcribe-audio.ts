import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'
import { roundDollars } from '../creditsMath.js'
import {
  ELEVENLABS_SCRIBE_MODEL_ID,
  getElevenLabsTranscriptionProviderCostUsd,
  getTranscriptionCostInCreditsFromDurationSeconds,
  TRANSCRIPTION_AUDIO_CREDITS_PER_MINUTE,
  TRANSCRIPTION_AUDIO_MIN_CREDITS,
} from './elevenlabs-scribe-shared.js'

export const TranscribeAudioParamsSchema = z.object({})
export type TranscribeAudioParams = z.infer<typeof TranscribeAudioParamsSchema>

export const TranscribeAudioGenerationInputSchema = z.object({
  audioAssetId: z.string().uuid(),
  audioDurationSeconds: z.number().positive().optional(),
})
export type TranscribeAudioGenerationInput = z.infer<
  typeof TranscribeAudioGenerationInputSchema
>

export const TRANSCRIBE_AUDIO_FEATURE: GenerationFeatureConfig<
  typeof TranscribeAudioGenerationInputSchema,
  'transcribe-audio'
> = {
  featureId: 'transcribe-audio',
  providerKind: 'elevenlabs',
  executionRoute: 'elevenlabs_transcribe',
  elevenLabsOperation: 'transcribe',
  buildElevenLabsRequest(input) {
    return {
      modelId: ELEVENLABS_SCRIBE_MODEL_ID,
      payload: {
        endpoint: '/v1/speech-to-text',
        model_id: ELEVENLABS_SCRIBE_MODEL_ID,
        timestamps_granularity: 'none',
        audioAssetId: input.audioAssetId,
      },
    }
  },
  nodeType: 'transcribe-audio',
  displayName: 'Transcribe Audio',
  description: 'nodeDesc.transcribeAudio',
  outputAssetType: 'text',
  handleDescriptions: {
    inputs: {
      audio: 'handleDesc.audioInput',
    },
    output: 'handleDesc.outputText.transcribeAudio',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: ELEVENLABS_SCRIBE_MODEL_ID,
  },
  generationInputSchema: TranscribeAudioGenerationInputSchema,
  inputRestrictions: {},
  getFalModelId() {
    return ELEVENLABS_SCRIBE_MODEL_ID
  },
  buildFalPayload(input) {
    return {
      audioAssetId: input.audioAssetId,
    }
  },
  costInCredits(input) {
    return getTranscriptionCostInCreditsFromDurationSeconds(
      input.audioDurationSeconds,
      TRANSCRIPTION_AUDIO_CREDITS_PER_MINUTE,
      TRANSCRIPTION_AUDIO_MIN_CREDITS,
    )
  },
  costInDollars(input) {
    return roundDollars(
      getElevenLabsTranscriptionProviderCostUsd(input.audioDurationSeconds),
    )
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.transcribeAudio',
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
