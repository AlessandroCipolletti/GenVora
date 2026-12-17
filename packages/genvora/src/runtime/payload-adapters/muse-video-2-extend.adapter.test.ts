import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MUSE_VIDEO_2_EXTEND_FAL_MODEL_ID,
  MUSE_VIDEO_2_EXTEND_FEATURE,
} from '../../registry/features/muse-video-2-extend.js'
import type { GenerationFeatureConfig } from '../../registry/types.js'
import { MuseVideo2ExtendProviderPayloadAdapter } from './muse-video-2-extend.adapter.js'

const adapter = new MuseVideo2ExtendProviderPayloadAdapter()
const feature = MUSE_VIDEO_2_EXTEND_FEATURE as GenerationFeatureConfig

test('continue-video renames references and drops internal fields', () => {
  const result = adapter.adapt({
    feature,
    modelId: MUSE_VIDEO_2_EXTEND_FAL_MODEL_ID,
    input: {},
    payload: {
      prompt: 'She keeps walking, matching @Image1 and @Audio1',
      duration: '8',
      aspect_ratio: 'auto',
      resolution: '1080p',
      video_url: 'https://cdn.example/source.mp4',
      video_urls: ['https://cdn.example/source.mp4'],
      image_urls: ['https://cdn.example/image.png'],
      audio_urls: ['https://cdn.example/voice.mp3'],
      videoAssetId: 'asset-video',
      videoDurationSeconds: 12,
      referenceImageAssetIds: ['asset-image'],
      referenceAudioAssetIds: ['asset-audio'],
    },
  })

  assert.equal(result.payload.video_url, 'https://cdn.example/source.mp4')
  assert.deepEqual(result.payload.reference_image_urls, ['https://cdn.example/image.png'])
  assert.deepEqual(result.payload.reference_audio_urls, ['https://cdn.example/voice.mp3'])
  assert.equal(result.payload.duration, 8)
  assert.equal(result.payload.resolution, '720p')
  assert.equal(result.payload.aspect_ratio, undefined)
  assert.equal(result.payload.video_urls, undefined)
  assert.equal(result.payload.image_urls, undefined)
  assert.equal(result.payload.audio_urls, undefined)
  assert.equal(result.payload.videoAssetId, undefined)
  assert.equal(result.payload.videoDurationSeconds, undefined)
  assert.equal(result.payload.referenceImageAssetIds, undefined)
})

test('continue-video sends a chosen aspect ratio', () => {
  const result = adapter.adapt({
    feature,
    modelId: MUSE_VIDEO_2_EXTEND_FAL_MODEL_ID,
    input: {},
    payload: {
      prompt: 'Keep going',
      duration: 5,
      aspect_ratio: '16:9',
      video_url: 'https://cdn.example/source.mp4',
    },
  })
  assert.equal(result.payload.aspect_ratio, '16:9')
})
