import { GENVORA_JOB, type GenVoraJob } from '../../queue/jobs.js'
import { getFeature } from '../../registry/index.js'
import { callMediaTransform, type GenVoraPorts } from '../../server/ports.js'
import type { GenVoraStorage } from '../../storage/session.js'
import { usesBriaAlphaMattingFlow } from '../../registry/features/bria-video-matting-shared.js'
import { refundRecordedDebit } from '../billing.js'
import {
  effectiveVideoRules,
  imageToLipSyncChunkMaxSeconds,
  LIP_SYNC_DURATION_TOLERANCE_SEC,
} from './decide.js'
import { markPrepFailed } from './fail.js'
import {
  CHUNK_AUDIO_MEDIA_IDS_KEY,
  IMAGE_TO_LIP_SYNC_CHUNK_PREPARED_KEY,
  LIP_SYNC_NORMALIZATION_DONE_KEY,
  PROVIDER_AUDIO_STORAGE_PATH_KEY,
  PROVIDER_FIT_APPLIED_KEY,
  PROVIDER_VIDEO_STORAGE_PATH_KEY,
  SPLIT_CHUNK_MEDIA_IDS_KEY,
  asRecord,
  positiveNumber,
  stringField,
  stringList,
} from './input.js'

const TERMINAL = new Set(['succeeded', 'failed', 'canceled', 'cancelled', 'skipped', 'error', 'failure'])

export type PrepDeps = {
  ports: GenVoraPorts
  openStorage: () => Promise<GenVoraStorage>
  enqueue: (job: GenVoraJob) => Promise<{ id: string; queueName: string }>
  log?: (event: string, fields: Record<string, string>) => void
}

/**
 * Runs one prep job, writes the new media ids onto the submission, then enqueues Fal submit.
 * A thrown transform marks PREP_FAILED, refunds, and does not call Fal.
 */
export async function runPrepJob(deps: PrepDeps, job: GenVoraJob): Promise<void> {
  const subjectId = stringField(job.data.subjectId)
  if (!subjectId) return
  const context = await deps.ports.submissions.get(subjectId)
  if (TERMINAL.has(context.status.trim().toLowerCase())) return
  try {
    if (job.name === GENVORA_JOB.prepFitVideo) await runFit(deps, subjectId)
    else if (job.name === GENVORA_JOB.prepSplitVideo) await runSplit(deps, subjectId)
    else if (job.name === GENVORA_JOB.prepNormalize) await runNormalize(deps, subjectId)
    else if (job.name === GENVORA_JOB.prepChunk) await runChunk(deps, subjectId)
    else if (job.name === GENVORA_JOB.prepConcatVideo) await runConcat(deps, subjectId)
    else throw new Error(`Unknown prep job ${job.name}`)
  } catch (error) {
    const current = await deps.ports.submissions.get(subjectId)
    if (!TERMINAL.has(current.status.trim().toLowerCase())) {
      await markPrepFailed(deps.ports, subjectId, context.accountId, deps.openStorage)
    }
    if (job.name === GENVORA_JOB.prepConcatVideo) throw error
  }
}

async function runFit(deps: PrepDeps, subjectId: string): Promise<void> {
  const input = await loadInput(deps, subjectId)
  if (input.fields[PROVIDER_FIT_APPLIED_KEY] === true) {
    await enqueuePrepared(deps, subjectId)
    return
  }
  const feature = requireFeature(input.featureId)
  const videoAssetId = stringField(input.fields.videoAssetId)
  if (!videoAssetId) throw new Error('Missing videoAssetId for provider fit')
  const rules = featureRestrictions(feature, input.fields)
  const fitted = await callMediaTransform(deps.ports.media, 'fitVideo', {
    subjectId,
    mediaId: videoAssetId,
    ...(rules.maxBytes != null ? { maxBytes: rules.maxBytes } : {}),
    ...(rules.maxLongestSide != null ? { maxLongestSide: rules.maxLongestSide } : {}),
    ...(rules.reencode ? { reencode: true } : {}),
  })
  await patchInput(deps, subjectId, {
    [PROVIDER_VIDEO_STORAGE_PATH_KEY]: fitted.storagePath,
    [PROVIDER_FIT_APPLIED_KEY]: true,
  })
  await enqueuePrepared(deps, subjectId)
}

async function runSplit(deps: PrepDeps, subjectId: string): Promise<void> {
  const input = await loadInput(deps, subjectId)
  const existing = stringList(input.fields[SPLIT_CHUNK_MEDIA_IDS_KEY])
  if (existing.length > 0) {
    await ensureSplitState(deps, subjectId, existing.length)
    await enqueueChunkSubmits(deps, subjectId, existing, 'videoMediaId')
    return
  }
  const feature = requireFeature(input.featureId)
  const rules = effectiveVideoRules(feature, input.fields)
  const maxDurationSeconds = rules?.maxDurationSeconds
  if (maxDurationSeconds == null) throw new Error('Missing maxDurationSeconds for video split')
  const mediaId = stringField(input.fields[PROVIDER_VIDEO_STORAGE_PATH_KEY]) ?? stringField(input.fields.videoAssetId)
  if (!mediaId) throw new Error('Missing video for split')
  const split = await callMediaTransform(deps.ports.media, 'splitVideo', {
    subjectId,
    mediaId,
    segmentDurationSeconds: maxDurationSeconds,
    ...(rules?.minChunkDurationSeconds != null ? { minChunkDurationSeconds: rules.minChunkDurationSeconds } : {}),
  })
  let segments = split.segments
  if (rules?.requireProviderFitVideoReencode === true) {
    const fitted = []
    for (const segment of segments) {
      fitted.push(
        await callMediaTransform(deps.ports.media, 'fitVideo', {
          subjectId,
          mediaId: segment.storagePath,
          ...(rules.maxFileSizeBytes != null && rules.maxFileSizeBytes > 0
            ? { maxBytes: rules.maxFileSizeBytes }
            : {}),
          ...(rules.maxInputLongestSidePixels != null
            ? { maxLongestSide: rules.maxInputLongestSidePixels }
            : {}),
          reencode: true,
        }),
      )
    }
    segments = fitted
  }
  const mediaIds = segments.map((segment) => segment.storagePath)
  if (mediaIds.length === 0) throw new Error('Video split produced no chunks')
  await patchInput(deps, subjectId, { [SPLIT_CHUNK_MEDIA_IDS_KEY]: mediaIds })
  await ensureSplitState(deps, subjectId, mediaIds.length)
  await enqueueChunkSubmits(deps, subjectId, mediaIds, 'videoMediaId')
}

async function runNormalize(deps: PrepDeps, subjectId: string): Promise<void> {
  const input = await loadInput(deps, subjectId)
  if (input.fields[LIP_SYNC_NORMALIZATION_DONE_KEY] === true) {
    await enqueuePrepared(deps, subjectId)
    return
  }
  const videoAssetId = stringField(input.fields.videoAssetId)
  const audioAssetId = stringField(input.fields.audioAssetId)
  if (!videoAssetId || !audioAssetId) throw new Error('Missing video or audio for lip-sync normalization')
  const videoMediaId = stringField(input.fields[PROVIDER_VIDEO_STORAGE_PATH_KEY]) ?? videoAssetId
  const audioMediaId = stringField(input.fields[PROVIDER_AUDIO_STORAGE_PATH_KEY]) ?? audioAssetId
  const videoSeconds = await durationOf(deps, subjectId, videoMediaId, input.fields.videoDurationSeconds)
  const audioSeconds = await durationOf(deps, subjectId, audioMediaId, input.fields.audioDurationSeconds)
  if (videoSeconds == null || audioSeconds == null) throw new Error('Could not probe lip-sync video or audio duration')
  if (Math.abs(videoSeconds - audioSeconds) <= LIP_SYNC_DURATION_TOLERANCE_SEC) {
    await patchInput(deps, subjectId, { [LIP_SYNC_NORMALIZATION_DONE_KEY]: true })
    await enqueuePrepared(deps, subjectId)
    return
  }
  const target = Math.min(videoSeconds, audioSeconds)
  if (videoSeconds > audioSeconds) {
    const trimmed = await callMediaTransform(deps.ports.media, 'trimMedia', {
      subjectId,
      mediaId: videoMediaId,
      durationSeconds: target,
    })
    await patchInput(deps, subjectId, {
      [PROVIDER_VIDEO_STORAGE_PATH_KEY]: trimmed.storagePath,
      [LIP_SYNC_NORMALIZATION_DONE_KEY]: true,
    })
  } else {
    const trimmed = await callMediaTransform(deps.ports.media, 'trimMedia', {
      subjectId,
      mediaId: audioMediaId,
      durationSeconds: target,
    })
    await patchInput(deps, subjectId, {
      [PROVIDER_AUDIO_STORAGE_PATH_KEY]: trimmed.storagePath,
      [LIP_SYNC_NORMALIZATION_DONE_KEY]: true,
    })
  }
  await enqueuePrepared(deps, subjectId)
}

async function runChunk(deps: PrepDeps, subjectId: string): Promise<void> {
  const input = await loadInput(deps, subjectId)
  const existing = stringList(input.fields[CHUNK_AUDIO_MEDIA_IDS_KEY])
  if (existing.length > 0) {
    await patchInput(deps, subjectId, { [IMAGE_TO_LIP_SYNC_CHUNK_PREPARED_KEY]: true })
    await ensureSplitState(deps, subjectId, existing.length)
    await enqueueChunkSubmits(deps, subjectId, existing, 'audioMediaId')
    return
  }
  const audioAssetId = stringField(input.fields.audioAssetId)
  if (!audioAssetId) throw new Error('Missing audioAssetId for image-to-lip-sync split')
  const segmentDurationSeconds = imageToLipSyncChunkMaxSeconds(input.fields.model)
  const split = await callMediaTransform(deps.ports.media, 'splitAudio', {
    subjectId,
    mediaId: audioAssetId,
    segmentDurationSeconds,
  })
  const mediaIds = split.segments.map((segment) => segment.storagePath)
  if (mediaIds.length === 0) throw new Error('Audio split produced no chunks')
  await patchInput(deps, subjectId, {
    [CHUNK_AUDIO_MEDIA_IDS_KEY]: mediaIds,
    [IMAGE_TO_LIP_SYNC_CHUNK_PREPARED_KEY]: true,
  })
  await ensureSplitState(deps, subjectId, mediaIds.length)
  await enqueueChunkSubmits(deps, subjectId, mediaIds, 'audioMediaId')
}

/** Joins chunk URLs on one subject, then ingests the single result. */
export async function runConcat(deps: PrepDeps, subjectId: string): Promise<void> {
  const context = await deps.ports.submissions.get(subjectId)
  if (TERMINAL.has(context.status.trim().toLowerCase())) return
  const store = await deps.openStorage()
  const split = await store.splitState.get(subjectId)
  if (!split?.complete) return
  const urls = split.receivedChunkUrls
    .slice(0, split.totalChunks)
    .filter((url): url is string => typeof url === 'string' && url.length > 0)
  if (urls.length !== split.totalChunks) return
  const contentType = usesBriaAlphaMattingFlow(context.featureId) ? 'video/webm' : 'video/mp4'
  const joined = await callMediaTransform(deps.ports.media, 'concatVideo', { subjectId, urls })
  try {
    await deps.ports.ingest.onProviderOutput({
      subjectId,
      kind: 'url',
      url: joined.url,
      contentType,
    })
  } catch {
    await refundRecordedDebit({
      subjectId,
      accountId: context.accountId,
      reason: 'INGEST_FAILED',
      billing: deps.ports.billing,
      debits: {
        findDebit: (id) => store.debits.get(id),
        markDebitRefunded: (id) => store.debits.markRefunded(id),
      },
    })
    const latest = await deps.ports.submissions.get(subjectId)
    if (!TERMINAL.has(latest.status.trim().toLowerCase())) {
      await deps.ports.submissions.markStatus(subjectId, 'failed', [
        { code: 'INGEST_FAILED', message: 'INGEST_FAILED' },
      ])
    }
    return
  }
  await store.generationLogs.createSucceededForSubject(subjectId)
  await deps.ports.submissions.markStatus(subjectId, 'succeeded')
}

async function loadInput(
  deps: PrepDeps,
  subjectId: string,
): Promise<{ featureId: string; fields: Record<string, unknown> }> {
  const context = await deps.ports.submissions.get(subjectId)
  const fields = asRecord(context.input)
  return { featureId: context.featureId, fields }
}

function requireFeature(featureId: string) {
  const feature = getFeature(featureId)
  if (!feature) throw new Error(`Unknown feature: ${featureId}`)
  return feature
}

function featureRestrictions(
  feature: ReturnType<typeof requireFeature>,
  input: Record<string, unknown>,
): { maxBytes?: number; maxLongestSide?: number; reencode?: boolean } {
  const rules = effectiveVideoRules(feature, input)
  return {
    ...(rules?.maxFileSizeBytes != null && rules.maxFileSizeBytes > 0 ? { maxBytes: rules.maxFileSizeBytes } : {}),
    ...(rules?.maxInputLongestSidePixels != null && rules.maxInputLongestSidePixels > 0
      ? { maxLongestSide: rules.maxInputLongestSidePixels }
      : {}),
    ...(rules?.requireProviderFitVideoReencode === true ? { reencode: true } : {}),
  }
}

async function durationOf(
  deps: PrepDeps,
  subjectId: string,
  mediaId: string,
  stored: unknown,
): Promise<number | undefined> {
  const probed = positiveNumber((await deps.ports.media.probe({ subjectId, mediaId })).durationSeconds)
  if (probed != null) return probed
  return positiveNumber(stored)
}

async function patchInput(deps: PrepDeps, subjectId: string, patch: Record<string, unknown>): Promise<void> {
  const current = await deps.ports.submissions.get(subjectId)
  await deps.ports.submissions.replaceInput(subjectId, { ...asRecord(current.input), ...patch })
}

async function ensureSplitState(deps: PrepDeps, subjectId: string, totalChunks: number): Promise<void> {
  const store = await deps.openStorage()
  const existing = await store.splitState.get(subjectId)
  if (existing) return
  await store.splitState.save({ subjectId, totalChunks })
}

async function enqueuePrepared(deps: PrepDeps, subjectId: string): Promise<void> {
  await deps.enqueue({
    name: GENVORA_JOB.falSubmit,
    data: { subjectId, prepared: true },
  })
}

async function enqueueChunkSubmits(
  deps: PrepDeps,
  subjectId: string,
  mediaIds: readonly string[],
  field: 'videoMediaId' | 'audioMediaId',
): Promise<void> {
  for (let index = 0; index < mediaIds.length; index += 1) {
    const mediaId = mediaIds[index]
    if (!mediaId) continue
    await deps.enqueue({
      name: GENVORA_JOB.falSubmit,
      data: {
        subjectId,
        prepared: true,
        chunk: index,
        [field]: mediaId,
      },
    })
  }
}
