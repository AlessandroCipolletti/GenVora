import { ElevenLabsHttpError } from './elevenlabsHttpRetry.js'

export const ELEVENLABS_WORKSPACE_ACCOUNT_LIMIT = 'ELEVENLABS_WORKSPACE_ACCOUNT_LIMIT'
export const ELEVENLABS_PLATFORM_ACCOUNT_LIMIT = 'ELEVENLABS_PLATFORM_ACCOUNT_LIMIT'
export const ELEVENLABS_SYSTEM_BUSY = 'ELEVENLABS_SYSTEM_BUSY'

export type ElevenLabsCredentialSource = 'platform' | 'workspace_integration'

/**
 * Maps an ElevenLabs HTTP failure to a stable code.
 * A per-call key is a workspace credential. The platform key is the config key.
 * 402 and 403 are account limits. Exhausted 429 and 5xx are system busy.
 */
export function errorCodeFromElevenLabsFailure(
  error: unknown,
  credentialSource: ElevenLabsCredentialSource,
): string | undefined {
  if (!(error instanceof ElevenLabsHttpError)) return undefined
  const { status, retryExhausted } = error

  if (status === 402 || status === 403) {
    if (credentialSource === 'workspace_integration') return ELEVENLABS_WORKSPACE_ACCOUNT_LIMIT
    return ELEVENLABS_PLATFORM_ACCOUNT_LIMIT
  }

  if (
    retryExhausted &&
    status > 0 &&
    (status === 429 || status === 408 || status === 503 || (status >= 500 && status < 600))
  ) {
    return ELEVENLABS_SYSTEM_BUSY
  }

  return undefined
}
