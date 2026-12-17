import { bytesBlob, callElevenLabs, elevenLabsUrl } from '../../providers/elevenlabs/client.js'
import { ELEVENLABS_VOICE_SETTINGS_DEFAULTS } from '../../registry/features/text-to-speech.js'
import {
  ELEVENLABS_SPEECH_TO_SPEECH_MODEL_ID,
} from '../../registry/features/speech-to-speech.js'
import type { GenVoraJob } from '../../queue/jobs.js'
import { schema } from '../job-schemas/speech-to-speech-generate.js'
import { applyPlaybackSpeed } from './apply-audio-speed.js'
import { readMediaBytes } from './media-bytes.js'
import { booleanField, numberField, textField, withElevenLabsJob, type ElevenLabsDeps } from './run.js'

const OUTPUT_FORMAT = 'mp3_44100_128'
const AUDIO_TYPE = 'audio/mpeg'

/**
 * Speech to speech. ElevenLabs receives speed 1. A playback speed other than 1
 * is applied with MediaPort before ingest.
 */
export function runSpeechToSpeech(deps: ElevenLabsDeps, job: GenVoraJob): Promise<void> {
  return withElevenLabsJob(deps, job, 'speech-to-speech', schema, async (attempt) => {
    const input = attempt.input
    const audioId = textField(input.audioAssetId)
    const voiceId = textField(input.voiceId)
    const audio = await readMediaBytes(attempt.deps.ports.media, attempt.subjectId, audioId)
    const voiceSettings = {
      stability: numberField(input.stability, ELEVENLABS_VOICE_SETTINGS_DEFAULTS.stability),
      similarity_boost: numberField(input.similarityBoost, ELEVENLABS_VOICE_SETTINGS_DEFAULTS.similarityBoost),
      style: numberField(input.style, ELEVENLABS_VOICE_SETTINGS_DEFAULTS.style),
      speed: 1,
      use_speaker_boost: booleanField(input.useSpeakerBoost, ELEVENLABS_VOICE_SETTINGS_DEFAULTS.useSpeakerBoost),
    }
    const result = await callElevenLabs({
      subjectId: attempt.subjectId,
      operation: 'speech-to-speech',
      apiKey: attempt.apiKey,
      url: elevenLabsUrl(`/v1/speech-to-speech/${encodeURIComponent(voiceId)}`, {
        output_format: OUTPUT_FORMAT,
      }),
      body: () => {
        const form = new FormData()
        form.append('audio', bytesBlob(audio, 'application/octet-stream'), `${audioId}.mp3`)
        form.append('model_id', ELEVENLABS_SPEECH_TO_SPEECH_MODEL_ID)
        form.append('voice_settings', JSON.stringify(voiceSettings))
        return form
      },
      logger: attempt.logger,
    })
    const speed = numberField(input.speed, ELEVENLABS_VOICE_SETTINGS_DEFAULTS.speed)
    const bytes = await applyPlaybackSpeed(
      attempt.deps.ports.media,
      attempt.subjectId,
      result.bytes,
      AUDIO_TYPE,
      speed,
    )
    return {
      kind: 'bytes',
      bytes,
      contentType: AUDIO_TYPE,
      modelId: ELEVENLABS_SPEECH_TO_SPEECH_MODEL_ID,
      requestId: result.requestId,
    }
  })
}
