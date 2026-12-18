import { OPENAI_CHAT_REASONING_EFFORT } from '../../registry/direct/types.js'

export const OPENAI_API_KEY_MISSING = 'OPENAI_API_KEY_MISSING'
export const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions'

/** Copied from the host OpenAI LLM call. It is sent at request time and is not stored. */
export const OPENAI_CHAT_RESPONSE_FORMAT_INSTRUCTION =
  'Return only the deliverable the prompt above requests. Write it as finished output, not as a chat message: omit greetings, acknowledgments, prefaces, meta commentary, and closings. Begin with the requested content and stop when it is complete.'

export type OpenAiChatRequest = {
  apiKey: string
  model: string
  prompt: string
  reasoning: boolean
  imageUrls?: readonly string[]
  fetchImpl?: typeof fetch
}

export type OpenAiChatResult = {
  requestId: string
  text: string
}

/**
 * One chat-completions call. Tests pass `fetchImpl`. This does not log the key.
 */
export async function completeOpenAiChat(request: OpenAiChatRequest): Promise<OpenAiChatResult> {
  const apiKey = request.apiKey.trim()
  if (!apiKey) {
    throw coded('OPENAI_API_KEY_MISSING', 'OPENAI_API_KEY is not configured')
  }
  const images = request.imageUrls?.filter((url) => url.trim().length > 0) ?? []
  const content = [
    { type: 'text', text: request.prompt },
    ...images.map((url) => ({ type: 'image_url', image_url: { url } })),
  ]
  const body: Record<string, unknown> = {
    model: request.model,
    messages: [
      { role: 'system', content: OPENAI_CHAT_RESPONSE_FORMAT_INSTRUCTION },
      { role: 'user', content },
    ],
  }
  if (request.reasoning) body.reasoning_effort = OPENAI_CHAT_REASONING_EFFORT
  const fetchImpl = request.fetchImpl ?? fetch
  let response: Response
  try {
    response = await fetchImpl(OPENAI_CHAT_URL, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  } catch (error) {
    throw coded('PROVIDER_FAILED', redact(error instanceof Error ? error.message : 'PROVIDER_FAILED', apiKey))
  }
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw coded('PROVIDER_FAILED', redact(`OpenAI chat failed (${response.status})`, apiKey))
  }
  const text = readText(payload)
  if (!text) throw coded('PROVIDER_FAILED', 'OpenAI chat returned no text')
  const requestId = readId(payload)
  return { requestId, text }
}

function readText(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return ''
  const choices = (payload as { choices?: unknown }).choices
  if (!Array.isArray(choices) || !choices[0] || typeof choices[0] !== 'object') return ''
  const message = (choices[0] as { message?: unknown }).message
  if (!message || typeof message !== 'object') return ''
  const content = (message as { content?: unknown }).content
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  return content
    .map((part) => {
      if (!part || typeof part !== 'object') return ''
      const text = (part as { text?: unknown }).text
      return typeof text === 'string' ? text : ''
    })
    .join('')
    .trim()
}

function readId(payload: unknown): string {
  if (payload && typeof payload === 'object' && typeof (payload as { id?: unknown }).id === 'string') {
    const id = (payload as { id: string }).id.trim()
    if (id) return id
  }
  return 'openai-chat'
}

function redact(message: string, apiKey: string): string {
  return message.split(apiKey).join('[redacted]')
}

function coded(code: string, message: string): Error {
  const error = new Error(message)
  Object.assign(error, { code })
  return error
}
