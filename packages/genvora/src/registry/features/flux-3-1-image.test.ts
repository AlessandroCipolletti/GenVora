import { expect, test } from '../expect.js'
import { resolveFeatureFromRouter } from '../router.js'
import {
  FLUX_31_IMAGE_DEFAULT_ASPECT_RATIO,
  FLUX_31_IMAGE_DEFAULT_OUTPUT_FORMAT,
  FLUX_31_IMAGE_DEFAULT_RESOLUTION,
  FLUX_31_IMAGE_DEFAULT_TIER,
  FLUX_31_IMAGE_FEATURE,
  Flux31ImageGenerationInputSchema,
  flux31ImageCostInDollars,
} from './flux-3-1-image.js'

const IMAGE = '00000000-0000-4000-8000-000000000001'
const BOX = { x_min: 0.3, y_min: 0.4, x_max: 0.7, y_max: 0.9 }

test('flux 3.1 image quotes quality 1K and keeps a layout box', () => {
  const input = Flux31ImageGenerationInputSchema.parse({
    prompt: 'A red fox <fox>',
    boundingBoxes: JSON.stringify([{ description: 'a red fox', label: 'fox', box: BOX }]),
  })
  expect(input.resolution).toBe(FLUX_31_IMAGE_DEFAULT_RESOLUTION)
  expect(input.aspectRatio).toBe(FLUX_31_IMAGE_DEFAULT_ASPECT_RATIO)
  expect(input.tier).toBe(FLUX_31_IMAGE_DEFAULT_TIER)
  expect(input.outputFormat).toBe(FLUX_31_IMAGE_DEFAULT_OUTPUT_FORMAT)
  expect(input.enablePromptExpansion).toBe(false)
  expect(FLUX_31_IMAGE_FEATURE.getFalModelId(input)).toBe('blackforestlabs/flux-3.1/text-to-image')
  const payload = FLUX_31_IMAGE_FEATURE.buildFalPayload(input)
  expect(payload.bounding_boxes).toEqual([{ description: 'a red fox', label: 'fox', box: BOX }])
  expect(payload.safety_tolerance).toBe(2)
  expect(flux31ImageCostInDollars(input)).toBeCloseTo(0.03, 5)
  expect(flux31ImageCostInDollars({ ...input, resolution: '4k', tier: 'fast' })).toBeCloseTo(0.11, 5)
  expect(FLUX_31_IMAGE_FEATURE.getFalModelId({ ...input, tier: 'fast' })).toBe(
    'blackforestlabs/flux-3.1/fast/text-to-image',
  )
})

test('flux 3.1 image routes references to edit and rejects a text box without edges', () => {
  const edit = Flux31ImageGenerationInputSchema.parse({
    prompt: 'Keep <dragon>',
    referenceImageAssetIds: [IMAGE],
    resolution: '2k',
    tier: 'fast',
    boundingBoxes: [{ description: 'a knitted dragon', source_image_index: 0, source_box: BOX, target_box: BOX }],
  })
  expect(FLUX_31_IMAGE_FEATURE.getFalModelId(edit)).toBe('blackforestlabs/flux-3.1/fast/edit-image')
  expect(FLUX_31_IMAGE_FEATURE.buildFalPayload(edit).referenceImageAssetIds).toEqual([IMAGE])
  expect(flux31ImageCostInDollars(edit)).toBeCloseTo(0.04, 5)
  expect(
    Flux31ImageGenerationInputSchema.safeParse({
      prompt: 'Missing box',
      boundingBoxes: [{ description: 'a fox' }],
    }).success,
  ).toBe(false)
  expect(
    Flux31ImageGenerationInputSchema.safeParse({
      prompt: 'Bad index',
      referenceImageAssetIds: [IMAGE],
      boundingBoxes: [{ description: 'a fox', source_image_index: 2 }],
    }).success,
  ).toBe(false)
  expect(resolveFeatureFromRouter('image-generation', { model: 'flux-3-1-image' })?.featureId).toBe(
    'flux-3-1-image',
  )
})
