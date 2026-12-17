import { resolveFeatureInputRestrictions } from '../resolveInputRestrictions.js'
import { describe, expect, test } from '../expect.js'
import {
  MUSE_VIDEO_2_DEFAULT_DURATION,
  MUSE_VIDEO_2_FEATURE,
  MUSE_VIDEO_2_IMAGE_PROMPT_MAX,
  MUSE_VIDEO_2_USD_PER_SECOND,
  MuseVideo2GenerationInputSchema,
  MuseVideo2ParamsSchema,
  getMuseVideo2ReferenceMediaIssue,
  resolveMuseVideo2FalDuration,
} from './muse-video-2.js'

const IMAGE_ID = '00000000-0000-4000-8000-000000000001'
const VIDEO_ID = '00000000-0000-4000-8000-000000000002'
const AUDIO_ID = '00000000-0000-4000-8000-000000000003'

const base = {
  prompt: 'A red apple rolls across a sunlit table',
  duration: '5' as const,
  aspectRatio: '16:9' as const,
}

describe('Muse Video 2 duration and params', () => {
  test('clamps duration to 4–30 seconds', () => {
    expect(resolveMuseVideo2FalDuration('4')).toBe(4)
    expect(resolveMuseVideo2FalDuration('30')).toBe(30)
    expect(resolveMuseVideo2FalDuration('31')).toBe(30)
    expect(resolveMuseVideo2FalDuration('3')).toBe(4)
    expect(resolveMuseVideo2FalDuration(12)).toBe(12)
  })

  test('schema defaults match Fal defaults', () => {
    expect(MuseVideo2ParamsSchema.parse({})).toMatchObject({
      duration: MUSE_VIDEO_2_DEFAULT_DURATION,
      aspectRatio: '16:9',
    })
  })
})

describe('Muse Video 2 routing', () => {
  test('selects text, image, reference, and video endpoints', () => {
    expect(MUSE_VIDEO_2_FEATURE.getFalModelId(base)).toBe('meta/muse-video-2/text-to-video')
    expect(
      MUSE_VIDEO_2_FEATURE.getFalModelId({
        ...base,
        firstFrameAssetId: IMAGE_ID,
      }),
    ).toBe('meta/muse-video-2/image-to-video')
    expect(
      MUSE_VIDEO_2_FEATURE.getFalModelId({
        ...base,
        referenceImageAssetIds: [IMAGE_ID],
      }),
    ).toBe('meta/muse-video-2/reference-to-video')
    expect(
      MUSE_VIDEO_2_FEATURE.getFalModelId({
        ...base,
        referenceAudioAssetIds: [AUDIO_ID],
      }),
    ).toBe('meta/muse-video-2/reference-to-video')
    expect(
      MUSE_VIDEO_2_FEATURE.getFalModelId({
        ...base,
        referenceVideoAssetIds: [VIDEO_ID],
        referenceImageAssetIds: [IMAGE_ID],
      }),
    ).toBe('meta/muse-video-2/video-to-video')
  })

  test('omits aspect ratio when image or video mode uses auto', () => {
    const imagePayload = MUSE_VIDEO_2_FEATURE.buildFalPayload({
      ...base,
      aspectRatio: 'auto',
      firstFrameAssetId: IMAGE_ID,
    })
    expect(imagePayload.aspect_ratio).toBeUndefined()
    expect(imagePayload.duration).toBe(5)
    expect(imagePayload.resolution).toBe('720p')

    const textPayload = MUSE_VIDEO_2_FEATURE.buildFalPayload({
      ...base,
      aspectRatio: 'auto',
    })
    expect(textPayload.aspect_ratio).toBe('16:9')
  })

  test('image-to-video schema rejects prompts past the shorter cap', () => {
    const tooLong = 'a'.repeat(MUSE_VIDEO_2_IMAGE_PROMPT_MAX + 1)
    const imageMode = MuseVideo2GenerationInputSchema.safeParse({
      ...base,
      prompt: tooLong,
      firstFrameAssetId: IMAGE_ID,
    })
    expect(imageMode.success).toBe(false)
    const textMode = MuseVideo2GenerationInputSchema.safeParse({
      ...base,
      prompt: tooLong,
    })
    expect(textMode.success).toBe(true)
  })

  test('image-to-video prompt cap is tighter', () => {
    const restrictions = resolveFeatureInputRestrictions(MUSE_VIDEO_2_FEATURE, {
      ...base,
      firstFrameAssetId: IMAGE_ID,
    })
    expect(restrictions.prompt?.maxLength).toBe(MUSE_VIDEO_2_IMAGE_PROMPT_MAX)
    const textRestrictions = resolveFeatureInputRestrictions(MUSE_VIDEO_2_FEATURE, base)
    expect(textRestrictions.prompt?.maxLength).toBe(10000)
  })
})

describe('Muse Video 2 schema and pricing', () => {
  test('rejects a start frame combined with references', () => {
    const parsed = MuseVideo2GenerationInputSchema.safeParse({
      ...base,
      firstFrameAssetId: IMAGE_ID,
      referenceImageAssetIds: [IMAGE_ID],
    })
    expect(parsed.success).toBe(false)
  })

  test('rejects more than 20 reference images', () => {
    const imageIds = Array.from(
      { length: 21 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    )
    const parsed = MuseVideo2GenerationInputSchema.safeParse({
      ...base,
      referenceImageAssetIds: imageIds,
    })
    expect(parsed.success).toBe(false)
  })

  test('cost is per generated second, plus input seconds on video edit', () => {
    const text = MUSE_VIDEO_2_FEATURE.costInDollars({
      ...base,
      duration: '10',
    })
    expect(text).toBe(10 * MUSE_VIDEO_2_USD_PER_SECOND)
    const edit = MUSE_VIDEO_2_FEATURE.costInDollars({
      ...base,
      duration: '5',
      referenceVideoAssetIds: [VIDEO_ID],
      referenceVideoTotalDurationSeconds: 8,
    })
    expect(edit).toBe(13 * MUSE_VIDEO_2_USD_PER_SECOND)
  })

  test('reference videos must be at least 4 seconds and 30 seconds combined', () => {
    expect(
      getMuseVideo2ReferenceMediaIssue({
        referenceVideos: [{ durationSeconds: 3.5 }],
      }),
    ).toBe('clip_too_short')
    expect(
      getMuseVideo2ReferenceMediaIssue({
        referenceVideos: [{ durationSeconds: 16 }, { durationSeconds: 16 }],
      }),
    ).toBe('videos_total')
    expect(
      getMuseVideo2ReferenceMediaIssue({
        referenceVideos: [{ durationSeconds: 4 }, { durationSeconds: 26 }],
      }),
    ).toBeNull()
  })
})
