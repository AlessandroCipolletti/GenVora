import { z } from 'zod'
import type { GenerationFeatureConfig, ParamDefinition } from '../types.js'
import { roundDollars } from '../creditsMath.js'
import {
  TextToSpeechParamsBaseSchema,
  refineTextToSpeechSpeed,
  ELEVENLABS_CLASSIC_TTS_SPEED_MIN,
  ELEVENLABS_CLASSIC_TTS_SPEED_MAX,
  ELEVENLABS_VOICE_SETTINGS_DEFAULTS,
} from './text-to-speech.js'
import { getTranscriptionCostInCreditsFromDurationSeconds } from './elevenlabs-scribe-shared.js'

const SPEECH_TO_SPEECH_INTERNAL_MODEL = 'internal/speech-to-speech-elevenlabs'

/** ElevenLabs Speech-to-Speech model (multipart `model_id`). */
export const ELEVENLABS_SPEECH_TO_SPEECH_MODEL_ID = 'eleven_multilingual_sts_v2'

/**
 * Credits per billed minute of source audio (ceil minutes, min 1).
 * Priced in the same ballpark as other ElevenLabs minute-based nodes.
 */
export const SPEECH_TO_SPEECH_CREDITS_PER_MINUTE = 15

/**
 * Per-generation floor (credits), including when source duration is unknown
 * and after per-minute billing for known duration.
 */
export const SPEECH_TO_SPEECH_MIN_CREDITS_PER_GENERATION = 2

/**
 * Credits used when source duration is missing at pricing time (same as
 * {@link SPEECH_TO_SPEECH_MIN_CREDITS_PER_GENERATION}; also used by Change Voice
 * for its speech-to-speech leg when video duration is unknown).
 */
export const SPEECH_TO_SPEECH_MIN_CREDITS =
  SPEECH_TO_SPEECH_MIN_CREDITS_PER_GENERATION

const speechToSpeechParamsBase = TextToSpeechParamsBaseSchema.omit({
  emotionsEnabled: true,
})

export const SpeechToSpeechParamsSchema = speechToSpeechParamsBase.superRefine(
  (data, ctx) => {
    refineTextToSpeechSpeed(data, ctx)
  },
)
export type SpeechToSpeechParams = z.infer<typeof SpeechToSpeechParamsSchema>

export const SpeechToSpeechGenerationInputSchema = speechToSpeechParamsBase
  .extend({
    audioAssetId: z.string().uuid(),
    /** Set by server from source asset metadata when available. */
    audioDurationSeconds: z.number().positive().optional(),
  })
  .superRefine((data, ctx) => {
    refineTextToSpeechSpeed(data, ctx)
  })
export type SpeechToSpeechGenerationInput = z.infer<
  typeof SpeechToSpeechGenerationInputSchema
>

function getSpeechToSpeechParamDefinitions(context: {
  input: Record<string, unknown> | null
  hasReferenceImages: boolean
  params?: Record<string, unknown>
}): ParamDefinition[] {
  void context.input
  void context.hasReferenceImages
  const d = ELEVENLABS_VOICE_SETTINGS_DEFAULTS
  return [
    {
      type: 'string',
      key: 'voiceId',
      label: 'paramLabel.voice',
      exposeInTemplate: true,
    },
    {
      type: 'number',
      key: 'stability',
      label: 'paramLabel.elevenLabsStability',
      min: 0,
      max: 1,
      step: 0.05,
      defaultValue: d.stability,
      hintKey: 'paramHint.elevenLabsStability',
    },
    {
      type: 'number',
      key: 'similarityBoost',
      label: 'paramLabel.elevenLabsSimilarityBoost',
      min: 0,
      max: 1,
      step: 0.05,
      defaultValue: d.similarityBoost,
      hintKey: 'paramHint.elevenLabsSimilarityBoost',
    },
    {
      type: 'number',
      key: 'style',
      label: 'paramLabel.elevenLabsStyle',
      min: 0,
      max: 1,
      step: 0.05,
      defaultValue: d.style,
      hintKey: 'paramHint.elevenLabsStyle',
    },
    {
      type: 'number',
      key: 'speed',
      label: 'paramLabel.elevenLabsSpeed',
      min: ELEVENLABS_CLASSIC_TTS_SPEED_MIN,
      max: ELEVENLABS_CLASSIC_TTS_SPEED_MAX,
      step: 0.05,
      defaultValue: d.speed,
    },
    {
      type: 'boolean',
      key: 'useSpeakerBoost',
      label: 'paramLabel.elevenLabsSpeakerBoost',
      booleanPresentation: 'toggle-inline',
      hintKey: 'paramHint.elevenLabsSpeakerBoost',
    },
  ]
}

export const SPEECH_TO_SPEECH_FEATURE: GenerationFeatureConfig<
  typeof SpeechToSpeechGenerationInputSchema,
  'speech-to-speech'
> = {
  featureId: 'speech-to-speech',
  providerKind: 'elevenlabs',
  executionRoute: 'elevenlabs_sts',
  elevenLabsOperation: 'sts',
  buildElevenLabsRequest(input) {
    return {
      modelId: ELEVENLABS_SPEECH_TO_SPEECH_MODEL_ID,
      payload: {
        endpoint: '/v1/speech-to-speech',
        output_format: 'mp3_44100_128',
        model_id: ELEVENLABS_SPEECH_TO_SPEECH_MODEL_ID,
        voice_id: input.voiceId,
        audioAssetId: input.audioAssetId,
        voice_settings: {
          stability: input.stability ?? ELEVENLABS_VOICE_SETTINGS_DEFAULTS.stability,
          similarity_boost:
            input.similarityBoost ?? ELEVENLABS_VOICE_SETTINGS_DEFAULTS.similarityBoost,
          style: input.style ?? ELEVENLABS_VOICE_SETTINGS_DEFAULTS.style,
          speed: 1,
          use_speaker_boost:
            input.useSpeakerBoost ?? ELEVENLABS_VOICE_SETTINGS_DEFAULTS.useSpeakerBoost,
        },
        playbackSpeed: input.speed ?? ELEVENLABS_VOICE_SETTINGS_DEFAULTS.speed,
      },
    }
  },
  nodeType: 'speech-to-speech',
  displayName: 'Speech to Speech',
  description: 'nodeDesc.speechToSpeech',
  outputAssetType: 'audio',
  handleDescriptions: {
    inputs: {
      audio: 'handleDesc.audioInputSpeechToSpeech',
    },
    output: 'handleDesc.outputAudio.speechToSpeech',
  },
  getParamDefinitions: getSpeechToSpeechParamDefinitions,
  falModels: {
    textToImage: SPEECH_TO_SPEECH_INTERNAL_MODEL,
    imageToImage: SPEECH_TO_SPEECH_INTERNAL_MODEL,
  },
  generationInputSchema: SpeechToSpeechGenerationInputSchema,
  inputRestrictions: {},
  getFalModelId() {
    return SPEECH_TO_SPEECH_INTERNAL_MODEL
  },
  buildFalPayload(input: SpeechToSpeechGenerationInput) {
    return {
      audioAssetId: input.audioAssetId,
      voiceId: input.voiceId,
      stability: input.stability,
      similarityBoost: input.similarityBoost,
      style: input.style,
      speed: input.speed,
      useSpeakerBoost: input.useSpeakerBoost,
    }
  },
  costInCredits(input: SpeechToSpeechGenerationInput) {
    const raw = getTranscriptionCostInCreditsFromDurationSeconds(
      input.audioDurationSeconds,
      SPEECH_TO_SPEECH_CREDITS_PER_MINUTE,
      SPEECH_TO_SPEECH_MIN_CREDITS,
    )
    return Math.max(SPEECH_TO_SPEECH_MIN_CREDITS_PER_GENERATION, raw)
  },
  costInDollars(input: SpeechToSpeechGenerationInput) {
    const credits = Math.max(
      SPEECH_TO_SPEECH_MIN_CREDITS_PER_GENERATION,
      getTranscriptionCostInCreditsFromDurationSeconds(
        input.audioDurationSeconds,
        SPEECH_TO_SPEECH_CREDITS_PER_MINUTE,
        SPEECH_TO_SPEECH_MIN_CREDITS,
      ),
    )
    if (credits <= 0) return 0
    return roundDollars(credits / 100)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.speechToSpeech',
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
