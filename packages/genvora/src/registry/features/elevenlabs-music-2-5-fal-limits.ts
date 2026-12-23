/**
 * Fal OpenAPI limits for ElevenLabs Music v2.5.
 * https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=elevenlabs/music/v2.5
 *
 * One endpoint: elevenlabs/music/v2.5. A request uses a prompt or a composition plan.
 * Prompt is at most 4,100 characters. music_length_ms is 3,000 to 600,000 and is used
 * only with a prompt. force_instrumental is used only with a prompt and defaults false.
 * Seed is used only with a composition plan. Fal publishes no seed bounds, so the
 * library accepts 0 through Number.MAX_SAFE_INTEGER.
 * A composition plan has 1 to 30 chunks totalling 3,000 to 600,000 ms.
 * Each chunk duration is 3,000 to 120,000 ms. Chunk text may start with a section
 * name of 1 to 100 characters in square brackets, then at most 30 lines of at most
 * 200 characters. positive_styles is required. context_adherence is low, medium, or high.
 * An audio reference window is at most 30,000 ms. strength is low, medium, high, or xhigh.
 * output_format defaults to mp3_48000_192. enable_safety_checker stays on.
 */

export const ELEVENLABS_MUSIC_25_PROMPT_MAX_LENGTH = 4100
export const ELEVENLABS_MUSIC_25_LENGTH_MS_MIN = 3000
export const ELEVENLABS_MUSIC_25_LENGTH_MS_MAX = 600_000
export const ELEVENLABS_MUSIC_25_CHUNK_COUNT_MIN = 1
export const ELEVENLABS_MUSIC_25_CHUNK_COUNT_MAX = 30
export const ELEVENLABS_MUSIC_25_CHUNK_DURATION_MS_MIN = 3000
export const ELEVENLABS_MUSIC_25_CHUNK_DURATION_MS_MAX = 120_000
export const ELEVENLABS_MUSIC_25_CHUNK_LINE_MAX = 30
export const ELEVENLABS_MUSIC_25_CHUNK_LINE_LENGTH_MAX = 200
export const ELEVENLABS_MUSIC_25_SECTION_NAME_MIN = 1
export const ELEVENLABS_MUSIC_25_SECTION_NAME_MAX = 100
export const ELEVENLABS_MUSIC_25_AUDIO_WINDOW_MS_MAX = 30_000
export const ELEVENLABS_MUSIC_25_SEED_MIN = 0
export const ELEVENLABS_MUSIC_25_SEED_MAX = Number.MAX_SAFE_INTEGER
export const ELEVENLABS_MUSIC_25_DEFAULT_OUTPUT_FORMAT = 'mp3_48000_192' as const
export const ELEVENLABS_MUSIC_25_DEFAULT_FORCE_INSTRUMENTAL = false
export const ELEVENLABS_MUSIC_25_DEFAULT_AUDIO_START_MS = 0

export const ElevenLabsMusic25OutputFormats = [
  'mp3_22050_32',
  'mp3_24000_48',
  'mp3_44100_32',
  'mp3_44100_64',
  'mp3_44100_96',
  'mp3_44100_128',
  'mp3_44100_192',
  'mp3_48000_128',
  'mp3_48000_192',
  'mp3_48000_240',
  'mp3_48000_320',
  'pcm_8000',
  'pcm_16000',
  'pcm_22050',
  'pcm_24000',
  'pcm_32000',
  'pcm_44100',
  'pcm_48000',
  'ulaw_8000',
  'alaw_8000',
  'opus_48000_32',
  'opus_48000_64',
  'opus_48000_96',
  'opus_48000_128',
  'opus_48000_192',
] as const
export type ElevenLabsMusic25OutputFormat = (typeof ElevenLabsMusic25OutputFormats)[number]

export const ElevenLabsMusic25ContextAdherence = ['low', 'medium', 'high'] as const
export type ElevenLabsMusic25ContextAdherenceValue = (typeof ElevenLabsMusic25ContextAdherence)[number]

export const ElevenLabsMusic25ReferenceStrengths = ['low', 'medium', 'high', 'xhigh'] as const
export type ElevenLabsMusic25ReferenceStrength = (typeof ElevenLabsMusic25ReferenceStrengths)[number]

export function elevenLabsMusic25ChunkTextIssue(text: string): string | undefined {
  const lines = text.split('\n')
  if (lines.length > ELEVENLABS_MUSIC_25_CHUNK_LINE_MAX) {
    return `Chunk text allows at most ${ELEVENLABS_MUSIC_25_CHUNK_LINE_MAX} lines`
  }
  for (const line of lines) {
    if (line.length > ELEVENLABS_MUSIC_25_CHUNK_LINE_LENGTH_MAX) {
      return `Each chunk line is at most ${ELEVENLABS_MUSIC_25_CHUNK_LINE_LENGTH_MAX} characters`
    }
  }
  const first = lines[0] ?? ''
  if (first.startsWith('[')) {
    const close = first.indexOf(']')
    if (close < 0) {
      return 'A section name must close its square brackets'
    }
    const name = first.slice(1, close)
    if (name.length < ELEVENLABS_MUSIC_25_SECTION_NAME_MIN || name.length > ELEVENLABS_MUSIC_25_SECTION_NAME_MAX) {
      return `Section names must be ${ELEVENLABS_MUSIC_25_SECTION_NAME_MIN} to ${ELEVENLABS_MUSIC_25_SECTION_NAME_MAX} characters`
    }
  }
  return undefined
}
