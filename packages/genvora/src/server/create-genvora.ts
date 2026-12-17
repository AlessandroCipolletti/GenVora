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
import { GENVORA_JOB, type GenVoraJob, type GenVoraJobHandler } from '../queue/jobs.js'
import type { FalClient } from '../providers/fal/fal.service.js'
import { registerElevenLabsJobs } from '../runtime/jobs/register.js'
import { runPrepJob } from '../runtime/prep/handlers.js'
import { refundRecordedDebit } from '../runtime/billing.js'
import { logSubmissionEvent } from '../runtime/log.js'
import type { ProcessSubmissionResult } from '../runtime/submit-orchestrator.js'
import { falWebhookUrl } from '../runtime/webhooks.js'
import type { GenVoraStorage } from '../storage/session.js'
import { resolveGenVoraConfig, type GenVoraConfigInput, type ResolvedGenVoraConfig } from './config.js'
import type { GenVoraPorts } from './ports.js'

/**
 * Importing this module does not open a database and does not migrate.
 * `autoMigrate` defaults to false. When true, the flag is stored and no migration runs.
 * `migrate()` applies SQL. Construction does not call it.
 * Construction does not call a provider. `submissions.process` submits a pending Fal subject.
 * Construction does not connect to Redis. `jobs.enqueue` and `jobs.runWorker` do.
 */

export type { ProcessSubmissionResult, PrepKind } from '../runtime/submit-orchestrator.js'

export type SubmissionProcessOptions = {
  openQueue?: GenVoraQueueOpener
  /** Optional Fal webhook `chunk` query value. */
  chunk?: number
  /** Prep already wrote media ids. With `chunk`, submit that chunk and skip another prep decision. */
  prepared?: boolean
  videoMediaId?: string
  audioMediaId?: string
  log?: (event: string, fields: Record<string, string>) => void
}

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
  splitState: GenVoraStorage['splitState']
  submissions: {
    process(subjectId: string, options?: SubmissionProcessOptions): Promise<ProcessSubmissionResult>
  }
  /**
   * Same call as `submissions.process`.
   * Older notes name this `submitProviderRequest`. There is no second submit function.
   */
  submitProviderRequest(
    subjectId: string,
    options?: SubmissionProcessOptions,
  ): Promise<ProcessSubmissionResult>
  /**
   * Refunds the launch debit once.
   * A missing debit row still calls the port unless `callWithoutRow` is false.
   */
  refundLaunchDebit(
    subjectId: string,
    accountId: string,
    reason: string,
    options?: { callWithoutRow?: boolean },
  ): Promise<void>
  webhooks: {
    falUrl(subjectId: string, options?: { chunk?: number }): string
  }
  fal: {
    readonly mockMode: boolean
    lastMockSubmission(): ReturnType<FalClient['lastMockSubmission']>
  }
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
  let falClient: FalClient | undefined
  let submissionLog = logSubmissionEvent

  async function falReady(): Promise<FalClient> {
    if (!falClient) {
      const mod = await import('../providers/fal/fal.service.js')
      falClient = mod.createFalClient({
        apiKey: config.fal.apiKey,
        mockMode: config.fal.mockMode,
        log: (event, fields) => submissionLog(event, fields),
      })
    }
    return falClient
  }

  async function processSubject(
    subjectId: string,
    options?: SubmissionProcessOptions,
  ): Promise<ProcessSubmissionResult> {
    submissionLog = options?.log ?? logSubmissionEvent
    const [{ processSubmission }, queue] = await Promise.all([
      import('../runtime/submit-orchestrator.js'),
      import('../queue/enqueue.js'),
    ])
    return processSubmission({
      subjectId,
      submissions: resolved.ports.submissions,
      media: resolved.ports.media,
      billing: resolved.ports.billing,
      fal: await falReady(),
      mockMode: config.fal.mockMode,
      webhookBaseUrl: config.webhooks.baseUrl,
      webhookSecret: config.webhooks.secret,
      chunk: options?.chunk,
      prepared: options?.prepared,
      videoMediaId: options?.videoMediaId,
      audioMediaId: options?.audioMediaId,
      log: submissionLog,
      recordAccepted: (entry) => storage().then((store) => store.providerRequests.recordAccepted(entry)),
      debits: {
        findDebit: (id) => storage().then((store) => store.debits.get(id)),
        saveDebit: (entry) => storage().then((store) => store.debits.save(entry)),
        markDebitRefunded: (id) => storage().then((store) => store.debits.markRefunded(id)),
      },
      rememberChunkRequest: (requestId, chunkIndex) =>
        storage().then((store) => store.splitState.assignRequestChunk(subjectId, requestId, chunkIndex).then(() => undefined)),
      enqueue: (job) =>
        queue.enqueueGenVoraJob(
          { queueName: config.queue.name, redisUrl: config.queue.redisUrl, job },
          options?.openQueue ?? queue.openBullQueue,
        ),
    })
  }

  function prepDeps() {
    return {
      ports: resolved.ports,
      openStorage: storage,
      enqueue: (job: GenVoraJob) =>
        import('../queue/enqueue.js').then((queue) =>
          queue.enqueueGenVoraJob(
            { queueName: config.queue.name, redisUrl: config.queue.redisUrl, job },
            queue.openBullQueue,
          ),
        ),
      log: (event: string, fields: Record<string, string>) => submissionLog(event, fields),
    }
  }

  handlers.set(GENVORA_JOB.falSubmit, async (job) => {
    await processSubject(job.data.subjectId, {
      chunk: job.data.chunk,
      prepared: job.data.prepared,
      videoMediaId: job.data.videoMediaId,
      audioMediaId: job.data.audioMediaId,
    })
  })
  for (const name of [
    GENVORA_JOB.prepFitVideo,
    GENVORA_JOB.prepSplitVideo,
    GENVORA_JOB.prepNormalize,
    GENVORA_JOB.prepChunk,
    GENVORA_JOB.prepConcatVideo,
  ]) {
    handlers.set(name, (job) => runPrepJob(prepDeps(), job))
  }

  registerElevenLabsJobs(handlers, {
    platformKey: config.elevenLabs.apiKey,
    dialogueModelId: config.elevenLabs.dialogueModelId,
    ports: resolved.ports,
    openStorage: storage,
    log: (event, fields) => submissionLog(event, fields),
  })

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
      findByRequestIds: (subjectId, requestIds) =>
        storage().then((store) => store.providerRequests.findByRequestIds(subjectId, requestIds)),
      markSucceeded: (id) => storage().then((store) => store.providerRequests.markSucceeded(id)),
      markFailed: (id, error) => storage().then((store) => store.providerRequests.markFailed(id, error)),
    },
    splitState: {
      get: (subjectId) => storage().then((store) => store.splitState.get(subjectId)),
      save: (entry) => storage().then((store) => store.splitState.save(entry)),
      recordChunkUrl: (subjectId, chunkIndex, url) =>
        storage().then((store) => store.splitState.recordChunkUrl(subjectId, chunkIndex, url)),
      assignRequestChunk: (subjectId, requestId, chunkIndex) =>
        storage().then((store) => store.splitState.assignRequestChunk(subjectId, requestId, chunkIndex)),
    },
    submissions: {
      process: processSubject,
    },
    submitProviderRequest: processSubject,
    async refundLaunchDebit(subjectId, accountId, reason, options) {
      const store = await storage()
      await refundRecordedDebit({
        subjectId,
        accountId,
        reason,
        billing: resolved.ports.billing,
        callWithoutRow: options?.callWithoutRow !== false,
        debits: {
          findDebit: (id) => store.debits.get(id),
          markDebitRefunded: (id) => store.debits.markRefunded(id),
        },
      })
    },
    webhooks: {
      falUrl(subjectId, options) {
        return falWebhookUrl({
          baseUrl: config.webhooks.baseUrl,
          subjectId,
          token: config.webhooks.secret,
          chunk: options?.chunk,
          allowMissingBase: config.fal.mockMode,
        })
      },
    },
    fal: {
      get mockMode() {
        return config.fal.mockMode
      },
      lastMockSubmission() {
        return falClient?.lastMockSubmission() ?? null
      },
    },
    close: async () => {
      workerAbort.abort()
      if (!session && !opening) return
      const store = await storage()
      await store.close()
    },
  }
}
