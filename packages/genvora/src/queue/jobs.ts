/**
 * Job names are prefixed with `genvora.`.
 * The worker subscribes only to the GenVora queue. Steps 06–09 register handlers.
 * Enqueue does not run ffmpeg. The worker does not start a tunnel.
 */
export const GENVORA_JOB = {
  falSubmit: 'genvora.fal.submit',
  prepFitVideo: 'genvora.prep.fit-video',
  prepSplitVideo: 'genvora.prep.split-video',
  prepNormalize: 'genvora.prep.normalize',
  prepChunk: 'genvora.prep.chunk',
  prepConcatVideo: 'genvora.prep.concat-video',
  elevenlabsTts: 'genvora.elevenlabs.tts',
  elevenlabsSts: 'genvora.elevenlabs.sts',
  elevenlabsTranscribe: 'genvora.elevenlabs.transcribe',
  elevenlabsVoiceIsolation: 'genvora.elevenlabs.voice-isolation',
  elevenlabsMusicIsolation: 'genvora.elevenlabs.music-isolation',
  elevenlabsAiMusic: 'genvora.elevenlabs.ai-music',
  elevenlabsSoundEffects: 'genvora.elevenlabs.sound-effects',
  elevenlabsChangeVoice: 'genvora.elevenlabs.change-voice',
  elevenlabsTranscribeVideo: 'genvora.elevenlabs.transcribe-video',
  openaiChat: 'genvora.openai.chat',
  openaiTranscribe: 'genvora.openai.transcribe',
  anthropicMessages: 'genvora.anthropic.messages',
  geminiGenerate: 'genvora.gemini.generate',
  geminiLiveTranslate: 'genvora.gemini.live-translate',
} as const

export type GenVoraJobName = (typeof GENVORA_JOB)[keyof typeof GENVORA_JOB]

export type GenVoraJobData = {
  subjectId: string
  /**
   * Per-call provider key. Overrides `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `GEMINI_API_KEY` for this job only.
   * Not written to the submission, the provider request, or the generation log.
   */
  apiKey?: string
  /** Fal webhook chunk index. Set by split and image-to-lip-sync prep. */
  chunk?: number
  /** Prep already wrote media ids. A chunk index submits that chunk and skips another prep decision. */
  prepared?: boolean
  videoMediaId?: string
  audioMediaId?: string
}

export type GenVoraJob = {
  name: string
  data: GenVoraJobData
}

/** Webhook base URL already resolved on config. The worker does not open a tunnel. */
export type GenVoraJobContext = {
  webhookBaseUrl?: string
}

export type GenVoraJobHandler = (job: GenVoraJob, context: GenVoraJobContext) => Promise<void>

/** Transient I/O retries this many times. INPUT_RESTRICTION and UNKNOWN_JOB do not. */
export const DEFAULT_JOB_ATTEMPTS = 3

export function jobAttempts(code?: string): number {
  if (code === 'INPUT_RESTRICTION' || code === 'UNKNOWN_JOB') return 1
  return DEFAULT_JOB_ATTEMPTS
}
