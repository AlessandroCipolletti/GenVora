import type { Readable } from 'node:stream'

/**
 * Importing this module does not open a database and does not migrate.
 * `subjectId` is an opaque host string. GenVora does not assume what it points at.
 */

export type MaybePromise<T> = T | Promise<T>

export type MediaPurpose = 'fal' | 'download'

export type MediaProbe = {
  durationSeconds?: number
  width?: number
  height?: number
  fileSizeBytes?: number
  frameRate?: number
}

export type MediaByteStream = Readable | ReadableStream<Uint8Array>

/** Stream or temp file path for an ElevenLabs multipart upload. */
export type MediaRead =
  | { kind: 'stream'; stream: MediaByteStream }
  | { kind: 'path'; path: string }

export type TempMedia = {
  storagePath: string
  url: string
}

export type MediaTransformOutput = TempMedia

/**
 * Generation-only transforms. Callers arrive in later steps.
 * A missing method returns `MEDIA_TRANSFORM_UNAVAILABLE`, not a silent skip.
 */
export interface MediaTransformPort {
  applyAudioSpeed(input: {
    subjectId: string
    mediaId: string
    speed: number
  }): MaybePromise<MediaTransformOutput>
  muxAudioOntoVideo(input: {
    subjectId: string
    videoMediaId: string
    audioMediaId: string
  }): MaybePromise<MediaTransformOutput>
  fitVideo(input: {
    subjectId: string
    mediaId: string
    maxBytes?: number
    maxLongestSide?: number
  }): MaybePromise<MediaTransformOutput>
  splitVideo(input: {
    subjectId: string
    mediaId: string
    segmentDurationSeconds: number
  }): MaybePromise<{ segments: readonly MediaTransformOutput[] }>
}

/** Host reads bytes GenVora must not own. */
export interface MediaPort {
  resolveUrl(input: {
    subjectId: string
    mediaId: string
    purpose: MediaPurpose
  }): MaybePromise<string>
  openRead(input: { subjectId: string; mediaId: string }): MaybePromise<MediaRead>
  probe(input: { subjectId: string; mediaId: string }): MaybePromise<MediaProbe>
  putTemp(input: {
    subjectId: string
    bytes: Uint8Array
    contentType: string
  }): MaybePromise<TempMedia>
  transform?: Partial<MediaTransformPort>
}

export type SubmissionContext = {
  featureId: string
  status: string
  input: unknown
  accountId: string
  userId: string
  workspaceId?: string
  workflowId?: string
  runId?: string
  hostAssetId?: string
}

export type SubmissionError = {
  code: string
  message?: string
}

/** Host's pending job. GenVora does not own the subject row. */
export interface SubmissionContextPort {
  get(subjectId: string): MaybePromise<SubmissionContext>
  markStatus(
    subjectId: string,
    status: string,
    errors?: readonly SubmissionError[],
  ): MaybePromise<void>
  appendProviderRequestId(subjectId: string, requestId: string): MaybePromise<void>
}

export type BillingDebitInput = {
  accountId: string
  credits: number
  idempotencyKey: string
  metadata?: Record<string, unknown>
}

export type BillingDebitResult = {
  debited: boolean
  snapshot?: unknown
}

export type BillingRefundInput = {
  accountId: string
  idempotencyKey: string
  reason: string
}

/**
 * Host credit debit and refund. Stored on the GenVora instance.
 * GenVora does not call payvora. Step 10 wires these methods.
 */
export interface BillingPort {
  tryDebitWithAutoTopUp(input: BillingDebitInput): MaybePromise<BillingDebitResult>
  refund(input: BillingRefundInput): MaybePromise<void>
}

export type ProviderOutputKind = 'url' | 'bytes' | 'text'

export type ProviderOutput = {
  subjectId: string
  kind: ProviderOutputKind
  url?: string
  bytes?: Uint8Array
  text?: string
  contentType?: string
}

/**
 * Called when a provider result is final, after any generation-request transform.
 * GenVora does not call filevora.
 */
export interface IngestPort {
  onProviderOutput(output: ProviderOutput): MaybePromise<void>
}

export type GenVoraPorts = {
  media: MediaPort
  submissions: SubmissionContextPort
  billing: BillingPort
  ingest: IngestPort
}

export const MEDIA_TRANSFORM_UNAVAILABLE = 'MEDIA_TRANSFORM_UNAVAILABLE'

export class MediaTransformUnavailableError extends Error {
  readonly code = MEDIA_TRANSFORM_UNAVAILABLE
  readonly method: keyof MediaTransformPort

  constructor(method: keyof MediaTransformPort) {
    super(`${MEDIA_TRANSFORM_UNAVAILABLE}: ${method}`)
    this.name = 'MediaTransformUnavailableError'
    this.method = method
  }
}

/**
 * Runs one media transform. A missing method throws `MediaTransformUnavailableError`
 * (`MEDIA_TRANSFORM_UNAVAILABLE`) instead of skipping the work.
 */
export async function callMediaTransform<K extends keyof MediaTransformPort>(
  media: MediaPort,
  method: K,
  input: Parameters<MediaTransformPort[K]>[0],
): Promise<Awaited<ReturnType<MediaTransformPort[K]>>> {
  const transform = media.transform
  if (!transform) {
    throw new MediaTransformUnavailableError(method)
  }
  const fn = transform[method]
  if (typeof fn !== 'function') {
    throw new MediaTransformUnavailableError(method)
  }
  const call = fn as (
    this: Partial<MediaTransformPort>,
    value: Parameters<MediaTransformPort[K]>[0],
  ) => ReturnType<MediaTransformPort[K]>
  return (await call.call(transform, input)) as Awaited<ReturnType<MediaTransformPort[K]>>
}
