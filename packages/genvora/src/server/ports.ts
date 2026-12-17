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
 * Generation-only transforms.
 * A missing method throws `MEDIA_TRANSFORM_UNAVAILABLE`. It does not skip the work.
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
  extractAudio(input: {
    subjectId: string
    mediaId: string
  }): MaybePromise<MediaTransformOutput>
  /**
   * Downscale or re-encode a video before Fal.
   * `reencode` is true when the feature requires a provider-friendly encode
   * even if bytes and the longest side are already within limits.
   */
  fitVideo(input: {
    subjectId: string
    mediaId: string
    maxBytes?: number
    maxLongestSide?: number
    reencode?: boolean
  }): MaybePromise<MediaTransformOutput>
  splitVideo(input: {
    subjectId: string
    mediaId: string
    segmentDurationSeconds: number
    minChunkDurationSeconds?: number
  }): MaybePromise<{ segments: readonly MediaTransformOutput[] }>
  /** Cuts one media stream to durationSeconds. Used to match lip-sync video and audio. */
  trimMedia(input: {
    subjectId: string
    mediaId: string
    durationSeconds: number
  }): MaybePromise<MediaTransformOutput>
  splitAudio(input: {
    subjectId: string
    mediaId: string
    segmentDurationSeconds: number
  }): MaybePromise<{ segments: readonly MediaTransformOutput[] }>
  /** Joins provider chunk URLs in order. The host ingests the single result. */
  concatVideo(input: {
    subjectId: string
    urls: readonly string[]
  }): MaybePromise<MediaTransformOutput>
  /**
   * Joins speech clips in order with a crossfade.
   * `crossfadeSeconds` is a number. This method does not accept a shell command.
   */
  crossfadeAudio(input: {
    subjectId: string
    mediaIds: readonly string[]
    crossfadeSeconds: number
  }): MaybePromise<MediaTransformOutput>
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
  /** UTF-8 text for a text media id. Used when text-to-speech billing has no inline script. */
  readText?(input: { subjectId: string; mediaId: string }): MaybePromise<string>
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
  /** Stores enriched generation input. Does not debit. */
  replaceInput(subjectId: string, input: unknown): MaybePromise<void>
}

export type BillingDebitInput = {
  accountId: string
  credits: number
  idempotencyKey: string
  metadata?: Record<string, unknown>
}

export const INSUFFICIENT_CREDITS = 'INSUFFICIENT_CREDITS'

/**
 * A debit that did not spend credits.
 * `pending` keeps the subject pending so the host can retry.
 * Otherwise the subject is failed with `INSUFFICIENT_CREDITS`.
 */
export type BillingInsufficient = {
  code: typeof INSUFFICIENT_CREDITS
  pending: boolean
}

export type BillingDebitResult = {
  debited: boolean
  /** Ledger result from the host. The success log uses the stored credit amount, not a later recompute. */
  snapshot?: unknown
  insufficient?: BillingInsufficient
}

export type BillingRefundInput = {
  accountId: string
  idempotencyKey: string
  reason: string
  /** Whole credits to reverse. Present when GenVora stored the debit. */
  credits?: number
}

/**
 * Host credit debit and refund. Stored on the GenVora instance.
 * GenVora does not sell plans or store a balance.
 * A host with Payvora passes `createPayvoraBillingPort` from `genvora/payvora`.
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
  /**
   * Optional. Text to speech calls this when emotions need audio tags.
   * A missing port fails that path with `PROMPT_REWRITE_UNAVAILABLE`.
   */
  promptRewrite?: PromptRewritePort
}

export type PromptRewritePurpose = 'elevenlabs-audio-tags'

export interface PromptRewritePort {
  rewrite(input: {
    subjectId: string
    text: string
    purpose: PromptRewritePurpose
  }): MaybePromise<string>
}

export const PROMPT_REWRITE_UNAVAILABLE = 'PROMPT_REWRITE_UNAVAILABLE'

export class PromptRewriteUnavailableError extends Error {
  readonly code = PROMPT_REWRITE_UNAVAILABLE

  constructor() {
    super(PROMPT_REWRITE_UNAVAILABLE)
    this.name = 'PromptRewriteUnavailableError'
  }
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
