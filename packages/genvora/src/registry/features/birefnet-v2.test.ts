import assert from 'node:assert/strict'
import test from 'node:test'
import { creditsFromUsd } from '../creditsMath.js'
import {
  BIREFNET_V2_FAL_IMAGE,
  BIREFNET_V2_FAL_VIDEO,
  BIREFNET_V2_FEATURE,
  BirefnetV2GenerationInputSchema,
} from './birefnet-v2.js'
import { birefnetV2CostUsd } from './birefnet-v2-pricing.js'

const IMAGE = '00000000-0000-4000-8000-000000000001'
const VIDEO = '00000000-0000-4000-8000-000000000003'

function parse(input: Record<string, unknown> = {}) {
  return BirefnetV2GenerationInputSchema.parse({
    imageAssetId: IMAGE,
    ...input,
  })
}

test('birefnet v2 routes image and video endpoints', () => {
  assert.equal(BIREFNET_V2_FEATURE.getFalModelId(parse()), BIREFNET_V2_FAL_IMAGE)
  assert.equal(
    BIREFNET_V2_FEATURE.getFalModelId(
      BirefnetV2GenerationInputSchema.parse({ videoAssetId: VIDEO, videoDurationSeconds: 8 }),
    ),
    BIREFNET_V2_FAL_VIDEO,
  )
  assert.equal(parse().model, 'General Use (Light)')
  assert.equal(parse().operatingResolution, '1024x1024')
  assert.equal(parse().outputFormat, 'png')
  assert.equal(parse().refineForeground, true)
  assert.equal(parse({ model: '', operatingResolution: '', outputFormat: '' }).model, 'General Use (Light)')
  assert.equal(
    BIREFNET_V2_FEATURE.getFalModelId({
      videoAssetId: VIDEO,
      mode: '',
    } as never),
    BIREFNET_V2_FAL_VIDEO,
  )
})

test('birefnet v2 payload keeps host ids and Fal defaults', () => {
  const image = BIREFNET_V2_FEATURE.buildFalPayload(parse())
  assert.equal(image.imageAssetId, IMAGE)
  assert.equal(image.model, 'General Use (Light)')
  assert.equal(image.operating_resolution, '1024x1024')
  assert.equal(image.output_format, 'png')
  assert.equal(image.refine_foreground, true)
  assert.equal(image.mask_only, false)
  assert.equal(image.sync_mode, undefined)
  const masked = BIREFNET_V2_FEATURE.buildFalPayload(parse({ maskOnly: true, refineForeground: true }))
  assert.equal(masked.mask_only, true)
  assert.equal(masked.refine_foreground, false)
  const video = BIREFNET_V2_FEATURE.buildFalPayload(
    BirefnetV2GenerationInputSchema.parse({
      videoAssetId: VIDEO,
      model: 'Portrait',
      operatingResolution: '2048x2048',
      outputMask: 'true',
      videoDurationSeconds: '8',
    }),
  )
  assert.equal(video.videoAssetId, VIDEO)
  assert.equal(video.model, 'Portrait')
  assert.equal(video.operating_resolution, '2048x2048')
  assert.equal(video.output_mask, true)
  assert.equal(video.video_output_type, 'X264 (.mp4)')
  assert.equal(video.video_quality, 'high')
  assert.equal(video.video_write_mode, 'balanced')
  assert.equal(video.output_format, undefined)
  assert.equal(video.mask_only, undefined)
})

test('birefnet v2 rejects values outside the Fal limits', () => {
  assert.throws(() => BirefnetV2GenerationInputSchema.parse({}))
  assert.throws(() => parse({ imageAssetId: 'not-a-uuid' }))
  assert.throws(() => parse({ videoAssetId: VIDEO }))
  assert.throws(() => parse({ mode: 'video' }))
  assert.throws(() => parse({ model: 'Heavy' }))
  assert.throws(() => parse({ operatingResolution: '512x512' }))
  assert.throws(() => parse({ operatingResolution: '2304x2304' }))
  assert.equal(
    parse({ model: 'General Use (Dynamic)', operatingResolution: '2304x2304' }).operatingResolution,
    '2304x2304',
  )
  assert.throws(() => parse({ outputFormat: 'jpeg' }))
  assert.throws(() =>
    BirefnetV2GenerationInputSchema.parse({
      videoAssetId: VIDEO,
      maskOnly: true,
      videoDurationSeconds: 8,
    }),
  )
  assert.throws(() =>
    BirefnetV2GenerationInputSchema.parse({
      videoAssetId: VIDEO,
      videoOutputType: 'mp4',
      videoDurationSeconds: 8,
    }),
  )
  assert.throws(() =>
    parse({
      model: 'General Use (Dynamic)',
      sourceImageWidth: 255,
      sourceImageHeight: 1024,
    }),
  )
  assert.equal(
    parse({
      model: 'General Use (Dynamic)',
      sourceImageWidth: '256',
      sourceImageHeight: 2304,
    }).sourceImageWidth,
    256,
  )
  assert.throws(() =>
    parse({
      model: 'General Use (Dynamic)',
      sourceImageWidth: 2305,
      sourceImageHeight: 1024,
    }),
  )
  assert.equal(
    BirefnetV2GenerationInputSchema.parse({
      videoAssetId: VIDEO,
      videoOutputType: '',
      videoQuality: '',
      videoWriteMode: '',
      videoDurationSeconds: 8,
    }).videoOutputType,
    'X264 (.mp4)',
  )
  assert.throws(() =>
    BirefnetV2GenerationInputSchema.parse({
      videoAssetId: VIDEO,
      videoQuality: 'ultra',
      videoDurationSeconds: 8,
    }),
  )
  assert.throws(() =>
    BirefnetV2GenerationInputSchema.parse({
      videoAssetId: VIDEO,
      model: 'General Use (Dynamic)',
      sourceImageWidth: 128,
      sourceImageHeight: 128,
      videoDurationSeconds: 8,
    }),
  )
  const imageKeys = BIREFNET_V2_FEATURE.getParamDefinitions?.({
    input: { imageAssetId: IMAGE },
    hasReferenceImages: false,
  }).map((param) => param.key)
  assert.equal(imageKeys?.includes('outputFormat'), true)
  assert.equal(imageKeys?.includes('videoQuality'), false)
  const videoKeys = BIREFNET_V2_FEATURE.getParamDefinitions?.({
    input: { videoAssetId: VIDEO },
    hasReferenceImages: false,
  }).map((param) => param.key)
  assert.equal(videoKeys?.includes('videoQuality'), true)
  assert.equal(videoKeys?.includes('maskOnly'), false)
  const lightResolutions = BIREFNET_V2_FEATURE.getParamDefinitions?.({
    input: { imageAssetId: IMAGE, model: 'General Use (Light)' },
    hasReferenceImages: false,
  }).find((param) => param.key === 'operatingResolution')
  assert.equal(lightResolutions?.type === 'select' && lightResolutions.options.includes('2304x2304'), false)
})

test('birefnet v2 quotes the conservative compute estimate', () => {
  assert.equal(birefnetV2CostUsd({ mode: 'image' }), 0.01)
  assert.equal(birefnetV2CostUsd({ mode: 'video' }), 0.01)
  assert.equal(birefnetV2CostUsd({ mode: 'video', videoDurationSeconds: 8 }), 0.08)
  assert.equal(birefnetV2CostUsd({ mode: 'video', videoDurationSeconds: 8.1 }), 0.09)
  assert.equal(BIREFNET_V2_FEATURE.costInCredits(parse()), creditsFromUsd(0.01))
  assert.equal(
    BIREFNET_V2_FEATURE.costInDollars({
      videoAssetId: VIDEO,
      videoDurationSeconds: '8',
    } as never),
    0.08,
  )
  assert.equal(
    BIREFNET_V2_FEATURE.costInDollars({
      imageAssetId: IMAGE,
      videoDurationSeconds: 'nope',
    } as never),
    0.01,
  )
})
