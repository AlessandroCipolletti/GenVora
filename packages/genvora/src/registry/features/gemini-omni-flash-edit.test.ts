import { expect, test } from '../expect.js'
import { hasGenerationInputHandle } from '../types.js'
import {
  GEMINI_OMNI_FLASH_EDIT_FEATURE,
  getGeminiOmniFlashEditCostInDollars,
  isGeminiOmniFlashEditInputVideoTooLong,
} from './gemini-omni-flash-edit.js'

test('Gemini Omni Flash edit exposes video input handle', () => {
  expect(
    hasGenerationInputHandle(
      GEMINI_OMNI_FLASH_EDIT_FEATURE.handleDescriptions,
      'video',
    ),
  ).toBe(true)
})

test('Gemini Omni Flash edit flags source videos longer than 10 seconds', () => {
  expect(isGeminiOmniFlashEditInputVideoTooLong(undefined)).toBe(false)
  expect(isGeminiOmniFlashEditInputVideoTooLong(10)).toBe(false)
  expect(isGeminiOmniFlashEditInputVideoTooLong(10.04)).toBe(false)
  expect(isGeminiOmniFlashEditInputVideoTooLong(10.16)).toBe(true)
})

test('Gemini Omni Flash edit bills by input duration and resolution', () => {
  expect(
    getGeminiOmniFlashEditCostInDollars({
      videoDurationSeconds: 8,
      resolution: '720p',
    }),
  ).toBeCloseTo(0.8)
  expect(
    getGeminiOmniFlashEditCostInDollars({
      videoDurationSeconds: 8,
      resolution: '4k',
    }),
  ).toBeCloseTo(2.4)
})

test('Gemini Omni Flash edit Fal payload includes resolution', () => {
  const payload = GEMINI_OMNI_FLASH_EDIT_FEATURE.buildFalPayload({
    prompt: 'Replace the bottle with an apple',
    videoAssetId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    resolution: '1080p',
  })
  expect(payload.resolution).toBe('1080p')
  expect(payload.videoAssetId).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
})
