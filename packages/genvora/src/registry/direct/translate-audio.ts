import { z } from 'zod'
import { roundDollars } from '../creditsMath.js'
import type { GenerationFeatureConfig } from '../types.js'
import { getTranscriptionCostInCreditsFromDurationSeconds } from '../features/elevenlabs-scribe-shared.js'
import { TRANSLATE_AUDIO_SUPPORTED_LANGUAGES } from './translate-audio-languages.js'

export { resolveTranslateAudioBcp47, TRANSLATE_AUDIO_SUPPORTED_LANGUAGES } from './translate-audio-languages.js'

export const GEMINI_LIVE_TRANSLATE_MODEL_ID = 'gemini-3.5-live-translate-preview'
export const TRANSLATE_AUDIO_DEFAULT_LANGUAGE = 'English' as const
export const TRANSLATE_AUDIO_MAX_DURATION_SECONDS = 300
export const TRANSLATE_AUDIO_CREDITS_PER_MINUTE = 12
export const TRANSLATE_AUDIO_MIN_CREDITS = 3
export const TRANSLATE_AUDIO_PROVIDER_USD_PER_MINUTE = 0.0368

export const TranslateAudioTargetLanguageSchema = z.enum(TRANSLATE_AUDIO_SUPPORTED_LANGUAGES)

export const TranslateAudioGenerationInputSchema = z
  .object({
    targetLanguage: TranslateAudioTargetLanguageSchema.default(TRANSLATE_AUDIO_DEFAULT_LANGUAGE),
    echoTargetLanguage: z.boolean().default(true),
    audioAssetId: z.string().min(1),
    audioDurationSeconds: z.number().positive().optional(),
    apiKey: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.audioDurationSeconds != null && data.audioDurationSeconds > TRANSLATE_AUDIO_MAX_DURATION_SECONDS) {
      ctx.addIssue({
        code: 'custom',
        path: ['audioDurationSeconds'],
        message: `Audio must be ${TRANSLATE_AUDIO_MAX_DURATION_SECONDS} seconds or less`,
      })
    }
  })

export type TranslateAudioGenerationInput = z.infer<typeof TranslateAudioGenerationInputSchema>

export function getTranslateAudioProviderCostInDollars(durationSeconds: number | undefined): number {
  if (durationSeconds == null || !Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0
  return roundDollars((durationSeconds / 60) * TRANSLATE_AUDIO_PROVIDER_USD_PER_MINUTE)
}

export const TRANSLATE_AUDIO_FEATURE: GenerationFeatureConfig = {
  featureId: 'translate-audio',
  nodeType: 'translate-audio',
  displayName: 'Translate Audio',
  description: 'nodeDesc.translateAudio',
  outputAssetType: 'audio',
  providerKind: 'gemini',
  executionRoute: 'gemini_live_translate',
  requiresPrompt: false,
  falModels: {
    textToImage: GEMINI_LIVE_TRANSLATE_MODEL_ID,
    imageToImage: GEMINI_LIVE_TRANSLATE_MODEL_ID,
  },
  generationInputSchema: TranslateAudioGenerationInputSchema,
  inputRestrictions: {
    audio: { maxDurationSeconds: TRANSLATE_AUDIO_MAX_DURATION_SECONDS },
  },
  handleDescriptions: {
    inputs: { audio: 'handleDesc.audioInputTranslateAudio' },
    output: 'handleDesc.outputAudio.translateAudio',
  },
  paramDefinitions: [
    {
      type: 'select',
      key: 'targetLanguage',
      label: 'paramLabel.targetLanguage',
      options: TRANSLATE_AUDIO_SUPPORTED_LANGUAGES,
      defaultOption: TRANSLATE_AUDIO_DEFAULT_LANGUAGE,
      searchable: true,
    },
    {
      type: 'boolean',
      key: 'echoTargetLanguage',
      label: 'paramLabel.echoTargetLanguage',
      booleanPresentation: 'toggle-inline',
      hintKey: 'paramHint.echoTargetLanguage',
    },
  ],
  getFalModelId: () => GEMINI_LIVE_TRANSLATE_MODEL_ID,
  buildFalPayload: (input) => ({
    audioAssetId: (input as TranslateAudioGenerationInput).audioAssetId,
    targetLanguage: (input as TranslateAudioGenerationInput).targetLanguage,
    echoTargetLanguage: (input as TranslateAudioGenerationInput).echoTargetLanguage,
  }),
  costInCredits: (input) =>
    getTranscriptionCostInCreditsFromDurationSeconds(
      (input as TranslateAudioGenerationInput).audioDurationSeconds,
      TRANSLATE_AUDIO_CREDITS_PER_MINUTE,
      TRANSLATE_AUDIO_MIN_CREDITS,
    ),
  costInDollars: (input) =>
    getTranslateAudioProviderCostInDollars((input as TranslateAudioGenerationInput).audioDurationSeconds),
  getPriceScenarios: () => [
    {
      labelKey: 'priceBreakdown.translateAudio',
      labelParams: { creditsPerMinute: TRANSLATE_AUDIO_CREDITS_PER_MINUTE },
      price: TRANSLATE_AUDIO_CREDITS_PER_MINUTE / 100,
      omitCreditsSuffix: true,
    },
  ],
  reusePolicy: {
    mode: 'input-params-equality',
    comparableKeys: ['audioAssetId', 'targetLanguage', 'echoTargetLanguage'],
  },
}
