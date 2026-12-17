import { describe, expect, test } from '../expect.js'
import { resolveFeatureFromRouter } from '../router.js'
import {
  HAPPY_WAN_EXTEND_DEFAULT_DURATION,
  HAPPY_WAN_EXTEND_DEFAULT_RESOLUTION,
  HAPPY_WAN_EXTEND_FEATURE,
  HappyWanExtendGenerationInputSchema,
  HappyWanExtendParamsSchema,
  happyWanExtendClipsExceedMax,
} from './happy-wan-extend.js'

const VIDEO_ID = '00000000-0000-4000-8000-000000000002'
const REF_ID = '00000000-0000-4000-8000-000000000003'

const base = {
  prompt: 'Extend Video 1: the camera follows the subject indoors.',
  videoAssetId: VIDEO_ID,
  resolution: '1080p' as const,
  duration: '5' as const,
  audio: true,
}

describe('Happy Wan extend', () => {
  test('defaults resolution, duration, and audio', () => {
    expect(HappyWanExtendParamsSchema.parse({})).toEqual({
      resolution: HAPPY_WAN_EXTEND_DEFAULT_RESOLUTION,
      duration: HAPPY_WAN_EXTEND_DEFAULT_DURATION,
      audio: true,
    })
  })

  test('requires a prompt and a source video', () => {
    expect(HappyWanExtendGenerationInputSchema.safeParse({}).success).toBe(false)
    expect(
      HappyWanExtendGenerationInputSchema.safeParse({
        prompt: '   ',
        videoAssetId: VIDEO_ID,
      }).success,
    ).toBe(false)
    expect(
      HappyWanExtendGenerationInputSchema.safeParse({
        prompt: 'Continue',
      }).success,
    ).toBe(false)
  })

  test('sends auto duration as null and bills five new seconds', () => {
    const payload = HAPPY_WAN_EXTEND_FEATURE.buildFalPayload({
      ...base,
      duration: 'auto',
    })
    expect(payload.duration).toBeNull()
    expect(payload.resolution).toBe('1080p')
    expect(payload.audio).toBe(true)
    expect(
      HAPPY_WAN_EXTEND_FEATURE.costInDollars({
        ...base,
        duration: 'auto',
      }),
    ).toBeCloseTo(5 * 0.2)
  })

  test('sends a chosen duration and resolution', () => {
    const payload = HAPPY_WAN_EXTEND_FEATURE.buildFalPayload({
      ...base,
      duration: '8',
      resolution: '720p',
    })
    expect(payload.duration).toBe(8)
    expect(payload.resolution).toBe('720p')
    expect(payload.videoAssetId).toBe(VIDEO_ID)
  })

  test('bills new, source, and reference seconds at the output rate', () => {
    expect(
      HAPPY_WAN_EXTEND_FEATURE.costInDollars({
        ...base,
        videoDurationSeconds: 10,
      }),
    ).toBeCloseTo(3)
    expect(
      HAPPY_WAN_EXTEND_FEATURE.costInDollars({
        ...base,
        videoDurationSeconds: 10,
        referenceVideoTotalDurationSeconds: 4,
      }),
    ).toBeCloseTo(3.8)
    expect(
      HAPPY_WAN_EXTEND_FEATURE.costInDollars({
        ...base,
        resolution: '480p',
      }),
    ).toBeCloseTo(0.25)
  })

  test('rejects a source plus references longer than 45 seconds', () => {
    expect(
      happyWanExtendClipsExceedMax({
        sourceSeconds: 40,
        referenceSeconds: [10],
      }),
    ).toBe(true)
    expect(
      happyWanExtendClipsExceedMax({
        sourceSeconds: 10,
        referenceSeconds: [],
      }),
    ).toBe(false)
    expect(
      happyWanExtendClipsExceedMax({
        sourceSeconds: undefined,
        referenceSeconds: [46],
      }),
    ).toBe(true)
  })

  test('generic extend node can select this feature', () => {
    expect(resolveFeatureFromRouter('extend-video')?.featureId).toBe('muse-video-2-extend')
    expect(resolveFeatureFromRouter('extend-video', { model: 'happy-wan-extend' })?.featureId).toBe(
      'happy-wan-extend',
    )
    expect(HAPPY_WAN_EXTEND_FEATURE.getFalModelId(base)).toBe('alibaba/happy-wan/extend-video')
    expect(
      HAPPY_WAN_EXTEND_FEATURE.buildFalPayload({
        ...base,
        referenceVideoAssetIds: [REF_ID],
      }).referenceVideoAssetIds,
    ).toEqual([REF_ID])
  })
})
