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
 * The callback path is `/genvora/webhook/fal/:subjectId` when the base is an origin.
 * A base that already ends in `/genvora` is not prefixed twice.
 * This does not open a tunnel. Optional `chunk` stays on the query.
 */
export function falWebhookUrl(input: FalWebhookUrlInput): string {
  const base = input.baseUrl?.trim() ?? ''
  const subjectId = input.subjectId.trim()
  if (!subjectId) {
    throw new WebhookUrlMissingError()
  }
  if (!base) {
    if (!input.allowMissingBase) throw new WebhookUrlMissingError()
    return withQuery(webhookPath('https://genvora.invalid', subjectId), input)
  }
  return withQuery(webhookPath(base, subjectId), input)
}

function webhookPath(base: string, subjectId: string): string {
  const root = base.replace(/\/+$/, '')
  const encoded = encodeURIComponent(subjectId)
  if (root.endsWith('/genvora')) return `${root}/webhook/fal/${encoded}`
  return `${root}/genvora/webhook/fal/${encoded}`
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
