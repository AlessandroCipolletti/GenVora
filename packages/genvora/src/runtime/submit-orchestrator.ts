import type { GenVoraJob } from '../queue/jobs.js'
import { GENVORA_JOB } from '../queue/jobs.js'
import { getFeature, resolveFeatureInputRestrictions, validateGenerationInput } from '../registry/index.js'
import type { GenerationFeatureConfig, VideoInputRestrictions } from '../registry/types.js'
import type { FalClient } from '../providers/fal/fal.service.js'
import { FalKeyMissingError } from '../providers/fal/fal.service.js'
import type { MediaPort, SubmissionContextPort, SubmissionError } from '../server/ports.js'
import type { ProviderRequest, RecordAcceptedInput } from '../storage/types.js'
import { adaptProviderPayload } from './payload-adapters/registry.js'
import { falWebhookUrl, redactSecrets, WebhookUrlMissingError } from './webhooks.js'
import { enrichElevenLabsBillingInput } from './jobs/enrich-input.js'

export const PREP_NOT_READY = 'PREP_NOT_READY'
export const INPUT_INVALID = 'INPUT_INVALID'
export const UNKNOWN_FEATURE = 'UNKNOWN_FEATURE'

export type PrepKind = 'fit' | 'split' | 'chunk'

const PLACEHOLDER_JOB: Record<string, string> = {
  elevenlabs_tts: GENVORA_JOB.elevenlabsTts,
  elevenlabs_sts: GENVORA_JOB.elevenlabsSts,
  elevenlabs_transcribe: GENVORA_JOB.elevenlabsTranscribe,
  elevenlabs_voice_isolation: GENVORA_JOB.elevenlabsVoiceIsolation,
  elevenlabs_music_isolation: GENVORA_JOB.elevenlabsMusicIsolation,
  elevenlabs_ai_music: GENVORA_JOB.elevenlabsAiMusic,
  elevenlabs_sound_effects: GENVORA_JOB.elevenlabsSoundEffects,
  pipeline_change_voice: GENVORA_JOB.elevenlabsChangeVoice,
  pipeline_transcribe_video: GENVORA_JOB.elevenlabsTranscribeVideo,
}

const PREP_JOB: Record<PrepKind, string> = {
  fit: GENVORA_JOB.prepFitVideo,
  split: GENVORA_JOB.prepSplitVideo,
  chunk: GENVORA_JOB.prepChunk,
}

export type ProcessSubmissionResult =
  | { outcome: 'skipped'; reason: 'not_pending'; subjectId: string }
  | { outcome: 'failed'; code: string; subjectId: string }
  | {
      outcome: 'prep_not_ready'
      code: typeof PREP_NOT_READY
      prep: PrepKind
      jobName: string
      subjectId: string
    }
  | { outcome: 'enqueued'; jobName: string; subjectId: string }
  | {
      outcome: 'accepted'
      subjectId: string
      modelId: string
      requestId: string
      providerRequest: ProviderRequest
    }

export type ProcessSubmissionInput = {
  subjectId: string
  submissions: SubmissionContextPort
  media: MediaPort
  fal: FalClient
  mockMode: boolean
  webhookBaseUrl?: string
  webhookSecret?: string
  chunk?: number
  recordAccepted: (entry: RecordAcceptedInput) => Promise<ProviderRequest>
  enqueue: (job: GenVoraJob) => Promise<{ id: string; queueName: string }>
  log?: (event: string, fields: Record<string, string>) => void
}

/**
 * Runs one pending subject.
 * A Fal model with no prep is validated, adapted, and submitted. Status stays accepted.
 * Fit, split, and chunk return PREP_NOT_READY. This does not run ffmpeg and does not open a tunnel.
 * ElevenLabs and pipeline routes store enriched billing input, then enqueue a GenVora job.
 * They are not sent to Fal. This step does not debit.
 */
export async function processSubmission(input: ProcessSubmissionInput): Promise<ProcessSubmissionResult> {
  const subjectId = input.subjectId
  const context = await input.submissions.get(subjectId)
  if (context.status !== 'pending') {
    return { outcome: 'skipped', reason: 'not_pending', subjectId }
  }

  const feature = getFeature(context.featureId)
  if (!feature) {
    return fail(input, UNKNOWN_FEATURE, `Unknown feature: ${context.featureId}`)
  }

  const parsed = validateGenerationInput(feature.featureId, context.input)
  if (!parsed.success) {
    return fail(input, INPUT_INVALID, 'Stored generation input is invalid')
  }
  const submissionInput = parsed.data as Record<string, unknown>

  if (feature.executionRoute !== 'fal_prepare_and_submit') {
    const jobName = PLACEHOLDER_JOB[feature.executionRoute]
    if (!jobName) {
      return fail(input, 'UNKNOWN_ROUTE', `No placeholder job for ${feature.executionRoute}`)
    }
    const apiKey = callApiKey(context.input)
    if (feature.executionRoute.startsWith('elevenlabs_') || feature.executionRoute.startsWith('pipeline_')) {
      try {
        const enriched = await enrichElevenLabsBillingInput({
          featureId: feature.featureId,
          media: input.media,
          subjectId,
          input: submissionInput,
        })
        await input.submissions.replaceInput(subjectId, enriched)
      } catch (error) {
        const message = error instanceof Error ? error.message : 'ENRICH_FAILED'
        return fail(input, 'ENRICH_FAILED', message)
      }
    }
    await input.enqueue({
      name: jobName,
      data: apiKey ? { subjectId, apiKey } : { subjectId },
    })
    await input.submissions.markStatus(subjectId, 'queued')
    log(input, 'generation.placeholderEnqueued', { subjectId, featureId: feature.featureId, jobName })
    return { outcome: 'enqueued', jobName, subjectId }
  }

  const prep = requiredPrep(feature, submissionInput)
  if (prep) {
    log(input, 'generation.prepNotReady', {
      subjectId,
      featureId: feature.featureId,
      prep,
      jobName: PREP_JOB[prep],
    })
    return {
      outcome: 'prep_not_ready',
      code: PREP_NOT_READY,
      prep,
      jobName: PREP_JOB[prep],
      subjectId,
    }
  }

  const framePaths =
    feature.featureId === 'extract-actor' ? stringList(submissionInput.tempFrameStoragePaths) : []
  if (feature.featureId === 'extract-actor' && framePaths.length === 0) {
    log(input, 'generation.prepNotReady', {
      subjectId,
      featureId: feature.featureId,
      prep: 'frames',
      jobName: 'genvora.prep.extract-actor',
    })
    return {
      outcome: 'prep_not_ready',
      code: PREP_NOT_READY,
      prep: 'chunk',
      jobName: GENVORA_JOB.prepChunk,
      subjectId,
    }
  }

  try {
    const modelId = feature.getFalModelId(submissionInput as never)
    const basePayload = feature.buildFalPayload(submissionInput as never) as Record<string, unknown>
    const providerVideo = stringField(submissionInput.providerVideoStoragePath)
    const providerAudio = stringField(submissionInput.providerAudioStoragePath)
    const rawPayload: Record<string, unknown> = {
      ...basePayload,
      ...(providerVideo ? { providerVideoStoragePath: providerVideo } : {}),
      ...(providerAudio ? { providerAudioStoragePath: providerAudio } : {}),
      ...(framePaths.length > 0 ? { tempFrameStoragePaths: framePaths } : {}),
    }
    const falPayload = await resolveFalMedia({
      feature,
      media: input.media,
      subjectId,
      payload: rawPayload,
    })
    const adapted = adaptProviderPayload(feature, modelId, submissionInput, falPayload)
    const webhookUrl = falWebhookUrl({
      baseUrl: input.webhookBaseUrl,
      subjectId,
      token: input.webhookSecret,
      chunk: input.chunk,
      allowMissingBase: input.mockMode,
    })
    log(input, 'generation.providerRequest', {
      subjectId,
      featureId: feature.featureId,
      modelId,
      adapter: adapted.adapterId,
      payloadKeys: Object.keys(adapted.payload).sort().join(','),
    })
    log(input, 'generation.webhookUrl', { subjectId, featureId: feature.featureId, url: webhookUrl })
    const submitted = await input.fal.submitWithWebhook(modelId, adapted.payload, webhookUrl, subjectId)
    const providerRequest = await input.recordAccepted({
      subjectId,
      provider: 'fal',
      modelId,
      requestId: submitted.requestId,
      gatewayRequestId: submitted.gatewayRequestId ?? null,
      chunkIndex: input.chunk ?? null,
    })
    await input.submissions.appendProviderRequestId(subjectId, submitted.requestId)
    await input.submissions.markStatus(subjectId, 'accepted')
    log(input, 'generation.submissionAccepted', {
      subjectId,
      featureId: feature.featureId,
      modelId,
      requestId: submitted.requestId,
    })
    return {
      outcome: 'accepted',
      subjectId,
      modelId,
      requestId: submitted.requestId,
      providerRequest,
    }
  } catch (error) {
    if (error instanceof FalKeyMissingError || error instanceof WebhookUrlMissingError) {
      return fail(input, error.code, error.code)
    }
    const message = error instanceof Error ? error.message : 'SUBMIT_FAILED'
    return fail(input, 'SUBMIT_FAILED', message)
  }
}

function requiredPrep(feature: GenerationFeatureConfig, input: Record<string, unknown>): PrepKind | null {
  if (feature.featureId === 'image-to-lip-sync' && input.imageToLipSyncChunkPrepared !== true) {
    return 'chunk'
  }
  const video = resolveFeatureInputRestrictions(feature, input).video as VideoInputRestrictions | undefined
  if (video?.maxDurationSecondsHandledBySplitting === true) return 'split'
  if (video?.requireProviderFitVideoReencode === true) return 'fit'
  if (typeof video?.maxInputLongestSidePixels === 'number' && video.maxInputLongestSidePixels > 0) return 'fit'
  if (typeof video?.maxFileSizeBytes === 'number' && video.maxFileSizeBytes > 0) return 'fit'
  return null
}

async function fail(
  input: ProcessSubmissionInput,
  code: string,
  message: string,
): Promise<ProcessSubmissionResult> {
  const errors: SubmissionError[] = [{ code, message: redactSecrets(message, input.webhookSecret) }]
  await input.submissions.markStatus(input.subjectId, 'failed', errors)
  log(input, 'generation.submissionFailed', { subjectId: input.subjectId, code })
  return { outcome: 'failed', code, subjectId: input.subjectId }
}

function log(input: ProcessSubmissionInput, event: string, fields: Record<string, string>): void {
  const emit = input.log
  if (!emit) return
  const safe: Record<string, string> = {}
  for (const [key, value] of Object.entries(fields)) {
    safe[key] = redactSecrets(value, input.webhookSecret)
  }
  emit(event, safe)
}

async function resolveFalMedia(args: {
  feature: GenerationFeatureConfig
  media: MediaPort
  subjectId: string
  payload: Record<string, unknown>
}): Promise<Record<string, unknown>> {
  let payload = { ...args.payload }
  const urlFor = (mediaId: string) =>
    args.media.resolveUrl({ subjectId: args.subjectId, mediaId, purpose: 'fal' })

  const providerVideo = stringField(payload.providerVideoStoragePath)
  const videoAssetId = stringField(payload.videoAssetId)
  if (providerVideo) {
    const videoUrl = await urlFor(providerVideo)
    payload = omit(payload, ['videoAssetId', 'providerVideoStoragePath'])
    payload.video_url = videoUrl
  } else if (videoAssetId) {
    const videoUrl = await urlFor(videoAssetId)
    payload = omit(payload, ['videoAssetId'])
    payload.video_url = videoUrl
  }

  const imageAssetId = stringField(payload.imageAssetId)
  if (imageAssetId) {
    const imageUrl = await urlFor(imageAssetId)
    payload = omit(payload, ['imageAssetId'])
    payload.image_url = imageUrl
  }

  const providerAudio = stringField(payload.providerAudioStoragePath)
  const audioAssetId = stringField(payload.audioAssetId)
  if (providerAudio) {
    const audioUrl = await urlFor(providerAudio)
    payload = omit(payload, ['audioAssetId', 'providerAudioStoragePath'])
    payload.audio_url = audioUrl
  } else if (audioAssetId) {
    const audioUrl = await urlFor(audioAssetId)
    payload = omit(payload, ['audioAssetId'])
    payload.audio_url = audioUrl
  }

  const referenceImageAssetIds = stringList(payload.referenceImageAssetIds)
  const referenceVideoAssetIds = stringList(payload.referenceVideoAssetIds)
  const referenceAudioAssetIds = stringList(payload.referenceAudioAssetIds)
  const firstFrameAssetId = stringField(payload.firstFrameAssetId)
  const lastFrameAssetId = stringField(payload.lastFrameAssetId)
  const tempFrames = stringList(payload.tempFrameStoragePaths)

  let imageUrls: string[] = []
  if (tempFrames.length > 0) {
    for (const frame of tempFrames) imageUrls.push(await urlFor(frame))
  } else {
    for (const id of referenceImageAssetIds) imageUrls.push(await urlFor(id))
  }
  const firstFrameUrl = firstFrameAssetId ? await urlFor(firstFrameAssetId) : undefined
  const lastFrameUrl = lastFrameAssetId ? await urlFor(lastFrameAssetId) : undefined
  const hasReferenceMedia =
    referenceImageAssetIds.length > 0 || referenceVideoAssetIds.length > 0 || referenceAudioAssetIds.length > 0
  const isSeedance = args.feature.featureId === 'seedance-2-0' || args.feature.featureId === 'seedance-2-0-mini'
  if (isSeedance && hasReferenceMedia) {
    if (firstFrameUrl) imageUrls = [firstFrameUrl, ...imageUrls]
    if (lastFrameUrl) imageUrls = [...imageUrls, lastFrameUrl]
  }

  const videoUrls: string[] = []
  for (const id of referenceVideoAssetIds) videoUrls.push(await urlFor(id))
  const audioUrls: string[] = []
  for (const id of referenceAudioAssetIds) audioUrls.push(await urlFor(id))

  payload = omit(payload, [
    'referenceImageAssetIds',
    'referenceVideoAssetIds',
    'referenceAudioAssetIds',
    'firstFrameAssetId',
    'lastFrameAssetId',
    'tempFrameStoragePaths',
    'providerVideoStoragePath',
    'providerAudioStoragePath',
  ])
  const useFrameUrls = !isSeedance || !hasReferenceMedia
  payload = {
    ...payload,
    ...(imageUrls.length > 0 ? { image_urls: imageUrls } : {}),
    ...(videoUrls.length > 0 ? { video_urls: videoUrls } : {}),
    ...(audioUrls.length > 0 ? { audio_urls: audioUrls } : {}),
    ...(firstFrameUrl && useFrameUrls ? { image_url: firstFrameUrl, first_frame_url: firstFrameUrl } : {}),
    ...(lastFrameUrl && useFrameUrls ? { last_frame_url: lastFrameUrl } : {}),
  }

  const infer = args.feature.inferAspectRatioFromFirstFrame
  const forceInfer = args.feature.featureId === 'seedance-2-0'
  if (
    infer &&
    firstFrameAssetId &&
    (payload.aspect_ratio === 'auto' || forceInfer) &&
    (useFrameUrls || forceInfer)
  ) {
    const probe = await args.media.probe({ subjectId: args.subjectId, mediaId: firstFrameAssetId })
    if (
      typeof probe.width === 'number' &&
      typeof probe.height === 'number' &&
      probe.width > 0 &&
      probe.height > 0
    ) {
      payload = {
        ...payload,
        aspect_ratio: inferClosestAspectRatio(probe.width, probe.height, infer.allowedRatios),
      }
    }
  }
  return payload
}

function inferClosestAspectRatio(width: number, height: number, allowedRatios: readonly string[]): string {
  if (allowedRatios.length === 0) return '1:1'
  const imageRatio = width / height
  let best = { ratio: allowedRatios[0] ?? '1:1', err: Infinity }
  for (const ratio of allowedRatios) {
    const [w, h] = ratio.split(':').map(Number)
    if (!Number.isFinite(w) || !Number.isFinite(h) || !h) continue
    const err = Math.abs(imageRatio - w / h)
    if (err < best.err) best = { ratio, err }
  }
  return best.ratio
}

function callApiKey(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined
  const key = (value as { apiKey?: unknown }).apiKey
  if (typeof key !== 'string') return undefined
  const trimmed = key.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function stringField(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
}

function omit(record: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const next = { ...record }
  for (const key of keys) delete next[key]
  return next
}
