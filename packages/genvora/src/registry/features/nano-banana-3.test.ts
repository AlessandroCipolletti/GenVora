import assert from 'node:assert/strict'
import test from 'node:test'
import { creditsFromUsd } from '../creditsMath.js'
import {
  NANO_BANANA_3_FEATURE,
  NANO_BANANA_3_FAL_MODEL_EDIT,
  NANO_BANANA_3_FAL_MODEL_TEXT_TO_IMAGE,
  NANO_BANANA_3_REF_IMAGES_MAX,
  NanoBanana3GenerationInputSchema,
  nanoBanana3PriceUsdForResolution,
} from './nano-banana-3.js'

const REF_ID = '00000000-0000-4000-8000-000000000001'

function parse(input: Record<string, unknown> = {}) {
  return NanoBanana3GenerationInputSchema.parse({
    prompt: 'a black lab swimming',
    ...input,
  })
}

test('nano banana 3 uses text-to-image without references and edit with references', () => {
  assert.equal(NANO_BANANA_3_FEATURE.getFalModelId(parse()), NANO_BANANA_3_FAL_MODEL_TEXT_TO_IMAGE)
  assert.equal(
    NANO_BANANA_3_FEATURE.getFalModelId(parse({ referenceImageAssetIds: [REF_ID] })),
    NANO_BANANA_3_FAL_MODEL_EDIT,
  )
})

test('nano banana 3 payload keeps reference ids and the published 1K price', () => {
  const payload = NANO_BANANA_3_FEATURE.buildFalPayload(parse({ aspectRatio: '16:9', resolution: '4K' }))
  assert.equal(payload.output_format, 'png')
  assert.equal(payload.limit_generations, true)
  assert.equal(payload.resolution, '4K')
  const edit = NANO_BANANA_3_FEATURE.buildFalPayload(parse({ referenceImageAssetIds: [REF_ID] }))
  assert.deepEqual(edit.referenceImageAssetIds, [REF_ID])
  assert.ok(Math.abs(nanoBanana3PriceUsdForResolution('1K') - 0.0413468) < 1e-6)
  assert.equal(
    NANO_BANANA_3_FEATURE.costInCredits(parse()),
    creditsFromUsd(nanoBanana3PriceUsdForResolution('2K')),
  )
  assert.throws(() =>
    parse({
      referenceImageAssetIds: Array.from({ length: NANO_BANANA_3_REF_IMAGES_MAX + 1 }, () => REF_ID),
    }),
  )
})
