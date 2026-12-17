import { GenVoraQueueError, isGenVoraQueueError } from '../queue/errors.js'
import { DEFAULT_QUEUE_NAME, assertQueueName } from '../queue/names.js'
import { runWorker } from './run.js'

export type WorkerCliInput = {
  redisUrl?: string
  queueName?: string
  webhookBaseUrl?: string
  /** Startup failures are JSON on stdout. The listen line stays plain text. */
  json?: boolean
}

/**
 * CLI entry for `genvora worker`.
 * Redis URL and the webhook base URL are passed in by the bin. This file does not read the environment.
 * A missing Redis URL exits without opening BullMQ.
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
    await runWorker({
      redisUrl,
      queueName,
      webhookBaseUrl: present(input.webhookBaseUrl),
      handlers: new Map(),
    })
    return 0
  } catch (error) {
    const code = isGenVoraQueueError(error) ? error.code : 'REDIS_UNAVAILABLE'
    writeFailure(input.json === true, code)
    return 1
  }
}

function writeFailure(json: boolean, code: string): void {
  if (json) {
    process.stdout.write(`${JSON.stringify({ ok: false, code })}\n`)
    return
  }
  process.stderr.write(`genvora: ${code}\n`)
}

function present(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}
