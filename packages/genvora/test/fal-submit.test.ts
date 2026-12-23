import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { falProvider } from 'genvora/fal'
import { createGenVora } from 'genvora/server'
import { getFeature } from 'genvora/registry'
import { createMemoryPorts, createTestGenVora } from 'genvora/testing'
import type { GenVoraQueueClient } from '../src/queue/enqueue.ts'
import { GENVORA_JOB } from '../src/queue/jobs.ts'

const PROMPT = 'crimson-table-scene-8841'
const FAL_KEY = 'fal-live-key-should-not-appear'
const VIDEO_ID = '11111111-1111-4111-8111-111111111111'
const VOICE_ID = '22222222-2222-4222-8222-222222222222'
const IMAGE_ID = '33333333-3333-4333-8333-333333333333'
const AUDIO_ID = '44444444-4444-4444-8444-444444444444'
const PDF_ID = '55555555-5555-4555-8555-555555555555'
const MASK_ID = '66666666-6666-4666-8666-666666666666'
const MARKUP_ID = '77777777-7777-4777-8777-777777777777'

function databaseFile(): { url: string; file: string; cleanup: () => void } {
  const dir = mkdtempSync(path.join(tmpdir(), 'genvora-fal-'))
  const file = path.join(dir, 'genvora.sqlite')
  return {
    url: `sqlite:${file}`,
    file,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  }
}

function countRequests(file: string): number {
  const db = new DatabaseSync(file)
  try {
    const row = db.prepare('SELECT COUNT(*) AS count FROM genvora_provider_requests').get() as { count: number }
    return Number(row.count)
  } finally {
    db.close()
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

test('mock Fal image submission records the model id and does not call fetch', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const logs: string[] = []
  const genvora = createTestGenVora({
    fal: 'mock',
    storage: { databaseUrl: db.url },
    ports,
  })
  const input = { prompt: PROMPT, aspectRatio: '1:1' as const, resolution: '1K' as const }
  ports.submissions.subjects.set('subject-image', {
    featureId: 'nano-banana-pro',
    status: 'pending',
    input,
    accountId: 'acct-1',
    userId: 'user-1',
  })
  const feature = getFeature('nano-banana-pro')
  assert.ok(feature)
  const modelId = feature.getFalModelId(input)
  const original = globalThis.fetch
  let fetchCount = 0
  globalThis.fetch = async (...args) => {
    fetchCount += 1
    return original(...args)
  }
  try {
    await genvora.migrate()
    const first = await genvora.submissions.process('subject-image', {
      log: (event, fields) => logs.push(JSON.stringify({ event, ...fields })),
    })
    assert.equal(first.outcome, 'accepted')
    if (first.outcome !== 'accepted') return
    assert.equal(first.providerRequest.status, 'accepted')
    assert.equal(first.providerRequest.modelId, modelId)
    assert.equal(first.modelId, 'fal-ai/nano-banana-pro')
    assert.notEqual(ports.submissions.subjects.get('subject-image')?.status, 'succeeded')
    const hook = genvora.webhooks.falUrl('subject-image', { chunk: 2 })
    assert.equal(hook.startsWith('https://genvora.test/genvora/webhook/fal/subject-image?'), true)
    assert.equal(hook.includes('chunk=2'), true)
    assert.equal(hook.includes('ngrok'), false)
    assert.equal(genvora.fal.lastMockSubmission()?.modelId, modelId)
    assert.equal(genvora.fal.lastMockSubmission()?.fixture.status, 'OK')
    assert.equal(ports.submissions.subjects.get('subject-image')?.status, 'accepted')
    assert.equal(ports.submissions.requestIds[0]?.requestId, first.requestId)
    assert.equal(ports.billing.debits.length, 1)
    assert.equal(ports.billing.debits[0]?.idempotencyKey, 'genvora:debit:subject-image')
    assert.equal(ports.ingest.outputs.length, 0)
    assert.equal(fetchCount, 0)
    const joined = logs.join('\n')
    assert.equal(joined.includes(PROMPT), false)
    assert.equal(joined.includes(FAL_KEY), false)
    assert.equal(joined.includes('token=test-webhook-secret'), false)
    assert.match(joined, /token=\*\*\*/)
    assert.equal(joined.includes('genvora.test/media'), false)
    const recorded = genvora.fal.lastMockSubmission()?.requestId
    const again = await genvora.submissions.process('subject-image')
    assert.equal(again.outcome, 'skipped')
    assert.equal(ports.billing.debits.length, 1)
    assert.equal(genvora.fal.lastMockSubmission()?.requestId, recorded)
  } finally {
    globalThis.fetch = original
    await genvora.close()
  }
  assert.equal(countRequests(db.file), 1)
  const stored = new DatabaseSync(db.file)
  try {
    const row = stored.prepare('SELECT status, model_id FROM genvora_provider_requests').get() as {
      status: string
      model_id: string
    }
    assert.equal(row.status, 'accepted')
    assert.equal(row.model_id, modelId)
  } finally {
    stored.close()
    db.cleanup()
  }
})

test('invalid input fails with INPUT_INVALID and writes no provider request', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  ports.submissions.subjects.set('subject-invalid', {
    featureId: 'nano-banana-pro',
    status: 'pending',
    input: { prompt: 'no' },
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
    const result = await genvora.submissions.process('subject-invalid')
    assert.equal(result.outcome, 'failed')
    if (result.outcome !== 'failed') return
    assert.equal(result.code, 'INPUT_INVALID')
    assert.equal(ports.submissions.subjects.get('subject-invalid')?.status, 'failed')
    assert.equal(ports.submissions.requestIds.length, 0)
    assert.equal(ports.billing.debits.length, 0)
    assert.equal(genvora.fal.lastMockSubmission(), null)
    assert.equal(fetchCount, 0)
  } finally {
    globalThis.fetch = original
    await genvora.close()
  }
  assert.equal(countRequests(db.file), 0)
  db.cleanup()
})

test('unknown feature fails the subject and writes no provider request', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  ports.submissions.subjects.set('subject-unknown', {
    featureId: 'text-split',
    status: 'pending',
    input: {},
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const result = await genvora.submissions.process('subject-unknown')
    assert.equal(result.outcome, 'failed')
    if (result.outcome !== 'failed') return
    assert.equal(result.code, 'UNKNOWN_FEATURE')
    assert.equal(ports.submissions.subjects.get('subject-unknown')?.status, 'failed')
    assert.equal(ports.submissions.statuses[0]?.errors?.[0]?.code, 'UNKNOWN_FEATURE')
    assert.equal(ports.submissions.requestIds.length, 0)
    assert.equal(ports.billing.debits.length, 0)
    assert.equal(genvora.fal.lastMockSubmission(), null)
  } finally {
    await genvora.close()
  }
  assert.equal(countRequests(db.file), 0)
  db.cleanup()
})

test('provider-fit reencode enqueues fit and does not call Fal', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', ports })
  const queue = fakeQueue('genvora')
  ports.submissions.subjects.set('subject-prep', {
    featureId: 'remove-video-background',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID },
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
    const result = await genvora.submissions.process('subject-prep', { openQueue: async () => queue })
    assert.equal(result.outcome, 'enqueued')
    if (result.outcome !== 'enqueued') return
    assert.equal(result.jobName, GENVORA_JOB.prepFitVideo)
    assert.equal(queue.added[0]?.name, GENVORA_JOB.prepFitVideo)
    assert.equal(ports.submissions.subjects.get('subject-prep')?.status, 'preparing')
    assert.equal(ports.submissions.requestIds.length, 0)
    assert.equal(ports.billing.debits.length, 0)
    assert.equal(genvora.fal.lastMockSubmission(), null)
    assert.equal(fetchCount, 0)
  } finally {
    globalThis.fetch = original
    await genvora.close()
  }
})

test('fit prep enqueues fit-video when dimensions are unknown and does not call Fal', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', ports })
  const queue = fakeQueue('genvora')
  ports.submissions.subjects.set('subject-fit', {
    featureId: 'describe-video',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID },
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
    const result = await genvora.submissions.process('subject-fit', { openQueue: async () => queue })
    assert.equal(result.outcome, 'enqueued')
    if (result.outcome !== 'enqueued') return
    assert.equal(result.jobName, GENVORA_JOB.prepFitVideo)
    assert.equal(queue.added.length, 1)
    assert.equal(ports.submissions.subjects.get('subject-fit')?.status, 'preparing')
    assert.equal(ports.billing.debits.length, 1)
    assert.equal(ports.billing.debits[0]?.idempotencyKey, 'genvora:debit:subject-fit')
    assert.equal(genvora.fal.lastMockSubmission(), null)
    assert.equal(fetchCount, 0)
  } finally {
    globalThis.fetch = original
    await genvora.close()
  }
})

test('image-to-lip-sync under the audio limit submits to Fal with no chunk prep', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  const queue = fakeQueue('genvora')
  ports.submissions.subjects.set('subject-chunk', {
    featureId: 'image-to-lip-sync',
    status: 'pending',
    input: { imageAssetId: IMAGE_ID, audioAssetId: AUDIO_ID, audioDurationSeconds: 10 },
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
    const result = await genvora.submissions.process('subject-chunk', { openQueue: async () => queue })
    assert.equal(result.outcome, 'accepted')
    assert.equal(queue.added.length, 0)
    assert.equal(ports.submissions.subjects.get('subject-chunk')?.status, 'accepted')
    assert.equal(genvora.fal.lastMockSubmission()?.modelId, 'veed/fabric-1.0')
    assert.equal(fetchCount, 0)
  } finally {
    globalThis.fetch = original
    await genvora.close()
  }
  db.cleanup()
})

test('an ElevenLabs feature is enqueued and not submitted to Fal', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', ports })
  const queue = fakeQueue('genvora')
  ports.submissions.subjects.set('subject-voice', {
    featureId: 'text-to-speech',
    status: 'pending',
    input: { voiceId: VOICE_ID, inlineSourceText: 'Hello from GenVora' },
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
    const result = await genvora.submissions.process('subject-voice', {
      openQueue: async () => queue,
    })
    assert.equal(result.outcome, 'enqueued')
    if (result.outcome !== 'enqueued') return
    assert.equal(result.jobName, GENVORA_JOB.elevenlabsTts)
    assert.equal(queue.added[0]?.name, GENVORA_JOB.elevenlabsTts)
    assert.equal(ports.submissions.subjects.get('subject-voice')?.status, 'queued')
    assert.notEqual(ports.submissions.subjects.get('subject-voice')?.status, 'succeeded')
    assert.equal(ports.submissions.requestIds.length, 0)
    assert.equal(genvora.fal.lastMockSubmission(), null)
    assert.equal(fetchCount, 0)
  } finally {
    globalThis.fetch = original
    await genvora.close()
  }
})

test('NODE_ENV=test does not enable mock and a missing Fal key fails before fetch', async () => {
  const ports = createMemoryPorts()
  const configured = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      webhooks: { baseUrl: 'https://genvora.test/genvora', secret: 'webhook-token' },
      ports,
    },
    { NODE_ENV: 'test' },
  )
  assert.equal(configured.config.fal.mockMode, false)
  assert.equal(configured.fal.mockMode, false)
  await configured.close()

  const db = databaseFile()
  const livePorts = createMemoryPorts()
  const live = createGenVora(
    {
      storage: { databaseUrl: db.url },
      fal: { mockMode: false },
      webhooks: { baseUrl: 'https://genvora.test/genvora', secret: 'webhook-token' },
      providers: [falProvider],
      ports: livePorts,
    },
    {},
  )
  livePorts.submissions.subjects.set('subject-live', {
    featureId: 'nano-banana-pro',
    status: 'pending',
    input: { prompt: PROMPT },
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
    await live.migrate()
    const result = await live.submissions.process('subject-live')
    assert.equal(result.outcome, 'failed')
    if (result.outcome !== 'failed') return
    assert.equal(result.code, 'FAL_KEY_MISSING')
    assert.equal(livePorts.submissions.requestIds.length, 0)
    assert.equal(fetchCount, 0)
    assert.equal(live.fal.mockMode, false)
  } finally {
    globalThis.fetch = original
    await live.close()
    db.cleanup()
  }
})

test('mock mode submits without a public URL and logs omit the Fal key', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const logs: string[] = []
  const genvora = createGenVora(
    {
      storage: { databaseUrl: db.url },
      fal: { mockMode: true, apiKey: FAL_KEY },
      providers: [falProvider],
      ports,
    },
    {},
  )
  const input = { prompt: PROMPT, aspectRatio: '1:1' as const, resolution: '1K' as const }
  ports.submissions.subjects.set('subject-mock-url', {
    featureId: 'nano-banana-pro',
    status: 'pending',
    input,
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
    const hook = genvora.webhooks.falUrl('subject-mock-url')
    assert.equal(hook.startsWith('https://genvora.invalid/genvora/webhook/fal/subject-mock-url'), true)
    assert.equal(hook.includes('ngrok'), false)
    const feature = getFeature('nano-banana-pro')
    assert.ok(feature)
    const result = await genvora.submissions.process('subject-mock-url', {
      log: (event, fields) => logs.push(JSON.stringify({ event, ...fields })),
    })
    assert.equal(result.outcome, 'accepted')
    if (result.outcome !== 'accepted') return
    assert.equal(result.providerRequest.status, 'accepted')
    assert.equal(result.modelId, feature.getFalModelId(input))
    assert.equal(genvora.fal.lastMockSubmission()?.modelId, feature.getFalModelId(input))
    assert.equal(ports.billing.debits.length, 1)
    assert.equal(ports.billing.debits[0]?.credits, 10)
    assert.equal(fetchCount, 0)
    const joined = logs.join('\n')
    assert.equal(joined.includes(FAL_KEY), false)
    assert.equal(joined.includes(PROMPT), false)
    assert.equal(joined.includes('token='), false)
  } finally {
    globalThis.fetch = original
    await genvora.close()
    db.cleanup()
  }
})

test('flux 3 max mock submit resolves frame urls and records a video fixture', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  const startId = IMAGE_ID
  const endId = '55555555-5555-4555-8555-555555555555'
  const keyId = '66666666-6666-4666-8666-666666666666'
  ports.submissions.subjects.set('subject-flux-text', {
    featureId: 'flux-3-max',
    status: 'pending',
    input: { prompt: PROMPT },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-flux-image', {
    featureId: 'flux-3-max',
    status: 'pending',
    input: { prompt: PROMPT, firstFrameAssetId: startId, lastFrameAssetId: endId, duration: 8 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-flux-keys', {
    featureId: 'flux-3-max',
    status: 'pending',
    input: {
      prompt: PROMPT,
      duration: '5',
      keyframes: [
        { imageAssetId: startId, frameIndex: '0' },
        { imageAssetId: keyId, frameIndex: 120 },
      ],
    },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-flux-invalid', {
    featureId: 'flux-3-max',
    status: 'pending',
    input: { prompt: PROMPT, duration: 4 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()

    const text = await genvora.submissions.process('subject-flux-text')
    assert.equal(text.outcome, 'accepted')
    const textSubmit = genvora.fal.lastMockSubmission()
    assert.equal(textSubmit?.modelId, 'blackforestlabs/flux-3-max/text-to-video')
    assert.equal(textSubmit?.payload.duration, 5)
    assert.equal(textSubmit?.payload.resolution, '720p')
    assert.equal(textSubmit?.payload.generate_audio, true)
    assert.equal(textSubmit?.payload.image_url, undefined)
    const fixtureVideo = textSubmit?.fixture.payload?.video
    assert.equal(Array.isArray(fixtureVideo), false)
    assert.equal(
      fixtureVideo && !Array.isArray(fixtureVideo) ? fixtureVideo.url.startsWith('https://genvora.test/mock/') : false,
      true,
    )
    assert.equal(ports.billing.debits[0]?.credits, 85)

    const image = await genvora.submissions.process('subject-flux-image')
    assert.equal(image.outcome, 'accepted')
    const imageSubmit = genvora.fal.lastMockSubmission()
    assert.equal(imageSubmit?.modelId, 'blackforestlabs/flux-3-max/image-to-video')
    assert.equal(
      imageSubmit?.payload.image_url,
      `https://genvora.test/media/${encodeURIComponent('subject-flux-image')}/${startId}?purpose=fal`,
    )
    assert.equal(
      imageSubmit?.payload.end_image_url,
      `https://genvora.test/media/${encodeURIComponent('subject-flux-image')}/${endId}?purpose=fal`,
    )
    assert.equal(imageSubmit?.payload.firstFrameAssetId, undefined)
    assert.equal(imageSubmit?.payload.last_frame_url, undefined)
    assert.equal(imageSubmit?.payload.duration, 8)

    const keyed = await genvora.submissions.process('subject-flux-keys')
    assert.equal(keyed.outcome, 'accepted')
    const keyedSubmit = genvora.fal.lastMockSubmission()
    assert.equal(keyedSubmit?.modelId, 'blackforestlabs/flux-3-max/keyframes-to-video')
    assert.deepEqual(keyedSubmit?.payload.keyframes, [
      {
        image_url: `https://genvora.test/media/${encodeURIComponent('subject-flux-keys')}/${startId}?purpose=fal`,
        frame_index: 0,
      },
      {
        image_url: `https://genvora.test/media/${encodeURIComponent('subject-flux-keys')}/${keyId}?purpose=fal`,
        frame_index: 120,
      },
    ])

    const invalid = await genvora.submissions.process('subject-flux-invalid')
    assert.equal(invalid.outcome, 'failed')
    if (invalid.outcome !== 'failed') return
    assert.equal(invalid.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 3)
  } finally {
    await genvora.close()
    db.cleanup()
  }
})

test('pixverse vibemv mock submit resolves audio and image urls', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  const styleId = '77777777-7777-4777-8777-777777777777'
  ports.submissions.subjects.set('subject-vibemv', {
    featureId: 'pixverse-vibemv',
    status: 'pending',
    input: {
      audioAssetId: AUDIO_ID,
      imageAssetId: IMAGE_ID,
      styleImageAssetId: styleId,
      audioDurationSeconds: 10,
      style: 'Custom',
      resolution: '720p',
    },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-vibemv-short', {
    featureId: 'pixverse-vibemv',
    status: 'pending',
    input: { audioAssetId: AUDIO_ID, audioDurationSeconds: 9 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-vibemv-probe', {
    featureId: 'pixverse-vibemv',
    status: 'pending',
    input: { audioAssetId: AUDIO_ID, audioDurationSeconds: 10 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-vibemv-unknown', {
    featureId: 'pixverse-vibemv',
    status: 'pending',
    input: { audioAssetId: AUDIO_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const accepted = await genvora.submissions.process('subject-vibemv')
    assert.equal(accepted.outcome, 'accepted')
    const submitted = genvora.fal.lastMockSubmission()
    assert.equal(submitted?.modelId, 'pixverse/music-video/vibemv')
    assert.equal(
      submitted?.payload.audio_url,
      `https://genvora.test/media/${encodeURIComponent('subject-vibemv')}/${AUDIO_ID}?purpose=fal`,
    )
    assert.equal(
      submitted?.payload.image_url,
      `https://genvora.test/media/${encodeURIComponent('subject-vibemv')}/${IMAGE_ID}?purpose=fal`,
    )
    assert.equal(
      submitted?.payload.style_image_url,
      `https://genvora.test/media/${encodeURIComponent('subject-vibemv')}/${styleId}?purpose=fal`,
    )
    assert.equal(submitted?.payload.audioAssetId, undefined)
    assert.equal(submitted?.payload.audioDurationSeconds, undefined)
    assert.equal(submitted?.payload.enable_safety_checker, true)
    const fixtureVideo = submitted?.fixture.payload?.video
    assert.equal(Array.isArray(fixtureVideo), false)
    assert.equal(
      fixtureVideo && !Array.isArray(fixtureVideo) ? fixtureVideo.url.startsWith('https://genvora.test/mock/') : false,
      true,
    )
    assert.equal(ports.billing.debits[0]?.credits, 60)

    const short = await genvora.submissions.process('subject-vibemv-short')
    assert.equal(short.outcome, 'failed')
    if (short.outcome !== 'failed') return
    assert.equal(short.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 1)

    ports.media.probe = () => ({ durationSeconds: 12.2 })
    const probed = await genvora.submissions.process('subject-vibemv-probe')
    assert.equal(probed.outcome, 'accepted')
    assert.equal(ports.billing.debits[1]?.credits, 78)
    assert.equal(genvora.fal.lastMockSubmission()?.payload.audioDurationSeconds, undefined)

    ports.media.probe = () => ({})
    const unknown = await genvora.submissions.process('subject-vibemv-unknown')
    assert.equal(unknown.outcome, 'failed')
    if (unknown.outcome !== 'failed') return
    assert.equal(unknown.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 2)
  } finally {
    await genvora.close()
    db.cleanup()
  }
})

test('nano banana 2.1 mock submit resolves edit context and rejects an oversized pdf', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  ports.submissions.subjects.set('subject-nb21-text', {
    featureId: 'nano-banana-2-1',
    status: 'pending',
    input: { prompt: PROMPT },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-nb21-edit', {
    featureId: 'nano-banana-2-1',
    status: 'pending',
    input: {
      prompt: PROMPT,
      referenceImageAssetIds: [IMAGE_ID],
      videoAssetId: VIDEO_ID,
      pdfAssetId: PDF_ID,
    },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-nb21-youtube', {
    featureId: 'nano-banana-2-1',
    status: 'pending',
    input: { prompt: PROMPT, youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9wgGcQ' },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-nb21-pdf', {
    featureId: 'nano-banana-2-1',
    status: 'pending',
    input: { prompt: PROMPT, pdfAssetId: PDF_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-nb21-pdf-large', {
    featureId: 'nano-banana-2-1',
    status: 'pending',
    input: { prompt: PROMPT, pdfAssetId: PDF_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-nb21-video-large', {
    featureId: 'nano-banana-2-1',
    status: 'pending',
    input: { prompt: PROMPT, videoAssetId: VIDEO_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const text = await genvora.submissions.process('subject-nb21-text')
    assert.equal(text.outcome, 'accepted')
    const textSubmit = genvora.fal.lastMockSubmission()
    assert.equal(textSubmit?.modelId, 'google/nano-banana-2.1')
    assert.equal(textSubmit?.payload.resolution, '1K')
    assert.equal(textSubmit?.payload.aspect_ratio, 'auto')
    assert.equal(textSubmit?.payload.image_urls, undefined)
    const fixtureImage = textSubmit?.fixture.payload?.images
    assert.equal(Array.isArray(fixtureImage), true)

    const edit = await genvora.submissions.process('subject-nb21-edit')
    assert.equal(edit.outcome, 'accepted')
    const editSubmit = genvora.fal.lastMockSubmission()
    assert.equal(editSubmit?.modelId, 'google/nano-banana-2.1/edit')
    assert.deepEqual(editSubmit?.payload.image_urls, [
      `https://genvora.test/media/${encodeURIComponent('subject-nb21-edit')}/${IMAGE_ID}?purpose=fal`,
    ])
    assert.equal(
      editSubmit?.payload.video_url,
      `https://genvora.test/media/${encodeURIComponent('subject-nb21-edit')}/${VIDEO_ID}?purpose=fal`,
    )
    assert.equal(
      editSubmit?.payload.pdf_url,
      `https://genvora.test/media/${encodeURIComponent('subject-nb21-edit')}/${PDF_ID}?purpose=fal`,
    )
    assert.equal(editSubmit?.payload.referenceImageAssetIds, undefined)
    assert.equal(editSubmit?.payload.videoAssetId, undefined)
    assert.equal(editSubmit?.payload.pdfAssetId, undefined)

    const youtube = await genvora.submissions.process('subject-nb21-youtube')
    assert.equal(youtube.outcome, 'accepted')
    assert.equal(genvora.fal.lastMockSubmission()?.modelId, 'google/nano-banana-2.1/edit')
    assert.equal(
      genvora.fal.lastMockSubmission()?.payload.video_url,
      'https://www.youtube.com/watch?v=dQw4w9wgGcQ',
    )

    const pdf = await genvora.submissions.process('subject-nb21-pdf')
    assert.equal(pdf.outcome, 'accepted')
    assert.equal(genvora.fal.lastMockSubmission()?.modelId, 'google/nano-banana-2.1/edit')
    assert.equal(
      genvora.fal.lastMockSubmission()?.payload.pdf_url,
      `https://genvora.test/media/${encodeURIComponent('subject-nb21-pdf')}/${PDF_ID}?purpose=fal`,
    )
    assert.equal(genvora.fal.lastMockSubmission()?.payload.image_urls, undefined)

    ports.media.probe = () => ({ fileSizeBytes: 15 * 1024 * 1024 + 1 })
    const largePdf = await genvora.submissions.process('subject-nb21-pdf-large')
    assert.equal(largePdf.outcome, 'failed')
    if (largePdf.outcome !== 'failed') return
    assert.equal(largePdf.code, 'INPUT_INVALID')
    const largeVideo = await genvora.submissions.process('subject-nb21-video-large')
    assert.equal(largeVideo.outcome, 'failed')
    if (largeVideo.outcome !== 'failed') return
    assert.equal(largeVideo.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 4)
  } finally {
    await genvora.close()
    db.cleanup()
  }
})

test('flux schnell mock submit resolves redux image urls', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  ports.submissions.subjects.set('subject-schnell-text', {
    featureId: 'flux-schnell',
    status: 'pending',
    input: { prompt: PROMPT, imageSizePreset: 'square_hd' },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-schnell-redux', {
    featureId: 'flux-schnell',
    status: 'pending',
    input: { imageAssetId: IMAGE_ID, prompt: PROMPT },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-schnell-missing-url', {
    featureId: 'flux-schnell',
    status: 'pending',
    input: { imageAssetId: IMAGE_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-schnell-invalid', {
    featureId: 'flux-schnell',
    status: 'pending',
    input: { prompt: PROMPT, numInferenceSteps: 13 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const text = await genvora.submissions.process('subject-schnell-text')
    assert.equal(text.outcome, 'accepted')
    const textSubmit = genvora.fal.lastMockSubmission()
    assert.equal(textSubmit?.modelId, 'fal-ai/flux/schnell')
    assert.equal(textSubmit?.payload.image_size, 'square_hd')
    assert.equal(textSubmit?.payload.guidance_scale, 3.5)
    assert.equal(textSubmit?.payload.image_url, undefined)
    assert.equal(Array.isArray(textSubmit?.fixture.payload?.images), true)

    const redux = await genvora.submissions.process('subject-schnell-redux')
    assert.equal(redux.outcome, 'accepted')
    const reduxSubmit = genvora.fal.lastMockSubmission()
    assert.equal(reduxSubmit?.modelId, 'fal-ai/flux/schnell/redux')
    assert.equal(
      reduxSubmit?.payload.image_url,
      `https://genvora.test/media/${encodeURIComponent('subject-schnell-redux')}/${IMAGE_ID}?purpose=fal`,
    )
    assert.equal(reduxSubmit?.payload.imageAssetId, undefined)
    assert.equal(reduxSubmit?.payload.prompt, undefined)
    assert.equal(reduxSubmit?.payload.guidance_scale, undefined)

    ports.media.resolveUrl = () => ''
    const missing = await genvora.submissions.process('subject-schnell-missing-url')
    assert.equal(missing.outcome, 'failed')
    if (missing.outcome !== 'failed') return
    assert.equal(missing.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 1)

    const invalid = await genvora.submissions.process('subject-schnell-invalid')
    assert.equal(invalid.outcome, 'failed')
    if (invalid.outcome !== 'failed') return
    assert.equal(invalid.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 3)
  } finally {
    await genvora.close()
    db.cleanup()
  }
})

test('gpt image 2.5 flare mock submit resolves edit and mask urls', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  ports.submissions.subjects.set('subject-flare-text', {
    featureId: 'gpt-image-2-5-flare',
    status: 'pending',
    input: { prompt: PROMPT },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-flare-edit', {
    featureId: 'gpt-image-2-5-flare',
    status: 'pending',
    input: { prompt: PROMPT, referenceImageAssetIds: [IMAGE_ID], maskAssetId: MASK_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-flare-missing-url', {
    featureId: 'gpt-image-2-5-flare',
    status: 'pending',
    input: { prompt: PROMPT, referenceImageAssetIds: [IMAGE_ID] },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-flare-missing-mask', {
    featureId: 'gpt-image-2-5-flare',
    status: 'pending',
    input: { prompt: PROMPT, referenceImageAssetIds: [IMAGE_ID], maskAssetId: MASK_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-flare-large-ref', {
    featureId: 'gpt-image-2-5-flare',
    status: 'pending',
    input: { prompt: PROMPT, quality: 'low', referenceImageAssetIds: [IMAGE_ID] },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-flare-invalid', {
    featureId: 'gpt-image-2-5-flare',
    status: 'pending',
    input: { prompt: PROMPT, numImages: 11 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const text = await genvora.submissions.process('subject-flare-text')
    assert.equal(text.outcome, 'accepted')
    const textSubmit = genvora.fal.lastMockSubmission()
    assert.equal(textSubmit?.modelId, 'openai/gpt-image-2.5/flare/text-to-image')
    assert.equal(textSubmit?.payload.image_size, 'landscape_4_3')
    assert.equal(textSubmit?.payload.quality, 'high')
    assert.equal(textSubmit?.payload.image_urls, undefined)
    assert.equal(Array.isArray(textSubmit?.fixture.payload?.images), true)

    const edit = await genvora.submissions.process('subject-flare-edit')
    assert.equal(edit.outcome, 'accepted')
    const editSubmit = genvora.fal.lastMockSubmission()
    assert.equal(editSubmit?.modelId, 'openai/gpt-image-2.5/flare/edit')
    assert.deepEqual(editSubmit?.payload.image_urls, [
      `https://genvora.test/media/${encodeURIComponent('subject-flare-edit')}/${IMAGE_ID}?purpose=fal`,
    ])
    assert.equal(
      editSubmit?.payload.mask_url,
      `https://genvora.test/media/${encodeURIComponent('subject-flare-edit')}/${MASK_ID}?purpose=fal`,
    )
    assert.equal(editSubmit?.payload.referenceImageAssetIds, undefined)
    assert.equal(editSubmit?.payload.maskAssetId, undefined)
    assert.equal(editSubmit?.payload.image_size, 'auto')

    ports.media.probe = () => ({ width: 3840, height: 2160 })
    const largeRef = await genvora.submissions.process('subject-flare-large-ref')
    assert.equal(largeRef.outcome, 'accepted')
    assert.equal(ports.billing.debits[2]?.credits, 2)

    const resolveUrl = ports.media.resolveUrl.bind(ports.media)
    ports.media.resolveUrl = (args) => (args.mediaId === MASK_ID ? '' : resolveUrl(args))
    const missingMask = await genvora.submissions.process('subject-flare-missing-mask')
    assert.equal(missingMask.outcome, 'failed')
    if (missingMask.outcome !== 'failed') return
    assert.equal(missingMask.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 1)

    ports.media.resolveUrl = () => ''
    const missing = await genvora.submissions.process('subject-flare-missing-url')
    assert.equal(missing.outcome, 'failed')
    if (missing.outcome !== 'failed') return
    assert.equal(missing.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 2)

    const invalid = await genvora.submissions.process('subject-flare-invalid')
    assert.equal(invalid.outcome, 'failed')
    if (invalid.outcome !== 'failed') return
    assert.equal(invalid.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 5)
  } finally {
    await genvora.close()
    db.cleanup()
  }
})

test('gpt image 2.6 mock submit resolves edit, mask, and markup urls', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  ports.submissions.subjects.set('subject-26-text', {
    featureId: 'gpt-image-2-6',
    status: 'pending',
    input: { prompt: PROMPT },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-26-sunburst', {
    featureId: 'gpt-image-2-6',
    status: 'pending',
    input: { prompt: PROMPT, variant: 'sunburst' },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-26-gif', {
    featureId: 'gpt-image-2-6',
    status: 'pending',
    input: { prompt: PROMPT, outputFormat: 'gif', frameCount: 4, frameDurationMs: 120 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-26-edit', {
    featureId: 'gpt-image-2-6',
    status: 'pending',
    input: { prompt: PROMPT, referenceImageAssetIds: [IMAGE_ID], maskAssetId: MASK_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-26-markup', {
    featureId: 'gpt-image-2-6',
    status: 'pending',
    input: { prompt: PROMPT, variant: 'sunburst', referenceImageAssetIds: [IMAGE_ID], markupAssetId: MARKUP_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-26-missing-url', {
    featureId: 'gpt-image-2-6',
    status: 'pending',
    input: { prompt: PROMPT, referenceImageAssetIds: [IMAGE_ID] },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-26-missing-markup', {
    featureId: 'gpt-image-2-6',
    status: 'pending',
    input: { prompt: PROMPT, referenceImageAssetIds: [IMAGE_ID], markupAssetId: MARKUP_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-26-missing-mask', {
    featureId: 'gpt-image-2-6',
    status: 'pending',
    input: { prompt: PROMPT, referenceImageAssetIds: [IMAGE_ID], maskAssetId: MASK_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-26-markup-size', {
    featureId: 'gpt-image-2-6',
    status: 'pending',
    input: { prompt: PROMPT, referenceImageAssetIds: [IMAGE_ID], markupAssetId: MARKUP_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-26-invalid', {
    featureId: 'gpt-image-2-6',
    status: 'pending',
    input: { prompt: PROMPT, numImages: 11 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const text = await genvora.submissions.process('subject-26-text')
    assert.equal(text.outcome, 'accepted')
    const textSubmit = genvora.fal.lastMockSubmission()
    assert.equal(textSubmit?.modelId, 'openai/gpt-image-2.6/flare/text-to-image')
    assert.equal(textSubmit?.payload.image_size, 'landscape_4_3')
    assert.equal(textSubmit?.payload.quality, 'high')
    assert.equal(textSubmit?.payload.reasoning_effort, 'high')
    assert.equal(textSubmit?.payload.image_urls, undefined)
    assert.equal(Array.isArray(textSubmit?.fixture.payload?.images), true)

    const sunburst = await genvora.submissions.process('subject-26-sunburst')
    assert.equal(sunburst.outcome, 'accepted')
    assert.equal(genvora.fal.lastMockSubmission()?.modelId, 'openai/gpt-image-2.6/sunburst/text-to-image')

    const gif = await genvora.submissions.process('subject-26-gif')
    assert.equal(gif.outcome, 'accepted')
    const gifSubmit = genvora.fal.lastMockSubmission()
    assert.equal(gifSubmit?.payload.output_format, 'gif')
    assert.equal(gifSubmit?.payload.frame_count, 4)
    assert.equal(gifSubmit?.payload.frame_duration_ms, 120)
    assert.equal(gifSubmit?.payload.svg_model, undefined)

    const edit = await genvora.submissions.process('subject-26-edit')
    assert.equal(edit.outcome, 'accepted')
    const editSubmit = genvora.fal.lastMockSubmission()
    assert.equal(editSubmit?.modelId, 'openai/gpt-image-2.6/flare/edit')
    assert.deepEqual(editSubmit?.payload.image_urls, [
      `https://genvora.test/media/${encodeURIComponent('subject-26-edit')}/${IMAGE_ID}?purpose=fal`,
    ])
    assert.equal(
      editSubmit?.payload.mask_url,
      `https://genvora.test/media/${encodeURIComponent('subject-26-edit')}/${MASK_ID}?purpose=fal`,
    )
    assert.equal(editSubmit?.payload.referenceImageAssetIds, undefined)
    assert.equal(editSubmit?.payload.maskAssetId, undefined)
    assert.equal(editSubmit?.payload.image_size, 'auto')

    const markup = await genvora.submissions.process('subject-26-markup')
    assert.equal(markup.outcome, 'accepted')
    const markupSubmit = genvora.fal.lastMockSubmission()
    assert.equal(markupSubmit?.modelId, 'openai/gpt-image-2.6/sunburst/edit')
    assert.equal(
      markupSubmit?.payload.markup_image_url,
      `https://genvora.test/media/${encodeURIComponent('subject-26-markup')}/${MARKUP_ID}?purpose=fal`,
    )
    assert.equal(markupSubmit?.payload.markupAssetId, undefined)
    assert.equal(markupSubmit?.payload.mask_url, undefined)

    ports.media.probe = (args) =>
      args.mediaId === MARKUP_ID ? { width: 512, height: 512 } : { width: 1024, height: 1024 }
    const mismatch = await genvora.submissions.process('subject-26-markup-size')
    assert.equal(mismatch.outcome, 'failed')
    if (mismatch.outcome !== 'failed') return
    assert.equal(mismatch.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 5)

    ports.media.probe = () => ({})
    const resolveUrl = ports.media.resolveUrl.bind(ports.media)
    ports.media.resolveUrl = (args) => (args.mediaId === MARKUP_ID ? '' : resolveUrl(args))
    const missingMarkup = await genvora.submissions.process('subject-26-missing-markup')
    assert.equal(missingMarkup.outcome, 'failed')
    if (missingMarkup.outcome !== 'failed') return
    assert.equal(missingMarkup.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 1)

    ports.media.resolveUrl = (args) => (args.mediaId === MASK_ID ? '' : resolveUrl(args))
    const missingMask = await genvora.submissions.process('subject-26-missing-mask')
    assert.equal(missingMask.outcome, 'failed')
    if (missingMask.outcome !== 'failed') return
    assert.equal(missingMask.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 2)

    ports.media.resolveUrl = () => ''
    const missing = await genvora.submissions.process('subject-26-missing-url')
    assert.equal(missing.outcome, 'failed')
    if (missing.outcome !== 'failed') return
    assert.equal(missing.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 3)

    const invalid = await genvora.submissions.process('subject-26-invalid')
    assert.equal(invalid.outcome, 'failed')
    if (invalid.outcome !== 'failed') return
    assert.equal(invalid.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 8)
  } finally {
    await genvora.close()
    db.cleanup()
  }
})

test('ideogram 4.6 mock submit resolves edit, mask, and layerize urls', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  ports.submissions.subjects.set('subject-46-text', {
    featureId: 'ideogram-4-6',
    status: 'pending',
    input: { prompt: PROMPT },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-46-edit', {
    featureId: 'ideogram-4-6',
    status: 'pending',
    input: { prompt: PROMPT, imageAssetId: IMAGE_ID, referenceImageAssetIds: [IMAGE_ID], maskAssetId: MASK_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-46-layerize', {
    featureId: 'ideogram-4-6',
    status: 'pending',
    input: { imageAssetId: IMAGE_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-46-mask-size', {
    featureId: 'ideogram-4-6',
    status: 'pending',
    input: { prompt: PROMPT, imageAssetId: IMAGE_ID, maskAssetId: MASK_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-46-layerize-large', {
    featureId: 'ideogram-4-6',
    status: 'pending',
    input: { imageAssetId: IMAGE_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-46-missing-mask', {
    featureId: 'ideogram-4-6',
    status: 'pending',
    input: { prompt: PROMPT, imageAssetId: IMAGE_ID, maskAssetId: MASK_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-46-missing-url', {
    featureId: 'ideogram-4-6',
    status: 'pending',
    input: { prompt: PROMPT, imageAssetId: IMAGE_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-46-invalid', {
    featureId: 'ideogram-4-6',
    status: 'pending',
    input: { prompt: PROMPT, numImages: 9 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-46-4k', {
    featureId: 'ideogram-4-6',
    status: 'pending',
    input: { prompt: PROMPT, imageAssetId: IMAGE_ID, quality: 'high' },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-46-verylow-4k', {
    featureId: 'ideogram-4-6',
    status: 'pending',
    input: { prompt: PROMPT, imageAssetId: IMAGE_ID, quality: 'very_low' },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-46-box-outside', {
    featureId: 'ideogram-4-6',
    status: 'pending',
    input: {
      prompt: PROMPT,
      imageAssetId: IMAGE_ID,
      editPrecision: 'high',
      contextXMin: 0,
      contextYMin: 0,
      contextXMax: 600,
      contextYMax: 256,
    },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-46-missing-ref', {
    featureId: 'ideogram-4-6',
    status: 'pending',
    input: { prompt: PROMPT, imageAssetId: IMAGE_ID, referenceImageAssetIds: [MASK_ID] },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-46-missing-layerize', {
    featureId: 'ideogram-4-6',
    status: 'pending',
    input: { imageAssetId: IMAGE_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const text = await genvora.submissions.process('subject-46-text')
    assert.equal(text.outcome, 'accepted')
    const textSubmit = genvora.fal.lastMockSubmission()
    assert.equal(textSubmit?.modelId, 'ideogram/v4.6')
    assert.equal(textSubmit?.payload.image_size, 'auto')
    assert.equal(textSubmit?.payload.quality, 'medium')
    assert.equal(textSubmit?.payload.enable_prompt_expansion, true)
    assert.equal(textSubmit?.payload.image_url, undefined)
    assert.equal(Array.isArray(textSubmit?.fixture.payload?.images), true)
    assert.equal(ports.billing.debits[0]?.credits, 6)

    const edit = await genvora.submissions.process('subject-46-edit')
    assert.equal(edit.outcome, 'accepted')
    const editSubmit = genvora.fal.lastMockSubmission()
    assert.equal(editSubmit?.modelId, 'ideogram/v4.6/edit')
    assert.equal(
      editSubmit?.payload.image_url,
      `https://genvora.test/media/${encodeURIComponent('subject-46-edit')}/${IMAGE_ID}?purpose=fal`,
    )
    assert.deepEqual(editSubmit?.payload.reference_image_urls, [
      `https://genvora.test/media/${encodeURIComponent('subject-46-edit')}/${IMAGE_ID}?purpose=fal`,
    ])
    assert.equal(
      editSubmit?.payload.mask_url,
      `https://genvora.test/media/${encodeURIComponent('subject-46-edit')}/${MASK_ID}?purpose=fal`,
    )
    assert.equal(editSubmit?.payload.image_urls, undefined)
    assert.equal(editSubmit?.payload.imageAssetId, undefined)
    assert.equal(editSubmit?.payload.maskAssetId, undefined)
    assert.equal(editSubmit?.payload.image_size, 'auto')

    const layerize = await genvora.submissions.process('subject-46-layerize')
    assert.equal(layerize.outcome, 'accepted')
    const layerizeSubmit = genvora.fal.lastMockSubmission()
    assert.equal(layerizeSubmit?.modelId, 'ideogram/v4.6/layerize')
    assert.equal(
      layerizeSubmit?.payload.image_url,
      `https://genvora.test/media/${encodeURIComponent('subject-46-layerize')}/${IMAGE_ID}?purpose=fal`,
    )
    assert.equal(layerizeSubmit?.payload.resolution, 'auto')
    assert.equal(layerizeSubmit?.payload.editable_text, false)
    assert.equal(Array.isArray(layerizeSubmit?.fixture.payload?.layers), true)
    assert.equal(ports.billing.debits[2]?.credits, 94)

    ports.media.probe = () => ({ width: 4096, height: 2048 })
    const fourK = await genvora.submissions.process('subject-46-4k')
    assert.equal(fourK.outcome, 'accepted')
    assert.equal(ports.billing.debits[3]?.credits, 60)

    const veryLow = await genvora.submissions.process('subject-46-verylow-4k')
    assert.equal(veryLow.outcome, 'failed')
    if (veryLow.outcome !== 'failed') return
    assert.equal(veryLow.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 4)

    ports.media.probe = () => ({ width: 512, height: 512 })
    const outside = await genvora.submissions.process('subject-46-box-outside')
    assert.equal(outside.outcome, 'failed')
    if (outside.outcome !== 'failed') return
    assert.equal(outside.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 4)

    ports.media.probe = (args) =>
      args.mediaId === MASK_ID ? { width: 512, height: 512 } : { width: 1024, height: 1024 }
    const mismatch = await genvora.submissions.process('subject-46-mask-size')
    assert.equal(mismatch.outcome, 'failed')
    if (mismatch.outcome !== 'failed') return
    assert.equal(mismatch.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 4)

    ports.media.probe = () => ({ fileSizeBytes: 50 * 1024 * 1024 + 1 })
    const oversized = await genvora.submissions.process('subject-46-layerize-large')
    assert.equal(oversized.outcome, 'failed')
    if (oversized.outcome !== 'failed') return
    assert.equal(oversized.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 4)

    ports.media.probe = () => ({})
    const resolveUrl = ports.media.resolveUrl.bind(ports.media)
    ports.media.resolveUrl = (args) => (args.mediaId === MASK_ID ? '' : resolveUrl(args))
    const missingMask = await genvora.submissions.process('subject-46-missing-mask')
    assert.equal(missingMask.outcome, 'failed')
    if (missingMask.outcome !== 'failed') return
    assert.equal(missingMask.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 1)

    const missingRef = await genvora.submissions.process('subject-46-missing-ref')
    assert.equal(missingRef.outcome, 'failed')
    if (missingRef.outcome !== 'failed') return
    assert.equal(missingRef.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 2)

    ports.media.resolveUrl = () => ''
    const missing = await genvora.submissions.process('subject-46-missing-url')
    assert.equal(missing.outcome, 'failed')
    if (missing.outcome !== 'failed') return
    assert.equal(missing.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 3)

    const missingLayerize = await genvora.submissions.process('subject-46-missing-layerize')
    assert.equal(missingLayerize.outcome, 'failed')
    if (missingLayerize.outcome !== 'failed') return
    assert.equal(missingLayerize.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 4)

    const invalid = await genvora.submissions.process('subject-46-invalid')
    assert.equal(invalid.outcome, 'failed')
    if (invalid.outcome !== 'failed') return
    assert.equal(invalid.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 8)
  } finally {
    await genvora.close()
    db.cleanup()
  }
})

test('ltx 2.5 audio-to-video mock submit resolves audio and first-frame urls', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  ports.submissions.subjects.set('subject-ltx-pro', {
    featureId: 'ltx-2-5-audio-to-video',
    status: 'pending',
    input: {
      audioAssetId: AUDIO_ID,
      imageAssetId: IMAGE_ID,
      prompt: PROMPT,
      audioDurationSeconds: 10,
    },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-ltx-fast', {
    featureId: 'ltx-2-5-audio-to-video',
    status: 'pending',
    input: {
      audioAssetId: AUDIO_ID,
      prompt: PROMPT,
      variant: 'fast',
      audioDurationSeconds: 10,
    },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-ltx-short', {
    featureId: 'ltx-2-5-audio-to-video',
    status: 'pending',
    input: { audioAssetId: AUDIO_ID, prompt: PROMPT, audioDurationSeconds: 1.5 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-ltx-pro-long', {
    featureId: 'ltx-2-5-audio-to-video',
    status: 'pending',
    input: { audioAssetId: AUDIO_ID, prompt: PROMPT, audioDurationSeconds: 12 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-ltx-probe', {
    featureId: 'ltx-2-5-audio-to-video',
    status: 'pending',
    input: { audioAssetId: AUDIO_ID, prompt: PROMPT, audioDurationSeconds: 10 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-ltx-fast-long', {
    featureId: 'ltx-2-5-audio-to-video',
    status: 'pending',
    input: { audioAssetId: AUDIO_ID, prompt: PROMPT, variant: 'fast', audioDurationSeconds: 12 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-ltx-probe-pro-long', {
    featureId: 'ltx-2-5-audio-to-video',
    status: 'pending',
    input: { audioAssetId: AUDIO_ID, prompt: PROMPT, audioDurationSeconds: 8 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-ltx-audio-only', {
    featureId: 'ltx-2-5-audio-to-video',
    status: 'pending',
    input: { audioAssetId: AUDIO_ID, audioDurationSeconds: 8 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-ltx-unknown', {
    featureId: 'ltx-2-5-audio-to-video',
    status: 'pending',
    input: { audioAssetId: AUDIO_ID, prompt: PROMPT },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-ltx-missing-audio', {
    featureId: 'ltx-2-5-audio-to-video',
    status: 'pending',
    input: { audioAssetId: AUDIO_ID, prompt: PROMPT, audioDurationSeconds: 8 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-ltx-missing-image', {
    featureId: 'ltx-2-5-audio-to-video',
    status: 'pending',
    input: {
      audioAssetId: AUDIO_ID,
      imageAssetId: IMAGE_ID,
      audioDurationSeconds: 8,
    },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const pro = await genvora.submissions.process('subject-ltx-pro')
    assert.equal(pro.outcome, 'accepted')
    const proSubmit = genvora.fal.lastMockSubmission()
    assert.equal(proSubmit?.modelId, 'lightricks/ltx-2.5/audio-to-video/pro')
    assert.equal(
      proSubmit?.payload.audio_url,
      `https://genvora.test/media/${encodeURIComponent('subject-ltx-pro')}/${AUDIO_ID}?purpose=fal`,
    )
    assert.equal(
      proSubmit?.payload.image_url,
      `https://genvora.test/media/${encodeURIComponent('subject-ltx-pro')}/${IMAGE_ID}?purpose=fal`,
    )
    assert.equal(proSubmit?.payload.prompt, PROMPT)
    assert.equal(proSubmit?.payload.aspect_ratio, 'auto')
    assert.equal(proSubmit?.payload.audioAssetId, undefined)
    assert.equal(proSubmit?.payload.audioDurationSeconds, undefined)
    assert.equal(proSubmit?.payload.variant, undefined)
    assert.equal(proSubmit?.payload.enable_safety_checker, true)
    const fixtureVideo = proSubmit?.fixture.payload?.video
    assert.equal(Array.isArray(fixtureVideo), false)
    assert.equal(
      fixtureVideo && !Array.isArray(fixtureVideo) ? fixtureVideo.url.startsWith('https://genvora.test/mock/') : false,
      true,
    )
    assert.equal(ports.billing.debits[0]?.credits, 170)

    const fast = await genvora.submissions.process('subject-ltx-fast')
    assert.equal(fast.outcome, 'accepted')
    assert.equal(genvora.fal.lastMockSubmission()?.modelId, 'lightricks/ltx-2.5/audio-to-video/fast')
    assert.equal(ports.billing.debits[1]?.credits, 130)

    const fastLong = await genvora.submissions.process('subject-ltx-fast-long')
    assert.equal(fastLong.outcome, 'accepted')
    assert.equal(genvora.fal.lastMockSubmission()?.modelId, 'lightricks/ltx-2.5/audio-to-video/fast')
    assert.equal(ports.billing.debits[2]?.credits, 156)

    const audioOnly = await genvora.submissions.process('subject-ltx-audio-only')
    assert.equal(audioOnly.outcome, 'accepted')
    assert.equal(genvora.fal.lastMockSubmission()?.payload.prompt, undefined)
    assert.equal(genvora.fal.lastMockSubmission()?.payload.image_url, undefined)
    assert.equal(ports.billing.debits[3]?.credits, 136)

    const short = await genvora.submissions.process('subject-ltx-short')
    assert.equal(short.outcome, 'failed')
    if (short.outcome !== 'failed') return
    assert.equal(short.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 4)

    const proLong = await genvora.submissions.process('subject-ltx-pro-long')
    assert.equal(proLong.outcome, 'failed')
    if (proLong.outcome !== 'failed') return
    assert.equal(proLong.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 4)

    ports.media.probe = () => ({ durationSeconds: 8 })
    const probed = await genvora.submissions.process('subject-ltx-probe')
    assert.equal(probed.outcome, 'accepted')
    assert.equal(ports.billing.debits[4]?.credits, 136)
    assert.equal(genvora.fal.lastMockSubmission()?.payload.audioDurationSeconds, undefined)

    ports.media.probe = () => ({ durationSeconds: 12 })
    const probedProLong = await genvora.submissions.process('subject-ltx-probe-pro-long')
    assert.equal(probedProLong.outcome, 'failed')
    if (probedProLong.outcome !== 'failed') return
    assert.equal(probedProLong.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 5)

    ports.media.probe = () => ({})
    const unknown = await genvora.submissions.process('subject-ltx-unknown')
    assert.equal(unknown.outcome, 'failed')
    if (unknown.outcome !== 'failed') return
    assert.equal(unknown.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 5)

    const resolveUrl = ports.media.resolveUrl.bind(ports.media)
    ports.media.resolveUrl = (args) => (args.mediaId === AUDIO_ID ? '' : resolveUrl(args))
    const missingAudio = await genvora.submissions.process('subject-ltx-missing-audio')
    assert.equal(missingAudio.outcome, 'failed')
    if (missingAudio.outcome !== 'failed') return
    assert.equal(missingAudio.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 1)

    ports.media.resolveUrl = (args) => (args.mediaId === IMAGE_ID ? '' : resolveUrl(args))
    const missingImage = await genvora.submissions.process('subject-ltx-missing-image')
    assert.equal(missingImage.outcome, 'failed')
    if (missingImage.outcome !== 'failed') return
    assert.equal(missingImage.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 2)
  } finally {
    await genvora.close()
    db.cleanup()
  }
})

test('mirelo sfx 2.0 mock submit routes text and video endpoints', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  ports.submissions.subjects.set('subject-sfx-text', {
    featureId: 'mirelo-sfx-2-0',
    status: 'pending',
    input: { prompt: PROMPT, duration: 10, numSamples: 2 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-sfx-video', {
    featureId: 'mirelo-sfx-2-0',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID, duration: 10, numSamples: 2 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-sfx-mix', {
    featureId: 'mirelo-sfx-2-0',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID, mode: 'video-to-video', duration: 10, numSamples: 1 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-sfx-short-text', {
    featureId: 'mirelo-sfx-2-0',
    status: 'pending',
    input: { prompt: PROMPT, duration: 0.05 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-sfx-unknown-video', {
    featureId: 'mirelo-sfx-2-0',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID, duration: 10 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-sfx-short-video', {
    featureId: 'mirelo-sfx-2-0',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID, duration: 10 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-sfx-large-video', {
    featureId: 'mirelo-sfx-2-0',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID, duration: 10 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-sfx-missing-video', {
    featureId: 'mirelo-sfx-2-0',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID, duration: 10, videoDurationSeconds: 8 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const text = await genvora.submissions.process('subject-sfx-text')
    assert.equal(text.outcome, 'accepted')
    const textSubmit = genvora.fal.lastMockSubmission()
    assert.equal(textSubmit?.modelId, 'mirelo-ai/sfx2.0/text-to-audio')
    assert.equal(textSubmit?.payload.prompt, PROMPT)
    assert.equal(textSubmit?.payload.duration, 10)
    assert.equal(textSubmit?.payload.num_samples, 2)
    assert.equal(textSubmit?.payload.upload_audio_format, 'wav')
    assert.equal(textSubmit?.payload.videoAssetId, undefined)
    assert.equal(textSubmit?.payload.numSamples, undefined)
    assert.equal(textSubmit?.payload.mode, undefined)
    const fixtureAudio = textSubmit?.fixture.payload?.audio
    assert.equal(Array.isArray(fixtureAudio), true)
    assert.equal(
      Array.isArray(fixtureAudio) ? fixtureAudio[0]?.url.startsWith('https://genvora.test/mock/') : false,
      true,
    )
    assert.equal(ports.billing.debits[0]?.credits, 30)

    ports.media.probe = () => ({ durationSeconds: 8 })
    const video = await genvora.submissions.process('subject-sfx-video')
    assert.equal(video.outcome, 'accepted')
    const videoSubmit = genvora.fal.lastMockSubmission()
    assert.equal(videoSubmit?.modelId, 'mirelo-ai/sfx2.0/video-to-audio')
    assert.equal(
      videoSubmit?.payload.video_url,
      `https://genvora.test/media/${encodeURIComponent('subject-sfx-video')}/${VIDEO_ID}?purpose=fal`,
    )
    assert.equal(videoSubmit?.payload.videoDurationSeconds, undefined)
    assert.equal(videoSubmit?.payload.preserve_speech, true)
    assert.equal(videoSubmit?.payload.return_speech, false)
    assert.equal(videoSubmit?.payload.prompt, undefined)
    assert.equal(videoSubmit?.payload.duration, 8)
    assert.equal(ports.billing.debits[1]?.credits, 24)

    const mixed = await genvora.submissions.process('subject-sfx-mix')
    assert.equal(mixed.outcome, 'accepted')
    const mixSubmit = genvora.fal.lastMockSubmission()
    assert.equal(mixSubmit?.modelId, 'mirelo-ai/sfx2.0/video-to-video')
    assert.equal(mixSubmit?.payload.upload_audio_format, undefined)
    const fixtureVideo = mixSubmit?.fixture.payload?.video
    assert.equal(Array.isArray(fixtureVideo), true)
    assert.equal(ports.billing.debits[2]?.credits, 12)

    const shortText = await genvora.submissions.process('subject-sfx-short-text')
    assert.equal(shortText.outcome, 'failed')
    if (shortText.outcome !== 'failed') return
    assert.equal(shortText.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 3)

    ports.media.probe = () => ({})
    const unknownVideo = await genvora.submissions.process('subject-sfx-unknown-video')
    assert.equal(unknownVideo.outcome, 'failed')
    if (unknownVideo.outcome !== 'failed') return
    assert.equal(unknownVideo.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 3)

    ports.media.probe = () => ({ durationSeconds: 0.5 })
    const shortVideo = await genvora.submissions.process('subject-sfx-short-video')
    assert.equal(shortVideo.outcome, 'failed')
    if (shortVideo.outcome !== 'failed') return
    assert.equal(shortVideo.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 3)

    ports.media.probe = () => ({ durationSeconds: 8, fileSizeBytes: 8 * 1024 * 1024 + 1 })
    const largeVideo = await genvora.submissions.process('subject-sfx-large-video')
    assert.equal(largeVideo.outcome, 'failed')
    if (largeVideo.outcome !== 'failed') return
    assert.equal(largeVideo.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 3)

    ports.media.probe = () => ({ durationSeconds: 8 })
    const resolveUrl = ports.media.resolveUrl.bind(ports.media)
    ports.media.resolveUrl = (args) => (args.mediaId === VIDEO_ID ? '' : resolveUrl(args))
    const missingVideo = await genvora.submissions.process('subject-sfx-missing-video')
    assert.equal(missingVideo.outcome, 'failed')
    if (missingVideo.outcome !== 'failed') return
    assert.equal(missingVideo.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 1)
  } finally {
    await genvora.close()
    db.cleanup()
  }
})

test('birefnet v2 mock submit routes image and video endpoints', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  ports.submissions.subjects.set('subject-biref-image', {
    featureId: 'birefnet-v2',
    status: 'pending',
    input: { imageAssetId: IMAGE_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-biref-video', {
    featureId: 'birefnet-v2',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-biref-dynamic-small', {
    featureId: 'birefnet-v2',
    status: 'pending',
    input: { imageAssetId: IMAGE_ID, model: 'General Use (Dynamic)' },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-biref-unknown-video', {
    featureId: 'birefnet-v2',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-biref-missing-image', {
    featureId: 'birefnet-v2',
    status: 'pending',
    input: { imageAssetId: IMAGE_ID },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-biref-missing-video', {
    featureId: 'birefnet-v2',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID, videoDurationSeconds: 8 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-biref-dynamic-small-video', {
    featureId: 'birefnet-v2',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID, model: 'General Use (Dynamic)' },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-biref-invalid', {
    featureId: 'birefnet-v2',
    status: 'pending',
    input: { imageAssetId: IMAGE_ID, operatingResolution: '2304x2304' },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const image = await genvora.submissions.process('subject-biref-image')
    assert.equal(image.outcome, 'accepted')
    const imageSubmit = genvora.fal.lastMockSubmission()
    assert.equal(imageSubmit?.modelId, 'fal-ai/birefnet/v2')
    assert.equal(
      imageSubmit?.payload.image_url,
      `https://genvora.test/media/${encodeURIComponent('subject-biref-image')}/${IMAGE_ID}?purpose=fal`,
    )
    assert.equal(imageSubmit?.payload.model, 'General Use (Light)')
    assert.equal(imageSubmit?.payload.operating_resolution, '1024x1024')
    assert.equal(imageSubmit?.payload.output_format, 'png')
    assert.equal(imageSubmit?.payload.imageAssetId, undefined)
    assert.equal(imageSubmit?.payload.sync_mode, undefined)
    assert.equal(imageSubmit?.payload.operatingResolution, undefined)
    assert.equal(imageSubmit?.payload.mode, undefined)
    assert.equal(imageSubmit?.fixture.payload?.image?.url.startsWith('https://genvora.test/mock/'), true)
    assert.equal(ports.billing.debits[0]?.credits, 1)

    ports.media.probe = () => ({ durationSeconds: 8 })
    const video = await genvora.submissions.process('subject-biref-video')
    assert.equal(video.outcome, 'accepted')
    const videoSubmit = genvora.fal.lastMockSubmission()
    assert.equal(videoSubmit?.modelId, 'fal-ai/birefnet/v2/video')
    assert.equal(
      videoSubmit?.payload.video_url,
      `https://genvora.test/media/${encodeURIComponent('subject-biref-video')}/${VIDEO_ID}?purpose=fal`,
    )
    assert.equal(videoSubmit?.payload.video_output_type, 'X264 (.mp4)')
    assert.equal(videoSubmit?.payload.videoDurationSeconds, undefined)
    assert.equal(videoSubmit?.payload.videoAssetId, undefined)
    assert.equal(videoSubmit?.payload.mask_only, undefined)
    const fixtureVideo = videoSubmit?.fixture.payload?.video
    assert.equal(Array.isArray(fixtureVideo), false)
    assert.equal(
      fixtureVideo && !Array.isArray(fixtureVideo) ? fixtureVideo.url.startsWith('https://genvora.test/mock/') : false,
      true,
    )
    assert.equal(ports.billing.debits[1]?.credits, 8)

    ports.media.probe = () => ({ width: 128, height: 128 })
    const small = await genvora.submissions.process('subject-biref-dynamic-small')
    assert.equal(small.outcome, 'failed')
    if (small.outcome !== 'failed') return
    assert.equal(small.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 2)

    ports.media.probe = () => ({})
    const unknownVideo = await genvora.submissions.process('subject-biref-unknown-video')
    assert.equal(unknownVideo.outcome, 'failed')
    if (unknownVideo.outcome !== 'failed') return
    assert.equal(unknownVideo.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 2)

    const invalid = await genvora.submissions.process('subject-biref-invalid')
    assert.equal(invalid.outcome, 'failed')
    if (invalid.outcome !== 'failed') return
    assert.equal(invalid.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 2)

    ports.media.probe = () => ({ durationSeconds: 8, width: 128, height: 128 })
    const smallVideo = await genvora.submissions.process('subject-biref-dynamic-small-video')
    assert.equal(smallVideo.outcome, 'failed')
    if (smallVideo.outcome !== 'failed') return
    assert.equal(smallVideo.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 2)

    ports.media.probe = () => ({})
    const resolveUrl = ports.media.resolveUrl.bind(ports.media)
    ports.media.resolveUrl = (args) => (args.mediaId === IMAGE_ID ? '' : resolveUrl(args))
    const missing = await genvora.submissions.process('subject-biref-missing-image')
    assert.equal(missing.outcome, 'failed')
    if (missing.outcome !== 'failed') return
    assert.equal(missing.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 1)

    ports.media.probe = () => ({ durationSeconds: 8 })
    ports.media.resolveUrl = (args) => (args.mediaId === VIDEO_ID ? '' : resolveUrl(args))
    const missingVideo = await genvora.submissions.process('subject-biref-missing-video')
    assert.equal(missingVideo.outcome, 'failed')
    if (missingVideo.outcome !== 'failed') return
    assert.equal(missingVideo.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 2)
  } finally {
    await genvora.close()
    db.cleanup()
  }
})

test('elevenlabs music 2.5 mock submit routes prompt and composition plan', async () => {
  const db = databaseFile()
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ fal: 'mock', storage: { databaseUrl: db.url }, ports })
  ports.submissions.subjects.set('subject-music-prompt', {
    featureId: 'elevenlabs-music-2-5',
    status: 'pending',
    input: { prompt: 'Mysterious jungle soundtrack', musicLengthMs: 30000 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-music-plan', {
    featureId: 'elevenlabs-music-2-5',
    status: 'pending',
    input: {
      compositionPlan: {
        chunks: [
          {
            text: '[Verse 1]\nNeon rain on empty streets',
            durationMs: 15000,
            positiveStyles: ['synthwave'],
            audioReference: { audioAssetId: AUDIO_ID, startMs: 0, endMs: 15000, strength: 'high' },
          },
        ],
      },
      seed: 7,
    },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-music-invalid', {
    featureId: 'elevenlabs-music-2-5',
    status: 'pending',
    input: { prompt: 'song', musicLengthMs: 2999 },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-music-window', {
    featureId: 'elevenlabs-music-2-5',
    status: 'pending',
    input: {
      compositionPlan: {
        chunks: [
          {
            text: '[Verse 1]\nline',
            durationMs: 15000,
            positiveStyles: ['synthwave'],
            audioReference: { audioAssetId: AUDIO_ID, startMs: 0, endMs: 15000 },
          },
        ],
      },
    },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  ports.submissions.subjects.set('subject-music-missing-audio', {
    featureId: 'elevenlabs-music-2-5',
    status: 'pending',
    input: {
      compositionPlan: {
        chunks: [
          {
            text: '[Verse 1]\nline',
            durationMs: 15000,
            positiveStyles: ['synthwave'],
            audioReference: { audioAssetId: AUDIO_ID, startMs: 0, endMs: 15000 },
          },
        ],
      },
    },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const prompt = await genvora.submissions.process('subject-music-prompt')
    assert.equal(prompt.outcome, 'accepted')
    const promptSubmit = genvora.fal.lastMockSubmission()
    assert.equal(promptSubmit?.modelId, 'elevenlabs/music/v2.5')
    assert.equal(promptSubmit?.payload.prompt, 'Mysterious jungle soundtrack')
    assert.equal(promptSubmit?.payload.music_length_ms, 30000)
    assert.equal(promptSubmit?.payload.output_format, 'mp3_48000_192')
    assert.equal(promptSubmit?.payload.enable_safety_checker, true)
    assert.equal(promptSubmit?.payload.musicLengthMs, undefined)
    const fixtureAudio = promptSubmit?.fixture.payload?.audio
    assert.equal(Array.isArray(fixtureAudio), false)
    assert.equal(
      fixtureAudio && !Array.isArray(fixtureAudio) ? fixtureAudio.url.startsWith('https://genvora.test/mock/') : false,
      true,
    )
    assert.equal(ports.billing.debits[0]?.credits, 60)

    ports.media.probe = () => ({ durationSeconds: 20 })
    const plan = await genvora.submissions.process('subject-music-plan')
    assert.equal(plan.outcome, 'accepted')
    const planSubmit = genvora.fal.lastMockSubmission()
    assert.equal(planSubmit?.modelId, 'elevenlabs/music/v2.5')
    const chunks = (planSubmit?.payload.composition_plan as { chunks?: Array<Record<string, unknown>> } | undefined)
      ?.chunks
    assert.equal(
      (chunks?.[0]?.audio_reference as { audio_url?: string } | undefined)?.audio_url,
      `https://genvora.test/media/${encodeURIComponent('subject-music-plan')}/${AUDIO_ID}?purpose=fal`,
    )
    assert.equal((chunks?.[0]?.audio_reference as { audioAssetId?: string } | undefined)?.audioAssetId, undefined)
    assert.equal(planSubmit?.payload.seed, 7)
    assert.equal(planSubmit?.payload.compositionPlan, undefined)
    assert.equal(ports.billing.debits[1]?.credits, 60)

    const invalid = await genvora.submissions.process('subject-music-invalid')
    assert.equal(invalid.outcome, 'failed')
    if (invalid.outcome !== 'failed') return
    assert.equal(invalid.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 2)

    ports.media.probe = () => ({ durationSeconds: 10 })
    const window = await genvora.submissions.process('subject-music-window')
    assert.equal(window.outcome, 'failed')
    if (window.outcome !== 'failed') return
    assert.equal(window.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 2)

    ports.media.probe = () => ({ durationSeconds: 20 })
    const resolveUrl = ports.media.resolveUrl.bind(ports.media)
    ports.media.resolveUrl = (args) => (args.mediaId === AUDIO_ID ? '' : resolveUrl(args))
    const missing = await genvora.submissions.process('subject-music-missing-audio')
    assert.equal(missing.outcome, 'failed')
    if (missing.outcome !== 'failed') return
    assert.equal(missing.code, 'SUBMIT_FAILED')
    assert.equal(ports.billing.refunds.length, 1)
  } finally {
    await genvora.close()
    db.cleanup()
  }
})
