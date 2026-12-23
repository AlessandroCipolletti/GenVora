import assert from 'node:assert/strict'
import test from 'node:test'
import { creditsFromUsd } from '../creditsMath.js'
import { resolveFeatureInputRestrictions } from '../resolveInputRestrictions.js'
import {
  MIRELO_SFX_20_DEFAULT_AUDIO_FORMAT,
  MIRELO_SFX_20_FAL_TEXT_TO_AUDIO,
  MIRELO_SFX_20_FAL_VIDEO_TO_AUDIO,
  MIRELO_SFX_20_FAL_VIDEO_TO_VIDEO,
  MIRELO_SFX_20_FEATURE,
  MireloSfx20GenerationInputSchema,
} from './mirelo-sfx-2-0.js'
import { mireloSfx20CostUsd } from './mirelo-sfx-2-0-pricing.js'

const VIDEO = '00000000-0000-4000-8000-000000000003'

function parse(input: Record<string, unknown> = {}) {
  return MireloSfx20GenerationInputSchema.parse({
    prompt: 'Heavy rain on a metal roof with distant thunder',
    ...input,
  })
}

test('mirelo sfx 2.0 routes text, video-to-audio, and video-to-video', () => {
  assert.equal(MIRELO_SFX_20_FEATURE.getFalModelId(parse()), MIRELO_SFX_20_FAL_TEXT_TO_AUDIO)
  assert.equal(
    MIRELO_SFX_20_FEATURE.getFalModelId(
      MireloSfx20GenerationInputSchema.parse({ videoAssetId: VIDEO, videoDurationSeconds: 8 }),
    ),
    MIRELO_SFX_20_FAL_VIDEO_TO_AUDIO,
  )
  assert.equal(
    MIRELO_SFX_20_FEATURE.getFalModelId(
      MireloSfx20GenerationInputSchema.parse({
        videoAssetId: VIDEO,
        mode: 'video-to-video',
        videoDurationSeconds: 8,
      }),
    ),
    MIRELO_SFX_20_FAL_VIDEO_TO_VIDEO,
  )
  assert.equal(parse().numSamples, 2)
  assert.equal(parse().uploadAudioFormat, MIRELO_SFX_20_DEFAULT_AUDIO_FORMAT)
  assert.equal(parse({ numSamples: '', uploadAudioFormat: '' }).numSamples, 2)
  assert.equal(parse({ uploadAudioFormat: '' }).uploadAudioFormat, 'wav')
  assert.equal(
    MIRELO_SFX_20_FEATURE.getFalModelId({
      videoAssetId: VIDEO,
      mode: '',
    } as never),
    MIRELO_SFX_20_FAL_VIDEO_TO_AUDIO,
  )
})

test('mirelo sfx 2.0 payload keeps host ids and Fal defaults', () => {
  const text = MIRELO_SFX_20_FEATURE.buildFalPayload(parse())
  assert.equal(text.prompt, 'Heavy rain on a metal roof with distant thunder')
  assert.equal(text.duration, 30)
  assert.equal(text.num_samples, 2)
  assert.equal(text.upload_audio_format, 'wav')
  assert.equal(text.videoAssetId, undefined)
  const video = MIRELO_SFX_20_FEATURE.buildFalPayload(
    MireloSfx20GenerationInputSchema.parse({
      videoAssetId: VIDEO,
      prompt: '  Distant sirens  ',
      duration: '8.5',
      numSamples: '1',
      seed: '7',
      preserveSpeech: false,
      returnSpeech: true,
      uploadAudioFormat: 'mp3',
      uploadAudioBitrateKbps: '128',
      videoDurationSeconds: 12,
    }),
  )
  assert.equal(video.videoAssetId, VIDEO)
  assert.equal(video.prompt, 'Distant sirens')
  assert.equal(video.duration, 8.5)
  assert.equal(video.num_samples, 1)
  assert.equal(video.seed, 7)
  assert.equal(video.preserve_speech, false)
  assert.equal(video.return_speech, true)
  assert.equal(video.upload_audio_bitrate_kbps, 128)
  const mixed = MIRELO_SFX_20_FEATURE.buildFalPayload(
    MireloSfx20GenerationInputSchema.parse({
      videoAssetId: VIDEO,
      mode: 'video-to-video',
      videoDurationSeconds: 8,
    }),
  )
  assert.equal(mixed.upload_audio_format, undefined)
  assert.equal(mixed.return_speech, undefined)
  assert.equal(mixed.duration, 10)
})

test('mirelo sfx 2.0 rejects values outside the Fal limits', () => {
  assert.throws(() => MireloSfx20GenerationInputSchema.parse({}))
  assert.throws(() => parse({ prompt: '' }))
  assert.equal(parse({ prompt: 'a'.repeat(2000) }).prompt?.length, 2000)
  assert.throws(() => parse({ prompt: 'a'.repeat(2001) }))
  assert.equal(parse({ negativePrompt: 'a'.repeat(1000) }).negativePrompt?.length, 1000)
  assert.throws(() => parse({ negativePrompt: 'a'.repeat(1001) }))
  assert.equal(parse({ duration: 0.1 }).duration, 0.1)
  assert.throws(() => parse({ duration: 0.09 }))
  assert.equal(parse({ duration: 600 }).duration, 600)
  assert.throws(() => parse({ duration: 600.1 }))
  assert.throws(() => parse({ numSamples: 1.5 }))
  assert.throws(() => parse({ numSamples: 0 }))
  assert.throws(() => parse({ numSamples: 5 }))
  assert.equal(parse({ seed: -1 }).seed, -1)
  assert.equal(parse({ seed: Number.MAX_SAFE_INTEGER }).seed, Number.MAX_SAFE_INTEGER)
  assert.throws(() => parse({ seed: -2 }))
  assert.throws(() => parse({ seed: 1.2 }))
  assert.throws(() => parse({ seed: Number.MAX_SAFE_INTEGER + 1 }))
  assert.throws(() => parse({ uploadAudioFormat: 'ogg' }))
  assert.throws(() => parse({ uploadAudioFormat: 'wav', uploadAudioBitrateKbps: 128 }))
  assert.throws(() => parse({ uploadAudioFormat: 'flac', uploadAudioBitrateKbps: 128 }))
  assert.equal(parse({ uploadAudioFormat: 'mp3', uploadAudioBitrateKbps: 32 }).uploadAudioBitrateKbps, 32)
  assert.equal(parse({ uploadAudioFormat: 'mp3', uploadAudioBitrateKbps: 128 }).uploadAudioBitrateKbps, 128)
  assert.equal(parse({ uploadAudioFormat: 'mp3', uploadAudioBitrateKbps: 320 }).uploadAudioBitrateKbps, 320)
  assert.throws(() => parse({ uploadAudioFormat: 'mp3', uploadAudioBitrateKbps: 100 }))
  assert.equal(parse({ uploadAudioFormat: 'aac', uploadAudioBitrateKbps: 32 }).uploadAudioBitrateKbps, 32)
  assert.equal(parse({ uploadAudioFormat: 'aac', uploadAudioBitrateKbps: 96 }).uploadAudioBitrateKbps, 96)
  assert.equal(parse({ uploadAudioFormat: 'aac', uploadAudioBitrateKbps: 256 }).uploadAudioBitrateKbps, 256)
  assert.throws(() => parse({ uploadAudioFormat: 'aac', uploadAudioBitrateKbps: 320 }))
  assert.throws(() =>
    MireloSfx20GenerationInputSchema.parse({
      videoAssetId: VIDEO,
      mode: 'video-to-video',
      uploadAudioBitrateKbps: 128,
      videoDurationSeconds: 8,
    }),
  )
  assert.throws(() => parse({ videoAssetId: VIDEO, duration: 0.5, videoDurationSeconds: 8 }))
  assert.equal(
    MireloSfx20GenerationInputSchema.parse({ videoAssetId: VIDEO, duration: 1, videoDurationSeconds: 8 }).duration,
    1,
  )
  assert.equal(
    MireloSfx20GenerationInputSchema.parse({ videoAssetId: VIDEO, duration: 600, videoDurationSeconds: 8 }).duration,
    600,
  )
  assert.throws(() =>
    MireloSfx20GenerationInputSchema.parse({ videoAssetId: VIDEO, duration: 600.1, videoDurationSeconds: 8 }),
  )
  assert.equal(
    MireloSfx20GenerationInputSchema.parse({
      videoAssetId: VIDEO,
      prompt: 'a'.repeat(2000),
      videoDurationSeconds: 8,
    }).prompt?.length,
    2000,
  )
  assert.throws(() =>
    MireloSfx20GenerationInputSchema.parse({
      videoAssetId: VIDEO,
      prompt: 'a'.repeat(2001),
      videoDurationSeconds: 8,
    }),
  )
  assert.throws(() =>
    MireloSfx20GenerationInputSchema.parse({ videoAssetId: VIDEO, videoDurationSeconds: 0.5 }),
  )
  assert.throws(() => parse({ returnSpeech: true }))
  assert.throws(() =>
    MireloSfx20GenerationInputSchema.parse({
      videoAssetId: VIDEO,
      mode: 'video-to-video',
      returnSpeech: true,
      videoDurationSeconds: 8,
    }),
  )
  assert.throws(() => parse({ mode: 'video-to-audio' }))
  assert.equal(
    resolveFeatureInputRestrictions(MIRELO_SFX_20_FEATURE, { prompt: 'rain' }).prompt?.minLength,
    1,
  )
  assert.equal(
    resolveFeatureInputRestrictions(MIRELO_SFX_20_FEATURE, { videoAssetId: VIDEO }).prompt?.minLength,
    0,
  )
  assert.equal(
    resolveFeatureInputRestrictions(MIRELO_SFX_20_FEATURE, { videoAssetId: VIDEO }).video?.maxFileSizeBytes,
    8 * 1024 * 1024,
  )
  const textKeys = MIRELO_SFX_20_FEATURE.getParamDefinitions?.({
    input: { prompt: 'rain' },
    hasReferenceImages: false,
  }).map((param) => param.key)
  assert.equal(textKeys?.includes('preserveSpeech'), false)
  assert.equal(textKeys?.includes('returnSpeech'), false)
  const videoKeys = MIRELO_SFX_20_FEATURE.getParamDefinitions?.({
    input: { videoAssetId: VIDEO },
    hasReferenceImages: false,
  }).map((param) => param.key)
  assert.equal(videoKeys?.includes('preserveSpeech'), true)
  assert.equal(videoKeys?.includes('returnSpeech'), true)
  const mixedKeys = MIRELO_SFX_20_FEATURE.getParamDefinitions?.({
    input: { videoAssetId: VIDEO, mode: 'video-to-video' },
    hasReferenceImages: false,
  }).map((param) => param.key)
  assert.equal(mixedKeys?.includes('returnSpeech'), false)
  assert.equal(mixedKeys?.includes('uploadAudioFormat'), false)
})

test('mirelo sfx 2.0 quotes the published per-second sample rate', () => {
  assert.equal(mireloSfx20CostUsd({ mode: 'text-to-audio' }), 0.9)
  assert.equal(mireloSfx20CostUsd({ mode: 'video-to-audio' }), 0.3)
  assert.equal(mireloSfx20CostUsd({ mode: 'text-to-audio', duration: 10, numSamples: 2 }), 0.3)
  assert.equal(
    mireloSfx20CostUsd({ mode: 'video-to-audio', duration: 10, videoDurationSeconds: 3, numSamples: 2 }),
    0.09,
  )
  assert.equal(MIRELO_SFX_20_FEATURE.costInCredits(parse()), creditsFromUsd(0.9))
  assert.equal(MIRELO_SFX_20_FEATURE.costInDollars(parse({ duration: '10', numSamples: '2' })), 0.3)
  assert.equal(
    MIRELO_SFX_20_FEATURE.costInDollars({
      prompt: 'rain',
      duration: '10',
      numSamples: '2',
    } as never),
    0.3,
  )
  assert.equal(
    MIRELO_SFX_20_FEATURE.costInDollars({
      prompt: 'rain',
      duration: 'nope',
      numSamples: 'nope',
    } as never),
    0.9,
  )
  assert.equal(
    MIRELO_SFX_20_FEATURE.costInDollars({
      videoAssetId: VIDEO,
      duration: 10,
      videoDurationSeconds: 3,
      numSamples: 2,
    } as never),
    0.09,
  )
  assert.equal(mireloSfx20CostUsd({ mode: 'text-to-audio', duration: 9999, numSamples: 99 }), 36)
})
