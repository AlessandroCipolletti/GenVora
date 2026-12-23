import { expect, test } from '../expect.js'
import { resolveFeatureFromRouter } from '../router.js'
import {
  PIXVERSE_VIBEMV_DEFAULT_ASPECT_RATIO,
  PIXVERSE_VIBEMV_DEFAULT_LIP_SYNC,
  PIXVERSE_VIBEMV_DEFAULT_RESOLUTION,
  PIXVERSE_VIBEMV_DEFAULT_STYLE,
  PIXVERSE_VIBEMV_FAL_MODEL,
  PIXVERSE_VIBEMV_FEATURE,
  PixverseVibeMvGenerationInputSchema,
  pixverseVibeMvCostInDollars,
} from './pixverse-vibemv.js'
import { pixverseVibeMvBillableSeconds } from './pixverse-vibemv-pricing.js'

const AUDIO = '00000000-0000-4000-8000-000000000001'
const IMAGE = '00000000-0000-4000-8000-000000000002'
const STYLE = '00000000-0000-4000-8000-000000000003'

test('pixverse vibemv quotes the documented defaults from audio length', () => {
  const input = PixverseVibeMvGenerationInputSchema.parse({
    audioAssetId: AUDIO,
    audioDurationSeconds: 10,
  })
  expect(input.style).toBe(PIXVERSE_VIBEMV_DEFAULT_STYLE)
  expect(input.aspectRatio).toBe(PIXVERSE_VIBEMV_DEFAULT_ASPECT_RATIO)
  expect(input.resolution).toBe(PIXVERSE_VIBEMV_DEFAULT_RESOLUTION)
  expect(input.lipSync).toBe(PIXVERSE_VIBEMV_DEFAULT_LIP_SYNC)
  expect(PIXVERSE_VIBEMV_FEATURE.getFalModelId(input)).toBe(PIXVERSE_VIBEMV_FAL_MODEL)
  expect(PIXVERSE_VIBEMV_FEATURE.buildFalPayload(input)).toEqual({
    audioAssetId: AUDIO,
    style: 'Cinematic',
    aspect_ratio: '16:9',
    resolution: '720p',
    lip_sync_switch: false,
    enable_safety_checker: true,
  })
  expect(pixverseVibeMvBillableSeconds(10)).toBe(10)
  expect(pixverseVibeMvBillableSeconds(10.1)).toBe(11)
  expect(pixverseVibeMvCostInDollars(input)).toBeCloseTo(0.6, 5)
  expect(pixverseVibeMvCostInDollars({ ...input, resolution: '1080p' })).toBeCloseTo(0.9, 5)
  expect(PIXVERSE_VIBEMV_FEATURE.costInCredits(input)).toBe(60)
  expect(resolveFeatureFromRouter('video-generation', { model: 'pixverse-vibemv' })?.featureId).toBe(
    'pixverse-vibemv',
  )
})

test('pixverse vibemv sends character, custom style, lyrics, and lip sync', () => {
  const input = PixverseVibeMvGenerationInputSchema.parse({
    audioAssetId: AUDIO,
    imageAssetId: IMAGE,
    styleImageAssetId: STYLE,
    audioDurationSeconds: '12.2',
    musicStyle: 'R&B',
    style: 'Custom',
    aspectRatio: '9:16',
    resolution: '1080p',
    lyrics: '  Hold the line  ',
    lipSync: true,
  })
  expect(PIXVERSE_VIBEMV_FEATURE.buildFalPayload(input)).toEqual({
    audioAssetId: AUDIO,
    imageAssetId: IMAGE,
    styleImageAssetId: STYLE,
    music_style: 'R&B',
    style: 'Custom',
    aspect_ratio: '9:16',
    resolution: '1080p',
    lyrics: 'Hold the line',
    lip_sync_switch: true,
    enable_safety_checker: true,
  })
  expect(pixverseVibeMvCostInDollars(input)).toBeCloseTo(13 * 0.09, 5)
})

test('pixverse vibemv rejects inputs outside the Fal limits', () => {
  expect(PixverseVibeMvGenerationInputSchema.safeParse({}).success).toBe(false)
  expect(PixverseVibeMvGenerationInputSchema.safeParse({ audioAssetId: 'not-a-uuid' }).success).toBe(false)
  expect(
    PixverseVibeMvGenerationInputSchema.safeParse({
      audioAssetId: AUDIO,
      audioDurationSeconds: 9.9,
    }).success,
  ).toBe(false)
  expect(
    PixverseVibeMvGenerationInputSchema.safeParse({
      audioAssetId: AUDIO,
      audioDurationSeconds: 10,
    }).success,
  ).toBe(true)
  expect(
    PixverseVibeMvGenerationInputSchema.safeParse({
      audioAssetId: AUDIO,
      audioDurationSeconds: 360,
    }).success,
  ).toBe(true)
  expect(
    PixverseVibeMvGenerationInputSchema.safeParse({
      audioAssetId: AUDIO,
      audioDurationSeconds: 360.1,
    }).success,
  ).toBe(false)
  expect(
    PixverseVibeMvGenerationInputSchema.safeParse({
      audioAssetId: AUDIO,
      style: 'Custom',
    }).success,
  ).toBe(true)
  expect(
    PixverseVibeMvGenerationInputSchema.safeParse({
      audioAssetId: AUDIO,
      resolution: '480p',
    }).success,
  ).toBe(false)
  expect(
    PixverseVibeMvGenerationInputSchema.safeParse({
      audioAssetId: AUDIO,
      aspectRatio: '21:9',
    }).success,
  ).toBe(false)
  expect(
    PixverseVibeMvGenerationInputSchema.safeParse({
      audioAssetId: AUDIO,
      style: 'Anime',
    }).success,
  ).toBe(false)
  expect(
    PixverseVibeMvGenerationInputSchema.safeParse({
      audioAssetId: AUDIO,
      musicStyle: 'Disco',
    }).success,
  ).toBe(false)
  expect(
    PixverseVibeMvGenerationInputSchema.safeParse({
      audioAssetId: AUDIO,
      lyrics: 'a'.repeat(5001),
    }).success,
  ).toBe(false)
  expect(
    PixverseVibeMvGenerationInputSchema.safeParse({
      audioAssetId: AUDIO,
      style: 'Cinematic',
      styleImageAssetId: STYLE,
    }).success,
  ).toBe(false)
  expect(
    PixverseVibeMvGenerationInputSchema.safeParse({
      audioAssetId: AUDIO,
      lipSync: 'yes',
    }).success,
  ).toBe(false)
})
