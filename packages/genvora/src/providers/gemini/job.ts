import { extname } from 'node:path'
import { bytesFromMediaRead } from '../../runtime/jobs/media-bytes.js'
import { GENVORA_JOB, type GenVoraJob } from '../../queue/jobs.js'
import {
  GEMINI_MAX_FILE_BYTES,
  GEMINI_MULTIMODAL_MODELS,
  GEMINI_RESPONSE_FORMAT_INSTRUCTION,
  GEMINI_VIDEO_SAMPLING_FPS,
  geminiHasVideo,
} from '../../registry/direct/gemini-models.js'
import { getFeature } from '../../registry/index.js'
import type { ProviderJobContext } from '../module.js'
import { waitForGeminiFile, type GeminiContentPart, type GeminiGenerateClient } from './client.js'
import { registerGeminiLiveJob } from './live-job.js'
import type { GeminiLiveTranslateClient } from './live.js'

const TERMINAL = new Set(['succeeded', 'failed', 'canceled', 'cancelled', 'skipped', 'error', 'failure'])

export function registerGeminiJobs(
  ctx: ProviderJobContext,
  clientFor: (apiKey: string) => GeminiGenerateClient,
  liveFor: (apiKey: string) => GeminiLiveTranslateClient,
): void {
  ctx.handlers.set(GENVORA_JOB.geminiGenerate, (job) => runGeminiGenerate(ctx, job, clientFor))
  registerGeminiLiveJob(ctx, liveFor)
}

async function runGeminiGenerate(
  ctx: ProviderJobContext,
  job: GenVoraJob,
  clientFor: (apiKey: string) => GeminiGenerateClient,
): Promise<void> {
  const subjectId = job.data.subjectId
  const context = await ctx.ports.submissions.get(subjectId)
  if (TERMINAL.has(context.status.trim().toLowerCase())) return
  const feature = getFeature(context.featureId)
  const model = GEMINI_MULTIMODAL_MODELS[context.featureId]
  if (!feature || !model || feature.providerKind !== 'gemini' || feature.executionRoute !== 'gemini_generate_content') {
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
    referenceImageAssetIds: string[]
    videoAssetIds: string[]
    audioAssetIds: string[]
  }
  const apiKey = resolveKey(ctx.config.gemini.apiKey, job.data.apiKey)
  if (!apiKey) {
    await fail(ctx, subjectId, context.accountId, 'GEMINI_API_KEY_MISSING', 'GEMINI_API_KEY is not configured')
    return
  }
  const client = clientFor(apiKey)
  const uploaded: string[] = []
  await ctx.ports.submissions.markStatus(subjectId, 'running')
  try {
    const images = await mediaParts(ctx, subjectId, input.referenceImageAssetIds, 'image')
    const videos = await mediaParts(ctx, subjectId, input.videoAssetIds, 'video')
    const audios = await mediaParts(ctx, subjectId, input.audioAssetIds, 'audio')
    const files = [...images, ...videos, ...audios]
    const mediaPartsForRequest: GeminiContentPart[] = []
    for (const file of files) {
      const uploadedFile = await client.upload({ bytes: file.bytes, mimeType: file.mimeType })
      if (uploadedFile.name) uploaded.push(uploadedFile.name)
      const ready = await waitForGeminiFile(client, uploadedFile)
      if (!ready.uri || !ready.mimeType) throw coded('PROVIDER_FAILED', 'Gemini file upload returned no uri')
      mediaPartsForRequest.push(
        file.kind === 'video'
          ? { fileUri: ready.uri, mimeType: ready.mimeType, videoFps: GEMINI_VIDEO_SAMPLING_FPS }
          : { fileUri: ready.uri, mimeType: ready.mimeType },
      )
    }
    const prompt = `${input.prompt.trim()}\n\n${GEMINI_RESPONSE_FORMAT_INSTRUCTION}`
    const parts: GeminiContentPart[] =
      geminiHasVideo(input) && prompt ? [...mediaPartsForRequest, { text: prompt }] : [{ text: prompt }, ...mediaPartsForRequest]
    const result = await client.generateContent({
      model: model.apiModelId,
      parts,
      maxOutputTokens: model.maxOutputTokens,
      thinkingLevel: model.thinkingLevel,
    })
    if (!result.text.trim()) throw coded('PROVIDER_FAILED', 'Gemini generation returned empty text')
    await ctx.ports.ingest.onProviderOutput({ subjectId, kind: 'text', text: result.text.trim() })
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
  } finally {
    for (const name of uploaded) {
      await client.deleteFile(name).catch(() => undefined)
    }
  }
}

async function mediaParts(
  ctx: ProviderJobContext,
  subjectId: string,
  mediaIds: readonly string[],
  kind: 'image' | 'video' | 'audio',
): Promise<{ kind: 'image' | 'video' | 'audio'; bytes: Uint8Array; mimeType: string }[]> {
  const parts = []
  for (const mediaId of mediaIds) {
    const opened = await ctx.ports.media.openRead({ subjectId, mediaId })
    const bytes = await bytesFromMediaRead(opened)
    if (bytes.byteLength > GEMINI_MAX_FILE_BYTES) throw coded('INPUT_INVALID', 'A Gemini media file is too large')
    const mimeType = opened.kind === 'path' ? mimeForPath(opened.path, kind) : mimeFor(kind, bytes)
    parts.push({ kind, bytes, mimeType })
  }
  return parts
}

function mimeFor(kind: 'image' | 'video' | 'audio', bytes: Uint8Array): string {
  if (kind === 'video') return 'video/mp4'
  if (kind === 'audio') return 'audio/mpeg'
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png'
  if (bytes.length >= 3 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif'
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }
  return 'image/jpeg'
}

/** Extension map used when the host media port returns a file path. */
function mimeForPath(filePath: string, kind: 'image' | 'video' | 'audio'): string {
  const ext = extname(filePath).toLowerCase()
  if (kind === 'image') {
    if (ext === '.png') return 'image/png'
    if (ext === '.webp') return 'image/webp'
    if (ext === '.gif') return 'image/gif'
    return 'image/jpeg'
  }
  if (kind === 'video') {
    if (ext === '.mov') return 'video/quicktime'
    if (ext === '.webm') return 'video/webm'
    return 'video/mp4'
  }
  if (ext === '.wav') return 'audio/wav'
  if (ext === '.ogg') return 'audio/ogg'
  if (ext === '.flac') return 'audio/flac'
  return 'audio/mpeg'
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
