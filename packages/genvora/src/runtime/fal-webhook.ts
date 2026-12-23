import { timingSafeEqual } from 'node:crypto'
import { GENVORA_JOB } from '../queue/jobs.js'
import { getFeature } from '../registry/index.js'
import type { GenVora } from '../server/create-genvora.js'
import type { SubmissionContext } from '../server/ports.js'
import { redactSecrets } from '../storage/redact.js'
import type { ProviderRequest, SplitState } from '../storage/types.js'

export const WEBHOOK_TOKEN_INVALID = 'WEBHOOK_TOKEN_INVALID'
export const PROVIDER_FAILED = 'PROVIDER_FAILED'
export const INGEST_FAILED = 'INGEST_FAILED'

export type FalWebhookResult = {
  status: number
  body: { ok: boolean; error?: string }
}

type FalMedia = {
  url?: unknown
  content_type?: unknown
}

type FalBody = {
  request_id?: unknown
  gateway_request_id?: unknown
  status?: unknown
  payload?: {
    images?: unknown
    image?: unknown
    layers?: unknown
    video?: unknown
    audio?: unknown
    output?: unknown
    description?: unknown
  } | null
  error?: unknown
  payload_error?: unknown
}

export type NormalizedFalWebhook =
  | { outcome: 'media'; url: string; contentType?: string }
  | { outcome: 'text'; text: string }
  | { outcome: 'error'; code: typeof PROVIDER_FAILED; message: string }

/**
 * Plain Fal image and video have no generation-request transform.
 * ElevenLabs speed and voice mux stay pending for a later step.
 */
export function generationTransformPending(featureId: string): boolean {
  const feature = getFeature(featureId)
  if (!feature) return false
  return feature.providerKind !== 'fal-webhook'
}

export function normalizeFalWebhook(value: unknown): NormalizedFalWebhook {
  const body = asFalBody(value)
  const status = typeof body.status === 'string' ? body.status : ''
  const payloadError = textValue(body.payload_error)
  if (status === 'ERROR' || payloadError) {
    return { outcome: 'error', code: PROVIDER_FAILED, message: shortMessage(body) }
  }
  const payload = body.payload
  if (!payload || typeof payload !== 'object') {
    return { outcome: 'error', code: PROVIDER_FAILED, message: 'Provider failed' }
  }
  const video = mediaUrl(payload.video)
  if (video) return { outcome: 'media', ...video }
  const images = Array.isArray(payload.images) ? payload.images[0] : undefined
  const image = mediaUrl(images) ?? mediaUrl(payload.image) ?? firstLayerImage(payload.layers)
  if (image) return { outcome: 'media', ...image }
  const audio = mediaUrl(payload.audio)
  if (audio) return { outcome: 'media', ...audio }
  const text = textValue(payload.output) ?? textValue(payload.description)
  if (text) return { outcome: 'text', text }
  return { outcome: 'error', code: PROVIDER_FAILED, message: 'No provider output' }
}

export async function handleFalWebhook(input: {
  genvora: GenVora
  subjectId: string
  token: string | null
  chunk: number | undefined
  body: unknown
  invalidBody?: boolean
}): Promise<FalWebhookResult> {
  if (!tokensMatch(input.token, input.genvora.config.webhooks.secret)) {
    return { status: 200, body: { ok: false, error: WEBHOOK_TOKEN_INVALID } }
  }
  if (input.invalidBody) {
    return { status: 200, body: { ok: false, error: 'INVALID_BODY' } }
  }

  let context: SubmissionContext
  try {
    context = await input.genvora.ports.submissions.get(input.subjectId)
  } catch {
    return { status: 200, body: { ok: false, error: 'SUBJECT_NOT_FOUND' } }
  }

  const falBody = asFalBody(input.body)
  const requestIds = collectIds(falBody)
  const existing =
    requestIds.length > 0
      ? await input.genvora.providerRequests.findByRequestIds(input.subjectId, requestIds)
      : null
  if (existing && existing.status !== 'accepted') {
    return { status: 200, body: { ok: true } }
  }
  if (context.status === 'succeeded' || context.status === 'failed') {
    return { status: 200, body: { ok: true } }
  }

  const normalized = normalizeFalWebhook(falBody)
  const split = await input.genvora.splitState.get(input.subjectId)
  const chunkIndex = resolveChunkIndex(input.chunk, split, requestIds)
  const request =
    existing ??
    (await createRequest(input.genvora, input.subjectId, requestIds, falBody, chunkIndex))

  if (split) {
    if (chunkIndex === undefined || chunkIndex >= split.totalChunks) {
      if (normalized.outcome === 'error') {
        await failProvider(input.genvora, input.subjectId, context, request, normalized.message)
      }
      return { status: 200, body: { ok: true } }
    }
    if (normalized.outcome !== 'media') {
      const message = normalized.outcome === 'error' ? normalized.message : 'No media in provider response'
      await failProvider(input.genvora, input.subjectId, context, request, message)
      return { status: 200, body: { ok: true } }
    }
    const updated = await input.genvora.splitState.recordChunkUrl(input.subjectId, chunkIndex, normalized.url)
    if (request) await input.genvora.providerRequests.markSucceeded(request.id)
    if (!updated?.complete) {
      return { status: 200, body: { ok: true } }
    }
    try {
      await input.genvora.jobs.dispatch({
        name: GENVORA_JOB.prepConcatVideo,
        data: { subjectId: input.subjectId },
      })
    } catch {
      return { status: 200, body: { ok: true } }
    }
    return { status: 200, body: { ok: true } }
  }

  if (normalized.outcome === 'error') {
    await failProvider(input.genvora, input.subjectId, context, request, normalized.message)
    return { status: 200, body: { ok: true } }
  }

  if (request) await input.genvora.providerRequests.markSucceeded(request.id)
  if (generationTransformPending(context.featureId)) {
    return { status: 200, body: { ok: true } }
  }

  try {
    if (normalized.outcome === 'media') {
      await input.genvora.ports.ingest.onProviderOutput({
        subjectId: input.subjectId,
        kind: 'url',
        url: normalized.url,
        ...(normalized.contentType ? { contentType: normalized.contentType } : {}),
      })
    } else {
      await input.genvora.ports.ingest.onProviderOutput({
        subjectId: input.subjectId,
        kind: 'text',
        text: normalized.text,
      })
    }
  } catch {
    await input.genvora.refundLaunchDebit(input.subjectId, context.accountId, INGEST_FAILED, {
      callWithoutRow: false,
    })
    if (request) {
      await input.genvora.providerRequests.markFailed(request.id, {
        code: INGEST_FAILED,
        message: INGEST_FAILED,
      })
    }
    await input.genvora.ports.submissions.markStatus(input.subjectId, 'failed', [
      { code: INGEST_FAILED, message: INGEST_FAILED },
    ])
    return { status: 200, body: { ok: false, error: INGEST_FAILED } }
  }

  await input.genvora.generationLogs.createSucceededForSubject(input.subjectId)
  await input.genvora.ports.submissions.markStatus(input.subjectId, 'succeeded')
  return { status: 200, body: { ok: true } }
}

function resolveChunkIndex(
  queryChunk: number | undefined,
  split: SplitState | null,
  requestIds: readonly string[],
): number | undefined {
  if (queryChunk !== undefined) return queryChunk
  if (!split) return undefined
  for (const id of requestIds) {
    const index = split.requestIdToChunkIndex[id]
    if (typeof index === 'number' && Number.isInteger(index) && index >= 0) return index
  }
  return undefined
}

async function createRequest(
  genvora: GenVora,
  subjectId: string,
  requestIds: readonly string[],
  body: FalBody,
  chunkIndex: number | undefined,
): Promise<ProviderRequest | null> {
  const requestId = requestIds[0]
  if (!requestId) return null
  const gateway = textValue(body.gateway_request_id)
  return genvora.providerRequests.recordAccepted({
    subjectId,
    provider: 'fal',
    modelId: 'fal',
    requestId,
    gatewayRequestId: gateway ?? null,
    chunkIndex: chunkIndex ?? null,
  })
}

async function failProvider(
  genvora: GenVora,
  subjectId: string,
  context: SubmissionContext,
  request: ProviderRequest | null,
  message: string,
): Promise<void> {
  if (request) {
    await genvora.providerRequests.markFailed(request.id, { code: PROVIDER_FAILED, message })
  }
  await genvora.ports.submissions.markStatus(subjectId, 'failed', [{ code: PROVIDER_FAILED, message }])
  await genvora.refundLaunchDebit(subjectId, context.accountId, PROVIDER_FAILED)
}

function tokensMatch(provided: string | null, secret: string | undefined): boolean {
  const token = Buffer.from(provided ?? '')
  const expected = Buffer.from(secret ?? '')
  if (expected.length === 0 || token.length !== expected.length) return false
  return timingSafeEqual(token, expected)
}

function asFalBody(value: unknown): FalBody {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as FalBody
}

function collectIds(body: FalBody): string[] {
  const ids = [textValue(body.request_id), textValue(body.gateway_request_id)].filter(
    (id): id is string => id !== undefined,
  )
  return [...new Set(ids)]
}

function textValue(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function mediaUrl(value: unknown): { url: string; contentType?: string } | undefined {
  const item = Array.isArray(value) ? value[0] : value
  if (!item || typeof item !== 'object') return undefined
  const record = item as FalMedia
  const url = textValue(record.url)
  if (!url) return undefined
  const contentType = textValue(record.content_type)
  return contentType ? { url, contentType } : { url }
}

function firstLayerImage(value: unknown): { url: string; contentType?: string } | undefined {
  if (!Array.isArray(value)) return undefined
  for (const layer of value) {
    if (!layer || typeof layer !== 'object') continue
    const image = mediaUrl((layer as { image?: unknown }).image)
    if (image) return image
  }
  return undefined
}

function shortMessage(body: FalBody): string {
  const payload = body.payload && typeof body.payload === 'object' ? body.payload : undefined
  const raw =
    textValue(body.payload_error) ||
    textValue(body.error) ||
    textValue(payload?.description) ||
    'Provider failed'
  return redactSecrets(raw).replace(/\s+/g, ' ').slice(0, 180)
}
