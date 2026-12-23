import type { GenVoraJob } from '../queue/jobs.js'
import { GENVORA_JOB } from '../queue/jobs.js'
import {
  IDEOGRAM_46_LAYERIZE_MAX_FILE_BYTES,
  IDEOGRAM_46_TWO_K_PIXELS,
} from '../registry/features/ideogram-4-6-fal-limits.js'
import { ideogram46Mode, ideogram46OutputPixels } from '../registry/features/ideogram-4-6.js'
import { NANO_BANANA_21_CONTEXT_MAX_FILE_BYTES } from '../registry/features/nano-banana-2-1-fal-limits.js'
import {
  MIRELO_SFX_20_VIDEO_MAX_FILE_BYTES,
  mireloSfx20DurationBounds,
} from '../registry/features/mirelo-sfx-2-0-fal-limits.js'
import { mireloSfx20Mode } from '../registry/features/mirelo-sfx-2-0.js'
import {
  BIREFNET_V2_DYNAMIC_MODEL,
  BIREFNET_V2_DYNAMIC_SIDE_MAX,
  BIREFNET_V2_DYNAMIC_SIDE_MIN,
} from '../registry/features/birefnet-v2-fal-limits.js'
import {
  BIREFNET_V2_SOURCE_IMAGE_HEIGHT_KEY,
  BIREFNET_V2_SOURCE_IMAGE_WIDTH_KEY,
  birefnetV2Mode,
} from '../registry/features/birefnet-v2.js'
import { ELEVENLABS_MUSIC_25_AUDIO_WINDOW_MS_MAX } from '../registry/features/elevenlabs-music-2-5-fal-limits.js'
import { elevenLabsMusic25AudioAssetIds } from '../registry/features/elevenlabs-music-2-5.js'
import { resolveFeatureInputRestrictions } from '../registry/resolveInputRestrictions.js'
import type { GenerationFeatureConfig, ImageInputRestrictions } from '../registry/types.js'
import type { BillingPort, MediaPort, SubmissionContext, SubmissionContextPort, SubmissionError } from '../server/ports.js'
import type { ProviderRequest, RecordAcceptedInput } from '../storage/types.js'
import { chargeSubmission, refundRecordedDebit, type DebitLookup } from './billing.js'
import { adaptProviderPayload } from './payload-adapters/registry.js'
import { decidePrep, type PrepKind } from './prep/decide.js'
import { PREP_FAILED, isPrepFailed } from './prep/fail.js'
import {
  mergeStoredInput,
  REFERENCE_IMAGE_SIZES_KEY,
  SOURCE_IMAGE_HEIGHT_KEY,
  SOURCE_IMAGE_WIDTH_KEY,
  stringField,
  stringList,
} from './prep/input.js'
import { resolveProviderImageId } from './reference-images/local-reference-image.js'
import { falWebhookUrl, redactSecrets, WebhookUrlMissingError } from './webhooks.js'
import { enrichElevenLabsBillingInput } from './jobs/enrich-input.js'

export type { PrepKind }
export const INPUT_INVALID = 'INPUT_INVALID'
export const UNKNOWN_FEATURE = 'UNKNOWN_FEATURE'
export { PREP_FAILED }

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
  openai_chat: GENVORA_JOB.openaiChat,
  openai_transcription: GENVORA_JOB.openaiTranscribe,
  anthropic_messages: GENVORA_JOB.anthropicMessages,
  gemini_generate_content: GENVORA_JOB.geminiGenerate,
  gemini_live_translate: GENVORA_JOB.geminiLiveTranslate,
}

export type ProcessSubmissionResult =
  | { outcome: 'skipped'; reason: 'not_pending'; subjectId: string }
  | { outcome: 'failed'; code: string; subjectId: string }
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
  billing: BillingPort
  features: ReadonlyMap<string, GenerationFeatureConfig>
  fal: {
    submitWithWebhook(
      modelId: string,
      payload: Record<string, unknown>,
      webhookUrl: string,
      subjectId: string,
    ): Promise<{ requestId: string; gatewayRequestId?: string }>
  }
  mockMode: boolean
  webhookBaseUrl?: string
  webhookSecret?: string
  chunk?: number
  /** Set by a prep handler. A chunk index skips another prep decision and submits that media. */
  prepared?: boolean
  videoMediaId?: string
  audioMediaId?: string
  recordAccepted: (entry: RecordAcceptedInput) => Promise<ProviderRequest>
  debits: DebitLookup
  rememberChunkRequest?: (requestId: string, chunkIndex: number) => Promise<void>
  enqueue: (job: GenVoraJob) => Promise<{ id: string; queueName: string }>
  log?: (event: string, fields: Record<string, string>) => void
}

/**
 * Runs one pending subject.
 * Fit, split, normalize, and chunk enqueue genvora.prep.* and set status preparing.
 * They do not call Fal and do not run ffmpeg. The prep handler does the MediaPort transform.
 * A prepared chunk submit sends that chunk to Fal. ElevenLabs routes enqueue their own jobs.
 * A positive cost debits through BillingPort before enqueue. A stored debit is not charged again.
 * Provider and prep failure refund that debit once.
 */
export async function processSubmission(input: ProcessSubmissionInput): Promise<ProcessSubmissionResult> {
  const subjectId = input.subjectId
  const context = await input.submissions.get(subjectId)
  const followUp =
    input.prepared === true &&
    (context.status === 'pending' || context.status === 'preparing' || context.status === 'accepted')
  if (context.status !== 'pending' && !followUp) {
    return { outcome: 'skipped', reason: 'not_pending', subjectId }
  }

  const feature = input.features.get(context.featureId)
  if (!feature) {
    return fail(input, context, UNKNOWN_FEATURE, `Unknown feature: ${context.featureId}`)
  }

  const parsed = feature.generationInputSchema.safeParse(context.input)
  if (!parsed.success) {
    return fail(input, context, INPUT_INVALID, 'Stored generation input is invalid')
  }
  let submissionInput = mergeStoredInput(context.input, parsed.data as Record<string, unknown>)
  const apiKey = callApiKey(context.input)
  try {
    const enriched = await enrichElevenLabsBillingInput({
      featureId: feature.featureId,
      media: input.media,
      subjectId,
      input: submissionInput,
    })
    submissionInput = enriched
    await input.submissions.replaceInput(subjectId, enriched)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ENRICH_FAILED'
    return fail(input, context, 'ENRICH_FAILED', message)
  }

  if (feature.featureId === 'pixverse-vibemv' || feature.featureId === 'ltx-2-5-audio-to-video') {
    const audioAssetId = stringField(submissionInput.audioAssetId)
    if (audioAssetId) {
      try {
        const probe = await input.media.probe({ subjectId, mediaId: audioAssetId })
        const duration = probe.durationSeconds
        if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0) {
          submissionInput = { ...submissionInput, audioDurationSeconds: duration }
          await input.submissions.replaceInput(subjectId, submissionInput)
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'ENRICH_FAILED'
        return fail(input, context, 'ENRICH_FAILED', message)
      }
    }
  }

  if (feature.featureId === 'mirelo-sfx-2-0') {
    const videoAssetId = stringField(submissionInput.videoAssetId)
    if (videoAssetId) {
      try {
        const probe = await input.media.probe({ subjectId, mediaId: videoAssetId })
        const size = probe.fileSizeBytes
        if (typeof size === 'number' && Number.isFinite(size) && size > MIRELO_SFX_20_VIDEO_MAX_FILE_BYTES) {
          return fail(input, context, INPUT_INVALID, 'Mirelo SFX 2.0 video is larger than 8 MB')
        }
        const duration = probe.durationSeconds
        if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0) {
          const requested = finitePositive(submissionInput.duration) ?? finiteDurationString(submissionInput.duration)
          const fallback = requested ?? mireloSfx20DurationBounds(mireloSfx20Mode(submissionInput)).fallback
          submissionInput = {
            ...submissionInput,
            videoDurationSeconds: duration,
            ...(fallback > duration ? { duration } : {}),
          }
          await input.submissions.replaceInput(subjectId, submissionInput)
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'ENRICH_FAILED'
        return fail(input, context, 'ENRICH_FAILED', message)
      }
    }
  }

  if (feature.featureId === 'gpt-image-2-6') {
    try {
      const mismatch = await gptImage26MarkupMismatch(input.media, subjectId, submissionInput)
      if (mismatch) {
        return fail(input, context, INPUT_INVALID, mismatch)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'ENRICH_FAILED'
      return fail(input, context, 'ENRICH_FAILED', message)
    }
  }

  if (feature.featureId === 'gpt-image-2-5-flare') {
    try {
      const sizes = await gptImage25FlareReferenceSizes(input.media, subjectId, submissionInput)
      if (sizes) {
        submissionInput = { ...submissionInput, [REFERENCE_IMAGE_SIZES_KEY]: sizes }
        await input.submissions.replaceInput(subjectId, submissionInput)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'ENRICH_FAILED'
      return fail(input, context, 'ENRICH_FAILED', message)
    }
  }

  if (feature.featureId === 'nano-banana-2-1') {
    try {
      const oversized = await nanoBanana21ContextTooLarge(input.media, subjectId, submissionInput)
      if (oversized) {
        return fail(input, context, INPUT_INVALID, oversized)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'ENRICH_FAILED'
      return fail(input, context, 'ENRICH_FAILED', message)
    }
  }

  if (feature.featureId === 'birefnet-v2') {
    try {
      const probed = await birefnetV2Probe(input.media, subjectId, submissionInput)
      if (probed.issue) {
        return fail(input, context, INPUT_INVALID, probed.issue)
      }
      if (probed.next) {
        submissionInput = probed.next
        await input.submissions.replaceInput(subjectId, submissionInput)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'ENRICH_FAILED'
      return fail(input, context, 'ENRICH_FAILED', message)
    }
  }

  if (feature.featureId === 'elevenlabs-music-2-5') {
    try {
      const issue = await elevenLabsMusic25Probe(input.media, subjectId, submissionInput)
      if (issue) {
        return fail(input, context, INPUT_INVALID, issue)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'ENRICH_FAILED'
      return fail(input, context, 'ENRICH_FAILED', message)
    }
  }

  if (feature.featureId === 'ideogram-4-6') {
    try {
      const probed = await ideogram46Probe(input.media, subjectId, submissionInput)
      if (probed.issue) {
        return fail(input, context, INPUT_INVALID, probed.issue)
      }
      if (probed.width != null && probed.height != null) {
        submissionInput = {
          ...submissionInput,
          [SOURCE_IMAGE_WIDTH_KEY]: probed.width,
          [SOURCE_IMAGE_HEIGHT_KEY]: probed.height,
        }
        await input.submissions.replaceInput(subjectId, submissionInput)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'ENRICH_FAILED'
      return fail(input, context, 'ENRICH_FAILED', message)
    }
  }

  if (
    feature.featureId === 'translate-audio' ||
    feature.featureId === 'pixverse-vibemv' ||
    feature.featureId === 'ltx-2-5-audio-to-video' ||
    feature.featureId === 'mirelo-sfx-2-0' ||
    feature.featureId === 'birefnet-v2'
  ) {
    const checked = feature.generationInputSchema.safeParse(submissionInput)
    const duration = submissionInput.audioDurationSeconds
    const videoDuration = submissionInput.videoDurationSeconds
    if (
      !checked.success ||
      ((feature.featureId === 'pixverse-vibemv' || feature.featureId === 'ltx-2-5-audio-to-video') &&
        typeof duration !== 'number') ||
      ((feature.featureId === 'mirelo-sfx-2-0' || feature.featureId === 'birefnet-v2') &&
        typeof submissionInput.videoAssetId === 'string' &&
        typeof videoDuration !== 'number')
    ) {
      return fail(input, context, INPUT_INVALID, 'Stored generation input is invalid')
    }
  }

  const charge = await chargeSubmission({
    subjectId,
    accountId: context.accountId,
    feature,
    input: submissionInput,
    billing: input.billing,
    debits: input.debits,
  })
  if (!charge.ok) {
    if (charge.pending) return { outcome: 'failed', code: charge.code, subjectId }
    return fail(input, context, charge.code, charge.code)
  }
  const refundOnFailure = charge.credits > 0

  if (feature.executionRoute !== 'fal_prepare_and_submit') {
    const jobName = PLACEHOLDER_JOB[feature.executionRoute]
    if (!jobName) {
      return fail(input, context, 'UNKNOWN_ROUTE', `No placeholder job for ${feature.executionRoute}`, refundOnFailure)
    }
    try {
      await input.enqueue({
        name: jobName,
        data: apiKey ? { subjectId, apiKey } : { subjectId },
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'ENQUEUE_FAILED'
      return fail(input, context, 'ENQUEUE_FAILED', message, refundOnFailure)
    }
    await input.submissions.markStatus(subjectId, 'queued')
    log(input, 'generation.placeholderEnqueued', { subjectId, featureId: feature.featureId, jobName })
    return { outcome: 'enqueued', jobName, subjectId }
  }

  const framePaths = stringList(submissionInput.tempFrameStoragePaths)
  if (feature.featureId === 'extract-actor' && feature.framePrep === 'host-preprocess' && framePaths.length === 0) {
    return fail(
      input,
      context,
      'FRAMES_REQUIRED',
      'Extract Actor generation must complete frame extraction before provider submission',
      refundOnFailure,
    )
  }

  const submitChunk = input.prepared === true && input.chunk !== undefined
  if (!submitChunk) {
    const prep = await decidePrep({
      feature,
      input: submissionInput,
      probe: (mediaId) => input.media.probe({ subjectId, mediaId }),
    })
    if (prep) {
      await input.submissions.markStatus(subjectId, 'preparing')
      try {
        await input.enqueue({ name: prep.jobName, data: { subjectId } })
      } catch (error) {
        const message = error instanceof Error ? error.message : PREP_FAILED
        return fail(input, context, PREP_FAILED, message, refundOnFailure)
      }
      log(input, 'generation.prepQueued', {
        subjectId,
        featureId: feature.featureId,
        prep: prep.kind,
        jobName: prep.jobName,
      })
      return { outcome: 'enqueued', jobName: prep.jobName, subjectId }
    }
  }

  if (input.videoMediaId) {
    submissionInput = { ...submissionInput, providerVideoStoragePath: input.videoMediaId }
  }
  if (input.audioMediaId) {
    submissionInput = { ...submissionInput, providerAudioStoragePath: input.audioMediaId }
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
      submissionInput,
    })
    const adapted = adaptProviderPayload(feature, modelId, submissionInput, falPayload)
    if (feature.featureId === 'pixverse-vibemv' && typeof adapted.payload.audio_url !== 'string') {
      return fail(input, context, 'SUBMIT_FAILED', 'PixVerse VibeMV audio URL is missing', refundOnFailure)
    }
    if (feature.featureId === 'ltx-2-5-audio-to-video') {
      if (typeof adapted.payload.audio_url !== 'string') {
        return fail(input, context, 'SUBMIT_FAILED', 'LTX 2.5 audio URL is missing', refundOnFailure)
      }
      if (stringField(submissionInput.imageAssetId) && typeof adapted.payload.image_url !== 'string') {
        return fail(input, context, 'SUBMIT_FAILED', 'LTX 2.5 first-frame image URL is missing', refundOnFailure)
      }
    }
    if (
      feature.featureId === 'mirelo-sfx-2-0' &&
      stringField(submissionInput.videoAssetId) &&
      typeof adapted.payload.video_url !== 'string'
    ) {
      return fail(input, context, 'SUBMIT_FAILED', 'Mirelo SFX 2.0 video URL is missing', refundOnFailure)
    }
    if (feature.featureId === 'birefnet-v2') {
      if (stringField(submissionInput.imageAssetId) && typeof adapted.payload.image_url !== 'string') {
        return fail(input, context, 'SUBMIT_FAILED', 'BiRefNet v2 image URL is missing', refundOnFailure)
      }
      if (stringField(submissionInput.videoAssetId) && typeof adapted.payload.video_url !== 'string') {
        return fail(input, context, 'SUBMIT_FAILED', 'BiRefNet v2 video URL is missing', refundOnFailure)
      }
    }
    if (feature.featureId === 'elevenlabs-music-2-5') {
      const expected = elevenLabsMusic25AudioAssetIds(submissionInput).length
      if (expected > 0 && elevenLabsMusic25ResolvedAudioUrlCount(adapted.payload.composition_plan) !== expected) {
        return fail(input, context, 'SUBMIT_FAILED', 'ElevenLabs Music 2.5 audio reference URL is missing', refundOnFailure)
      }
    }
    if (
      feature.featureId === 'nano-banana-2-1' &&
      modelId.endsWith('/edit') &&
      !hasNanoBanana21EditContext(adapted.payload)
    ) {
      return fail(input, context, 'SUBMIT_FAILED', 'Nano Banana 2.1 edit context URL is missing', refundOnFailure)
    }
    if (feature.featureId === 'flux-schnell' && modelId.endsWith('/redux') && typeof adapted.payload.image_url !== 'string') {
      return fail(input, context, 'SUBMIT_FAILED', 'FLUX.1 schnell Redux image URL is missing', refundOnFailure)
    }
    if (feature.featureId === 'gpt-image-2-6' && modelId.endsWith('/edit')) {
      const images = Array.isArray(adapted.payload.image_urls)
        ? adapted.payload.image_urls.filter((url) => typeof url === 'string' && url.length > 0)
        : []
      if (images.length === 0) {
        return fail(input, context, 'SUBMIT_FAILED', 'GPT Image 2.6 edit image URL is missing', refundOnFailure)
      }
      if (stringField(submissionInput.maskAssetId) && typeof adapted.payload.mask_url !== 'string') {
        return fail(input, context, 'SUBMIT_FAILED', 'GPT Image 2.6 mask URL is missing', refundOnFailure)
      }
      if (stringField(submissionInput.markupAssetId) && typeof adapted.payload.markup_image_url !== 'string') {
        return fail(input, context, 'SUBMIT_FAILED', 'GPT Image 2.6 markup URL is missing', refundOnFailure)
      }
    }
    if (feature.featureId === 'ideogram-4-6' && (modelId.endsWith('/edit') || modelId.endsWith('/layerize'))) {
      if (typeof adapted.payload.image_url !== 'string') {
        return fail(input, context, 'SUBMIT_FAILED', 'Ideogram 4.6 source image URL is missing', refundOnFailure)
      }
      if (stringField(submissionInput.maskAssetId) && typeof adapted.payload.mask_url !== 'string') {
        return fail(input, context, 'SUBMIT_FAILED', 'Ideogram 4.6 mask URL is missing', refundOnFailure)
      }
      const requestedRefs = stringList(submissionInput.referenceImageAssetIds)
      const resolvedRefs = Array.isArray(adapted.payload.reference_image_urls)
        ? adapted.payload.reference_image_urls.filter((url) => typeof url === 'string' && url.length > 0)
        : []
      if (requestedRefs.length > 0 && resolvedRefs.length < requestedRefs.length) {
        return fail(input, context, 'SUBMIT_FAILED', 'Ideogram 4.6 reference image URL is missing', refundOnFailure)
      }
    }
    if (feature.featureId === 'gpt-image-2-5-flare' && modelId.endsWith('/edit')) {
      const images = Array.isArray(adapted.payload.image_urls)
        ? adapted.payload.image_urls.filter((url) => typeof url === 'string' && url.length > 0)
        : []
      if (images.length === 0) {
        return fail(input, context, 'SUBMIT_FAILED', 'GPT Image 2.5 Flare edit image URL is missing', refundOnFailure)
      }
      if (stringField(submissionInput.maskAssetId) && typeof adapted.payload.mask_url !== 'string') {
        return fail(input, context, 'SUBMIT_FAILED', 'GPT Image 2.5 Flare mask URL is missing', refundOnFailure)
      }
    }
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
    if (input.chunk !== undefined && input.rememberChunkRequest) {
      await input.rememberChunkRequest(submitted.requestId, input.chunk)
      const gateway = submitted.gatewayRequestId?.trim()
      if (gateway && gateway !== submitted.requestId) {
        await input.rememberChunkRequest(gateway, input.chunk)
      }
    }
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
    if (isPrepFailed(error)) {
      return fail(input, context, PREP_FAILED, error instanceof Error ? error.message : PREP_FAILED, refundOnFailure)
    }
    if (hasCode(error, 'FAL_KEY_MISSING') || error instanceof WebhookUrlMissingError) {
      const code = error instanceof WebhookUrlMissingError ? error.code : 'FAL_KEY_MISSING'
      return fail(input, context, code, code, refundOnFailure)
    }
    const message = error instanceof Error ? error.message : 'SUBMIT_FAILED'
    return fail(input, context, 'SUBMIT_FAILED', message, refundOnFailure)
  }
}

function hasCode(error: unknown, code: string): boolean {
  return error !== null && typeof error === 'object' && 'code' in error && error.code === code
}

async function fail(
  input: ProcessSubmissionInput,
  context: SubmissionContext,
  code: string,
  message: string,
  refund = false,
): Promise<ProcessSubmissionResult> {
  const errors: SubmissionError[] = [{ code, message: redactSecrets(message, input.webhookSecret) }]
  await input.submissions.markStatus(input.subjectId, 'failed', errors)
  if (refund) {
    await refundRecordedDebit({
      subjectId: input.subjectId,
      accountId: context.accountId,
      reason: code,
      billing: input.billing,
      debits: input.debits,
    })
  }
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
  submissionInput: Record<string, unknown>
}): Promise<Record<string, unknown>> {
  let payload = { ...args.payload }
  const restrictions = resolveFeatureInputRestrictions(args.feature, args.submissionInput)
  const convertImage = (mediaId: string, rules?: ImageInputRestrictions) =>
    resolveProviderImageId({
      media: args.media,
      subjectId: args.subjectId,
      mediaId,
      rules,
    })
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

  const youtubeUrl = stringField(payload.youtubeUrl)
  if (youtubeUrl) {
    payload = omit(payload, ['youtubeUrl'])
    if (!stringField(payload.video_url)) payload.video_url = youtubeUrl
  }

  const pdfAssetId = stringField(payload.pdfAssetId)
  if (pdfAssetId) {
    const pdfUrl = await urlFor(pdfAssetId)
    payload = omit(payload, ['pdfAssetId'])
    payload.pdf_url = pdfUrl
  }

  const rawImageAssetId = stringField(payload.imageAssetId)
  const imageAssetId = rawImageAssetId ? await convertImage(rawImageAssetId, restrictions.image) : undefined
  if (imageAssetId) {
    const imageUrl = await urlFor(imageAssetId)
    payload = omit(payload, ['imageAssetId'])
    payload.image_url = imageUrl
  }

  const rawStyleImageAssetId = stringField(payload.styleImageAssetId)
  const styleImageAssetId = rawStyleImageAssetId
    ? await convertImage(rawStyleImageAssetId, restrictions.image)
    : undefined
  if (styleImageAssetId) {
    const styleImageUrl = await urlFor(styleImageAssetId)
    payload = omit(payload, ['styleImageAssetId'])
    payload.style_image_url = styleImageUrl
  }

  const rawMaskAssetId = stringField(payload.maskAssetId)
  const maskAssetId = rawMaskAssetId ? await convertImage(rawMaskAssetId, restrictions.image) : undefined
  if (maskAssetId) {
    const maskUrl = await urlFor(maskAssetId)
    payload = omit(payload, ['maskAssetId'])
    payload.mask_url = maskUrl
  }

  const rawMarkupAssetId = stringField(payload.markupAssetId)
  const markupAssetId = rawMarkupAssetId ? await convertImage(rawMarkupAssetId, restrictions.image) : undefined
  if (markupAssetId) {
    const markupUrl = await urlFor(markupAssetId)
    payload = omit(payload, ['markupAssetId'])
    payload.markup_image_url = markupUrl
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

  payload = await resolveCompositionPlanAudio(payload, urlFor)

  const referenceImageAssetIds: string[] = []
  for (const id of stringList(payload.referenceImageAssetIds)) {
    referenceImageAssetIds.push(await convertImage(id, restrictions.referenceImages))
  }
  const referenceVideoAssetIds = stringList(payload.referenceVideoAssetIds)
  const referenceAudioAssetIds = stringList(payload.referenceAudioAssetIds)
  const originalFirstFrameId = stringField(payload.firstFrameAssetId)
  const firstFrameAssetId = originalFirstFrameId
    ? await convertImage(originalFirstFrameId, restrictions.firstFrame)
    : undefined
  const rawLastFrameId = stringField(payload.lastFrameAssetId)
  const lastFrameAssetId = rawLastFrameId ? await convertImage(rawLastFrameId, restrictions.lastFrame) : undefined
  const tempFrames = stringList(payload.tempFrameStoragePaths)

  let imageUrls: string[] = []
  if (tempFrames.length > 0) {
    for (const frame of tempFrames) imageUrls.push(await urlFor(frame))
  } else {
    for (const id of referenceImageAssetIds) imageUrls.push(await urlFor(id))
  }
  const firstFrameUrl = firstFrameAssetId ? await urlFor(firstFrameAssetId) : undefined
  const lastFrameUrl = lastFrameAssetId ? await urlFor(lastFrameAssetId) : undefined
  const resolvedKeyframes: Array<{ image_url: string; frame_index: number }> = []
  if (Array.isArray(payload.keyframes)) {
    for (const item of payload.keyframes) {
      if (!item || typeof item !== 'object') {
        throw new Error('Keyframe is missing an image or frame index')
      }
      const record = item as Record<string, unknown>
      const assetId = stringField(record.imageAssetId)
      const frameIndex = record.frameIndex
      if (!assetId || typeof frameIndex !== 'number' || !Number.isInteger(frameIndex) || frameIndex < 0) {
        throw new Error('Keyframe is missing an image or frame index')
      }
      const converted = await convertImage(assetId, restrictions.firstFrame ?? restrictions.referenceImages)
      resolvedKeyframes.push({ image_url: await urlFor(converted), frame_index: frameIndex })
    }
  }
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
    'keyframes',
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
    ...(resolvedKeyframes.length > 0 ? { keyframes: resolvedKeyframes } : {}),
  }

  const infer = args.feature.inferAspectRatioFromFirstFrame
  const forceInfer = args.feature.featureId === 'seedance-2-0'
  if (
    infer &&
    firstFrameAssetId &&
    (payload.aspect_ratio === 'auto' || forceInfer) &&
    (useFrameUrls || forceInfer)
  ) {
    const probe = await args.media.probe({
      subjectId: args.subjectId,
      mediaId: originalFirstFrameId ?? firstFrameAssetId,
    })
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

function omit(record: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const next = { ...record }
  for (const key of keys) delete next[key]
  return next
}

async function gptImage26MarkupMismatch(
  media: MediaPort,
  subjectId: string,
  input: Record<string, unknown>,
): Promise<string | undefined> {
  const markupAssetId = stringField(input.markupAssetId)
  const firstReference = stringList(input.referenceImageAssetIds)[0]
  if (!markupAssetId || !firstReference) return undefined
  const [reference, markup] = await Promise.all([
    media.probe({ subjectId, mediaId: firstReference }),
    media.probe({ subjectId, mediaId: markupAssetId }),
  ])
  const referenceWidth = typeof reference.width === 'number' && Number.isFinite(reference.width) ? reference.width : undefined
  const referenceHeight =
    typeof reference.height === 'number' && Number.isFinite(reference.height) ? reference.height : undefined
  const markupWidth = typeof markup.width === 'number' && Number.isFinite(markup.width) ? markup.width : undefined
  const markupHeight = typeof markup.height === 'number' && Number.isFinite(markup.height) ? markup.height : undefined
  if (
    referenceWidth == null ||
    referenceHeight == null ||
    markupWidth == null ||
    markupHeight == null
  ) {
    return undefined
  }
  if (referenceWidth !== markupWidth || referenceHeight !== markupHeight) {
    return 'GPT Image 2.6 markup must match the first reference image dimensions'
  }
  return undefined
}

async function gptImage25FlareReferenceSizes(
  media: MediaPort,
  subjectId: string,
  input: Record<string, unknown>,
): Promise<Array<{ width?: number; height?: number }> | undefined> {
  const ids = stringList(input.referenceImageAssetIds)
  if (ids.length === 0) return undefined
  const sizes: Array<{ width?: number; height?: number }> = []
  let known = false
  for (const mediaId of ids) {
    const probe = await media.probe({ subjectId, mediaId })
    const width = typeof probe.width === 'number' && Number.isFinite(probe.width) ? probe.width : undefined
    const height = typeof probe.height === 'number' && Number.isFinite(probe.height) ? probe.height : undefined
    if (width != null && height != null) known = true
    sizes.push({
      ...(width != null ? { width } : {}),
      ...(height != null ? { height } : {}),
    })
  }
  return known ? sizes : undefined
}

function hasNanoBanana21EditContext(payload: Record<string, unknown>): boolean {
  const images = Array.isArray(payload.image_urls)
    ? payload.image_urls.filter((url) => typeof url === 'string' && url.length > 0)
    : []
  return images.length > 0 || Boolean(stringField(payload.video_url)) || Boolean(stringField(payload.pdf_url))
}

function finitePositive(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

function finiteDurationString(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return undefined
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}

function integerField(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!/^-?\d+$/.test(trimmed)) return undefined
  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) ? parsed : undefined
}

async function resolveCompositionPlanAudio(
  payload: Record<string, unknown>,
  urlFor: (mediaId: string) => string | Promise<string>,
): Promise<Record<string, unknown>> {
  const plan = payload.composition_plan
  if (!plan || typeof plan !== 'object') return payload
  const chunks = (plan as { chunks?: unknown }).chunks
  if (!Array.isArray(chunks)) return payload
  const nextChunks = []
  for (const chunk of chunks) {
    if (!chunk || typeof chunk !== 'object') {
      nextChunks.push(chunk)
      continue
    }
    const record = { ...(chunk as Record<string, unknown>) }
    const reference = record.audio_reference
    if (reference && typeof reference === 'object') {
      const ref = { ...(reference as Record<string, unknown>) }
      const assetId = stringField(ref.audioAssetId)
      if (assetId) {
        ref.audio_url = await Promise.resolve(urlFor(assetId))
        delete ref.audioAssetId
      }
      record.audio_reference = ref
    }
    nextChunks.push(record)
  }
  return { ...payload, composition_plan: { ...(plan as Record<string, unknown>), chunks: nextChunks } }
}

function elevenLabsMusic25ResolvedAudioUrlCount(plan: unknown): number {
  if (!plan || typeof plan !== 'object') return 0
  const chunks = (plan as { chunks?: unknown }).chunks
  if (!Array.isArray(chunks)) return 0
  let count = 0
  for (const chunk of chunks) {
    if (!chunk || typeof chunk !== 'object') continue
    const reference = (chunk as { audio_reference?: unknown }).audio_reference
    if (!reference || typeof reference !== 'object') continue
    const url = (reference as { audio_url?: unknown }).audio_url
    if (typeof url === 'string' && url.length > 0) count += 1
  }
  return count
}

async function elevenLabsMusic25Probe(
  media: MediaPort,
  subjectId: string,
  input: Record<string, unknown>,
): Promise<string | undefined> {
  const plan = input.compositionPlan
  if (!plan || typeof plan !== 'object') return undefined
  const chunks = (plan as { chunks?: unknown }).chunks
  if (!Array.isArray(chunks)) return undefined
  for (const chunk of chunks) {
    if (!chunk || typeof chunk !== 'object') continue
    const reference = (chunk as { audioReference?: unknown }).audioReference
    if (!reference || typeof reference !== 'object') continue
    const assetId = stringField((reference as { audioAssetId?: unknown }).audioAssetId)
    if (!assetId) continue
    const probe = await media.probe({ subjectId, mediaId: assetId })
    const duration = probe.durationSeconds
    if (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0) continue
    const durationMs = duration * 1000
    const startMs = integerField((reference as { startMs?: unknown }).startMs) ?? 0
    const probedEnd = integerField((reference as { endMs?: unknown }).endMs)
    const endMs = probedEnd ?? Math.min(startMs + ELEVENLABS_MUSIC_25_AUDIO_WINDOW_MS_MAX, durationMs)
    if (startMs >= durationMs || endMs > durationMs) {
      return 'ElevenLabs Music 2.5 audio reference window must lie inside the clip'
    }
  }
  return undefined
}

async function birefnetV2Probe(
  media: MediaPort,
  subjectId: string,
  input: Record<string, unknown>,
): Promise<{ issue?: string; next?: Record<string, unknown> }> {
  const mode = birefnetV2Mode(input)
  if (mode === 'video') {
    const videoAssetId = stringField(input.videoAssetId)
    if (!videoAssetId) return {}
    const probe = await media.probe({ subjectId, mediaId: videoAssetId })
    const duration = probe.durationSeconds
    const width = finitePositive(probe.width)
    const height = finitePositive(probe.height)
    if (input.model === BIREFNET_V2_DYNAMIC_MODEL) {
      for (const side of [width, height]) {
        if (side != null && (side < BIREFNET_V2_DYNAMIC_SIDE_MIN || side > BIREFNET_V2_DYNAMIC_SIDE_MAX)) {
          return { issue: 'BiRefNet v2 Dynamic input sides must be 256 to 2304' }
        }
      }
    }
    const next = {
      ...input,
      ...(typeof duration === 'number' && Number.isFinite(duration) && duration > 0
        ? { videoDurationSeconds: duration }
        : {}),
      ...(width != null ? { [BIREFNET_V2_SOURCE_IMAGE_WIDTH_KEY]: width } : {}),
      ...(height != null ? { [BIREFNET_V2_SOURCE_IMAGE_HEIGHT_KEY]: height } : {}),
    }
    return next === input ? {} : { next }
  }
  const imageAssetId = stringField(input.imageAssetId)
  if (!imageAssetId) return {}
  const probe = await media.probe({ subjectId, mediaId: imageAssetId })
  const width = finitePositive(probe.width)
  const height = finitePositive(probe.height)
  const next = {
    ...input,
    ...(width != null ? { [BIREFNET_V2_SOURCE_IMAGE_WIDTH_KEY]: width } : {}),
    ...(height != null ? { [BIREFNET_V2_SOURCE_IMAGE_HEIGHT_KEY]: height } : {}),
  }
  if (input.model === BIREFNET_V2_DYNAMIC_MODEL) {
    for (const side of [width, height]) {
      if (side != null && (side < BIREFNET_V2_DYNAMIC_SIDE_MIN || side > BIREFNET_V2_DYNAMIC_SIDE_MAX)) {
        return { issue: 'BiRefNet v2 Dynamic input sides must be 256 to 2304' }
      }
    }
  }
  return width != null || height != null ? { next } : {}
}

async function ideogram46Probe(
  media: MediaPort,
  subjectId: string,
  input: Record<string, unknown>,
): Promise<{ issue?: string; width?: number; height?: number }> {
  const imageAssetId = stringField(input.imageAssetId)
  if (!imageAssetId) return {}
  const source = await media.probe({ subjectId, mediaId: imageAssetId })
  const width = finitePositive(source.width)
  const height = finitePositive(source.height)
  const mode = ideogram46Mode({
    mode: input.mode,
    imageAssetId,
    prompt: typeof input.prompt === 'string' ? input.prompt : undefined,
  })
  if (mode === 'layerize') {
    const size = source.fileSizeBytes
    if (typeof size === 'number' && Number.isFinite(size) && size > IDEOGRAM_46_LAYERIZE_MAX_FILE_BYTES) {
      return { issue: 'Ideogram 4.6 layerize image is larger than 50 MB' }
    }
  }
  const maskAssetId = stringField(input.maskAssetId)
  if (maskAssetId && width != null && height != null) {
    const mask = await media.probe({ subjectId, mediaId: maskAssetId })
    const maskWidth = finitePositive(mask.width)
    const maskHeight = finitePositive(mask.height)
    if (maskWidth != null && maskHeight != null && (maskWidth !== width || maskHeight !== height)) {
      return { issue: 'Ideogram 4.6 mask must match the source image dimensions' }
    }
  }
  const xMin = integerField(input.contextXMin)
  const yMin = integerField(input.contextYMin)
  const xMax = integerField(input.contextXMax)
  const yMax = integerField(input.contextYMax)
  if (
    width != null &&
    height != null &&
    xMin != null &&
    yMin != null &&
    xMax != null &&
    yMax != null &&
    (xMin < 0 || yMin < 0 || xMax > width || yMax > height)
  ) {
    return { issue: 'Ideogram 4.6 context window box must lie inside the source image' }
  }
  if (mode === 'edit' && input.quality === 'very_low') {
    const pixels = ideogram46OutputPixels(input as never, {
      ...input,
      ...(width != null ? { sourceImageWidth: width } : {}),
      ...(height != null ? { sourceImageHeight: height } : {}),
    })
    if (typeof pixels === 'number' && pixels > IDEOGRAM_46_TWO_K_PIXELS) {
      return { issue: 'Ideogram 4.6 very_low quality rejects a size larger than 2048×2048 in area' }
    }
  }
  return { width, height }
}

async function nanoBanana21ContextTooLarge(
  media: MediaPort,
  subjectId: string,
  input: Record<string, unknown>,
): Promise<string | undefined> {
  const checks: Array<{ mediaId: string | undefined; label: string }> = [
    { mediaId: stringField(input.videoAssetId), label: 'Video' },
    { mediaId: stringField(input.pdfAssetId), label: 'PDF' },
  ]
  for (const check of checks) {
    if (!check.mediaId) continue
    const probe = await media.probe({ subjectId, mediaId: check.mediaId })
    const size = probe.fileSizeBytes
    if (typeof size === 'number' && Number.isFinite(size) && size > NANO_BANANA_21_CONTEXT_MAX_FILE_BYTES) {
      return `${check.label} context is larger than 15 MB`
    }
  }
  return undefined
}
