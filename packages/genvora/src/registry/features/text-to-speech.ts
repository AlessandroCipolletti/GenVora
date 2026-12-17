import { z } from 'zod'
import type { GenerationFeatureConfig, ParamDefinition } from '../types.js'
import { roundDollars } from '../creditsMath.js'
import {
  TEXT_LINE_INLINE_MAX,
  refineWorkflowTextLineSource,
} from '../textLineInput.js'

const TEXT_TO_SPEECH_INTERNAL_MODEL = 'internal/text-to-speech-elevenlabs'

/**
 * Defaults aligned with ElevenLabs OpenAPI `VoiceSettingsResponseModel` for
 * `POST /v1/text-to-speech/{voice_id}`. Still used by speech-to-speech, which supports every
 * field; Text to Speech on Eleven v4 only sends stability and similarity.
 */
export const ELEVENLABS_VOICE_SETTINGS_DEFAULTS = {
  stability: 0.5,
  similarityBoost: 0.75,
  style: 0,
  speed: 1.1,
  useSpeakerBoost: true,
} as const

/**
 * `POST /v1/text-to-speech/{voice_id}` model (plain path, emotions off, no audio tags).
 * Eleven v4 only supports **stability** and **similarity** voice settings (no style, speaker
 * boost or native speed), so speed is applied with ffmpeg like on the dialogue path.
 */
export const ELEVENLABS_CLASSIC_TTS_MODEL_ID = 'eleven_v4'

/**
 * Default Text to Dialogue model for the emotions / manual-tag path.
 * Override at runtime with `ELEVENLABS_DIALOGUE_MODEL_ID` (`eleven_v4` or `eleven_v3`).
 */
export const ELEVENLABS_DIALOGUE_MODEL_ID_DEFAULT = 'eleven_v4'

/** Rollback model for the dialogue path (`ELEVENLABS_DIALOGUE_MODEL_ID=eleven_v3`). */
export const ELEVENLABS_DIALOGUE_MODEL_ID_LEGACY = 'eleven_v3'

const ELEVENLABS_DIALOGUE_MODEL_IDS = new Set<string>([
  ELEVENLABS_DIALOGUE_MODEL_ID_DEFAULT,
  ELEVENLABS_DIALOGUE_MODEL_ID_LEGACY,
])

/**
 * Resolves the Text to Dialogue `model_id`. Unknown or empty config falls back to
 * {@link ELEVENLABS_DIALOGUE_MODEL_ID_DEFAULT}.
 */
export function resolveElevenLabsDialogueModelId(
  configured: string | undefined,
): string {
  const trimmed = configured?.trim()
  if (trimmed && ELEVENLABS_DIALOGUE_MODEL_IDS.has(trimmed)) {
    return trimmed
  }
  return ELEVENLABS_DIALOGUE_MODEL_ID_DEFAULT
}

/**
 * Playback speed bounds for Text to Speech (applied with ffmpeg) and speech-to-speech
 * (`voice_settings.speed`; values outside this range return HTTP 400 `invalid_voice_settings`).
 */
export const ELEVENLABS_CLASSIC_TTS_SPEED_MIN = 0.7
export const ELEVENLABS_CLASSIC_TTS_SPEED_MAX = 1.2

/**
 * Emotions (text-to-dialogue) and speech-to-speech use the same **0.7–1.2** range as classic
 * `voice_settings.speed` (ffmpeg post-process when not 1; ElevenLabs STS/TTS API rejects wider values).
 */
export const TTS_EMOTIONS_PLAYBACK_SPEED_MIN = ELEVENLABS_CLASSIC_TTS_SPEED_MIN
export const TTS_EMOTIONS_PLAYBACK_SPEED_MAX = ELEVENLABS_CLASSIC_TTS_SPEED_MAX

/** Credits charged per 1,000 characters of source text (no emotions path). */
export const TEXT_TO_SPEECH_CREDITS_PER_1K_PLAIN = 10
/**
 * Credits charged per 1,000 characters (emotions / dialogue path).
 * **50% more** than {@link TEXT_TO_SPEECH_CREDITS_PER_1K_PLAIN}; internal USD uses the same ratio via `credits / 100`.
 */
export const TEXT_TO_SPEECH_CREDITS_PER_1K_WITH_EMOTIONS = Math.round(
  TEXT_TO_SPEECH_CREDITS_PER_1K_PLAIN * 1.5,
)

/** Floor for any billable text-to-speech generation (after linear character pricing). */
export const TEXT_TO_SPEECH_MIN_CREDITS_PER_GENERATION = 2

/**
 * Example ElevenLabs **Text to Dialogue** audio tags (emotion tagging prefers these spellings).
 * Manual detection also accepts any well-formed `[audio tag]`, not only this list.
 */
export const TEXT_TO_SPEECH_DIALOGUE_AUDIO_TAGS = [
  'calm',
  'cautiously',
  'cheerfully',
  'clears throat',
  'crying',
  'curious',
  'deadpan',
  'elated',
  'excited',
  'flatly',
  'frustrated',
  'gasps',
  'giggling',
  'groaning',
  'gulps',
  'hesitant',
  'hesitates',
  'indecisive',
  'jumping in',
  'laughing',
  'laughs',
  'light chuckle',
  'mischievously',
  'nervous',
  'nervously',
  'pauses',
  'playfully',
  'quizzically',
  'regretful',
  'resigned tone',
  'sad',
  'sigh',
  'sigh of relief',
  'sighs',
  'sorrowful',
  'stammers',
  'tired',
  'whispering',
  'whispers',
] as const

/**
 * Well-formed audio tag: starts with a letter, no nested brackets or newlines,
 * at most 80 characters inside the brackets (Eleven v4 natural-language tags).
 */
const TEXT_TO_SPEECH_BRACKET_AUDIO_TAG = /\[[A-Za-z][^[\]\n]{0,79}\]/

/** True if `sourceText` contains at least one `[audio tag]` cue. */
export function textToSpeechSourceContainsManualDialogueTags(
  sourceText: string,
): boolean {
  return TEXT_TO_SPEECH_BRACKET_AUDIO_TAG.test(sourceText)
}

/**
 * Use dialogue-tier pricing and the Text to Dialogue path (Eleven v4 by default)
 * when "Add emotions" is on, or when it is off but the source already contains
 * manual `[tag]` cues.
 */
export function textToSpeechUsesDialogueTierForCost(input: {
  emotionsEnabled?: boolean
  inlineSourceText?: string
  /** Set by server enrichment / run cost preview when source text is known. */
  manualDialogueTagsInSource?: boolean
}): boolean {
  if (input.emotionsEnabled !== false) return true
  if (input.manualDialogueTagsInSource === true) return true
  const inline =
    typeof input.inlineSourceText === 'string'
      ? input.inlineSourceText.trim()
      : ''
  if (inline.length > 0) {
    return textToSpeechSourceContainsManualDialogueTags(inline)
  }
  return false
}

/**
 * Bill workspace credits from source character count and pricing tier.
 * Minimum {@link TEXT_TO_SPEECH_MIN_CREDITS_PER_GENERATION} credits when length > 0.
 * Linear: ceil(chars × rate / 1000), then floored at that minimum.
 */
export function textToSpeechCreditsFromSourceCharacters(
  sourceCharacters: number,
  useDialogueTierPricing: boolean,
): number {
  const n = Math.max(0, Math.floor(sourceCharacters))
  if (n <= 0) return 0
  const per1k = useDialogueTierPricing
    ? TEXT_TO_SPEECH_CREDITS_PER_1K_WITH_EMOTIONS
    : TEXT_TO_SPEECH_CREDITS_PER_1K_PLAIN
  return Math.max(
    TEXT_TO_SPEECH_MIN_CREDITS_PER_GENERATION,
    Math.ceil((n * per1k) / 1000),
  )
}

/**
 * Character count used for TTS pricing when `billableCharacterCount` is missing
 * (e.g. persisted `Asset.inputs` after server strips that field).
 * Prefer explicit count from debit-time enrichment; otherwise inline prompt text.
 */
export function resolveTextToSpeechBillableCharacterCount(input: {
  billableCharacterCount?: number
  inlineSourceText?: string | undefined
}): number {
  const explicit = input.billableCharacterCount
  if (typeof explicit === 'number' && Number.isFinite(explicit)) {
    return Math.max(0, Math.floor(explicit))
  }
  const inline =
    typeof input.inlineSourceText === 'string'
      ? input.inlineSourceText.trim()
      : ''
  return Math.max(0, inline.length)
}

/**
 * ElevenLabs-compatible **`speed`** for classic TTS, emotions (text-to-dialogue + optional ffmpeg),
 * and speech-to-speech: always {@link ELEVENLABS_CLASSIC_TTS_SPEED_MIN}–{@link ELEVENLABS_CLASSIC_TTS_SPEED_MAX}.
 * `SpeechToSpeechParamsSchema` omits `emotionsEnabled`; validation uses the same bounds.
 */
/** @internal Used by `speech-to-speech` params (omit `emotionsEnabled`). */
export function refineTextToSpeechSpeed(
  data: { emotionsEnabled?: boolean; speed: number },
  ctx: z.RefinementCtx,
): void {
  if (
    data.speed < ELEVENLABS_CLASSIC_TTS_SPEED_MIN ||
    data.speed > ELEVENLABS_CLASSIC_TTS_SPEED_MAX
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Speed must be between ${String(ELEVENLABS_CLASSIC_TTS_SPEED_MIN)} and ${String(ELEVENLABS_CLASSIC_TTS_SPEED_MAX)} (ElevenLabs voice_settings).`,
      path: ['speed'],
    })
  }
}

/** @internal Base shape before speed refinement; `speech-to-speech` omits `emotionsEnabled`. */
export const TextToSpeechParamsBaseSchema = z.object({
  voiceId: z.string().uuid(),
  emotionsEnabled: z.boolean().default(true),
  /** Used by both Text to Speech (`voice_settings`) and dialogue (`settings`). */
  stability: z
    .number()
    .min(0)
    .max(1)
    .default(ELEVENLABS_VOICE_SETTINGS_DEFAULTS.stability),
  /**
   * Text to Speech (`voice_settings.similarity_boost`) and dialogue
   * (`settings.similarity`) on Eleven v4.
   */
  similarityBoost: z
    .number()
    .min(0)
    .max(1)
    .default(ELEVENLABS_VOICE_SETTINGS_DEFAULTS.similarityBoost),
  /** Speech-to-speech only (`voice_settings.style`); ignored by Text to Speech on Eleven v4. */
  style: z
    .number()
    .min(0)
    .max(1)
    .default(ELEVENLABS_VOICE_SETTINGS_DEFAULTS.style),
  /**
   * Playback speed: ElevenLabs `voice_settings.speed` for STS, ffmpeg post-process for Text to
   * Speech: {@link ELEVENLABS_CLASSIC_TTS_SPEED_MIN}–{@link ELEVENLABS_CLASSIC_TTS_SPEED_MAX}.
   */
  speed: z.number().default(ELEVENLABS_VOICE_SETTINGS_DEFAULTS.speed),
  /** Speech-to-speech only (`voice_settings.use_speaker_boost`); ignored by Text to Speech on Eleven v4. */
  useSpeakerBoost: z
    .boolean()
    .default(ELEVENLABS_VOICE_SETTINGS_DEFAULTS.useSpeakerBoost),
})

export const TextToSpeechParamsSchema =
  TextToSpeechParamsBaseSchema.superRefine((data, ctx) => {
    refineTextToSpeechSpeed(data, ctx)
  })
export type TextToSpeechParams = z.infer<typeof TextToSpeechParamsSchema>

/**
 * Either a persisted text `Asset` id (e.g. from summary/translate) **or** inline
 * text from an `InputPrompt` wired to the TTS node (no text asset on the prompt).
 */
export const TextToSpeechGenerationInputSchema = z
  .object({
    voiceId: z.string().uuid(),
    emotionsEnabled: z.boolean().default(true),
    stability: z
      .number()
      .min(0)
      .max(1)
      .default(ELEVENLABS_VOICE_SETTINGS_DEFAULTS.stability),
    similarityBoost: z
      .number()
      .min(0)
      .max(1)
      .default(ELEVENLABS_VOICE_SETTINGS_DEFAULTS.similarityBoost),
    style: z
      .number()
      .min(0)
      .max(1)
      .default(ELEVENLABS_VOICE_SETTINGS_DEFAULTS.style),
    speed: z.number().default(ELEVENLABS_VOICE_SETTINGS_DEFAULTS.speed),
    useSpeakerBoost: z
      .boolean()
      .default(ELEVENLABS_VOICE_SETTINGS_DEFAULTS.useSpeakerBoost),
    /** Snapshot of trimmed source text for deterministic reuse (same asset id, edited text). */
    sourceTextFingerprint: z.string().min(1).optional(),
    /** Set only by cost enrichment (client never sends). */
    billableCharacterCount: z.number().int().nonnegative().optional(),
    /**
     * Set only by server enrichment / cost preview when source text is available.
     * True when "Add emotions" is off but the source contains manual `[tag]` dialogue cues.
     */
    manualDialogueTagsInSource: z.boolean().optional(),
    textAssetId: z.string().uuid().optional(),
    /** Resolved from InputPrompt `params.prompt` when no text asset exists (workflow-only). */
    inlineSourceText: z.string().max(TEXT_LINE_INLINE_MAX).optional(),
  })
  .superRefine((data, ctx) => {
    refineWorkflowTextLineSource(data, ctx)
    refineTextToSpeechSpeed(data, ctx)
  })
export type TextToSpeechGenerationInput = z.infer<
  typeof TextToSpeechGenerationInputSchema
>

function getTextToSpeechParamDefinitions(context: {
  input: Record<string, unknown> | null
  hasReferenceImages: boolean
  params?: Record<string, unknown>
}): ParamDefinition[] {
  void context.input
  void context.hasReferenceImages
  void context.params

  const d = ELEVENLABS_VOICE_SETTINGS_DEFAULTS
  const speedParam: ParamDefinition = {
    type: 'number',
    key: 'speed',
    label: 'paramLabel.elevenLabsSpeed',
    min: ELEVENLABS_CLASSIC_TTS_SPEED_MIN,
    max: ELEVENLABS_CLASSIC_TTS_SPEED_MAX,
    step: 0.05,
    defaultValue: d.speed,
  }
  const similarityParam: ParamDefinition = {
    type: 'number',
    key: 'similarityBoost',
    label: 'paramLabel.elevenLabsSimilarityBoost',
    min: 0,
    max: 1,
    step: 0.05,
    defaultValue: d.similarityBoost,
    hintKey: 'paramHint.elevenLabsSimilarityBoost',
  }

  return [
    {
      type: 'string',
      key: 'voiceId',
      label: 'paramLabel.voice',
      exposeInTemplate: true,
    },
    {
      type: 'boolean',
      key: 'emotionsEnabled',
      label: 'paramLabel.addEmotions',
      booleanPresentation: 'toggle-inline',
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
    similarityParam,
    speedParam,
  ]
}

export const TEXT_TO_SPEECH_FEATURE: GenerationFeatureConfig<
  typeof TextToSpeechGenerationInputSchema,
  'text-to-speech'
> = {
  featureId: 'text-to-speech',
  providerKind: 'elevenlabs',
  executionRoute: 'elevenlabs_tts',
  elevenLabsOperation: 'tts',
  buildElevenLabsRequest(input) {
    const dialogue = textToSpeechUsesDialogueTierForCost(input)
    const modelId = dialogue
      ? ELEVENLABS_DIALOGUE_MODEL_ID_DEFAULT
      : ELEVENLABS_CLASSIC_TTS_MODEL_ID
    const inline =
      typeof input.inlineSourceText === 'string' ? input.inlineSourceText.trim() : ''
    const stability =
      input.stability ?? ELEVENLABS_VOICE_SETTINGS_DEFAULTS.stability
    const similarity =
      input.similarityBoost ?? ELEVENLABS_VOICE_SETTINGS_DEFAULTS.similarityBoost
    return {
      modelId,
      payload: {
        output_format: 'mp3_44100_128',
        model_id: modelId,
        voice_id: input.voiceId,
        ...(inline.length > 0 ? { text: inline } : {}),
        ...(input.textAssetId ? { textAssetId: input.textAssetId } : {}),
        ...(dialogue
          ? {
              endpoint: '/v1/text-to-dialogue',
              settings: {
                stability,
                similarity,
              },
            }
          : {
              endpoint: '/v1/text-to-speech',
              voice_settings: {
                stability,
                similarity_boost: similarity,
              },
            }),
        playbackSpeed: input.speed ?? ELEVENLABS_VOICE_SETTINGS_DEFAULTS.speed,
      },
    }
  },
  nodeType: 'text-to-speech',
  displayName: 'Text to Speech',
  description: 'nodeDesc.textToSpeech',
  outputAssetType: 'audio',
  handleDescriptions: {
    inputs: {
      text: 'handleDesc.textInputToSpeech',
    },
    output: 'handleDesc.outputAudio.textToSpeech',
  },
  getParamDefinitions: getTextToSpeechParamDefinitions,
  falModels: {
    textToImage: TEXT_TO_SPEECH_INTERNAL_MODEL,
    imageToImage: TEXT_TO_SPEECH_INTERNAL_MODEL,
  },
  generationInputSchema: TextToSpeechGenerationInputSchema,
  getFalModelId() {
    return TEXT_TO_SPEECH_INTERNAL_MODEL
  },
  buildFalPayload(input: TextToSpeechGenerationInput) {
    return {
      ...(input.textAssetId
        ? { textAssetId: input.textAssetId }
        : {
            inlineSourceText: input.inlineSourceText ?? '',
          }),
      voiceId: input.voiceId,
      emotionsEnabled: input.emotionsEnabled,
      stability: input.stability,
      similarityBoost: input.similarityBoost,
      style: input.style,
      speed: input.speed,
      useSpeakerBoost: input.useSpeakerBoost,
    }
  },
  costInCredits(input: TextToSpeechGenerationInput) {
    const n = resolveTextToSpeechBillableCharacterCount(input)
    const dialogueTier = textToSpeechUsesDialogueTierForCost(input)
    return textToSpeechCreditsFromSourceCharacters(n, dialogueTier)
  },
  costInDollars(input: TextToSpeechGenerationInput) {
    const credits = textToSpeechCreditsFromSourceCharacters(
      resolveTextToSpeechBillableCharacterCount(input),
      textToSpeechUsesDialogueTierForCost(input),
    )
    if (credits <= 0) return 0
    return roundDollars(credits / 100)
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.textToSpeechWithoutEmotions',
        labelParams: {
          creditsPerThousand: TEXT_TO_SPEECH_CREDITS_PER_1K_PLAIN,
          minCreditsPerGeneration: TEXT_TO_SPEECH_MIN_CREDITS_PER_GENERATION,
        },
        price: TEXT_TO_SPEECH_CREDITS_PER_1K_PLAIN / 100,
        omitCreditsSuffix: true,
      },
      {
        labelKey: 'priceBreakdown.textToSpeechWithEmotions',
        labelParams: {
          creditsPerThousand: TEXT_TO_SPEECH_CREDITS_PER_1K_WITH_EMOTIONS,
          minCreditsPerGeneration: TEXT_TO_SPEECH_MIN_CREDITS_PER_GENERATION,
        },
        price: TEXT_TO_SPEECH_CREDITS_PER_1K_WITH_EMOTIONS / 100,
        omitCreditsSuffix: true,
      },
    ]
  },
  requiresPrompt: false,
}
