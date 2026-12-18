import { expect, test } from '../expect.js'
import { resolveFeatureFromRouter } from '../router.js'
import { H3_MAX_RECAST_FEATURE, H3MaxRecastGenerationInputSchema } from './h3-max-recast.js'
import { RECAST_PRO_FEATURE, RecastProGenerationInputSchema } from './recast-pro.js'
import { h3MaxRecastCostInDollars } from './recast-pricing.js'

const VIDEO = '00000000-0000-4000-8000-000000000001'
const IMAGE = '00000000-0000-4000-8000-000000000002'

test('recast pro quotes output seconds and keeps the original sound path', () => {
  const input = RecastProGenerationInputSchema.parse({
    videoAssetId: VIDEO,
    referenceImageAssetIds: [IMAGE],
    videoDurationSeconds: 10,
    prompt: '  ',
  })
  expect(input.resolution).toBe('720p')
  expect(input.keepOriginalOutfit).toBe(false)
  expect(RECAST_PRO_FEATURE.requiresPrompt).toBe(false)
  expect(RECAST_PRO_FEATURE.getFalModelId(input)).toBe('fal-ai/recast-pro')
  expect(RECAST_PRO_FEATURE.buildFalPayload(input).prompt).toBe(undefined)
  expect(RECAST_PRO_FEATURE.costInDollars(input)).toBeCloseTo(2.4, 5)
  expect(RECAST_PRO_FEATURE.costInDollars({ ...input, resolution: '480p' })).toBeCloseTo(1.2, 5)
  expect(RECAST_PRO_FEATURE.costInDollars({ ...input, resolution: '1080p' })).toBeCloseTo(4.8, 5)
  expect(
    RecastProGenerationInputSchema.safeParse({
      videoAssetId: VIDEO,
      referenceImageAssetIds: [IMAGE],
      videoDurationSeconds: 50,
    }).success,
  ).toBe(false)
  expect(resolveFeatureFromRouter('video-generation', { model: 'recast-pro' })?.featureId).toBe('recast-pro')
})

test('h3 max recast adds input video tokens after the free allowance', () => {
  const input = H3MaxRecastGenerationInputSchema.parse({
    videoAssetId: VIDEO,
    referenceImageAssetIds: [IMAGE],
    videoDurationSeconds: 10,
    resolution: '768P',
    seed: '7',
  })
  expect(input.seed).toBe(7)
  expect(input.enhanceRealism).toBe(false)
  expect(H3_MAX_RECAST_FEATURE.getFalModelId(input)).toBe('minimax/h3-max/recast')
  expect(H3_MAX_RECAST_FEATURE.buildFalPayload(input).seed).toBe(7)
  expect(H3_MAX_RECAST_FEATURE.buildFalPayload(input).shotCount).toBe(undefined)
  expect(h3MaxRecastCostInDollars(input)).toBeCloseTo(2.244888, 5)
  expect(h3MaxRecastCostInDollars({ ...input, resolution: '1080P' })).toBeCloseTo(3.094888, 5)
  expect(h3MaxRecastCostInDollars({ ...input, shotCount: 8 })).toBeCloseTo(
    10 * 0.085 + ((20 * 6750 - 4096) / 1000) * 0.022,
    5,
  )
  expect(
    H3MaxRecastGenerationInputSchema.safeParse({
      videoAssetId: VIDEO,
      referenceImageAssetIds: [IMAGE, IMAGE, IMAGE, IMAGE, IMAGE],
    }).success,
  ).toBe(false)
  expect(resolveFeatureFromRouter('video-generation', { model: 'h3-max-recast' })?.featureId).toBe(
    'h3-max-recast',
  )
})
