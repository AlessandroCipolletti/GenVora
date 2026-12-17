import { expect, test } from '../expect.js'
import {
  SOUND_EFFECTS_DEFAULT_DURATION_SECONDS,
  SOUND_EFFECTS_DURATION_SECONDS_MAX,
  SOUND_EFFECTS_FEATURE,
  SOUND_EFFECTS_PROVIDER_CENTS_PER_MINUTE,
  SoundEffectsGenerationInputSchema,
  getSoundEffectsCostInCreditsFromDurationSeconds,
} from './sound-effects.js'

test('one credit equals one cent of provider cost, rounded up', () => {
  // $0.12 per minute = $0.002 per second
  expect(SOUND_EFFECTS_PROVIDER_CENTS_PER_MINUTE).toBe(12)
  expect(getSoundEffectsCostInCreditsFromDurationSeconds(5)).toBe(1)
  expect(getSoundEffectsCostInCreditsFromDurationSeconds(10)).toBe(2)
  expect(getSoundEffectsCostInCreditsFromDurationSeconds(15)).toBe(3)
  expect(getSoundEffectsCostInCreditsFromDurationSeconds(30)).toBe(6)
})

test('partial cents are rounded up and minimum is 1 credit', () => {
  expect(getSoundEffectsCostInCreditsFromDurationSeconds(1)).toBe(1)
  expect(getSoundEffectsCostInCreditsFromDurationSeconds(6)).toBe(2)
  expect(getSoundEffectsCostInCreditsFromDurationSeconds(7)).toBe(2)
  expect(getSoundEffectsCostInCreditsFromDurationSeconds(11)).toBe(3)
})

test('invalid or missing duration falls back to the default duration cost', () => {
  const fallback = getSoundEffectsCostInCreditsFromDurationSeconds(
    SOUND_EFFECTS_DEFAULT_DURATION_SECONDS,
  )
  expect(getSoundEffectsCostInCreditsFromDurationSeconds(undefined)).toBe(
    fallback,
  )
  expect(getSoundEffectsCostInCreditsFromDurationSeconds(Number.NaN)).toBe(
    fallback,
  )
  expect(getSoundEffectsCostInCreditsFromDurationSeconds(0)).toBe(fallback)
})

test('duration above the provider maximum is capped when billing', () => {
  expect(getSoundEffectsCostInCreditsFromDurationSeconds(120)).toBe(
    getSoundEffectsCostInCreditsFromDurationSeconds(
      SOUND_EFFECTS_DURATION_SECONDS_MAX,
    ),
  )
})

test('feature cost helpers stay consistent (1 credit = $0.01)', () => {
  const input = SoundEffectsGenerationInputSchema.parse({
    durationSeconds: 20,
    inlineSourceText: 'Rain on a tin roof',
  })
  expect(SOUND_EFFECTS_FEATURE.costInCredits(input)).toBe(4)
  expect(SOUND_EFFECTS_FEATURE.costInDollars(input)).toBe(0.04)
})

test('generation input requires a text source', () => {
  const result = SoundEffectsGenerationInputSchema.safeParse({
    durationSeconds: 5,
  })
  expect(result.success).toBe(false)
})
