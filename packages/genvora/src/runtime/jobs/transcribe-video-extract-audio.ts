import { callMediaTransform } from '../../server/ports.js'
import type { GenVoraJob } from '../../queue/jobs.js'
import { schema } from '../job-schemas/transcribe-video-extract-audio.js'
import { readMediaBytes } from './media-bytes.js'
import { transcribeMedia } from './elevenlabs-transcribe.js'
import { textField, withElevenLabsJob, type ElevenLabsDeps } from './run.js'

/**
 * Transcribe video: extract audio through MediaPort, then Scribe.
 * The standalone extract-audio feature stays in the host. This extract is not split, fit, or chunk.
 */
export function runTranscribeVideo(deps: ElevenLabsDeps, job: GenVoraJob): Promise<void> {
  return withElevenLabsJob(deps, job, 'transcribe-video', schema, async (attempt) => {
    const videoId = textField(attempt.input.videoAssetId)
    const extracted = await callMediaTransform(attempt.deps.ports.media, 'extractAudio', {
      subjectId: attempt.subjectId,
      mediaId: videoId,
    })
    const audio = await readMediaBytes(attempt.deps.ports.media, attempt.subjectId, extracted.storagePath)
    return transcribeMedia(attempt, audio, 'transcription-audio.m4a', 'audio/mp4')
  })
}
