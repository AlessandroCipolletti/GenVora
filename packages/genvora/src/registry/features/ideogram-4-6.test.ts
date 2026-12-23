import assert from 'node:assert/strict'
import test from 'node:test'
import { creditsFromUsd } from '../creditsMath.js'
import { resolveFeatureFromRouter } from '../router.js'
import {
  IDEOGRAM_46_FAL_EDIT,
  IDEOGRAM_46_FAL_LAYERIZE,
  IDEOGRAM_46_FAL_TEXT_TO_IMAGE,
  IDEOGRAM_46_FEATURE,
  Ideogram46GenerationInputSchema,
  ideogram46CostUsd,
} from './ideogram-4-6.js'
import { resolveFeatureInputRestrictions } from '../resolveInputRestrictions.js'
import { IDEOGRAM_46_REF_IMAGES_MAX } from './ideogram-4-6-fal-limits.js'
import { IDEOGRAM_46_LAYERIZE_USD_CAP, ideogram46UnitUsd } from './ideogram-4-6-pricing.js'

const IMAGE_ID = '00000000-0000-4000-8000-000000000001'
const REF_ID = '00000000-0000-4000-8000-000000000002'
const MASK_ID = '00000000-0000-4000-8000-000000000003'

function parse(input: Record<string, unknown> = {}) {
  return Ideogram46GenerationInputSchema.parse({
    prompt: 'a red bicycle',
    ...input,
  })
}

test('ideogram 4.6 routes generate, edit, and layerize from the inputs', () => {
  assert.equal(IDEOGRAM_46_FEATURE.getFalModelId(parse()), IDEOGRAM_46_FAL_TEXT_TO_IMAGE)
  assert.equal(
    IDEOGRAM_46_FEATURE.getFalModelId(parse({ imageAssetId: IMAGE_ID })),
    IDEOGRAM_46_FAL_EDIT,
  )
  assert.equal(
    IDEOGRAM_46_FEATURE.getFalModelId(
      Ideogram46GenerationInputSchema.parse({ imageAssetId: IMAGE_ID }),
    ),
    IDEOGRAM_46_FAL_LAYERIZE,
  )
  assert.equal(
    IDEOGRAM_46_FEATURE.getFalModelId(parse({ mode: 'layerize', imageAssetId: IMAGE_ID })),
    IDEOGRAM_46_FAL_LAYERIZE,
  )
  assert.equal(resolveFeatureFromRouter('image', { model: 'ideogram-4-6' })?.featureId, 'ideogram-4-6')
})

test('ideogram 4.6 payload uses Fal defaults and keeps host media ids', () => {
  const payload = IDEOGRAM_46_FEATURE.buildFalPayload(parse())
  assert.equal(payload.image_size, 'auto')
  assert.equal(payload.quality, 'medium')
  assert.equal(payload.num_images, 1)
  assert.equal(payload.enable_prompt_expansion, true)
  assert.equal(payload.enable_safety_checker, true)
  assert.equal(payload.sync_mode, undefined)
  assert.equal(payload.background, undefined)
  const custom = IDEOGRAM_46_FEATURE.buildFalPayload(
    parse({
      width: '1024',
      height: 1024,
      quality: 'high',
      numImages: '2',
      background: 'transparent',
      seed: '42',
      enablePromptExpansion: false,
    }),
  )
  assert.deepEqual(custom.image_size, { width: 1024, height: 1024 })
  assert.equal(custom.quality, 'high')
  assert.equal(custom.num_images, 2)
  assert.equal(custom.background, 'transparent')
  assert.equal(custom.seed, 42)
  assert.equal(custom.enable_prompt_expansion, false)
  const edit = IDEOGRAM_46_FEATURE.buildFalPayload(
    parse({
      imageAssetId: IMAGE_ID,
      referenceImageAssetIds: [REF_ID],
      maskAssetId: MASK_ID,
      editPrecision: 'high',
      contextWindow: 'auto',
    }),
  )
  assert.equal(edit.imageAssetId, IMAGE_ID)
  assert.deepEqual(edit.referenceImageAssetIds, [REF_ID])
  assert.equal(edit.maskAssetId, MASK_ID)
  assert.equal(edit.edit_precision, 'high')
  assert.equal(edit.context_window, 'auto')
  assert.equal(edit.image_size, 'auto')
  assert.equal(edit.enable_prompt_expansion, undefined)
  const layerize = IDEOGRAM_46_FEATURE.buildFalPayload(
    Ideogram46GenerationInputSchema.parse({
      mode: 'layerize',
      imageAssetId: IMAGE_ID,
      prompt: 'separate the mug',
      resolution: '2K',
      editableText: true,
    }),
  )
  assert.equal(layerize.imageAssetId, IMAGE_ID)
  assert.equal(layerize.prompt, 'separate the mug')
  assert.equal(layerize.resolution, '2K')
  assert.equal(layerize.editable_text, true)
  const coerced = IDEOGRAM_46_FEATURE.buildFalPayload({
    prompt: 'a red bicycle',
    numImages: '3',
    imageSizePreset: '',
    quality: '',
  } as never)
  assert.equal(coerced.num_images, 3)
  assert.equal(coerced.image_size, 'auto')
  assert.equal(coerced.quality, 'medium')
  assert.equal(
    IDEOGRAM_46_FEATURE.getParamDefinitions?.({
      input: { prompt: 'a red bicycle' },
      hasReferenceImages: false,
    }).some((param) => param.key === 'editPrecision' || param.key === 'resolution'),
    false,
  )
  assert.equal(
    IDEOGRAM_46_FEATURE.getParamDefinitions?.({
      input: { prompt: 'edit', imageAssetId: IMAGE_ID },
      hasReferenceImages: false,
    }).some((param) => param.key === 'editPrecision'),
    true,
  )
})

test('ideogram 4.6 rejects values outside the Fal limits', () => {
  assert.throws(() => parse({ prompt: '' }))
  assert.throws(() => parse({ prompt: '   ' }))
  assert.throws(() => parse({ prompt: 'a'.repeat(10001) }))
  assert.throws(() => parse({ numImages: 0 }))
  assert.throws(() => parse({ numImages: 9 }))
  assert.throws(() => parse({ numImages: 1.5 }))
  assert.throws(() => parse({ quality: 'ultra' }))
  assert.throws(() => parse({ background: 'auto' }))
  assert.throws(() => parse({ imageSizePreset: 'square_uhd' }))
  assert.throws(() => parse({ width: 1024 }))
  assert.throws(() => parse({ width: 255, height: 256 }))
  assert.throws(() => parse({ width: 240, height: 256 }))
  assert.throws(() => parse({ width: 4096, height: 640 }))
  assert.throws(() => parse({ width: 4128, height: 1024 }))
  assert.throws(() => parse({ width: 12.5, height: 1024 }))
  assert.throws(() => parse({ width: -1024, height: -1024 }))
  assert.equal(parse({ width: 4096, height: 1024 }).width, 4096)
  assert.equal(parse({ width: 256, height: 1536 }).height, 1536)
  assert.throws(() => parse({ quality: 'very_low', width: 4096, height: 2048 }))
  assert.equal(parse({ quality: 'very_low', width: 2048, height: 2048 }).width, 2048)
  assert.throws(() => parse({ seed: 1.5 }))
  assert.throws(() => parse({ seed: Number.MAX_SAFE_INTEGER + 1 }))
  assert.throws(() => parse({ mode: 'edit' }))
  assert.throws(() => parse({ mode: 'generate', imageAssetId: IMAGE_ID }))
  assert.throws(() => parse({ referenceImageAssetIds: [REF_ID] }))
  assert.throws(() => parse({ maskAssetId: MASK_ID }))
  assert.throws(() =>
    parse({
      imageAssetId: IMAGE_ID,
      maskAssetId: MASK_ID,
      referenceImageAssetIds: [REF_ID, REF_ID, REF_ID, REF_ID],
    }),
  )
  assert.equal(
    parse({
      imageAssetId: IMAGE_ID,
      referenceImageAssetIds: Array.from({ length: IDEOGRAM_46_REF_IMAGES_MAX }, () => REF_ID),
    }).referenceImageAssetIds?.length,
    IDEOGRAM_46_REF_IMAGES_MAX,
  )
  assert.throws(() =>
    parse({
      imageAssetId: IMAGE_ID,
      referenceImageAssetIds: Array.from({ length: IDEOGRAM_46_REF_IMAGES_MAX + 1 }, () => REF_ID),
    }),
  )
  assert.throws(() => parse({ imageAssetId: IMAGE_ID, maskAssetId: MASK_ID, imageSizePreset: 'square_hd' }))
  assert.throws(() => parse({ imageAssetId: IMAGE_ID, editPrecision: 'high', width: 1024, height: 1024 }))
  assert.throws(() => parse({ imageAssetId: IMAGE_ID, editPrecision: 'high', background: 'opaque' }))
  assert.throws(() => parse({ imageAssetId: IMAGE_ID, contextWindow: 'auto' }))
  assert.throws(() =>
    parse({
      imageAssetId: IMAGE_ID,
      editPrecision: 'high',
      maskAssetId: MASK_ID,
      contextWindow: 'auto',
      contextXMin: 0,
      contextYMin: 0,
      contextXMax: 256,
      contextYMax: 256,
    }),
  )
  assert.throws(() =>
    parse({
      imageAssetId: IMAGE_ID,
      editPrecision: 'high',
      contextXMin: 0,
      contextYMin: 0,
      contextXMax: 128,
      contextYMax: 256,
    }),
  )
  assert.equal(
    parse({
      imageAssetId: IMAGE_ID,
      editPrecision: 'high',
      contextXMin: '0',
      contextYMin: 0,
      contextXMax: 256,
      contextYMax: 256,
    }).contextXMax,
    256,
  )
  assert.equal(
    Ideogram46GenerationInputSchema.parse({
      mode: 'layerize',
      imageAssetId: IMAGE_ID,
      prompt: 'a'.repeat(2048),
    }).prompt?.length,
    2048,
  )
  assert.throws(() =>
    Ideogram46GenerationInputSchema.parse({
      mode: 'layerize',
      imageAssetId: IMAGE_ID,
      prompt: 'a'.repeat(2049),
    }),
  )
  assert.throws(() =>
    Ideogram46GenerationInputSchema.parse({
      mode: 'layerize',
      imageAssetId: IMAGE_ID,
      referenceImageAssetIds: [REF_ID],
    }),
  )
  assert.equal(parse({ prompt: 'a' }).prompt, 'a')
  assert.equal(
    Ideogram46GenerationInputSchema.parse({ imageAssetId: IMAGE_ID }).prompt,
    undefined,
  )
  assert.equal(
    resolveFeatureInputRestrictions(IDEOGRAM_46_FEATURE, { imageAssetId: IMAGE_ID }).prompt?.minLength,
    0,
  )
  assert.equal(
    resolveFeatureInputRestrictions(IDEOGRAM_46_FEATURE, { imageAssetId: IMAGE_ID }).image?.maxFileSizeBytes,
    50 * 1024 * 1024,
  )
})

test('ideogram 4.6 quotes the published 2K and 4K tables and the layerize cap', () => {
  assert.equal(ideogram46CostUsd(parse()), 0.06)
  assert.equal(ideogram46CostUsd(parse({ quality: 'very_low' })), 0.008)
  assert.equal(ideogram46CostUsd(parse({ quality: 'high' })), 0.1)
  assert.equal(ideogram46CostUsd(parse({ numImages: 2 })), 0.12)
  assert.equal(ideogram46CostUsd(parse({ numImages: '2' })), 0.12)
  assert.equal(ideogram46CostUsd(parse({ width: 4096, height: 2048, quality: 'medium' })), 0.12)
  assert.equal(ideogram46CostUsd(parse({ width: 4096, height: 2048, quality: 'high' })), 0.2)
  assert.equal(ideogram46CostUsd(parse({ imageSizePreset: 'square_hd' })), 0.06)
  assert.equal(ideogram46CostUsd(parse({ imageAssetId: IMAGE_ID })), 0.06)
  assert.equal(ideogram46CostUsd(parse({ imageAssetId: IMAGE_ID, quality: 'high' })), 0.22)
  assert.equal(
    ideogram46CostUsd(parse({ imageAssetId: IMAGE_ID, quality: 'high' }), {
      sourceImageWidth: 4096,
      sourceImageHeight: 2048,
    }),
    0.6,
  )
  assert.equal(
    ideogram46CostUsd(
      Ideogram46GenerationInputSchema.parse({ imageAssetId: IMAGE_ID }),
    ),
    IDEOGRAM_46_LAYERIZE_USD_CAP,
  )
  assert.equal(ideogram46UnitUsd('generate', 'low', 4_194_304), 0.03)
  assert.equal(ideogram46UnitUsd('generate', 'low', 4_194_305), 0.06)
  assert.equal(IDEOGRAM_46_FEATURE.costInCredits(parse()), creditsFromUsd(0.06))
  assert.equal(IDEOGRAM_46_FEATURE.costInDollars(parse({ numImages: '2' })), 0.12)
  assert.equal(
    IDEOGRAM_46_FEATURE.costInDollars({ prompt: 'a red bicycle', numImages: '2' } as never),
    0.12,
  )
  assert.equal(
    IDEOGRAM_46_FEATURE.costInDollars({ prompt: 'a red bicycle', quality: 'ultra' } as never),
    0.06,
  )
  assert.equal(
    IDEOGRAM_46_FEATURE.costInDollars({
      prompt: 'edit',
      imageAssetId: IMAGE_ID,
      quality: 'high',
      sourceImageWidth: 4096,
      sourceImageHeight: 2048,
    } as never),
    0.6,
  )
})
