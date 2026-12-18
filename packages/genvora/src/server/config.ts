import { z } from 'zod'
import { DEFAULT_QUEUE_NAME } from '../queue/names.js'
import type { ProviderModule } from '../providers/module.js'
import type { GenVoraPorts } from './ports.js'

/**
 * Importing this module does not open a database and does not migrate.
 * This module is the only place that reads `process.env`, and only when `configFromEnv`, `currentEnv`, or `tunnelSettingsFromEnv` is called.
 */

/**
 * Platform Fal key (`FAL_KEY`). Optional. The parent may omit it.
 * Missing FAL_KEY is not an error at construct time, so a registry-only consumer can construct without keys.
 * doctor (step 11) reports missing keys. Fal submit (step 06) is when a missing Fal key fails.
 */
export type FalSettings = {
  apiKey?: string
  /** True only when `FAL_MOCK_MODE=true`. Step 06 implements the mock. */
  mockMode: boolean
}

/**
 * Platform ElevenLabs key (`ELEVENLABS_API_KEY`). Optional. The parent may omit it.
 * A missing key fails the ElevenLabs job, not construction. A per-call key overrides it.
 */
export type ElevenLabsSettings = {
  apiKey?: string
  dialogueModelId?: string
}

/**
 * Platform OpenAI key (`OPENAI_API_KEY`). Optional. The parent may omit it.
 * A missing key fails the OpenAI job, not construction. A per-call key overrides it.
 */
export type OpenAiSettings = {
  apiKey?: string
  /** `OPENAI_TRANSCRIPTION_MODEL`. Caption transcription uses `whisper-1` when this is empty. */
  transcriptionModel?: string
}

/**
 * Platform Anthropic key (`ANTHROPIC_API_KEY`). Optional. The parent may omit it.
 * A missing key fails the Anthropic job, not construction. A per-call key overrides it.
 */
export type AnthropicSettings = {
  apiKey?: string
}

/**
 * Platform Gemini key (`GEMINI_API_KEY`). Optional. The parent may omit it.
 * A missing key fails the Gemini job, not construction. A per-call key overrides it.
 */
export type GeminiSettings = {
  apiKey?: string
}

export type WebhookSettings = {
  baseUrl?: string
  secret?: string
  /**
   * When true, `POST /api/webhook/fal/:subjectId` is accepted in addition to
   * `{basePath}/webhook/fal/:subjectId`. Default base path is `/genvora`.
   */
  legacyFalPath: boolean
}

export type QueueSettings = {
  redisUrl?: string
  /** Defaults to `genvora` when omitted. */
  name: string
}

/**
 * Parent ngrok settings. Stored only.
 * This step does not start ngrok, does not open a tunnel, and does not print the authtoken.
 * Step 07 owns the tunnel.
 * A tunnel is allowed only when ENABLE_NGROK=1, WEBHOOK_BASE_URL is empty, no matching tunnel is already on the local agent, and SKIP_TUNNELS is not 1.
 */
export type NgrokSettings = {
  /** `NGROK_AUTHTOKEN`. Never print this value. */
  authToken?: string
  /** True only when `ENABLE_NGROK=1`. */
  enabled: boolean
  /** `NGROK_CUSTOM_DOMAIN`. */
  customDomain?: string
  /** True only when `SKIP_TUNNELS=1`. */
  skipTunnels: boolean
}

export type GenVoraConfigInput = {
  storage?: { databaseUrl?: string }
  fal?: { apiKey?: string; mockMode?: boolean }
  elevenLabs?: { apiKey?: string; dialogueModelId?: string }
  openai?: { apiKey?: string; transcriptionModel?: string }
  anthropic?: { apiKey?: string }
  gemini?: { apiKey?: string }
  /**
   * Provider modules this instance loads. Omitted or empty is valid.
   * The instance lists and runs only these modules. `genvora/all` passes every provider.
   */
  providers?: readonly ProviderModule[]
  webhooks?: { baseUrl?: string; secret?: string; legacyFalPath?: boolean }
  queue?: { redisUrl?: string; name?: string }
  /**
   * Defaults to false. When true, the flag is stored and no migration runs.
   * The host calls `migrate()` when it wants `genvora_*` tables.
   */
  autoMigrate?: boolean
  ngrok?: {
    authToken?: string
    enabled?: boolean
    customDomain?: string
    skipTunnels?: boolean
  }
  ports: GenVoraPorts
}

export type ResolvedGenVoraConfig = {
  storage: { databaseUrl: string }
  fal: FalSettings
  elevenLabs: ElevenLabsSettings
  openai: OpenAiSettings
  anthropic: AnthropicSettings
  gemini: GeminiSettings
  webhooks: WebhookSettings
  queue: QueueSettings
  autoMigrate: boolean
  ngrok: NgrokSettings
}

export type GenVoraEnvConfig = {
  storage?: { databaseUrl: string }
  fal: { apiKey?: string; mockMode: boolean }
  elevenLabs: { apiKey?: string; dialogueModelId?: string }
  openai: { apiKey?: string; transcriptionModel?: string }
  anthropic: { apiKey?: string }
  gemini: { apiKey?: string }
  webhooks: { baseUrl?: string; secret?: string }
  queue: { redisUrl?: string }
  ngrok: NgrokSettings
}

export type ConfigIssue = {
  path: string
  message: string
}

export class GenVoraConfigError extends Error {
  readonly code = 'INVALID_CONFIG' as const
  readonly issues: readonly ConfigIssue[]

  constructor(issues: readonly ConfigIssue[]) {
    super(
      issues.length > 0
        ? issues.map((issue) => `${issue.path}: ${issue.message}`).join('; ')
        : 'INVALID_CONFIG',
    )
    this.name = 'GenVoraConfigError'
    this.issues = issues
  }
}

const portFn = z.custom<(...args: never[]) => unknown>(
  (value) => typeof value === 'function',
  'Expected a function',
)

const resolvedSchema = z.object({
  storage: z.object({
    databaseUrl: z.string().min(1),
  }),
  fal: z.object({
    apiKey: z.string().optional(),
    mockMode: z.boolean(),
  }),
  elevenLabs: z.object({
    apiKey: z.string().optional(),
    dialogueModelId: z.string().optional(),
  }),
  openai: z.object({
    apiKey: z.string().optional(),
    transcriptionModel: z.string().optional(),
  }),
  anthropic: z.object({
    apiKey: z.string().optional(),
  }),
  gemini: z.object({
    apiKey: z.string().optional(),
  }),
  webhooks: z.object({
    baseUrl: z.string().optional(),
    secret: z.string().optional(),
    legacyFalPath: z.boolean(),
  }),
  queue: z.object({
    redisUrl: z.string().optional(),
    name: z.string().min(1),
  }),
  autoMigrate: z.boolean(),
  ngrok: z.object({
    authToken: z.string().optional(),
    enabled: z.boolean(),
    customDomain: z.string().optional(),
    skipTunnels: z.boolean(),
  }),
  ports: z.object({
    media: z.object({
      resolveUrl: portFn,
      openRead: portFn,
      probe: portFn,
      putTemp: portFn,
      transform: z
        .object({
          applyAudioSpeed: portFn.optional(),
          muxAudioOntoVideo: portFn.optional(),
          extractAudio: portFn.optional(),
          fitVideo: portFn.optional(),
          splitVideo: portFn.optional(),
          trimMedia: portFn.optional(),
          splitAudio: portFn.optional(),
          concatVideo: portFn.optional(),
          crossfadeAudio: portFn.optional(),
        })
        .optional(),
      readText: portFn.optional(),
    }),
    submissions: z.object({
      get: portFn,
      markStatus: portFn,
      appendProviderRequestId: portFn,
      replaceInput: portFn,
    }),
    billing: z.object({
      tryDebitWithAutoTopUp: portFn,
      refund: portFn,
    }),
    ingest: z.object({
      onProviderOutput: portFn,
    }),
    promptRewrite: z
      .object({
        rewrite: portFn,
      })
      .optional(),
  }),
})

function pick<T>(explicit: T | undefined, fallback: T | undefined): T | undefined {
  return explicit !== undefined ? explicit : fallback
}

function presentString(value: string | undefined): string | undefined {
  return value === undefined ? undefined : value
}

/**
 * Reads provider and tunnel settings from the environment.
 * Importing the package does not call it. `tunnelSettingsFromEnv` is the other reader in this module.
 * Explicit `createGenVora` fields override these values. Omitted fields are filled from here.
 */
export function configFromEnv(env?: NodeJS.ProcessEnv): GenVoraEnvConfig {
  const source = env ?? process.env
  const databaseUrl = presentString(source.GENVORA_DATABASE_URL)
  return {
    ...(databaseUrl !== undefined ? { storage: { databaseUrl } } : {}),
    fal: {
      apiKey: presentString(source.FAL_KEY),
      mockMode: source.FAL_MOCK_MODE === 'true',
    },
    elevenLabs: {
      apiKey: presentString(source.ELEVENLABS_API_KEY),
      dialogueModelId: presentString(source.ELEVENLABS_DIALOGUE_MODEL_ID),
    },
    openai: {
      apiKey: presentString(source.OPENAI_API_KEY),
      transcriptionModel: presentString(source.OPENAI_TRANSCRIPTION_MODEL),
    },
    anthropic: {
      apiKey: presentString(source.ANTHROPIC_API_KEY),
    },
    gemini: {
      apiKey: presentString(source.GEMINI_API_KEY),
    },
    webhooks: {
      baseUrl: presentString(source.WEBHOOK_BASE_URL),
      secret: presentString(source.WEBHOOK_SECRET),
    },
    queue: {
      redisUrl: presentString(source.REDIS_URL),
    },
    ngrok: {
      authToken: presentString(source.NGROK_AUTHTOKEN),
      enabled: source.ENABLE_NGROK === '1',
      customDomain: presentString(source.NGROK_CUSTOM_DOMAIN),
      skipTunnels: source.SKIP_TUNNELS === '1',
    },
  }
}

/** Process environment. Other modules call this so they do not read `process.env` themselves. */
export function currentEnv(): NodeJS.ProcessEnv {
  return process.env
}

/** Env slice for the tunnel decision. `process.env` is read here, not by the tunnel module. */
export function tunnelSettingsFromEnv(env?: NodeJS.ProcessEnv): {
  baseUrl: string
  ngrokEnabled: boolean
  skipTunnels: boolean
  mockMode: boolean
  customDomain: string
  authToken?: string
  localPort: string
  env: NodeJS.ProcessEnv
} {
  const source = env ?? process.env
  const fromEnv = configFromEnv(source)
  const localPort = (source.API_PORT ?? source.PORT ?? '3006').trim() || '3006'
  return {
    baseUrl: (fromEnv.webhooks.baseUrl ?? '').trim().replace(/\/+$/, ''),
    ngrokEnabled: fromEnv.ngrok.enabled,
    skipTunnels: fromEnv.ngrok.skipTunnels,
    mockMode: fromEnv.fal.mockMode,
    customDomain: (fromEnv.ngrok.customDomain ?? '').trim(),
    authToken: fromEnv.ngrok.authToken,
    localPort,
    env: source,
  }
}

export function resolveGenVoraConfig(
  input: Partial<GenVoraConfigInput> | undefined,
  env?: NodeJS.ProcessEnv,
): { config: ResolvedGenVoraConfig; ports: GenVoraPorts } {
  const source = input ?? {}
  const fromEnv = configFromEnv(env)
  const queueName = source.queue?.name
  const candidate = {
    storage: {
      databaseUrl: pick(source.storage?.databaseUrl, fromEnv.storage?.databaseUrl),
    },
    fal: {
      apiKey: pick(source.fal?.apiKey, fromEnv.fal.apiKey),
      mockMode: pick(source.fal?.mockMode, fromEnv.fal.mockMode) ?? false,
    },
    elevenLabs: {
      apiKey: pick(source.elevenLabs?.apiKey, fromEnv.elevenLabs.apiKey),
      dialogueModelId: pick(source.elevenLabs?.dialogueModelId, fromEnv.elevenLabs.dialogueModelId),
    },
    openai: {
      apiKey: pick(source.openai?.apiKey, fromEnv.openai.apiKey),
      transcriptionModel: pick(source.openai?.transcriptionModel, fromEnv.openai.transcriptionModel),
    },
    anthropic: {
      apiKey: pick(source.anthropic?.apiKey, fromEnv.anthropic.apiKey),
    },
    gemini: {
      apiKey: pick(source.gemini?.apiKey, fromEnv.gemini.apiKey),
    },
    webhooks: {
      baseUrl: pick(source.webhooks?.baseUrl, fromEnv.webhooks.baseUrl),
      secret: pick(source.webhooks?.secret, fromEnv.webhooks.secret),
      legacyFalPath: source.webhooks?.legacyFalPath ?? false,
    },
    queue: {
      redisUrl: pick(source.queue?.redisUrl, fromEnv.queue.redisUrl),
      name: queueName !== undefined && queueName.length > 0 ? queueName : DEFAULT_QUEUE_NAME,
    },
    autoMigrate: source.autoMigrate ?? false,
    ngrok: {
      authToken: pick(source.ngrok?.authToken, fromEnv.ngrok.authToken),
      enabled: pick(source.ngrok?.enabled, fromEnv.ngrok.enabled) ?? false,
      customDomain: pick(source.ngrok?.customDomain, fromEnv.ngrok.customDomain),
      skipTunnels: pick(source.ngrok?.skipTunnels, fromEnv.ngrok.skipTunnels) ?? false,
    },
    ports: source.ports,
  }
  const parsed = resolvedSchema.safeParse(candidate)
  if (!parsed.success) {
    throw new GenVoraConfigError(
      parsed.error.issues.map((issue) => ({
        path: issue.path.map(String).join('.') || '(root)',
        message: issue.message,
      })),
    )
  }
  if (source.ports === undefined) {
    throw new GenVoraConfigError([{ path: 'ports', message: 'Required' }])
  }
  return {
    config: {
      storage: parsed.data.storage,
      fal: parsed.data.fal,
      elevenLabs: parsed.data.elevenLabs,
      openai: parsed.data.openai,
      anthropic: parsed.data.anthropic,
      gemini: parsed.data.gemini,
      webhooks: parsed.data.webhooks,
      queue: parsed.data.queue,
      autoMigrate: parsed.data.autoMigrate,
      ngrok: parsed.data.ngrok,
    },
    ports: source.ports,
  }
}
