export type GenVoraQueueErrorCode =
  | 'UNKNOWN_JOB'
  | 'INPUT_RESTRICTION'
  | 'FORBIDDEN_QUEUE'
  | 'REDIS_UNAVAILABLE'
  | 'FFMPEG_UNAVAILABLE'

const PERMANENT: ReadonlySet<GenVoraQueueErrorCode> = new Set([
  'UNKNOWN_JOB',
  'INPUT_RESTRICTION',
  'FORBIDDEN_QUEUE',
  'FFMPEG_UNAVAILABLE',
])

export class GenVoraQueueError extends Error {
  readonly code: GenVoraQueueErrorCode
  /** False for unknown jobs and input restrictions, so the worker does not retry them. */
  readonly retryable: boolean

  constructor(code: GenVoraQueueErrorCode, message?: string, options?: { retryable?: boolean }) {
    super(message ?? code)
    this.name = 'GenVoraQueueError'
    this.code = code
    this.retryable = options?.retryable ?? !PERMANENT.has(code)
  }
}

export function isGenVoraQueueError(error: unknown): error is GenVoraQueueError {
  return error instanceof GenVoraQueueError
}

export function permanentJobCode(error: unknown): 'UNKNOWN_JOB' | 'INPUT_RESTRICTION' | undefined {
  const code =
    error instanceof GenVoraQueueError
      ? error.code
      : error !== null && typeof error === 'object' && 'code' in error
        ? (error as { code?: unknown }).code
        : undefined
  if (code === 'UNKNOWN_JOB' || code === 'INPUT_RESTRICTION') return code
  return undefined
}
