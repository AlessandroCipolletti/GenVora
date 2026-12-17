import { z } from 'zod'
import type { GenerationFeatureConfig, ParamDefinition } from '../types.js'
import { roundDollars } from '../creditsMath.js'
import { getTranscriptionCostInCreditsFromDurationSeconds } from './elevenlabs-scribe-shared.js'
import { ELEVENLABS_VOICE_SETTINGS_DEFAULTS } from './text-to-speech.js'
import {
  ELEVENLABS_SPEECH_TO_SPEECH_MODEL_ID,
  SPEECH_TO_SPEECH_CREDITS_PER_MINUTE,
  SPEECH_TO_SPEECH_MIN_CREDITS,
  SPEECH_TO_SPEECH_MIN_CREDITS_PER_GENERATION,
} from './speech-to-speech.js'
/** Extract-audio step price. The standalone extract-audio feature stays in the host. */
const EXTRACT_AUDIO_CREDITS = 0
const EXTRACT_AUDIO_DOLLARS = 0.01

const CHANGE_VOICE_INTERNAL_MODEL = 'internal/change-voice-elevenlabs'

export const ChangeVoiceParamsSchema = z
  .object({
    voiceId: z.string().uuid(),
  })
  .merge(z.object({ label: z.string().max(30).optional() }))

export type ChangeVoiceParams = z.infer<typeof ChangeVoiceParamsSchema>

export const ChangeVoiceGenerationInputSchema = z.object({
  videoAssetId: z.string().uuid(),
  voiceId: z.string().uuid(),
  /** Set by server from source video asset metadata when available. */
  videoDurationSeconds: z.number().positive().optional(),
})

export type ChangeVoiceGenerationInput = z.infer<
  typeof ChangeVoiceGenerationInputSchema
>

function getChangeVoiceParamDefinitions(_context: {
  input: Record<string, unknown> | null
  hasReferenceImages: boolean
  params?: Record<string, unknown>
}): ParamDefinition[] {
  void _context
  return [
    {
      type: 'string',
      key: 'voiceId',
      label: 'paramLabel.voice',
      exposeInTemplate: true,
    },
  ]
}

export const CHANGE_VOICE_FEATURE: GenerationFeatureConfig<
  typeof ChangeVoiceGenerationInputSchema,
  'change-voice'
> = {
  featureId: 'change-voice',
  providerKind: 'pipeline',
  executionRoute: 'pipeline_change_voice',
  steps: [
    { kind: 'extract-audio' },
    {
      kind: 'elevenlabs',
      operation: 'sts',
      modelId: ELEVENLABS_SPEECH_TO_SPEECH_MODEL_ID,
    },
    { kind: 'mux' },
  ],
  nodeType: 'change-voice',
  displayName: 'Change Voice',
  description: 'nodeDesc.changeVoice',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      video: 'handleDesc.videoInputChangeVoice',
    },
    output: 'handleDesc.outputVideo.changeVoice',
  },
  getParamDefinitions: getChangeVoiceParamDefinitions,
  falModels: {
    textToImage: CHANGE_VOICE_INTERNAL_MODEL,
    imageToImage: CHANGE_VOICE_INTERNAL_MODEL,
  },
  generationInputSchema: ChangeVoiceGenerationInputSchema,
  inputRestrictions: {},
  getFalModelId() {
    return CHANGE_VOICE_INTERNAL_MODEL
  },
  buildFalPayload(input: ChangeVoiceGenerationInput) {
    return {
      videoAssetId: input.videoAssetId,
      voiceId: input.voiceId,
      endpoint: '/v1/speech-to-speech',
      output_format: 'mp3_44100_128',
      model_id: ELEVENLABS_SPEECH_TO_SPEECH_MODEL_ID,
      voice_settings: {
        stability: ELEVENLABS_VOICE_SETTINGS_DEFAULTS.stability,
        similarity_boost: ELEVENLABS_VOICE_SETTINGS_DEFAULTS.similarityBoost,
        style: ELEVENLABS_VOICE_SETTINGS_DEFAULTS.style,
        speed: 1,
        use_speaker_boost: ELEVENLABS_VOICE_SETTINGS_DEFAULTS.useSpeakerBoost,
      },
    }
  },
  costInCredits(input: ChangeVoiceGenerationInput) {
    const speechToSpeechCredits = Math.max(
      SPEECH_TO_SPEECH_MIN_CREDITS_PER_GENERATION,
      getTranscriptionCostInCreditsFromDurationSeconds(
        input.videoDurationSeconds,
        SPEECH_TO_SPEECH_CREDITS_PER_MINUTE,
        SPEECH_TO_SPEECH_MIN_CREDITS,
      ),
    )
    return speechToSpeechCredits + EXTRACT_AUDIO_CREDITS
  },
  costInDollars(input: ChangeVoiceGenerationInput) {
    const speechToSpeechCredits = Math.max(
      SPEECH_TO_SPEECH_MIN_CREDITS_PER_GENERATION,
      getTranscriptionCostInCreditsFromDurationSeconds(
        input.videoDurationSeconds,
        SPEECH_TO_SPEECH_CREDITS_PER_MINUTE,
        SPEECH_TO_SPEECH_MIN_CREDITS,
      ),
    )
    const speechToSpeechDollars =
      speechToSpeechCredits <= 0 ? 0 : roundDollars(speechToSpeechCredits / 100)
    return roundDollars(speechToSpeechDollars + EXTRACT_AUDIO_DOLLARS)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.changeVoice',
        labelParams: {
          creditsPerMinute: SPEECH_TO_SPEECH_CREDITS_PER_MINUTE,
          minCreditsPerGeneration: SPEECH_TO_SPEECH_MIN_CREDITS_PER_GENERATION,
        },
        price: SPEECH_TO_SPEECH_CREDITS_PER_MINUTE / 100,
        omitCreditsSuffix: true,
      },
    ]
  },
  requiresPrompt: false,
}
