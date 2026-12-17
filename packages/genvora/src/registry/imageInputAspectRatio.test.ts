import { expect, test } from './expect.js'
import {
  imageAspectRatioBoundsConfigured,
  shouldDeferImageAssetMetadataCheck,
  validateImageAspectRatioPixels,
} from './imageInputAspectRatio.js'

test('bounds configured only when both min and max are valid', () => {
  expect(imageAspectRatioBoundsConfigured(undefined)).toBe(false)
  expect(
    imageAspectRatioBoundsConfigured({
      minAspectRatioWidthOverHeight: 1 / 3,
    }),
  ).toBe(false)
  expect(
    imageAspectRatioBoundsConfigured({
      minAspectRatioWidthOverHeight: 1 / 3,
      maxAspectRatioWidthOverHeight: 3,
    }),
  ).toBe(true)
  expect(
    imageAspectRatioBoundsConfigured({
      minAspectRatioWidthOverHeight: 4,
      maxAspectRatioWidthOverHeight: 3,
    }),
  ).toBe(false)
})

test('validateImageAspectRatioPixels inclusive band 1/3 to 3', () => {
  expect(validateImageAspectRatioPixels(3000, 1000, 1 / 3, 3)).toBe(true)
  expect(validateImageAspectRatioPixels(1000, 1000, 1 / 3, 3)).toBe(true)
  expect(validateImageAspectRatioPixels(1000, 3000, 1 / 3, 3)).toBe(true)
  expect(validateImageAspectRatioPixels(1000, 3200, 1 / 3, 3)).toBe(false)
  expect(validateImageAspectRatioPixels(4000, 1000, 1 / 3, 3)).toBe(false)
  expect(validateImageAspectRatioPixels(1000, 5000, 1 / 3, 3)).toBe(false)
})

test('shouldDeferImageAssetMetadataCheck only defers explicit in-progress statuses', () => {
  const statusById = {
    a1: 'succeeded',
    a2: 'running',
    a3: 'failed',
  } as Record<string, string>

  expect(shouldDeferImageAssetMetadataCheck(undefined, 'a1')).toBe(false)
  expect(shouldDeferImageAssetMetadataCheck(statusById, 'missing')).toBe(false)
  expect(shouldDeferImageAssetMetadataCheck(statusById, 'a1')).toBe(false)
  expect(shouldDeferImageAssetMetadataCheck(statusById, 'a2')).toBe(true)
  expect(shouldDeferImageAssetMetadataCheck(statusById, 'a3')).toBe(false)
})
