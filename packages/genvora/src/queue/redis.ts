import { Redis } from 'ioredis'

export type PingRedisResult = { ok: true } | { ok: false; code: 'REDIS_UNAVAILABLE' }

/**
 * Short Redis ping for doctor and for the worker before it opens BullMQ.
 * A missing URL or a dead server returns REDIS_UNAVAILABLE. It does not retry forever.
 * Importing this module does not connect.
 */
export async function pingRedis(redisUrl: string, options?: { timeoutMs?: number }): Promise<PingRedisResult> {
  const url = redisUrl.trim()
  if (!url) return { ok: false, code: 'REDIS_UNAVAILABLE' }
  const timeoutMs = options?.timeoutMs ?? 1500
  const client = new Redis(url, {
    connectTimeout: timeoutMs,
    maxRetriesPerRequest: 1,
    lazyConnect: true,
    retryStrategy: () => null,
    enableOfflineQueue: false,
    reconnectOnError: () => false,
  })
  client.on('error', () => undefined)
  let timer: NodeJS.Timeout | undefined
  const attempt = (async (): Promise<PingRedisResult> => {
    await client.connect()
    const pong = await client.ping()
    return pong === 'PONG' ? { ok: true } : { ok: false, code: 'REDIS_UNAVAILABLE' }
  })()
  void attempt.catch(() => undefined)
  try {
    const timeout = new Promise<PingRedisResult>((resolve) => {
      timer = setTimeout(() => resolve({ ok: false, code: 'REDIS_UNAVAILABLE' }), timeoutMs)
    })
    return await Promise.race([attempt, timeout])
  } catch {
    return { ok: false, code: 'REDIS_UNAVAILABLE' }
  } finally {
    if (timer) clearTimeout(timer)
    client.disconnect()
  }
}

/** Queue listen line. Never includes a Redis URL, userinfo, or password. */
export function workerListenLine(queueName: string): string {
  return `genvora worker: queue ${queueName}`
}
