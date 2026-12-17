import { callElevenLabs, elevenLabsUrl } from '../../providers/elevenlabs/client.js'
import {
  ELEVENLABS_SOUND_EFFECTS_API_MODEL_ID,
  SOUND_EFFECTS_DEFAULT_DURATION_SECONDS,
  SOUND_EFFECTS_OUTPUT_FORMAT,
} from '../../registry/features/sound-effects.js'
import type { GenVoraJob } from '../../queue/jobs.js'
import { schema } from '../job-schemas/elevenlabs-sound-effects.js'
import { resolveSourceText } from './media-bytes.js'
import { booleanField, numberField, withElevenLabsJob, type ElevenLabsDeps } from './run.js'

const AUDIO_TYPE = 'audio/mpeg'

/** Sound effects. Duration comes from the stored input. The host receives the audio bytes. */
export function runSoundEffects(deps: ElevenLabsDeps, job: GenVoraJob): Promise<void> {
  return withElevenLabsJob(deps, job, 'sound-effects', schema, async (attempt) => {
    const prompt = await resolveSourceText(attempt.deps.ports.media, attempt.subjectId, attempt.input)
    const durationSeconds = numberField(attempt.input.durationSeconds, SOUND_EFFECTS_DEFAULT_DURATION_SECONDS)
    const payload = JSON.stringify({
      text: prompt,
      model_id: ELEVENLABS_SOUND_EFFECTS_API_MODEL_ID,
      duration_seconds: durationSeconds,
      loop: booleanField(attempt.input.loop, false),
    })
    const result = await callElevenLabs({
      subjectId: attempt.subjectId,
      operation: 'sound-effects',
      apiKey: attempt.apiKey,
      url: elevenLabsUrl('/v1/sound-generation', { output_format: SOUND_EFFECTS_OUTPUT_FORMAT }),
      headers: { 'Content-Type': 'application/json', Accept: 'application/octet-stream' },
      body: () => payload,
      logger: attempt.logger,
    })
    return {
      kind: 'bytes',
      bytes: result.bytes,
      contentType: AUDIO_TYPE,
      modelId: ELEVENLABS_SOUND_EFFECTS_API_MODEL_ID,
      requestId: result.requestId,
    }
  })
}
