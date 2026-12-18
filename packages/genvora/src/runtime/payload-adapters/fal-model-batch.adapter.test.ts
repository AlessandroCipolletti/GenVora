import assert from 'node:assert/strict'
import test from 'node:test'
import { MINIMAX_H3_FEATURE } from '../../registry/features/minimax-h3.js'
import { REVE_21_FEATURE } from '../../registry/features/reve-2-1.js'
import { SEEDANCE_15_FEATURE } from '../../registry/features/seedance-1-5.js'
import type { GenerationFeatureConfig } from '../../registry/types.js'
import { MinimaxH3MaxProviderPayloadAdapter } from './minimax-h3-max.adapter.js'
import { Reve21ProviderPayloadAdapter } from './reve-2-1.adapter.js'
import { Seedance15ProviderPayloadAdapter } from './seedance-1-5.adapter.js'

test('MiniMax adapter renames reference urls and allows an end frame alone', () => {
  const adapter = new MinimaxH3MaxProviderPayloadAdapter()
  const reference = adapter.adapt({
    feature: MINIMAX_H3_FEATURE as GenerationFeatureConfig,
    modelId: 'minimax/h3/reference-to-video',
    input: {},
    payload: {
      prompt: 'Match',
      image_urls: ['https://cdn.example/a.png'],
      video_urls: ['https://cdn.example/clip.mp4'],
      audio_urls: ['https://cdn.example/voice.mp3'],
      referenceImageAssetIds: ['asset'],
    },
  })
  assert.deepEqual(reference.payload.reference_image_urls, ['https://cdn.example/a.png'])
  assert.deepEqual(reference.payload.reference_video_urls, ['https://cdn.example/clip.mp4'])
  assert.equal(reference.payload.image_urls, undefined)

  const endOnly = adapter.adapt({
    feature: MINIMAX_H3_FEATURE as GenerationFeatureConfig,
    modelId: 'minimax/h3/image-to-video',
    input: {},
    payload: {
      prompt: 'Hold',
      last_frame_url: 'https://cdn.example/end.png',
      aspect_ratio: '9:16',
    },
  })
  assert.equal(endOnly.payload.image_url, undefined)
  assert.equal(endOnly.payload.end_image_url, 'https://cdn.example/end.png')
  assert.equal(endOnly.payload.aspect_ratio, undefined)
  assert.equal(
    adapter.canHandle({
      feature: { featureId: 'h3-max-recast' } as GenerationFeatureConfig,
      modelId: 'minimax/h3-max/recast',
      input: {},
      payload: {},
    }),
    false,
  )
})

test('Reve adapter uses image_url for edit and image_urls for remix', () => {
  const adapter = new Reve21ProviderPayloadAdapter()
  const edit = adapter.adapt({
    feature: REVE_21_FEATURE as GenerationFeatureConfig,
    modelId: 'reve/2.1/edit',
    input: {},
    payload: {
      prompt: 'Edit',
      image_urls: ['https://cdn.example/one.png', 'https://cdn.example/two.png'],
    },
  })
  assert.equal(edit.payload.image_url, 'https://cdn.example/one.png')
  assert.equal(edit.payload.image_urls, undefined)

  const remix = adapter.adapt({
    feature: REVE_21_FEATURE as GenerationFeatureConfig,
    modelId: 'reve/2.1/remix',
    input: {},
    payload: {
      prompt: 'Remix',
      image_urls: ['https://cdn.example/one.png', 'https://cdn.example/two.png'],
    },
  })
  assert.deepEqual(remix.payload.image_urls, ['https://cdn.example/one.png', 'https://cdn.example/two.png'])
})

test('Seedance 1.5 adapter maps the end frame to end_image_url', () => {
  const adapter = new Seedance15ProviderPayloadAdapter()
  const image = adapter.adapt({
    feature: SEEDANCE_15_FEATURE as GenerationFeatureConfig,
    modelId: 'fal-ai/bytedance/seedance/v1.5/pro/image-to-video',
    input: {},
    payload: {
      prompt: 'Move',
      image_url: 'https://cdn.example/start.png',
      last_frame_url: 'https://cdn.example/end.png',
    },
  })
  assert.equal(image.payload.image_url, 'https://cdn.example/start.png')
  assert.equal(image.payload.end_image_url, 'https://cdn.example/end.png')
  assert.equal(image.payload.last_frame_url, undefined)
})
