import assert from 'node:assert/strict'
import test from 'node:test'
import {
  HAPPY_WAN_EXTEND_FAL_MODEL_ID,
  HAPPY_WAN_EXTEND_FEATURE,
} from '../../registry/features/happy-wan-extend.js'
import type { GenerationFeatureConfig } from '../../registry/types.js'
import { HappyWanExtendProviderPayloadAdapter } from './happy-wan-extend.adapter.js'

const adapter = new HappyWanExtendProviderPayloadAdapter()
const feature = HAPPY_WAN_EXTEND_FEATURE as GenerationFeatureConfig

test('extend-video keeps the source url and renames extra videos', () => {
  const result = adapter.adapt({
    feature,
    modelId: HAPPY_WAN_EXTEND_FAL_MODEL_ID,
    input: {},
    payload: {
      prompt: 'Extend Video 1 indoors, matching @Video2',
      duration: 'auto',
      resolution: '4k',
      audio: false,
      video_url: 'https://cdn.example/source.mp4',
      video_urls: ['https://cdn.example/ref.mp4'],
      image_urls: ['https://cdn.example/image.png'],
      audio_urls: ['https://cdn.example/voice.mp3'],
      videoAssetId: 'asset-video',
      videoDurationSeconds: 10,
      referenceVideoAssetIds: ['asset-ref'],
      referenceVideoTotalDurationSeconds: 4,
    },
  })

  assert.equal(result.payload.video_url, 'https://cdn.example/source.mp4')
  assert.deepEqual(result.payload.reference_video_urls, ['https://cdn.example/ref.mp4'])
  assert.equal(result.payload.duration, null)
  assert.equal(result.payload.resolution, '1080p')
  assert.equal(result.payload.audio, false)
  assert.equal(result.payload.video_urls, undefined)
  assert.equal(result.payload.image_urls, undefined)
  assert.equal(result.payload.audio_urls, undefined)
  assert.equal(result.payload.videoAssetId, undefined)
  assert.equal(result.payload.videoDurationSeconds, undefined)
  assert.equal(result.payload.referenceVideoAssetIds, undefined)
  assert.equal(result.payload.referenceVideoTotalDurationSeconds, undefined)
})

test('extend-video sends a chosen duration', () => {
  const result = adapter.adapt({
    feature,
    modelId: HAPPY_WAN_EXTEND_FAL_MODEL_ID,
    input: {},
    payload: {
      prompt: 'Keep going',
      duration: '8',
      resolution: '720p',
      video_url: 'https://cdn.example/source.mp4',
    },
  })
  assert.equal(result.payload.duration, 8)
  assert.equal(result.payload.resolution, '720p')
  assert.equal(result.payload.audio, true)
  assert.equal(result.payload.reference_video_urls, undefined)
})
