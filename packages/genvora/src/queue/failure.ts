import { UnrecoverableError } from 'bullmq'
import { GenVoraQueueError, permanentJobCode } from './errors.js'

/**
 * BullMQ retries a thrown Error until attempts are exhausted.
 * Unknown jobs and input restrictions must stop immediately.
 */
export function toWorkerFailure(error: unknown): Error {
  const code = permanentJobCode(error)
  if (code) return new UnrecoverableError(code)
  if (error instanceof GenVoraQueueError && !error.retryable) {
    return new UnrecoverableError(error.code)
  }
  if (error instanceof Error) return error
  return new Error('Job failed')
}
