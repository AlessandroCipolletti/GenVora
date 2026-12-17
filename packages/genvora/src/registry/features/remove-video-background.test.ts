import { describe, expect, test } from '../expect.js'
import {
  BRIA_REMOVE_VIDEO_BACKGROUND_FEATURE,
  getRemoveVideoBackgroundCostInCredits,
  getRemoveVideoBackgroundCostInDollars,
  REMOVE_VIDEO_BACKGROUND_MODEL,
  REMOVE_VIDEO_BACKGROUND_PRO_MODEL,
} from './remove-video-background.js'

describe('getRemoveVideoBackgroundCostInCredits', () => {
  test('unknown duration yields 0 credits', () => {
    expect(getRemoveVideoBackgroundCostInCredits({})).toBe(0)
    expect(
      getRemoveVideoBackgroundCostInCredits({
        videoDurationSeconds: undefined,
      }),
    ).toBe(0)
  })

  test('6s default = 6 credits (1 per billable second)', () => {
    expect(
      getRemoveVideoBackgroundCostInCredits({
        videoDurationSeconds: 6,
      }),
    ).toBe(6)
  })

  test('6s pro mode = 84 credits (14 per billable second)', () => {
    expect(
      getRemoveVideoBackgroundCostInCredits({
        proMode: true,
        videoDurationSeconds: 6,
      }),
    ).toBe(84)
  })

  test('fractional seconds round up to full seconds before rate', () => {
    expect(
      getRemoveVideoBackgroundCostInCredits({
        videoDurationSeconds: 5.1,
      }),
    ).toBe(6)
  })
})

describe('getRemoveVideoBackgroundCostInDollars', () => {
  test('aligns with credits at 100 credits = $1', () => {
    expect(
      getRemoveVideoBackgroundCostInDollars({
        videoDurationSeconds: 6,
      }),
    ).toBe(0.06)
  })
})

describe('BRIA_REMOVE_VIDEO_BACKGROUND_FEATURE', () => {
  test('requires audio restoration after split merge (alpha concat drops audio)', () => {
    expect(
      BRIA_REMOVE_VIDEO_BACKGROUND_FEATURE.requiresAudioRestoration?.({
        videoAssetId: '00000000-0000-4000-8000-000000000001',
        proMode: false,
        backgroundColor: 'Transparent',
      }),
    ).toBe(true)
  })

  test('uses Bria v3 by default and legacy Bria in pro mode', () => {
    expect(
      BRIA_REMOVE_VIDEO_BACKGROUND_FEATURE.getFalModelId?.({
        videoAssetId: '00000000-0000-4000-8000-000000000001',
        proMode: false,
        backgroundColor: 'Transparent',
      }),
    ).toBe(REMOVE_VIDEO_BACKGROUND_MODEL)
    expect(
      BRIA_REMOVE_VIDEO_BACKGROUND_FEATURE.getFalModelId?.({
        videoAssetId: '00000000-0000-4000-8000-000000000001',
        proMode: true,
        backgroundColor: 'Black',
      }),
    ).toBe(REMOVE_VIDEO_BACKGROUND_PRO_MODEL)
  })

  test('buildFalPayload switches between v3 matting and pro background color', () => {
    expect(
      BRIA_REMOVE_VIDEO_BACKGROUND_FEATURE.buildFalPayload({
        videoAssetId: '00000000-0000-4000-8000-000000000001',
        proMode: false,
        backgroundColor: 'Transparent',
      }),
    ).toEqual({
      videoAssetId: '00000000-0000-4000-8000-000000000001',
      background_color: 'Transparent',
      preserve_audio: true,
      output_container_and_codec: 'webm_vp9',
    })
    expect(
      BRIA_REMOVE_VIDEO_BACKGROUND_FEATURE.buildFalPayload({
        videoAssetId: '00000000-0000-4000-8000-000000000001',
        proMode: true,
        backgroundColor: 'Black',
      }),
    ).toEqual({
      videoAssetId: '00000000-0000-4000-8000-000000000001',
      background_color: 'Black',
      output_container_and_codec: 'webm_vp9',
    })
  })

  test('pro mode uses 29s chunk limit via resolveInputRestrictions', () => {
    expect(
      BRIA_REMOVE_VIDEO_BACKGROUND_FEATURE.resolveInputRestrictions?.({
        videoAssetId: '00000000-0000-4000-8000-000000000001',
        proMode: true,
        backgroundColor: 'Transparent',
      })?.video?.maxDurationSeconds,
    ).toBe(29)
  })
})
