import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { creditsFromUsd, roundCredits, roundDollars } from './creditsMath.js'
import { UnknownFeatureError } from './errors.js'
import * as registryApi from './index.js'
import {
  DEFAULT_EXTEND_FEATURE_ID,
  DEFAULT_IMAGE_FEATURE_ID,
  DEFAULT_MOTION_FEATURE_ID,
  DEFAULT_VIDEO_FEATURE_ID,
  buildProviderRequest,
  costInCredits,
  costInDollars,
  getFeature,
  listFeatures,
  resolveFeatureFromRouter,
  resolveFeatureInputRestrictions,
  validateGenerationInput,
} from './index.js'
import { ANTHROPIC_CHAT_MODELS, anthropicMaxOutputTokens } from './direct/anthropic-models.js'
import { resolveTranslateAudioBcp47 } from './direct/translate-audio.js'
import {
  GEMINI_INLINE_SAFE_BYTES,
  GEMINI_MAX_AUDIOS,
  GEMINI_MAX_FILE_BYTES,
  GEMINI_MAX_REFERENCE_IMAGES,
  GEMINI_MAX_VIDEOS,
  GEMINI_PROMPT_MAX,
  GEMINI_VIDEO_SAMPLING_FPS,
} from './direct/gemini-models.js'
import { GENERATION_FEATURES } from './registry.js'
import type {
  GenerationFeatureConfig,
  GenerationInputRestrictions,
  ParamDefinition,
  PriceScenario,
} from '../types/index.js'

const voiceId = '11111111-1111-4111-8111-111111111111'
const PLAN_ROUTES = new Set([
  'fal_prepare_and_submit',
  'elevenlabs_tts',
  'elevenlabs_sts',
  'elevenlabs_transcribe',
  'elevenlabs_voice_isolation',
  'elevenlabs_music_isolation',
  'elevenlabs_ai_music',
  'elevenlabs_sound_effects',
  'pipeline_change_voice',
  'pipeline_transcribe_video',
  'openai_chat',
  'openai_transcription',
  'anthropic_messages',
  'gemini_generate_content',
  'gemini_live_translate',
])
const ELEVENLABS_OPERATIONS = new Set([
  'tts',
  'sts',
  'transcribe',
  'voice-isolation',
  'music-isolation',
  'ai-music',
  'sound-effects',
])

function inventoryPath(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url))
  for (let i = 0; i < 8; i += 1) {
    const candidate = path.join(dir, 'docs/internal/extraction-inventory.md')
    if (existsSync(candidate)) return candidate
    dir = path.dirname(dir)
  }
  throw new Error('extraction inventory not found')
}

function inventoryRows(): Array<{ id: string; disposition: string }> {
  const start = readFileSync(inventoryPath(), 'utf8')
  const from = start.indexOf('## Registry features')
  const to = start.indexOf('## Source files')
  const rows = []
  for (const line of start.slice(from, to).split('\n')) {
    if (!line.startsWith('| `')) continue
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim())
    rows.push({
      id: cells[0].replaceAll('`', ''),
      disposition: cells[1],
    })
  }
  return rows
}

function stepLabel(step: { kind: string; operation?: string }): string {
  return step.kind === 'elevenlabs' && step.operation
    ? `${step.kind}:${step.operation}`
    : step.kind
}

function publicTypeSnapshot(feature: GenerationFeatureConfig): {
  restrictions: GenerationInputRestrictions | undefined
  params: ParamDefinition[] | undefined
  scenarios: PriceScenario[] | undefined
} {
  return {
    restrictions: feature.inputRestrictions,
    params: feature.paramDefinitions,
    scenarios: feature.getPriceScenarios?.(),
  }
}

test('registry matches inventory move rows and omits stay rows', () => {
  const rows = inventoryRows()
  const move = rows.filter((row) => row.disposition === 'move').map((row) => row.id)
  const stay = rows.filter((row) => row.disposition === 'stay').map((row) => row.id)
  const native = rows.filter((row) => row.disposition === 'native').map((row) => row.id)
  assert.equal(move.length, 100)
  assert.equal(stay.length, 13)
  assert.equal(getFeature('gpt-5-4-mini')?.providerKind, 'openai')
  assert.equal(getFeature('gpt-5-4-mini')?.executionRoute, 'openai_chat')
  assert.equal(costInCredits('gpt-5-4-mini', { prompt: 'hello', reasoning: false }), 10)
  assert.equal(costInCredits('gpt-5-4-mini', { prompt: 'hello', reasoning: true }), 20)
  assert.equal(costInCredits('gpt-5-4-mini', { prompt: 'hello', reasoningEffort: 'low' }), 20)
  assert.equal(costInCredits('gpt-5-4-mini', { prompt: 'hello', reasoningEffort: 'none' }), 10)
  assert.equal(costInDollars('gpt-5-4-mini', { prompt: 'hello', reasoning: true }), 0)
  const chatQuotes: Record<string, number> = {
    'gpt-6-astra': 50,
    'gpt-6-1-sol': 10,
    'gpt-5-6-sol': 20,
    'gpt-5-6-terra': 26,
    'gpt-5-6-luna': 3,
    'gpt-6-luna': 1,
    'gpt-5-5': 30,
  }
  for (const [id, credits] of Object.entries(chatQuotes)) {
    assert.equal(getFeature(id)?.providerKind, 'openai', id)
    assert.equal(getFeature(id)?.executionRoute, 'openai_chat', id)
    assert.equal(costInCredits(id, { prompt: 'hello', reasoning: false }), credits, id)
    assert.equal(costInDollars(id, { prompt: 'hello', reasoning: true }), 0, id)
  }
  assert.equal(costInCredits('gpt-6-astra', { prompt: 'hello', reasoning: true }), 100)
  assert.equal(costInCredits('text-summary', { inlineSourceText: 'hello' }), 10)
  assert.equal(costInCredits('text-translate', { inlineSourceText: 'hello', targetLanguage: 'Italian' }), 10)
  assert.equal(costInDollars('text-summary', { inlineSourceText: 'hello' }), 0)
  assert.equal(costInDollars('text-translate', { inlineSourceText: 'hello', targetLanguage: 'Italian' }), 0)
  assert.equal(getFeature('transcribe-captions')?.executionRoute, 'openai_transcription')
  assert.equal(costInCredits('transcribe-captions', { videoAssetId: 'v', videoInputFingerprint: 'f' }), 15)
  assert.equal(costInDollars('transcribe-captions', { videoAssetId: 'v', videoInputFingerprint: 'f' }), 0.1)
  const claudeQuotes: Record<string, number> = {
    'claude-fable-5-1': 50,
    'claude-opus-4-8': 30,
    'claude-sonnet-4-6': 30,
    'claude-opus-5-5': 20,
    'claude-sonnet-5-5': 10,
    'claude-haiku-4-5': 10,
    'claude-haiku-5-5': 1,
    'claude-fable-5': 50,
  }
  for (const [id, credits] of Object.entries(claudeQuotes)) {
    assert.equal(getFeature(id)?.providerKind, 'anthropic', id)
    assert.equal(getFeature(id)?.executionRoute, 'anthropic_messages', id)
    assert.equal(costInCredits(id, { prompt: 'hello', reasoning: false }), credits, id)
    assert.equal(costInDollars(id, { prompt: 'hello', reasoning: true }), 0, id)
  }
  assert.equal(costInCredits('claude-fable-5', { prompt: 'hello', reasoning: true }), 100)
  assert.equal(costInCredits('claude-haiku-4-5', { prompt: 'hello', reasoning: true }), 10)
  assert.equal(getFeature('claude-haiku-4-5')?.getFalModelId({ prompt: 'hello' }), 'claude-haiku-4-5-20251001')
  assert.equal(getFeature('claude-sonnet-4-6')?.getFalModelId({ prompt: 'hello' }), 'claude-sonnet-4-6')
  assert.equal(anthropicMaxOutputTokens(200_000, 64_000), 64_000)
  assert.equal(anthropicMaxOutputTokens(100_000, 64_000), 33_334)
  assert.equal(ANTHROPIC_CHAT_MODELS['claude-haiku-4-5']?.maxOutputTokens, 64_000)
  assert.equal(ANTHROPIC_CHAT_MODELS['claude-haiku-4-5']?.contextWindowTokens, 200_000)
  assert.equal(ANTHROPIC_CHAT_MODELS['claude-sonnet-4-6']?.maxOutputTokens, 128_000)
  assert.equal(ANTHROPIC_CHAT_MODELS['claude-sonnet-4-6']?.contextWindowTokens, 1_000_000)
  assert.equal(validateGenerationInput('claude-haiku-4-5', { prompt: 'hello', maxOutputCharacters: 192_001 }).success, false)
  assert.equal(
    validateGenerationInput('claude-fable-5', {
      prompt: 'hello',
      referenceImageAssetIds: Array.from({ length: 11 }, (_, index) => `img-${index}`),
    }).success,
    false,
  )
  assert.equal(costInCredits('gemini-3-1-pro-multimodal', { prompt: 'hello' }), 30)
  assert.equal(costInCredits('gemini-3-1-pro-multimodal', { prompt: 'hello', videoAssetIds: ['vid'] }), 50)
  assert.equal(costInDollars('gemini-3-1-pro-multimodal', { prompt: 'hello' }), 0.14)
  assert.equal(costInDollars('gemini-3-1-pro-multimodal', { prompt: 'hello', videoAssetIds: ['vid'] }), 0.23)
  assert.equal(costInCredits('gemini-4-argon', { prompt: 'hello' }), 20)
  assert.equal(costInCredits('gemini-4-argon', { prompt: 'hello', videoAssetIds: ['vid'] }), 35)
  assert.equal(costInDollars('gemini-4-argon', { prompt: 'hello' }), 0.2)
  assert.equal(costInDollars('gemini-4-argon', { prompt: 'hello', videoAssetIds: ['vid'] }), 0.35)
  assert.equal(getFeature('gemini-4-argon')?.getFalModelId({ prompt: 'hello' }), 'gemini-4-argon')
  assert.equal(getFeature('gemini-3-1-pro-multimodal')?.getFalModelId({ prompt: 'hello' }), 'gemini-3.1-pro-preview')
  assert.equal(getFeature('gemini-omni-flash')?.providerKind, 'fal-webhook')
  assert.equal(GEMINI_PROMPT_MAX, 250_000)
  assert.equal(GEMINI_MAX_REFERENCE_IMAGES, 6)
  assert.equal(GEMINI_MAX_VIDEOS, 3)
  assert.equal(GEMINI_MAX_AUDIOS, 3)
  assert.equal(GEMINI_MAX_FILE_BYTES, 2 * 1024 * 1024 * 1024)
  assert.equal(GEMINI_INLINE_SAFE_BYTES, 20 * 1024 * 1024)
  assert.equal(GEMINI_VIDEO_SAMPLING_FPS, 6)
  assert.equal(
    validateGenerationInput('gemini-3-1-pro-multimodal', {
      prompt: 'hello',
      referenceImageAssetIds: Array.from({ length: 7 }, (_, index) => `img-${index}`),
    }).success,
    false,
  )
  assert.equal(
    validateGenerationInput('gemini-4-argon', {
      prompt: 'hello',
      videoAssetIds: ['a', 'b', 'c', 'd'],
    }).success,
    false,
  )
  assert.equal(
    validateGenerationInput('gemini-4-argon', {
      prompt: 'hello',
      audioAssetIds: ['a', 'b', 'c', 'd'],
    }).success,
    false,
  )
  assert.equal(validateGenerationInput('gemini-3-1-pro-multimodal', { prompt: 'x'.repeat(250_001) }).success, false)
  assert.equal(costInCredits('translate-audio', { audioAssetId: 'clip' }), 3)
  assert.equal(costInCredits('translate-audio', { audioAssetId: 'clip', audioDurationSeconds: 1 }), 12)
  assert.equal(costInCredits('translate-audio', { audioAssetId: 'clip', audioDurationSeconds: 61 }), 24)
  assert.equal(costInCredits('translate-audio', { audioAssetId: 'clip', audioDurationSeconds: 300 }), 60)
  assert.equal(costInDollars('translate-audio', { audioAssetId: 'clip' }), 0)
  assert.equal(costInDollars('translate-audio', { audioAssetId: 'clip', audioDurationSeconds: 60 }), 0.04)
  assert.equal(costInDollars('translate-audio', { audioAssetId: 'clip', audioDurationSeconds: 300 }), 0.18)
  assert.equal(getFeature('translate-audio')?.executionRoute, 'gemini_live_translate')
  assert.equal(getFeature('translate-audio')?.getFalModelId({}), 'gemini-3.5-live-translate-preview')
  assert.equal(validateGenerationInput('translate-audio', { audioAssetId: 'clip', audioDurationSeconds: 301 }).success, false)
  assert.equal(validateGenerationInput('translate-audio', { audioAssetId: 'clip', targetLanguage: 'Not a language' }).success, false)
  const translateDefaults = validateGenerationInput('translate-audio', { audioAssetId: 'clip' })
  assert.equal(translateDefaults.success, true)
  if (translateDefaults.success) {
    const defaults = translateDefaults.data as { targetLanguage: string; echoTargetLanguage: boolean }
    assert.equal(defaults.targetLanguage, 'English')
    assert.equal(defaults.echoTargetLanguage, true)
  }
  assert.equal(resolveTranslateAudioBcp47('Chinese (Simplified)'), 'zh-Hans')
  assert.equal(resolveTranslateAudioBcp47('Portuguese (Brazil)'), 'pt-BR')
  assert.equal(validateGenerationInput('translate-audio', { audioAssetId: 'clip', audioDurationSeconds: 300 }).success, true)
  for (const stayed of ['text-split']) {
    assert.equal(getFeature(stayed), undefined, stayed)
  }
  assert.equal(listFeatures().length, move.length + native.length)

  for (const id of move) {
    const feature = getFeature(id)
    assert.ok(feature, id)
    assert.equal(feature.nodeType, feature.featureId)
    if (id === 'kling-4-0-reference-to-video') {
      assert.equal(feature.featureId, 'kling-4-0')
    } else {
      assert.equal(feature.featureId, id)
    }
    assert.ok(PLAN_ROUTES.has(feature.executionRoute), feature.executionRoute)
    if (feature.providerKind === 'fal-webhook') {
      assert.equal(feature.executionRoute, 'fal_prepare_and_submit')
      assert.equal(typeof feature.getFalModelId, 'function')
      assert.equal(typeof feature.buildFalPayload, 'function')
    }
    if (feature.providerKind === 'elevenlabs') {
      assert.ok(ELEVENLABS_OPERATIONS.has(feature.elevenLabsOperation))
      assert.equal(
        feature.executionRoute,
        `elevenlabs_${feature.elevenLabsOperation.replaceAll('-', '_')}`,
      )
      const request = feature.buildElevenLabsRequest({} as never)
      assert.equal(typeof request.modelId, 'string')
      assert.equal(request.modelId.length > 0, true)
      assert.equal(typeof request.payload.endpoint, 'string')
    }
    if (feature.providerKind === 'pipeline') {
      assert.equal(feature.steps[0]?.kind, 'extract-audio')
      assert.equal(feature.steps[1]?.kind, 'elevenlabs')
    }
  }

  const pipelines = listFeatures()
    .filter((feature) => feature.providerKind === 'pipeline')
    .map((feature) => feature.featureId)
  assert.deepEqual(pipelines.sort(), ['change-voice', 'transcribe-video'])

  for (const id of native) {
    const feature = getFeature(id)
    assert.ok(feature, id)
    assert.equal(feature.featureId, id)
    assert.equal(feature.nodeType, id)
    assert.equal(feature.providerKind, 'fal-webhook')
  }

  for (const id of stay) {
    assert.equal(getFeature(id), undefined, id)
  }

  for (const featureId of Object.keys(GENERATION_FEATURES)) {
    const row = rows.find((item) => item.id === featureId)
    assert.ok(row, `${featureId} has no inventory row`)
    assert.notEqual(row?.disposition, 'stay', featureId)
  }
  for (const stayed of ['text-split', 'cut-video', 'mute-video']) {
    assert.equal(Object.hasOwn(GENERATION_FEATURES, stayed), false, stayed)
    assert.equal(getFeature(stayed), undefined, stayed)
  }

  const listedIds = new Set(listFeatures().map((feature) => feature.featureId))
  for (const id of listedIds) {
    assert.equal(stay.includes(id), false, id)
  }
})

test('getFeature returns moved features and omits stayed features', () => {
  const speech = getFeature('text-to-speech')
  const image = getFeature('nano-banana-pro')
  if (!speech || speech.providerKind !== 'elevenlabs') assert.fail('text-to-speech')
  assert.equal(speech.featureId, 'text-to-speech')
  assert.equal(speech.nodeType, 'text-to-speech')
  assert.equal(speech.executionRoute, 'elevenlabs_tts')
  assert.equal(speech.elevenLabsOperation, 'tts')
  if (!image || image.providerKind !== 'fal-webhook') assert.fail('nano-banana-pro')
  assert.equal(image.featureId, 'nano-banana-pro')
  assert.equal(image.executionRoute, 'fal_prepare_and_submit')
  assert.equal(getFeature('text-split'), undefined)
  const actor = getFeature('extract-actor')
  if (!actor || actor.providerKind !== 'fal-webhook') assert.fail('extract-actor')
  assert.equal(actor.getFalModelId({} as never), 'fal-ai/nano-banana-2/edit')
  assert.equal(actor.framePrep, 'host-preprocess')
  const video = getFeature('transcribe-video')
  if (!video || video.providerKind !== 'pipeline') assert.fail('transcribe-video')
  assert.equal(video.executionRoute, 'pipeline_transcribe_video')
  assert.deepEqual(video.steps.map(stepLabel), [
    'extract-audio',
    'elevenlabs:transcribe',
  ])
  const voice = getFeature('change-voice')
  if (!voice || voice.providerKind !== 'pipeline') assert.fail('change-voice')
  assert.equal(voice.executionRoute, 'pipeline_change_voice')
  assert.deepEqual(voice.steps.map(stepLabel), [
    'extract-audio',
    'elevenlabs:sts',
    'mux',
  ])
  const registered = inventoryRows().filter(
    (row) => row.disposition === 'move' || row.disposition === 'native',
  )
  assert.equal(listFeatures().length, registered.length)

  const speechTypes = publicTypeSnapshot(speech)
  assert.equal(typeof speech.getParamDefinitions, 'function')
  assert.ok(speechTypes.scenarios && speechTypes.scenarios.length > 0)
  const imageTypes = publicTypeSnapshot(image)
  assert.ok(imageTypes.params && imageTypes.params.length > 0)
  assert.equal(typeof image.generationInputSchema.safeParse, 'function')
  assert.equal(typeof image.getPriceScenarios, 'function')
})

test('validateGenerationInput returns a typed error for an unknown feature', () => {
  const parsed = validateGenerationInput('text-split', {})
  assert.equal(parsed.success, false)
  if (parsed.success) return
  assert.ok(parsed.error instanceof UnknownFeatureError)
  assert.equal(parsed.error.name, 'UnknownFeatureError')
  assert.equal(parsed.error.code, 'UNKNOWN_FEATURE')
  assert.equal(parsed.error.featureId, 'text-split')

  const invalid = validateGenerationInput('text-to-speech', {})
  assert.equal(invalid.success, false)
  if (invalid.success) return
  assert.equal(invalid.error instanceof UnknownFeatureError, false)
  assert.equal(invalid.error.name, 'ZodError')
})

test('resolveFeatureFromRouter keeps host defaults', () => {
  const routerSource = readFileSync(new URL('./router.js', import.meta.url), 'utf8')
  assert.match(routerSource, /day of the port/)
  assert.match(routerSource, /nano-banana-3/)
  assert.match(routerSource, /seedance-2-5/)
  assert.match(routerSource, /kling-motion-v2-6-pro/)
  assert.match(routerSource, /lip-sync/)

  assert.equal(resolveFeatureFromRouter('image')?.featureId, 'nano-banana-3')
  assert.equal(
    resolveFeatureFromRouter('image-generation')?.featureId,
    'nano-banana-3',
  )
  assert.equal(
    resolveFeatureFromRouter('image', { model: 'nano-banana-2' })?.featureId,
    'nano-banana-2',
  )
  assert.equal(
    resolveFeatureFromRouter('video-generation', { model: 'missing-model' })
      ?.featureId,
    'seedance-2-5',
  )
  assert.equal(resolveFeatureFromRouter('video')?.featureId, 'seedance-2-5')
  assert.equal(
    resolveFeatureFromRouter('motion')?.featureId,
    'kling-motion-v2-6-pro',
  )
  assert.equal(
    resolveFeatureFromRouter('motion-control')?.featureId,
    'kling-motion-v2-6-pro',
  )
  assert.equal(
    resolveFeatureFromRouter('video-generation', { model: 'kling-4-0' })
      ?.featureId,
    'kling-4-0',
  )
  assert.equal(resolveFeatureFromRouter('lip-sync')?.featureId, 'lip-sync')
  assert.equal(
    resolveFeatureFromRouter('lip-sync', { model: 'heygen-v3' })?.featureId,
    'lip-sync',
  )
  assert.equal(
    resolveFeatureFromRouter('image-to-lip-sync', { model: 'sync-3' })?.featureId,
    'image-to-lip-sync',
  )
  assert.equal(resolveFeatureFromRouter('llm-generation'), undefined)
  assert.equal(DEFAULT_IMAGE_FEATURE_ID, 'nano-banana-3')
  assert.equal(DEFAULT_VIDEO_FEATURE_ID, 'seedance-2-5')
  assert.equal(DEFAULT_MOTION_FEATURE_ID, 'kling-motion-v2-6-pro')
  assert.equal(DEFAULT_EXTEND_FEATURE_ID, 'muse-video-2-extend')
  assert.equal(resolveFeatureFromRouter('extend-video')?.featureId, DEFAULT_EXTEND_FEATURE_ID)
  assert.equal(
    resolveFeatureFromRouter('extend-video', { model: 'happy-wan-extend' })?.featureId,
    'happy-wan-extend',
  )
  assert.equal(
    resolveFeatureFromRouter('extend-video', { model: 'muse-video-2-extend' })?.featureId,
    'muse-video-2-extend',
  )
})

test('dynamic input restrictions override static ones', () => {
  const merged = resolveFeatureInputRestrictions(
    {
      inputRestrictions: {
        prompt: { maxLength: 20 },
        video: { maxDurationSeconds: 10 },
      },
      resolveInputRestrictions: () => ({
        video: { maxDurationSeconds: 30, maxFileSizeBytes: 4 },
      }),
    },
    {},
  )
  assert.equal(merged.prompt?.maxLength, 20)
  assert.equal(merged.video?.maxDurationSeconds, 30)
  assert.equal(merged.video?.maxFileSizeBytes, 4)
  assert.equal('RestrictionKeysByNodeType' in registryApi, false)
})

test('buildProviderRequest is pure and names the provider model', () => {
  const image = buildProviderRequest('nano-banana-pro', {
    prompt: 'a red door',
    aspectRatio: '1:1',
    resolution: '2K',
  })
  assert.equal(image.provider, 'fal')
  assert.equal(image.modelId, 'fal-ai/nano-banana-pro')
  assert.equal(image.payload.prompt, 'a red door')

  const speech = buildProviderRequest('text-to-speech', {
    voiceId,
    inlineSourceText: 'Hello',
    emotionsEnabled: false,
  })
  assert.equal(speech.provider, 'elevenlabs')
  assert.equal(speech.modelId, 'eleven_v4')
  assert.equal(speech.payload.voice_id, voiceId)
  assert.equal(speech.payload.text, 'Hello')
  assert.equal(speech.payload.endpoint, '/v1/text-to-speech')
  assert.equal(speech.payload.model_id, 'eleven_v4')

  const dialogue = buildProviderRequest('text-to-speech', {
    voiceId,
    inlineSourceText: 'Hello',
    emotionsEnabled: true,
    stability: 0.4,
    similarityBoost: 0.6,
  })
  assert.equal(dialogue.payload.endpoint, '/v1/text-to-dialogue')
  assert.deepEqual(dialogue.payload.settings, { stability: 0.4, similarity: 0.6 })

  const music = buildProviderRequest('music-isolation', {
    audioAssetId: voiceId,
  })
  assert.equal(music.provider, 'elevenlabs')
  assert.equal(music.modelId, 'two_stems_v1')
  assert.equal(music.payload.stem_variation_id, 'two_stems_v1')
  assert.equal(music.payload.endpoint, '/v1/music/stem-separation')

  const effects = buildProviderRequest('sound-effects', {
    inlineSourceText: 'rain',
    durationSeconds: 3,
    loop: true,
  })
  assert.equal(effects.modelId, 'eleven_text_to_sound_v3')
  assert.equal(effects.payload.text, 'rain')
  assert.equal(effects.payload.duration_seconds, 3)
  assert.equal(effects.payload.loop, true)

  const song = buildProviderRequest('ai-music', {
    inlineSourceText: 'piano',
    musicLengthMs: 8000,
    forceInstrumental: false,
  })
  assert.equal(song.modelId, 'music_v1')
  assert.equal(song.payload.prompt, 'piano')
  assert.equal(song.payload.music_length_ms, 8000)
  assert.equal(song.payload.force_instrumental, false)

  const changed = buildProviderRequest('change-voice', {
    videoAssetId: voiceId,
    voiceId,
  })
  assert.equal(changed.provider, 'pipeline')
  assert.equal(changed.modelId, 'eleven_multilingual_sts_v2')
  const changedInput = changed.payload.input as Record<string, unknown>
  assert.equal(changedInput.model_id, 'eleven_multilingual_sts_v2')
  assert.equal(changedInput.endpoint, '/v1/speech-to-speech')
  assert.deepEqual(
    (changed.payload.steps as Array<{ kind: string; operation?: string }>).map(stepLabel),
    ['extract-audio', 'elevenlabs:sts', 'mux'],
  )

  const video = buildProviderRequest('transcribe-video', {
    videoAssetId: voiceId,
  })
  assert.equal(video.provider, 'pipeline')
  assert.equal(video.modelId, 'scribe_v2')
  const videoInput = video.payload.input as Record<string, unknown>
  assert.equal(videoInput.model_id, 'scribe_v2')
  assert.equal(videoInput.timestamps_granularity, 'none')
  assert.equal(videoInput.endpoint, '/v1/speech-to-text')

  const dollars = costInDollars('nano-banana-pro', {
    prompt: 'a red door',
    resolution: '2K',
  })
  const credits = costInCredits('nano-banana-pro', {
    prompt: 'a red door',
    resolution: '2K',
  })
  assert.equal(credits, getFeature('nano-banana-pro')?.costInCredits({
    prompt: 'a red door',
    resolution: '2K',
  } as never))
  assert.equal(dollars * 100, credits)
  assert.equal(creditsFromUsd(1), 100)
  assert.equal(creditsFromUsd(0.01), 1)
  assert.equal(roundCredits(1.6), 2)
  assert.equal(roundDollars(1.234), 1.23)
})

test('unknown feature costs and requests throw UnknownFeatureError', () => {
  for (const call of [
    () => costInCredits('text-split', {}),
    () => costInDollars('text-split', {}),
    () => buildProviderRequest('text-split', {}),
  ]) {
    assert.throws(call, (error: unknown) => {
      assert.ok(error instanceof UnknownFeatureError)
      assert.equal(error.name, 'UnknownFeatureError')
      assert.equal(error.code, 'UNKNOWN_FEATURE')
      return true
    })
  }
})

test('master plan direct providers are registered', () => {
  const registered = [
    ['gpt-6-astra', 'openai'],
    ['gpt-6-1-sol', 'openai'],
    ['gpt-6-luna', 'openai'],
    ['gpt-5-5', 'openai'],
    ['gpt-5-4-mini', 'openai'],
    ['gpt-5-6-sol', 'openai'],
    ['gpt-5-6-terra', 'openai'],
    ['gpt-5-6-luna', 'openai'],
    ['text-summary', 'openai'],
    ['text-translate', 'openai'],
    ['transcribe-captions', 'openai'],
    ['claude-fable-5-1', 'anthropic'],
    ['claude-opus-5-5', 'anthropic'],
    ['claude-sonnet-5-5', 'anthropic'],
    ['claude-haiku-5-5', 'anthropic'],
    ['claude-haiku-4-5', 'anthropic'],
    ['claude-sonnet-4-6', 'anthropic'],
    ['claude-opus-4-8', 'anthropic'],
    ['claude-fable-5', 'anthropic'],
    ['gemini-4-argon', 'gemini'],
    ['gemini-3-1-pro-multimodal', 'gemini'],
    ['translate-audio', 'gemini'],
  ] as const
  for (const [id, provider] of registered) {
    assert.equal(getFeature(id)?.providerKind, provider, id)
  }
  for (const stayed of [
    'cut-video',
    'cut-audio',
    'mute-video',
    'change-audio-speed',
    'change-video-speed',
    'extract-frame',
    'extract-audio',
    'audio-concatenation',
    'video-editing-concatenation',
    'text-split',
    'text-concatenation',
    'describe-video-scenes',
    'plan-video-scenes',
  ]) {
    assert.equal(getFeature(stayed), undefined, stayed)
  }
})

test('registry sources do not read env, fetch, or a database', () => {
  const dir = path.dirname(fileURLToPath(import.meta.url))
  const files = [
    ...readdirSync(dir)
      .filter((name) => name.endsWith('.js') && !name.endsWith('.test.js'))
      .map((name) => path.join(dir, name)),
    ...readdirSync(path.join(dir, 'features'))
      .filter((name) => name.endsWith('.js') && !name.endsWith('.test.js'))
      .map((name) => path.join(dir, 'features', name)),
  ]
  const forbidden = [
    /process\.env/,
    /fetch\(/,
    /prisma/i,
    /@libs\//,
    /WorkflowNodeType/,
    /filevora/,
    /payvora/,
    /authvora/,
    /@nestjs/,
    /RestrictionKeysByNodeType/,
  ]
  for (const file of files) {
    const source = readFileSync(file, 'utf8')
    for (const pattern of forbidden) {
      assert.equal(pattern.test(source), false, `${file} matches ${pattern}`)
    }
  }
})
