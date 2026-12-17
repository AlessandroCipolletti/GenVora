import { expect, test } from '../expect.js'
import {
  GEMINI_OMNI_FLASH_FEATURE,
  GEMINI_OMNI_FLASH_FAL_IMAGE_TO_VIDEO,
  GEMINI_OMNI_FLASH_FAL_REFERENCE_TO_VIDEO,
  GEMINI_OMNI_FLASH_FAL_TEXT_TO_VIDEO,
  getGeminiOmniFlashCostInDollars,
  getGeminiOmniFlashDurationSeconds,
  getGeminiOmniFlashFalModelId,
  inferGeminiOmniFlashTask,
} from './gemini-omni-flash.js'

test('Gemini Omni Flash bills by selected output seconds and resolution', () => {
  expect(getGeminiOmniFlashDurationSeconds('3s')).toBe(3)
  expect(getGeminiOmniFlashDurationSeconds('10s')).toBe(10)
  expect(getGeminiOmniFlashCostInDollars('3s', '720p')).toBeCloseTo(0.3)
  expect(getGeminiOmniFlashCostInDollars('10s', '720p')).toBe(1)
  expect(getGeminiOmniFlashCostInDollars('10s', '360p')).toBeCloseTo(0.3)
  expect(getGeminiOmniFlashCostInDollars('10s', '1080p')).toBe(1.5)
  expect(getGeminiOmniFlashCostInDollars('10s', '4k')).toBe(3)
})

test('Gemini Omni Flash task inference follows connected media', () => {
  expect(inferGeminiOmniFlashTask({})).toBe('text_to_video')
  expect(
    inferGeminiOmniFlashTask({
      firstFrameAssetId: '00000000-0000-4000-8000-000000000001',
    }),
  ).toBe('image_to_video')
  expect(
    inferGeminiOmniFlashTask({
      referenceImageAssetIds: ['00000000-0000-4000-8000-000000000002'],
    }),
  ).toBe('reference_to_video')
  expect(
    inferGeminiOmniFlashTask({
      referenceVideoAssetIds: ['00000000-0000-4000-8000-000000000003'],
    }),
  ).toBe('reference_to_video')
})

test('Gemini Omni Flash routes to Fal 1.1 endpoints', () => {
  expect(getGeminiOmniFlashFalModelId({})).toBe(
    GEMINI_OMNI_FLASH_FAL_TEXT_TO_VIDEO,
  )
  expect(
    getGeminiOmniFlashFalModelId({
      firstFrameAssetId: '00000000-0000-4000-8000-000000000001',
    }),
  ).toBe(GEMINI_OMNI_FLASH_FAL_IMAGE_TO_VIDEO)
  expect(
    getGeminiOmniFlashFalModelId({
      referenceImageAssetIds: ['00000000-0000-4000-8000-000000000002'],
    }),
  ).toBe(GEMINI_OMNI_FLASH_FAL_REFERENCE_TO_VIDEO)
})

test('Gemini Omni Flash Fal payload uses integer duration and last frame', () => {
  const payload = GEMINI_OMNI_FLASH_FEATURE.buildFalPayload({
    prompt: 'A glossy sneaker rotates on a pedestal.',
    firstFrameAssetId: '00000000-0000-4000-8000-000000000001',
    lastFrameAssetId: '00000000-0000-4000-8000-000000000002',
    targetDuration: '8s',
    resolution: '1080p',
    aspectRatio: '9:16',
  })

  expect(payload.duration).toBe(8)
  expect(payload.resolution).toBe('1080p')
  expect(payload.aspect_ratio).toBe('9:16')
  expect(payload.firstFrameAssetId).toBe('00000000-0000-4000-8000-000000000001')
  expect(payload.lastFrameAssetId).toBe('00000000-0000-4000-8000-000000000002')
})
