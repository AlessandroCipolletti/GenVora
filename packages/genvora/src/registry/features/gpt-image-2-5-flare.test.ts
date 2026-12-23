import assert from 'node:assert/strict'
import test from 'node:test'
import { creditsFromUsd } from '../creditsMath.js'
import { resolveFeatureFromRouter } from '../router.js'
import {
  GPT_IMAGE_25_FLARE_FAL_EDIT,
  GPT_IMAGE_25_FLARE_FAL_TEXT_TO_IMAGE,
  GPT_IMAGE_25_FLARE_FEATURE,
  GptImage25FlareGenerationInputSchema,
} from './gpt-image-2-5-flare.js'
import { GPT_IMAGE_25_FLARE_REF_IMAGES_MAX } from './gpt-image-2-5-flare-fal-limits.js'
import { gptImage25FlareCostUsd } from './gpt-image-2-5-flare-pricing.js'

const REF_ID = '00000000-0000-4000-8000-000000000001'
const MASK_ID = '00000000-0000-4000-8000-000000000002'

function parse(input: Record<string, unknown> = {}) {
  return GptImage25FlareGenerationInputSchema.parse({
    prompt: 'a red bicycle',
    ...input,
  })
}

test('gpt image 2.5 flare routes text-to-image and edit from the reference images', () => {
  assert.equal(GPT_IMAGE_25_FLARE_FEATURE.getFalModelId(parse()), GPT_IMAGE_25_FLARE_FAL_TEXT_TO_IMAGE)
  assert.equal(
    GPT_IMAGE_25_FLARE_FEATURE.getFalModelId(parse({ referenceImageAssetIds: [REF_ID] })),
    GPT_IMAGE_25_FLARE_FAL_EDIT,
  )
  assert.equal(resolveFeatureFromRouter('image', { model: 'gpt-image-2-5-flare' })?.featureId, 'gpt-image-2-5-flare')
})

test('gpt image 2.5 flare payload uses Fal defaults and keeps host media ids', () => {
  const payload = GPT_IMAGE_25_FLARE_FEATURE.buildFalPayload(parse())
  assert.equal(payload.image_size, 'landscape_4_3')
  assert.equal(payload.background, 'auto')
  assert.equal(payload.quality, 'high')
  assert.equal(payload.num_images, 1)
  assert.equal(payload.output_format, 'png')
  assert.equal(payload.enable_safety_checker, true)
  assert.equal(payload.sync_mode, undefined)
  assert.equal(payload.output_compression, undefined)
  const edit = GPT_IMAGE_25_FLARE_FEATURE.buildFalPayload(
    parse({
      referenceImageAssetIds: [REF_ID],
      maskAssetId: MASK_ID,
      numImages: '2',
      quality: 'max',
      outputFormat: 'webp',
      outputCompression: '80',
      width: '1024',
      height: 1024,
    }),
  )
  assert.deepEqual(edit.referenceImageAssetIds, [REF_ID])
  assert.equal(edit.maskAssetId, MASK_ID)
  assert.deepEqual(edit.image_size, { width: 1024, height: 1024 })
  assert.equal(edit.num_images, 2)
  assert.equal(edit.quality, 'max')
  assert.equal(edit.output_compression, 80)
  const autoEdit = GPT_IMAGE_25_FLARE_FEATURE.buildFalPayload(parse({ referenceImageAssetIds: [REF_ID] }))
  assert.equal(autoEdit.image_size, 'auto')
  const coerced = GPT_IMAGE_25_FLARE_FEATURE.buildFalPayload({
    prompt: 'a red bicycle',
    numImages: '3',
    imageSizePreset: '',
    quality: '',
  } as never)
  assert.equal(coerced.num_images, 3)
  assert.equal(coerced.image_size, 'landscape_4_3')
  assert.equal(coerced.quality, 'high')
  assert.equal(
    GPT_IMAGE_25_FLARE_FEATURE.getParamDefinitions?.({
      input: { outputFormat: 'png' },
      hasReferenceImages: false,
    }).some((param) => param.key === 'outputCompression'),
    false,
  )
  assert.equal(
    GPT_IMAGE_25_FLARE_FEATURE.getParamDefinitions?.({
      input: { outputFormat: 'jpeg' },
      hasReferenceImages: false,
    }).some((param) => param.key === 'outputCompression'),
    true,
  )
  const editSize = GPT_IMAGE_25_FLARE_FEATURE.getParamDefinitions?.({
    input: { referenceImageAssetIds: [REF_ID] },
    hasReferenceImages: true,
  }).find((param) => param.key === 'imageSizePreset')
  assert.equal(editSize && editSize.type === 'select' ? editSize.defaultOption : undefined, 'auto')
})

test('gpt image 2.5 flare rejects values outside the Fal limits', () => {
  assert.throws(() => parse({ prompt: '' }))
  assert.throws(() => parse({ prompt: '   ' }))
  assert.throws(() => parse({ prompt: 'a'.repeat(32001) }))
  assert.throws(() => parse({ numImages: 0 }))
  assert.throws(() => parse({ numImages: 11 }))
  assert.throws(() => parse({ numImages: 1.5 }))
  assert.throws(() => parse({ quality: 'ultra' }))
  assert.throws(() => parse({ background: 'clear' }))
  assert.throws(() => parse({ outputFormat: 'gif' }))
  assert.throws(() => parse({ outputCompression: 80 }))
  assert.throws(() => parse({ outputFormat: 'jpeg', outputCompression: 101 }))
  assert.throws(() => parse({ outputFormat: 'jpeg', outputCompression: 1.5 }))
  assert.throws(() => parse({ background: 'transparent', outputFormat: 'jpeg' }))
  assert.throws(() => parse({ width: 1024 }))
  assert.throws(() => parse({ width: 1920, height: 1080 }))
  assert.throws(() => parse({ width: 512, height: 512 }))
  assert.throws(() => parse({ width: 3840, height: 1024 }))
  assert.equal(parse({ width: 3840, height: 1280 }).width, 3840)
  assert.throws(() => parse({ width: 3856, height: 2160 }))
  assert.throws(() => parse({ width: 12.5, height: 1024 }))
  assert.throws(() => parse({ width: -1024, height: -1024 }))
  assert.throws(() => parse({ width: 0, height: 1024 }))
  assert.throws(() => parse({ imageSizePreset: 'square_uhd' }))
  assert.throws(() => parse({ maskAssetId: MASK_ID }))
  assert.equal(parse({ prompt: 'a' }).prompt, 'a')
  assert.equal(parse({ width: 1024, height: 1024 }).width, 1024)
  assert.equal(parse({ imageSizePreset: 'auto' }).imageSizePreset, 'auto')
  assert.equal(parse({ outputFormat: 'jpeg', outputCompression: 0 }).outputCompression, 0)
  assert.equal(parse({ background: 'transparent', outputFormat: 'webp' }).background, 'transparent')
  assert.equal(
    parse({
      referenceImageAssetIds: Array.from({ length: GPT_IMAGE_25_FLARE_REF_IMAGES_MAX }, () => REF_ID),
    }).referenceImageAssetIds?.length,
    GPT_IMAGE_25_FLARE_REF_IMAGES_MAX,
  )
  assert.throws(() =>
    parse({
      referenceImageAssetIds: Array.from({ length: GPT_IMAGE_25_FLARE_REF_IMAGES_MAX + 1 }, () => REF_ID),
    }),
  )
})

test('gpt image 2.5 flare quotes the published size table and scales by image count', () => {
  assert.equal(gptImage25FlareCostUsd({ prompt: 'a red bicycle' }), 0.0363)
  assert.equal(gptImage25FlareCostUsd({ prompt: 'a red bicycle', quality: 'auto' }), 0.1446)
  assert.equal(gptImage25FlareCostUsd({ prompt: 'a red bicycle', numImages: 2 }), 0.0724)
  assert.equal(gptImage25FlareCostUsd({ prompt: 'a red bicycle', numImages: '2' }), 0.0724)
  assert.equal(
    gptImage25FlareCostUsd({
      prompt: 'a red bicycle',
      referenceImageAssetIds: [REF_ID],
    }),
    0.0608,
  )
  const longPrompt = gptImage25FlareCostUsd({ prompt: 'a'.repeat(4000) })
  assert.ok(longPrompt > 0.0363)
  assert.equal(
    gptImage25FlareCostUsd({
      prompt: 'a red bicycle',
      quality: 'low',
      referenceImageAssetIds: [REF_ID],
      referenceImageSizes: [{ width: 3840, height: 2160 }],
    }),
    0.018,
  )
  assert.equal(GPT_IMAGE_25_FLARE_FEATURE.costInCredits(parse()), creditsFromUsd(0.0363))
  assert.equal(GPT_IMAGE_25_FLARE_FEATURE.costInDollars(parse({ numImages: '2' })), 0.0724)
  assert.equal(
    GPT_IMAGE_25_FLARE_FEATURE.costInDollars({
      ...parse({ quality: 'low', referenceImageAssetIds: [REF_ID] }),
      referenceImageSizes: [{ width: 3840, height: 2160 }],
    } as never),
    0.018,
  )
})
