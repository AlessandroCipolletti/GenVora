import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import type { GenerationFeatureConfig } from '../../registry/types.js'
import { Flux2ProProviderPayloadAdapter } from './flux-2-pro.adapter.js'
import { FluxSchnellProviderPayloadAdapter } from './flux-schnell.adapter.js'
import { GptImage25FlareProviderPayloadAdapter } from './gpt-image-2-5-flare.adapter.js'
import { GptImage26ProviderPayloadAdapter } from './gpt-image-2-6.adapter.js'
import { Flux31VideoProviderPayloadAdapter } from './flux-3-1-video.adapter.js'
import { Flux3MaxProviderPayloadAdapter } from './flux-3-max.adapter.js'
import { Flux31ImageProviderPayloadAdapter } from './flux-3-1-image.adapter.js'
import { GeminiOmniFlashProviderPayloadAdapter } from './gemini-omni-flash.adapter.js'
import { GrokImagineVideo15ProviderPayloadAdapter } from './grok-imagine-video-1-5.adapter.js'
import { GrokVideoProviderPayloadAdapter } from './grok-video.adapter.js'
import { HappyHorseProviderPayloadAdapter } from './happy-horse.adapter.js'
import { IdeogramV3ProviderPayloadAdapter } from './ideogram-v3.adapter.js'
import { Ideogram46ProviderPayloadAdapter } from './ideogram-4-6.adapter.js'
import { Kling26ProviderPayloadAdapter } from './kling-2-6.adapter.js'
import { Kling30ProviderPayloadAdapter } from './kling-3-0.adapter.js'
import { Kling3ProTurboProviderPayloadAdapter } from './kling-3-pro-turbo.adapter.js'
import { Kling40ProviderPayloadAdapter } from './kling-4-0.adapter.js'
import { Kling45ProviderPayloadAdapter } from './kling-4-5.adapter.js'
import { PixverseV7ProviderPayloadAdapter } from './pixverse-v7.adapter.js'
import { PixverseVibeMvProviderPayloadAdapter } from './pixverse-vibemv.adapter.js'
import { Ltx25AudioToVideoProviderPayloadAdapter } from './ltx-2-5-audio-to-video.adapter.js'
import { MireloSfx20ProviderPayloadAdapter } from './mirelo-sfx-2-0.adapter.js'
import { BirefnetV2ProviderPayloadAdapter } from './birefnet-v2.adapter.js'
import { ElevenLabsMusic25ProviderPayloadAdapter } from './elevenlabs-music-2-5.adapter.js'
import { HappyWanPrimeProviderPayloadAdapter } from './happy-wan-prime.adapter.js'
import { HappyWanProviderPayloadAdapter } from './happy-wan.adapter.js'
import { Kling40VideoEditProviderPayloadAdapter } from './kling-4-0-video-edit.adapter.js'
import { KlingO3VideoEditProviderPayloadAdapter } from './kling-o3-video-edit.adapter.js'
import { MuseImage2ProviderPayloadAdapter } from './muse-image-2.adapter.js'
import { NanoBanana21ProviderPayloadAdapter } from './nano-banana-2-1.adapter.js'
import { RecastProviderPayloadAdapter } from './recast.adapter.js'
import { PassthroughProviderPayloadAdapter } from './passthrough.adapter.js'
import { QwenImage2ProviderPayloadAdapter } from './qwen-image-2.adapter.js'
import { RecraftV41ProProviderPayloadAdapter } from './recraft-v41-pro.adapter.js'
import { Seedance20ProviderPayloadAdapter } from './seedance-2-0.adapter.js'
import { Seedance25ProviderPayloadAdapter } from './seedance-2-5.adapter.js'
import { Seedance26ProviderPayloadAdapter } from './seedance-2-6.adapter.js'
import { Seedream45ProviderPayloadAdapter } from './seedream-4-5.adapter.js'
import { Seedream5LiteProviderPayloadAdapter } from './seedream-5-lite.adapter.js'
import { Seedream5ProProviderPayloadAdapter } from './seedream-5-pro.adapter.js'
import { Sora2ProviderPayloadAdapter } from './sora-2.adapter.js'
import type { ProviderPayloadAdaptContext } from './types.js'

function feature(featureId: string): GenerationFeatureConfig {
  return { featureId } as GenerationFeatureConfig
}

function context(
  featureId: string,
  modelId: string,
  payload: Record<string, unknown>,
  input: Record<string, unknown> = {},
): ProviderPayloadAdaptContext {
  return { feature: feature(featureId), modelId, input, payload }
}

test('every payload adapter file is imported by a test', () => {
  const dir = path.dirname(fileURLToPath(import.meta.url))
  const adapters = readdirSync(dir).filter((name) => name.endsWith('.adapter.js'))
  const sources = readdirSync(dir)
    .filter((name) => name.endsWith('.test.js'))
    .map((name) => readFileSync(path.join(dir, name), 'utf8'))
    .join('\n')
  assert.ok(adapters.length > 0)
  for (const adapter of adapters) {
    assert.equal(sources.includes(`./${adapter}`), true, adapter)
  }
})

test('flux-2-pro adapter maps aspect ratio onto image_size', () => {
  const adapter = new Flux2ProProviderPayloadAdapter()
  const result = adapter.adapt(
    context('flux-2-pro', 'fal-ai/flux-2-pro', {
      prompt: 'Still',
      aspectRatio: '1:1',
      referenceImageAssetIds: ['asset'],
    }, { aspectRatio: '1:1' }),
  )
  assert.equal(result.payload.aspectRatio, undefined)
  assert.equal(result.payload.referenceImageAssetIds, undefined)
  assert.ok(result.payload.image_size)
  assert.equal(adapter.canHandle(context('other', 'fal-ai/other', {})), false)
})

test('gemini omni flash adapter renames frames and reference videos', () => {
  const adapter = new GeminiOmniFlashProviderPayloadAdapter()
  const result = adapter.adapt(
    context('gemini-omni-flash', 'fal-ai/google/gemini-omni-flash/v1.1/image-to-video', {
      prompt: 'Move',
      first_frame_url: 'https://cdn.example/start.png',
      last_frame_url: 'https://cdn.example/end.png',
      video_urls: ['https://cdn.example/ref.mp4'],
      firstFrameAssetId: 'start',
    }),
  )
  assert.equal(result.payload.image_url, 'https://cdn.example/start.png')
  assert.equal(result.payload.end_image_url, 'https://cdn.example/end.png')
  assert.deepEqual(result.payload.reference_video_urls, ['https://cdn.example/ref.mp4'])
  assert.equal(result.payload.first_frame_url, undefined)
  assert.equal(adapter.canHandle(context('other', 'fal-ai/other', {})), false)
})

test('grok imagine video 1.5 adapter keeps a single image url', () => {
  const adapter = new GrokImagineVideo15ProviderPayloadAdapter()
  const result = adapter.adapt(
    context('grok-imagine-video-1-5', 'xai/grok-imagine-video/v1.5/image-to-video', {
      prompt: 'Move',
      first_frame_url: 'https://cdn.example/start.png',
      image_urls: ['https://cdn.example/extra.png'],
    }),
  )
  assert.equal(result.payload.image_url, 'https://cdn.example/start.png')
  assert.equal(result.payload.first_frame_url, undefined)
  assert.equal(result.payload.image_urls, undefined)
})

test('grok video adapter maps the first reference url', () => {
  const adapter = new GrokVideoProviderPayloadAdapter()
  const result = adapter.adapt(
    context('grok-video', 'xai/grok-imagine-video/image-to-video', {
      prompt: 'Move',
      image_urls: ['https://cdn.example/one.png', 'https://cdn.example/two.png'],
      referenceImageAssetIds: ['asset'],
    }),
  )
  assert.equal(result.payload.image_url, 'https://cdn.example/one.png')
  assert.equal(result.payload.image_urls, undefined)
})

test('happy horse image-to-video drops aspect ratio and clamps duration', () => {
  const adapter = new HappyHorseProviderPayloadAdapter()
  const result = adapter.adapt(
    context('happy-horse', 'alibaba/happy-horse/image-to-video', {
      prompt: 'Move',
      duration: '20s',
      aspect_ratio: '9:16',
      first_frame_url: 'https://cdn.example/start.png',
    }),
  )
  assert.equal(result.payload.duration, 15)
  assert.equal(result.payload.image_url, 'https://cdn.example/start.png')
  assert.equal(result.payload.aspect_ratio, undefined)
  assert.equal(adapter.canHandle(context('other', 'alibaba/happy-horse/image-to-video', {})), false)
})

test('ideogram v3 adapter sends one image and a rendering speed', () => {
  const adapter = new IdeogramV3ProviderPayloadAdapter()
  const result = adapter.adapt(
    context('ideogram-v3', 'fal-ai/ideogram/v3', { prompt: 'Poster', aspectRatio: '1:1' }, {
      aspectRatio: '1:1',
      renderingSpeed: 'QUALITY',
    }),
  )
  assert.equal(result.payload.num_images, 1)
  assert.equal(result.payload.rendering_speed, 'QUALITY')
  assert.equal(result.payload.aspectRatio, undefined)
  assert.ok(result.payload.image_size)
})

test('ideogram 4.6 adapter keeps edit urls and drops host ids', () => {
  const adapter = new Ideogram46ProviderPayloadAdapter()
  const text = adapter.adapt(
    context('ideogram-4-6', 'ideogram/v4.6', {
      prompt: 'A bicycle',
      image_url: 'https://cdn.example/host.png',
      image_urls: ['https://cdn.example/one.png'],
      mask_url: 'https://cdn.example/mask.png',
      imageAssetId: 'asset',
      width: 1024,
      height: 1024,
      enable_prompt_expansion: true,
      quality: 'high',
      seed: 7,
      background: 'opaque',
      sync_mode: true,
      enable_safety_checker: false,
    }),
  )
  assert.equal(text.payload.prompt, 'A bicycle')
  assert.equal(text.payload.image_url, undefined)
  assert.equal(text.payload.image_urls, undefined)
  assert.equal(text.payload.mask_url, undefined)
  assert.equal(text.payload.imageAssetId, undefined)
  assert.equal(text.payload.width, undefined)
  assert.equal(text.payload.quality, 'high')
  assert.equal(text.payload.seed, 7)
  assert.equal(text.payload.background, 'opaque')
  assert.equal(text.payload.sync_mode, undefined)
  assert.equal(text.payload.enable_safety_checker, true)
  assert.equal(text.meta?.mode, 'text-to-image')

  const edit = adapter.adapt(
    context('ideogram-4-6', 'ideogram/v4.6/edit', {
      prompt: 'Edit',
      image_url: 'https://cdn.example/source.png',
      image_urls: [
        'https://cdn.example/one.png',
        'https://cdn.example/two.png',
        'https://cdn.example/three.png',
        'https://cdn.example/four.png',
        'https://cdn.example/five.png',
      ],
      mask_url: 'https://cdn.example/mask.png',
      maskAssetId: 'mask',
      sourceImageWidth: 1024,
      quality: 'high',
      background: 'transparent',
      seed: 42,
      sync_mode: true,
      enable_safety_checker: false,
    }),
  )
  assert.equal(edit.payload.image_url, 'https://cdn.example/source.png')
  assert.deepEqual(edit.payload.reference_image_urls, [
    'https://cdn.example/one.png',
    'https://cdn.example/two.png',
    'https://cdn.example/three.png',
  ])
  assert.equal(edit.payload.mask_url, 'https://cdn.example/mask.png')
  assert.equal(edit.payload.image_urls, undefined)
  assert.equal(edit.payload.maskAssetId, undefined)
  assert.equal(edit.payload.sourceImageWidth, undefined)
  assert.equal(edit.payload.quality, 'high')
  assert.equal(edit.payload.background, 'transparent')
  assert.equal(edit.payload.seed, 42)
  assert.equal(edit.payload.sync_mode, undefined)
  assert.equal(edit.payload.enable_safety_checker, true)
  assert.equal(edit.meta?.mode, 'edit')

  const layerize = adapter.adapt(
    context('ideogram-4-6', 'ideogram/v4.6/layerize', {
      image_url: 'https://cdn.example/source.png',
      prompt: 'separate the mug',
      resolution: '2K',
      editable_text: true,
      image_size: 'auto',
      quality: 'medium',
    }),
  )
  assert.equal(layerize.payload.image_url, 'https://cdn.example/source.png')
  assert.equal(layerize.payload.prompt, 'separate the mug')
  assert.equal(layerize.payload.resolution, '2K')
  assert.equal(layerize.payload.editable_text, true)
  assert.equal(layerize.payload.image_size, undefined)
  assert.equal(layerize.payload.quality, undefined)
  assert.equal(layerize.payload.enable_safety_checker, true)
  const emptyLayerize = adapter.adapt(
    context('ideogram-4-6', 'ideogram/v4.6/layerize', {
      image_url: 'https://cdn.example/source.png',
      prompt: '   ',
      resolution: 'auto',
    }),
  )
  assert.equal(emptyLayerize.payload.prompt, undefined)
  assert.equal(adapter.canHandle(context('ideogram-v3', 'fal-ai/ideogram/v3', {})), false)
})

test('kling 2.6 adapter maps the start frame', () => {
  const adapter = new Kling26ProviderPayloadAdapter()
  const result = adapter.adapt(
    context('kling-2-6', 'fal-ai/kling-video/v2.6/pro/image-to-video', {
      prompt: 'Move',
      image_url: 'https://cdn.example/start.png',
      last_frame_url: 'https://cdn.example/end.png',
    }),
  )
  assert.equal(result.payload.start_image_url, 'https://cdn.example/start.png')
  assert.equal(result.payload.end_image_url, 'https://cdn.example/end.png')
  assert.equal(result.payload.image_url, undefined)
})

test('kling 3.0 adapter maps the first image url to the start frame', () => {
  const adapter = new Kling30ProviderPayloadAdapter()
  const result = adapter.adapt(
    context('kling-3-0', 'fal-ai/kling-video/v3/pro/image-to-video', {
      prompt: 'Move',
      image_urls: ['https://cdn.example/start.png'],
    }),
  )
  assert.equal(result.payload.start_image_url, 'https://cdn.example/start.png')
  assert.equal(result.payload.image_urls, undefined)
})

test('kling 3 turbo adapter keeps image_url and drops aspect ratio', () => {
  const adapter = new Kling3ProTurboProviderPayloadAdapter()
  const result = adapter.adapt(
    context('kling-3-turbo', 'fal-ai/kling-video/v3/turbo/image-to-video', {
      prompt: 'Move',
      first_frame_url: 'https://cdn.example/start.png',
      aspect_ratio: '9:16',
    }),
  )
  assert.equal(result.payload.image_url, 'https://cdn.example/start.png')
  assert.equal(result.payload.aspect_ratio, undefined)
  assert.equal(result.meta?.keptImageUrl, true)
})

test('kling 4.0 adapter leaves a text payload on text-to-video', () => {
  const adapter = new Kling40ProviderPayloadAdapter()
  const result = adapter.adapt(
    context('kling-4-0', 'fal-ai/kling/v4/text-to-video', { prompt: 'Move' }),
  )
  assert.equal(result.payload.prompt, 'Move')
  assert.equal(result.meta?.mode, 'text-to-video')
  assert.equal(result.payload.start_image_url, undefined)
})

test('kling 4.5 adapter maps frames and keeps a draft id only', () => {
  const adapter = new Kling45ProviderPayloadAdapter()
  const image = adapter.adapt(
    context('kling-4-5', 'kling/v4.5-preview/image-to-video', {
      prompt: '  ',
      first_frame_url: 'https://cdn.example/start.png',
      last_frame_url: 'https://cdn.example/end.png',
      aspect_ratio: '9:16',
      duration: 10,
      resolution: '1080p',
    }),
  )
  assert.equal(image.payload.start_image_url, 'https://cdn.example/start.png')
  assert.equal(image.payload.end_image_url, 'https://cdn.example/end.png')
  assert.equal(image.payload.aspect_ratio, undefined)
  assert.equal(image.payload.prompt, undefined)
  assert.equal(image.payload.duration, 10)

  const draft = adapter.adapt(
    context('kling-4-5-draft', 'kling/v4.5-preview/draft-to-video', {
      draft_id: 'draft-1',
      duration: 5,
    }),
  )
  assert.deepEqual(draft.payload, { draft_id: 'draft-1' })
  assert.equal(adapter.canHandle(context('kling-4-0', 'kling/v4/text-to-video', {})), false)
})

test('pixverse v7 adapter names references and keeps the start image', () => {
  const adapter = new PixverseV7ProviderPayloadAdapter()
  const reference = adapter.adapt(
    context('pixverse-v7', 'pixverse/v7/reference-to-video', {
      prompt: 'Use @image_1',
      image_urls: ['https://cdn.example/a.png'],
      video_urls: ['https://cdn.example/b.mp4'],
      audio_urls: ['https://cdn.example/c.wav'],
      referenceVideoTotalDurationSeconds: 5.3,
      aspect_ratio: 'auto',
    }),
  )
  assert.deepEqual(reference.payload.image_references, [
    { image_url: 'https://cdn.example/a.png', ref_name: 'image_1' },
  ])
  assert.deepEqual(reference.payload.video_references, [
    { video_url: 'https://cdn.example/b.mp4', ref_name: 'video_1' },
  ])
  assert.equal(reference.payload.referenceVideoTotalDurationSeconds, undefined)
  assert.equal(reference.payload.aspect_ratio, 'auto')

  const image = adapter.adapt(
    context('pixverse-v7', 'pixverse/v7/image-to-video', {
      first_frame_url: 'https://cdn.example/start.png',
      aspect_ratio: '9:16',
      prompt: '  ',
    }),
  )
  assert.equal(image.payload.image_url, 'https://cdn.example/start.png')
  assert.equal(image.payload.aspect_ratio, undefined)
  assert.equal(image.payload.prompt, undefined)
})

test('pixverse vibemv adapter keeps audio and custom style urls', () => {
  const adapter = new PixverseVibeMvProviderPayloadAdapter()
  const custom = adapter.adapt(
    context('pixverse-vibemv', 'pixverse/music-video/vibemv', {
      audio_url: 'https://cdn.example/song.wav',
      image_url: 'https://cdn.example/hero.png',
      style_image_url: 'https://cdn.example/style.png',
      style: 'Custom',
      audioAssetId: 'audio',
      styleImageAssetId: 'style',
      audioDurationSeconds: 12,
      lip_sync_switch: true,
    }),
  )
  assert.equal(custom.payload.audio_url, 'https://cdn.example/song.wav')
  assert.equal(custom.payload.image_url, 'https://cdn.example/hero.png')
  assert.equal(custom.payload.style_image_url, 'https://cdn.example/style.png')
  assert.equal(custom.payload.audioDurationSeconds, undefined)
  assert.equal(custom.payload.audioAssetId, undefined)

  const preset = adapter.adapt(
    context('pixverse-vibemv', 'pixverse/music-video/vibemv', {
      audio_url: 'https://cdn.example/song.wav',
      style_image_url: 'https://cdn.example/style.png',
      style: 'Cinematic',
    }),
  )
  assert.equal(preset.payload.style_image_url, undefined)
  assert.equal(adapter.canHandle(context('pixverse-v7', 'pixverse/v7/text-to-video', {})), false)
})

test('ltx 2.5 audio-to-video adapter keeps audio, image, and prompt', () => {
  const adapter = new Ltx25AudioToVideoProviderPayloadAdapter()
  const result = adapter.adapt(
    context('ltx-2-5-audio-to-video', 'lightricks/ltx-2.5/audio-to-video/pro', {
      audio_url: 'https://cdn.example/clip.wav',
      image_url: 'https://cdn.example/frame.png',
      prompt: '  whisper  ',
      aspect_ratio: '9:16',
      audioAssetId: 'audio',
      imageAssetId: 'image',
      audioDurationSeconds: 8,
      variant: 'pro',
      aspectRatio: '9:16',
      enable_safety_checker: false,
      seed: 7,
      sync_mode: true,
    }),
  )
  assert.equal(result.payload.audio_url, 'https://cdn.example/clip.wav')
  assert.equal(result.payload.image_url, 'https://cdn.example/frame.png')
  assert.equal(result.payload.prompt, 'whisper')
  assert.equal(result.payload.aspect_ratio, '9:16')
  assert.equal(result.payload.audioAssetId, undefined)
  assert.equal(result.payload.audioDurationSeconds, undefined)
  assert.equal(result.payload.variant, undefined)
  assert.equal(result.payload.seed, undefined)
  assert.equal(result.payload.sync_mode, undefined)
  assert.equal(result.payload.enable_safety_checker, true)
  const emptyPrompt = adapter.adapt(
    context('ltx-2-5-audio-to-video', 'lightricks/ltx-2.5/audio-to-video/fast', {
      audio_url: 'https://cdn.example/clip.wav',
      image_url: 'https://cdn.example/frame.png',
      prompt: '   ',
    }),
  )
  assert.equal(emptyPrompt.payload.prompt, undefined)
  assert.equal(emptyPrompt.payload.aspect_ratio, 'auto')
  assert.equal(adapter.canHandle(context('pixverse-vibemv', 'pixverse/music-video/vibemv', {})), false)
  assert.equal(
    adapter.canHandle(context('other', 'lightricks/ltx-2.5/text-to-video/pro', {})),
    false,
  )
})

test('mirelo sfx 2.0 adapter keeps Fal fields and drops leftover host keys', () => {
  const adapter = new MireloSfx20ProviderPayloadAdapter()
  const text = adapter.adapt(
    context('mirelo-sfx-2-0', 'mirelo-ai/sfx2.0/text-to-audio', {
      prompt: '  rain  ',
      negative_prompt: ' music ',
      duration: 10,
      num_samples: 1,
      seed: 7,
      upload_audio_format: 'mp3',
      upload_audio_bitrate_kbps: 128,
      videoAssetId: 'video',
      videoDurationSeconds: 8,
      mode: 'text-to-audio',
      sync_mode: true,
    }),
  )
  assert.equal(text.payload.prompt, 'rain')
  assert.equal(text.payload.negative_prompt, 'music')
  assert.equal(text.payload.upload_audio_format, 'mp3')
  assert.equal(text.payload.upload_audio_bitrate_kbps, 128)
  assert.equal(text.payload.videoAssetId, undefined)
  assert.equal(text.payload.mode, undefined)
  assert.equal(text.payload.sync_mode, undefined)
  const video = adapter.adapt(
    context('mirelo-sfx-2-0', 'mirelo-ai/sfx2.0/video-to-audio', {
      video_url: 'https://cdn.example/clip.mp4',
      prompt: 'sirens',
      duration: 8,
      num_samples: 2,
      preserve_speech: true,
      return_speech: false,
      upload_audio_format: 'wav',
      upload_audio_bitrate_kbps: 128,
    }),
  )
  assert.equal(video.payload.video_url, 'https://cdn.example/clip.mp4')
  assert.equal(video.payload.text_prompt, 'sirens')
  assert.equal(video.payload.prompt, undefined)
  assert.equal(video.payload.preserve_speech, true)
  assert.equal(video.payload.return_speech, false)
  assert.equal(video.payload.upload_audio_bitrate_kbps, undefined)
  const mixed = adapter.adapt(
    context('mirelo-sfx-2-0', 'mirelo-ai/sfx2.0/video-to-video', {
      video_url: 'https://cdn.example/clip.mp4',
      duration: 8,
    }),
  )
  assert.equal(mixed.payload.video_url, 'https://cdn.example/clip.mp4')
  assert.equal(mixed.payload.preserve_speech, true)
  assert.equal(mixed.payload.upload_audio_format, undefined)
  const defaults = adapter.adapt(context('mirelo-sfx-2-0', 'mirelo-ai/sfx2.0/text-to-audio', { prompt: 'rain' }))
  assert.equal(defaults.payload.duration, 30)
  assert.equal(defaults.payload.num_samples, 2)
  assert.equal(defaults.payload.upload_audio_format, 'wav')
  const videoDefaults = adapter.adapt(
    context('mirelo-sfx-2-0', 'mirelo-ai/sfx2.0/video-to-audio', {
      video_url: 'https://cdn.example/clip.mp4',
    }),
  )
  assert.equal(videoDefaults.payload.duration, 10)
  assert.equal(videoDefaults.payload.num_samples, 2)
  assert.equal(videoDefaults.payload.preserve_speech, true)
  assert.equal(videoDefaults.payload.return_speech, false)
  assert.equal(videoDefaults.payload.upload_audio_format, 'wav')
  const clamped = adapter.adapt(
    context('mirelo-sfx-2-0', 'mirelo-ai/sfx2.0/text-to-audio', {
      prompt: 'rain',
      duration: 9999,
      num_samples: 99,
    }),
  )
  assert.equal(clamped.payload.duration, 600)
  assert.equal(clamped.payload.num_samples, 4)
  assert.equal(adapter.canHandle(context('ltx-2-5-audio-to-video', 'lightricks/ltx-2.5/audio-to-video/pro', {})), false)
})

test('birefnet v2 adapter keeps Fal fields and drops leftover host keys', () => {
  const adapter = new BirefnetV2ProviderPayloadAdapter()
  const image = adapter.adapt(
    context('birefnet-v2', 'fal-ai/birefnet/v2', {
      image_url: 'https://cdn.example/cutout.png',
      imageAssetId: 'image',
      operatingResolution: '2048x2048',
      outputFormat: 'webp',
      maskOnly: true,
      sync_mode: true,
      sourceImageWidth: 1024,
    }),
  )
  assert.equal(image.payload.image_url, 'https://cdn.example/cutout.png')
  assert.equal(image.payload.model, 'General Use (Light)')
  assert.equal(image.payload.operating_resolution, '1024x1024')
  assert.equal(image.payload.output_format, 'png')
  assert.equal(image.payload.mask_only, false)
  assert.equal(image.payload.refine_foreground, true)
  assert.equal(image.payload.imageAssetId, undefined)
  assert.equal(image.payload.sync_mode, undefined)
  assert.equal(image.payload.sourceImageWidth, undefined)
  const defaults = adapter.adapt(
    context('birefnet-v2', 'fal-ai/birefnet/v2', {
      image_url: 'https://cdn.example/cutout.png',
      model: 'Matting',
      operating_resolution: '2048x2048',
      output_format: 'webp',
      mask_only: true,
      output_mask: true,
    }),
  )
  assert.equal(defaults.payload.model, 'Matting')
  assert.equal(defaults.payload.operating_resolution, '2048x2048')
  assert.equal(defaults.payload.output_format, 'webp')
  assert.equal(defaults.payload.mask_only, true)
  assert.equal(defaults.payload.refine_foreground, false)
  assert.equal(defaults.payload.output_mask, true)
  const video = adapter.adapt(
    context('birefnet-v2', 'fal-ai/birefnet/v2/video', {
      video_url: 'https://cdn.example/clip.mp4',
      videoAssetId: 'video',
      videoDurationSeconds: 8,
    }),
  )
  assert.equal(video.payload.video_url, 'https://cdn.example/clip.mp4')
  assert.equal(video.payload.video_output_type, 'X264 (.mp4)')
  assert.equal(video.payload.video_quality, 'high')
  assert.equal(video.payload.video_write_mode, 'balanced')
  assert.equal(video.payload.image_url, undefined)
  assert.equal(video.payload.mask_only, undefined)
  assert.equal(video.payload.videoDurationSeconds, undefined)
  const clamped = adapter.adapt(
    context('birefnet-v2', 'fal-ai/birefnet/v2', {
      image_url: 'https://cdn.example/cutout.png',
      operating_resolution: '2304x2304',
    }),
  )
  assert.equal(clamped.payload.operating_resolution, '1024x1024')
  assert.equal(adapter.canHandle(context('mirelo-sfx-2-0', 'mirelo-ai/sfx2.0/text-to-audio', {})), false)
})

test('elevenlabs music 2.5 adapter keeps Fal fields and drops leftover host keys', () => {
  const adapter = new ElevenLabsMusic25ProviderPayloadAdapter()
  const prompt = adapter.adapt(
    context('elevenlabs-music-2-5', 'elevenlabs/music/v2.5', {
      prompt: ' jungle ',
      musicLengthMs: 30000,
      forceInstrumental: true,
      outputFormat: 'pcm_44100',
      seed: 3,
      enable_safety_checker: false,
    }),
  )
  assert.equal(prompt.payload.prompt, 'jungle')
  assert.equal(prompt.payload.output_format, 'mp3_48000_192')
  assert.equal(prompt.payload.force_instrumental, false)
  assert.equal(prompt.payload.music_length_ms, undefined)
  assert.equal(prompt.payload.seed, undefined)
  assert.equal(prompt.payload.enable_safety_checker, true)
  assert.equal(prompt.payload.musicLengthMs, undefined)
  const plan = adapter.adapt(
    context('elevenlabs-music-2-5', 'elevenlabs/music/v2.5', {
      composition_plan: {
        chunks: [
          {
            text: '[Verse 1]\nline',
            duration_ms: 15000,
            positive_styles: ['synthwave'],
            audio_reference: {
              audio_url: 'https://cdn.example/ref.mp3',
              audioAssetId: 'audio',
              start_ms: 0,
              end_ms: 15000,
              strength: 'high',
            },
          },
        ],
      },
      seed: 7,
      compositionPlan: { chunks: [] },
    }),
  )
  const chunks = (plan.payload.composition_plan as { chunks: Array<Record<string, unknown>> }).chunks
  assert.equal(chunks[0]?.duration_ms, 15000)
  assert.equal((chunks[0]?.audio_reference as { audio_url?: string }).audio_url, 'https://cdn.example/ref.mp3')
  assert.equal((chunks[0]?.audio_reference as { audioAssetId?: string }).audioAssetId, undefined)
  assert.equal(plan.payload.seed, 7)
  assert.equal(plan.payload.force_instrumental, undefined)
  assert.equal(plan.payload.compositionPlan, undefined)
  const defaults = adapter.adapt(context('elevenlabs-music-2-5', 'elevenlabs/music/v2.5', { prompt: 'song' }))
  assert.equal(defaults.payload.output_format, 'mp3_48000_192')
  assert.equal(defaults.payload.force_instrumental, false)
  const clamped = adapter.adapt(
    context('elevenlabs-music-2-5', 'elevenlabs/music/v2.5', {
      prompt: 'song',
      music_length_ms: 1000,
    }),
  )
  assert.equal(clamped.payload.music_length_ms, 3000)
  const clampedPlan = adapter.adapt(
    context('elevenlabs-music-2-5', 'elevenlabs/music/v2.5', {
      composition_plan: {
        chunks: [{ text: 'line', duration_ms: 1000, positive_styles: ['pop'] }],
      },
      seed: -4,
    }),
  )
  assert.equal(
    ((clampedPlan.payload.composition_plan as { chunks: Array<Record<string, unknown>> }).chunks[0]?.duration_ms),
    3000,
  )
  assert.equal(clampedPlan.payload.seed, 0)
  assert.equal(adapter.canHandle(context('birefnet-v2', 'fal-ai/birefnet/v2', {})), false)
})

test('flux 3.1 video adapter keeps reference urls and a start image', () => {
  const adapter = new Flux31VideoProviderPayloadAdapter()
  const reference = adapter.adapt(
    context('flux-3-1-video', 'blackforestlabs/flux-3.1/fast/reference-to-video', {
      prompt: 'image 1',
      image_urls: ['https://cdn.example/a.png'],
      video_urls: ['https://cdn.example/b.mp4'],
      audio_urls: ['https://cdn.example/c.wav'],
      duration: 'auto',
      firstFrameAssetId: 'asset',
    }),
  )
  assert.deepEqual(reference.payload.image_urls, ['https://cdn.example/a.png'])
  assert.deepEqual(reference.payload.video_urls, ['https://cdn.example/b.mp4'])
  assert.deepEqual(reference.payload.audio_urls, ['https://cdn.example/c.wav'])
  assert.equal(reference.payload.duration, 'auto')
  assert.equal(reference.payload.firstFrameAssetId, undefined)

  const image = adapter.adapt(
    context('flux-3-1-video', 'blackforestlabs/flux-3.1/image-to-video', {
      prompt: 'Hold',
      first_frame_url: 'https://cdn.example/start.png',
      duration: 5,
    }),
  )
  assert.equal(image.payload.image_url, 'https://cdn.example/start.png')
  assert.equal(image.payload.first_frame_url, undefined)
  assert.equal(image.payload.duration, 5)
  assert.equal(adapter.canHandle(context('flux-2-pro', 'fal-ai/flux-2-pro', {})), false)
})

test('flux 3 max adapter maps frames, keyframes, and integer duration', () => {
  const adapter = new Flux3MaxProviderPayloadAdapter()
  const image = adapter.adapt(
    context('flux-3-max', 'blackforestlabs/flux-3-max/image-to-video', {
      prompt: 'Hold',
      first_frame_url: 'https://cdn.example/start.png',
      last_frame_url: 'https://cdn.example/end.png',
      duration: '8',
      firstFrameAssetId: 'start',
      lastFrameAssetId: 'end',
    }),
  )
  assert.equal(image.payload.image_url, 'https://cdn.example/start.png')
  assert.equal(image.payload.end_image_url, 'https://cdn.example/end.png')
  assert.equal(image.payload.first_frame_url, undefined)
  assert.equal(image.payload.last_frame_url, undefined)
  assert.equal(image.payload.duration, 8)
  assert.equal(image.payload.firstFrameAssetId, undefined)

  const keyed = adapter.adapt(
    context('flux-3-max', 'blackforestlabs/flux-3-max/keyframes-to-video', {
      prompt: 'Between',
      duration: 5,
      keyframes: [
        { image_url: 'https://cdn.example/a.png', frame_index: 0 },
        { image_url: 'https://cdn.example/b.png', frame_index: 120 },
      ],
    }),
  )
  assert.deepEqual(keyed.payload.keyframes, [
    { image_url: 'https://cdn.example/a.png', frame_index: 0 },
    { image_url: 'https://cdn.example/b.png', frame_index: 120 },
  ])
  assert.equal(adapter.canHandle(context('flux-3-1-video', 'blackforestlabs/flux-3.1/text-to-video', {})), false)

  const incomplete = [
    { image_url: 'https://cdn.example/a.png', frame_index: 0 },
    { imageAssetId: 'missing-url', frameIndex: 120 },
  ]
  const kept = adapter.adapt(
    context('flux-3-max', 'blackforestlabs/flux-3-max/keyframes-to-video', {
      prompt: 'Between',
      duration: 5,
      keyframes: incomplete,
    }),
  )
  assert.deepEqual(kept.payload.keyframes, incomplete)
})

test('flux 3.1 image adapter keeps edit urls and drops them for text', () => {
  const adapter = new Flux31ImageProviderPayloadAdapter()
  const edit = adapter.adapt(
    context('flux-3-1-image', 'blackforestlabs/flux-3.1/fast/edit-image', {
      prompt: 'Keep',
      image_urls: ['https://cdn.example/a.png'],
      referenceImageAssetIds: ['asset'],
      bounding_boxes: [{ description: 'a fox', box: { x_min: 0, y_min: 0, x_max: 1, y_max: 1 } }],
    }),
  )
  assert.deepEqual(edit.payload.image_urls, ['https://cdn.example/a.png'])
  assert.equal(edit.payload.referenceImageAssetIds, undefined)
  assert.equal(edit.meta?.mode, 'edit-image')

  const text = adapter.adapt(
    context('flux-3-1-image', 'blackforestlabs/flux-3.1/text-to-image', {
      prompt: 'A fox',
      image_urls: ['https://cdn.example/a.png'],
    }),
  )
  assert.equal(text.payload.image_urls, undefined)
  assert.equal(adapter.canHandle(context('flux-3-1-video', 'blackforestlabs/flux-3.1/text-to-video', {})), false)
})

test('muse image 2 adapter keeps edit urls and an exact size', () => {
  const adapter = new MuseImage2ProviderPayloadAdapter()
  const edit = adapter.adapt(
    context('muse-image-2', 'meta/muse-image-2/edit', {
      prompt: 'Combine',
      image_urls: ['https://cdn.example/a.png'],
      referenceImageAssetIds: ['asset'],
      image_size: { width: 2560, height: 1792 },
    }),
  )
  assert.deepEqual(edit.payload.image_urls, ['https://cdn.example/a.png'])
  assert.equal(edit.payload.referenceImageAssetIds, undefined)
  assert.deepEqual(edit.payload.image_size, { width: 2560, height: 1792 })
  assert.equal(adapter.canHandle(context('muse-video-2', 'meta/muse-video-2/text-to-video', {})), false)
})

test('recast adapter names reference photos and drops billing fields', () => {
  const adapter = new RecastProviderPayloadAdapter()
  const result = adapter.adapt(
    context('recast-pro', 'fal-ai/recast-pro', {
      prompt: '  ',
      video_url: 'https://cdn.example/clip.mp4',
      image_urls: ['https://cdn.example/a.png'],
      videoDurationSeconds: 10,
      shotCount: 2,
      resolution: '720p',
    }),
  )
  assert.equal(result.payload.video_url, 'https://cdn.example/clip.mp4')
  assert.deepEqual(result.payload.reference_image_urls, ['https://cdn.example/a.png'])
  assert.equal(result.payload.prompt, undefined)
  assert.equal(result.payload.videoDurationSeconds, undefined)
  assert.equal(result.payload.shotCount, undefined)
  assert.equal(adapter.canHandle(context('minimax-h3-max', 'minimax/h3-max/text-to-video', {})), false)
})

test('happywan prime adapter maps an end frame and a prime extend source', () => {
  const adapter = new HappyWanPrimeProviderPayloadAdapter()
  const image = adapter.adapt(
    context('happy-wan-prime', 'alibaba/happy-wan/prime/image-to-video', {
      prompt: 'Hold',
      last_frame_url: 'https://cdn.example/end.png',
      duration: null,
      hdr: true,
      resolution: '720p',
    }),
  )
  assert.equal(image.payload.end_image_url, 'https://cdn.example/end.png')
  assert.equal(image.payload.duration, null)
  assert.equal(image.payload.resolution, '4k')
  assert.equal(image.payload.hdr, true)

  const extend = adapter.adapt(
    context('happy-wan-prime-extend', 'alibaba/happy-wan/prime/extend-video', {
      prompt: 'Continue',
      video_url: 'https://cdn.example/source.mp4',
      video_urls: ['https://cdn.example/extra.mp4'],
      videoDurationSeconds: 10,
      duration: 5,
    }),
  )
  assert.equal(extend.payload.video_url, 'https://cdn.example/source.mp4')
  assert.deepEqual(extend.payload.reference_video_urls, ['https://cdn.example/extra.mp4'])
  assert.equal(extend.payload.videoDurationSeconds, undefined)
  assert.equal(adapter.canHandle(context('happy-wan-extend', 'alibaba/happy-wan/extend-video', {})), false)

  const edit = adapter.adapt(
    context('happy-wan-prime-edit', 'alibaba/happy-wan/prime/edit-video', {
      prompt: 'Clay',
      video_url: 'https://cdn.example/source.mp4',
      image_urls: ['https://cdn.example/a.png'],
      audio_urls: ['https://cdn.example/a.wav'],
      duration: 5,
      videoDurationSeconds: 5,
    }),
  )
  assert.equal(edit.payload.video_url, 'https://cdn.example/source.mp4')
  assert.deepEqual(edit.payload.reference_image_urls, ['https://cdn.example/a.png'])
  assert.deepEqual(edit.payload.reference_audio_urls, ['https://cdn.example/a.wav'])
  assert.equal(edit.payload.duration, undefined)
  assert.equal(edit.payload.videoDurationSeconds, undefined)
  assert.equal(edit.meta?.mode, 'edit-video')
})

test('happywan adapter maps non-prime generate and edit without prime paths', () => {
  const adapter = new HappyWanProviderPayloadAdapter()
  const image = adapter.adapt(
    context('happy-wan', 'alibaba/happy-wan/image-to-video', {
      prompt: 'Hold',
      image_url: 'https://cdn.example/start.png',
      last_frame_url: 'https://cdn.example/end.png',
      duration: 5,
      resolution: '1080p',
    }),
  )
  assert.equal(image.payload.start_image_url, 'https://cdn.example/start.png')
  assert.equal(image.payload.end_image_url, 'https://cdn.example/end.png')
  assert.equal(image.payload.hdr, undefined)

  const edit = adapter.adapt(
    context('happy-wan-edit', 'alibaba/happy-wan/edit-video', {
      prompt: 'Clay',
      video_url: 'https://cdn.example/source.mp4',
      video_urls: ['https://cdn.example/extra.mp4'],
      duration: 5,
      videoDurationSeconds: 5,
    }),
  )
  assert.equal(edit.payload.video_url, 'https://cdn.example/source.mp4')
  assert.deepEqual(edit.payload.reference_video_urls, ['https://cdn.example/extra.mp4'])
  assert.equal(edit.payload.duration, undefined)
  assert.equal(adapter.canHandle(context('happy-wan-prime', 'alibaba/happy-wan/prime/text-to-video', {})), false)
  assert.equal(adapter.canHandle(context('happy-wan-extend', 'alibaba/happy-wan/extend-video', {})), false)
})

test('kling 4.0 video edit adapter drops host asset ids', () => {
  const adapter = new Kling40VideoEditProviderPayloadAdapter()
  const result = adapter.adapt(
    context('kling-4-0-video-edit', 'fal-ai/kling/v4/video-to-video/edit', {
      prompt: 'Edit',
      video_url: 'https://cdn.example/clip.mp4',
      videoAssetId: 'asset',
      videoDurationSeconds: 4,
    }),
  )
  assert.equal(result.payload.video_url, 'https://cdn.example/clip.mp4')
  assert.equal(result.payload.videoAssetId, undefined)
  assert.equal(result.payload.videoDurationSeconds, undefined)
})

test('kling o3 video edit adapter keeps audio and drops host ids', () => {
  const adapter = new KlingO3VideoEditProviderPayloadAdapter()
  const result = adapter.adapt(
    context('kling-o3-video-edit', 'fal-ai/kling-video/o3/pro/video-to-video/edit', {
      prompt: 'Edit',
      video_url: 'https://cdn.example/clip.mp4',
      videoAssetId: 'asset',
    }),
  )
  assert.equal(result.payload.keep_audio, true)
  assert.equal(result.payload.videoAssetId, undefined)
})

test('passthrough adapter returns the payload unchanged', () => {
  const adapter = new PassthroughProviderPayloadAdapter()
  const payload = { prompt: 'Keep', image_url: 'https://cdn.example/a.png' }
  const result = adapter.adapt(context('nano-banana-pro', 'fal-ai/nano-banana-pro', payload))
  assert.deepEqual(result.payload, payload)
  assert.equal(result.meta?.strategy, 'passthrough')
  assert.equal(adapter.canHandle(context('anything', 'model', {})), true)
})

test('qwen image 2 adapter sends one image and drops aspect ratio', () => {
  const adapter = new QwenImage2ProviderPayloadAdapter()
  const result = adapter.adapt(
    context('qwen-image-2', 'fal-ai/qwen-image-2', { prompt: 'Still', aspectRatio: '1:1' }, {
      aspectRatio: '1:1',
    }),
  )
  const size = result.payload.image_size as { width: number; height: number }
  assert.equal(typeof size.width, 'number')
  assert.equal(typeof size.height, 'number')
  assert.ok(size.width > 0 && size.height > 0)
  assert.equal(result.payload.num_images, 1)
  assert.equal(result.payload.aspectRatio, undefined)
})

test('recraft v4.1 pro adapter enables the safety checker', () => {
  const adapter = new RecraftV41ProProviderPayloadAdapter()
  const result = adapter.adapt(
    context('recraft-v41-pro', 'fal-ai/recraft/v4.1/pro/text-to-image', { prompt: 'Poster' }, {
      aspectRatio: '1:1',
    }),
  )
  assert.equal(result.payload.enable_safety_checker, true)
  const size = result.payload.image_size as { width: number; height: number }
  assert.ok(size.width > 0 && size.height > 0)
})

test('seedance 2.0 adapter renames the end frame', () => {
  const adapter = new Seedance20ProviderPayloadAdapter()
  const result = adapter.adapt(
    context('seedance-2-0', 'fal-ai/bytedance/seedance/v2.0/image-to-video', {
      prompt: 'Move',
      image_url: 'https://cdn.example/start.png',
      last_frame_url: 'https://cdn.example/end.png',
      first_frame_url: 'https://cdn.example/start.png',
    }),
  )
  assert.equal(result.payload.end_image_url, 'https://cdn.example/end.png')
  assert.equal(result.payload.last_frame_url, undefined)
  assert.equal(result.payload.first_frame_url, undefined)
  assert.equal(result.payload.image_url, 'https://cdn.example/start.png')
})

test('seedance 2.6 adapter renames the end frame and drops billing fields', () => {
  const adapter = new Seedance26ProviderPayloadAdapter()
  const result = adapter.adapt(
    context('seedance-2-6', 'bytedance/seedance-2.6/image-to-video', {
      prompt: 'Move',
      image_url: 'https://cdn.example/start.png',
      last_frame_url: 'https://cdn.example/end.png',
      first_frame_url: 'https://cdn.example/start.png',
      referenceVideoTotalDurationSeconds: 8,
    }),
  )
  assert.equal(result.payload.end_image_url, 'https://cdn.example/end.png')
  assert.equal(result.payload.last_frame_url, undefined)
  assert.equal(result.payload.first_frame_url, undefined)
  assert.equal(result.payload.image_url, 'https://cdn.example/start.png')
  assert.equal(result.payload.referenceVideoTotalDurationSeconds, undefined)
  assert.equal(adapter.canHandle(context('other', 'fal-ai/other', {})), false)
})

test('seedance 2.5 adapter renames the end frame', () => {
  const adapter = new Seedance25ProviderPayloadAdapter()
  const result = adapter.adapt(
    context('seedance-2-5', 'fal-ai/bytedance/seedance/v2.5/image-to-video', {
      prompt: 'Move',
      last_frame_url: 'https://cdn.example/end.png',
    }),
  )
  assert.equal(result.payload.end_image_url, 'https://cdn.example/end.png')
  assert.equal(result.payload.last_frame_url, undefined)
})

test('seedream 4.5 adapter sizes a 16:9 image to the 4K long side', () => {
  const adapter = new Seedream45ProviderPayloadAdapter()
  const result = adapter.adapt(
    context('seedream-4-5', 'fal-ai/bytedance/seedream/v4.5/text-to-image', { prompt: 'Still' }, {
      aspectRatio: '16:9',
    }),
  )
  assert.deepEqual(result.payload.image_size, { width: 4096, height: 2304 })
})

test('seedream 5 lite adapter sizes a square image to 3072', () => {
  const adapter = new Seedream5LiteProviderPayloadAdapter()
  const result = adapter.adapt(
    context('seedream-5-lite', 'fal-ai/bytedance/seedream/v5/lite/text-to-image', { prompt: 'Still' }, {
      aspectRatio: '1:1',
    }),
  )
  assert.deepEqual(result.payload.image_size, { width: 3072, height: 3072 })
})

test('seedream 5 pro adapter writes a clamped image size', () => {
  const adapter = new Seedream5ProProviderPayloadAdapter()
  const result = adapter.adapt(
    context('seedream-5-pro', 'fal-ai/bytedance/seedream/v5/pro/text-to-image', { prompt: 'Still' }, {
      aspectRatio: '1:1',
    }),
  )
  const size = result.payload.image_size as { width: number; height: number }
  assert.equal(size.width, size.height)
  assert.ok(size.width > 0)
  assert.equal(adapter.canHandle(context('other', 'fal-ai/other', {})), false)
})

test('nano banana 2.1 adapter keeps edit context urls and drops host ids', () => {
  const adapter = new NanoBanana21ProviderPayloadAdapter()
  const text = adapter.adapt(
    context('nano-banana-2-1', 'google/nano-banana-2.1', {
      prompt: 'A lab',
      image_urls: ['https://cdn.example/one.png'],
      referenceImageAssetIds: ['asset'],
    }),
  )
  assert.equal(text.payload.image_urls, undefined)
  assert.equal(text.payload.referenceImageAssetIds, undefined)
  assert.equal(text.meta?.mode, 'text-to-image')

  const edit = adapter.adapt(
    context('nano-banana-2-1', 'google/nano-banana-2.1/edit', {
      prompt: 'Edit',
      image_urls: ['https://cdn.example/one.png'],
      video_url: 'https://cdn.example/clip.mp4',
      pdf_url: 'https://cdn.example/doc.pdf',
      videoAssetId: 'video',
      pdfAssetId: 'pdf',
      youtubeUrl: 'https://youtu.be/dQw4w9wgGcQ',
    }),
  )
  assert.deepEqual(edit.payload.image_urls, ['https://cdn.example/one.png'])
  assert.equal(edit.payload.video_url, 'https://cdn.example/clip.mp4')
  assert.equal(edit.payload.pdf_url, 'https://cdn.example/doc.pdf')
  assert.equal(edit.payload.videoAssetId, undefined)
  assert.equal(edit.payload.pdfAssetId, undefined)
  assert.equal(edit.payload.youtubeUrl, undefined)
  assert.equal(adapter.canHandle(context('nano-banana-3', 'google/nano-banana-3', {})), false)
})

test('flux schnell adapter keeps redux image urls and drops host ids', () => {
  const adapter = new FluxSchnellProviderPayloadAdapter()
  const text = adapter.adapt(
    context('flux-schnell', 'fal-ai/flux/schnell', {
      prompt: 'A tiger',
      guidance_scale: 3.5,
      image_url: 'https://cdn.example/one.png',
      imageAssetId: 'asset',
      width: 1280,
      height: 720,
      imageSizePreset: 'square_hd',
    }),
  )
  assert.equal(text.payload.prompt, 'A tiger')
  assert.equal(text.payload.image_url, undefined)
  assert.equal(text.payload.imageAssetId, undefined)
  assert.equal(text.payload.width, undefined)
  assert.equal(text.payload.height, undefined)
  assert.equal(text.payload.imageSizePreset, undefined)
  assert.equal(text.meta?.mode, 'text-to-image')

  const redux = adapter.adapt(
    context('flux-schnell', 'fal-ai/flux/schnell/redux', {
      prompt: 'Ignore',
      guidance_scale: 3.5,
      image_url: 'https://cdn.example/one.png',
      imageAssetId: 'asset',
    }),
  )
  assert.equal(redux.payload.image_url, 'https://cdn.example/one.png')
  assert.equal(redux.payload.prompt, undefined)
  assert.equal(redux.payload.guidance_scale, undefined)
  assert.equal(redux.payload.imageAssetId, undefined)
  assert.equal(adapter.canHandle(context('flux-2-pro', 'fal-ai/flux-2-pro', {})), false)
})

test('gpt image 2.5 flare adapter keeps edit urls and drops host ids', () => {
  const adapter = new GptImage25FlareProviderPayloadAdapter()
  const text = adapter.adapt(
    context('gpt-image-2-5-flare', 'openai/gpt-image-2.5/flare/text-to-image', {
      prompt: 'A bicycle',
      image_urls: ['https://cdn.example/one.png'],
      mask_url: 'https://cdn.example/mask.png',
      referenceImageAssetIds: ['asset'],
      maskAssetId: 'mask',
      image_url: 'https://cdn.example/host.png',
      referenceImageSizes: [{ width: 1024, height: 1024 }],
      width: 1024,
      height: 1024,
    }),
  )
  assert.equal(text.payload.prompt, 'A bicycle')
  assert.equal(text.payload.image_urls, undefined)
  assert.equal(text.payload.mask_url, undefined)
  assert.equal(text.payload.image_url, undefined)
  assert.equal(text.payload.referenceImageSizes, undefined)
  assert.equal(text.payload.referenceImageAssetIds, undefined)
  assert.equal(text.payload.maskAssetId, undefined)
  assert.equal(text.payload.width, undefined)
  assert.equal(text.meta?.mode, 'text-to-image')

  const edit = adapter.adapt(
    context('gpt-image-2-5-flare', 'openai/gpt-image-2.5/flare/edit', {
      prompt: 'Edit',
      image_urls: ['https://cdn.example/one.png'],
      mask_url: 'https://cdn.example/mask.png',
      maskAssetId: 'mask',
    }),
  )
  assert.deepEqual(edit.payload.image_urls, ['https://cdn.example/one.png'])
  assert.equal(edit.payload.mask_url, 'https://cdn.example/mask.png')
  assert.equal(edit.payload.maskAssetId, undefined)
  assert.equal(adapter.canHandle(context('gpt-image-2', 'openai/gpt-image-2', {})), false)
})

test('gpt image 2.6 adapter keeps edit urls and drops host ids', () => {
  const adapter = new GptImage26ProviderPayloadAdapter()
  const text = adapter.adapt(
    context('gpt-image-2-6', 'openai/gpt-image-2.6/flare/text-to-image', {
      prompt: 'A bicycle',
      image_urls: ['https://cdn.example/one.png'],
      mask_url: 'https://cdn.example/mask.png',
      markup_image_url: 'https://cdn.example/markup.png',
      referenceImageAssetIds: ['asset'],
      maskAssetId: 'mask',
      markupAssetId: 'markup',
      image_url: 'https://cdn.example/host.png',
      variant: 'flare',
      width: 1024,
      height: 1024,
      output_format: 'svg',
      svg_model: 'gpt-5.5',
    }),
  )
  assert.equal(text.payload.prompt, 'A bicycle')
  assert.equal(text.payload.image_urls, undefined)
  assert.equal(text.payload.mask_url, undefined)
  assert.equal(text.payload.markup_image_url, undefined)
  assert.equal(text.payload.image_url, undefined)
  assert.equal(text.payload.referenceImageAssetIds, undefined)
  assert.equal(text.payload.maskAssetId, undefined)
  assert.equal(text.payload.markupAssetId, undefined)
  assert.equal(text.payload.variant, undefined)
  assert.equal(text.payload.width, undefined)
  assert.equal(text.payload.svg_model, 'gpt-5.5')
  assert.equal(text.meta?.mode, 'text-to-image')

  const edit = adapter.adapt(
    context('gpt-image-2-6', 'openai/gpt-image-2.6/sunburst/edit', {
      prompt: 'Edit',
      image_urls: ['https://cdn.example/one.png'],
      mask_url: 'https://cdn.example/mask.png',
      markup_image_url: 'https://cdn.example/markup.png',
      maskAssetId: 'mask',
      markupAssetId: 'markup',
      output_format: 'png',
      svg_model: 'gpt-5.5',
      sync_mode: true,
      enable_safety_checker: false,
    }),
  )
  assert.deepEqual(edit.payload.image_urls, ['https://cdn.example/one.png'])
  assert.equal(edit.payload.mask_url, 'https://cdn.example/mask.png')
  assert.equal(edit.payload.markup_image_url, undefined)
  assert.equal(edit.payload.maskAssetId, undefined)
  assert.equal(edit.payload.markupAssetId, undefined)
  assert.equal(edit.payload.svg_model, undefined)
  assert.equal(edit.payload.sync_mode, undefined)
  assert.equal(edit.payload.enable_safety_checker, true)
  assert.equal(adapter.canHandle(context('gpt-image-2-5-flare', 'openai/gpt-image-2.5/flare/edit', {})), false)
})

test('sora 2 adapter maps the first reference url to image_url', () => {
  const adapter = new Sora2ProviderPayloadAdapter()
  const result = adapter.adapt(
    context('sora-2', 'fal-ai/sora-2/image-to-video', {
      prompt: 'Move',
      image_urls: ['https://cdn.example/one.png'],
      referenceImageAssetIds: ['asset'],
    }),
  )
  assert.equal(result.payload.image_url, 'https://cdn.example/one.png')
  assert.equal(result.payload.image_urls, undefined)
  assert.equal(adapter.canHandle(context('other', 'fal-ai/other', {})), false)
})
