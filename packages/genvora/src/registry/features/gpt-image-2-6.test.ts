import assert from 'node:assert/strict'
import test from 'node:test'
import { creditsFromUsd } from '../creditsMath.js'
import { resolveFeatureFromRouter } from '../router.js'
import {
  GPT_IMAGE_26_FAL_FLARE_EDIT,
  GPT_IMAGE_26_FAL_FLARE_TEXT_TO_IMAGE,
  GPT_IMAGE_26_FAL_SUNBURST_EDIT,
  GPT_IMAGE_26_FAL_SUNBURST_TEXT_TO_IMAGE,
  GPT_IMAGE_26_FEATURE,
  GptImage26GenerationInputSchema,
} from './gpt-image-2-6.js'
import { GPT_IMAGE_26_REF_IMAGES_MAX } from './gpt-image-2-6-fal-limits.js'
import { gptImage26CostUsd } from './gpt-image-2-6-pricing.js'

const REF_ID = '00000000-0000-4000-8000-000000000001'
const MASK_ID = '00000000-0000-4000-8000-000000000002'
const MARKUP_ID = '00000000-0000-4000-8000-000000000003'

function parse(input: Record<string, unknown> = {}) {
  return GptImage26GenerationInputSchema.parse({
    prompt: 'a red bicycle',
    ...input,
  })
}

test('gpt image 2.6 routes flare, sunburst, text-to-image, and edit', () => {
  assert.equal(GPT_IMAGE_26_FEATURE.getFalModelId(parse()), GPT_IMAGE_26_FAL_FLARE_TEXT_TO_IMAGE)
  assert.equal(GPT_IMAGE_26_FEATURE.getFalModelId(parse({ variant: 'sunburst' })), GPT_IMAGE_26_FAL_SUNBURST_TEXT_TO_IMAGE)
  assert.equal(
    GPT_IMAGE_26_FEATURE.getFalModelId(parse({ referenceImageAssetIds: [REF_ID] })),
    GPT_IMAGE_26_FAL_FLARE_EDIT,
  )
  assert.equal(
    GPT_IMAGE_26_FEATURE.getFalModelId(parse({ variant: 'sunburst', referenceImageAssetIds: [REF_ID] })),
    GPT_IMAGE_26_FAL_SUNBURST_EDIT,
  )
  assert.equal(resolveFeatureFromRouter('image', { model: 'gpt-image-2-6' })?.featureId, 'gpt-image-2-6')
})

test('gpt image 2.6 payload uses Fal defaults and keeps host media ids', () => {
  const payload = GPT_IMAGE_26_FEATURE.buildFalPayload(parse())
  assert.equal(payload.image_size, 'landscape_4_3')
  assert.equal(payload.background, 'auto')
  assert.equal(payload.quality, 'high')
  assert.equal(payload.reasoning_effort, 'high')
  assert.equal(payload.num_images, 1)
  assert.equal(payload.output_format, 'png')
  assert.equal(payload.enable_safety_checker, true)
  assert.equal(payload.sync_mode, undefined)
  assert.equal(payload.frame_count, undefined)
  assert.equal(payload.svg_model, undefined)
  const edit = GPT_IMAGE_26_FEATURE.buildFalPayload(
    parse({
      referenceImageAssetIds: [REF_ID],
      markupAssetId: MARKUP_ID,
      numImages: '2',
      quality: 'max',
      reasoningEffort: 'low',
      outputFormat: 'webp',
      outputCompression: '80',
      width: '1024',
      height: 1024,
    }),
  )
  assert.deepEqual(edit.referenceImageAssetIds, [REF_ID])
  assert.equal(edit.markupAssetId, MARKUP_ID)
  assert.deepEqual(edit.image_size, { width: 1024, height: 1024 })
  assert.equal(edit.num_images, 2)
  assert.equal(edit.quality, 'max')
  assert.equal(edit.reasoning_effort, 'low')
  assert.equal(edit.output_compression, 80)
  const gif = GPT_IMAGE_26_FEATURE.buildFalPayload(
    parse({ outputFormat: 'gif', frameCount: '4', frameDurationMs: '120' }),
  )
  assert.equal(gif.frame_count, 4)
  assert.equal(gif.frame_duration_ms, 120)
  const svg = GPT_IMAGE_26_FEATURE.buildFalPayload(parse({ outputFormat: 'svg', svgModel: 'gpt-5.5' }))
  assert.equal(svg.svg_model, 'gpt-5.5')
  const autoEdit = GPT_IMAGE_26_FEATURE.buildFalPayload(parse({ referenceImageAssetIds: [REF_ID] }))
  assert.equal(autoEdit.image_size, 'auto')
  const coerced = GPT_IMAGE_26_FEATURE.buildFalPayload({
    prompt: 'a red bicycle',
    numImages: '3',
    imageSizePreset: '',
    quality: '',
    variant: '',
  } as never)
  assert.equal(coerced.num_images, 3)
  assert.equal(coerced.image_size, 'landscape_4_3')
  assert.equal(coerced.quality, 'high')
  assert.equal(
    GPT_IMAGE_26_FEATURE.getParamDefinitions?.({
      input: { outputFormat: 'png' },
      hasReferenceImages: false,
    }).some((param) => param.key === 'frameCount' || param.key === 'svgModel' || param.key === 'outputCompression'),
    false,
  )
  assert.equal(
    GPT_IMAGE_26_FEATURE.getParamDefinitions?.({
      input: { outputFormat: 'gif' },
      hasReferenceImages: false,
    }).some((param) => param.key === 'frameCount'),
    true,
  )
  const editFormats = GPT_IMAGE_26_FEATURE.getParamDefinitions?.({
    input: { referenceImageAssetIds: [REF_ID], outputFormat: 'png' },
    hasReferenceImages: true,
  }).find((param) => param.key === 'outputFormat')
  assert.equal(editFormats && editFormats.type === 'select' ? editFormats.options.includes('svg') : true, false)
  const svgCount = GPT_IMAGE_26_FEATURE.getParamDefinitions?.({
    input: { outputFormat: 'svg' },
    hasReferenceImages: false,
  }).find((param) => param.key === 'numImages')
  assert.equal(svgCount && svgCount.type === 'number' ? svgCount.max : 0, 1)
})

test('gpt image 2.6 rejects values outside the Fal limits', () => {
  assert.throws(() => parse({ prompt: '' }))
  assert.throws(() => parse({ prompt: '   ' }))
  assert.throws(() => parse({ prompt: 'a'.repeat(32001) }))
  assert.throws(() => parse({ numImages: 0 }))
  assert.throws(() => parse({ numImages: 11 }))
  assert.throws(() => parse({ numImages: 1.5 }))
  assert.throws(() => parse({ quality: 'ultra' }))
  assert.throws(() => parse({ reasoningEffort: 'max' }))
  assert.throws(() => parse({ variant: 'turbo' }))
  assert.throws(() => parse({ background: 'clear' }))
  assert.throws(() => parse({ outputFormat: 'tiff' }))
  assert.throws(() => parse({ outputCompression: 80 }))
  assert.throws(() => parse({ outputFormat: 'jpeg', outputCompression: 101 }))
  assert.throws(() => parse({ outputFormat: 'jpeg', outputCompression: 1.5 }))
  assert.throws(() => parse({ background: 'transparent', outputFormat: 'jpeg' }))
  assert.throws(() => parse({ outputFormat: 'gif', frameCount: 1 }))
  assert.throws(() => parse({ outputFormat: 'gif', frameCount: 17 }))
  assert.throws(() => parse({ outputFormat: 'gif', frameDurationMs: 19 }))
  assert.throws(() => parse({ outputFormat: 'gif', frameDurationMs: 2001 }))
  assert.throws(() => parse({ frameCount: 4 }))
  assert.throws(() => parse({ frameDurationMs: 200 }))
  assert.throws(() => parse({ svgModel: 'gpt-6-astra' }))
  assert.throws(() => parse({ outputFormat: 'svg', numImages: 2 }))
  assert.throws(() => parse({ outputFormat: 'svg', svgModel: 'gpt-4' }))
  assert.equal(
    GPT_IMAGE_26_FEATURE.buildFalPayload(parse({ outputFormat: 'gif', frameDurationMs: 125 })).frame_duration_ms,
    130,
  )
  assert.throws(() => parse({ referenceImageAssetIds: [REF_ID], outputFormat: 'svg' }))
  assert.throws(() => parse({ width: 1024 }))
  assert.throws(() => parse({ width: 1920, height: 1080 }))
  assert.throws(() => parse({ width: 512, height: 512 }))
  assert.throws(() => parse({ width: 3840, height: 1024 }))
  assert.equal(parse({ width: 3840, height: 1280 }).width, 3840)
  assert.throws(() => parse({ width: 3856, height: 2160 }))
  assert.throws(() => parse({ width: 12.5, height: 1024 }))
  assert.throws(() => parse({ width: -1024, height: -1024 }))
  assert.throws(() => parse({ imageSizePreset: 'square_uhd' }))
  assert.throws(() => parse({ maskAssetId: MASK_ID }))
  assert.throws(() => parse({ markupAssetId: MARKUP_ID }))
  assert.throws(() => parse({ referenceImageAssetIds: [REF_ID], maskAssetId: MASK_ID, markupAssetId: MARKUP_ID }))
  assert.equal(parse({ prompt: 'a' }).prompt, 'a')
  assert.equal(parse({ width: 1024, height: 1024 }).width, 1024)
  assert.equal(parse({ imageSizePreset: 'auto' }).imageSizePreset, 'auto')
  assert.equal(parse({ outputFormat: 'jpeg', outputCompression: 0 }).outputCompression, 0)
  assert.equal(parse({ background: 'transparent', outputFormat: 'webp' }).background, 'transparent')
  assert.equal(
    parse({
      referenceImageAssetIds: Array.from({ length: GPT_IMAGE_26_REF_IMAGES_MAX }, () => REF_ID),
    }).referenceImageAssetIds?.length,
    GPT_IMAGE_26_REF_IMAGES_MAX,
  )
  assert.throws(() =>
    parse({
      referenceImageAssetIds: Array.from({ length: GPT_IMAGE_26_REF_IMAGES_MAX + 1 }, () => REF_ID),
    }),
  )
})

test('gpt image 2.6 quotes the published size table and scales by image count', () => {
  assert.equal(gptImage26CostUsd({ prompt: 'a red bicycle' }), 0.0363)
  assert.equal(gptImage26CostUsd({ prompt: 'a red bicycle', quality: 'auto' }), 0.1446)
  assert.equal(gptImage26CostUsd({ prompt: 'a red bicycle', quality: 'low' }), 0.017)
  assert.equal(gptImage26CostUsd({ prompt: 'a red bicycle', numImages: 2 }), 0.0724)
  assert.equal(gptImage26CostUsd({ prompt: 'a red bicycle', numImages: '2' }), 0.0724)
  assert.equal(
    gptImage26CostUsd({
      prompt: 'a red bicycle',
      referenceImageAssetIds: [REF_ID],
    }),
    0.0608,
  )
  assert.equal(
    gptImage26CostUsd({
      prompt: 'a red bicycle',
      referenceImageAssetIds: [REF_ID],
      markupAssetId: MARKUP_ID,
    }),
    0.0688,
  )
  assert.equal(
    gptImage26CostUsd({
      prompt: 'a red bicycle',
      referenceImageAssetIds: [REF_ID],
      maskAssetId: MASK_ID,
    }),
    0.0688,
  )
  assert.equal(gptImage26CostUsd({ prompt: 'a red bicycle', imageSizePreset: 'portrait_4_3' }), 0.0413)
  assert.equal(gptImage26CostUsd({ prompt: 'a red bicycle', imageSizePreset: 'landscape_16_9' }), 0.0396)
  assert.equal(gptImage26CostUsd({ prompt: 'a red bicycle', width: 768, height: 1024 }), 0.0413)
  assert.equal(gptImage26CostUsd({ prompt: 'a red bicycle', width: 1536, height: 864 }), 0.0396)
  assert.equal(gptImage26CostUsd({ prompt: 'a red bicycle', outputFormat: 'gif' }), 0.3252)
  assert.equal(gptImage26CostUsd({ prompt: 'a red bicycle', outputFormat: 'gif', frameCount: '4' }), 0.1446)
  const longPrompt = gptImage26CostUsd({ prompt: 'a'.repeat(4000) })
  assert.ok(longPrompt > 0.0363)
  assert.equal(GPT_IMAGE_26_FEATURE.costInCredits(parse()), creditsFromUsd(0.0363))
  assert.equal(GPT_IMAGE_26_FEATURE.costInDollars(parse({ numImages: '2' })), 0.0724)
  assert.equal(
    GPT_IMAGE_26_FEATURE.costInDollars({ prompt: 'a red bicycle', numImages: '2' } as never),
    0.0724,
  )
})
