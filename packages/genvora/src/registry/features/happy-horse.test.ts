import { expect, test } from '../expect.js'
import {
  HAPPY_HORSE_FAL_MODEL_IMAGE_TO_VIDEO,
  HAPPY_HORSE_FAL_MODEL_REFERENCE_TO_VIDEO,
  HAPPY_HORSE_FAL_MODEL_TEXT_TO_VIDEO,
  HAPPY_HORSE_FEATURE,
  HappyHorseAspectRatios,
} from './happy-horse.js'

test('getFalModelId routes to v1.1 endpoints by input mode', () => {
  expect(
    HAPPY_HORSE_FEATURE.getFalModelId({
      prompt: 'A product on a table',
      duration: '10',
    } as never),
  ).toBe(HAPPY_HORSE_FAL_MODEL_TEXT_TO_VIDEO)

  expect(
    HAPPY_HORSE_FEATURE.getFalModelId({
      prompt: 'Animate the scene',
      firstFrameAssetId: '00000000-0000-4000-8000-000000000001',
      duration: '10',
    } as never),
  ).toBe(HAPPY_HORSE_FAL_MODEL_IMAGE_TO_VIDEO)

  expect(
    HAPPY_HORSE_FEATURE.getFalModelId({
      prompt: 'character1 waves',
      referenceImageAssetIds: ['00000000-0000-4000-8000-000000000002'],
      duration: '10',
    } as never),
  ).toBe(HAPPY_HORSE_FAL_MODEL_REFERENCE_TO_VIDEO)
})

test('HappyHorseAspectRatios includes v1.1 cinematic ratios', () => {
  expect(HappyHorseAspectRatios).toContain('21:9')
  expect(HappyHorseAspectRatios).toContain('9:21')
  expect(HappyHorseAspectRatios).toContain('5:4')
  expect(HappyHorseAspectRatios).toContain('4:5')
})

test('getParamDefinitions exposes aspect ratio for text and reference modes', () => {
  const textOnly = HAPPY_HORSE_FEATURE.getParamDefinitions?.({
    input: { prompt: 'test' },
    hasReferenceImages: false,
  } as never)
  expect(textOnly?.some((d) => d.key === 'aspectRatio' && !d.disabled)).toBe(
    true,
  )

  const referenceMode = HAPPY_HORSE_FEATURE.getParamDefinitions?.({
    input: {
      prompt: 'character1 waves',
      referenceImageAssetIds: ['00000000-0000-4000-8000-000000000002'],
    },
    hasReferenceImages: true,
    referenceImagesHandleConnected: true,
  } as never)
  expect(
    referenceMode?.some((d) => d.key === 'aspectRatio' && !d.disabled),
  ).toBe(true)
})

test('getParamDefinitions shows automatic aspect ratio when start frame wire is pending', () => {
  const i2v = HAPPY_HORSE_FEATURE.getParamDefinitions?.({
    input: { firstFrameAssetId: '__connected__', prompt: 'Animate' },
    hasReferenceImages: false,
  } as never)
  const aspectDef = i2v?.find((d) => d.key === 'aspectRatio')
  expect(aspectDef?.disabled).toBe(true)
  expect(aspectDef?.label).toBe('paramLabel.aspectRatioAutomatic')
})

test('getParamDefinitions shows automatic aspect ratio when start frame is connected', () => {
  const i2v = HAPPY_HORSE_FEATURE.getParamDefinitions?.({
    input: null,
    hasReferenceImages: false,
    firstFrameHandleConnected: true,
  } as never)
  const aspectDef = i2v?.find((d) => d.key === 'aspectRatio')
  expect(aspectDef?.disabled).toBe(true)
  expect(aspectDef?.label).toBe('paramLabel.aspectRatioAutomatic')
})

test('costInDollars uses v1.1 Fal list pricing', () => {
  const tenSec720 = HAPPY_HORSE_FEATURE.costInDollars({
    prompt: 'test',
    resolution: '720p',
    duration: '10',
  } as never)
  const tenSec1080 = HAPPY_HORSE_FEATURE.costInDollars({
    prompt: 'test',
    resolution: '1080p',
    duration: '10',
  } as never)
  expect(tenSec720).toBeCloseTo(1.4, 5)
  expect(tenSec1080).toBeCloseTo(1.8, 5)
})
