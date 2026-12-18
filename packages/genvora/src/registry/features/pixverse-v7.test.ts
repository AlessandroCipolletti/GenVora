import { expect, test } from '../expect.js'
import { resolveFeatureFromRouter } from '../router.js'
import {
  PIXVERSE_V7_DEFAULT_ASPECT_RATIO,
  PIXVERSE_V7_DEFAULT_DURATION,
  PIXVERSE_V7_DEFAULT_RESOLUTION,
  PIXVERSE_V7_FAL_MODEL_IMAGE_TO_VIDEO,
  PIXVERSE_V7_FAL_MODEL_REFERENCE_TO_VIDEO,
  PIXVERSE_V7_FAL_MODEL_TEXT_TO_VIDEO,
  PIXVERSE_V7_FEATURE,
  PixverseV7GenerationInputSchema,
  pixverseV7CostInDollars,
} from './pixverse-v7.js'
import {
  getPixverseV7ReferenceMediaIssue,
  pixverseV7BillableReferenceVideoSeconds,
} from './pixverse-v7-reference-media.js'

const IMAGE = '00000000-0000-4000-8000-000000000001'
const VIDEO = '00000000-0000-4000-8000-000000000002'
const AUDIO = '00000000-0000-4000-8000-000000000003'

test('pixverse v7 text to video uses the documented defaults', () => {
  const input = PixverseV7GenerationInputSchema.parse({ prompt: 'A short ad' })
  expect(input.duration).toBe(PIXVERSE_V7_DEFAULT_DURATION)
  expect(input.aspectRatio).toBe(PIXVERSE_V7_DEFAULT_ASPECT_RATIO)
  expect(input.resolution).toBe(PIXVERSE_V7_DEFAULT_RESOLUTION)
  expect(input.generateAudio).toBe(false)
  expect(PIXVERSE_V7_FEATURE.getFalModelId(input)).toBe(PIXVERSE_V7_FAL_MODEL_TEXT_TO_VIDEO)
  expect(PIXVERSE_V7_FEATURE.buildFalPayload(input)).toEqual({
    prompt: 'A short ad',
    duration: 5,
    resolution: '720p',
    aspect_ratio: '9:16',
    generate_audio_switch: false,
  })
  expect(pixverseV7CostInDollars(input)).toBeCloseTo(5 * 0.07104, 5)
})

test('pixverse v7 image to video drops aspect ratio and allows an empty prompt', () => {
  const input = PixverseV7GenerationInputSchema.parse({
    firstFrameAssetId: IMAGE,
    duration: '60',
    resolution: '2k',
    generateAudio: true,
    seed: '7',
  })
  expect(PIXVERSE_V7_FEATURE.getFalModelId(input)).toBe(PIXVERSE_V7_FAL_MODEL_IMAGE_TO_VIDEO)
  expect(PIXVERSE_V7_FEATURE.buildFalPayload(input)).toEqual({
    duration: 60,
    resolution: '2k',
    generate_audio_switch: true,
    seed: 7,
    firstFrameAssetId: IMAGE,
  })
  expect(pixverseV7CostInDollars(input)).toBeCloseTo(60 * 0.2664, 5)
  const keys = PIXVERSE_V7_FEATURE.getParamDefinitions?.({
    input,
    hasReferenceImages: false,
  })?.map((param) => param.key)
  expect(keys).not.toContain('aspectRatio')
})

test('pixverse v7 reference video seconds are ceiled once and added to the output', () => {
  const input = PixverseV7GenerationInputSchema.parse({
    prompt: 'Follow @video_1 and @image_1',
    referenceImageAssetIds: [IMAGE],
    referenceVideoAssetIds: [VIDEO],
    referenceAudioAssetIds: [AUDIO],
    aspectRatio: 'auto',
    resolution: '1080p',
    duration: '5',
    referenceVideoTotalDurationSeconds: 5.3,
  })
  expect(PIXVERSE_V7_FEATURE.getFalModelId(input)).toBe(PIXVERSE_V7_FAL_MODEL_REFERENCE_TO_VIDEO)
  expect(PIXVERSE_V7_FEATURE.buildFalPayload(input).aspect_ratio).toBe('auto')
  expect(pixverseV7BillableReferenceVideoSeconds(5.3)).toBe(6)
  expect(pixverseV7BillableReferenceVideoSeconds(7.5)).toBe(8)
  expect(pixverseV7CostInDollars(input)).toBeCloseTo((5 + 6) * 0.14208, 5)
  expect(PixverseV7GenerationInputSchema.safeParse({
    prompt: 'Mix',
    firstFrameAssetId: IMAGE,
    referenceImageAssetIds: [IMAGE],
  }).success).toBe(false)
  expect(PixverseV7GenerationInputSchema.safeParse({
    prompt: 'Only sound',
    referenceAudioAssetIds: [AUDIO],
  }).success).toBe(false)
  expect(getPixverseV7ReferenceMediaIssue({ referenceVideos: [{ durationSeconds: 2.9 }] })).toBe(
    'clip_too_short',
  )
  expect(
    getPixverseV7ReferenceMediaIssue({
      referenceVideos: [{ durationSeconds: 3.2 }, { durationSeconds: 4.3 }],
    }),
  ).toBeNull()
  expect(
    getPixverseV7ReferenceMediaIssue({
      referenceAudios: [{ durationSeconds: 16 }, { durationSeconds: 16 }],
    }),
  ).toBe('audios_total')
  expect(resolveFeatureFromRouter('video-generation', { model: 'pixverse-v7' })?.featureId).toBe(
    'pixverse-v7',
  )
})
