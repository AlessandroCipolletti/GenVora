import { GENVORA_JOB } from '../../queue/jobs.js'
import {
  IMAGE_TO_LIP_SYNC_AURORA_AUDIO_MAX_SECONDS,
  IMAGE_TO_LIP_SYNC_AURORA_CHUNK_MAX_SECONDS,
  IMAGE_TO_LIP_SYNC_FABRIC_AUDIO_MAX_SECONDS,
  IMAGE_TO_LIP_SYNC_FABRIC_CHUNK_MAX_SECONDS,
  IMAGE_TO_LIP_SYNC_MODEL_CREATIFY_AURORA,
  IMAGE_TO_LIP_SYNC_MODEL_FABRIC,
  IMAGE_TO_LIP_SYNC_MODEL_SYNC3,
  IMAGE_TO_LIP_SYNC_OMNIHUMAN_AUDIO_MAX_SECONDS,
  IMAGE_TO_LIP_SYNC_OMNIHUMAN_CHUNK_MAX_SECONDS,
  IMAGE_TO_LIP_SYNC_SYNC3_AUDIO_MAX_SECONDS,
  IMAGE_TO_LIP_SYNC_SYNC3_CHUNK_MAX_SECONDS,
} from '../../registry/features/image-to-lip-sync.js'
import {
  VIDEO_LIP_SYNC_DEFAULT_MODEL,
  VIDEO_LIP_SYNC_MODEL_SYNC3,
  VIDEO_LIP_SYNC_MODEL_VEED_V2,
} from '../../registry/features/heygen-lipsync.js'
import { resolveFeatureInputRestrictions } from '../../registry/index.js'
import type { GenerationFeatureConfig, VideoInputRestrictions } from '../../registry/types.js'
import { videoInputExceedsMaxLongestSide } from '../../registry/videoInputProviderFit.js'
import type { MaybePromise, MediaProbe } from '../../server/ports.js'
import {
  IMAGE_TO_LIP_SYNC_CHUNK_PREPARED_KEY,
  LIP_SYNC_NORMALIZATION_DONE_KEY,
  PROVIDER_AUDIO_STORAGE_PATH_KEY,
  PROVIDER_FIT_APPLIED_KEY,
  PROVIDER_VIDEO_STORAGE_PATH_KEY,
  positiveNumber,
  stringField,
} from './input.js'

export type PrepKind = 'fit' | 'split' | 'chunk' | 'normalize'

export type PrepDecision = {
  kind: PrepKind
  jobName: string
}

/** HeyGen trims when video and audio differ by more than about one second. */
export const LIP_SYNC_DURATION_TOLERANCE_SEC = 1

const PREP_JOB: Record<PrepKind, string> = {
  fit: GENVORA_JOB.prepFitVideo,
  split: GENVORA_JOB.prepSplitVideo,
  chunk: GENVORA_JOB.prepChunk,
  normalize: GENVORA_JOB.prepNormalize,
}

export type ProbeMedia = (mediaId: string) => MaybePromise<MediaProbe>

/**
 * Same order as the host submission path: provider-fit, lip-sync duration match,
 * image-to-lip-sync chunking, then duration split.
 * A null result means the stored media can go to Fal.
 */
export async function decidePrep(args: {
  feature: GenerationFeatureConfig
  input: Record<string, unknown>
  probe: ProbeMedia
}): Promise<PrepDecision | null> {
  if (await needsProviderFit(args.feature, args.input, args.probe)) return decision('fit')
  if (await needsLipSyncNormalize(args.feature, args.input, args.probe)) return decision('normalize')
  if (await needsImageToLipSyncChunk(args.feature, args.input, args.probe)) return decision('chunk')
  if (await needsDurationSplit(args.feature, args.input, args.probe)) return decision('split')
  return null
}

export function imageToLipSyncAudioMaxSeconds(model: unknown): number {
  if (model === IMAGE_TO_LIP_SYNC_MODEL_FABRIC) return IMAGE_TO_LIP_SYNC_FABRIC_AUDIO_MAX_SECONDS
  if (model === IMAGE_TO_LIP_SYNC_MODEL_CREATIFY_AURORA) return IMAGE_TO_LIP_SYNC_AURORA_AUDIO_MAX_SECONDS
  if (model === IMAGE_TO_LIP_SYNC_MODEL_SYNC3) return IMAGE_TO_LIP_SYNC_SYNC3_AUDIO_MAX_SECONDS
  return IMAGE_TO_LIP_SYNC_OMNIHUMAN_AUDIO_MAX_SECONDS
}

export function imageToLipSyncChunkMaxSeconds(model: unknown): number {
  if (model === IMAGE_TO_LIP_SYNC_MODEL_FABRIC) return IMAGE_TO_LIP_SYNC_FABRIC_CHUNK_MAX_SECONDS
  if (model === IMAGE_TO_LIP_SYNC_MODEL_CREATIFY_AURORA) return IMAGE_TO_LIP_SYNC_AURORA_CHUNK_MAX_SECONDS
  if (model === IMAGE_TO_LIP_SYNC_MODEL_SYNC3) return IMAGE_TO_LIP_SYNC_SYNC3_CHUNK_MAX_SECONDS
  return IMAGE_TO_LIP_SYNC_OMNIHUMAN_CHUNK_MAX_SECONDS
}

export function effectiveVideoRules(
  feature: GenerationFeatureConfig,
  input: Record<string, unknown>,
): VideoInputRestrictions | undefined {
  return getEffectiveVideoInputRestrictions(
    resolveFeatureInputRestrictions(feature, input).video as VideoInputRestrictions | undefined,
    input,
  )
}

/**
 * Opt-in split: when the restriction names a boolean param, splitting stays off until that param is true.
 */
export function getEffectiveVideoInputRestrictions(
  restrictions: VideoInputRestrictions | undefined,
  params: Record<string, unknown> | undefined,
): VideoInputRestrictions | undefined {
  if (!restrictions) return undefined
  const key = restrictions.maxDurationSplitOptInParamKey
  if (!key || key.trim().length === 0) return restrictions
  if (!restrictions.maxDurationSecondsHandledBySplitting) return restrictions
  if (params?.[key] === true) return restrictions
  return {
    ...restrictions,
    maxDurationSecondsHandledBySplitting: false,
  }
}

function decision(kind: PrepKind): PrepDecision {
  return { kind, jobName: PREP_JOB[kind] }
}

async function needsProviderFit(
  feature: GenerationFeatureConfig,
  input: Record<string, unknown>,
  probe: ProbeMedia,
): Promise<boolean> {
  if (input[PROVIDER_FIT_APPLIED_KEY] === true) return false
  const videoRules = resolveFeatureInputRestrictions(feature, input).video as VideoInputRestrictions | undefined
  const maxBytes = videoRules?.maxFileSizeBytes
  const maxLongest = videoRules?.maxInputLongestSidePixels
  const requireReencode = videoRules?.requireProviderFitVideoReencode === true
  const hasByteRule = maxBytes != null && maxBytes > 0
  const hasDimRule = maxLongest != null && maxLongest > 0
  if (!hasByteRule && !hasDimRule && !requireReencode) return false
  const videoAssetId = stringField(input.videoAssetId)
  if (!videoAssetId) return false
  const providerPath = stringField(input[PROVIDER_VIDEO_STORAGE_PATH_KEY])
  if (requireReencode) return !providerPath

  const inspected = providerPath ?? videoAssetId
  const size = hasByteRule ? positiveNumber((await probe(inspected)).fileSizeBytes) : undefined
  const needsByteFit = hasByteRule && size != null && size > (maxBytes as number)
  let needsDimFit = false
  if (hasDimRule) {
    const probed = await probe(providerPath ?? videoAssetId)
    const width = probed.width
    const height = probed.height
    needsDimFit =
      typeof width !== 'number' ||
      typeof height !== 'number' ||
      videoInputExceedsMaxLongestSide(width, height, maxLongest)
  }
  if (!needsByteFit && !needsDimFit) return false
  if (providerPath && needsByteFit) return false
  return true
}

async function needsLipSyncNormalize(
  feature: GenerationFeatureConfig,
  input: Record<string, unknown>,
  probe: ProbeMedia,
): Promise<boolean> {
  if (feature.featureId !== 'lip-sync') return false
  const model = stringField(input.model) ?? VIDEO_LIP_SYNC_DEFAULT_MODEL
  if (model === VIDEO_LIP_SYNC_MODEL_SYNC3 || model === VIDEO_LIP_SYNC_MODEL_VEED_V2) return false
  if (input[LIP_SYNC_NORMALIZATION_DONE_KEY] === true) return false
  const videoAssetId = stringField(input.videoAssetId)
  const audioAssetId = stringField(input.audioAssetId)
  if (!videoAssetId || !audioAssetId) return false
  const videoSeconds = await mediaDuration(probe, stringField(input[PROVIDER_VIDEO_STORAGE_PATH_KEY]) ?? videoAssetId, input.videoDurationSeconds)
  const audioSeconds = await mediaDuration(probe, stringField(input[PROVIDER_AUDIO_STORAGE_PATH_KEY]) ?? audioAssetId, input.audioDurationSeconds)
  if (videoSeconds == null || audioSeconds == null) return false
  return Math.abs(videoSeconds - audioSeconds) > LIP_SYNC_DURATION_TOLERANCE_SEC
}

async function needsImageToLipSyncChunk(
  feature: GenerationFeatureConfig,
  input: Record<string, unknown>,
  probe: ProbeMedia,
): Promise<boolean> {
  if (feature.featureId !== 'image-to-lip-sync') return false
  if (input[IMAGE_TO_LIP_SYNC_CHUNK_PREPARED_KEY] === true) return false
  const audioAssetId = stringField(input.audioAssetId)
  if (!audioAssetId) return false
  const duration = await mediaDuration(probe, audioAssetId, input.audioDurationSeconds)
  if (duration == null) return false
  return duration > imageToLipSyncAudioMaxSeconds(input.model)
}

async function needsDurationSplit(
  feature: GenerationFeatureConfig,
  input: Record<string, unknown>,
  probe: ProbeMedia,
): Promise<boolean> {
  const rules = effectiveVideoRules(feature, input)
  const maxDurationSeconds = rules?.maxDurationSeconds
  if (rules?.maxDurationSecondsHandledBySplitting !== true || maxDurationSeconds == null) return false
  const videoAssetId = stringField(input.videoAssetId)
  if (!videoAssetId) return false
  const mediaId = stringField(input[PROVIDER_VIDEO_STORAGE_PATH_KEY]) ?? videoAssetId
  const duration = await mediaDuration(probe, mediaId, input.videoDurationSeconds)
  return duration != null && duration > maxDurationSeconds
}

async function mediaDuration(probe: ProbeMedia, mediaId: string, stored: unknown): Promise<number | undefined> {
  const probed = positiveNumber((await probe(mediaId)).durationSeconds)
  if (probed != null) return probed
  return positiveNumber(stored)
}
