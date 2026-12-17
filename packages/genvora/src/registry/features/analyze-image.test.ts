import { expect, test } from '../expect.js'
import {
  ANALYZE_IMAGE_FEATURE,
  AnalyzeImageGenerationInputSchema,
} from './analyze-image.js'
import {
  DESCRIBE_IMAGE_FLAT_CREDITS,
  DESCRIBE_IMAGE_FLAT_USD,
} from './describe-image.js'

test('analyze image buildFalPayload uses user prompt', () => {
  const payload = ANALYZE_IMAGE_FEATURE.buildFalPayload({
    prompt: 'Is there a logo in the top-right corner?',
    imageAssetId: '531c1a8b-dc00-4d81-b4a2-5e3ada441bba',
  })
  expect(payload).toEqual({
    imageAssetId: '531c1a8b-dc00-4d81-b4a2-5e3ada441bba',
    prompt: 'Is there a logo in the top-right corner?',
  })
})

test('analyze image billing matches describe image flat pricing', () => {
  const input = AnalyzeImageGenerationInputSchema.parse({
    prompt: 'Describe the dominant colors.',
    imageAssetId: '531c1a8b-dc00-4d81-b4a2-5e3ada441bba',
  })
  expect(ANALYZE_IMAGE_FEATURE.costInCredits(input)).toBe(
    DESCRIBE_IMAGE_FLAT_CREDITS,
  )
  expect(ANALYZE_IMAGE_FEATURE.costInDollars(input)).toBe(
    DESCRIBE_IMAGE_FLAT_USD,
  )
})

test('analyze image requires prompt in reuse policy', () => {
  expect(ANALYZE_IMAGE_FEATURE.reusePolicy?.comparableKeys).toEqual([
    'imageAssetId',
    'prompt',
  ])
  expect(ANALYZE_IMAGE_FEATURE.requiresPrompt).toBe(true)
})
