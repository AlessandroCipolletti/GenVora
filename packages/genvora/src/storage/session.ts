import type { GenVoraPorts } from '../server/ports.js'
import { openDriver, type SqlDriver } from './driver.js'
import { GenVoraStorageError } from './errors.js'
import { createDebitStore, type DebitStore } from './debits.js'
import { createGenerationLogStore } from './generation-logs.js'
import { readMigrationStatus, runMigrations } from './migrations.js'
import { createProviderRequestStore } from './provider-requests.js'
import { createSplitStateStore } from './split-state.js'
import type {
  CreateSucceededLogInput,
  GenerationLog,
  GenerationLogPage,
  ListGenerationLogsQuery,
  MigrationStatus,
  ProviderRequest,
  ProviderRequestError,
  RecordAcceptedInput,
  SaveSplitStateInput,
  SplitState,
  SucceededForSubjectOptions,
} from './types.js'

export type { DebitStore }

export type GenVoraStorage = {
  migrate(): Promise<MigrationStatus>
  migrateStatus(): Promise<MigrationStatus>
  generationLogs: {
    createSucceeded(input: CreateSucceededLogInput): Promise<GenerationLog>
    createSucceededForSubject(
      subjectId: string,
      options?: SucceededForSubjectOptions,
    ): Promise<GenerationLog | null>
    list(query: ListGenerationLogsQuery): Promise<GenerationLogPage>
  }
  providerRequests: {
    recordAccepted(input: RecordAcceptedInput): Promise<ProviderRequest>
    findByRequestIds(subjectId: string, requestIds: readonly string[]): Promise<ProviderRequest | null>
    markSucceeded(id: string): Promise<ProviderRequest>
    markFailed(id: string, error?: ProviderRequestError): Promise<ProviderRequest>
  }
  debits: DebitStore
  splitState: {
    get(subjectId: string): Promise<SplitState | null>
    save(input: SaveSplitStateInput): Promise<SplitState>
    recordChunkUrl(subjectId: string, chunkIndex: number, url: string): Promise<SplitState | null>
    assignRequestChunk(subjectId: string, requestId: string, chunkIndex: number): Promise<SplitState | null>
  }
  close(): Promise<void>
}

/**
 * Opens the host database only when migrate, migrateStatus, or a log write runs.
 * Construction of this object does not connect and does not migrate.
 */
export function createStorageSession(input: { databaseUrl: string; ports: GenVoraPorts }): GenVoraStorage {
  let driver: SqlDriver | undefined
  let opening: Promise<SqlDriver> | undefined
  let tail: Promise<unknown> = Promise.resolve()

  function run<T>(fn: () => Promise<T>): Promise<T> {
    const next = tail.then(fn, fn)
    tail = next.then(
      () => undefined,
      () => undefined,
    )
    return next
  }

  async function open(): Promise<SqlDriver> {
    if (driver) return driver
    if (!opening) {
      opening = openDriver(input.databaseUrl).then((opened) => {
        driver = opened
        return opened
      })
    }
    return opening
  }

  async function requireMigrated(): Promise<SqlDriver> {
    const db = await open()
    const status = await readMigrationStatus(db)
    if (!status.migrated) {
      throw new GenVoraStorageError('NOT_MIGRATED', 'Call migrate() before using generation logs')
    }
    return db
  }

  const logs = createGenerationLogStore({ db: requireMigrated, ports: input.ports })
  const requests = createProviderRequestStore({ db: requireMigrated })
  const debits = createDebitStore({ db: requireMigrated })
  const splits = createSplitStateStore({ db: requireMigrated })

  return {
    migrate: () => run(async () => runMigrations(await open())),
    migrateStatus: () => run(async () => readMigrationStatus(await open())),
    generationLogs: {
      createSucceeded: (entry) => run(() => logs.createSucceeded(entry)),
      createSucceededForSubject: (subjectId, options) => run(() => logs.createSucceededForSubject(subjectId, options)),
      list: (query) => run(() => logs.list(query)),
    },
    providerRequests: {
      recordAccepted: (entry) => run(() => requests.recordAccepted(entry)),
      findByRequestIds: (subjectId, requestIds) => run(() => requests.findByRequestIds(subjectId, requestIds)),
      markSucceeded: (id) => run(() => requests.markSucceeded(id)),
      markFailed: (id, error) => run(() => requests.markFailed(id, error)),
    },
    debits: {
      get: (subjectId) => run(() => debits.get(subjectId)),
      save: (entry) => run(() => debits.save(entry)),
      markRefunded: (subjectId) => run(() => debits.markRefunded(subjectId)),
    },
    splitState: {
      get: (subjectId) => run(() => splits.get(subjectId)),
      save: (entry) => run(() => splits.save(entry)),
      recordChunkUrl: (subjectId, chunkIndex, url) => run(() => splits.recordChunkUrl(subjectId, chunkIndex, url)),
      assignRequestChunk: (subjectId, requestId, chunkIndex) =>
        run(() => splits.assignRequestChunk(subjectId, requestId, chunkIndex)),
    },
    close: () =>
      run(async () => {
        opening = undefined
        const current = driver
        driver = undefined
        if (current) await current.close()
      }),
  }
}
