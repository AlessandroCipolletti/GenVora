import { Queue } from 'bullmq'
import { GenVoraQueueError } from './errors.js'
import { DEFAULT_JOB_ATTEMPTS, type GenVoraJob, type GenVoraJobData } from './jobs.js'
import { assertQueueName } from './names.js'

export type GenVoraQueueClient = {
  readonly name: string
  add(name: string, data: GenVoraJobData, opts: { attempts: number }): Promise<{ id?: string }>
  close(): Promise<void>
}

export type GenVoraQueueOpener = (queueName: string, redisUrl: string) => Promise<GenVoraQueueClient>

export type EnqueueGenVoraJobInput = {
  queueName: string
  redisUrl?: string
  job: GenVoraJob
  attempts?: number
}

/**
 * Adds one job to BullMQ. This does not run ffmpeg and does not open a tunnel.
 * The queue name is the configured GenVora name. Filevora's processing queue is refused.
 */
export async function enqueueGenVoraJob(
  input: EnqueueGenVoraJobInput,
  openQueue: GenVoraQueueOpener,
): Promise<{ id: string; queueName: string }> {
  assertQueueName(input.queueName)
  const redisUrl = input.redisUrl?.trim() ?? ''
  if (!redisUrl) {
    throw new GenVoraQueueError('REDIS_UNAVAILABLE', 'REDIS_URL is required')
  }
  const attempts = input.attempts ?? DEFAULT_JOB_ATTEMPTS
  const client = await openQueue(input.queueName, redisUrl)
  try {
    if (client.name !== input.queueName) {
      throw new GenVoraQueueError('FORBIDDEN_QUEUE', 'Queue client does not match the GenVora queue name')
    }
    const added = await client.add(input.job.name, input.job.data, { attempts })
    return { id: added.id ?? '', queueName: input.queueName }
  } finally {
    await client.close()
  }
}

/** Opens the GenVora BullMQ queue. Callers must already have refused a Filevora queue name. */
export async function openBullQueue(queueName: string, redisUrl: string): Promise<GenVoraQueueClient> {
  assertQueueName(queueName)
  const queue = new Queue<GenVoraJobData>(queueName, {
    connection: { url: redisUrl, maxRetriesPerRequest: null },
    defaultJobOptions: {
      attempts: DEFAULT_JOB_ATTEMPTS,
      backoff: { type: 'exponential', delay: 1000 },
    },
  })
  return {
    name: queueName,
    add(name, data, opts) {
      return queue.add(name, data, {
        attempts: opts.attempts,
        backoff: { type: 'exponential', delay: 1000 },
      })
    },
    close() {
      return queue.close()
    },
  }
}
