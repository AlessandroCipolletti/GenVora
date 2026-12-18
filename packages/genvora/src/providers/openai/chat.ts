import { OPENAI_CHAT_REASONING_EFFORT } from '../../registry/direct/types.js'

export const OPENAI_API_KEY_MISSING = 'OPENAI_API_KEY_MISSING'
export const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions'

/** Copied from the host OpenAI LLM call. It is sent at request time and is not stored. */
export const OPENAI_CHAT_RESPONSE_FORMAT_INSTRUCTION =
  'Return only the deliverable the prompt above requests. Write it as finished output, not as a chat message: omit greetings, acknowledgments, prefaces, meta commentary, and closings. Begin with the requested content and stop when it is complete.'

export type OpenAiChatUsage = {
  promptTokens: number
  completionTokens: number
  cachedPromptTokens: number
}

export type OpenAiChatRequest = {
  apiKey: string
  model: string
  prompt: string
  reasoning: boolean
  /** Set by the job. `low` is the off-state for Astra and Sol. */
  reasoningEffort?: 'medium' | 'low'
  /** Replaces the default deliverable instruction. Summary and translate use their own preset. */
  system?: string
  /** Send the user message as a string. Summary and translate do this. */
  plainUser?: boolean
  imageUrls?: readonly string[]
  fetchImpl?: typeof fetch
}

export type OpenAiChatResult = {
  requestId: string
  text: string
  usage: OpenAiChatUsage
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
  const content = request.plainUser
    ? request.prompt
    : [
        { type: 'text', text: request.prompt },
        ...images.map((url) => ({ type: 'image_url', image_url: { url } })),
      ]
  const body: Record<string, unknown> = {
    model: request.model,
    messages: [
      { role: 'system', content: request.system ?? OPENAI_CHAT_RESPONSE_FORMAT_INSTRUCTION },
      { role: 'user', content },
    ],
  }
  if (request.reasoningEffort) body.reasoning_effort = request.reasoningEffort
  else if (request.reasoning) body.reasoning_effort = OPENAI_CHAT_REASONING_EFFORT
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
  return { requestId, text, usage: readUsage(payload) }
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

function readUsage(payload: unknown): OpenAiChatUsage {
  const usage =
    payload && typeof payload === 'object' ? (payload as { usage?: unknown }).usage : undefined
  const record = usage && typeof usage === 'object' ? (usage as Record<string, unknown>) : {}
  const details =
    record.prompt_tokens_details && typeof record.prompt_tokens_details === 'object'
      ? (record.prompt_tokens_details as { cached_tokens?: unknown })
      : {}
  return {
    promptTokens: numberField(record.prompt_tokens),
    completionTokens: numberField(record.completion_tokens),
    cachedPromptTokens: numberField(details.cached_tokens),
  }
}

function numberField(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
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
