import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'
import { roundDollars } from '../creditsMath.js'
import {
  ELEVENLABS_SCRIBE_MODEL_ID,
  getElevenLabsTranscriptionProviderCostUsd,
  getTranscriptionCostInCreditsFromDurationSeconds,
  TRANSCRIPTION_VIDEO_CREDITS_PER_MINUTE,
  TRANSCRIPTION_VIDEO_MIN_CREDITS,
} from './elevenlabs-scribe-shared.js'

export const TranscribeVideoParamsSchema = z.object({})
export type TranscribeVideoParams = z.infer<typeof TranscribeVideoParamsSchema>

export const TranscribeVideoGenerationInputSchema = z.object({
  videoAssetId: z.string().uuid(),
  videoDurationSeconds: z.number().positive().optional(),
})
export type TranscribeVideoGenerationInput = z.infer<
  typeof TranscribeVideoGenerationInputSchema
>

export const TRANSCRIBE_VIDEO_FEATURE: GenerationFeatureConfig<
  typeof TranscribeVideoGenerationInputSchema,
  'transcribe-video'
> = {
  featureId: 'transcribe-video',
  providerKind: 'pipeline',
  executionRoute: 'pipeline_transcribe_video',
  steps: [
    { kind: 'extract-audio' },
    {
      kind: 'elevenlabs',
      operation: 'transcribe',
      modelId: ELEVENLABS_SCRIBE_MODEL_ID,
    },
  ],
  nodeType: 'transcribe-video',
  displayName: 'Transcribe Video',
  description: 'nodeDesc.transcribeVideo',
  outputAssetType: 'text',
  handleDescriptions: {
    inputs: {
      video: 'handleDesc.videoInput',
    },
    output: 'handleDesc.outputText.transcribeVideo',
  },
  paramDefinitions: [],
  falModels: {
    textToImage: ELEVENLABS_SCRIBE_MODEL_ID,
  },
  generationInputSchema: TranscribeVideoGenerationInputSchema,
  inputRestrictions: {},
  getFalModelId() {
    return ELEVENLABS_SCRIBE_MODEL_ID
  },
  buildFalPayload(input) {
    return {
      videoAssetId: input.videoAssetId,
      endpoint: '/v1/speech-to-text',
      model_id: ELEVENLABS_SCRIBE_MODEL_ID,
      timestamps_granularity: 'none',
    }
  },
  costInCredits(input) {
    return getTranscriptionCostInCreditsFromDurationSeconds(
      input.videoDurationSeconds,
      TRANSCRIPTION_VIDEO_CREDITS_PER_MINUTE,
      TRANSCRIPTION_VIDEO_MIN_CREDITS,
    )
  },
  costInDollars(input) {
    return roundDollars(
      getElevenLabsTranscriptionProviderCostUsd(input.videoDurationSeconds),
    )
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.transcribeVideo',
        price: 0,
        omitCreditsSuffix: true,
      },
    ]
  },
  requiresPrompt: false,
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['videoAssetId'],
  },
}
