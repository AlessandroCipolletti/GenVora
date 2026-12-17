import { GENVORA_JOB, type GenVoraJobHandler } from '../../queue/jobs.js'
import { runAiMusic } from './elevenlabs-ai-music.js'
import { runChangeVoice } from './change-voice-generate.js'
import { runMusicIsolation } from './elevenlabs-music-isolation.js'
import { runSoundEffects } from './elevenlabs-sound-effects.js'
import { runSpeechToSpeech } from './speech-to-speech-generate.js'
import { runTextToSpeech } from './text-to-speech-generate.js'
import { runTranscribeAudio } from './elevenlabs-transcribe.js'
import { runTranscribeVideo } from './transcribe-video-extract-audio.js'
import { runVoiceIsolation } from './elevenlabs-voice-isolation.js'
import type { ElevenLabsDeps } from './run.js'

/** Registers every ElevenLabs and ElevenLabs pipeline job on the GenVora queue. */
export function registerElevenLabsJobs(
  handlers: Map<string, GenVoraJobHandler>,
  deps: ElevenLabsDeps,
): void {
  handlers.set(GENVORA_JOB.elevenlabsTts, (job) => runTextToSpeech(deps, job))
  handlers.set(GENVORA_JOB.elevenlabsSts, (job) => runSpeechToSpeech(deps, job))
  handlers.set(GENVORA_JOB.elevenlabsTranscribe, (job) => runTranscribeAudio(deps, job))
  handlers.set(GENVORA_JOB.elevenlabsVoiceIsolation, (job) => runVoiceIsolation(deps, job))
  handlers.set(GENVORA_JOB.elevenlabsMusicIsolation, (job) => runMusicIsolation(deps, job))
  handlers.set(GENVORA_JOB.elevenlabsAiMusic, (job) => runAiMusic(deps, job))
  handlers.set(GENVORA_JOB.elevenlabsSoundEffects, (job) => runSoundEffects(deps, job))
  handlers.set(GENVORA_JOB.elevenlabsChangeVoice, (job) => runChangeVoice(deps, job))
  handlers.set(GENVORA_JOB.elevenlabsTranscribeVideo, (job) => runTranscribeVideo(deps, job))
}
