import { expect, test } from '../expect.js'
import { resolveFeatureFromRouter } from '../router.js'
import { creditsFromUsd } from '../creditsMath.js'
import { SEEDANCE_26_DURATION_AUTO, SEEDANCE_26_REF_IMAGES_MAX } from './seedance-2-6-fal-limits.js'
import { seedance26UsdPerSecond } from './seedance-2-6-pricing.js'
import { getSeedance26ReferenceMediaIssue } from './seedance-2-6-reference-media.js'
import {
  SEEDANCE_26_DEFAULT_ASPECT_RATIO,
  SEEDANCE_26_DEFAULT_DURATION,
  SEEDANCE_26_DEFAULT_RESOLUTION,
  SEEDANCE_26_FAL_MODEL_IMAGE_TO_VIDEO,
  SEEDANCE_26_FAL_MODEL_REFERENCE_TO_VIDEO,
  SEEDANCE_26_FAL_MODEL_TEXT_TO_VIDEO,
  SEEDANCE_26_FEATURE,
  Seedance26GenerationInputSchema,
  getSeedance26BillableDurationSeconds,
  resolveSeedance26FalDuration,
  seedance26CostInDollars,
} from './seedance-2-6.js'

const IMAGE = '00000000-0000-4000-8000-000000000001'
const VIDEO = '00000000-0000-4000-8000-000000000002'
const AUDIO = '00000000-0000-4000-8000-000000000003'

function ids(count: number, series: number): string[] {
  return Array.from({ length: count }, (_, index) => {
    const tail = (series * 0x100 + index).toString(16).padStart(12, '0')
    return `00000000-0000-4000-8000-${tail}`
  })
}

test('seedance 2.6 text to video uses the product defaults', () => {
  const input = Seedance26GenerationInputSchema.parse({ prompt: 'A short ad' })
  expect(input.duration).toBe(SEEDANCE_26_DEFAULT_DURATION)
  expect(input.aspectRatio).toBe(SEEDANCE_26_DEFAULT_ASPECT_RATIO)
  expect(input.resolution).toBe(SEEDANCE_26_DEFAULT_RESOLUTION)
  expect(SEEDANCE_26_FEATURE.getFalModelId(input)).toBe(SEEDANCE_26_FAL_MODEL_TEXT_TO_VIDEO)
  expect(SEEDANCE_26_FEATURE.buildFalPayload(input)).toEqual({
    prompt: 'A short ad',
    resolution: '1080p',
    duration: '10',
    aspect_ratio: '9:16',
    generate_audio: true,
  })
  expect(seedance26CostInDollars(input)).toBeCloseTo(10 * seedance26UsdPerSecond('1080p', false), 5)
  expect(SEEDANCE_26_FEATURE.costInCredits(input)).toBe(creditsFromUsd(seedance26CostInDollars(input)))
})

test('seedance 2.6 duration clamps to 4–30 and auto bills as 10 seconds', () => {
  expect(resolveSeedance26FalDuration('4')).toBe('4')
  expect(resolveSeedance26FalDuration('30')).toBe('30')
  expect(resolveSeedance26FalDuration('auto')).toBe('auto')
  expect(resolveSeedance26FalDuration('31')).toBe('30')
  expect(resolveSeedance26FalDuration('3')).toBe('4')
  expect(getSeedance26BillableDurationSeconds('auto')).toBe(10)
  const auto = seedance26CostInDollars({
    resolution: '720p',
    duration: SEEDANCE_26_DURATION_AUTO,
  })
  const ten = seedance26CostInDollars({ resolution: '720p', duration: '10' })
  expect(auto).toBeCloseTo(ten, 5)
  expect(ten).toBeCloseTo(10 * 0.48816, 5)
})

test('seedance 2.6 image to video forces aspect auto and hides that param', () => {
  const input = Seedance26GenerationInputSchema.parse({
    prompt: 'Push in',
    firstFrameAssetId: IMAGE,
    lastFrameAssetId: VIDEO,
    aspectRatio: '16:9',
    resolution: '4k',
    duration: '8',
  })
  expect(SEEDANCE_26_FEATURE.getFalModelId(input)).toBe(SEEDANCE_26_FAL_MODEL_IMAGE_TO_VIDEO)
  expect(SEEDANCE_26_FEATURE.buildFalPayload(input)).toMatchObject({
    aspect_ratio: 'auto',
    resolution: '4k',
    duration: '8',
    generate_audio: true,
    firstFrameAssetId: IMAGE,
    lastFrameAssetId: VIDEO,
  })
  const keys = SEEDANCE_26_FEATURE.getParamDefinitions?.({
    input,
    hasReferenceImages: false,
    firstFrameHandleConnected: true,
  })?.map((param) => param.key)
  expect(keys).not.toContain('aspectRatio')
  expect(seedance26CostInDollars(input)).toBeCloseTo(8 * seedance26UsdPerSecond('4k', false), 5)
})

test('seedance 2.6 reference video seconds use the lower token rate', () => {
  const input = Seedance26GenerationInputSchema.parse({
    prompt: 'Follow the clip',
    referenceImageAssetIds: [IMAGE],
    referenceVideoAssetIds: [VIDEO],
    referenceAudioAssetIds: [AUDIO],
    resolution: '720p',
    duration: '10',
    aspectRatio: '16:9',
    referenceVideoTotalDurationSeconds: 8,
  })
  expect(SEEDANCE_26_FEATURE.getFalModelId(input)).toBe(SEEDANCE_26_FAL_MODEL_REFERENCE_TO_VIDEO)
  const payload = SEEDANCE_26_FEATURE.buildFalPayload(input)
  expect(payload.referenceVideoAssetIds).toEqual([VIDEO])
  expect(payload.referenceVideoTotalDurationSeconds).toBeUndefined()
  expect(seedance26CostInDollars(input)).toBeCloseTo(18 * seedance26UsdPerSecond('720p', true), 5)
  const imagesOnly = Seedance26GenerationInputSchema.parse({
    prompt: 'Still',
    referenceImageAssetIds: [IMAGE],
    resolution: '720p',
    duration: '10',
  })
  expect(SEEDANCE_26_FEATURE.getFalModelId(imagesOnly)).toBe(SEEDANCE_26_FAL_MODEL_REFERENCE_TO_VIDEO)
  expect(seedance26CostInDollars(imagesOnly)).toBeCloseTo(10 * seedance26UsdPerSecond('720p', false), 5)
  expect(seedance26UsdPerSecond('1080p', false)).toBeGreaterThan(seedance26UsdPerSecond('720p', false))
  expect(seedance26UsdPerSecond('4k', false)).toBeGreaterThan(seedance26UsdPerSecond('1080p', false))
})

test('seedance 2.6 rejects mixed frames and references and over-limit files', () => {
  expect(
    Seedance26GenerationInputSchema.safeParse({
      prompt: 'Mix',
      firstFrameAssetId: IMAGE,
      referenceImageAssetIds: [IMAGE],
    }).success,
  ).toBe(false)
  expect(
    Seedance26GenerationInputSchema.safeParse({
      prompt: 'End only',
      lastFrameAssetId: IMAGE,
    }).success,
  ).toBe(false)
  expect(
    Seedance26GenerationInputSchema.safeParse({
      prompt: 'Too many stills',
      referenceImageAssetIds: ids(SEEDANCE_26_REF_IMAGES_MAX + 1, 1),
    }).success,
  ).toBe(false)
  expect(
    Seedance26GenerationInputSchema.safeParse({
      prompt: 'At the cap',
      referenceImageAssetIds: ids(30, 1),
      referenceVideoAssetIds: ids(10, 2),
      referenceAudioAssetIds: ids(10, 3),
    }).success,
  ).toBe(true)
  expect(getSeedance26ReferenceMediaIssue({ referenceVideos: [{ durationSeconds: 1.7 }] })).toBe('clip_too_short')
  expect(getSeedance26ReferenceMediaIssue({ referenceVideos: [{ durationSeconds: 30.3 }] })).toBe('clip_too_long')
  expect(
    getSeedance26ReferenceMediaIssue({
      referenceVideos: [{ durationSeconds: 16 }, { durationSeconds: 15 }],
    }),
  ).toBe('videos_total')
  expect(getSeedance26ReferenceMediaIssue({ referenceAudios: [{ durationSeconds: 31 }] })).toBe('clip_too_long')
  expect(getSeedance26ReferenceMediaIssue({ referenceVideos: [{ frameRate: 20 }] })).toBe('fps_out_of_range')
  expect(getSeedance26ReferenceMediaIssue({ referenceVideos: [{ width: 200, height: 200 }] })).toBe('dimensions')
  expect(getSeedance26ReferenceMediaIssue({ referenceVideos: [{ width: 2000, height: 400 }] })).toBe('aspect_ratio')
  expect(
    getSeedance26ReferenceMediaIssue({
      referenceVideos: [{ durationSeconds: 5, width: 1280, height: 720, frameRate: 24 }],
    }),
  ).toBeNull()
  expect(resolveFeatureFromRouter('video-generation', { model: 'seedance-2-6' })?.featureId).toBe('seedance-2-6')
})
