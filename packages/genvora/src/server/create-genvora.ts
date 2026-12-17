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
import { resolveGenVoraConfig, type GenVoraConfigInput, type ResolvedGenVoraConfig } from './config.js'
import type { GenVoraPorts } from './ports.js'

/**
 * Importing this module does not open a database and does not migrate.
 * `autoMigrate` defaults to false. When true, the flag is stored and no migration runs. Step 04 owns SQL.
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
  return {
    registry,
    config,
    ports: resolved.ports,
    resolveElevenLabsApiKey(call) {
      return resolveElevenLabsApiKey(config.elevenLabs.apiKey, call)
    },
  }
}
