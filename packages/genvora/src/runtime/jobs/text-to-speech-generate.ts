import { callElevenLabs, elevenLabsUrl } from '../../providers/elevenlabs/client.js'
import {
  ELEVENLABS_CLASSIC_TTS_MODEL_ID,
  ELEVENLABS_VOICE_SETTINGS_DEFAULTS,
  resolveElevenLabsDialogueModelId,
  textToSpeechSourceContainsManualDialogueTags,
} from '../../registry/features/text-to-speech.js'
import type { GenVoraJob } from '../../queue/jobs.js'
import { callMediaTransform, PromptRewriteUnavailableError, type MediaPort } from '../../server/ports.js'
import { schema } from '../job-schemas/text-to-speech-generate.js'
import { schema as crossfadeSchema } from '../job-schemas/audio-crossfade.js'
import { applyPlaybackSpeed } from './apply-audio-speed.js'
import { readMediaBytes, resolveSourceText } from './media-bytes.js'
import {
  booleanField,
  numberField,
  textField,
  withElevenLabsJob,
  type ElevenLabsAttempt,
  type ElevenLabsDeps,
} from './run.js'

const OUTPUT_FORMAT = 'mp3_44100_128'
const AUDIO_TYPE = 'audio/mpeg'
/** Acrossfade length applied to several clips before playback speed. */
const CROSSFADE_SECONDS = 0.25
const DIALOGUE_MAX_CHARS = 2000
const CHUNK_SPLIT_MIN = 300
const CHUNK_SPLIT_TARGET = 360
const CHUNK_SPLIT_MAX = 420
const CONTINUITY_MAX = 3

/**
 * Text to speech. Emotions that need audio tags go through `ports.promptRewrite`.
 * A missing port fails with PROMPT_REWRITE_UNAVAILABLE. Manual tags are sent unchanged.
 * Several clips are crossfaded once, then speed other than 1 is applied.
 * One clip skips the join. Speed 1 does not call the speed transform.
 */
export function runTextToSpeech(deps: ElevenLabsDeps, job: GenVoraJob): Promise<void> {
  return withElevenLabsJob(deps, job, 'text-to-speech', schema, async (attempt) => {
    const input = attempt.input
    let text = await resolveSourceText(attempt.deps.ports.media, attempt.subjectId, input)
    const emotions = booleanField(input.emotionsEnabled, true)
    const manualTags = textToSpeechSourceContainsManualDialogueTags(text)
    const useDialogue = emotions || manualTags
    const skipRewrite = !emotions && manualTags
    if (useDialogue && !skipRewrite) {
      const port = attempt.deps.ports.promptRewrite
      if (!port || typeof port.rewrite !== 'function') throw new PromptRewriteUnavailableError()
      const tagged = (await port.rewrite({
        subjectId: attempt.subjectId,
        text,
        purpose: 'elevenlabs-audio-tags',
      })).trim()
      if (!tagged) throw new Error('Prompt rewrite returned empty text')
      text = tagged
    }

    const stability = numberField(input.stability, ELEVENLABS_VOICE_SETTINGS_DEFAULTS.stability)
    const similarity = numberField(input.similarityBoost, ELEVENLABS_VOICE_SETTINGS_DEFAULTS.similarityBoost)
    const speed = numberField(input.speed, ELEVENLABS_VOICE_SETTINGS_DEFAULTS.speed)
    const voiceId = textField(input.voiceId)
    const generated = useDialogue
      ? await dialogueSpeech({
          attempt,
          text,
          voiceId,
          stability,
          similarity,
        })
      : await classicSpeech({
          attempt,
          text,
          voiceId,
          stability,
          similarity,
        })
    const bytes = await applyPlaybackSpeed(
      attempt.deps.ports.media,
      attempt.subjectId,
      generated.bytes,
      AUDIO_TYPE,
      speed,
    )
    return {
      kind: 'bytes',
      bytes,
      contentType: AUDIO_TYPE,
      modelId: generated.modelId,
      requestId: generated.requestId,
    }
  })
}

async function classicSpeech(params: {
  attempt: ElevenLabsAttempt
  text: string
  voiceId: string
  stability: number
  similarity: number
}): Promise<{ bytes: Uint8Array; requestId: string; modelId: string }> {
  const chunks = splitTextForClassicTts(params.text)
  const pieces: Uint8Array[] = []
  let requestId = ''
  for (const chunk of chunks) {
    const body = JSON.stringify({
      text: chunk,
      model_id: ELEVENLABS_CLASSIC_TTS_MODEL_ID,
      voice_settings: {
        stability: params.stability,
        similarity_boost: params.similarity,
      },
    })
    const result = await callElevenLabs({
      subjectId: params.attempt.subjectId,
      operation: 'text-to-speech',
      apiKey: params.attempt.apiKey,
      url: elevenLabsUrl(`/v1/text-to-speech/${encodeURIComponent(params.voiceId)}`, {
        output_format: OUTPUT_FORMAT,
      }),
      headers: { 'Content-Type': 'application/json' },
      body: () => body,
      logger: params.attempt.logger,
    })
    pieces.push(result.bytes)
    requestId = result.requestId
  }
  const bytes = await joinSpeechClips(params.attempt.deps.ports.media, params.attempt.subjectId, pieces)
  return { bytes, requestId, modelId: ELEVENLABS_CLASSIC_TTS_MODEL_ID }
}

async function dialogueSpeech(params: {
  attempt: ElevenLabsAttempt
  text: string
  voiceId: string
  stability: number
  similarity: number
}): Promise<{ bytes: Uint8Array; requestId: string; modelId: string }> {
  const modelId = resolveElevenLabsDialogueModelId(params.attempt.deps.dialogueModelId)
  const chunks = splitTextForDialogue(params.text)
  const pieces: Uint8Array[] = []
  const previousRequestIds: string[] = []
  let requestId = ''
  for (let index = 0; index < chunks.length; index += 1) {
    const continuity = previousRequestIds.length > 0 ? [...previousRequestIds] : undefined
    const body = JSON.stringify({
      model_id: modelId,
      settings: { stability: params.stability, similarity: params.similarity },
      seed: index + 1,
      inputs: [{ text: chunks[index], voice_id: params.voiceId }],
      ...(continuity ? { previous_request_ids: continuity } : {}),
    })
    const result = await callElevenLabs({
      subjectId: params.attempt.subjectId,
      operation: 'text-to-dialogue',
      apiKey: params.attempt.apiKey,
      url: elevenLabsUrl('/v1/text-to-dialogue', { output_format: OUTPUT_FORMAT }),
      headers: { 'Content-Type': 'application/json' },
      body: () => body,
      logger: params.attempt.logger,
    })
    pieces.push(result.bytes)
    requestId = result.requestId
    previousRequestIds.push(result.requestId)
    while (previousRequestIds.length > CONTINUITY_MAX) previousRequestIds.shift()
  }
  const bytes = await joinSpeechClips(params.attempt.deps.ports.media, params.attempt.subjectId, pieces)
  return { bytes, requestId, modelId }
}

/**
 * Joins clips in request order. One clip is returned as-is.
 * Several clips are crossfaded once. A missing method throws MEDIA_TRANSFORM_UNAVAILABLE.
 * Playback speed is applied by the caller after this returns.
 */
async function joinSpeechClips(media: MediaPort, subjectId: string, pieces: Uint8Array[]): Promise<Uint8Array> {
  const first = pieces[0]
  if (!first) throw new Error('No audio segments to merge')
  if (pieces.length === 1) return first
  const mediaIds: string[] = []
  for (const piece of pieces) {
    const temp = await media.putTemp({ subjectId, bytes: piece, contentType: AUDIO_TYPE })
    mediaIds.push(temp.storagePath)
  }
  const parsed = crossfadeSchema.parse({
    subjectId,
    mediaIds,
    crossfadeSeconds: CROSSFADE_SECONDS,
  })
  const joined = await callMediaTransform(media, 'crossfadeAudio', {
    subjectId: parsed.subjectId,
    mediaIds: parsed.mediaIds,
    crossfadeSeconds: parsed.crossfadeSeconds,
  })
  return readMediaBytes(media, subjectId, joined.storagePath)
}

function splitTextForDialogue(text: string): string[] {
  const normalized = text.trim()
  if (normalized.length <= DIALOGUE_MAX_CHARS) return [normalized]
  return chunkBySentence(normalized, DIALOGUE_MAX_CHARS, DIALOGUE_MAX_CHARS)
}

function splitTextForClassicTts(text: string): string[] {
  const normalized = text.trim()
  if (normalized.length < CHUNK_SPLIT_MIN) return [normalized]
  return chunkBySentence(normalized, CHUNK_SPLIT_TARGET, CHUNK_SPLIT_MAX).map((chunk, index, all) => {
    if (index === all.length - 1) return chunk
    return `${chunk} --`
  })
}

function chunkBySentence(text: string, target: number, max: number): string[] {
  const sentences = text.match(/[^.!?]+[.!?]?/g)?.map((part) => part.trim()).filter(Boolean) ?? [text]
  const chunks: string[] = []
  let current = ''
  for (const sentence of sentences) {
    if (!current) {
      current = sentence
      continue
    }
    const tentative = `${current} ${sentence}`.trim()
    if (tentative.length <= target) {
      current = tentative
      continue
    }
    if (current.length >= target || tentative.length > max) {
      chunks.push(current)
      current = sentence
    } else {
      current = tentative
    }
  }
  if (current) chunks.push(current)
  return chunks.map((chunk) => chunk.trim()).filter(Boolean)
}
