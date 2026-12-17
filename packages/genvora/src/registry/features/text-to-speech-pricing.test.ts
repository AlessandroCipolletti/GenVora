import { expect, test } from '../expect.js'
import {
  ELEVENLABS_CLASSIC_TTS_MODEL_ID,
  ELEVENLABS_DIALOGUE_MODEL_ID_DEFAULT,
  ELEVENLABS_DIALOGUE_MODEL_ID_LEGACY,
  TEXT_TO_SPEECH_FEATURE,
  TEXT_TO_SPEECH_MIN_CREDITS_PER_GENERATION,
  TEXT_TO_SPEECH_CREDITS_PER_1K_WITH_EMOTIONS,
  resolveElevenLabsDialogueModelId,
  resolveTextToSpeechBillableCharacterCount,
  textToSpeechCreditsFromSourceCharacters,
  textToSpeechSourceContainsManualDialogueTags,
  textToSpeechUsesDialogueTierForCost,
} from './text-to-speech.js'

test('resolveTextToSpeechBillableCharacterCount prefers explicit count over inline', () => {
  expect(
    resolveTextToSpeechBillableCharacterCount({
      billableCharacterCount: 100,
      inlineSourceText: 'short',
    }),
  ).toBe(100)
})

test('resolveTextToSpeechBillableCharacterCount falls back to trimmed inline', () => {
  expect(
    resolveTextToSpeechBillableCharacterCount({
      inlineSourceText: '  hello  ',
    }),
  ).toBe(5)
})

test('TEXT_TO_SPEECH_FEATURE cost uses inline when billableCharacterCount omitted', () => {
  const credits = TEXT_TO_SPEECH_FEATURE.costInCredits({
    voiceId: '00000000-0000-4000-8000-000000000001',
    emotionsEnabled: true,
    stability: 0.5,
    similarityBoost: 0.75,
    style: 0,
    speed: 1,
    useSpeakerBoost: true,
    inlineSourceText: 'ab',
  } as never)
  expect(credits).toBeGreaterThanOrEqual(
    TEXT_TO_SPEECH_MIN_CREDITS_PER_GENERATION,
  )
  expect(credits).toBe(textToSpeechCreditsFromSourceCharacters(2, true))
})

test('manual dialogue tags accept natural-language brackets, not only the curated list', () => {
  expect(textToSpeechSourceContainsManualDialogueTags('Hi [calm] there')).toBe(
    true,
  )
  expect(
    textToSpeechSourceContainsManualDialogueTags('Stop [shouting] now'),
  ).toBe(true)
  expect(
    textToSpeechSourceContainsManualDialogueTags('Plain line with no tags'),
  ).toBe(false)
  expect(textToSpeechSourceContainsManualDialogueTags('See [1] and []')).toBe(
    false,
  )
})

test('resolveElevenLabsDialogueModelId defaults to v4 and accepts v3 rollback', () => {
  expect(resolveElevenLabsDialogueModelId(undefined)).toBe(
    ELEVENLABS_DIALOGUE_MODEL_ID_DEFAULT,
  )
  expect(resolveElevenLabsDialogueModelId('  eleven_v3  ')).toBe(
    ELEVENLABS_DIALOGUE_MODEL_ID_LEGACY,
  )
  expect(resolveElevenLabsDialogueModelId('eleven_flash_v2_5')).toBe(
    ELEVENLABS_DIALOGUE_MODEL_ID_DEFAULT,
  )
})

test('text-to-speech uses Eleven v4 on both the classic and dialogue paths', () => {
  expect(ELEVENLABS_CLASSIC_TTS_MODEL_ID).toBe('eleven_v4')
  expect(ELEVENLABS_DIALOGUE_MODEL_ID_DEFAULT).toBe('eleven_v4')
})

for (const emotionsEnabled of [true, false]) {
test(
  `TEXT_TO_SPEECH_FEATURE exposes only v4 settings (emotions=${emotionsEnabled})`,
  () => {
    const getParams = TEXT_TO_SPEECH_FEATURE.getParamDefinitions
    if (!getParams) {
      throw new Error('text-to-speech feature is missing getParamDefinitions')
    }
    const keys = getParams({
      input: null,
      hasReferenceImages: false,
      params: { emotionsEnabled },
    }).map((param) => param.key)
    expect(keys).toContain('stability')
    expect(keys).toContain('similarityBoost')
    expect(keys).toContain('speed')
    expect(keys).not.toContain('style')
    expect(keys).not.toContain('useSpeakerBoost')
  },
)
}

test('TEXT_TO_SPEECH_FEATURE cost uses dialogue tier when emotions off but inline has manual [tag]', () => {
  const credits = TEXT_TO_SPEECH_FEATURE.costInCredits({
    voiceId: '00000000-0000-4000-8000-000000000001',
    emotionsEnabled: false,
    stability: 0.5,
    similarityBoost: 0.75,
    style: 0,
    speed: 1,
    useSpeakerBoost: true,
    inlineSourceText: 'Hi [calm] there',
  } as never)
  expect(textToSpeechUsesDialogueTierForCost({ emotionsEnabled: false })).toBe(
    false,
  )
  expect(
    textToSpeechUsesDialogueTierForCost({
      emotionsEnabled: false,
      inlineSourceText: 'Hi [calm] there',
    }),
  ).toBe(true)
  expect(credits).toBe(
    textToSpeechCreditsFromSourceCharacters('Hi [calm] there'.length, true),
  )
  expect(credits).toBe(
    Math.max(
      TEXT_TO_SPEECH_MIN_CREDITS_PER_GENERATION,
      Math.ceil(
        ('Hi [calm] there'.length *
          TEXT_TO_SPEECH_CREDITS_PER_1K_WITH_EMOTIONS) /
          1000,
      ),
    ),
  )
})
