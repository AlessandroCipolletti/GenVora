import { describe, expect, test } from '../expect.js'
import {
  BLUR_VIDEO_BACKGROUND_FEATURE,
  getBlurVideoBackgroundCostInCredits,
  getBlurVideoBackgroundCostInDollars,
} from './blur-video-background.js'

describe('getBlurVideoBackgroundCostInCredits', () => {
  test('unknown duration yields 0 credits', () => {
    expect(getBlurVideoBackgroundCostInCredits({})).toBe(0)
    expect(
      getBlurVideoBackgroundCostInCredits({
        videoDurationSeconds: undefined,
      }),
    ).toBe(0)
  })

  test('6s = 12 credits (2 per billable second)', () => {
    expect(
      getBlurVideoBackgroundCostInCredits({
        videoDurationSeconds: 6,
      }),
    ).toBe(12)
  })

  test('fractional seconds round up to full seconds before rate', () => {
    expect(
      getBlurVideoBackgroundCostInCredits({
        videoDurationSeconds: 5.1,
      }),
    ).toBe(12)
  })
})

describe('getBlurVideoBackgroundCostInDollars', () => {
  test('aligns with credits at 100 credits = $1', () => {
    expect(
      getBlurVideoBackgroundCostInDollars({
        videoDurationSeconds: 6,
      }),
    ).toBe(0.12)
  })
})

describe('BLUR_VIDEO_BACKGROUND_FEATURE', () => {
  test('requires audio restoration after split merge (alpha concat drops audio)', () => {
    expect(
      BLUR_VIDEO_BACKGROUND_FEATURE.requiresAudioRestoration?.({
        videoAssetId: '00000000-0000-4000-8000-000000000001',
      }),
    ).toBe(
      true,
    )
  })

  test('buildFalPayload uses Bria matting with preserve_audio', () => {
    const payload = BLUR_VIDEO_BACKGROUND_FEATURE.buildFalPayload({
      videoAssetId: '00000000-0000-4000-8000-000000000001',
    })
    expect(payload).toEqual({
      videoAssetId: '00000000-0000-4000-8000-000000000001',
      background_color: 'Transparent',
      preserve_audio: true,
      output_container_and_codec: 'webm_vp9',
    })
  })
})
