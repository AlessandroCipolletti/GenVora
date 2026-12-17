import { callElevenLabs, elevenLabsUrl } from '../../providers/elevenlabs/client.js'
import {
  AI_MUSIC_OUTPUT_FORMAT,
  ELEVENLABS_AI_MUSIC_API_MODEL_ID,
} from '../../registry/features/ai-music.js'
import type { GenVoraJob } from '../../queue/jobs.js'
import { schema } from '../job-schemas/elevenlabs-ai-music.js'
import { resolveSourceText } from './media-bytes.js'
import { booleanField, withElevenLabsJob, type ElevenLabsDeps } from './run.js'

const AUDIO_TYPE = 'audio/mpeg'

/** AI music. The host receives the audio bytes. */
export function runAiMusic(deps: ElevenLabsDeps, job: GenVoraJob): Promise<void> {
  return withElevenLabsJob(deps, job, 'ai-music', schema, async (attempt) => {
    const prompt = await resolveSourceText(attempt.deps.ports.media, attempt.subjectId, attempt.input)
    const body: Record<string, unknown> = {
      prompt,
      model_id: ELEVENLABS_AI_MUSIC_API_MODEL_ID,
      force_instrumental: booleanField(attempt.input.forceInstrumental, true),
    }
    const length = attempt.input.musicLengthMs
    if (typeof length === 'number' && Number.isFinite(length)) body.music_length_ms = length
    const payload = JSON.stringify(body)
    const result = await callElevenLabs({
      subjectId: attempt.subjectId,
      operation: 'ai-music',
      apiKey: attempt.apiKey,
      url: elevenLabsUrl('/v1/music', { output_format: AI_MUSIC_OUTPUT_FORMAT }),
      headers: { 'Content-Type': 'application/json', Accept: 'application/octet-stream' },
      body: () => payload,
      logger: attempt.logger,
    })
    return {
      kind: 'bytes',
      bytes: result.bytes,
      contentType: AUDIO_TYPE,
      modelId: ELEVENLABS_AI_MUSIC_API_MODEL_ID,
      requestId: result.requestId,
    }
  })
}
