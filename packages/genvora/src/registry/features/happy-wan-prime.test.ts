import { expect, test } from '../expect.js'
import { resolveFeatureFromRouter } from '../router.js'
import { HAPPY_WAN_PRIME_EDIT_FEATURE } from './happy-wan-prime-edit.js'
import { HAPPY_WAN_PRIME_EXTEND_FEATURE } from './happy-wan-prime-extend.js'
import { getHappyWanPrimeReferenceMediaIssue } from './happy-wan-prime-reference-media.js'
import {
  HAPPY_WAN_PRIME_DEFAULT_ASPECT_RATIO,
  HAPPY_WAN_PRIME_DEFAULT_DURATION,
  HAPPY_WAN_PRIME_DEFAULT_RESOLUTION,
  HAPPY_WAN_PRIME_FAL_MODEL_IMAGE_TO_VIDEO,
  HAPPY_WAN_PRIME_FAL_MODEL_REFERENCE_TO_VIDEO,
  HAPPY_WAN_PRIME_FAL_MODEL_TEXT_TO_VIDEO,
  HAPPY_WAN_PRIME_FEATURE,
  HappyWanPrimeGenerationInputSchema,
  happyWanPrimeCostInDollars,
  happyWanPrimeNormalizeStoredParams,
} from './happy-wan-prime.js'

const IMAGE = '00000000-0000-4000-8000-000000000001'
const VIDEO = '00000000-0000-4000-8000-000000000002'
const AUDIO = '00000000-0000-4000-8000-000000000003'
const SOURCE = '00000000-0000-4000-8000-000000000004'

test('happywan prime text to video quotes list price and keeps adaptive aspect', () => {
  const input = HappyWanPrimeGenerationInputSchema.parse({ prompt: 'A rooftop' })
  expect(input.duration).toBe(HAPPY_WAN_PRIME_DEFAULT_DURATION)
  expect(input.resolution).toBe(HAPPY_WAN_PRIME_DEFAULT_RESOLUTION)
  expect(input.aspectRatio).toBe(HAPPY_WAN_PRIME_DEFAULT_ASPECT_RATIO)
  expect(input.audio).toBe(true)
  expect(input.hdr).toBe(false)
  expect(HAPPY_WAN_PRIME_FEATURE.getFalModelId(input)).toBe(HAPPY_WAN_PRIME_FAL_MODEL_TEXT_TO_VIDEO)
  expect(HAPPY_WAN_PRIME_FEATURE.buildFalPayload(input).duration).toBe(5)
  expect(happyWanPrimeCostInDollars(input)).toBeCloseTo(5 * 0.28, 5)
  expect(happyWanPrimeCostInDollars({ ...input, resolution: '4k', duration: '5' })).toBeCloseTo(2.55, 5)
  expect(happyWanPrimeCostInDollars({ ...input, resolution: '4k', hdr: true, duration: '5' })).toBeCloseTo(2.95, 5)
})

test('happywan prime routes an end frame and bills reference video separately', () => {
  const endOnly = HappyWanPrimeGenerationInputSchema.parse({
    prompt: 'Hold',
    lastFrameAssetId: IMAGE,
  })
  expect(HAPPY_WAN_PRIME_FEATURE.getFalModelId(endOnly)).toBe(HAPPY_WAN_PRIME_FAL_MODEL_IMAGE_TO_VIDEO)
  expect(HAPPY_WAN_PRIME_FEATURE.buildFalPayload(endOnly).lastFrameAssetId).toBe(IMAGE)

  const refs = HappyWanPrimeGenerationInputSchema.parse({
    prompt: 'Image 1 walks past Video 1',
    referenceImageAssetIds: [IMAGE],
    referenceVideoAssetIds: [VIDEO],
    referenceAudioAssetIds: [AUDIO],
    resolution: '4k',
    duration: '5',
    referenceVideoTotalDurationSeconds: 5,
  })
  expect(HAPPY_WAN_PRIME_FEATURE.getFalModelId(refs)).toBe(HAPPY_WAN_PRIME_FAL_MODEL_REFERENCE_TO_VIDEO)
  expect(happyWanPrimeCostInDollars(refs)).toBeCloseTo(4.1, 5)
  expect(happyWanPrimeCostInDollars({ ...refs, hdr: true })).toBeCloseTo(4.5, 5)
  expect(
    HappyWanPrimeGenerationInputSchema.safeParse({
      prompt: 'Mix',
      firstFrameAssetId: IMAGE,
      referenceImageAssetIds: [IMAGE],
    }).success,
  ).toBe(false)
  expect(HappyWanPrimeGenerationInputSchema.safeParse({ prompt: '   ' }).success).toBe(false)
  expect(happyWanPrimeNormalizeStoredParams({ hdr: true, resolution: '720p' }).resolution).toBe('4k')
  const auto = HappyWanPrimeGenerationInputSchema.parse({ prompt: 'Choose', duration: 'auto' })
  expect(HAPPY_WAN_PRIME_FEATURE.buildFalPayload(auto).duration).toBeNull()
  expect(happyWanPrimeCostInDollars(auto)).toBeCloseTo(5 * 0.28, 5)
})

test('happywan prime extend bills the new segment and the source clip', () => {
  const input = HAPPY_WAN_PRIME_EXTEND_FEATURE.generationInputSchema.parse({
    prompt: 'Follow indoors',
    videoAssetId: SOURCE,
    resolution: '4k',
    duration: '5',
    videoDurationSeconds: 10,
  })
  expect(HAPPY_WAN_PRIME_EXTEND_FEATURE.getFalModelId(input)).toBe(
    'alibaba/happy-wan/prime/extend-video',
  )
  expect(HAPPY_WAN_PRIME_EXTEND_FEATURE.buildFalPayload(input).hdr).toBe(false)
  expect(HAPPY_WAN_PRIME_EXTEND_FEATURE.costInDollars(input)).toBeCloseTo(5.65, 5)
  expect(HAPPY_WAN_PRIME_EXTEND_FEATURE.costInDollars({ ...input, hdr: true })).toBeCloseTo(6.05, 5)
  const hdrPayload = HAPPY_WAN_PRIME_EXTEND_FEATURE.buildFalPayload({ ...input, hdr: true })
  expect(hdrPayload.resolution).toBe('4k')
  expect(hdrPayload.hdr).toBe(true)
  expect(resolveFeatureFromRouter('video-generation', { model: 'happy-wan-prime' })?.featureId).toBe(
    'happy-wan-prime',
  )
  expect(
    resolveFeatureFromRouter('extend-video', { model: 'happy-wan-prime-extend' })?.featureId,
  ).toBe('happy-wan-prime-extend')
})

test('happywan prime edit follows the source length and bills reference video', () => {
  const input = HAPPY_WAN_PRIME_EDIT_FEATURE.generationInputSchema.parse({
    prompt: 'Convert the scene to claymation',
    videoAssetId: SOURCE,
    resolution: '4k',
    videoDurationSeconds: 5,
    referenceVideoTotalDurationSeconds: 5,
  })
  expect(HAPPY_WAN_PRIME_EDIT_FEATURE.getFalModelId(input)).toBe('alibaba/happy-wan/prime/edit-video')
  const payload = HAPPY_WAN_PRIME_EDIT_FEATURE.buildFalPayload(input)
  expect(payload.duration).toBe(undefined)
  expect(payload.aspect_ratio).toBe(undefined)
  expect(HAPPY_WAN_PRIME_EDIT_FEATURE.costInDollars(input)).toBeCloseTo(5.65, 5)
  expect(
    HAPPY_WAN_PRIME_EDIT_FEATURE.costInDollars({
      ...input,
      hdr: true,
      referenceVideoTotalDurationSeconds: 0,
    }),
  ).toBeCloseTo(4.5, 5)
  expect(getHappyWanPrimeReferenceMediaIssue({ referenceVideos: [{ durationSeconds: 1.5 }] })).toBe(
    'clip_too_short',
  )
  expect(getHappyWanPrimeReferenceMediaIssue({ referenceVideos: [{ frameRate: 20 }] })).toBe('fps_out_of_range')
  expect(resolveFeatureFromRouter('video-generation', { model: 'happy-wan-prime-edit' })?.featureId).toBe(
    'happy-wan-prime-edit',
  )
})
