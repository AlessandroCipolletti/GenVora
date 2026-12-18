import { expect, test } from '../expect.js'
import { resolveFeatureFromRouter } from '../router.js'
import { FLUX_31_VIDEO_SAFETY_TOLERANCE } from './flux-3-1-video-fal-limits.js'
import { getFlux31VideoReferenceIssue } from './flux-3-1-video-reference-media.js'
import {
  FLUX_31_VIDEO_DEFAULT_ASPECT_RATIO,
  FLUX_31_VIDEO_DEFAULT_DURATION,
  FLUX_31_VIDEO_DEFAULT_RESOLUTION,
  FLUX_31_VIDEO_DEFAULT_TIER,
  FLUX_31_VIDEO_FEATURE,
  Flux31VideoGenerationInputSchema,
  flux31VideoCostInDollars,
} from './flux-3-1-video.js'

const IMAGE = '00000000-0000-4000-8000-000000000001'
const VIDEO = '00000000-0000-4000-8000-000000000002'
const AUDIO = '00000000-0000-4000-8000-000000000003'

test('flux 3.1 video quotes quality text-to-video at the list rate', () => {
  const input = Flux31VideoGenerationInputSchema.parse({ prompt: 'A rooftop' })
  expect(input.duration).toBe(FLUX_31_VIDEO_DEFAULT_DURATION)
  expect(input.resolution).toBe(FLUX_31_VIDEO_DEFAULT_RESOLUTION)
  expect(input.aspectRatio).toBe(FLUX_31_VIDEO_DEFAULT_ASPECT_RATIO)
  expect(input.tier).toBe(FLUX_31_VIDEO_DEFAULT_TIER)
  expect(FLUX_31_VIDEO_FEATURE.getFalModelId(input)).toBe('blackforestlabs/flux-3.1/text-to-video')
  const payload = FLUX_31_VIDEO_FEATURE.buildFalPayload(input)
  expect(payload.duration).toBe(5)
  expect(payload.safety_tolerance).toBe(FLUX_31_VIDEO_SAFETY_TOLERANCE)
  expect(flux31VideoCostInDollars(input)).toBeCloseTo(0.6, 5)
  expect(flux31VideoCostInDollars({ ...input, resolution: '2160p' })).toBeCloseTo(5 * 0.41, 5)
  expect(flux31VideoCostInDollars({ ...input, tier: 'fast' })).toBeCloseTo(0.5, 5)
  expect(FLUX_31_VIDEO_FEATURE.getFalModelId({ ...input, tier: 'fast' })).toBe(
    'blackforestlabs/flux-3.1/fast/text-to-video',
  )
})

test('flux 3.1 video routes a start frame and references onto different endpoints', () => {
  const frame = Flux31VideoGenerationInputSchema.parse({
    prompt: 'Hold',
    firstFrameAssetId: IMAGE,
    tier: 'fast',
    resolution: '1080p',
    duration: '5',
  })
  expect(FLUX_31_VIDEO_FEATURE.getFalModelId(frame)).toBe('blackforestlabs/flux-3.1/fast/image-to-video')
  expect(FLUX_31_VIDEO_FEATURE.buildFalPayload(frame).firstFrameAssetId).toBe(IMAGE)
  expect(flux31VideoCostInDollars(frame)).toBeCloseTo(5 * 0.2, 5)

  const refs = Flux31VideoGenerationInputSchema.parse({
    prompt: 'image 1 walks past video 1',
    referenceImageAssetIds: [IMAGE],
    referenceVideoAssetIds: [VIDEO],
    referenceAudioAssetIds: [AUDIO],
    resolution: '720p',
    duration: '5',
  })
  expect(FLUX_31_VIDEO_FEATURE.getFalModelId(refs)).toBe('blackforestlabs/flux-3.1/reference-to-video')
  expect(flux31VideoCostInDollars(refs)).toBeCloseTo(0.65, 5)
  expect(flux31VideoCostInDollars({ ...refs, tier: 'fast', resolution: '2160p' })).toBeCloseTo(5 * 0.42, 5)

  expect(
    Flux31VideoGenerationInputSchema.safeParse({
      prompt: 'Mix',
      firstFrameAssetId: IMAGE,
      referenceImageAssetIds: [IMAGE],
    }).success,
  ).toBe(false)
  expect(Flux31VideoGenerationInputSchema.safeParse({ prompt: '' }).success).toBe(false)

  const auto = Flux31VideoGenerationInputSchema.parse({ prompt: 'Choose', duration: 'auto' })
  expect(FLUX_31_VIDEO_FEATURE.buildFalPayload(auto).duration).toBe('auto')
  expect(flux31VideoCostInDollars(auto)).toBeCloseTo(0.6, 5)
  expect(getFlux31VideoReferenceIssue({ referenceAudios: [{ durationSeconds: 61 }] })).toBe('audio_too_long')
  expect(
    resolveFeatureFromRouter('video-generation', { model: 'flux-3-1-video' })?.featureId,
  ).toBe('flux-3-1-video')
})
