import { Worker } from 'bullmq'
import { runGenVoraJob } from '../queue/dispatch.js'
import { GenVoraQueueError } from '../queue/errors.js'
import { toWorkerFailure } from '../queue/failure.js'
import type { ProviderJobContext, ProviderModule } from '../providers/module.js'
import type { GenVoraJobContext, GenVoraJobData, GenVoraJobHandler } from '../queue/jobs.js'
import { DEFAULT_QUEUE_NAME, assertQueueName } from '../queue/names.js'
import { pingRedis, workerListenLine } from '../queue/redis.js'

export type RunWorkerOptions = {
  redisUrl: string
  queueName?: string
  webhookBaseUrl?: string
  handlers?: Map<string, GenVoraJobHandler>
  /** Registers jobs for this list only. Requires `providerContext`. */
  providers?: readonly ProviderModule[]
  providerContext?: ProviderJobContext
  signal?: AbortSignal
  log?: (line: string) => void
}

/**
 * Consumes the GenVora BullMQ queue until SIGTERM or `signal` aborts.
 * Importing this module does not connect and does not start a tunnel.
 * The listen line is the queue name only. It never includes Redis userinfo.
 */
export async function runWorker(options: RunWorkerOptions): Promise<void> {
  const queueName = options.queueName?.trim() || DEFAULT_QUEUE_NAME
  assertQueueName(queueName)
  const redisUrl = options.redisUrl.trim()
  if (!redisUrl) {
    throw new GenVoraQueueError('REDIS_UNAVAILABLE', 'REDIS_URL is required')
  }
  if (options.signal?.aborted) return

  const ping = await pingRedis(redisUrl)
  if (!ping.ok) {
    throw new GenVoraQueueError('REDIS_UNAVAILABLE', 'Could not reach Redis')
  }
  if (options.signal?.aborted) return

  const log = options.log ?? ((line: string) => process.stdout.write(`${line}\n`))
  log(workerListenLine(queueName))

  const handlers = options.handlers ?? new Map<string, GenVoraJobHandler>()
  if (options.providers) {
    if (!options.providerContext) {
      throw new Error('PROVIDER_CONTEXT_MISSING')
    }
    handlers.clear()
    const ctx = { ...options.providerContext, handlers }
    for (const provider of options.providers) provider.registerJobs(ctx)
  }
  const context: GenVoraJobContext = { webhookBaseUrl: options.webhookBaseUrl }
  const worker = new Worker<GenVoraJobData>(
    queueName,
    async (job) => {
      const subjectId = typeof job.data?.subjectId === 'string' ? job.data.subjectId : ''
      const apiKey = typeof job.data?.apiKey === 'string' ? job.data.apiKey.trim() : ''
      const data = apiKey ? { subjectId, apiKey } : { subjectId }
      try {
        await runGenVoraJob({ name: job.name, data }, handlers, context)
      } catch (error) {
        throw toWorkerFailure(error)
      }
    },
    { connection: { url: redisUrl, maxRetriesPerRequest: null } },
  )
  worker.on('error', () => undefined)

  if (options.signal?.aborted) {
    await worker.close()
    return
  }

  let stopped = false
  const stop = async () => {
    if (stopped) return
    stopped = true
    await worker.close()
  }

  let onStop: () => void = () => undefined
  await new Promise<void>((resolve, reject) => {
    const finish = () => {
      process.removeListener('SIGTERM', onStop)
      options.signal?.removeEventListener('abort', onStop)
      resolve()
    }
    onStop = () => {
      stop().then(finish, reject)
    }
    process.once('SIGTERM', onStop)
    options.signal?.addEventListener('abort', onStop, { once: true })
    worker.on('closed', finish)
  })
}
