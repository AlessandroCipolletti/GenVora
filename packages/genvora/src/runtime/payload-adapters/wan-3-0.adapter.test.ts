import assert from 'node:assert/strict'
import test from 'node:test'
import {
  WAN_30_FAL_MODEL_IMAGE_TO_VIDEO,
  WAN_30_FAL_MODEL_REFERENCE_TO_VIDEO,
  WAN_30_FEATURE,
} from '../../registry/features/wan-3-0.js'
import type { GenerationFeatureConfig } from '../../registry/types.js'
import { Wan30ProviderPayloadAdapter } from './wan-3-0.adapter.js'

test('Wan adapter renames reference and frame urls and strips unused Fal fields', () => {
  const adapter = new Wan30ProviderPayloadAdapter()
  const reference = adapter.adapt({
    feature: WAN_30_FEATURE as GenerationFeatureConfig,
    modelId: WAN_30_FAL_MODEL_REFERENCE_TO_VIDEO,
    input: {},
    payload: {
      prompt: 'Match',
      duration: '8',
      enableAdvancedReasoning: true,
      image_urls: ['https://cdn.example/image.png'],
      video_urls: ['https://cdn.example/clip.mp4'],
      audio_urls: ['https://cdn.example/voice.mp3'],
      referenceImageAssetIds: ['asset-image'],
      file_url: 'https://cdn.example/doc.pdf',
      web_url: 'https://example.com',
    },
  })
  assert.deepEqual(reference.payload.reference_image_urls, ['https://cdn.example/image.png'])
  assert.deepEqual(reference.payload.reference_video_urls, ['https://cdn.example/clip.mp4'])
  assert.deepEqual(reference.payload.reference_audio_urls, ['https://cdn.example/voice.mp3'])
  assert.equal(reference.payload.duration, 8)
  assert.equal(reference.payload.audio, true)
  assert.equal(reference.payload.enable_thinking, true)
  assert.equal(reference.payload.file_url, undefined)
  assert.equal(reference.payload.web_url, undefined)
  assert.equal(reference.payload.referenceImageAssetIds, undefined)
  assert.equal(reference.payload.enableAdvancedReasoning, undefined)

  const image = adapter.adapt({
    feature: WAN_30_FEATURE as GenerationFeatureConfig,
    modelId: WAN_30_FAL_MODEL_IMAGE_TO_VIDEO,
    input: {},
    payload: {
      prompt: 'Animate',
      duration: 10,
      first_frame_url: 'https://cdn.example/start.png',
      last_frame_url: 'https://cdn.example/end.png',
    },
  })
  assert.equal(image.payload.start_image_url, 'https://cdn.example/start.png')
  assert.equal(image.payload.end_image_url, 'https://cdn.example/end.png')
  assert.equal(image.payload.first_frame_url, undefined)
})
