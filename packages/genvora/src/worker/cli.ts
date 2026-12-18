import { GenVoraQueueError, isGenVoraQueueError } from '../queue/errors.js'
import { DEFAULT_QUEUE_NAME, assertQueueName } from '../queue/names.js'
import { pingRedis, type PingRedisResult } from '../queue/redis.js'

const HOST_HINT = 'Call jobs.runWorker() on the createGenVora instance that holds the host ports.'

export type WorkerCliInput = {
  redisUrl?: string
  queueName?: string
  webhookBaseUrl?: string
  /** Startup failures are JSON on stdout. The listen line stays plain text. */
  json?: boolean
  /** Tests inject this. The CLI uses `pingRedis`. */
  ping?: (redisUrl: string) => Promise<PingRedisResult>
}

/**
 * CLI entry for `genvora worker`.
 * Redis URL is passed in by the bin. This file does not read the environment.
 * A missing Redis URL exits without opening BullMQ.
 * A reachable Redis still does not subscribe. Generation jobs need the host ports, so this command exits `WORKER_HOST_REQUIRED` and leaves the queue untouched.
 */
export async function workerCli(input: WorkerCliInput): Promise<number> {
  const queueName = input.queueName === undefined ? DEFAULT_QUEUE_NAME : input.queueName
  try {
    assertQueueName(queueName)
  } catch (error) {
    const code = error instanceof GenVoraQueueError ? error.code : 'FORBIDDEN_QUEUE'
    writeFailure(input.json === true, code)
    return 1
  }
  const redisUrl = input.redisUrl?.trim() ?? ''
  if (!redisUrl) {
    writeFailure(input.json === true, 'REDIS_UNAVAILABLE')
    return 1
  }
  try {
    const ping = await (input.ping ?? pingRedis)(redisUrl)
    if (!ping.ok) {
      writeFailure(input.json === true, 'REDIS_UNAVAILABLE')
      return 1
    }
  } catch (error) {
    const code = isGenVoraQueueError(error) ? error.code : 'REDIS_UNAVAILABLE'
    writeFailure(input.json === true, code)
    return 1
  }
  writeFailure(input.json === true, 'WORKER_HOST_REQUIRED', HOST_HINT)
  return 1
}

function writeFailure(json: boolean, code: string, hint?: string): void {
  if (json) {
    const body = hint ? { ok: false, code, hint } : { ok: false, code }
    process.stdout.write(`${JSON.stringify(body)}\n`)
    return
  }
  process.stderr.write(`genvora: ${code}\n`)
  if (hint) process.stderr.write(`${hint}\n`)
}
