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
import type { GenVoraStorage } from '../storage/session.js'
import { resolveGenVoraConfig, type GenVoraConfigInput, type ResolvedGenVoraConfig } from './config.js'
import type { GenVoraPorts } from './ports.js'

/**
 * Importing this module does not open a database and does not migrate.
 * `autoMigrate` defaults to false. When true, the flag is stored and no migration runs.
 * `migrate()` applies SQL. Construction does not call it.
 * Submission does no provider I/O.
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

export type GenVora = {
  registry: GenVoraRegistry
  config: ResolvedGenVoraConfig
  ports: GenVoraPorts
  resolveElevenLabsApiKey: (call?: ElevenLabsCallCredentials) => string | undefined
  migrate: GenVoraStorage['migrate']
  migrateStatus: GenVoraStorage['migrateStatus']
  generationLogs: GenVoraStorage['generationLogs']
  providerRequests: GenVoraStorage['providerRequests']
  close: GenVoraStorage['close']
}

/**
 * Builds one GenVora instance from host config and ports.
 * Does not open a database, migrate, start a tunnel, or call a provider.
 * Pass `env` to fill gaps from a specific environment. The default is `configFromEnv()`.
 * Explicit fields on `input` override that environment.
 */
export function createGenVora(input?: GenVoraConfigInput, env?: NodeJS.ProcessEnv): GenVora {
  const resolved = resolveGenVoraConfig(input, env)
  const config = resolved.config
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
      if (!session && !opening) return
      const store = await storage()
      await store.close()
    },
  }
}
