import { expect, test } from '../expect.js'
import { creditsFromUsd } from '../creditsMath.js'
import { getMinimaxReferenceMediaIssue } from './minimax-reference.js'
import {
  MINIMAX_H3_FAL_MODEL_IMAGE_TO_VIDEO,
  MINIMAX_H3_FAL_MODEL_REFERENCE_TO_VIDEO,
  MINIMAX_H3_FAL_MODEL_TEXT_TO_VIDEO,
  MINIMAX_H3_FEATURE,
  MinimaxH3GenerationInputSchema,
} from './minimax-h3.js'
import {
  MINIMAX_H3_MAX_FAL_MODEL_IMAGE_TO_VIDEO,
  MINIMAX_H3_MAX_FAL_MODEL_REFERENCE_TO_VIDEO,
  MINIMAX_H3_MAX_FEATURE,
  MINIMAX_H3_MAX_RESOLUTION,
  MinimaxH3MaxGenerationInputSchema,
} from './minimax-h3-max.js'
import {
  MINIMAX_H3_MAX_TURBO_FAL_MODEL_IMAGE_TO_VIDEO,
  MINIMAX_H3_MAX_TURBO_FEATURE,
  MinimaxH3MaxTurboGenerationInputSchema,
} from './minimax-h3-max-turbo.js'
import {
  GROK_IMAGINE_VIDEO_15_FEATURE,
  GrokImagineVideo15GenerationInputSchema,
} from './grok-imagine-video-1-5.js'
import {
  KLING_30_4K_FEATURE,
  Kling30FourKGenerationInputSchema,
} from './kling-3-0-4k.js'
import { KLING_40_FEATURE, Kling40GenerationInputSchema } from './kling-4-0.js'
import {
  SEEDANCE_15_FEATURE,
  Seedance15GenerationInputSchema,
  seedance15Usd,
} from './seedance-1-5.js'
import {
  REVE_21_FAL_MODEL_EDIT,
  REVE_21_FAL_MODEL_REMIX,
  REVE_21_FAL_MODEL_TEXT,
  REVE_21_FEATURE,
  Reve21GenerationInputSchema,
} from './reve-2-1.js'
import {
  KLING_O3_VIDEO_EDIT_FEATURE,
  KlingO3VideoEditGenerationInputSchema,
} from './kling-o3-video-edit.js'

function assetId(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

test('MiniMax H3 routes text, frames, and references, and rejects mixing them', () => {
  const text = MinimaxH3GenerationInputSchema.parse({ prompt: 'A city' })
  expect(text.resolution).toBe('2K')
  expect(text.aspectRatio).toBe('9:16')
  expect(text.duration).toBe('10')
  expect(MINIMAX_H3_FEATURE.getFalModelId(text)).toBe(
    MINIMAX_H3_FAL_MODEL_TEXT_TO_VIDEO,
  )

  const endOnly = MinimaxH3GenerationInputSchema.parse({
    prompt: 'Hold',
    lastFrameAssetId: assetId(1),
  })
  expect(MINIMAX_H3_FEATURE.getFalModelId(endOnly)).toBe(
    MINIMAX_H3_FAL_MODEL_IMAGE_TO_VIDEO,
  )
  expect(
    MINIMAX_H3_FEATURE.buildFalPayload(endOnly).aspect_ratio,
  ).toBeUndefined()

  const refs = MinimaxH3GenerationInputSchema.parse({
    prompt: 'Match',
    referenceImageAssetIds: [assetId(2)],
  })
  expect(MINIMAX_H3_FEATURE.getFalModelId(refs)).toBe(
    MINIMAX_H3_FAL_MODEL_REFERENCE_TO_VIDEO,
  )

  expect(
    MinimaxH3GenerationInputSchema.safeParse({
      prompt: 'Mix',
      firstFrameAssetId: assetId(1),
      referenceImageAssetIds: [assetId(2)],
    }).success,
  ).toBe(false)
})

test('MiniMax reference clips enforce per-clip and total duration', () => {
  expect(
    getMinimaxReferenceMediaIssue({
      referenceVideos: [{ durationSeconds: 1.5 }],
    }),
  ).toBe('clip_too_short')
  expect(
    getMinimaxReferenceMediaIssue({
      referenceAudios: [{ durationSeconds: 16 }],
    }),
  ).toBe('clip_too_long')
  expect(
    getMinimaxReferenceMediaIssue({
      referenceVideos: [{ durationSeconds: 8 }, { durationSeconds: 8 }],
    }),
  ).toBe('videos_total')
  expect(
    getMinimaxReferenceMediaIssue({
      referenceVideos: [{ durationSeconds: 15 }],
      referenceAudios: [{}],
    }),
  ).toBeNull()
})

test('MiniMax H3 and H3 Max prices include reference-image surcharges', () => {
  const h3 = MinimaxH3GenerationInputSchema.parse({
    prompt: 'Price',
    duration: '10',
    resolution: '2K',
    referenceImageAssetIds: [1, 2, 3, 4, 5, 6].map(assetId),
  })
  expect(MINIMAX_H3_FEATURE.costInDollars(h3)).toBeCloseTo(10 * 0.13 + 0.08)
  expect(MINIMAX_H3_FEATURE.costInCredits(h3)).toBe(creditsFromUsd(1.38))

  const h3Max = MinimaxH3MaxGenerationInputSchema.parse({ prompt: 'Price' })
  expect(h3Max.resolution).toBe(MINIMAX_H3_MAX_RESOLUTION)
  expect(MINIMAX_H3_MAX_FEATURE.costInDollars(h3Max)).toBeCloseTo(0.8)

  const h3MaxRefs = MinimaxH3MaxGenerationInputSchema.parse({
    prompt: 'Refs',
    duration: '10',
    resolution: '1080P',
    referenceImageAssetIds: [1, 2, 3, 4, 5].map(assetId),
  })
  expect(MINIMAX_H3_MAX_FEATURE.getFalModelId(h3MaxRefs)).toBe(
    MINIMAX_H3_MAX_FAL_MODEL_REFERENCE_TO_VIDEO,
  )
  expect(MINIMAX_H3_MAX_FEATURE.costInDollars(h3MaxRefs)).toBeCloseTo(
    10 * 0.16 + 0.02048,
  )

  const endOnly = MinimaxH3MaxGenerationInputSchema.parse({
    prompt: 'End',
    lastFrameAssetId: assetId(9),
  })
  expect(MINIMAX_H3_MAX_FEATURE.getFalModelId(endOnly)).toBe(
    MINIMAX_H3_MAX_FAL_MODEL_IMAGE_TO_VIDEO,
  )
})

test('H3 Max Turbo, Grok Imagine 1.5, and Kling 3.0 4K follow their routes and rates', () => {
  const turbo = MinimaxH3MaxTurboGenerationInputSchema.parse({
    prompt: 'Fast',
    lastFrameAssetId: assetId(1),
  })
  expect(turbo.resolution).toBe('768P')
  expect(MINIMAX_H3_MAX_TURBO_FEATURE.getFalModelId(turbo)).toBe(
    MINIMAX_H3_MAX_TURBO_FAL_MODEL_IMAGE_TO_VIDEO,
  )
  expect(MINIMAX_H3_MAX_TURBO_FEATURE.costInDollars(turbo)).toBeCloseTo(0.4)

  expect(
    GrokImagineVideo15GenerationInputSchema.safeParse({ prompt: 'No image' })
      .success,
  ).toBe(true)
  const grok = GrokImagineVideo15GenerationInputSchema.parse({
    prompt: 'Move',
    firstFrameAssetId: assetId(2),
  })
  expect(grok.resolution).toBe('720p')
  expect(grok.duration).toBe('10')
  expect(GROK_IMAGINE_VIDEO_15_FEATURE.costInCredits(grok)).toBe(140)

  const kling = Kling30FourKGenerationInputSchema.parse({ prompt: '4k' })
  expect(kling.generateAudio).toBe(true)
  expect(kling.duration).toBe('10')
  expect(KLING_30_4K_FEATURE.costInCredits(kling)).toBe(420)
  expect(
    Kling30FourKGenerationInputSchema.safeParse({
      prompt: 'End only',
      lastFrameAssetId: assetId(3),
    }).success,
  ).toBe(false)

  const kling40 = Kling40GenerationInputSchema.parse({ prompt: 'v4' })
  expect(kling40.resolution).toBe('1080p')
  expect(kling40.duration).toBe('10')
  expect(KLING_40_FEATURE.costInCredits(kling40)).toBe(235)
  expect(
    Kling40GenerationInputSchema.safeParse({
      prompt: 'End only',
      lastFrameAssetId: assetId(4),
    }).success,
  ).toBe(false)
})

test('Seedance 1.5, Reve 2.1, and Kling O3 match published prices', () => {
  const seedance = Seedance15GenerationInputSchema.parse({
    prompt: 'Clip',
    resolution: '720p',
    aspectRatio: '16:9',
    duration: '5',
    generateAudio: true,
  })
  expect(seedance15Usd(seedance)).toBeCloseTo(0.2592)
  expect(SEEDANCE_15_FEATURE.costInCredits(seedance)).toBe(26)

  expect(
    REVE_21_FEATURE.getFalModelId(
      Reve21GenerationInputSchema.parse({ prompt: 'Still' }),
    ),
  ).toBe(REVE_21_FAL_MODEL_TEXT)
  expect(
    REVE_21_FEATURE.getFalModelId(
      Reve21GenerationInputSchema.parse({
        prompt: 'Edit',
        referenceImageAssetIds: [assetId(1)],
      }),
    ),
  ).toBe(REVE_21_FAL_MODEL_EDIT)
  expect(
    REVE_21_FEATURE.getFalModelId(
      Reve21GenerationInputSchema.parse({
        prompt: 'Remix',
        referenceImageAssetIds: [assetId(1), assetId(2)],
      }),
    ),
  ).toBe(REVE_21_FAL_MODEL_REMIX)
  expect(
    REVE_21_FEATURE.costInCredits(
      Reve21GenerationInputSchema.parse({ prompt: 'Still' }),
    ),
  ).toBe(25)

  const edit = KlingO3VideoEditGenerationInputSchema.parse({
    prompt: 'Change the coat',
    videoAssetId: assetId(4),
    videoDurationSeconds: 10,
  })
  expect(KLING_O3_VIDEO_EDIT_FEATURE.costInCredits(edit)).toBe(168)
  expect(KLING_O3_VIDEO_EDIT_FEATURE.buildFalPayload(edit).keep_audio).toBe(
    true,
  )
})
