import { GenVoraQueueError } from './errors.js'

/** BullMQ queue for GenVora jobs. Never Filevora's processing queue. */
export const DEFAULT_QUEUE_NAME = 'genvora'

/**
 * Filevora's own queue names. Hard-coded so this package does not import Filevora.
 * `filevora-processing` is Filevora's `PROCESSING_QUEUE` constant.
 */
const FORBIDDEN_QUEUE_NAMES = new Set(['filevora', 'filevora-processing'])

export function assertQueueName(name: string): void {
  if (FORBIDDEN_QUEUE_NAMES.has(name)) {
    throw new GenVoraQueueError(
      'FORBIDDEN_QUEUE',
      `Queue name ${name} belongs to another library. GenVora uses ${DEFAULT_QUEUE_NAME}.`,
    )
  }
  if (name.trim().length === 0) {
    throw new GenVoraQueueError('FORBIDDEN_QUEUE', 'Queue name is empty')
  }
}
