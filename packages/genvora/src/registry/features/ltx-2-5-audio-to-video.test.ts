import assert from 'node:assert/strict'
import test from 'node:test'
import { creditsFromUsd } from '../creditsMath.js'
import { resolveFeatureFromRouter } from '../router.js'
import { resolveFeatureInputRestrictions } from '../resolveInputRestrictions.js'
import {
  LTX_25_A2V_DEFAULT_ASPECT_RATIO,
  LTX_25_A2V_DEFAULT_VARIANT,
  LTX_25_A2V_FAL_FAST,
  LTX_25_A2V_FAL_PRO,
  LTX_25_AUDIO_TO_VIDEO_FEATURE,
  Ltx25AudioToVideoGenerationInputSchema,
  ltx25AudioToVideoCostUsd,
} from './ltx-2-5-audio-to-video.js'

const AUDIO = '00000000-0000-4000-8000-000000000001'
const IMAGE = '00000000-0000-4000-8000-000000000002'

function parse(input: Record<string, unknown> = {}) {
  return Ltx25AudioToVideoGenerationInputSchema.parse({
    audioAssetId: AUDIO,
    prompt: 'A woman whispering to the microphone',
    audioDurationSeconds: 10,
    ...input,
  })
}

test('ltx 2.5 audio-to-video routes pro and fast from the variant', () => {
  assert.equal(LTX_25_AUDIO_TO_VIDEO_FEATURE.getFalModelId(parse()), LTX_25_A2V_FAL_PRO)
  assert.equal(LTX_25_AUDIO_TO_VIDEO_FEATURE.getFalModelId(parse({ variant: 'fast' })), LTX_25_A2V_FAL_FAST)
  assert.equal(parse().variant, LTX_25_A2V_DEFAULT_VARIANT)
  assert.equal(parse().aspectRatio, LTX_25_A2V_DEFAULT_ASPECT_RATIO)
  assert.equal(parse({ variant: '', aspectRatio: '' }).variant, LTX_25_A2V_DEFAULT_VARIANT)
  assert.equal(parse({ variant: '', aspectRatio: '' }).aspectRatio, LTX_25_A2V_DEFAULT_ASPECT_RATIO)
  assert.equal(
    LTX_25_AUDIO_TO_VIDEO_FEATURE.getFalModelId({
      audioAssetId: AUDIO,
      variant: '',
    } as never),
    LTX_25_A2V_FAL_PRO,
  )
  assert.equal(
    resolveFeatureFromRouter('video-generation', { model: 'ltx-2-5-audio-to-video' })?.featureId,
    'ltx-2-5-audio-to-video',
  )
})

test('ltx 2.5 audio-to-video payload keeps host media ids and Fal defaults', () => {
  const payload = LTX_25_AUDIO_TO_VIDEO_FEATURE.buildFalPayload(parse())
  assert.equal(payload.audioAssetId, AUDIO)
  assert.equal(payload.prompt, 'A woman whispering to the microphone')
  assert.equal(payload.aspect_ratio, 'auto')
  assert.equal(payload.enable_safety_checker, true)
  assert.equal(payload.imageAssetId, undefined)
  assert.equal(payload.audioDurationSeconds, undefined)
  assert.equal(payload.variant, undefined)
  const framed = LTX_25_AUDIO_TO_VIDEO_FEATURE.buildFalPayload(
    parse({
      imageAssetId: IMAGE,
      prompt: '  animate the portrait  ',
      aspectRatio: '9:16',
      variant: 'fast',
      audioDurationSeconds: '12.2',
    }),
  )
  assert.equal(framed.imageAssetId, IMAGE)
  assert.equal(framed.prompt, 'animate the portrait')
  assert.equal(framed.aspect_ratio, '9:16')
  const imageOnly = Ltx25AudioToVideoGenerationInputSchema.parse({
    audioAssetId: AUDIO,
    imageAssetId: IMAGE,
    audioDurationSeconds: 8,
  })
  assert.equal(LTX_25_AUDIO_TO_VIDEO_FEATURE.buildFalPayload(imageOnly).prompt, undefined)
  const audioOnly = Ltx25AudioToVideoGenerationInputSchema.parse({
    audioAssetId: AUDIO,
    audioDurationSeconds: 8,
  })
  assert.equal(LTX_25_AUDIO_TO_VIDEO_FEATURE.buildFalPayload(audioOnly).prompt, undefined)
  assert.equal(LTX_25_AUDIO_TO_VIDEO_FEATURE.buildFalPayload(audioOnly).imageAssetId, undefined)
})

test('ltx 2.5 audio-to-video rejects values outside the Fal limits', () => {
  assert.throws(() => Ltx25AudioToVideoGenerationInputSchema.parse({}))
  assert.throws(() => parse({ audioAssetId: 'not-a-uuid' }))
  assert.equal(parse({ prompt: '' }).prompt, undefined)
  assert.equal(
    Ltx25AudioToVideoGenerationInputSchema.parse({
      audioAssetId: AUDIO,
      audioDurationSeconds: 8,
    }).audioAssetId,
    AUDIO,
  )
  assert.equal(parse({ prompt: 'a'.repeat(5000) }).prompt?.length, 5000)
  assert.throws(() => parse({ prompt: 'a'.repeat(5001) }))
  assert.throws(() => parse({ audioDurationSeconds: 1.9 }))
  assert.equal(parse({ audioDurationSeconds: 2 }).audioDurationSeconds, 2)
  assert.equal(parse({ audioDurationSeconds: 10 }).audioDurationSeconds, 10)
  assert.throws(() => parse({ audioDurationSeconds: 10.1 }))
  assert.equal(parse({ variant: 'fast', audioDurationSeconds: 20 }).audioDurationSeconds, 20)
  assert.throws(() => parse({ variant: 'fast', audioDurationSeconds: 20.1 }))
  assert.throws(() => parse({ variant: 'turbo' }))
  assert.throws(() => parse({ aspectRatio: '1:1' }))
  assert.equal(
    Ltx25AudioToVideoGenerationInputSchema.parse({
      audioAssetId: AUDIO,
      imageAssetId: IMAGE,
    }).imageAssetId,
    IMAGE,
  )
  assert.equal(
    resolveFeatureInputRestrictions(LTX_25_AUDIO_TO_VIDEO_FEATURE, {
      audioAssetId: AUDIO,
    }).prompt?.minLength,
    0,
  )
  assert.equal(
    resolveFeatureInputRestrictions(LTX_25_AUDIO_TO_VIDEO_FEATURE, {
      audioAssetId: AUDIO,
      prompt: 'sing',
      variant: 'pro',
    }).audio?.maxDurationSeconds,
    10,
  )
  assert.equal(
    resolveFeatureInputRestrictions(LTX_25_AUDIO_TO_VIDEO_FEATURE, {
      audioAssetId: AUDIO,
      prompt: 'sing',
      variant: 'fast',
    }).audio?.maxDurationSeconds,
    20,
  )
})

test('ltx 2.5 audio-to-video quotes the published per-second rates', () => {
  assert.equal(ltx25AudioToVideoCostUsd(parse()), 1.7)
  assert.equal(ltx25AudioToVideoCostUsd(parse({ variant: 'fast' })), 1.3)
  assert.equal(ltx25AudioToVideoCostUsd({ variant: 'pro' }), 0.34)
  assert.equal(ltx25AudioToVideoCostUsd({ variant: 'fast', audioDurationSeconds: '2' }), 0.26)
  assert.equal(LTX_25_AUDIO_TO_VIDEO_FEATURE.costInCredits(parse()), creditsFromUsd(1.7))
  assert.equal(LTX_25_AUDIO_TO_VIDEO_FEATURE.costInDollars(parse({ audioDurationSeconds: '10' })), 1.7)
  assert.equal(
    LTX_25_AUDIO_TO_VIDEO_FEATURE.costInDollars({
      audioAssetId: AUDIO,
      prompt: 'sing',
      variant: 'fast',
      audioDurationSeconds: 10,
    } as never),
    1.3,
  )
  assert.equal(
    LTX_25_AUDIO_TO_VIDEO_FEATURE.costInDollars({
      audioAssetId: AUDIO,
      variant: 'pro',
      audioDurationSeconds: 'nope',
    } as never),
    0.34,
  )
})
