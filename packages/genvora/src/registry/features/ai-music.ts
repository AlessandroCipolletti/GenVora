import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'
import {
  TEXT_LINE_INLINE_MAX,
  refineWorkflowTextLineSource,
} from '../textLineInput.js'

/** Internal marker for registry / logs (not sent to Fal). */
export const ELEVENLABS_AI_MUSIC_MODEL_ID = 'elevenlabs/ai-music'

/** ElevenLabs Music API `model_id` (fixed; not exposed in the UI). */
export const ELEVENLABS_AI_MUSIC_API_MODEL_ID = 'music_v1'

export const AI_MUSIC_LENGTH_MS_MIN = 3_000
export const AI_MUSIC_LENGTH_MS_MAX = 600_000
export const AI_MUSIC_DEFAULT_LENGTH_MS = 45_000

/** Billable credits per second of requested duration (integer seconds from `musicLengthMs`). */
export const AI_MUSIC_CREDITS_PER_SECOND = 1

/** Highest-quality MP3 output format supported by ElevenLabs Music. */
export const AI_MUSIC_OUTPUT_FORMAT = 'mp3_44100_192' as const
export type AiMusicOutputFormat = typeof AI_MUSIC_OUTPUT_FORMAT

export const AiMusicParamsSchema = z.object({
  musicLengthMs: z
    .number()
    .int()
    .min(AI_MUSIC_LENGTH_MS_MIN)
    .max(AI_MUSIC_LENGTH_MS_MAX)
    .default(AI_MUSIC_DEFAULT_LENGTH_MS),
  forceInstrumental: z.boolean().default(true),
})
export type AiMusicParams = z.infer<typeof AiMusicParamsSchema>

export const AiMusicGenerationInputSchema = z
  .object({
    musicLengthMs: z
      .number()
      .int()
      .min(AI_MUSIC_LENGTH_MS_MIN)
      .max(AI_MUSIC_LENGTH_MS_MAX)
      .default(AI_MUSIC_DEFAULT_LENGTH_MS),
    forceInstrumental: z.boolean().default(true),
    textAssetId: z.string().uuid().optional(),
    inlineSourceText: z.string().max(TEXT_LINE_INLINE_MAX).optional(),
    sourceTextFingerprint: z.string().min(1).optional(),
    /** Set at debit time from `musicLengthMs`. */
    billableMusicLengthMs: z.number().int().positive().optional(),
  })
  .superRefine((data, ctx) => {
    refineWorkflowTextLineSource(data, ctx)
  })
export type AiMusicGenerationInput = z.infer<
  typeof AiMusicGenerationInputSchema
>

export function getAiMusicBillableLengthMs(
  input: Pick<
    AiMusicGenerationInput,
    'musicLengthMs' | 'billableMusicLengthMs'
  >,
): number {
  if (
    typeof input.billableMusicLengthMs === 'number' &&
    Number.isFinite(input.billableMusicLengthMs) &&
    input.billableMusicLengthMs > 0
  ) {
    return input.billableMusicLengthMs
  }
  if (
    typeof input.musicLengthMs === 'number' &&
    Number.isFinite(input.musicLengthMs) &&
    input.musicLengthMs >= AI_MUSIC_LENGTH_MS_MIN
  ) {
    return input.musicLengthMs
  }
  return AI_MUSIC_DEFAULT_LENGTH_MS
}

export function getAiMusicCostInCreditsFromLengthMs(
  lengthMs: number | undefined,
): number {
  const ms =
    typeof lengthMs === 'number' &&
    Number.isFinite(lengthMs) &&
    lengthMs >= AI_MUSIC_LENGTH_MS_MIN
      ? lengthMs
      : AI_MUSIC_DEFAULT_LENGTH_MS
  const seconds = Math.round(ms / 1000)
  return Math.max(1, seconds * AI_MUSIC_CREDITS_PER_SECOND)
}

export const AI_MUSIC_FEATURE: GenerationFeatureConfig<
  typeof AiMusicGenerationInputSchema,
  'ai-music'
> = {
  featureId: 'ai-music',
  providerKind: 'elevenlabs',
  executionRoute: 'elevenlabs_ai_music',
  elevenLabsOperation: 'ai-music',
  buildElevenLabsRequest(input) {
    const prompt =
      typeof input.inlineSourceText === 'string' ? input.inlineSourceText.trim() : ''
    return {
      modelId: ELEVENLABS_AI_MUSIC_API_MODEL_ID,
      payload: {
        endpoint: '/v1/music',
        output_format: AI_MUSIC_OUTPUT_FORMAT,
        model_id: ELEVENLABS_AI_MUSIC_API_MODEL_ID,
        force_instrumental: input.forceInstrumental ?? true,
        music_length_ms: input.musicLengthMs ?? AI_MUSIC_DEFAULT_LENGTH_MS,
        ...(prompt.length > 0 ? { prompt } : {}),
        ...(input.textAssetId ? { textAssetId: input.textAssetId } : {}),
      },
    }
  },
  nodeType: 'ai-music',
  displayName: 'AI Music',
  description: 'nodeDesc.aiMusic',
  outputAssetType: 'audio',
  handleDescriptions: {
    inputs: {
      text: 'handleDesc.textInputAiMusic',
    },
    output: 'handleDesc.outputAudio.aiMusic',
  },
  paramDefinitions: [
    {
      type: 'number',
      key: 'musicLengthMs',
      label: 'paramLabel.aiMusicDuration',
      min: AI_MUSIC_LENGTH_MS_MIN,
      max: AI_MUSIC_LENGTH_MS_MAX,
      step: 1000,
      defaultValue: AI_MUSIC_DEFAULT_LENGTH_MS,
    },
    {
      type: 'boolean',
      key: 'forceInstrumental',
      label: 'paramLabel.aiMusicForceInstrumental',
      booleanPresentation: 'toggle-inline',
      hintKey: 'paramHint.aiMusicForceInstrumental',
    },
  ],
  falModels: {
    textToImage: ELEVENLABS_AI_MUSIC_MODEL_ID,
    imageToImage: ELEVENLABS_AI_MUSIC_MODEL_ID,
  },
  generationInputSchema: AiMusicGenerationInputSchema,
  inputRestrictions: {},
  requiresPrompt: false,
  // No reusePolicy: ElevenLabs Music output varies per run; always allow re-generate.
  getFalModelId() {
    return ELEVENLABS_AI_MUSIC_MODEL_ID
  },
  buildFalPayload(input: AiMusicGenerationInput) {
    return {
      ...(input.textAssetId ? { textAssetId: input.textAssetId } : {}),
      ...(input.inlineSourceText
        ? { inlineSourceText: input.inlineSourceText }
        : {}),
      musicLengthMs: input.musicLengthMs ?? AI_MUSIC_DEFAULT_LENGTH_MS,
      forceInstrumental: input.forceInstrumental,
    }
  },
  costInCredits(input) {
    return getAiMusicCostInCreditsFromLengthMs(
      getAiMusicBillableLengthMs(input),
    )
  },
  costInDollars(input) {
    return (
      getAiMusicCostInCreditsFromLengthMs(getAiMusicBillableLengthMs(input)) /
      100
    )
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.aiMusic',
        labelParams: {
          creditsPerSecond: AI_MUSIC_CREDITS_PER_SECOND,
        },
        price: 0,
        omitCreditsSuffix: true,
      },
    ]
  },
}
