const ERROR_CODE_MAX = 128
const ERROR_MESSAGE_MAX = 500

const SECRET_ASSIGNMENT =
  /(?:fal[_-]?key|api[_-]?key|apikey|webhook[_-]?(?:secret|token)|authorization|x-api-key|secret|token)\s*[:=]\s*['"]?[^\s'",}]+/gi

const BEARER = /\bBearer\s+[A-Za-z0-9._+/=-]{8,}/gi

const FAL_KEY_PAIR =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[A-Za-z0-9_-]{8,}\b/gi

const TOKEN_QUERY = /([?&](?:token|secret|key|fal_key|api_key)=)[^&\s]+/gi

const PREFIX_SECRET = /\b(?:whsec|sk|rk|fal)_[A-Za-z0-9]{8,}\b/g

export function redactSecrets(value: string): string {
  return value
    .replace(SECRET_ASSIGNMENT, '[redacted]')
    .replace(BEARER, 'Bearer [redacted]')
    .replace(FAL_KEY_PAIR, '[redacted]')
    .replace(TOKEN_QUERY, '$1[redacted]')
    .replace(PREFIX_SECRET, '[redacted]')
}

export function redactErrorCode(value: string | null | undefined): string | null {
  if (value == null) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return redactSecrets(trimmed).slice(0, ERROR_CODE_MAX)
}

export function redactErrorMessage(value: string | null | undefined): string | null {
  if (value == null) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return redactSecrets(trimmed).slice(0, ERROR_MESSAGE_MAX)
}
