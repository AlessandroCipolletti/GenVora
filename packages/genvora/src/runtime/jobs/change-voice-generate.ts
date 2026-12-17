import { bytesBlob, callElevenLabs, elevenLabsUrl } from '../../providers/elevenlabs/client.js'
import { ELEVENLABS_VOICE_SETTINGS_DEFAULTS } from '../../registry/features/text-to-speech.js'
import { ELEVENLABS_SPEECH_TO_SPEECH_MODEL_ID } from '../../registry/features/speech-to-speech.js'
import type { GenVoraJob } from '../../queue/jobs.js'
import { callMediaTransform } from '../../server/ports.js'
import { schema } from '../job-schemas/change-voice-generate.js'
import { readMediaBytes } from './media-bytes.js'
import { textField, withElevenLabsJob, type ElevenLabsDeps } from './run.js'

const OUTPUT_FORMAT = 'mp3_44100_128'
const VIDEO_TYPE = 'video/mp4'

/**
 * Change voice: extract audio, ElevenLabs speech to speech, mux the new audio onto the video, then ingest.
 * Mux and extract go through MediaPort. Shell arguments are not taken from the request.
 */
export function runChangeVoice(deps: ElevenLabsDeps, job: GenVoraJob): Promise<void> {
  return withElevenLabsJob(deps, job, 'change-voice', schema, async (attempt) => {
    const videoId = textField(attempt.input.videoAssetId)
    const voiceId = textField(attempt.input.voiceId)
    const extracted = await callMediaTransform(attempt.deps.ports.media, 'extractAudio', {
      subjectId: attempt.subjectId,
      mediaId: videoId,
    })
    const audio = await readMediaBytes(attempt.deps.ports.media, attempt.subjectId, extracted.storagePath)
    const voiceSettings = {
      stability: ELEVENLABS_VOICE_SETTINGS_DEFAULTS.stability,
      similarity_boost: ELEVENLABS_VOICE_SETTINGS_DEFAULTS.similarityBoost,
      style: ELEVENLABS_VOICE_SETTINGS_DEFAULTS.style,
      speed: 1,
      use_speaker_boost: ELEVENLABS_VOICE_SETTINGS_DEFAULTS.useSpeakerBoost,
    }
    const spoken = await callElevenLabs({
      subjectId: attempt.subjectId,
      operation: 'change-voice-sts',
      apiKey: attempt.apiKey,
      url: elevenLabsUrl(`/v1/speech-to-speech/${encodeURIComponent(voiceId)}`, {
        output_format: OUTPUT_FORMAT,
      }),
      body: () => {
        const form = new FormData()
        form.append('audio', bytesBlob(audio, 'application/octet-stream'), 'source.wav')
        form.append('model_id', ELEVENLABS_SPEECH_TO_SPEECH_MODEL_ID)
        form.append('voice_settings', JSON.stringify(voiceSettings))
        return form
      },
      logger: attempt.logger,
    })
    const spokenTemp = await attempt.deps.ports.media.putTemp({
      subjectId: attempt.subjectId,
      bytes: spoken.bytes,
      contentType: 'audio/mpeg',
    })
    const muxed = await callMediaTransform(attempt.deps.ports.media, 'muxAudioOntoVideo', {
      subjectId: attempt.subjectId,
      videoMediaId: videoId,
      audioMediaId: spokenTemp.storagePath,
    })
    const bytes = await readMediaBytes(attempt.deps.ports.media, attempt.subjectId, muxed.storagePath)
    return {
      kind: 'bytes',
      bytes,
      contentType: VIDEO_TYPE,
      modelId: ELEVENLABS_SPEECH_TO_SPEECH_MODEL_ID,
      requestId: spoken.requestId,
    }
  })
}
