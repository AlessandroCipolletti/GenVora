import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'

export const TRANSCRIBE_CAPTIONS_CREDITS = 15
export const TRANSCRIBE_CAPTIONS_USD = 0.1
export const TRANSCRIBE_CAPTIONS_DEFAULT_MODEL = 'whisper-1'

export const transcribeCaptionsInputSchema = z.object({
  videoAssetId: z.string().min(1),
  videoInputFingerprint: z.string().min(1),
  videoDurationSeconds: z.number().positive().optional(),
  apiKey: z.string().optional(),
})

export const TRANSCRIBE_CAPTIONS_FEATURE: GenerationFeatureConfig<
  typeof transcribeCaptionsInputSchema,
  'transcribe-captions'
> = {
  featureId: 'transcribe-captions',
  nodeType: 'transcribe-captions',
  displayName: 'Transcribe Captions',
  description: 'nodeDesc.transcribeCaptions',
  outputAssetType: 'text',
  providerKind: 'openai',
  executionRoute: 'openai_transcription',
  requiresPrompt: false,
  falModels: {
    textToImage: TRANSCRIBE_CAPTIONS_DEFAULT_MODEL,
    imageToImage: TRANSCRIBE_CAPTIONS_DEFAULT_MODEL,
  },
  generationInputSchema: transcribeCaptionsInputSchema,
  paramDefinitions: [],
  handleDescriptions: {
    inputs: { video1: 'handleDesc.videoInputTranscribeCaptions' },
    output: 'handleDesc.outputJson.transcribeCaptions',
  },
  getFalModelId: () => TRANSCRIBE_CAPTIONS_DEFAULT_MODEL,
  buildFalPayload: (input) => ({ videoAssetId: input.videoAssetId }),
  costInCredits: () => TRANSCRIBE_CAPTIONS_CREDITS,
  costInDollars: () => TRANSCRIBE_CAPTIONS_USD,
  getPriceScenarios: () => [
    {
      labelKey: 'priceBreakdown.transcribeCaptions',
      price: TRANSCRIBE_CAPTIONS_USD,
    },
  ],
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['videoAssetId', 'videoInputFingerprint'],
  },
}
