import assert from 'node:assert/strict'
import test from 'node:test'
import { creditsFromUsd } from '../creditsMath.js'
import { resolveFeatureFromRouter } from '../router.js'
import {
  NANO_BANANA_21_FAL_MODEL_EDIT,
  NANO_BANANA_21_FAL_MODEL_TEXT_TO_IMAGE,
  NANO_BANANA_21_FEATURE,
  NanoBanana21GenerationInputSchema,
} from './nano-banana-2-1.js'
import { NANO_BANANA_21_REF_IMAGES_MAX } from './nano-banana-2-1-fal-limits.js'
import { nanoBanana21CostUsd, nanoBanana21PriceUsdForResolution } from './nano-banana-2-1-pricing.js'

const REF_ID = '00000000-0000-4000-8000-000000000001'
const VIDEO_ID = '00000000-0000-4000-8000-000000000002'
const PDF_ID = '00000000-0000-4000-8000-000000000003'

function parse(input: Record<string, unknown> = {}) {
  return NanoBanana21GenerationInputSchema.parse({
    prompt: 'a black lab swimming',
    ...input,
  })
}

test('nano banana 2.1 routes text-to-image and edit from the context inputs', () => {
  assert.equal(NANO_BANANA_21_FEATURE.getFalModelId(parse()), NANO_BANANA_21_FAL_MODEL_TEXT_TO_IMAGE)
  assert.equal(
    NANO_BANANA_21_FEATURE.getFalModelId(parse({ referenceImageAssetIds: [REF_ID] })),
    NANO_BANANA_21_FAL_MODEL_EDIT,
  )
  assert.equal(NANO_BANANA_21_FEATURE.getFalModelId(parse({ videoAssetId: VIDEO_ID })), NANO_BANANA_21_FAL_MODEL_EDIT)
  assert.equal(NANO_BANANA_21_FEATURE.getFalModelId(parse({ pdfAssetId: PDF_ID })), NANO_BANANA_21_FAL_MODEL_EDIT)
  assert.equal(
    NANO_BANANA_21_FEATURE.getFalModelId(parse({ youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9wgGcQ' })),
    NANO_BANANA_21_FAL_MODEL_EDIT,
  )
})

test('nano banana 2.1 payload uses Fal defaults and keeps host media ids', () => {
  const payload = NANO_BANANA_21_FEATURE.buildFalPayload(parse())
  assert.equal(payload.aspect_ratio, 'auto')
  assert.equal(payload.resolution, '1K')
  assert.equal(payload.num_images, 1)
  assert.equal(payload.output_format, 'png')
  assert.equal(payload.thinking_level, 'medium')
  assert.equal(payload.enable_web_search, false)
  assert.equal(payload.limit_generations, true)
  assert.equal(payload.safety_tolerance, '4')
  assert.equal(payload.sync_mode, undefined)
  const edit = NANO_BANANA_21_FEATURE.buildFalPayload(
    parse({
      referenceImageAssetIds: [REF_ID],
      videoAssetId: VIDEO_ID,
      pdfAssetId: PDF_ID,
      numImages: '2',
      seed: '42',
      resolution: '4K',
    }),
  )
  assert.deepEqual(edit.referenceImageAssetIds, [REF_ID])
  assert.equal(edit.videoAssetId, VIDEO_ID)
  assert.equal(edit.pdfAssetId, PDF_ID)
  assert.equal(edit.num_images, 2)
  assert.equal(edit.seed, 42)
  assert.equal(edit.resolution, '4K')
  const styled = NANO_BANANA_21_FEATURE.buildFalPayload(
    parse({ systemPrompt: '  Keep the label sharp  ', thinkingLevel: 'high', enableWebSearch: true }),
  )
  assert.equal(styled.system_prompt, 'Keep the label sharp')
  assert.equal(styled.thinking_level, 'high')
  assert.equal(styled.enable_web_search, true)
  assert.equal(resolveFeatureFromRouter('image', { model: 'nano-banana-2-1' })?.featureId, 'nano-banana-2-1')
})

test('nano banana 2.1 rejects values outside the Fal limits', () => {
  assert.throws(() => parse({ prompt: 'ab' }))
  assert.throws(() => parse({ prompt: 'a'.repeat(50001) }))
  assert.throws(() => parse({ resolution: '8K' }))
  assert.throws(() => parse({ resolution: '0.5K' }))
  assert.throws(() => parse({ aspectRatio: '2:1' }))
  assert.throws(() => parse({ numImages: 0 }))
  assert.throws(() => parse({ numImages: 5 }))
  assert.throws(() => parse({ numImages: 1.5 }))
  assert.throws(() => parse({ seed: 1.5 }))
  assert.throws(() => parse({ seed: '1e3' }))
  assert.throws(() => parse({ seed: Number.MAX_SAFE_INTEGER + 1 }))
  assert.throws(() => parse({ outputFormat: 'gif' }))
  assert.throws(() => parse({ thinkingLevel: 'low' }))
  assert.throws(() => parse({ enableWebSearch: 'true' }))
  assert.throws(() => parse({ systemPrompt: 'a'.repeat(50001) }))
  assert.throws(() => parse({ youtubeUrl: 'https://example.com/video' }))
  assert.throws(() => parse({ youtubeUrl: 'https://www.youtube.com' }))
  assert.throws(() => parse({ youtubeUrl: 'http://www.youtube.com/watch?v=dQw4w9wgGcQ' }))
  assert.equal(parse({ youtubeUrl: 'https://www.youtube.com/shorts/dQw4w9wgGcQ' }).youtubeUrl, 'https://www.youtube.com/shorts/dQw4w9wgGcQ')
  assert.throws(() => parse({ videoAssetId: VIDEO_ID, youtubeUrl: 'https://youtu.be/dQw4w9wgGcQ' }))
  assert.equal(
    parse({
      referenceImageAssetIds: Array.from({ length: NANO_BANANA_21_REF_IMAGES_MAX }, () => REF_ID),
    }).referenceImageAssetIds?.length,
    NANO_BANANA_21_REF_IMAGES_MAX,
  )
  assert.throws(() =>
    parse({
      referenceImageAssetIds: Array.from({ length: NANO_BANANA_21_REF_IMAGES_MAX + 1 }, () => REF_ID),
    }),
  )
  assert.equal(parse({ aspectRatio: null, thinkingLevel: null, numImages: '3' }).numImages, 3)
})

test('nano banana 2.1 quotes the published 1K token price and scales by image count', () => {
  assert.ok(Math.abs(nanoBanana21PriceUsdForResolution('1K') - 0.0413468) < 1e-6)
  assert.equal(NANO_BANANA_21_FEATURE.costInCredits(parse()), creditsFromUsd(nanoBanana21PriceUsdForResolution('1K')))
  assert.equal(nanoBanana21CostUsd({ resolution: '1K', numImages: 2 }), 0.0827)
  assert.equal(nanoBanana21CostUsd({ resolution: '1K', numImages: '2' }), 0.0827)
  const withRef = nanoBanana21CostUsd({ resolution: '1K', referenceImageAssetIds: [REF_ID] })
  assert.ok(withRef > nanoBanana21PriceUsdForResolution('1K'))
  const longPrompt = nanoBanana21CostUsd({ prompt: 'a'.repeat(4000), resolution: '1K' })
  assert.ok(longPrompt > nanoBanana21PriceUsdForResolution('1K'))
  assert.equal(NANO_BANANA_21_FEATURE.costInDollars(parse({ numImages: '2' })), 0.0827)
})
