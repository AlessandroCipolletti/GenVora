import { expect, test } from '../expect.js'
import { kling40CombinedMediaBillableSeconds } from './kling-4-0-pricing.js'
import { kling40CostInDollars } from './kling-4-0.js'
import { kling40VideoEditUsd } from './kling-4-0-video-edit.js'

test('kling40 combined billing uses input+output with 2x output floor', () => {
  expect(kling40CombinedMediaBillableSeconds(5, 5)).toBe(10)
  expect(kling40CombinedMediaBillableSeconds(2, 5)).toBe(10)
  expect(kling40CombinedMediaBillableSeconds(10, 5)).toBe(15)
})

test('kling40 video edit cost uses combined rate at 720p', () => {
  expect(
    kling40VideoEditUsd({
      duration: '5',
      resolution: '720p',
      videoDurationSeconds: 8,
    }),
  ).toBeCloseTo(13 * 0.094, 5)
})

test('kling40 reference without video refs bills output seconds only', () => {
  expect(
    kling40CostInDollars({
      prompt: 'x',
      duration: '5',
      resolution: '720p',
      referenceImageAssetIds: ['00000000-0000-4000-8000-000000000001'],
    }),
  ).toBeCloseTo(5 * 0.157, 5)
})

test('kling40 reference with video refs uses combined billing', () => {
  expect(
    kling40CostInDollars({
      prompt: 'x',
      duration: '5',
      resolution: '720p',
      referenceVideoAssetIds: ['00000000-0000-4000-8000-000000000002'],
      referenceVideoTotalDurationSeconds: 8,
    }),
  ).toBeCloseTo(13 * 0.094, 5)
})
