import {
  buildProviderRequest,
  costInCredits,
  costInDollars,
  getFeature,
  listFeatures,
  resolveFeatureFromRouter,
  resolveFeatureInputRestrictions,
  validateGenerationInput,
} from '../registry/index.js'
import type { GenVoraQueueOpener } from '../queue/enqueue.js'
import type { GenVoraJob, GenVoraJobHandler } from '../queue/jobs.js'
import type { GenVoraStorage } from '../storage/session.js'
import { resolveGenVoraConfig, type GenVoraConfigInput, type ResolvedGenVoraConfig } from './config.js'
import type { GenVoraPorts } from './ports.js'

/**
 * Importing this module does not open a database and does not migrate.
 * `autoMigrate` defaults to false. When true, the flag is stored and no migration runs.
 * `migrate()` applies SQL. Construction does not call it.
 * Submission does no provider I/O.
 * Construction does not connect to Redis. `jobs.enqueue` and `jobs.runWorker` do.
 */

const registry = {
  getFeature,
  listFeatures,
  buildProviderRequest,
  costInCredits,
  costInDollars,
  validateGenerationInput,
  resolveFeatureFromRouter,
  resolveFeatureInputRestrictions,
}

export type GenVoraRegistry = typeof registry

export type ElevenLabsCallCredentials = {
  /** Overrides the platform key for this call. Not stored and not encrypted. */
  apiKey?: string
}

/**
 * Per-call `apiKey` on an ElevenLabs operation overrides the platform key.
 * GenVora does not store or encrypt workspace keys. The host passes the resolved key for that call.
 */
export function resolveElevenLabsApiKey(
  platformKey: string | undefined,
  call?: ElevenLabsCallCredentials,
): string | undefined {
  const override = call?.apiKey?.trim()
  if (override) return override
  const platform = platformKey?.trim()
  return platform ? platform : undefined
}

export type GenVoraJobs = {
  /** Later steps register handlers here. Unknown names fail with UNKNOWN_JOB. */
  register(name: string, handler: GenVoraJobHandler): void
  /**
   * Adds a job to the configured GenVora queue.
   * Does not run ffmpeg. Refuses a Filevora queue name before opening Redis.
   */
  enqueue(job: GenVoraJob, openQueue?: GenVoraQueueOpener): Promise<{ id: string; queueName: string }>
  /** Runs a registered handler, or fails with UNKNOWN_JOB. Does not need Redis. */
  dispatch(job: GenVoraJob): Promise<void>
  /** Connects to Redis and processes the GenVora queue until SIGTERM or abort. */
  runWorker(options?: { signal?: AbortSignal; log?: (line: string) => void }): Promise<void>
}

export type GenVora = {
  registry: GenVoraRegistry
  config: ResolvedGenVoraConfig
  ports: GenVoraPorts
  jobs: GenVoraJobs
  resolveElevenLabsApiKey: (call?: ElevenLabsCallCredentials) => string | undefined
  migrate: GenVoraStorage['migrate']
  migrateStatus: GenVoraStorage['migrateStatus']
  generationLogs: GenVoraStorage['generationLogs']
  providerRequests: GenVoraStorage['providerRequests']
  close: GenVoraStorage['close']
}

/**
 * Builds one GenVora instance from host config and ports.
 * Does not open a database, migrate, connect to Redis, start a tunnel, or call a provider.
 * Pass `env` to fill gaps from a specific environment. The default is `configFromEnv()`.
 * Explicit fields on `input` override that environment.
 */
export function createGenVora(input?: GenVoraConfigInput, env?: NodeJS.ProcessEnv): GenVora {
  const resolved = resolveGenVoraConfig(input, env)
  const config = resolved.config
  const handlers = new Map<string, GenVoraJobHandler>()
  const workerAbort = new AbortController()
  let session: GenVoraStorage | undefined
  let opening: Promise<GenVoraStorage> | undefined

  function storage(): Promise<GenVoraStorage> {
    if (session) return Promise.resolve(session)
    if (!opening) {
      opening = import('../storage/session.js').then((mod) => {
        session = mod.createStorageSession({
          databaseUrl: config.storage.databaseUrl,
          ports: resolved.ports,
        })
        return session
      })
    }
    return opening
  }

  return {
    registry,
    config,
    ports: resolved.ports,
    jobs: {
      register(name, handler) {
        handlers.set(name, handler)
      },
      enqueue(job, openQueue) {
        return import('../queue/enqueue.js').then((mod) =>
          mod.enqueueGenVoraJob(
            { queueName: config.queue.name, redisUrl: config.queue.redisUrl, job },
            openQueue ?? mod.openBullQueue,
          ),
        )
      },
      dispatch(job) {
        return import('../queue/dispatch.js').then((mod) =>
          mod.runGenVoraJob(job, handlers, { webhookBaseUrl: config.webhooks.baseUrl }),
        )
      },
      runWorker(options) {
        const signal = options?.signal
          ? AbortSignal.any([workerAbort.signal, options.signal])
          : workerAbort.signal
        return import('../worker/run.js').then((mod) =>
          mod.runWorker({
            redisUrl: config.queue.redisUrl ?? '',
            queueName: config.queue.name,
            webhookBaseUrl: config.webhooks.baseUrl,
            handlers,
            signal,
            log: options?.log,
          }),
        )
      },
    },
    resolveElevenLabsApiKey(call) {
      return resolveElevenLabsApiKey(config.elevenLabs.apiKey, call)
    },
    migrate: () => storage().then((store) => store.migrate()),
    migrateStatus: () => storage().then((store) => store.migrateStatus()),
    generationLogs: {
      createSucceeded: (entry) => storage().then((store) => store.generationLogs.createSucceeded(entry)),
      createSucceededForSubject: (subjectId, options) =>
        storage().then((store) => store.generationLogs.createSucceededForSubject(subjectId, options)),
      list: (query) => storage().then((store) => store.generationLogs.list(query)),
    },
    providerRequests: {
      recordAccepted: (entry) => storage().then((store) => store.providerRequests.recordAccepted(entry)),
      markSucceeded: (id) => storage().then((store) => store.providerRequests.markSucceeded(id)),
      markFailed: (id, error) => storage().then((store) => store.providerRequests.markFailed(id, error)),
    },
    close: async () => {
      workerAbort.abort()
      if (!session && !opening) return
      const store = await storage()
      await store.close()
    },
  }
}
