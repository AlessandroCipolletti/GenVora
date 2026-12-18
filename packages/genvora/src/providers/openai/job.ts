import { GENVORA_JOB, type GenVoraJob, type GenVoraJobHandler } from '../../queue/jobs.js'
import { GPT_5_4_MINI_MODEL_ID } from '../../registry/direct/openai-models.js'
import { openAiChatInputSchema, openAiReasoningEnabled } from '../../registry/direct/types.js'
import type { ProviderJobContext } from '../module.js'
import { completeOpenAiChat, type OpenAiChatRequest } from './chat.js'

const TERMINAL = new Set(['succeeded', 'failed', 'canceled', 'cancelled', 'skipped', 'error', 'failure'])

export function registerOpenAiJobs(
  ctx: ProviderJobContext,
  fetchImpl?: OpenAiChatRequest['fetchImpl'],
): void {
  const handler: GenVoraJobHandler = (job) => runOpenAiChat(ctx, job, fetchImpl)
  ctx.handlers.set(GENVORA_JOB.openaiChat, handler)
}

async function runOpenAiChat(
  ctx: ProviderJobContext,
  job: GenVoraJob,
  fetchImpl: OpenAiChatRequest['fetchImpl'],
): Promise<void> {
  const subjectId = job.data.subjectId
  const context = await ctx.ports.submissions.get(subjectId)
  if (TERMINAL.has(context.status.trim().toLowerCase())) return
  const featureId = context.featureId
  const parsed = openAiChatInputSchema.safeParse(context.input)
  if (!parsed.success || featureId !== 'gpt-5-4-mini') {
    await fail(ctx, subjectId, context.accountId, 'INPUT_INVALID', 'Stored generation input is invalid')
    return
  }
  const apiKey = resolveKey(ctx.config.openai.apiKey, job.data.apiKey)
  if (!apiKey) {
    await fail(ctx, subjectId, context.accountId, 'OPENAI_API_KEY_MISSING', 'OPENAI_API_KEY is not configured')
    return
  }
  await ctx.ports.submissions.markStatus(subjectId, 'running')
  try {
    const imageUrls = await imageUrlsFor(ctx, subjectId, parsed.data.referenceImageAssetIds ?? [])
    const result = await completeOpenAiChat({
      apiKey,
      model: GPT_5_4_MINI_MODEL_ID,
      prompt: parsed.data.prompt,
      reasoning: openAiReasoningEnabled(parsed.data),
      imageUrls,
      fetchImpl,
    })
    await ctx.ports.ingest.onProviderOutput({ subjectId, kind: 'text', text: result.text })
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

async function imageUrlsFor(ctx: ProviderJobContext, subjectId: string, mediaIds: readonly string[]): Promise<string[]> {
  const urls: string[] = []
  for (const mediaId of mediaIds) {
    const url = await ctx.ports.media.resolveUrl({ subjectId, mediaId, purpose: 'download' })
    urls.push(url)
  }
  return urls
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
