export const WEBHOOK_URL_MISSING = 'WEBHOOK_URL_MISSING'

export class WebhookUrlMissingError extends Error {
  readonly code = WEBHOOK_URL_MISSING

  constructor() {
    super(WEBHOOK_URL_MISSING)
    this.name = 'WebhookUrlMissingError'
  }
}

export type FalWebhookUrlInput = {
  baseUrl?: string
  subjectId: string
  token?: string
  chunk?: number
  /** Mock mode may submit without a public base URL. */
  allowMissingBase?: boolean
}

/**
 * Builds the Fal webhook URL from the public base already on config.
 * This does not open a tunnel. Optional `chunk` stays on the query.
 */
export function falWebhookUrl(input: FalWebhookUrlInput): string {
  const base = input.baseUrl?.trim() ?? ''
  const subjectId = input.subjectId.trim()
  if (!subjectId) {
    throw new WebhookUrlMissingError()
  }
  const path = `webhooks/fal/${encodeURIComponent(subjectId)}`
  const root = base.length > 0 ? `${base.replace(/\/+$/, '')}/${path}` : ''
  if (!root) {
    if (!input.allowMissingBase) throw new WebhookUrlMissingError()
    return withQuery(`https://genvora.invalid/${path}`, input)
  }
  return withQuery(root, input)
}

function withQuery(url: string, input: FalWebhookUrlInput): string {
  const parsed = new URL(url)
  const token = input.token?.trim()
  if (token) parsed.searchParams.set('token', token)
  if (input.chunk !== undefined && Number.isInteger(input.chunk) && input.chunk >= 0) {
    parsed.searchParams.set('chunk', String(input.chunk))
  }
  return parsed.toString()
}

/** Removes `token=` values from a log line. */
export function redactSecrets(value: string, secret?: string): string {
  let out = value.replace(/token=[^&\s"']+/gi, 'token=***')
  const key = secret?.trim()
  if (key) out = out.split(key).join('***')
  return out
}
