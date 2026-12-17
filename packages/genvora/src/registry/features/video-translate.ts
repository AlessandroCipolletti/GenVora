import { z } from 'zod'
import { creditsFromUsd } from '../creditsMath.js'
import type { GenerationFeatureConfig, ParamDefinition } from '../types.js'

/**
 * Output languages supported by video translate.
 * Matches the provider's OutputLanguageEnum from the API schema.
 */
export const HEYGEN_TRANSLATE_OUTPUT_LANGUAGES = [
  'English',
  'Spanish',
  'French',
  'Hindi',
  'Italian',
  'German',
  'Polish',
  'Portuguese',
  'Chinese',
  'Japanese',
  'Dutch',
  'Turkish',
  'Korean',
  'Danish',
  'Arabic',
  'Romanian',
  'Mandarin',
  'Filipino',
  'Swedish',
  'Indonesian',
  'Ukrainian',
  'Greek',
  'Czech',
  'Bulgarian',
  'Malay',
  'Slovak',
  'Croatian',
  'Tamil',
  'Finnish',
  'Russian',
  'Afrikaans (South Africa)',
  'Albanian (Albania)',
  'Amharic (Ethiopia)',
  'Arabic (Algeria)',
  'Arabic (Bahrain)',
  'Arabic (Egypt)',
  'Arabic (Iraq)',
  'Arabic (Jordan)',
  'Arabic (Kuwait)',
  'Arabic (Lebanon)',
  'Arabic (Libya)',
  'Arabic (Morocco)',
  'Arabic (Oman)',
  'Arabic (Qatar)',
  'Arabic (Saudi Arabia)',
  'Arabic (Syria)',
  'Arabic (Tunisia)',
  'Arabic (United Arab Emirates)',
  'Arabic (Yemen)',
  'Armenian (Armenia)',
  'Azerbaijani (Latin, Azerbaijan)',
  'Bangla (Bangladesh)',
  'Basque',
  'Bengali (India)',
  'Bosnian (Bosnia and Herzegovina)',
  'Bulgarian (Bulgaria)',
  'Burmese (Myanmar)',
  'Catalan',
  'Chinese (Cantonese, Traditional)',
  'Chinese (Jilu Mandarin, Simplified)',
  'Chinese (Mandarin, Simplified)',
  'Chinese (Northeastern Mandarin, Simplified)',
  'Chinese (Southwestern Mandarin, Simplified)',
  'Chinese (Taiwanese Mandarin, Traditional)',
  'Chinese (Wu, Simplified)',
  'Chinese (Zhongyuan Mandarin Henan, Simplified)',
  'Chinese (Zhongyuan Mandarin Shaanxi, Simplified)',
  'Croatian (Croatia)',
  'Czech (Czechia)',
  'Danish (Denmark)',
  'Dutch (Belgium)',
  'Dutch (Netherlands)',
  'English (Australia)',
  'English (Canada)',
  'English (Hong Kong SAR)',
  'English (India)',
  'English (Ireland)',
  'English (Kenya)',
  'English (New Zealand)',
  'English (Nigeria)',
  'English (Philippines)',
  'English (Singapore)',
  'English (South Africa)',
  'English (Tanzania)',
  'English (UK)',
  'English (United States)',
  'Estonian (Estonia)',
  'Filipino (Philippines)',
  'Finnish (Finland)',
  'French (Belgium)',
  'French (Canada)',
  'French (France)',
  'French (Switzerland)',
  'Galician',
  'Georgian (Georgia)',
  'German (Austria)',
  'German (Germany)',
  'German (Switzerland)',
  'Greek (Greece)',
  'Gujarati (India)',
  'Hebrew (Israel)',
  'Hindi (India)',
  'Hungarian (Hungary)',
  'Icelandic (Iceland)',
  'Indonesian (Indonesia)',
  'Irish (Ireland)',
  'Italian (Italy)',
  'Japanese (Japan)',
  'Javanese (Latin, Indonesia)',
  'Kannada (India)',
  'Kazakh (Kazakhstan)',
  'Khmer (Cambodia)',
  'Korean (Korea)',
  'Lao (Laos)',
  'Latvian (Latvia)',
  'Lithuanian (Lithuania)',
  'Macedonian (North Macedonia)',
  'Malay (Malaysia)',
  'Malayalam (India)',
  'Maltese (Malta)',
  'Marathi (India)',
  'Mongolian (Mongolia)',
  'Nepali (Nepal)',
  'Norwegian Bokmål (Norway)',
  'Pashto (Afghanistan)',
  'Persian (Iran)',
  'Polish (Poland)',
  'Portuguese (Brazil)',
  'Portuguese (Portugal)',
  'Romanian (Romania)',
  'Russian (Russia)',
  'Serbian (Latin, Serbia)',
  'Sinhala (Sri Lanka)',
  'Slovak (Slovakia)',
  'Slovenian (Slovenia)',
  'Somali (Somalia)',
  'Spanish (Argentina)',
  'Spanish (Bolivia)',
  'Spanish (Chile)',
  'Spanish (Colombia)',
  'Spanish (Costa Rica)',
  'Spanish (Cuba)',
  'Spanish (Dominican Republic)',
  'Spanish (Ecuador)',
  'Spanish (El Salvador)',
  'Spanish (Equatorial Guinea)',
  'Spanish (Guatemala)',
  'Spanish (Honduras)',
  'Spanish (Mexico)',
  'Spanish (Nicaragua)',
  'Spanish (Panama)',
  'Spanish (Paraguay)',
  'Spanish (Peru)',
  'Spanish (Puerto Rico)',
  'Spanish (Spain)',
  'Spanish (United States)',
  'Spanish (Uruguay)',
  'Spanish (Venezuela)',
  'Sundanese (Indonesia)',
  'Swahili (Kenya)',
  'Swahili (Tanzania)',
  'Swedish (Sweden)',
  'Tamil (India)',
  'Tamil (Malaysia)',
  'Tamil (Singapore)',
  'Tamil (Sri Lanka)',
  'Telugu (India)',
  'Thai (Thailand)',
  'Turkish (Türkiye)',
  'Ukrainian (Ukraine)',
  'Urdu (India)',
  'Urdu (Pakistan)',
  'Uzbek (Latin, Uzbekistan)',
  'Vietnamese (Vietnam)',
  'Welsh (United Kingdom)',
  'Zulu (South Africa)',
  'English - Your Accent',
  'English - American Accent',
] as const

export const HEYGEN_TRANSLATE_DEFAULT_LANGUAGE = 'English' as const

export const HeygenTranslateOutputLanguageSchema = z.enum(
  HEYGEN_TRANSLATE_OUTPUT_LANGUAGES,
)
export type HeygenTranslateOutputLanguage = z.infer<
  typeof HeygenTranslateOutputLanguageSchema
>

export const HeygenTranslateParamsSchema = z.object({
  fast: z.boolean().default(false),
  outputLanguage: HeygenTranslateOutputLanguageSchema.default(
    HEYGEN_TRANSLATE_DEFAULT_LANGUAGE,
  ),
})
export type HeygenTranslateParams = z.infer<typeof HeygenTranslateParamsSchema>

export const HeygenTranslateGenerationInputSchema = z.object({
  videoAssetId: z.string().uuid(),
  fast: z.boolean().default(false),
  outputLanguage: HeygenTranslateOutputLanguageSchema.default(
    HEYGEN_TRANSLATE_DEFAULT_LANGUAGE,
  ),
  /** Video duration in seconds. Used for cost preview when asset metadata is available. */
  videoDurationSeconds: z.number().positive().optional(),
})
export type HeygenTranslateGenerationInput = z.infer<
  typeof HeygenTranslateGenerationInputSchema
>

const SPEED_MODEL = 'fal-ai/heygen/v2/translate/speed'
const PRECISION_MODEL = 'fal-ai/heygen/v2/translate/precision'

const PARAM_DEFINITIONS: ParamDefinition[] = [
  {
    type: 'select',
    key: 'outputLanguage',
    label: 'paramLabel.outputLanguage',
    options: [...HEYGEN_TRANSLATE_OUTPUT_LANGUAGES],
    searchable: true,
  },
  {
    type: 'boolean',
    key: 'fast',
    label: 'paramLabel.fast',
  },
]

export const HEYGEN_TRANSLATE_FEATURE: GenerationFeatureConfig<
  typeof HeygenTranslateGenerationInputSchema,
  'translate-video'
> = {
  featureId: 'translate-video',
  providerKind: 'fal-webhook',
  executionRoute: 'fal_prepare_and_submit',
  nodeType: 'translate-video',
  displayName: 'Translate Video',
  description: 'nodeDesc.translateVideo',
  outputAssetType: 'video',
  handleDescriptions: {
    inputs: {
      video: 'handleDesc.videoInput',
    },
    output: 'handleDesc.outputVideo.translateVideo',
  },
  paramDefinitions: PARAM_DEFINITIONS,
  /** Satisfies `GenerationFeatureConfig`; routing uses `getFalModelId` (precision vs speed). */
  falModels: {
    textToImage: PRECISION_MODEL,
    imageToImage: SPEED_MODEL,
  },
  generationInputSchema: HeygenTranslateGenerationInputSchema,
  // Fal `HeygenV2TranslateSpeedInput` / `HeygenV2TranslatePrecisionInput`: required `video_url`, `output_language`; no extra file limits in schema for our payload.
  inputRestrictions: {},
  getFalModelId(input) {
    return input.fast ? SPEED_MODEL : PRECISION_MODEL
  },
  buildFalPayload(input) {
    return {
      videoAssetId: input.videoAssetId,
      output_language: input.outputLanguage,
    }
  },
  costInCredits(input) {
    return creditsFromUsd(this.costInDollars(input))
  },
  costInDollars(input) {
    const duration = input.videoDurationSeconds
    if (duration == null || duration <= 0) return 0
    const ratePerSecond = input.fast ? 0.05 : 0.1
    return duration * ratePerSecond
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.translateVideo.fastModeOff',
        price: 0.1,
        priceIsPerSecondUsd: true,
        displayCredits: 10,
      },
      {
        labelKey: 'priceBreakdown.translateVideo.fastModeOn',
        price: 0.05,
        priceIsPerSecondUsd: true,
        displayCredits: 5,
      },
    ]
  },
  requiresPrompt: false,
}
