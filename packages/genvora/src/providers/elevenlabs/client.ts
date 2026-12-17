import { randomUUID } from 'node:crypto'
import {
  fetchElevenLabsWithRetry,
  type ElevenLabsRetryLogger,
} from './elevenlabsHttpRetry.js'

const API_ORIGIN = 'https://api.elevenlabs.io'

/** Copies bytes into a Blob. A Uint8Array view is not always a DOM BlobPart. */
export function bytesBlob(bytes: Uint8Array, type: string): Blob {
  const copy = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(copy).set(bytes)
  return new Blob([copy], { type })
}

export function elevenLabsUrl(pathname: string, query?: Record<string, string>): string {
  const url = new URL(pathname, API_ORIGIN)
  if (query) {
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value)
  }
  return url.toString()
}

export type ElevenLabsCallResult = {
  bytes: Uint8Array
  requestId: string
}

/**
 * POST to ElevenLabs with the shared retry policy.
 * `body` is a function so a multipart retry builds a fresh FormData.
 * The api key is a header only. It is not written into the result.
 */
export async function callElevenLabs(params: {
  subjectId: string
  operation: string
  apiKey: string
  url: string
  headers?: Record<string, string>
  body: () => BodyInit
  logger: ElevenLabsRetryLogger
}): Promise<ElevenLabsCallResult> {
  const response = await fetchElevenLabsWithRetry({
    subjectId: params.subjectId,
    operation: params.operation,
    logger: params.logger,
    doFetch: () =>
      fetch(params.url, {
        method: 'POST',
        headers: {
          'xi-api-key': params.apiKey,
          ...params.headers,
        },
        body: params.body(),
      }),
  })
  const bytes = new Uint8Array(await response.arrayBuffer())
  const header = response.headers.get('request-id')?.trim()
  return {
    bytes,
    requestId: header && header.length > 0 ? header : `elevenlabs_${randomUUID()}`,
  }
}
