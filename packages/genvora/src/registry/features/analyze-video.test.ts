import { expect, test } from '../expect.js'
import {
  ANALYZE_VIDEO_FEATURE,
  AnalyzeVideoGenerationInputSchema,
} from './analyze-video.js'
import {
  getDescribeVideoCostInCredits,
  getDescribeVideoCostInDollars,
} from './describe-video.js'

test('analyze video buildFalPayload uses user prompt without detailed_analysis', () => {
  const payload = ANALYZE_VIDEO_FEATURE.buildFalPayload({
    prompt: 'Does this video contain burned-in captions?',
    videoAssetId: '531c1a8b-dc00-4d81-b4a2-5e3ada441bba',
    videoDurationSeconds: 12.2,
  })
  expect(payload).toEqual({
    videoAssetId: '531c1a8b-dc00-4d81-b4a2-5e3ada441bba',
    prompt: 'Does this video contain burned-in captions?',
  })
})

test('analyze video billing matches describe video helpers', () => {
  const input = AnalyzeVideoGenerationInputSchema.parse({
    prompt: 'What is the aspect ratio?',
    videoAssetId: '531c1a8b-dc00-4d81-b4a2-5e3ada441bba',
    videoDurationSeconds: 12.2,
  })
  expect(ANALYZE_VIDEO_FEATURE.costInCredits(input)).toBe(
    getDescribeVideoCostInCredits(12.2),
  )
  expect(ANALYZE_VIDEO_FEATURE.costInDollars(input)).toBe(
    getDescribeVideoCostInDollars(12.2),
  )
})

test('analyze video requires prompt in reuse policy', () => {
  expect(ANALYZE_VIDEO_FEATURE.reusePolicy?.comparableKeys).toEqual([
    'videoAssetId',
    'prompt',
  ])
  expect(ANALYZE_VIDEO_FEATURE.requiresPrompt).toBe(true)
})
