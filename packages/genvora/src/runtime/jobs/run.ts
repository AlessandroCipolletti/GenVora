import { refundRecordedDebit } from '../billing.js'
import { getFeature } from '../../registry/index.js'
import {
  MediaTransformUnavailableError,
  PromptRewriteUnavailableError,
  type GenVoraPorts,
} from '../../server/ports.js'
import type { GenVoraStorage } from '../../storage/session.js'
import type { GenVoraJob } from '../../queue/jobs.js'
import {
  errorCodeFromElevenLabsFailure,
  type ElevenLabsCredentialSource,
} from '../../providers/elevenlabs/elevenlabsErrorClassification.js'
import { ElevenLabsHttpError } from '../../providers/elevenlabs/elevenlabsHttpRetry.js'
import type { ElevenLabsRetryLogger } from '../../providers/elevenlabs/elevenlabsHttpRetry.js'

const TERMINAL = new Set(['succeeded', 'failed', 'canceled', 'cancelled', 'skipped', 'error', 'failure'])

export type ElevenLabsDeps = {
  platformKey?: string
  dialogueModelId?: string
  ports: GenVoraPorts
  openStorage: () => Promise<GenVoraStorage>
  log: (event: string, fields: Record<string, string>) => void
}

export type ElevenLabsAttempt = {
  subjectId: string
  apiKey: string
  credentialSource: ElevenLabsCredentialSource
  input: Record<string, unknown>
  deps: ElevenLabsDeps
  logger: ElevenLabsRetryLogger
}

export type ElevenLabsOutput =
  | { kind: 'bytes'; bytes: Uint8Array; contentType: string; modelId: string; requestId: string }
  | { kind: 'text'; text: string; modelId: string; requestId: string }

/**
 * Loads the submission, calls the operation, then ingests.
 * The success log is written only after ingest returns.
 * A terminal submission is left alone so a worker retry does not call ElevenLabs again.
 */
export async function withElevenLabsJob(
  deps: ElevenLabsDeps,
  job: GenVoraJob,
  expectedFeatureId: string,
  jobSchema: { parse(data: unknown): { subjectId: string; apiKey?: string } },
  run: (attempt: ElevenLabsAttempt) => Promise<ElevenLabsOutput>,
): Promise<void> {
  const parsedJob = jobSchema.parse(job.data)
  const subjectId = parsedJob.subjectId
  const context = await deps.ports.submissions.get(subjectId)
  if (TERMINAL.has(context.status.trim().toLowerCase())) return

  const feature = getFeature(context.featureId)
  if (!feature || feature.featureId !== expectedFeatureId) {
    await failBeforeProvider(deps, subjectId, context.accountId, 'UNKNOWN_FEATURE', 'Feature does not match this job')
    return
  }

  const parsed = feature.generationInputSchema.safeParse(context.input)
  if (!parsed.success) {
    await failBeforeProvider(deps, subjectId, context.accountId, 'INPUT_INVALID', 'Stored generation input is invalid')
    return
  }

  const apiKey = resolveCallApiKey(deps.platformKey, parsedJob.apiKey)
  if (!apiKey) {
    await failBeforeProvider(
      deps,
      subjectId,
      context.accountId,
      'ELEVENLABS_API_KEY_MISSING',
      'ELEVENLABS_API_KEY is not configured',
    )
    return
  }

  const credentialSource: ElevenLabsCredentialSource = parsedJob.apiKey ? 'workspace_integration' : 'platform'
  await deps.ports.submissions.markStatus(subjectId, 'running')
  const logger = retryLogger(deps, subjectId)

  try {
    const result = await run({
      subjectId,
      apiKey,
      credentialSource,
      input: parsed.data as Record<string, unknown>,
      deps,
      logger,
    })
    await deliver(deps, subjectId, result)
  } catch (error) {
    const current = await deps.ports.submissions.get(subjectId)
    if (!TERMINAL.has(current.status.trim().toLowerCase())) {
      const code = failureCode(error, credentialSource)
      await deps.ports.submissions.markStatus(subjectId, 'failed', [
        { code, message: publicMessage(error, apiKey) },
      ])
    }
    await refundIfDebited(deps, subjectId, context.accountId, failureCode(error, credentialSource))
    throw error
  }
}

async function failBeforeProvider(
  deps: ElevenLabsDeps,
  subjectId: string,
  accountId: string,
  code: string,
  message: string,
): Promise<void> {
  await deps.ports.submissions.markStatus(subjectId, 'failed', [{ code, message }])
  await refundIfDebited(deps, subjectId, accountId, code)
}

async function refundIfDebited(
  deps: ElevenLabsDeps,
  subjectId: string,
  accountId: string,
  reason: string,
): Promise<void> {
  const store = await deps.openStorage()
  await refundRecordedDebit({
    subjectId,
    accountId,
    reason,
    billing: deps.ports.billing,
    debits: {
      findDebit: (id) => store.debits.get(id),
      markDebitRefunded: (id) => store.debits.markRefunded(id),
    },
  })
}

/**
 * Records the provider request, then ingests.
 * If ingest throws, the request is marked failed, the stored debit is refunded once, and the success log is not written.
 */
async function deliver(deps: ElevenLabsDeps, subjectId: string, result: ElevenLabsOutput): Promise<void> {
  const store = await deps.openStorage()
  const request = await store.providerRequests.recordAccepted({
    subjectId,
    provider: 'elevenlabs',
    modelId: result.modelId,
    requestId: result.requestId,
    gatewayRequestId: null,
    chunkIndex: null,
  })
  await deps.ports.submissions.appendProviderRequestId(subjectId, result.requestId)
  try {
    if (result.kind === 'text') {
      await deps.ports.ingest.onProviderOutput({
        subjectId,
        kind: 'text',
        text: result.text,
      })
    } else {
      await deps.ports.media.putTemp({
        subjectId,
        bytes: result.bytes,
        contentType: result.contentType,
      })
      await deps.ports.ingest.onProviderOutput({
        subjectId,
        kind: 'bytes',
        bytes: result.bytes,
        contentType: result.contentType,
      })
    }
  } catch (error) {
    await store.providerRequests.markFailed(request.id, { code: 'INGEST_FAILED', message: 'INGEST_FAILED' })
    await deps.ports.submissions.markStatus(subjectId, 'failed', [
      { code: 'INGEST_FAILED', message: 'INGEST_FAILED' },
    ])
    const ingestError = new Error('INGEST_FAILED')
    Object.assign(ingestError, { code: 'INGEST_FAILED', cause: error })
    throw ingestError
  }
  await store.providerRequests.markSucceeded(request.id)
  await store.generationLogs.createSucceededForSubject(subjectId)
  await deps.ports.submissions.markStatus(subjectId, 'succeeded')
}

function failureCode(error: unknown, credentialSource: ElevenLabsCredentialSource): string {
  if (error instanceof MediaTransformUnavailableError || error instanceof PromptRewriteUnavailableError) {
    return error.code
  }
  const classified = errorCodeFromElevenLabsFailure(error, credentialSource)
  if (classified) return classified
  if (error instanceof ElevenLabsHttpError) return 'ELEVENLABS_REQUEST_FAILED'
  if (error !== null && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    return error.code
  }
  return 'ELEVENLABS_REQUEST_FAILED'
}

function publicMessage(error: unknown, apiKey: string): string {
  const message = error instanceof Error ? error.message : 'ElevenLabs request failed'
  const redacted = message.split(apiKey).join('[redacted]')
  return redacted.length > 500 ? `${redacted.slice(0, 500)}…` : redacted
}

function retryLogger(deps: ElevenLabsDeps, subjectId: string): ElevenLabsRetryLogger {
  return {
    warn(message, meta) {
      const fields: Record<string, string> = { subjectId }
      if (meta) {
        for (const [key, value] of Object.entries(meta)) {
          if (key.toLowerCase().includes('apikey') || key.toLowerCase().includes('secret')) continue
          fields[key] = typeof value === 'string' ? value : JSON.stringify(value)
        }
      }
      deps.log(message, fields)
    },
  }
}

/** Per-call key wins. The platform key is `ELEVENLABS_API_KEY` from config. Neither is written here. */
function resolveCallApiKey(platformKey: string | undefined, callKey: string | undefined): string | undefined {
  const override = callKey?.trim()
  if (override) return override
  const platform = platformKey?.trim()
  return platform ? platform : undefined
}

export function textField(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function numberField(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function booleanField(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}
