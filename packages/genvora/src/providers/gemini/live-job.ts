import { GENVORA_JOB, type GenVoraJob } from '../../queue/jobs.js'
import { bytesFromMediaRead } from '../../runtime/jobs/media-bytes.js'
import { GEMINI_LIVE_TRANSLATE_MODEL_ID, resolveTranslateAudioBcp47 } from '../../registry/direct/translate-audio.js'
import { getFeature } from '../../registry/index.js'
import type { ProviderJobContext } from '../module.js'
import type { GeminiLiveTranslateClient } from './live.js'

const TERMINAL = new Set(['succeeded', 'failed', 'canceled', 'cancelled', 'skipped', 'error', 'failure'])

export function registerGeminiLiveJob(
  ctx: ProviderJobContext,
  clientFor: (apiKey: string) => GeminiLiveTranslateClient,
): void {
  ctx.handlers.set(GENVORA_JOB.geminiLiveTranslate, (job) => runGeminiLiveTranslate(ctx, job, clientFor))
}

async function runGeminiLiveTranslate(
  ctx: ProviderJobContext,
  job: GenVoraJob,
  clientFor: (apiKey: string) => GeminiLiveTranslateClient,
): Promise<void> {
  const subjectId = job.data.subjectId
  const context = await ctx.ports.submissions.get(subjectId)
  if (TERMINAL.has(context.status.trim().toLowerCase())) return
  const feature = getFeature(context.featureId)
  if (!feature || feature.featureId !== 'translate-audio' || feature.executionRoute !== 'gemini_live_translate') {
    await fail(ctx, subjectId, context.accountId, 'INPUT_INVALID', 'Stored generation input is invalid')
    return
  }
  const parsed = feature.generationInputSchema.safeParse(context.input)
  if (!parsed.success) {
    await fail(ctx, subjectId, context.accountId, 'INPUT_INVALID', 'Stored generation input is invalid')
    return
  }
  const input = parsed.data as {
    audioAssetId: string
    targetLanguage: string
    echoTargetLanguage: boolean
    audioDurationSeconds?: number
  }
  const apiKey = resolveKey(ctx.config.gemini.apiKey, job.data.apiKey)
  if (!apiKey) {
    await fail(ctx, subjectId, context.accountId, 'GEMINI_API_KEY_MISSING', 'GEMINI_API_KEY is not configured')
    return
  }
  const targetLanguageCode = resolveTranslateAudioBcp47(input.targetLanguage)
  if (!targetLanguageCode) {
    await fail(ctx, subjectId, context.accountId, 'INPUT_INVALID', 'Unsupported target language')
    return
  }
  await ctx.ports.submissions.markStatus(subjectId, 'running')
  try {
    const opened = await ctx.ports.media.openRead({ subjectId, mediaId: input.audioAssetId })
    const sourceBytes = await bytesFromMediaRead(opened)
    const result = await clientFor(apiKey).translate({
      sourceBytes,
      sourceDurationSeconds: input.audioDurationSeconds,
      targetLanguageCode,
      echoTargetLanguage: input.echoTargetLanguage,
      model: GEMINI_LIVE_TRANSLATE_MODEL_ID,
    })
    if (result.wav.byteLength === 0) throw coded('PROVIDER_FAILED', 'Gemini Live translation returned empty audio')
    await ctx.ports.ingest.onProviderOutput({
      subjectId,
      kind: 'bytes',
      bytes: result.wav,
      contentType: 'audio/wav',
    })
    const store = await ctx.openStorage()
    await store.generationLogs.createSucceededForSubject(subjectId)
    await ctx.ports.submissions.markStatus(subjectId, 'succeeded')
  } catch (error) {
    const current = await ctx.ports.submissions.get(subjectId)
    const code = errorCode(error)
    if (!TERMINAL.has(current.status.trim().toLowerCase())) {
      await ctx.ports.submissions.markStatus(subjectId, 'failed', [{ code, message: publicMessage(error, apiKey) }])
    }
    await refund(ctx, subjectId, context.accountId, code)
    throw error
  }
}

function resolveKey(platformKey: string | undefined, callKey: string | undefined): string | undefined {
  const override = callKey?.trim()
  if (override) return override
  const platform = platformKey?.trim()
  return platform ? platform : undefined
}

async function fail(
  ctx: ProviderJobContext,
  subjectId: string,
  accountId: string,
  code: string,
  message: string,
): Promise<void> {
  await ctx.ports.submissions.markStatus(subjectId, 'failed', [{ code, message }])
  await refund(ctx, subjectId, accountId, code)
}

async function refund(ctx: ProviderJobContext, subjectId: string, accountId: string, reason: string): Promise<void> {
  const { refundRecordedDebit } = await import('../../runtime/billing.js')
  const store = await ctx.openStorage()
  await refundRecordedDebit({
    subjectId,
    accountId,
    reason,
    billing: ctx.ports.billing,
    callWithoutRow: true,
    debits: {
      findDebit: (id) => store.debits.get(id),
      markDebitRefunded: (id) => store.debits.markRefunded(id),
    },
  })
}

function errorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') return error.code
  return 'PROVIDER_FAILED'
}

function publicMessage(error: unknown, apiKey: string): string {
  const message = error instanceof Error ? error.message : 'PROVIDER_FAILED'
  const redacted = message.split(apiKey).join('[redacted]')
  return redacted.length > 500 ? `${redacted.slice(0, 500)}…` : redacted
}

function coded(code: string, message: string): Error {
  const error = new Error(message)
  Object.assign(error, { code })
  return error
}
