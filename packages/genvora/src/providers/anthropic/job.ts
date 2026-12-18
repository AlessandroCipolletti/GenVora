import { GENVORA_JOB, type GenVoraJob } from '../../queue/jobs.js'
import {
  ANTHROPIC_CHAT_MODELS,
  ANTHROPIC_MAX_IMAGE_FILE_BYTES,
  anthropicMaxOutputTokens,
  anthropicReasoningEnabled,
} from '../../registry/direct/anthropic-models.js'
import { getFeature } from '../../registry/index.js'
import type { ProviderJobContext } from '../module.js'
import { anthropicImageMediaType, completeAnthropicMessages, type AnthropicMessagesRequest } from './messages.js'

const TERMINAL = new Set(['succeeded', 'failed', 'canceled', 'cancelled', 'skipped', 'error', 'failure'])

export function registerAnthropicJobs(
  ctx: ProviderJobContext,
  fetchImpl?: AnthropicMessagesRequest['fetchImpl'],
): void {
  ctx.handlers.set(GENVORA_JOB.anthropicMessages, (job) => runAnthropicMessages(ctx, job, fetchImpl))
}

async function runAnthropicMessages(
  ctx: ProviderJobContext,
  job: GenVoraJob,
  fetchImpl: AnthropicMessagesRequest['fetchImpl'],
): Promise<void> {
  const subjectId = job.data.subjectId
  const context = await ctx.ports.submissions.get(subjectId)
  if (TERMINAL.has(context.status.trim().toLowerCase())) return
  const feature = getFeature(context.featureId)
  const model = ANTHROPIC_CHAT_MODELS[context.featureId]
  if (!feature || !model || feature.providerKind !== 'anthropic' || feature.executionRoute !== 'anthropic_messages') {
    await fail(ctx, subjectId, context.accountId, 'INPUT_INVALID', 'Stored generation input is invalid')
    return
  }
  const parsed = feature.generationInputSchema.safeParse(context.input)
  if (!parsed.success) {
    await fail(ctx, subjectId, context.accountId, 'INPUT_INVALID', 'Stored generation input is invalid')
    return
  }
  const input = parsed.data as {
    prompt: string
    referenceImageAssetIds?: string[]
    reasoning?: boolean
    maxOutputCharacters: number
  }
  const apiKey = resolveKey(ctx.config.anthropic.apiKey, job.data.apiKey)
  if (!apiKey) {
    await fail(ctx, subjectId, context.accountId, 'ANTHROPIC_API_KEY_MISSING', 'ANTHROPIC_API_KEY is not configured')
    return
  }
  await ctx.ports.submissions.markStatus(subjectId, 'running')
  try {
    const images = await imagesFor(ctx, subjectId, input.referenceImageAssetIds ?? [], fetchImpl)
    const result = await completeAnthropicMessages({
      apiKey,
      model: model.apiModelId,
      prompt: input.prompt,
      maxTokens: anthropicMaxOutputTokens(input.maxOutputCharacters, model.maxOutputTokens),
      reasoning: anthropicReasoningEnabled(input, model),
      supportsOutputEffort: model.supportsOutputEffort,
      supportsAdaptiveThinking: model.supportsAdaptiveThinking,
      images,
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

async function imagesFor(
  ctx: ProviderJobContext,
  subjectId: string,
  mediaIds: readonly string[],
  fetchImpl: AnthropicMessagesRequest['fetchImpl'],
): Promise<{ mediaType: string; base64: string }[]> {
  const images = []
  for (const mediaId of mediaIds) {
    const url = await ctx.ports.media.resolveUrl({ subjectId, mediaId, purpose: 'download' })
    const response = await (fetchImpl ?? fetch)(url)
    if (!response.ok) throw coded('PROVIDER_FAILED', 'Could not read a reference image')
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes.byteLength > ANTHROPIC_MAX_IMAGE_FILE_BYTES) {
      throw coded('INPUT_INVALID', 'A reference image is too large')
    }
    const mediaType = anthropicImageMediaType(response.headers.get('content-type'), bytes)
    if (!mediaType) throw coded('PROVIDER_FAILED', 'Unsupported reference image type for Anthropic')
    images.push({ mediaType, base64: Buffer.from(bytes).toString('base64') })
  }
  return images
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
