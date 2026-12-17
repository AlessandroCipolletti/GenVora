import { describe, expect, test } from '../expect.js'
import { resolveFeatureFromRouter } from '../router.js'
import { MUSE_VIDEO_2_USD_PER_SECOND } from './muse-video-2.js'
import {
  MUSE_VIDEO_2_EXTEND_DEFAULT_DURATION,
  MUSE_VIDEO_2_EXTEND_FEATURE,
  MuseVideo2ExtendGenerationInputSchema,
  MuseVideo2ExtendParamsSchema,
} from './muse-video-2-extend.js'

const VIDEO_ID = '00000000-0000-4000-8000-000000000002'
const IMAGE_ID = '00000000-0000-4000-8000-000000000001'

const base = {
  prompt: 'Continue the walk into the next room',
  videoAssetId: VIDEO_ID,
  duration: '5' as const,
  aspectRatio: 'auto' as const,
}

describe('Muse Video 2 extend', () => {
  test('defaults duration and auto aspect', () => {
    expect(MuseVideo2ExtendParamsSchema.parse({})).toEqual({
      duration: MUSE_VIDEO_2_EXTEND_DEFAULT_DURATION,
      aspectRatio: 'auto',
    })
  })

  test('requires prompt and source video', () => {
    expect(MuseVideo2ExtendGenerationInputSchema.safeParse({}).success).toBe(false)
    expect(
      MuseVideo2ExtendGenerationInputSchema.safeParse({
        prompt: 'Continue',
      }).success,
    ).toBe(false)
  })

  test('omits auto aspect and keeps the source video id', () => {
    const payload = MUSE_VIDEO_2_EXTEND_FEATURE.buildFalPayload({
      ...base,
      referenceImageAssetIds: [IMAGE_ID],
    })
    expect(payload.aspect_ratio).toBeUndefined()
    expect(payload.videoAssetId).toBe(VIDEO_ID)
    expect(payload.duration).toBe(5)
    expect(payload.resolution).toBe('720p')
    expect(payload.referenceImageAssetIds).toEqual([IMAGE_ID])
    expect(MUSE_VIDEO_2_EXTEND_FEATURE.getFalModelId(base)).toBe('meta/muse-video-2/continue-video')
  })

  test('sends a chosen aspect ratio', () => {
    const payload = MUSE_VIDEO_2_EXTEND_FEATURE.buildFalPayload({
      ...base,
      aspectRatio: '9:16',
    })
    expect(payload.aspect_ratio).toBe('9:16')
  })

  test('bills generated seconds plus source seconds capped at 30', () => {
    expect(
      MUSE_VIDEO_2_EXTEND_FEATURE.costInDollars({
        ...base,
        videoDurationSeconds: 8,
      }),
    ).toBeCloseTo((5 + 8) * MUSE_VIDEO_2_USD_PER_SECOND)
    expect(
      MUSE_VIDEO_2_EXTEND_FEATURE.costInDollars({
        ...base,
        videoDurationSeconds: 40,
      }),
    ).toBeCloseTo((5 + 30) * MUSE_VIDEO_2_USD_PER_SECOND)
    expect(MUSE_VIDEO_2_EXTEND_FEATURE.costInDollars(base)).toBeCloseTo(5 * MUSE_VIDEO_2_USD_PER_SECOND)
  })

  test('generic extend node resolves to this feature', () => {
    expect(resolveFeatureFromRouter('extend-video')?.featureId).toBe('muse-video-2-extend')
    expect(resolveFeatureFromRouter('extend-video', { model: 'muse-video-2-extend' })?.featureId).toBe(
      'muse-video-2-extend',
    )
    expect(resolveFeatureFromRouter('extend-video', { model: 'missing-model' })?.featureId).toBe(
      'muse-video-2-extend',
    )
  })
})
