import { expect, selectParam, test } from '../expect.js'
import {
  getWanReferenceMediaIssue,
  WanGenerationInputSchema,
} from './wan-3-0-common.js'
import {
  WAN_30_FAL_MODEL_IMAGE_TO_VIDEO,
  WAN_30_FAL_MODEL_REFERENCE_TO_VIDEO,
  WAN_30_FAL_MODEL_TEXT_TO_VIDEO,
  WAN_30_FEATURE,
  WAN_30_USD_PER_SECOND,
} from './wan-3-0.js'
import {
  WAN_30_PRIME_FAL_MODEL_TEXT_TO_VIDEO,
  WAN_30_PRIME_FEATURE,
  WAN_30_PRIME_USD_PER_SECOND,
} from './wan-3-0-prime.js'

function assetId(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

test('Wan 3.0 routes text, start frame, and references to different Fal models', () => {
  expect(
    WAN_30_FEATURE.getFalModelId({
      prompt: 'A city at dusk',
    } as never),
  ).toBe(WAN_30_FAL_MODEL_TEXT_TO_VIDEO)

  expect(
    WAN_30_FEATURE.getFalModelId({
      prompt: 'Animate',
      firstFrameAssetId: assetId(1),
    } as never),
  ).toBe(WAN_30_FAL_MODEL_IMAGE_TO_VIDEO)

  expect(
    WAN_30_FEATURE.getFalModelId({
      prompt: 'Match the clip',
      referenceVideoAssetIds: [assetId(2)],
      firstFrameAssetId: assetId(1),
    } as never),
  ).toBe(WAN_30_FAL_MODEL_REFERENCE_TO_VIDEO)

  expect(
    WAN_30_PRIME_FEATURE.getFalModelId({
      prompt: 'A city at dusk',
    } as never),
  ).toBe(WAN_30_PRIME_FAL_MODEL_TEXT_TO_VIDEO)
})

test('Wan schema rejects frames mixed with references and an end frame without a start frame', () => {
  const mixed = WanGenerationInputSchema.safeParse({
    prompt: 'Animate',
    firstFrameAssetId: assetId(1),
    referenceImageAssetIds: [assetId(2)],
  })
  expect(mixed.success).toBe(false)

  const endOnly = WanGenerationInputSchema.safeParse({
    prompt: 'Animate',
    lastFrameAssetId: assetId(3),
  })
  expect(endOnly.success).toBe(false)
})

test('Wan defaults are 1080p, 9:16, 10 seconds, and reasoning off', () => {
  const parsed = WanGenerationInputSchema.parse({ prompt: 'A quiet street' })
  expect(parsed.resolution).toBe('1080p')
  expect(parsed.aspectRatio).toBe('9:16')
  expect(parsed.duration).toBe('10')
  expect(parsed.enableAdvancedReasoning).toBe(false)

  const definitions = WAN_30_FEATURE.getParamDefinitions?.({
    input: { prompt: 'A quiet street', firstFrameAssetId: assetId(1) },
    firstFrameHandleConnected: true,
  } as never)
  const aspect = selectParam(definitions, 'aspectRatio')
  expect(aspect?.disabled).toBeFalsy()
  expect(aspect?.options).toEqual(['16:9', '4:3', '1:1', '3:4', '9:16'])
})

test('Wan payload uses Fal field names, integer duration, audio, and enable_thinking', () => {
  const input = WanGenerationInputSchema.parse({
    prompt: 'Animate the portrait',
    referenceImageAssetIds: [assetId(1)],
    referenceVideoAssetIds: [assetId(2)],
    referenceAudioAssetIds: [assetId(3)],
    duration: '8s',
    resolution: '720p',
    enableAdvancedReasoning: true,
  })
  const built = WAN_30_FEATURE.buildFalPayload(input)
  expect(built.duration).toBe(8)
  expect(built.audio).toBe(true)
  expect(built.enable_thinking).toBe(true)
  expect(built.referenceImageAssetIds).toEqual([assetId(1)])
  expect(built.file_url).toBeUndefined()
  expect(built.web_url).toBeUndefined()
})

test('Wan rejects too many reference videos and known duration or frame-rate violations', () => {
  const tooMany = WanGenerationInputSchema.safeParse({
    prompt: 'Refs',
    referenceVideoAssetIds: [1, 2, 3, 4, 5, 6].map(assetId),
  })
  expect(tooMany.success).toBe(false)

  expect(
    getWanReferenceMediaIssue({
      videos: [{ frameRate: 12, durationSeconds: 2 }],
      audios: [],
    })?.kind,
  ).toBe('video_fps')

  expect(
    getWanReferenceMediaIssue({
      videos: [{ durationSeconds: 10 }, { durationSeconds: 6 }],
      audios: [],
    })?.kind,
  ).toBe('videos_total')

  expect(
    getWanReferenceMediaIssue({
      videos: [],
      audios: [{ durationSeconds: 8 }, { durationSeconds: 8 }],
    })?.kind,
  ).toBe('audios_total')

  expect(
    getWanReferenceMediaIssue({
      videos: [{ durationSeconds: 15, frameRate: 24 }],
      audios: [{ durationSeconds: 15 }],
    }),
  ).toBeNull()
})

test('Wan per-second prices differ by resolution and model, not by route', () => {
  const tenSeconds = WanGenerationInputSchema.parse({
    prompt: 'Price',
    duration: '10',
    resolution: '1080p',
    referenceImageAssetIds: [assetId(1)],
  })
  expect(WAN_30_FEATURE.costInDollars(tenSeconds)).toBe(
    10 * WAN_30_USD_PER_SECOND['1080p'],
  )
  expect(WAN_30_PRIME_FEATURE.costInDollars(tenSeconds)).toBe(
    10 * WAN_30_PRIME_USD_PER_SECOND['1080p'],
  )

  const lowRes = WanGenerationInputSchema.parse({
    prompt: 'Price',
    duration: '2',
    resolution: '480p',
  })
  expect(WAN_30_FEATURE.costInDollars(lowRes)).toBeCloseTo(0.1)
  expect(WAN_30_PRIME_FEATURE.costInDollars(lowRes)).toBeCloseTo(0.136)
})
