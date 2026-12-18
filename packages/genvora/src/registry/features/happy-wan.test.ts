import { expect, test } from '../expect.js'
import { resolveFeatureFromRouter } from '../router.js'
import { HAPPY_WAN_EDIT_FEATURE } from './happy-wan-edit.js'
import { getHappyWanReferenceMediaIssue } from './happy-wan-reference-media.js'
import {
  HAPPY_WAN_DEFAULT_ASPECT_RATIO,
  HAPPY_WAN_DEFAULT_DURATION,
  HAPPY_WAN_DEFAULT_RESOLUTION,
  HAPPY_WAN_FAL_MODEL_IMAGE_TO_VIDEO,
  HAPPY_WAN_FAL_MODEL_REFERENCE_TO_VIDEO,
  HAPPY_WAN_FAL_MODEL_TEXT_TO_VIDEO,
  HAPPY_WAN_FEATURE,
  HappyWanGenerationInputSchema,
  happyWanCostInDollars,
} from './happy-wan.js'

const IMAGE = '00000000-0000-4000-8000-000000000001'
const VIDEO = '00000000-0000-4000-8000-000000000002'
const AUDIO = '00000000-0000-4000-8000-000000000003'
const SOURCE = '00000000-0000-4000-8000-000000000004'

test('happywan text to video quotes list price at 1080p', () => {
  const input = HappyWanGenerationInputSchema.parse({ prompt: 'A rooftop' })
  expect(input.duration).toBe(HAPPY_WAN_DEFAULT_DURATION)
  expect(input.resolution).toBe(HAPPY_WAN_DEFAULT_RESOLUTION)
  expect(input.aspectRatio).toBe(HAPPY_WAN_DEFAULT_ASPECT_RATIO)
  expect(input.audio).toBe(true)
  expect(HAPPY_WAN_FEATURE.getFalModelId(input)).toBe(HAPPY_WAN_FAL_MODEL_TEXT_TO_VIDEO)
  expect(HAPPY_WAN_FEATURE.buildFalPayload(input).duration).toBe(5)
  expect(happyWanCostInDollars(input)).toBeCloseTo(5 * 0.2, 5)
  expect(happyWanCostInDollars({ ...input, resolution: '720p', duration: '5' })).toBeCloseTo(0.5, 5)
})

test('happywan routes frames and bills reference video at the output rate', () => {
  const endOnly = HappyWanGenerationInputSchema.parse({
    prompt: 'Hold',
    lastFrameAssetId: IMAGE,
  })
  expect(HAPPY_WAN_FEATURE.getFalModelId(endOnly)).toBe(HAPPY_WAN_FAL_MODEL_IMAGE_TO_VIDEO)

  const refs = HappyWanGenerationInputSchema.parse({
    prompt: 'Image 1 walks past Video 1',
    referenceImageAssetIds: [IMAGE],
    referenceVideoAssetIds: [VIDEO],
    referenceAudioAssetIds: [AUDIO],
    resolution: '720p',
    duration: '5',
    referenceVideoTotalDurationSeconds: 5,
  })
  expect(HAPPY_WAN_FEATURE.getFalModelId(refs)).toBe(HAPPY_WAN_FAL_MODEL_REFERENCE_TO_VIDEO)
  expect(happyWanCostInDollars(refs)).toBeCloseTo(1, 5)
  expect(
    HappyWanGenerationInputSchema.safeParse({
      prompt: 'Mix',
      firstFrameAssetId: IMAGE,
      referenceImageAssetIds: [IMAGE],
    }).success,
  ).toBe(false)
  const auto = HappyWanGenerationInputSchema.parse({ prompt: 'Choose', duration: 'auto' })
  expect(HAPPY_WAN_FEATURE.buildFalPayload(auto).duration).toBeNull()
})

test('happywan edit follows the source and bills output plus input seconds', () => {
  const input = HAPPY_WAN_EDIT_FEATURE.generationInputSchema.parse({
    prompt: 'Convert the scene to claymation',
    videoAssetId: SOURCE,
    resolution: '1080p',
    videoDurationSeconds: 10,
  })
  expect(HAPPY_WAN_EDIT_FEATURE.getFalModelId(input)).toBe('alibaba/happy-wan/edit-video')
  expect(HAPPY_WAN_EDIT_FEATURE.buildFalPayload(input).duration).toBe(undefined)
  expect(HAPPY_WAN_EDIT_FEATURE.costInDollars(input)).toBeCloseTo(4, 5)
  expect(
    HAPPY_WAN_EDIT_FEATURE.costInDollars({
      ...input,
      referenceVideoTotalDurationSeconds: 5,
    }),
  ).toBeCloseTo(5, 5)
  expect(getHappyWanReferenceMediaIssue({ referenceVideos: [{ durationSeconds: 1.5 }] })).toBe('clip_too_short')
  expect(resolveFeatureFromRouter('video-generation', { model: 'happy-wan' })?.featureId).toBe('happy-wan')
  expect(resolveFeatureFromRouter('video-generation', { model: 'happy-wan-edit' })?.featureId).toBe('happy-wan-edit')
})