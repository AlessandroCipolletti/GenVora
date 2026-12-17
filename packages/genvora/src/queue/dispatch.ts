import { GenVoraQueueError, permanentJobCode } from './errors.js'
import type { GenVoraJob, GenVoraJobContext, GenVoraJobHandler } from './jobs.js'

/**
 * Runs one job against the handlers registered on `createGenVora`.
 * An unknown name fails with UNKNOWN_JOB and is not retried.
 * INPUT_RESTRICTION is not retried. Other errors stay retryable for BullMQ.
 */
export async function runGenVoraJob(
  job: GenVoraJob,
  handlers: ReadonlyMap<string, GenVoraJobHandler>,
  context: GenVoraJobContext,
): Promise<void> {
  const handler = handlers.get(job.name)
  if (!handler) {
    throw new GenVoraQueueError('UNKNOWN_JOB', `Unknown job ${job.name}`)
  }
  try {
    await handler(job, context)
  } catch (error) {
    const code = permanentJobCode(error)
    if (code === 'INPUT_RESTRICTION') {
      if (error instanceof GenVoraQueueError) throw error
      const message = error instanceof Error ? error.message : 'INPUT_RESTRICTION'
      throw new GenVoraQueueError('INPUT_RESTRICTION', message)
    }
    if (code === 'UNKNOWN_JOB') {
      if (error instanceof GenVoraQueueError) throw error
      throw new GenVoraQueueError('UNKNOWN_JOB', error instanceof Error ? error.message : 'UNKNOWN_JOB')
    }
    throw error
  }
}
