import { randomUUID } from 'node:crypto'
import { resolveFalQueuePollUrls, type FalQueueAcceptedResponse } from './fal-queue-polling.js'
import { redactSecrets } from '../../runtime/webhooks.js'

export const FAL_KEY_MISSING = 'FAL_KEY_MISSING'

/** Missing `FAL_KEY` fails at submit time, not when the client is constructed. */
export class FalKeyMissingError extends Error {
  readonly code = FAL_KEY_MISSING

  constructor() {
    super(FAL_KEY_MISSING)
    this.name = 'FalKeyMissingError'
  }
}

export type FalSubmitResult = {
  requestId: string
  gatewayRequestId?: string
}

export type FalWebhookPayload = {
  request_id: string
  gateway_request_id?: string
  status: 'OK' | 'ERROR'
  payload: {
    images?: Array<{ url: string; content_type?: string; file_name?: string; width?: number; height?: number }>
    image?: { url: string; content_type?: string }
    layers?: Array<{
      type?: string
      image?: { url: string; content_type?: string; file_name?: string } | null
      box?: { x: number; y: number; width: number; height: number }
      rotation?: number
    }>
    width?: number
    height?: number
    seed?: number
    video?:
      | { url: string; content_type?: string; file_name?: string }
      | Array<{ url: string; content_type?: string; file_name?: string }>
    audio?:
      | { url: string; content_type?: string; file_name?: string }
      | Array<{ url: string; content_type?: string; file_name?: string }>
    output?: string
    description?: string
    detail?: unknown
  } | null
  error?: string
  payload_error?: string
}

export type LastMockSubmission = {
  requestId: string
  modelId: string
  payload: Record<string, unknown>
  webhookUrl: string
  submittedAt: string
  subjectId?: string
  /** Fixture step 07 will receive. Mock does not POST it and does not mark the subject succeeded. */
  fixture: FalWebhookPayload
}

export type FalClient = {
  readonly mockMode: boolean
  submitWithWebhook(
    modelId: string,
    payload: Record<string, unknown>,
    webhookUrl: string,
    subjectId?: string,
  ): Promise<FalSubmitResult>
  submitAndPollForImage(
    modelId: string,
    payload: Record<string, unknown>,
  ): Promise<{ requestId: string; imageUrl: string }>
  lastMockSubmission(): LastMockSubmission | null
}

export type FalClientOptions = {
  apiKey?: string
  mockMode: boolean
  log?: (event: string, fields: Record<string, string>) => void
}

const LOCALHOST = /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?(?:\/|$)/i

function payloadKeys(payload: Record<string, unknown>): string {
  return Object.keys(payload).sort().join(',')
}

function requireKey(apiKey: string | undefined): string {
  const key = apiKey?.trim() ?? ''
  if (!key) throw new FalKeyMissingError()
  return key
}

function collectLocalhostUrls(payload: unknown): string[] {
  const matches = new Set<string>()
  const visit = (value: unknown) => {
    if (typeof value === 'string') {
      if (LOCALHOST.test(value)) matches.add(value)
      return
    }
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    if (value && typeof value === 'object') {
      for (const nested of Object.values(value as Record<string, unknown>)) visit(nested)
    }
  }
  visit(payload)
  return [...matches]
}

function mockFixture(modelId: string, requestId: string): FalWebhookPayload {
  if (modelId.includes('video-understanding') || modelId.includes('audio-understanding') || modelId.includes('moondream2')) {
    return {
      request_id: requestId,
      gateway_request_id: requestId,
      status: 'OK',
      payload: { output: 'Mock description', description: 'Mock generation' },
    }
  }
  if (modelId.includes('elevenlabs/music/v2.5')) {
    return {
      request_id: requestId,
      gateway_request_id: requestId,
      status: 'OK',
      payload: {
        audio: {
          url: `https://genvora.test/mock/${requestId}.mp3`,
          content_type: 'audio/mpeg',
          file_name: 'mock-generated.mp3',
        },
      },
    }
  }
  if (modelId.includes('sfx2.0/text-to-audio') || modelId.includes('sfx2.0/video-to-audio')) {
    return {
      request_id: requestId,
      gateway_request_id: requestId,
      status: 'OK',
      payload: {
        audio: [
          {
            url: `https://genvora.test/mock/${requestId}.wav`,
            content_type: 'audio/wav',
            file_name: 'mock-generated.wav',
          },
        ],
      },
    }
  }
  if (modelId.includes('birefnet/v2/video')) {
    return {
      request_id: requestId,
      gateway_request_id: requestId,
      status: 'OK',
      payload: {
        video: {
          url: `https://genvora.test/mock/${requestId}.mp4`,
          content_type: 'video/mp4',
          file_name: 'mock-generated.mp4',
        },
      },
    }
  }
  if (modelId.includes('birefnet/v2')) {
    return {
      request_id: requestId,
      gateway_request_id: requestId,
      status: 'OK',
      payload: {
        image: {
          url: `https://genvora.test/mock/${requestId}.png`,
          content_type: 'image/png',
        },
      },
    }
  }
  if (modelId.includes('sfx2.0/video-to-video')) {
    return {
      request_id: requestId,
      gateway_request_id: requestId,
      status: 'OK',
      payload: {
        video: [
          {
            url: `https://genvora.test/mock/${requestId}.mp4`,
            content_type: 'video/mp4',
            file_name: 'mock-generated.mp4',
          },
        ],
      },
    }
  }
  if (
    modelId.includes('veo') ||
    modelId.includes('kling-video') ||
    modelId.includes('sora-2') ||
    modelId.includes('grok-imagine-video') ||
    modelId.includes('heygen') ||
    modelId.includes('bria') ||
    modelId.includes('veed') ||
    modelId.includes('wan') ||
    modelId.includes('to-video') ||
    modelId.includes('vibemv')
  ) {
    const webm = modelId.includes('bria') || modelId.includes('veed')
    return {
      request_id: requestId,
      gateway_request_id: requestId,
      status: 'OK',
      payload: {
        video: {
          url: `https://genvora.test/mock/${requestId}.${webm ? 'webm' : 'mp4'}`,
          content_type: webm ? 'video/webm' : 'video/mp4',
          file_name: webm ? 'mock-generated.webm' : 'mock-generated.mp4',
        },
        description: 'Mock generation',
      },
    }
  }
  if (modelId.includes('layerize')) {
    return {
      request_id: requestId,
      gateway_request_id: requestId,
      status: 'OK',
      payload: {
        layers: [
          {
            type: 'image',
            image: {
              url: `https://genvora.test/mock/${requestId}.png`,
              content_type: 'image/png',
              file_name: 'mock-layer.png',
            },
            box: { x: 0, y: 0, width: 1024, height: 1024 },
            rotation: 0,
          },
        ],
        width: 1024,
        height: 1024,
        seed: 1,
      },
    }
  }
  return {
    request_id: requestId,
    gateway_request_id: requestId,
    status: 'OK',
    payload: {
      images: [
        {
          url: `https://genvora.test/mock/${requestId}.png`,
          content_type: 'image/png',
          file_name: 'mock-generated.png',
          width: 1024,
          height: 1024,
        },
      ],
      description: 'Mock generation',
    },
  }
}

async function readErrorBody(response: Response, apiKey: string): Promise<string> {
  const body = await response.text().catch(() => '')
  return redactSecrets(body, apiKey).slice(0, 500)
}

/**
 * Fal queue client.
 * Mock mode records the payload and makes no outbound call.
 * `NODE_ENV=test` does not enable mock; the caller passes `mockMode`.
 */
export function createFalClient(options: FalClientOptions): FalClient {
  const mockMode = options.mockMode === true
  const log = options.log ?? (() => undefined)
  let last: LastMockSubmission | null = null

  async function submitWithWebhook(
    modelId: string,
    payload: Record<string, unknown>,
    webhookUrl: string,
    subjectId?: string,
  ): Promise<FalSubmitResult> {
    if (mockMode) {
      const requestId = `mock-${randomUUID()}`
      const fixture = mockFixture(modelId, requestId)
      last = {
        requestId,
        modelId,
        payload: structuredClone(payload),
        webhookUrl,
        submittedAt: new Date().toISOString(),
        ...(subjectId ? { subjectId } : {}),
        fixture,
      }
      log('fal.mockRecorded', {
        modelId,
        requestId,
        subjectId: subjectId ?? '',
        payloadKeys: payloadKeys(payload),
      })
      return { requestId, gatewayRequestId: requestId }
    }

    const apiKey = requireKey(options.apiKey)
    const localhostUrls = collectLocalhostUrls(payload)
    if (localhostUrls.length > 0) {
      throw new Error('Provider payload contains localhost URLs. External providers cannot fetch them.')
    }
    log('fal.queueSubmitRequested', {
      modelId,
      subjectId: subjectId ?? '',
      payloadKeys: payloadKeys(payload),
    })
    const url = `https://queue.fal.run/${modelId}?fal_webhook=${encodeURIComponent(webhookUrl)}`
    const response = await globalThis.fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Key ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    if (!response.ok) {
      const body = await readErrorBody(response, apiKey)
      throw new Error(`Fal.ai queue submit failed: ${response.status} ${redactSecrets(body, apiKey)}`)
    }
    const data = (await response.json()) as FalQueueAcceptedResponse & { gateway_request_id?: string }
    const requestId = data.request_id?.trim() ?? ''
    if (!requestId) throw new Error('Fal.ai queue submit did not return a request_id')
    const gatewayRequestId = data.gateway_request_id?.trim()
    log('fal.queueSubmitAccepted', { modelId, requestId, subjectId: subjectId ?? '' })
    return {
      requestId,
      ...(gatewayRequestId ? { gatewayRequestId } : {}),
    }
  }

  async function submitAndPollForImage(
    modelId: string,
    payload: Record<string, unknown>,
  ): Promise<{ requestId: string; imageUrl: string }> {
    if (mockMode) {
      const requestId = `mock-${randomUUID()}`
      log('fal.poll.mockCompleted', { modelId, requestId, payloadKeys: payloadKeys(payload) })
      return { requestId, imageUrl: `https://genvora.test/mock/${requestId}.png` }
    }
    const apiKey = requireKey(options.apiKey)
    const submitResponse = await globalThis.fetch(`https://queue.fal.run/${modelId}`, {
      method: 'POST',
      headers: {
        Authorization: `Key ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    if (!submitResponse.ok) {
      const body = await readErrorBody(submitResponse, apiKey)
      throw new Error(`Fal.ai queue submit failed: ${submitResponse.status} ${body}`)
    }
    const accepted = (await submitResponse.json()) as FalQueueAcceptedResponse
    const requestId = accepted.request_id?.trim() ?? ''
    if (!requestId) throw new Error('Fal.ai queue submit did not return a request_id')
    const { statusUrl, resultUrl } = resolveFalQueuePollUrls(modelId, requestId, accepted)
    const started = Date.now()
    const timeoutMs = 10 * 60 * 1000
    while (Date.now() - started < timeoutMs) {
      const statusResponse = await globalThis.fetch(statusUrl, {
        method: 'GET',
        headers: { Authorization: `Key ${apiKey}` },
      })
      if (!statusResponse.ok) {
        const body = await readErrorBody(statusResponse, apiKey)
        throw new Error(`Fal.ai status poll failed: ${statusResponse.status} ${body}`)
      }
      const statusData = (await statusResponse.json()) as { status?: string }
      if (statusData.status === 'COMPLETED') {
        const resultResponse = await globalThis.fetch(resultUrl, {
          method: 'GET',
          headers: { Authorization: `Key ${apiKey}` },
        })
        if (!resultResponse.ok) {
          const body = await readErrorBody(resultResponse, apiKey)
          throw new Error(`Fal.ai result fetch failed: ${resultResponse.status} ${body}`)
        }
        const result = (await resultResponse.json()) as { payload?: unknown; response?: unknown; data?: unknown }
        const imageUrl = extractFirstImageUrl(result.payload ?? result.response ?? result.data ?? result)
        if (!imageUrl) throw new Error(`Fal.ai completed request did not include an image URL`)
        return { requestId, imageUrl }
      }
      if (statusData.status === 'IN_QUEUE' || statusData.status === 'IN_PROGRESS') {
        await new Promise((resolve) => setTimeout(resolve, 2500))
        continue
      }
      throw new Error(`Fal.ai request failed with unexpected status: ${statusData.status ?? 'unknown'}`)
    }
    throw new Error(`Fal.ai poll timed out (requestId: ${requestId})`)
  }

  return {
    mockMode,
    submitWithWebhook,
    submitAndPollForImage,
    lastMockSubmission() {
      return last
    },
  }
}

function extractFirstImageUrl(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null
  const asRecord = payload as {
    image?: { url?: unknown } | string
    images?: Array<{ url?: unknown } | string>
    image_url?: unknown
    url?: unknown
  }
  if (typeof asRecord.image_url === 'string' && asRecord.image_url.trim()) return asRecord.image_url
  if (typeof asRecord.url === 'string' && asRecord.url.trim()) return asRecord.url
  if (typeof asRecord.image === 'string' && asRecord.image.trim()) return asRecord.image
  if (asRecord.image && typeof asRecord.image === 'object') {
    const url = asRecord.image.url
    if (typeof url === 'string' && url.trim()) return url
  }
  const first = asRecord.images?.[0]
  if (typeof first === 'string' && first.trim()) return first
  if (first && typeof first === 'object') {
    const url = first.url
    if (typeof url === 'string' && url.trim()) return url
  }
  return null
}
