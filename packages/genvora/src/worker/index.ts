/**
 * GenVora worker. Importing this module does not connect to Redis, spawn ffmpeg, or open a tunnel.
 * `jobs.runWorker()` subscribes only to the GenVora queue (default name `genvora`).
 * `genvora worker` checks Redis and exits `WORKER_HOST_REQUIRED`.
 */
export { PACKAGE_VERSION } from '../version.js'
export { GenVoraQueueError, isGenVoraQueueError } from '../queue/errors.js'
export type { GenVoraQueueErrorCode } from '../queue/errors.js'
export {
  DEFAULT_JOB_ATTEMPTS,
  GENVORA_JOB,
  jobAttempts,
} from '../queue/jobs.js'
export type {
  GenVoraJob,
  GenVoraJobContext,
  GenVoraJobData,
  GenVoraJobHandler,
  GenVoraJobName,
} from '../queue/jobs.js'
export { DEFAULT_QUEUE_NAME, assertQueueName } from '../queue/names.js'
export { runGenVoraJob } from '../queue/dispatch.js'
export { toWorkerFailure } from '../queue/failure.js'
export { enqueueGenVoraJob, openBullQueue } from '../queue/enqueue.js'
export type { EnqueueGenVoraJobInput, GenVoraQueueClient, GenVoraQueueOpener } from '../queue/enqueue.js'
export { pingRedis, workerListenLine } from '../queue/redis.js'
export type { PingRedisResult } from '../queue/redis.js'
export { ffmpegVersion } from '../queue/ffmpeg.js'
export type { FfmpegVersionResult } from '../queue/ffmpeg.js'
export { runWorker } from './run.js'
export type { RunWorkerOptions } from './run.js'
