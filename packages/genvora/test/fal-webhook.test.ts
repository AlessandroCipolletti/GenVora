import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createGenVoraHandler } from 'genvora/http'
import type { GenVora } from 'genvora/server'
import { createMemoryPorts, createTestGenVora } from 'genvora/testing'

const packageRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const TOKEN = 'test-webhook-secret'
const IMAGE_URL = 'https://cdn.example/image.png'

function subject(
  ports: ReturnType<typeof createMemoryPorts>,
  subjectId: string,
  patch: { status?: string; workspaceId?: string } = {},
) {
  ports.submissions.subjects.set(subjectId, {
    featureId: 'remove-background',
    status: patch.status ?? 'accepted',
    input: {},
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: patch.workspaceId ?? 'ws-1',
  })
}

async function postFal(
  genvora: GenVora,
  subjectId: string,
  body: unknown,
  query: { token?: string; chunk?: string; path?: string } = {},
) {
  const params = new URLSearchParams()
  params.set('token', query.token ?? TOKEN)
  if (query.chunk !== undefined) params.set('chunk', query.chunk)
  const pathname = query.path ?? `/genvora/webhook/fal/${subjectId}`
  const handler = createGenVoraHandler({ genvora })
  return handler(
    new Request(`http://127.0.0.1${pathname}?${params}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
}

test('invalid token does not call ingest', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ ports })
  subject(ports, 'subject-token', { status: 'accepted' })
  try {
    const response = await postFal(
      genvora,
      'subject-token',
      { request_id: 'req-token', status: 'OK', payload: { images: [{ url: IMAGE_URL }] } },
      { token: 'wrong-token' },
    )
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: false, error: 'WEBHOOK_TOKEN_INVALID' })
    assert.equal(ports.ingest.outputs.length, 0)
    assert.equal(ports.billing.refunds.length, 0)
    assert.equal(ports.submissions.statuses.length, 0)
    assert.equal(ports.submissions.subjects.get('subject-token')?.status, 'accepted')
  } finally {
    await genvora.close()
  }
})

test('image payload calls ingest once with the URL', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ ports })
  subject(ports, 'subject-image')
  try {
    await genvora.migrate()
    const response = await postFal(genvora, 'subject-image', {
      request_id: 'req-image',
      status: 'OK',
      payload: { images: [{ url: IMAGE_URL, content_type: 'image/png' }], description: 'ignored when media exists' },
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true })
    assert.equal(ports.ingest.outputs.length, 1)
    assert.equal(ports.ingest.outputs[0]?.subjectId, 'subject-image')
    assert.equal(ports.ingest.outputs[0]?.kind, 'url')
    assert.equal(ports.ingest.outputs[0]?.url, IMAGE_URL)
    assert.equal(ports.billing.refunds.length, 0)
    assert.equal(ports.submissions.subjects.get('subject-image')?.status, 'succeeded')
    const logs = await genvora.generationLogs.list({ workspaceId: 'ws-1' })
    assert.equal(logs.items.length, 1)
  } finally {
    await genvora.close()
  }
})

test('error payload calls refund once and ingest zero times', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ ports })
  subject(ports, 'subject-error')
  try {
    await genvora.migrate()
    const response = await postFal(genvora, 'subject-error', {
      request_id: 'req-error',
      status: 'ERROR',
      payload: null,
      error: 'unexpected status',
      payload_error: 'content policy violation',
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true })
    assert.equal(ports.ingest.outputs.length, 0)
    assert.equal(ports.billing.refunds.length, 1)
    assert.equal(ports.billing.refunds[0]?.accountId, 'acct-1')
    assert.equal(ports.billing.refunds[0]?.idempotencyKey, 'genvora:debit:subject-error')
    assert.equal(ports.billing.refunds[0]?.reason, 'PROVIDER_FAILED')
    assert.equal(ports.submissions.subjects.get('subject-error')?.status, 'failed')
    assert.equal(ports.submissions.statuses[0]?.errors?.[0]?.code, 'PROVIDER_FAILED')
    assert.match(ports.submissions.statuses[0]?.errors?.[0]?.message ?? '', /content policy violation/)
    const logs = await genvora.generationLogs.list({ workspaceId: 'ws-1' })
    assert.equal(logs.items.length, 0)
  } finally {
    await genvora.close()
  }
})

test('replay of the same request_id does not create a second success log', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ ports })
  subject(ports, 'subject-replay', { workspaceId: 'ws-replay' })
  const body = {
    request_id: 'req-replay',
    status: 'OK',
    payload: { images: [{ url: IMAGE_URL }] },
  }
  try {
    await genvora.migrate()
    const first = await postFal(genvora, 'subject-replay', body)
    const second = await postFal(genvora, 'subject-replay', body)
    assert.equal(first.status, 200)
    assert.equal(second.status, 200)
    assert.equal(ports.ingest.outputs.length, 1)
    const logs = await genvora.generationLogs.list({ workspaceId: 'ws-replay' })
    assert.equal(logs.items.length, 1)
  } finally {
    await genvora.close()
  }
})

test('video url is preferred and text is ingested when no media url is present', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ ports })
  subject(ports, 'subject-video', { workspaceId: 'ws-video' })
  subject(ports, 'subject-text', { workspaceId: 'ws-text' })
  try {
    await genvora.migrate()
    await postFal(genvora, 'subject-video', {
      request_id: 'req-video',
      status: 'OK',
      payload: {
        video: [{ url: 'https://cdn.example/clip.mp4' }],
        images: [{ url: IMAGE_URL }],
      },
    })
    await postFal(genvora, 'subject-text', {
      request_id: 'req-text',
      status: 'OK',
      payload: { output: 'A red bicycle', description: 'unused' },
    })
    assert.equal(ports.ingest.outputs[0]?.url, 'https://cdn.example/clip.mp4')
    assert.equal(ports.ingest.outputs[1]?.kind, 'text')
    assert.equal(ports.ingest.outputs[1]?.text, 'A red bicycle')
  } finally {
    await genvora.close()
  }
})

test('a chunk webhook ingests once after concat, and chunk 0 does not ingest', async () => {
  const ports = createMemoryPorts()
  const events: string[] = []
  ports.media.transform = {
    concatVideo({ urls }) {
      events.push(`concat:${urls.join(',')}`)
      return { storagePath: 'joined', url: 'https://genvora.test/joined.mp4' }
    },
  }
  const originalIngest = ports.ingest.onProviderOutput
  ports.ingest.onProviderOutput = async (output) => {
    events.push('ingest')
    return originalIngest.call(ports.ingest, output)
  }
  const genvora = createTestGenVora({ ports })
  subject(ports, 'subject-split')
  try {
    await genvora.migrate()
    await genvora.splitState.save({ subjectId: 'subject-split', totalChunks: 2 })
    await postFal(
      genvora,
      'subject-split',
      { request_id: 'req-chunk-0', status: 'OK', payload: { video: { url: 'https://cdn.example/chunk-0.mp4' } } },
      { chunk: '0' },
    )
    assert.equal(ports.ingest.outputs.length, 0)
    assert.equal(events.length, 0)
    assert.notEqual(ports.submissions.subjects.get('subject-split')?.status, 'succeeded')
    await postFal(
      genvora,
      'subject-split',
      { request_id: 'req-chunk-1', status: 'OK', payload: { video: { url: 'https://cdn.example/chunk-1.mp4' } } },
      { chunk: '1' },
    )
    assert.deepEqual(events, [
      'concat:https://cdn.example/chunk-0.mp4,https://cdn.example/chunk-1.mp4',
      'ingest',
    ])
    assert.equal(ports.ingest.outputs.length, 1)
    assert.equal(ports.ingest.outputs[0]?.url, 'https://genvora.test/joined.mp4')
    assert.equal(ports.submissions.subjects.get('subject-split')?.status, 'succeeded')
    const split = await genvora.splitState.get('subject-split')
    assert.equal(split?.complete, true)
    assert.deepEqual(split?.receivedChunkUrls.slice(0, 2), [
      'https://cdn.example/chunk-0.mp4',
      'https://cdn.example/chunk-1.mp4',
    ])
  } finally {
    await genvora.close()
  }
})

test('ingest failure marks the provider request and does not write a success log', async () => {
  const ports = createMemoryPorts()
  ports.ingest.onProviderOutput = async () => {
    throw new Error('ingest failed')
  }
  const genvora = createTestGenVora({ ports })
  subject(ports, 'subject-ingest')
  try {
    await genvora.migrate()
    const response = await postFal(genvora, 'subject-ingest', {
      request_id: 'req-ingest',
      status: 'OK',
      payload: { images: [{ url: IMAGE_URL }] },
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: false, error: 'INGEST_FAILED' })
    assert.equal(ports.billing.refunds.length, 0)
    assert.notEqual(ports.submissions.subjects.get('subject-ingest')?.status, 'succeeded')
    const stored = await genvora.providerRequests.findByRequestIds('subject-ingest', ['req-ingest'])
    assert.equal(stored?.status, 'failed')
    assert.equal(stored?.errorCode, 'INGEST_FAILED')
    const logs = await genvora.generationLogs.list({ workspaceId: 'ws-1' })
    assert.equal(logs.items.length, 0)
  } finally {
    await genvora.close()
  }
})

test('legacy fal path is accepted only when configured', async () => {
  const ports = createMemoryPorts()
  const closed = createTestGenVora({ ports })
  subject(ports, 'subject-legacy')
  try {
    await closed.migrate()
    const denied = await postFal(
      closed,
      'subject-legacy',
      { request_id: 'req-legacy', status: 'OK', payload: { images: [{ url: IMAGE_URL }] } },
      { path: '/api/webhook/fal/subject-legacy' },
    )
    assert.equal(denied.status, 404)
    assert.equal(ports.ingest.outputs.length, 0)
  } finally {
    await closed.close()
  }

  const openPorts = createMemoryPorts()
  const opened = createTestGenVora({ ports: openPorts, webhooks: { legacyFalPath: true } })
  subject(openPorts, 'subject-legacy')
  try {
    await opened.migrate()
    const allowed = await postFal(
      opened,
      'subject-legacy',
      { request_id: 'req-legacy', status: 'OK', payload: { images: [{ url: IMAGE_URL }] } },
      { path: '/api/webhook/fal/subject-legacy' },
    )
    assert.equal(allowed.status, 200)
    assert.equal(openPorts.ingest.outputs.length, 1)
    assert.equal(openPorts.ingest.outputs[0]?.url, IMAGE_URL)
  } finally {
    await opened.close()
  }
})

test('health returns ok and no secrets', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ ports, ngrok: { authToken: 'super-secret-ngrok-token', enabled: true } })
  try {
    const handler = createGenVoraHandler({ genvora })
    const response = await handler(new Request('http://127.0.0.1/genvora/health'))
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.deepEqual(body, { ok: true })
    const text = JSON.stringify(body)
    assert.equal(text.includes('super-secret-ngrok-token'), false)
    assert.equal(text.includes(TOKEN), false)
  } finally {
    await genvora.close()
  }
})

test('singular audio payload stores the returned file', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ ports })
  subject(ports, 'subject-music-audio')
  try {
    await genvora.migrate()
    const response = await postFal(genvora, 'subject-music-audio', {
      request_id: 'req-music-audio',
      status: 'OK',
      payload: {
        audio: { url: 'https://cdn.example/song.mp3', content_type: 'audio/mpeg' },
      },
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true })
    assert.equal(ports.ingest.outputs.length, 1)
    assert.equal(ports.ingest.outputs[0]?.url, 'https://cdn.example/song.mp3')
    assert.equal(ports.submissions.subjects.get('subject-music-audio')?.status, 'succeeded')
  } finally {
    await genvora.close()
  }
})

test('singular video payload stores the returned file', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ ports })
  subject(ports, 'subject-biref-video')
  try {
    await genvora.migrate()
    const response = await postFal(genvora, 'subject-biref-video', {
      request_id: 'req-biref-video',
      status: 'OK',
      payload: {
        video: { url: 'https://cdn.example/cutout.mp4', content_type: 'video/mp4' },
        mask_video: null,
      },
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true })
    assert.equal(ports.ingest.outputs.length, 1)
    assert.equal(ports.ingest.outputs[0]?.url, 'https://cdn.example/cutout.mp4')
    assert.equal(ports.submissions.subjects.get('subject-biref-video')?.status, 'succeeded')
  } finally {
    await genvora.close()
  }
})

test('singular image payload stores the returned file', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ ports })
  subject(ports, 'subject-biref-image')
  try {
    await genvora.migrate()
    const response = await postFal(genvora, 'subject-biref-image', {
      request_id: 'req-biref-image',
      status: 'OK',
      payload: {
        image: { url: 'https://cdn.example/cutout.png', content_type: 'image/png' },
        mask_image: null,
      },
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true })
    assert.equal(ports.ingest.outputs.length, 1)
    assert.equal(ports.ingest.outputs[0]?.url, 'https://cdn.example/cutout.png')
    assert.equal(ports.submissions.subjects.get('subject-biref-image')?.status, 'succeeded')
  } finally {
    await genvora.close()
  }
})

test('video array payload stores the first returned file', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ ports })
  subject(ports, 'subject-video-array')
  try {
    await genvora.migrate()
    const response = await postFal(genvora, 'subject-video-array', {
      request_id: 'req-video-array',
      status: 'OK',
      payload: {
        video: [
          { url: 'https://cdn.example/sfx-1.mp4', content_type: 'video/mp4' },
          { url: 'https://cdn.example/sfx-2.mp4', content_type: 'video/mp4' },
        ],
      },
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true })
    assert.equal(ports.ingest.outputs.length, 1)
    assert.equal(ports.ingest.outputs[0]?.url, 'https://cdn.example/sfx-1.mp4')
    assert.equal(ports.submissions.subjects.get('subject-video-array')?.status, 'succeeded')
  } finally {
    await genvora.close()
  }
})

test('audio payload stores the first returned file', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ ports })
  subject(ports, 'subject-audio')
  try {
    await genvora.migrate()
    const response = await postFal(genvora, 'subject-audio', {
      request_id: 'req-audio',
      status: 'OK',
      payload: {
        audio: [
          { url: 'https://cdn.example/sfx-1.wav', content_type: 'audio/wav' },
          { url: 'https://cdn.example/sfx-2.wav', content_type: 'audio/wav' },
        ],
      },
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true })
    assert.equal(ports.ingest.outputs.length, 1)
    assert.equal(ports.ingest.outputs[0]?.url, 'https://cdn.example/sfx-1.wav')
    assert.equal(ports.submissions.subjects.get('subject-audio')?.status, 'succeeded')
  } finally {
    await genvora.close()
  }
})

test('layerize payload stores the first layer image', async () => {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ ports })
  subject(ports, 'subject-layerize')
  try {
    await genvora.migrate()
    const response = await postFal(genvora, 'subject-layerize', {
      request_id: 'req-layerize',
      status: 'OK',
      payload: {
        layers: [
          { type: 'text', image: null },
          { type: 'image', image: { url: IMAGE_URL, content_type: 'image/png' } },
        ],
        width: 1024,
        height: 1024,
        seed: 1,
      },
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true })
    assert.equal(ports.ingest.outputs.length, 1)
    assert.equal(ports.ingest.outputs[0]?.url, IMAGE_URL)
    assert.equal(ports.submissions.subjects.get('subject-layerize')?.status, 'succeeded')
  } finally {
    await genvora.close()
  }
})

test('handler source has no filevora import and no asset-table SQL', () => {
  const httpDir = path.join(packageRoot, 'src/http')
  const files = readdirSync(httpDir).filter((name) => name.endsWith('.ts'))
  files.push(path.join('..', 'runtime', 'fal-webhook.ts'))
  for (const name of files) {
    const source = readFileSync(path.join(httpDir, name), 'utf8')
    assert.equal(/filevora/i.test(source), false, name)
    assert.equal(/\b(from|into|update|table)\s+assets\b/i.test(source), false, name)
  }
})
