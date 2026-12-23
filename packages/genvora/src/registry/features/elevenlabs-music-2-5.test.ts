import assert from 'node:assert/strict'
import test from 'node:test'
import { creditsFromUsd } from '../creditsMath.js'
import {
  ELEVENLABS_MUSIC_25_FAL_MODEL,
  ELEVENLABS_MUSIC_25_FEATURE,
  ElevenLabsMusic25GenerationInputSchema,
} from './elevenlabs-music-2-5.js'
import { elevenLabsMusic25CostUsd } from './elevenlabs-music-2-5-pricing.js'

const AUDIO = '00000000-0000-4000-8000-000000000004'

const PLAN = {
  chunks: [
    {
      text: '[Verse 1]\nNeon rain on empty streets',
      durationMs: 15000,
      positiveStyles: ['synthwave', 'analog drum machine'],
      audioReference: { audioAssetId: AUDIO, startMs: 0, endMs: 15000, strength: 'high' },
    },
    {
      text: '[Chorus]\nI keep walking to the beat',
      durationMs: '20000',
      positiveStyles: ['full band'],
      contextAdherence: 'high',
    },
  ],
}

function parse(input: Record<string, unknown> = {}) {
  return ElevenLabsMusic25GenerationInputSchema.parse({
    prompt: 'Mysterious jungle soundtrack',
    ...input,
  })
}

test('elevenlabs music 2.5 routes the Fal endpoint and keeps defaults', () => {
  assert.equal(ELEVENLABS_MUSIC_25_FEATURE.getFalModelId(parse()), ELEVENLABS_MUSIC_25_FAL_MODEL)
  assert.equal(parse().forceInstrumental, false)
  assert.equal(parse().outputFormat, 'mp3_48000_192')
  assert.equal(parse({ outputFormat: '', forceInstrumental: '' }).outputFormat, 'mp3_48000_192')
  assert.equal(parse({ forceInstrumental: 'true' }).forceInstrumental, true)
})

test('elevenlabs music 2.5 payload keeps host ids and Fal defaults', () => {
  const prompt = ELEVENLABS_MUSIC_25_FEATURE.buildFalPayload(parse({ musicLengthMs: '30000' }))
  assert.equal(prompt.prompt, 'Mysterious jungle soundtrack')
  assert.equal(prompt.music_length_ms, 30000)
  assert.equal(prompt.force_instrumental, false)
  assert.equal(prompt.output_format, 'mp3_48000_192')
  assert.equal(prompt.enable_safety_checker, true)
  assert.equal(prompt.composition_plan, undefined)
  assert.equal(prompt.seed, undefined)
  const plan = ELEVENLABS_MUSIC_25_FEATURE.buildFalPayload(
    ElevenLabsMusic25GenerationInputSchema.parse({ compositionPlan: PLAN, seed: '7' }),
  )
  assert.equal(plan.prompt, undefined)
  assert.equal(plan.seed, 7)
  assert.equal(plan.music_length_ms, undefined)
  assert.equal(plan.force_instrumental, undefined)
  const chunks = (plan.composition_plan as { chunks: Array<Record<string, unknown>> }).chunks
  assert.equal(chunks[0]?.duration_ms, 15000)
  assert.deepEqual(chunks[0]?.positive_styles, ['synthwave', 'analog drum machine'])
  assert.equal((chunks[0]?.audio_reference as { audioAssetId?: string }).audioAssetId, AUDIO)
  assert.equal(chunks[1]?.duration_ms, 20000)
})

test('elevenlabs music 2.5 rejects values outside the Fal limits', () => {
  assert.throws(() => ElevenLabsMusic25GenerationInputSchema.parse({}))
  assert.throws(() => parse({ compositionPlan: PLAN }))
  assert.throws(() => parse({ prompt: 'x'.repeat(4101) }))
  assert.throws(() => parse({ musicLengthMs: 2999 }))
  assert.throws(() => parse({ musicLengthMs: 600001 }))
  assert.throws(() => parse({ seed: 1 }))
  assert.throws(() => parse({ outputFormat: 'mp3' }))
  assert.throws(() =>
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: PLAN,
      musicLengthMs: 30000,
    }),
  )
  assert.throws(() =>
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: {
        chunks: [{ text: '[Verse 1]\nline', durationMs: 2000, positiveStyles: ['pop'] }],
      },
    }),
  )
  assert.throws(() =>
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: {
        chunks: [{ text: '[]\nline', durationMs: 3000, positiveStyles: ['pop'] }],
      },
    }),
  )
  assert.throws(() =>
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: {
        chunks: [
          {
            text: 'line',
            durationMs: 3000,
            positiveStyles: ['pop'],
            audioReference: { audioAssetId: AUDIO, startMs: 0, endMs: 30001 },
          },
        ],
      },
    }),
  )
  assert.equal(
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: {
        chunks: [{ text: '[Verse 1]\nline', durationMs: '3000', positiveStyles: ['pop'] }],
      },
    }).compositionPlan?.chunks[0]?.durationMs,
    3000,
  )
  assert.equal(parse({ prompt: 'x'.repeat(4100) }).prompt?.length, 4100)
  assert.throws(() => parse({ seed: -1 }))
  assert.throws(() =>
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: PLAN,
      forceInstrumental: true,
    }),
  )
  assert.throws(() =>
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: {
        chunks: Array.from({ length: 31 }, () => ({
          text: 'line',
          durationMs: 3000,
          positiveStyles: ['pop'],
        })),
      },
    }),
  )
  assert.throws(() =>
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: {
        chunks: [
          { text: 'line', durationMs: 120000, positiveStyles: ['pop'] },
          { text: 'line', durationMs: 120000, positiveStyles: ['pop'] },
          { text: 'line', durationMs: 120000, positiveStyles: ['pop'] },
          { text: 'line', durationMs: 120000, positiveStyles: ['pop'] },
          { text: 'line', durationMs: 120000, positiveStyles: ['pop'] },
          { text: 'line', durationMs: 3000, positiveStyles: ['pop'] },
        ],
      },
    }),
  )
  assert.throws(() =>
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: {
        chunks: [{ text: 'line', durationMs: 120001, positiveStyles: ['pop'] }],
      },
    }),
  )
  assert.throws(() =>
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: {
        chunks: [{ text: Array.from({ length: 31 }, () => 'line').join('\n'), durationMs: 3000, positiveStyles: ['pop'] }],
      },
    }),
  )
  assert.throws(() =>
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: {
        chunks: [{ text: 'x'.repeat(201), durationMs: 3000, positiveStyles: ['pop'] }],
      },
    }),
  )
  assert.throws(() =>
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: {
        chunks: [{ text: `[${'a'.repeat(101)}]\nline`, durationMs: 3000, positiveStyles: ['pop'] }],
      },
    }),
  )
  assert.throws(() =>
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: {
        chunks: [{ text: '   ', durationMs: 3000, positiveStyles: ['pop'] }],
      },
    }),
  )
  assert.equal(
    ElevenLabsMusic25GenerationInputSchema.parse({
      compositionPlan: {
        chunks: [
          {
            text: 'line',
            durationMs: 3000,
            positiveStyles: ['pop'],
            audioReference: { audioAssetId: AUDIO, startMs: 0, endMs: 30000 },
          },
        ],
      },
    }).compositionPlan?.chunks[0]?.audioReference?.endMs,
    30000,
  )
  const promptKeys = ELEVENLABS_MUSIC_25_FEATURE.getParamDefinitions?.({
    input: { prompt: 'song' },
    hasReferenceImages: false,
  }).map((param) => param.key)
  assert.equal(promptKeys?.includes('musicLengthMs'), true)
  assert.equal(promptKeys?.includes('seed'), false)
  const planKeys = ELEVENLABS_MUSIC_25_FEATURE.getParamDefinitions?.({
    input: { compositionPlan: PLAN },
    hasReferenceImages: false,
  }).map((param) => param.key)
  assert.equal(planKeys?.includes('seed'), true)
  assert.equal(planKeys?.includes('musicLengthMs'), false)
})

test('elevenlabs music 2.5 quotes rounded-up output minutes', () => {
  assert.equal(elevenLabsMusic25CostUsd({ musicLengthMs: 30000 }), 0.6)
  assert.equal(elevenLabsMusic25CostUsd({ musicLengthMs: 60000 }), 0.6)
  assert.equal(elevenLabsMusic25CostUsd({ musicLengthMs: 60001 }), 1.2)
  assert.equal(elevenLabsMusic25CostUsd({}), 6)
  assert.equal(elevenLabsMusic25CostUsd({ compositionPlan: PLAN }), 0.6)
  assert.equal(ELEVENLABS_MUSIC_25_FEATURE.costInCredits(parse({ musicLengthMs: 30000 })), creditsFromUsd(0.6))
  assert.equal(
    ELEVENLABS_MUSIC_25_FEATURE.costInDollars({
      prompt: 'song',
      musicLengthMs: '90000',
    } as never),
    1.2,
  )
  assert.equal(
    ELEVENLABS_MUSIC_25_FEATURE.costInDollars({
      prompt: 'song',
      musicLengthMs: 'nope',
    } as never),
    6,
  )
})
