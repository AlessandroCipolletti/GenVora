import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MUSE_VIDEO_2_FAL_IMAGE_TO_VIDEO,
  MUSE_VIDEO_2_FAL_REFERENCE_TO_VIDEO,
  MUSE_VIDEO_2_FAL_TEXT_TO_VIDEO,
  MUSE_VIDEO_2_FAL_VIDEO_TO_VIDEO,
  MUSE_VIDEO_2_FEATURE,
} from '../../registry/features/muse-video-2.js'
import type { GenerationFeatureConfig } from '../../registry/types.js'
import { MuseVideo2ProviderPayloadAdapter } from './muse-video-2.adapter.js'

const adapter = new MuseVideo2ProviderPayloadAdapter()
const feature = MUSE_VIDEO_2_FEATURE as GenerationFeatureConfig

test('Muse adapter maps reference media and drops internal fields', () => {
  const reference = adapter.adapt({
    feature,
    modelId: MUSE_VIDEO_2_FAL_REFERENCE_TO_VIDEO,
    input: {},
    payload: {
      prompt: 'The man from @Image1 speaks',
      duration: '8',
      aspect_ratio: '9:16',
      image_urls: ['https://cdn.example/image.png'],
      audio_urls: ['https://cdn.example/voice.mp3'],
      video_urls: ['https://cdn.example/clip.mp4'],
      referenceImageAssetIds: ['asset-image'],
      referenceVideoTotalDurationSeconds: 12,
    },
  })
  assert.deepEqual(reference.payload.reference_image_urls, ['https://cdn.example/image.png'])
  assert.deepEqual(reference.payload.reference_audio_urls, ['https://cdn.example/voice.mp3'])
  assert.equal(reference.payload.video_urls, undefined)
  assert.equal(reference.payload.image_urls, undefined)
  assert.equal(reference.payload.duration, 8)
  assert.equal(reference.payload.resolution, '720p')
  assert.equal(reference.payload.referenceVideoTotalDurationSeconds, undefined)
})

test('Muse video-to-video keeps video urls and optional references', () => {
  const edit = adapter.adapt({
    feature,
    modelId: MUSE_VIDEO_2_FAL_VIDEO_TO_VIDEO,
    input: {},
    payload: {
      prompt: 'Turn @Video1 into night',
      duration: 6,
      aspect_ratio: 'auto',
      video_urls: ['https://cdn.example/clip.mp4'],
      image_urls: ['https://cdn.example/image.png'],
      first_frame_url: 'https://cdn.example/frame.png',
    },
  })
  assert.deepEqual(edit.payload.video_urls, ['https://cdn.example/clip.mp4'])
  assert.deepEqual(edit.payload.reference_image_urls, ['https://cdn.example/image.png'])
  assert.equal(edit.payload.aspect_ratio, undefined)
  assert.equal(edit.payload.first_frame_url, undefined)
  assert.equal(edit.payload.image_url, undefined)
})

test('Muse image-to-video keeps the start frame on image_url', () => {
  const image = adapter.adapt({
    feature,
    modelId: MUSE_VIDEO_2_FAL_IMAGE_TO_VIDEO,
    input: {},
    payload: {
      prompt: 'She turns and smiles',
      duration: 5,
      aspect_ratio: 'auto',
      image_url: 'https://cdn.example/start.png',
      first_frame_url: 'https://cdn.example/start.png',
      image_urls: ['https://cdn.example/other.png'],
    },
  })
  assert.equal(image.payload.image_url, 'https://cdn.example/start.png')
  assert.equal(image.payload.first_frame_url, undefined)
  assert.equal(image.payload.image_urls, undefined)
  assert.equal(image.payload.aspect_ratio, undefined)
})

test('Muse text-to-video replaces auto aspect ratio with 16:9', () => {
  const text = adapter.adapt({
    feature,
    modelId: MUSE_VIDEO_2_FAL_TEXT_TO_VIDEO,
    input: {},
    payload: {
      prompt: 'A diner at night',
      duration: '5',
      aspect_ratio: 'auto',
      image_url: 'https://cdn.example/unused.png',
    },
  })
  assert.equal(text.payload.aspect_ratio, '16:9')
  assert.equal(text.payload.image_url, undefined)
})
