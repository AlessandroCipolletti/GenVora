import { bytesBlob, callElevenLabs, elevenLabsUrl } from '../../providers/elevenlabs/client.js'
import type { GenVoraJob } from '../../queue/jobs.js'
import { schema } from '../job-schemas/elevenlabs-voice-isolation.js'
import { readMediaBytes } from './media-bytes.js'
import { textField, withElevenLabsJob, type ElevenLabsDeps } from './run.js'

const AUDIO_TYPE = 'audio/mpeg'

/** Voice isolation. The finished audio is ingested. Filevora transcoding is not repeated. */
export function runVoiceIsolation(deps: ElevenLabsDeps, job: GenVoraJob): Promise<void> {
  return withElevenLabsJob(deps, job, 'voice-isolation', schema, async (attempt) => {
    const audioId = textField(attempt.input.audioAssetId)
    const audio = await readMediaBytes(attempt.deps.ports.media, attempt.subjectId, audioId)
    const result = await callElevenLabs({
      subjectId: attempt.subjectId,
      operation: 'voice-isolation',
      apiKey: attempt.apiKey,
      url: elevenLabsUrl('/v1/audio-isolation'),
      body: () => {
        const form = new FormData()
        form.append('audio', bytesBlob(audio, 'application/octet-stream'), `${audioId}.mp3`)
        return form
      },
      logger: attempt.logger,
    })
    return {
      kind: 'bytes',
      bytes: result.bytes,
      contentType: AUDIO_TYPE,
      modelId: 'elevenlabs/audio-isolation',
      requestId: result.requestId,
    }
  })
}
