export const OPENAI_TRANSCRIPTION_URL = 'https://api.openai.com/v1/audio/transcriptions'

export type OpenAiTranscriptionRequest = {
  apiKey: string
  model: string
  bytes: Uint8Array
  filename: string
  fetchImpl?: typeof fetch
}

type CaptionWord = { text: string; startMs: number; endMs: number }
type CaptionSegment = { startMs: number; endMs: number; text: string; words?: CaptionWord[] }

/**
 * One audio transcription. Whisper models ask for verbose JSON with word timestamps.
 * Tests pass `fetchImpl`. This does not log the key.
 */
export async function transcribeOpenAiAudio(request: OpenAiTranscriptionRequest): Promise<{ text: string }> {
  const apiKey = request.apiKey.trim()
  if (!apiKey) {
    throw coded('OPENAI_API_KEY_MISSING', 'OPENAI_API_KEY is not configured')
  }
  const whisper = isWhisper(request.model)
  const form = new FormData()
  const copy = new Uint8Array(request.bytes.byteLength)
  copy.set(request.bytes)
  form.append('file', new Blob([copy.buffer]), request.filename)
  form.append('model', request.model)
  if (whisper) {
    form.append('response_format', 'verbose_json')
    form.append('timestamp_granularities[]', 'segment')
    form.append('timestamp_granularities[]', 'word')
  } else {
    form.append('response_format', 'json')
  }
  const fetchImpl = request.fetchImpl ?? fetch
  let response: Response
  try {
    response = await fetchImpl(OPENAI_TRANSCRIPTION_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}` },
      body: form,
    })
  } catch (error) {
    throw coded('PROVIDER_FAILED', redact(error instanceof Error ? error.message : 'PROVIDER_FAILED', apiKey))
  }
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw coded('PROVIDER_FAILED', redact(`OpenAI transcription failed (${response.status})`, apiKey))
  }
  const segments = whisper ? segmentsFromVerbose(payload) : segmentsFromText(payload)
  return { text: JSON.stringify({ segments }, null, 2) }
}

function isWhisper(model: string): boolean {
  const name = model.trim().toLowerCase()
  return name === 'whisper-1' || name.startsWith('whisper-')
}

function segmentsFromVerbose(payload: unknown): CaptionSegment[] {
  if (!payload || typeof payload !== 'object') return []
  const segments = (payload as { segments?: unknown }).segments
  if (!Array.isArray(segments)) return []
  return segments.map((segment) => {
    if (!segment || typeof segment !== 'object') return { startMs: 0, endMs: 0, text: '' }
    const row = segment as { start?: unknown; end?: unknown; text?: unknown; words?: unknown }
    const startMs = ms(row.start)
    const endMs = ms(row.end)
    const text = normalize(typeof row.text === 'string' ? row.text : '')
    const words = Array.isArray(row.words)
      ? row.words.flatMap((word) => {
          if (!word || typeof word !== 'object') return []
          const item = word as { word?: unknown; start?: unknown; end?: unknown }
          return [{ text: normalize(typeof item.word === 'string' ? item.word : ''), startMs: ms(item.start), endMs: ms(item.end) }]
        })
      : []
    return words.length > 0 ? { startMs, endMs, text, words } : { startMs, endMs, text }
  })
}

function segmentsFromText(payload: unknown): CaptionSegment[] {
  if (!payload || typeof payload !== 'object') return []
  const text = normalize(typeof (payload as { text?: unknown }).text === 'string' ? (payload as { text: string }).text : '')
  if (!text) return []
  return [{ startMs: 0, endMs: 1, text }]
}

function ms(value: unknown): number {
  const seconds = typeof value === 'number' && Number.isFinite(value) ? value : 0
  return Math.max(0, Math.round(seconds * 1000))
}

function normalize(value: string): string {
  return value.replace(/\r\n?/g, '\n').replace(/\n/g, ' ').replace(/\s+/g, ' ').trim()
}

function redact(message: string, apiKey: string): string {
  return message.split(apiKey).join('[redacted]')
}

function coded(code: string, message: string): Error {
  const error = new Error(message)
  Object.assign(error, { code })
  return error
}
