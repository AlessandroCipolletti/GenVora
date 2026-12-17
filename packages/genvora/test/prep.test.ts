import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createTestGenVora, createMemoryPorts } from 'genvora/testing'
import type { GenVoraQueueClient } from '../src/queue/enqueue.ts'
import { GENVORA_JOB } from '../dist/queue/jobs.js'
import { runPrepJob } from '../dist/runtime/prep/handlers.js'
import { prepRefundKey } from '../dist/runtime/prep/fail.js'
import { BRIA_VIDEO_MATTING_MAX_INPUT_LONGEST_SIDE_PX } from '../dist/registry/features/bria-video-matting-shared.js'
import {
  DESCRIBE_VIDEO_MAX_INPUT_FILE_BYTES,
  DESCRIBE_VIDEO_MAX_INPUT_LONGEST_SIDE_PX,
} from '../dist/registry/features/describe-video.js'
import { IMAGE_TO_LIP_SYNC_FABRIC_AUDIO_MAX_SECONDS } from '../dist/registry/features/image-to-lip-sync.js'
import { KLING_MOTION_CONTROL_VIDEO_MAX_DURATION_SECONDS } from '../dist/registry/features/kling-motion-control-common.js'

const VIDEO_ID = '11111111-1111-4111-8111-111111111111'
const IMAGE_ID = '33333333-3333-4333-8333-333333333333'
const AUDIO_ID = '44444444-4444-4444-8444-444444444444'

function databaseFile(): { url: string; cleanup: () => void } {
  const dir = mkdtempSync(path.join(tmpdir(), 'genvora-prep-'))
  return {
    url: `sqlite:${path.join(dir, 'genvora.sqlite')}`,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  }
}

function fakeQueue(name: string): GenVoraQueueClient & { added: { name: string; subjectId: string }[] } {
  const added: { name: string; subjectId: string }[] = []
  return {
    name,
    added,
    async add(jobName, data) {
      added.push({ name: jobName, subjectId: data.subjectId })
      return { id: 'job-1' }
    },
    async close() {},
  }
}

function motionInput(durationSeconds: number) {
  return {
    prompt: 'walk across the room',
    imageAssetId: IMAGE_ID,
    videoAssetId: VIDEO_ID,
    videoDurationSeconds: durationSeconds,
    model: 'kling-motion-v2-6-pro' as const,
  }
}

test('video longer than maxDurationSeconds with splitting enqueues split and does not call Fal', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', ports })
  const queue = fakeQueue('genvora')
  const duration = KLING_MOTION_CONTROL_VIDEO_MAX_DURATION_SECONDS + 15
  ports.media.probe = async ({ mediaId }) => (mediaId === VIDEO_ID ? { durationSeconds: duration } : {})
  ports.submissions.subjects.set('subject-long', {
    featureId: 'motion-control',
    status: 'pending',
    input: motionInput(duration),
    accountId: 'acct-1',
    userId: 'user-1',
  })
  const original = globalThis.fetch
  let fetchCount = 0
  globalThis.fetch = async (...args) => {
    fetchCount += 1
    return original(...args)
  }
  try {
    await genvora.migrate()
    const result = await genvora.submissions.process('subject-long', { openQueue: async () => queue })
    assert.equal(result.outcome, 'enqueued')
    if (result.outcome !== 'enqueued') return
    assert.equal(result.jobName, GENVORA_JOB.prepSplitVideo)
    assert.equal(queue.added[0]?.name, GENVORA_JOB.prepSplitVideo)
    assert.equal(queue.added.some((job) => job.name === GENVORA_JOB.falSubmit), false)
    assert.equal(ports.submissions.subjects.get('subject-long')?.status, 'preparing')
    assert.equal(genvora.fal.lastMockSubmission(), null)
    assert.equal(fetchCount, 0)
  } finally {
    globalThis.fetch = original
    await genvora.close()
  }
})

test('video under the split limit submits to Fal and does not enqueue split', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  const queue = fakeQueue('genvora')
  const duration = KLING_MOTION_CONTROL_VIDEO_MAX_DURATION_SECONDS - 10
  ports.media.probe = async ({ mediaId }) => (mediaId === VIDEO_ID ? { durationSeconds: duration } : {})
  ports.submissions.subjects.set('subject-short', {
    featureId: 'motion-control',
    status: 'pending',
    input: motionInput(duration),
    accountId: 'acct-1',
    userId: 'user-1',
  })
  const original = globalThis.fetch
  let fetchCount = 0
  globalThis.fetch = async (...args) => {
    fetchCount += 1
    return original(...args)
  }
  try {
    await genvora.migrate()
    const result = await genvora.submissions.process('subject-short', { openQueue: async () => queue })
    assert.equal(result.outcome, 'accepted')
    assert.equal(queue.added.length, 0)
    assert.equal(ports.submissions.subjects.get('subject-short')?.status, 'accepted')
    assert.equal(genvora.fal.lastMockSubmission()?.modelId, 'fal-ai/kling-video/v2.6/pro/motion-control')
    assert.equal(fetchCount, 0)
  } finally {
    globalThis.fetch = original
    await genvora.close()
  }
  db.cleanup()
})

test('image-to-lip-sync audio over the model max enqueues a chunk prep job', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', ports })
  const queue = fakeQueue('genvora')
  const duration = IMAGE_TO_LIP_SYNC_FABRIC_AUDIO_MAX_SECONDS + 20
  ports.media.probe = async ({ mediaId }) => (mediaId === AUDIO_ID ? { durationSeconds: duration } : {})
  ports.submissions.subjects.set('subject-chunks', {
    featureId: 'image-to-lip-sync',
    status: 'pending',
    input: { imageAssetId: IMAGE_ID, audioAssetId: AUDIO_ID, audioDurationSeconds: duration },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  const original = globalThis.fetch
  let fetchCount = 0
  globalThis.fetch = async (...args) => {
    fetchCount += 1
    return original(...args)
  }
  try {
    await genvora.migrate()
    const result = await genvora.submissions.process('subject-chunks', { openQueue: async () => queue })
    assert.equal(result.outcome, 'enqueued')
    if (result.outcome !== 'enqueued') return
    assert.equal(result.jobName, GENVORA_JOB.prepChunk)
    assert.equal(queue.added[0]?.name, GENVORA_JOB.prepChunk)
    assert.equal(ports.submissions.subjects.get('subject-chunks')?.status, 'preparing')
    assert.equal(genvora.fal.lastMockSubmission(), null)
    assert.equal(fetchCount, 0)
  } finally {
    globalThis.fetch = original
    await genvora.close()
  }
})

test('lip-sync duration mismatch enqueues normalize and does not call Fal', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', ports })
  const queue = fakeQueue('genvora')
  const calls: string[] = []
  ports.media.probe = async ({ mediaId }) => {
    if (mediaId === VIDEO_ID) return { durationSeconds: 12 }
    if (mediaId === AUDIO_ID) return { durationSeconds: 4 }
    return {}
  }
  ports.media.transform = {
    trimMedia(input) {
      calls.push(input.mediaId)
      return { storagePath: `trimmed-${input.mediaId}`, url: 'https://genvora.test/trimmed' }
    },
  }
  ports.submissions.subjects.set('subject-sync', {
    featureId: 'lip-sync',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID, audioAssetId: AUDIO_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  const original = globalThis.fetch
  let fetchCount = 0
  globalThis.fetch = async (...args) => {
    fetchCount += 1
    return original(...args)
  }
  try {
    await genvora.migrate()
    const result = await genvora.submissions.process('subject-sync', { openQueue: async () => queue })
    assert.equal(result.outcome, 'enqueued')
    if (result.outcome !== 'enqueued') return
    assert.equal(result.jobName, GENVORA_JOB.prepNormalize)
    assert.equal(queue.added[0]?.name, GENVORA_JOB.prepNormalize)
    assert.equal(ports.submissions.subjects.get('subject-sync')?.status, 'preparing')
    assert.equal(calls.length, 0)
    assert.equal(genvora.fal.lastMockSubmission(), null)
    assert.equal(fetchCount, 0)
  } finally {
    globalThis.fetch = original
    await genvora.close()
  }
})

test('split prep calls MediaPort.splitVideo then enqueues one Fal submit per chunk', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const calls: string[] = []
  ports.media.transform = {
    splitVideo(input) {
      calls.push(`${input.mediaId}:${input.segmentDurationSeconds}`)
      return {
        segments: [
          { storagePath: 'chunk-a', url: 'https://genvora.test/chunk-a' },
          { storagePath: 'chunk-b', url: 'https://genvora.test/chunk-b' },
        ],
      }
    },
  }
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  const enqueued: { name: string; chunk?: number; videoMediaId?: string }[] = []
  ports.submissions.subjects.set('subject-handler', {
    featureId: 'motion-control',
    status: 'preparing',
    input: motionInput(KLING_MOTION_CONTROL_VIDEO_MAX_DURATION_SECONDS + 15),
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    await runPrepJob(
      {
        ports,
        openStorage: async () => ({
          splitState: genvora.splitState,
          generationLogs: genvora.generationLogs,
        }) as Awaited<ReturnType<Parameters<typeof runPrepJob>[0]['openStorage']>>,
        enqueue: async (job) => {
          enqueued.push({
            name: job.name,
            chunk: job.data.chunk,
            videoMediaId: job.data.videoMediaId,
          })
          return { id: 'job', queueName: 'genvora' }
        },
      },
      { name: GENVORA_JOB.prepSplitVideo, data: { subjectId: 'subject-handler' } },
    )
    assert.deepEqual(calls, [`${VIDEO_ID}:${KLING_MOTION_CONTROL_VIDEO_MAX_DURATION_SECONDS}`])
    assert.equal(enqueued.length, 2)
    assert.equal(enqueued[0]?.name, GENVORA_JOB.falSubmit)
    assert.equal(enqueued[0]?.chunk, 0)
    assert.equal(enqueued[0]?.videoMediaId, 'chunk-a')
    assert.equal(enqueued[1]?.chunk, 1)
    assert.equal(enqueued[1]?.videoMediaId, 'chunk-b')
    assert.equal(genvora.fal.lastMockSubmission(), null)
    const split = await genvora.splitState.get('subject-handler')
    assert.equal(split?.totalChunks, 2)
  } finally {
    await genvora.close()
  }
  db.cleanup()
})

test('prep failure refunds the stored debit once and writes no success log', async () => {
  const ports = createMemoryPorts()
  const duration = KLING_MOTION_CONTROL_VIDEO_MAX_DURATION_SECONDS + 15
  ports.media.probe = async () => ({ durationSeconds: duration })
  ports.media.transform = {
    splitVideo() {
      throw new Error('transform failed')
    },
  }
  const genvora = createTestGenVora({ ports, storage: { databaseUrl: 'sqlite::memory:' } })
  const queue = fakeQueue('genvora')
  ports.submissions.subjects.set('subject-paid', {
    featureId: 'motion-control',
    status: 'pending',
    input: motionInput(duration),
    accountId: 'acct-9',
    userId: 'user-1',
    workspaceId: 'ws-prep',
  })
  try {
    await genvora.migrate()
    const started = await genvora.submissions.process('subject-paid', { openQueue: async () => queue })
    assert.equal(started.outcome, 'enqueued')
    assert.equal(ports.billing.debits.length, 1)
    const credits = ports.billing.debits[0]?.credits
    assert.equal(Number.isInteger(credits), true)
    assert.ok(credits && credits > 0)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.prepSplitVideo, data: { subjectId: 'subject-paid' } })
    assert.equal(ports.submissions.subjects.get('subject-paid')?.status, 'failed')
    assert.equal(ports.billing.refunds.length, 1)
    assert.equal(ports.billing.refunds[0]?.credits, credits)
    assert.equal(ports.billing.refunds[0]?.idempotencyKey, 'genvora:debit:subject-paid')
    assert.equal(ports.billing.refunds[0]?.reason, 'PREP_FAILED')
    assert.equal(ports.submissions.requestIds.length, 0)
    assert.equal(genvora.fal.lastMockSubmission(), null)
    const logs = await genvora.generationLogs.list({ workspaceId: 'ws-prep' })
    assert.equal(logs.items.length, 0)

    await genvora.jobs.dispatch({ name: GENVORA_JOB.prepSplitVideo, data: { subjectId: 'subject-paid' } })
    await genvora.refundLaunchDebit('subject-paid', 'acct-9', 'PREP_FAILED')
    assert.equal(ports.billing.refunds.length, 1)
    assert.equal(ports.billing.debits.length, 1)
  } finally {
    await genvora.close()
  }
})

test('prep failure marks PREP_FAILED, refunds, and does not call Fal', async () => {
  const ports = createMemoryPorts()
  const enqueued: string[] = []
  ports.media.transform = {
    splitVideo() {
      throw new Error('transform failed')
    },
  }
  ports.submissions.subjects.set('subject-fail', {
    featureId: 'motion-control',
    status: 'preparing',
    input: motionInput(40),
    accountId: 'acct-9',
    userId: 'user-1',
  })
  await runPrepJob(
    {
      ports,
      openStorage: async () => {
        throw new Error('storage should not open')
      },
      enqueue: async (job) => {
        enqueued.push(job.name)
        return { id: 'job', queueName: 'genvora' }
      },
    },
    { name: GENVORA_JOB.prepSplitVideo, data: { subjectId: 'subject-fail' } },
  )
  assert.equal(ports.submissions.subjects.get('subject-fail')?.status, 'failed')
  assert.equal(ports.submissions.statuses.at(-1)?.errors?.[0]?.code, 'PREP_FAILED')
  assert.equal(ports.billing.refunds.length, 1)
  assert.equal(ports.billing.refunds[0]?.idempotencyKey, prepRefundKey('subject-fail'))
  assert.equal(ports.billing.refunds[0]?.accountId, 'acct-9')
  assert.equal(ports.billing.refunds[0]?.reason, 'PREP_FAILED')
  assert.equal(enqueued.length, 0)
})

test('fit prep passes bytes, longest side, and reencode, then enqueues Fal submit', async () => {
  const ports = createMemoryPorts()
  const calls: { mediaId: string; maxBytes?: number; maxLongestSide?: number; reencode?: boolean }[] = []
  const enqueued: string[] = []
  ports.media.transform = {
    fitVideo(input) {
      calls.push({
        mediaId: input.mediaId,
        maxBytes: input.maxBytes,
        maxLongestSide: input.maxLongestSide,
        reencode: input.reencode,
      })
      return { storagePath: `fit-${input.mediaId}`, url: 'https://genvora.test/fit' }
    },
  }
  ports.submissions.subjects.set('subject-bytes', {
    featureId: 'describe-video',
    status: 'preparing',
    input: { videoAssetId: VIDEO_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-reencode', {
    featureId: 'remove-video-background',
    status: 'preparing',
    input: { videoAssetId: VIDEO_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  const deps = {
    ports,
    openStorage: async () => {
      throw new Error('fit does not open storage')
    },
    enqueue: async (job: { name: string; data: { subjectId: string } }) => {
      enqueued.push(job.name)
      return { id: 'job', queueName: 'genvora' }
    },
  }
  await runPrepJob(deps, { name: GENVORA_JOB.prepFitVideo, data: { subjectId: 'subject-bytes' } })
  await runPrepJob(deps, { name: GENVORA_JOB.prepFitVideo, data: { subjectId: 'subject-reencode' } })
  assert.equal(calls[0]?.mediaId, VIDEO_ID)
  assert.equal(calls[0]?.maxBytes, DESCRIBE_VIDEO_MAX_INPUT_FILE_BYTES)
  assert.equal(calls[0]?.maxLongestSide, DESCRIBE_VIDEO_MAX_INPUT_LONGEST_SIDE_PX)
  assert.equal(calls[0]?.reencode, undefined)
  assert.equal(calls[1]?.mediaId, VIDEO_ID)
  assert.equal(calls[1]?.maxBytes, undefined)
  assert.equal(calls[1]?.maxLongestSide, BRIA_VIDEO_MATTING_MAX_INPUT_LONGEST_SIDE_PX)
  assert.equal(calls[1]?.reencode, true)
  assert.deepEqual(enqueued, [GENVORA_JOB.falSubmit, GENVORA_JOB.falSubmit])
  assert.equal(ports.submissions.subjects.get('subject-bytes')?.status, 'preparing')
  assert.equal(ports.submissions.subjects.get('subject-reencode')?.status, 'preparing')
  const stored = ports.submissions.subjects.get('subject-reencode')?.input as Record<string, unknown>
  assert.equal(stored.providerVideoStoragePath, `fit-${VIDEO_ID}`)
  assert.equal(stored.providerFitApplied, true)
})
