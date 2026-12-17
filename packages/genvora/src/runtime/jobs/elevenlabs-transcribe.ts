import { transcribeFromBuffer } from '../../providers/elevenlabs/elevenlabs-transcription.service.js'
import { ELEVENLABS_SCRIBE_MODEL_ID } from '../../registry/features/elevenlabs-scribe-shared.js'
import type { GenVoraJob } from '../../queue/jobs.js'
import { schema } from '../job-schemas/elevenlabs-transcribe.js'
import { readMediaBytes } from './media-bytes.js'
import { textField, withElevenLabsJob, type ElevenLabsAttempt, type ElevenLabsDeps } from './run.js'

/** Removes non-verbal bracket markers such as "[sigh]" from a transcript. */
export function stripTranscriptSquareBracketMarkers(text: string): string {
  return text.replace(/\[[^\]]*\]\s?/g, '')
}

/** Transcribe audio with Scribe. The host receives text. */
export function runTranscribeAudio(deps: ElevenLabsDeps, job: GenVoraJob): Promise<void> {
  return withElevenLabsJob(deps, job, 'transcribe-audio', schema, async (attempt) => {
    const audioId = textField(attempt.input.audioAssetId)
    const audio = await readMediaBytes(attempt.deps.ports.media, attempt.subjectId, audioId)
    return transcribeMedia(attempt, audio, `${audioId}.mp3`, 'audio/mpeg')
  })
}

export async function transcribeMedia(
  attempt: ElevenLabsAttempt,
  audio: Uint8Array,
  filename: string,
  mimeType: string,
): Promise<{ kind: 'text'; text: string; modelId: string; requestId: string }> {
  const transcript = await transcribeFromBuffer({
    apiKey: attempt.apiKey,
    subjectId: attempt.subjectId,
    audio,
    mimeType,
    filename,
    modelId: 'scribe_v2',
    logger: attempt.logger,
  })
  return {
    kind: 'text',
    text: stripTranscriptSquareBracketMarkers(transcript.text),
    modelId: ELEVENLABS_SCRIBE_MODEL_ID,
    requestId: transcript.requestId,
  }
}
