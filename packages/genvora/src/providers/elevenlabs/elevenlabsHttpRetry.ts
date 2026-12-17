/**
 * ElevenLabs often returns 429 or a transient 5xx when the account is busy.
 * Three attempts, one second apart. Auth and validation 4xx are not retried.
 */

export const ELEVENLABS_HTTP_MAX_ATTEMPTS = 3
export const ELEVENLABS_HTTP_RETRY_DELAY_MS = 1000

/** Statuses that will not improve by repeating the same payload. */
const NON_RETRYABLE_STATUS = new Set([
  400,
  401,
  402,
  403,
  404,
  413,
  422,
])

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export type ElevenLabsRetryLogger = {
  warn: (message: string, meta?: Record<string, unknown>) => void
}

/** Failed ElevenLabs HTTP response. Callers classify the status into a stable code. */
export class ElevenLabsHttpError extends Error {
  readonly status: number
  readonly bodyText: string
  readonly operation: string
  readonly retryExhausted: boolean

  constructor(
    message: string,
    status: number,
    bodyText: string,
    operation: string,
    retryExhausted: boolean,
  ) {
    super(message)
    this.name = 'ElevenLabsHttpError'
    this.status = status
    this.bodyText = bodyText
    this.operation = operation
    this.retryExhausted = retryExhausted
  }
}

/**
 * Runs `doFetch` up to {@link ELEVENLABS_HTTP_MAX_ATTEMPTS} times.
 * Waits {@link ELEVENLABS_HTTP_RETRY_DELAY_MS} between attempts when the failure is retryable.
 * Network errors, 429, and 5xx are retried. Auth and validation 4xx are not.
 */
export async function fetchElevenLabsWithRetry(params: {
  subjectId: string
  operation: string
  logger: ElevenLabsRetryLogger
  doFetch: () => Promise<Response>
  delayMs?: number
}): Promise<Response> {
  const { subjectId, operation, logger, doFetch } = params
  const delayMs = params.delayMs ?? ELEVENLABS_HTTP_RETRY_DELAY_MS
  let lastErrorText = ''

  for (let attempt = 1; attempt <= ELEVENLABS_HTTP_MAX_ATTEMPTS; attempt += 1) {
    let response: Response
    try {
      response = await doFetch()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      lastErrorText = message
      logger.warn('elevenlabs.fetchNetworkError', {
        subjectId,
        operation,
        attempt,
        maxAttempts: ELEVENLABS_HTTP_MAX_ATTEMPTS,
        error: message,
      })
      if (attempt === ELEVENLABS_HTTP_MAX_ATTEMPTS) {
        throw new ElevenLabsHttpError(
          `ElevenLabs ${operation} network error: ${message}`,
          0,
          message,
          operation,
          true,
        )
      }
      await sleep(delayMs)
      continue
    }

    if (response.ok) return response

    const errorText = await response.text()
    lastErrorText = errorText
    if (NON_RETRYABLE_STATUS.has(response.status)) {
      throw new ElevenLabsHttpError(
        `ElevenLabs ${operation} failed (${response.status}): ${errorText}`,
        response.status,
        errorText,
        operation,
        false,
      )
    }

    logger.warn('elevenlabs.httpRetryScheduled', {
      subjectId,
      operation,
      attempt,
      maxAttempts: ELEVENLABS_HTTP_MAX_ATTEMPTS,
      status: response.status,
      bodyPreview: errorText.length > 400 ? `${errorText.slice(0, 400)}…` : errorText,
    })

    if (attempt === ELEVENLABS_HTTP_MAX_ATTEMPTS) {
      throw new ElevenLabsHttpError(
        `ElevenLabs ${operation} failed (${response.status}): ${errorText}`,
        response.status,
        errorText,
        operation,
        true,
      )
    }
    await sleep(delayMs)
  }

  throw new ElevenLabsHttpError(
    lastErrorText || `ElevenLabs ${operation} failed after ${ELEVENLABS_HTTP_MAX_ATTEMPTS} attempts`,
    0,
    lastErrorText,
    operation,
    true,
  )
}
