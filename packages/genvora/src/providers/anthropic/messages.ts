export const ANTHROPIC_API_KEY_MISSING = 'ANTHROPIC_API_KEY_MISSING'
export const ANTHROPIC_MESSAGES_URL = 'https://api.anthropic.com/v1/messages'
export const ANTHROPIC_VERSION = '2023-06-01'

/** Copied from the host Anthropic LLM call. It is sent at request time and is not stored. */
export const ANTHROPIC_RESPONSE_FORMAT_INSTRUCTION =
  'Return only the deliverable the prompt above requests. Write it as finished output, not as a chat message: omit greetings, acknowledgments, prefaces, meta commentary, and closings. Begin with the requested content and stop when it is complete.'

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp'])

export type AnthropicImage = {
  mediaType: string
  base64: string
}

export type AnthropicMessagesRequest = {
  apiKey: string
  model: string
  prompt: string
  maxTokens: number
  reasoning: boolean
  supportsOutputEffort: boolean
  supportsAdaptiveThinking: boolean
  images?: readonly AnthropicImage[]
  fetchImpl?: typeof fetch
}

export type AnthropicMessagesResult = {
  requestId: string
  text: string
}

/**
 * One Messages call. Tests pass `fetchImpl`. This does not log the key.
 */
export async function completeAnthropicMessages(request: AnthropicMessagesRequest): Promise<AnthropicMessagesResult> {
  const apiKey = request.apiKey.trim()
  if (!apiKey) {
    throw coded('ANTHROPIC_API_KEY_MISSING', 'ANTHROPIC_API_KEY is not configured')
  }
  const content: Record<string, unknown>[] = []
  for (const image of request.images ?? []) {
    if (!IMAGE_TYPES.has(image.mediaType)) {
      throw coded('PROVIDER_FAILED', 'Unsupported reference image type for Anthropic')
    }
    content.push({
      type: 'image',
      source: { type: 'base64', media_type: image.mediaType, data: image.base64 },
    })
  }
  const prompt = request.prompt.trim()
  content.push({
    type: 'text',
    text: prompt ? `${prompt}\n\n${ANTHROPIC_RESPONSE_FORMAT_INSTRUCTION}` : ANTHROPIC_RESPONSE_FORMAT_INSTRUCTION,
  })
  const body: Record<string, unknown> = {
    model: request.model,
    max_tokens: request.maxTokens,
    system: ANTHROPIC_RESPONSE_FORMAT_INSTRUCTION,
    messages: [{ role: 'user', content }],
  }
  if (request.supportsOutputEffort) {
    body.output_config = { effort: request.reasoning ? 'high' : 'low' }
  }
  if (request.supportsAdaptiveThinking && request.reasoning) {
    body.thinking = { type: 'adaptive' }
  }
  const fetchImpl = request.fetchImpl ?? fetch
  let response: Response
  try {
    response = await fetchImpl(ANTHROPIC_MESSAGES_URL, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  } catch (error) {
    throw coded('PROVIDER_FAILED', redact(error instanceof Error ? error.message : 'PROVIDER_FAILED', apiKey))
  }
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw coded('PROVIDER_FAILED', redact(`Anthropic messages failed (${response.status})`, apiKey))
  }
  const text = readText(payload)
  if (!text) throw coded('PROVIDER_FAILED', 'Anthropic messages returned no text')
  return { requestId: readId(payload), text }
}

export function anthropicImageMediaType(contentType: string | null, bytes: Uint8Array): string | undefined {
  const header = contentType?.split(';')[0]?.trim().toLowerCase() ?? ''
  if (IMAGE_TYPES.has(header)) return header
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png'
  if (bytes.length >= 3 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif'
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }
  return undefined
}

function readText(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return ''
  const content = (payload as { content?: unknown }).content
  if (!Array.isArray(content)) return ''
  return content
    .map((part) => {
      if (!part || typeof part !== 'object') return ''
      const record = part as { type?: unknown; text?: unknown }
      return record.type === 'text' && typeof record.text === 'string' ? record.text : ''
    })
    .join('')
    .trim()
}

function readId(payload: unknown): string {
  if (payload && typeof payload === 'object' && typeof (payload as { id?: unknown }).id === 'string') {
    const id = (payload as { id: string }).id.trim()
    if (id) return id
  }
  return 'anthropic-messages'
}

function redact(message: string, apiKey: string): string {
  return message.split(apiKey).join('[redacted]')
}

function coded(code: string, message: string): Error {
  const error = new Error(message)
  Object.assign(error, { code })
  return error
}
