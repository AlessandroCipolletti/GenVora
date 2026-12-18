import { expect, test } from '../expect.js'
import { resolveFeatureFromRouter } from '../router.js'
import {
  MUSE_IMAGE_2_FAL_EDIT,
  MUSE_IMAGE_2_FAL_TEXT,
  MUSE_IMAGE_2_FEATURE,
  MuseImage2GenerationInputSchema,
  museImage2CostInDollars,
} from './muse-image-2.js'

const IMAGE = '00000000-0000-4000-8000-000000000001'

test('muse image 2 quotes one image and can pin an exact size', () => {
  const input = MuseImage2GenerationInputSchema.parse({ prompt: 'A poster' })
  expect(input.numImages).toBe(1)
  expect(input.outputFormat).toBe('webp')
  expect(MUSE_IMAGE_2_FEATURE.getFalModelId(input)).toBe(MUSE_IMAGE_2_FAL_TEXT)
  expect(MUSE_IMAGE_2_FEATURE.buildFalPayload(input).image_size).toBe(undefined)
  expect(museImage2CostInDollars(input)).toBeCloseTo(0.01, 5)
  expect(museImage2CostInDollars({ numImages: 10 })).toBeCloseTo(0.1, 5)

  const exact = MuseImage2GenerationInputSchema.parse({
    prompt: 'A poster',
    width: 2550,
    height: 1780,
    aspectRatio: '16:9',
    imageSizePreset: 'square',
  })
  expect(MUSE_IMAGE_2_FEATURE.buildFalPayload(exact).image_size).toEqual({ width: 2560, height: 1792 })
  expect(MuseImage2GenerationInputSchema.safeParse({ prompt: 'Tiny', width: 100, height: 100 }).success).toBe(
    false,
  )
})

test('muse image 2 routes references to edit', () => {
  const input = MuseImage2GenerationInputSchema.parse({
    prompt: 'Combine them',
    referenceImageAssetIds: [IMAGE],
    imageSizePreset: 'portrait_16_9',
  })
  expect(MUSE_IMAGE_2_FEATURE.getFalModelId(input)).toBe(MUSE_IMAGE_2_FAL_EDIT)
  expect(MUSE_IMAGE_2_FEATURE.buildFalPayload(input).image_size).toBe('portrait_16_9')
  expect(resolveFeatureFromRouter('image-generation', { model: 'muse-image-2' })?.featureId).toBe('muse-image-2')
})
