import assert from 'node:assert/strict'
import test from 'node:test'
import { creditsFromUsd } from '../creditsMath.js'
import { resolveFeatureFromRouter } from '../router.js'
import {
  FLUX_SCHNELL_FAL_REDUX,
  FLUX_SCHNELL_FAL_TEXT_TO_IMAGE,
  FLUX_SCHNELL_FEATURE,
  FluxSchnellGenerationInputSchema,
} from './flux-schnell.js'
import { fluxSchnellCostUsd } from './flux-schnell-pricing.js'

const IMAGE_ID = '00000000-0000-4000-8000-000000000001'

function parse(input: Record<string, unknown> = {}) {
  return FluxSchnellGenerationInputSchema.parse({
    prompt: 'a tiger eye',
    ...input,
  })
}

test('flux schnell routes text-to-image and redux from the image input', () => {
  assert.equal(FLUX_SCHNELL_FEATURE.getFalModelId(parse()), FLUX_SCHNELL_FAL_TEXT_TO_IMAGE)
  assert.equal(FLUX_SCHNELL_FEATURE.getFalModelId(parse({ imageAssetId: IMAGE_ID, prompt: undefined })), FLUX_SCHNELL_FAL_REDUX)
  assert.equal(FLUX_SCHNELL_FEATURE.getFalModelId(parse({ imageAssetId: IMAGE_ID })), FLUX_SCHNELL_FAL_REDUX)
  assert.equal(resolveFeatureFromRouter('image', { model: 'flux-schnell' })?.featureId, 'flux-schnell')
})

test('flux schnell payload uses Fal defaults and keeps the host image id', () => {
  const payload = FLUX_SCHNELL_FEATURE.buildFalPayload(parse())
  assert.equal(payload.image_size, 'landscape_4_3')
  assert.equal(payload.num_inference_steps, 4)
  assert.equal(payload.num_images, 1)
  assert.equal(payload.guidance_scale, 3.5)
  assert.equal(payload.output_format, 'jpeg')
  assert.equal(payload.acceleration, 'none')
  assert.equal(payload.enable_safety_checker, true)
  assert.equal(payload.sync_mode, undefined)
  const redux = FLUX_SCHNELL_FEATURE.buildFalPayload(
    parse({ imageAssetId: IMAGE_ID, prompt: undefined, numImages: '2', seed: '42', width: '1280', height: 720 }),
  )
  assert.equal(redux.imageAssetId, IMAGE_ID)
  assert.equal(redux.prompt, undefined)
  assert.equal(redux.guidance_scale, undefined)
  assert.deepEqual(redux.image_size, { width: 1280, height: 720 })
  assert.equal(redux.num_images, 2)
  assert.equal(redux.seed, 42)
  const coerced = FLUX_SCHNELL_FEATURE.buildFalPayload({
    prompt: 'a tiger eye',
    numInferenceSteps: '8',
    numImages: '3',
    guidanceScale: '4.5',
  } as never)
  assert.equal(coerced.num_inference_steps, 8)
  assert.equal(coerced.num_images, 3)
  assert.equal(coerced.guidance_scale, 4.5)
  assert.equal(
    FLUX_SCHNELL_FEATURE.getParamDefinitions?.({ input: { imageAssetId: IMAGE_ID }, hasReferenceImages: false }).some(
      (param) => param.key === 'guidanceScale',
    ),
    false,
  )
})

test('flux schnell rejects values outside the Fal limits', () => {
  assert.throws(() => parse({ prompt: '' }))
  assert.throws(() => FluxSchnellGenerationInputSchema.parse({}))
  assert.throws(() => parse({ numInferenceSteps: 0 }))
  assert.throws(() => parse({ numInferenceSteps: 13 }))
  assert.throws(() => parse({ numInferenceSteps: 1.5 }))
  assert.throws(() => parse({ numImages: 0 }))
  assert.throws(() => parse({ numImages: 5 }))
  assert.throws(() => parse({ guidanceScale: 0.5 }))
  assert.throws(() => parse({ guidanceScale: 21 }))
  assert.throws(() => parse({ seed: 1.5 }))
  assert.throws(() => parse({ seed: '1e3' }))
  assert.throws(() => parse({ seed: Number.MAX_SAFE_INTEGER + 1 }))
  assert.throws(() => parse({ width: 1280 }))
  assert.throws(() => parse({ width: 0, height: 720 }))
  assert.throws(() => parse({ width: 14143, height: 720 }))
  assert.throws(() => parse({ width: 12.5, height: 720 }))
  assert.throws(() => parse({ imageSizePreset: 'auto' }))
  assert.throws(() => parse({ outputFormat: 'webp' }))
  assert.throws(() => parse({ acceleration: 'turbo' }))
  assert.equal(parse({ imageAssetId: IMAGE_ID, prompt: undefined }).imageAssetId, IMAGE_ID)
  assert.equal(parse({ seed: -1 }).seed, -1)
  assert.equal(parse({ width: 1, height: 14142 }).width, 1)
  assert.equal(parse({ imageSizePreset: '', outputFormat: '', acceleration: '' }).imageSizePreset, 'landscape_4_3')
  assert.equal(parse({ guidanceScale: '3.5' }).guidanceScale, 3.5)
})

test('flux schnell bills rounded megapixels and the redux rate', () => {
  assert.equal(fluxSchnellCostUsd({}), 0.003)
  assert.equal(fluxSchnellCostUsd({ imageSizePreset: 'square_hd' }), 0.006)
  assert.equal(fluxSchnellCostUsd({ numImages: 2 }), 0.006)
  assert.equal(fluxSchnellCostUsd({ numImages: '2' }), 0.006)
  assert.equal(fluxSchnellCostUsd({ width: '1024', height: '1024' }), 0.006)
  assert.equal(fluxSchnellCostUsd({ imageAssetId: IMAGE_ID }), 0.025)
  assert.equal(FLUX_SCHNELL_FEATURE.costInCredits(parse()), creditsFromUsd(0.003))
  assert.equal(FLUX_SCHNELL_FEATURE.costInCredits(parse({ imageSizePreset: 'square_hd' })), creditsFromUsd(0.006))
  assert.equal(FLUX_SCHNELL_FEATURE.costInCredits(parse({ imageAssetId: IMAGE_ID })), creditsFromUsd(0.025))
  assert.equal(FLUX_SCHNELL_FEATURE.costInDollars(parse({ numImages: '2' })), 0.006)
})
