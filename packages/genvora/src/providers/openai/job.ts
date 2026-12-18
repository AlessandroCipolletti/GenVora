import { GENVORA_JOB, type GenVoraJob } from '../../queue/jobs.js'
import { getFeature } from '../../registry/index.js'
import { OPENAI_CHAT_LOW_EFFORT_MODELS } from '../../registry/direct/openai-models.js'
import { TRANSCRIBE_CAPTIONS_DEFAULT_MODEL } from '../../registry/direct/transcribe-captions.js'
import {
  buildTextSummaryUserMessage,
  buildTextTranslateUserMessage,
  gpt54MiniUsdFromUsage,
  TEXT_SUMMARY_SYSTEM_PROMPT,
  TEXT_TRANSLATE_SYSTEM_PROMPT,
  textSummaryInputSchema,
  textTranslateInputSchema,
} from '../../registry/direct/text-operations.js'
import { openAiChatInputSchema, openAiReasoningEnabled } from '../../registry/direct/types.js'
import type { ProviderJobContext } from '../module.js'
import { completeOpenAiChat, type OpenAiChatRequest, type OpenAiChatUsage } from './chat.js'
import { transcribeOpenAiAudio } from './transcribe.js'

const TERMINAL = new Set(['succeeded', 'failed', 'canceled', 'cancelled', 'skipped', 'error', 'failure'])

export function registerOpenAiJobs(
  ctx: ProviderJobContext,
  fetchImpl?: OpenAiChatRequest['fetchImpl'],
): void {
  ctx.handlers.set(GENVORA_JOB.openaiChat, (job) => runOpenAiChat(ctx, job, fetchImpl))
  ctx.handlers.set(GENVORA_JOB.openaiTranscribe, (job) => runOpenAiTranscribe(ctx, job, fetchImpl))
}

async function runOpenAiChat(
  ctx: ProviderJobContext,
  job: GenVoraJob,
  fetchImpl: OpenAiChatRequest['fetchImpl'],
): Promise<void> {
  const subjectId = job.data.subjectId
  const context = await ctx.ports.submissions.get(subjectId)
  if (TERMINAL.has(context.status.trim().toLowerCase())) return
  const feature = getFeature(context.featureId)
  if (!feature || feature.providerKind !== 'openai' || feature.executionRoute !== 'openai_chat') {
    await fail(ctx, subjectId, context.accountId, 'INPUT_INVALID', 'Stored generation input is invalid')
    return
  }
  const apiKey = resolveKey(ctx.config.openai.apiKey, job.data.apiKey)
  if (!apiKey) {
    await fail(ctx, subjectId, context.accountId, 'OPENAI_API_KEY_MISSING', 'OPENAI_API_KEY is not configured')
    return
  }
  const prepared = await prepareChat(ctx, subjectId, context.featureId, context.input)
  if (!prepared.ok) {
    await fail(ctx, subjectId, context.accountId, prepared.code, prepared.message)
    return
  }
  await ctx.ports.submissions.markStatus(subjectId, 'running')
  try {
    const result = await completeOpenAiChat({ ...prepared.request, apiKey, fetchImpl })
    await ctx.ports.ingest.onProviderOutput({ subjectId, kind: 'text', text: result.text })
    const store = await ctx.openStorage()
    await store.generationLogs.createSucceededForSubject(
      subjectId,
      prepared.auditUsd ? { dollarsCost: prepared.auditUsd(result.usage) } : undefined,
    )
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

type PreparedChat =
  | { ok: true; request: Omit<OpenAiChatRequest, 'apiKey' | 'fetchImpl'>; auditUsd?: (usage: OpenAiChatUsage) => number }
  | { ok: false; code: string; message: string }

async function prepareChat(
  ctx: ProviderJobContext,
  subjectId: string,
  featureId: string,
  input: unknown,
): Promise<PreparedChat> {
  if (featureId === 'text-summary') {
    const parsed = textSummaryInputSchema.safeParse(input)
    if (!parsed.success) return invalid()
    const source = await sourceText(ctx, subjectId, parsed.data)
    if (!source) return invalid()
    return {
      ok: true,
      request: {
        model: getFeature(featureId)?.getFalModelId(parsed.data) ?? 'gpt-5.4-mini',
        prompt: buildTextSummaryUserMessage(source, parsed.data.compressionPercentage),
        reasoning: false,
        system: TEXT_SUMMARY_SYSTEM_PROMPT,
        plainUser: true,
      },
      auditUsd: gpt54MiniUsdFromUsage,
    }
  }
  if (featureId === 'text-translate') {
    const parsed = textTranslateInputSchema.safeParse(input)
    if (!parsed.success) return invalid()
    const source = await sourceText(ctx, subjectId, parsed.data)
    if (!source) return invalid()
    return {
      ok: true,
      request: {
        model: getFeature(featureId)?.getFalModelId(parsed.data) ?? 'gpt-5.4-mini',
        prompt: buildTextTranslateUserMessage(source, parsed.data.targetLanguage),
        reasoning: false,
        system: TEXT_TRANSLATE_SYSTEM_PROMPT,
        plainUser: true,
      },
      auditUsd: gpt54MiniUsdFromUsage,
    }
  }
  const parsed = openAiChatInputSchema.safeParse(input)
  if (!parsed.success) return invalid()
  const feature = getFeature(featureId)
  const model = feature?.getFalModelId(parsed.data) ?? ''
  const reasoning = openAiReasoningEnabled(parsed.data)
  const imageUrls = await imageUrlsFor(ctx, subjectId, parsed.data.referenceImageAssetIds ?? [])
  return {
    ok: true,
    request: {
      model,
      prompt: parsed.data.prompt,
      reasoning,
      reasoningEffort: reasoning ? 'medium' : OPENAI_CHAT_LOW_EFFORT_MODELS.has(model) ? 'low' : undefined,
      imageUrls,
    },
  }
}

async function sourceText(
  ctx: ProviderJobContext,
  subjectId: string,
  input: { inlineSourceText?: string; textAssetId?: string },
): Promise<string | undefined> {
  const inline = input.inlineSourceText?.trim()
  if (inline) return inline
  const mediaId = input.textAssetId?.trim()
  if (!mediaId || !ctx.ports.media.readText) return undefined
  const text = (await ctx.ports.media.readText({ subjectId, mediaId })).trim()
  return text || undefined
}

async function runOpenAiTranscribe(
  ctx: ProviderJobContext,
  job: GenVoraJob,
  fetchImpl: OpenAiChatRequest['fetchImpl'],
): Promise<void> {
  const subjectId = job.data.subjectId
  const context = await ctx.ports.submissions.get(subjectId)
  if (TERMINAL.has(context.status.trim().toLowerCase())) return
  const feature = getFeature(context.featureId)
  if (!feature || feature.executionRoute !== 'openai_transcription') {
    await fail(ctx, subjectId, context.accountId, 'INPUT_INVALID', 'Stored generation input is invalid')
    return
  }
  const parsed = feature.generationInputSchema.safeParse(context.input)
  if (!parsed.success || typeof (parsed.data as { videoAssetId?: unknown }).videoAssetId !== 'string') {
    await fail(ctx, subjectId, context.accountId, 'INPUT_INVALID', 'Stored generation input is invalid')
    return
  }
  const apiKey = resolveKey(ctx.config.openai.apiKey, job.data.apiKey)
  if (!apiKey) {
    await fail(ctx, subjectId, context.accountId, 'OPENAI_API_KEY_MISSING', 'OPENAI_API_KEY is not configured')
    return
  }
  const model = ctx.config.openai.transcriptionModel?.trim() || TRANSCRIBE_CAPTIONS_DEFAULT_MODEL
  const videoAssetId = (parsed.data as { videoAssetId: string }).videoAssetId
  await ctx.ports.submissions.markStatus(subjectId, 'running')
  try {
    const mediaUrl = await ctx.ports.media.resolveUrl({ subjectId, mediaId: videoAssetId, purpose: 'download' })
    const media = await (fetchImpl ?? fetch)(mediaUrl)
    if (!media.ok) throw coded('PROVIDER_FAILED', 'Could not read the caption source')
    const bytes = new Uint8Array(await media.arrayBuffer())
    const result = await transcribeOpenAiAudio({
      apiKey,
      model,
      bytes,
      filename: filenameFrom(mediaUrl),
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

function filenameFrom(url: string): string {
  const name = url.split('?')[0]?.split('/').pop() ?? ''
  return name.includes('.') ? name : 'source.mp4'
}

function invalid(): PreparedChat {
  return { ok: false, code: 'INPUT_INVALID', message: 'Stored generation input is invalid' }
}

async function imageUrlsFor(ctx: ProviderJobContext, subjectId: string, mediaIds: readonly string[]): Promise<string[]> {
  const urls: string[] = []
  for (const mediaId of mediaIds) {
    urls.push(await ctx.ports.media.resolveUrl({ subjectId, mediaId, purpose: 'download' }))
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

function coded(code: string, message: string): Error {
  const error = new Error(message)
  Object.assign(error, { code })
  return error
}
