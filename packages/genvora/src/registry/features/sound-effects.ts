import { z } from 'zod'
import type { GenerationFeatureConfig } from '../types.js'
import {
  TEXT_LINE_INLINE_MAX,
  refineWorkflowTextLineSource,
} from '../textLineInput.js'

/** Internal marker for registry / logs (not sent to Fal; ElevenLabs is called directly). */
export const ELEVENLABS_SOUND_EFFECTS_MODEL_ID = 'elevenlabs/sound-effects'

/** ElevenLabs Sound Effects API `model_id` (fixed; not exposed in the UI). */
export const ELEVENLABS_SOUND_EFFECTS_API_MODEL_ID = 'eleven_text_to_sound_v3'

export const SOUND_EFFECTS_DURATION_SECONDS_MIN = 1
export const SOUND_EFFECTS_DURATION_SECONDS_MAX = 30
export const SOUND_EFFECTS_DEFAULT_DURATION_SECONDS = 5

/**
 * ElevenLabs list price for Sound Effects (ElevenAPI): **$0.12 per minute**
 * ($0.002 per second), expressed in whole US cents per minute so credit math
 * stays in integers.
 */
export const SOUND_EFFECTS_PROVIDER_CENTS_PER_MINUTE = 12

/** Highest-quality MP3 output format supported by ElevenLabs Sound Effects. */
export const SOUND_EFFECTS_OUTPUT_FORMAT = 'mp3_44100_192' as const
export type SoundEffectsOutputFormat = typeof SOUND_EFFECTS_OUTPUT_FORMAT

export const SoundEffectsParamsSchema = z.object({
  durationSeconds: z
    .number()
    .int()
    .min(SOUND_EFFECTS_DURATION_SECONDS_MIN)
    .max(SOUND_EFFECTS_DURATION_SECONDS_MAX)
    .default(SOUND_EFFECTS_DEFAULT_DURATION_SECONDS),
  loop: z.boolean().default(false),
})
export type SoundEffectsParams = z.infer<typeof SoundEffectsParamsSchema>

export const SoundEffectsGenerationInputSchema = z
  .object({
    durationSeconds: z
      .number()
      .int()
      .min(SOUND_EFFECTS_DURATION_SECONDS_MIN)
      .max(SOUND_EFFECTS_DURATION_SECONDS_MAX)
      .default(SOUND_EFFECTS_DEFAULT_DURATION_SECONDS),
    loop: z.boolean().default(false),
    textAssetId: z.string().uuid().optional(),
    inlineSourceText: z.string().max(TEXT_LINE_INLINE_MAX).optional(),
    sourceTextFingerprint: z.string().min(1).optional(),
  })
  .superRefine((data, ctx) => {
    refineWorkflowTextLineSource(data, ctx)
  })
export type SoundEffectsGenerationInput = z.infer<
  typeof SoundEffectsGenerationInputSchema
>

function normalizeSoundEffectsDurationSeconds(
  durationSeconds: number | undefined,
): number {
  if (
    typeof durationSeconds === 'number' &&
    Number.isFinite(durationSeconds) &&
    durationSeconds >= SOUND_EFFECTS_DURATION_SECONDS_MIN
  ) {
    return Math.min(
      SOUND_EFFECTS_DURATION_SECONDS_MAX,
      Math.ceil(durationSeconds),
    )
  }
  return SOUND_EFFECTS_DEFAULT_DURATION_SECONDS
}

/**
 * Billable credits for a requested duration. 1 credit = 1 US cent of provider
 * cost, rounded **up** to the next whole cent (minimum 1 credit).
 */
export function getSoundEffectsCostInCreditsFromDurationSeconds(
  durationSeconds: number | undefined,
): number {
  const seconds = normalizeSoundEffectsDurationSeconds(durationSeconds)
  return Math.max(
    1,
    Math.ceil((seconds * SOUND_EFFECTS_PROVIDER_CENTS_PER_MINUTE) / 60),
  )
}

export const SOUND_EFFECTS_FEATURE: GenerationFeatureConfig<
  typeof SoundEffectsGenerationInputSchema,
  'sound-effects'
> = {
  featureId: 'sound-effects',
  providerKind: 'elevenlabs',
  executionRoute: 'elevenlabs_sound_effects',
  elevenLabsOperation: 'sound-effects',
  buildElevenLabsRequest(input) {
    const text =
      typeof input.inlineSourceText === 'string' ? input.inlineSourceText.trim() : ''
    return {
      modelId: ELEVENLABS_SOUND_EFFECTS_API_MODEL_ID,
      payload: {
        endpoint: '/v1/sound-generation',
        output_format: SOUND_EFFECTS_OUTPUT_FORMAT,
        model_id: ELEVENLABS_SOUND_EFFECTS_API_MODEL_ID,
        duration_seconds:
          input.durationSeconds ?? SOUND_EFFECTS_DEFAULT_DURATION_SECONDS,
        loop: input.loop ?? false,
        ...(text.length > 0 ? { text } : {}),
        ...(input.textAssetId ? { textAssetId: input.textAssetId } : {}),
      },
    }
  },
  nodeType: 'sound-effects',
  displayName: 'Sound Effects',
  description: 'nodeDesc.soundEffects',
  outputAssetType: 'audio',
  handleDescriptions: {
    inputs: {
      text: 'handleDesc.textInputSoundEffects',
    },
    output: 'handleDesc.outputAudio.soundEffects',
  },
  paramDefinitions: [
    {
      type: 'number',
      key: 'durationSeconds',
      label: 'paramLabel.soundEffectsDuration',
      min: SOUND_EFFECTS_DURATION_SECONDS_MIN,
      max: SOUND_EFFECTS_DURATION_SECONDS_MAX,
      step: 1,
      defaultValue: SOUND_EFFECTS_DEFAULT_DURATION_SECONDS,
    },
    {
      type: 'boolean',
      key: 'loop',
      label: 'paramLabel.soundEffectsLoop',
      booleanPresentation: 'toggle-inline',
      hintKey: 'paramHint.soundEffectsLoop',
    },
  ],
  falModels: {
    textToImage: ELEVENLABS_SOUND_EFFECTS_MODEL_ID,
    imageToImage: ELEVENLABS_SOUND_EFFECTS_MODEL_ID,
  },
  generationInputSchema: SoundEffectsGenerationInputSchema,
  inputRestrictions: {},
  requiresPrompt: false,
  // No reusePolicy: ElevenLabs output varies per run; always allow re-generate.
  getFalModelId() {
    return ELEVENLABS_SOUND_EFFECTS_MODEL_ID
  },
  buildFalPayload(input: SoundEffectsGenerationInput) {
    return {
      ...(input.textAssetId ? { textAssetId: input.textAssetId } : {}),
      ...(input.inlineSourceText
        ? { inlineSourceText: input.inlineSourceText }
        : {}),
      durationSeconds:
        input.durationSeconds ?? SOUND_EFFECTS_DEFAULT_DURATION_SECONDS,
      loop: input.loop ?? false,
    }
  },
  costInCredits(input) {
    return getSoundEffectsCostInCreditsFromDurationSeconds(
      input.durationSeconds,
    )
  },
  costInDollars(input) {
    return (
      getSoundEffectsCostInCreditsFromDurationSeconds(input.durationSeconds) /
      100
    )
  },
  getPriceScenarios() {
    return [
      {
        labelKey: 'priceBreakdown.soundEffects',
        price: 0,
        omitCreditsSuffix: true,
      },
    ]
  },
}
