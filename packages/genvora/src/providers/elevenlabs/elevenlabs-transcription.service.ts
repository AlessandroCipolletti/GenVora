import { bytesBlob, callElevenLabs, elevenLabsUrl } from './client.js'
import type { ElevenLabsRetryLogger } from './elevenlabsHttpRetry.js'

type ElevenLabsChunkResponse = {
  text?: string
  language_code?: string
  language_probability?: number
  audio_duration_secs?: number
}

type ElevenLabsMultiChannelResponse = {
  transcripts?: ElevenLabsChunkResponse[]
  audio_duration_secs?: number
}

type ElevenLabsResponse = ElevenLabsChunkResponse | ElevenLabsMultiChannelResponse

export type ElevenLabsTranscriptionResult = {
  text: string
  requestId: string
  languageCode?: string
  languageProbability?: number
  audioDurationSeconds?: number
}

const SCRIBE_PATH = '/v1/speech-to-text'

/**
 * Scribe (`/v1/speech-to-text`). The api key is passed per call and is not stored.
 * Both the signed-URL and the file upload paths use the same retry policy.
 */
export async function transcribeFromCloudStorageUrl(params: {
  apiKey: string
  subjectId: string
  cloudStorageUrl: string
  modelId?: 'scribe_v2' | 'scribe_v1'
  languageCode?: string
  logger: ElevenLabsRetryLogger
}): Promise<ElevenLabsTranscriptionResult> {
  const form = () => {
    const body = new FormData()
    body.set('model_id', params.modelId ?? 'scribe_v2')
    body.set('cloud_storage_url', params.cloudStorageUrl)
    body.set('timestamps_granularity', 'none')
    if (params.languageCode) body.set('language_code', params.languageCode)
    return body
  }
  const result = await callElevenLabs({
    subjectId: params.subjectId,
    operation: 'scribe',
    apiKey: params.apiKey,
    url: elevenLabsUrl(SCRIBE_PATH),
    body: form,
    logger: params.logger,
  })
  return { ...parseTranscription(new TextDecoder().decode(result.bytes)), requestId: result.requestId }
}

export async function transcribeFromBuffer(params: {
  apiKey: string
  subjectId: string
  audio: Uint8Array
  mimeType: string
  filename?: string
  modelId?: 'scribe_v2' | 'scribe_v1'
  languageCode?: string
  logger: ElevenLabsRetryLogger
}): Promise<ElevenLabsTranscriptionResult> {
  const form = () => {
    const body = new FormData()
    body.set('model_id', params.modelId ?? 'scribe_v2')
    body.set('timestamps_granularity', 'none')
    if (params.languageCode) body.set('language_code', params.languageCode)
    body.set('file', bytesBlob(params.audio, params.mimeType), params.filename ?? 'audio.mp3')
    return body
  }
  const result = await callElevenLabs({
    subjectId: params.subjectId,
    operation: 'scribe',
    apiKey: params.apiKey,
    url: elevenLabsUrl(SCRIBE_PATH),
    body: form,
    logger: params.logger,
  })
  return { ...parseTranscription(new TextDecoder().decode(result.bytes)), requestId: result.requestId }
}

export function parseTranscription(rawText: string): Omit<ElevenLabsTranscriptionResult, 'requestId'> {
  let raw: ElevenLabsResponse
  try {
    raw = JSON.parse(rawText) as ElevenLabsResponse
  } catch {
    throw new Error('ElevenLabs transcription returned invalid JSON')
  }
  const text = extractText(raw).trim()
  if (!text) throw new Error('ElevenLabs transcription returned empty text')
  const languageCode = extractLanguageCode(raw)
  const languageProbability = extractLanguageProbability(raw)
  const audioDurationSeconds = extractAudioDuration(raw)
  return {
    text,
    ...(languageCode ? { languageCode } : {}),
    ...(languageProbability != null ? { languageProbability } : {}),
    ...(audioDurationSeconds != null ? { audioDurationSeconds } : {}),
  }
}

function extractText(raw: ElevenLabsResponse): string {
  if (typeof (raw as ElevenLabsChunkResponse).text === 'string') {
    return (raw as ElevenLabsChunkResponse).text ?? ''
  }
  const transcripts = (raw as ElevenLabsMultiChannelResponse).transcripts
  if (!Array.isArray(transcripts)) return ''
  return transcripts
    .map((item) => (typeof item.text === 'string' ? item.text : ''))
    .filter((item) => item.trim().length > 0)
    .join('\n')
}

function extractLanguageCode(raw: ElevenLabsResponse): string | undefined {
  const topLevel = (raw as ElevenLabsChunkResponse).language_code
  if (typeof topLevel === 'string' && topLevel.trim().length > 0) return topLevel
  const first = (raw as ElevenLabsMultiChannelResponse).transcripts?.[0]
  return typeof first?.language_code === 'string' ? first.language_code : undefined
}

function extractLanguageProbability(raw: ElevenLabsResponse): number | undefined {
  const topLevel = (raw as ElevenLabsChunkResponse).language_probability
  if (typeof topLevel === 'number' && Number.isFinite(topLevel)) return topLevel
  const first = (raw as ElevenLabsMultiChannelResponse).transcripts?.[0]
  return typeof first?.language_probability === 'number' && Number.isFinite(first.language_probability)
    ? first.language_probability
    : undefined
}

function extractAudioDuration(raw: ElevenLabsResponse): number | undefined {
  const topLevel = (raw as ElevenLabsChunkResponse).audio_duration_secs
  if (typeof topLevel === 'number' && Number.isFinite(topLevel)) return topLevel
  const multi = (raw as ElevenLabsMultiChannelResponse).audio_duration_secs
  if (typeof multi === 'number' && Number.isFinite(multi)) return multi
  const first = (raw as ElevenLabsMultiChannelResponse).transcripts?.[0]?.audio_duration_secs
  return typeof first === 'number' && Number.isFinite(first) ? first : undefined
}
