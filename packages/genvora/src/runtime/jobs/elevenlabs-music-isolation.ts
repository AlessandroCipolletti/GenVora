import { bytesBlob, callElevenLabs, elevenLabsUrl } from '../../providers/elevenlabs/client.js'
import { ELEVENLABS_STEM_SEPARATION_TWO_STEMS } from '../../registry/features/music-isolation.js'
import { extractInstrumentalStem } from '../../providers/elevenlabs/zip.js'
import type { GenVoraJob } from '../../queue/jobs.js'
import { schema } from '../job-schemas/elevenlabs-music-isolation.js'
import { readMediaBytes } from './media-bytes.js'
import { textField, withElevenLabsJob, type ElevenLabsDeps } from './run.js'

const OUTPUT_FORMAT = 'mp3_44100_128'
const AUDIO_TYPE = 'audio/mpeg'

/** Music isolation. The instrumental stem is picked from the ZIP and those bytes are ingested. */
export function runMusicIsolation(deps: ElevenLabsDeps, job: GenVoraJob): Promise<void> {
  return withElevenLabsJob(deps, job, 'music-isolation', schema, async (attempt) => {
    const audioId = textField(attempt.input.audioAssetId)
    const audio = await readMediaBytes(attempt.deps.ports.media, attempt.subjectId, audioId)
    const result = await callElevenLabs({
      subjectId: attempt.subjectId,
      operation: 'music-isolation',
      apiKey: attempt.apiKey,
      url: elevenLabsUrl('/v1/music/stem-separation', { output_format: OUTPUT_FORMAT }),
      headers: { Accept: 'application/zip' },
      body: () => {
        const form = new FormData()
        form.append('file', bytesBlob(audio, 'application/octet-stream'), `${audioId}.mp3`)
        form.append('stem_variation_id', ELEVENLABS_STEM_SEPARATION_TWO_STEMS)
        return form
      },
      logger: attempt.logger,
    })
    const stem = extractInstrumentalStem(result.bytes)
    return {
      kind: 'bytes',
      bytes: stem,
      contentType: AUDIO_TYPE,
      modelId: ELEVENLABS_STEM_SEPARATION_TWO_STEMS,
      requestId: result.requestId,
    }
  })
}
