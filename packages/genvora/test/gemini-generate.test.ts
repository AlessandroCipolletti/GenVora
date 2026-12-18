import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createGeminiProvider, type GeminiGenerateClient, type GeminiGenerateRequest } from 'genvora/gemini'
import { createGenVora } from 'genvora/server'
import { createMemoryPorts } from 'genvora/testing'
import { providerChecks } from '../dist/cli/doctor.js'
import { GENVORA_JOB } from '../src/queue/jobs.ts'
import type { GenVoraQueueClient } from '../src/queue/enqueue.ts'

function queue(): GenVoraQueueClient {
  return {
    name: 'genvora',
    async add() {
      return { id: 'job-1' }
    },
    async close() {},
  }
}

function mockClient(options?: { fail?: boolean; empty?: boolean; fileFailed?: boolean }): {
  client: (apiKey: string) => GeminiGenerateClient
  deleted: string[]
  requests: GeminiGenerateRequest[]
  uploads: string[]
  keys: string[]
} {
  const deleted: string[] = []
  const requests: GeminiGenerateRequest[] = []
  const uploads: string[] = []
  const keys: string[] = []
  const client = (apiKey: string): GeminiGenerateClient => {
    keys.push(apiKey)
    return {
      async upload({ mimeType }) {
        uploads.push(mimeType)
        const name = `files/${uploads.length}`
        return { name, uri: `https://files.test/${name}`, mimeType, state: 'PROCESSING' }
      },
      async getFile(name) {
        if (options?.fileFailed) return { name, mimeType: 'video/mp4', state: 'FAILED' }
        return { name, uri: `https://files.test/${name}`, mimeType: 'video/mp4', state: 'ACTIVE' }
      },
      async deleteFile(name) {
        deleted.push(name)
      },
      async generateContent(input) {
        requests.push(input)
        if (options?.fail) {
          const error = new Error(`Gemini generation failed for ${apiKey}`)
          Object.assign(error, { code: 'PROVIDER_FAILED' })
          throw error
        }
        if (options?.empty) return { text: '   ' }
        return { text: 'a red cup' }
      },
    }
  }
  return { client, deleted, requests, uploads, keys }
}

function subject(
  ports: ReturnType<typeof createMemoryPorts>,
  id: string,
  featureId: string,
  input: Record<string, unknown>,
): void {
  ports.submissions.subjects.set(id, {
    featureId,
    status: 'pending',
    input,
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
}

test('gemini-3-1-pro-multimodal text debits 30 and ingests the reply', async () => {
  const ports = createMemoryPorts()
  const mock = mockClient()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      gemini: { apiKey: 'platform-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createGeminiProvider({ client: mock.client })],
      ports,
    },
    {},
  )
  subject(ports, 'subject-text', 'gemini-3-1-pro-multimodal', { prompt: 'describe a red cup', apiKey: 'call-key' })
  try {
    await genvora.migrate()
    const started = await genvora.submissions.process('subject-text', { openQueue: async () => queue() })
    assert.equal(started.outcome, 'enqueued')
    if (started.outcome !== 'enqueued') return
    assert.equal(started.jobName, GENVORA_JOB.geminiGenerate)
    assert.equal(ports.billing.debits[0]?.credits, 30)
    assert.equal(JSON.stringify(ports.submissions.subjects.get('subject-text')).includes('call-key'), false)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.geminiGenerate, data: { subjectId: 'subject-text', apiKey: 'call-key' } })
    assert.equal(ports.ingest.outputs[0]?.text, 'a red cup')
    assert.equal(mock.uploads.length, 0)
    assert.deepEqual(mock.keys, ['call-key'])
    assert.equal(mock.requests[0]?.model, 'gemini-3.1-pro-preview')
    assert.equal(mock.requests[0]?.maxOutputTokens, undefined)
    assert.equal(mock.requests[0]?.thinkingLevel, undefined)
    const sent = mock.requests[0]?.parts[0]
    assert.equal(sent && 'text' in sent ? sent.text.startsWith('describe a red cup') : false, true)
    assert.equal(sent && 'text' in sent ? sent.text.includes('Return only the deliverable') : false, true)
    assert.equal(JSON.stringify(ports.submissions.subjects.get('subject-text')).includes('Return only the deliverable'), false)
    const logs = await genvora.generationLogs.list({ workspaceId: 'acct-1' })
    const log = logs.items.find((item) => item.featureId === 'gemini-3-1-pro-multimodal')
    assert.equal(log?.creditsCost, 30)
    assert.equal(log?.dollarsCost, 0.14)
  } finally {
    await genvora.close()
  }
})

test('a video raises both Gemini quotes and samples at 6 fps', async () => {
  const ports = createMemoryPorts()
  const mock = mockClient()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      gemini: { apiKey: 'gemini-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createGeminiProvider({ client: mock.client })],
      ports,
    },
    {},
  )
  ports.media.items.set('vid-pro', { subjectId: 'subject-pro', bytes: Uint8Array.of(1, 2, 3), contentType: 'video/mp4' })
  ports.media.items.set('vid-argon', { subjectId: 'subject-argon', bytes: Uint8Array.of(4, 5, 6), contentType: 'video/mp4' })
  subject(ports, 'subject-pro', 'gemini-3-1-pro-multimodal', { prompt: 'watch', videoAssetIds: ['vid-pro'] })
  subject(ports, 'subject-argon', 'gemini-4-argon', { prompt: 'watch', videoAssetIds: ['vid-argon'] })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-pro', { openQueue: async () => queue() })
    await genvora.submissions.process('subject-argon', { openQueue: async () => queue() })
    assert.equal(ports.billing.debits[0]?.credits, 50)
    assert.equal(ports.billing.debits[1]?.credits, 35)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.geminiGenerate, data: { subjectId: 'subject-pro' } })
    await genvora.jobs.dispatch({ name: GENVORA_JOB.geminiGenerate, data: { subjectId: 'subject-argon' } })
    const pro = mock.requests[0]
    const argon = mock.requests[1]
    assert.equal(pro?.parts[0] && 'videoFps' in pro.parts[0] ? pro.parts[0].videoFps : undefined, 6)
    assert.equal(pro?.parts[1] && 'text' in pro.parts[1] ? pro.parts[1].text.includes('watch') : false, true)
    assert.equal(argon?.model, 'gemini-4-argon')
    assert.equal(argon?.maxOutputTokens, 65_536)
    assert.equal(argon?.thinkingLevel, 'medium')
    assert.equal(mock.uploads.length, 2)
    assert.deepEqual(mock.deleted, ['files/1', 'files/2'])
    const logs = await genvora.generationLogs.list({ workspaceId: 'acct-1' })
    const proLog = logs.items.find((item) => item.featureId === 'gemini-3-1-pro-multimodal')
    const argonLog = logs.items.find((item) => item.featureId === 'gemini-4-argon')
    assert.equal(proLog?.creditsCost, 50)
    assert.equal(proLog?.dollarsCost, 0.23)
    assert.equal(argonLog?.creditsCost, 35)
    assert.equal(argonLog?.dollarsCost, 0.35)
  } finally {
    await genvora.close()
  }
})

test('gemini-4-argon text debits 20 and enables medium thinking', async () => {
  const ports = createMemoryPorts()
  const mock = mockClient()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      gemini: { apiKey: 'gemini-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createGeminiProvider({ client: mock.client })],
      ports,
    },
    {},
  )
  subject(ports, 'subject-argon', 'gemini-4-argon', { prompt: 'hello' })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-argon', { openQueue: async () => queue() })
    assert.equal(ports.billing.debits[0]?.credits, 20)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.geminiGenerate, data: { subjectId: 'subject-argon' } })
    assert.equal(mock.requests[0]?.maxOutputTokens, 65_536)
    assert.equal(mock.requests[0]?.thinkingLevel, 'medium')
    assert.equal(ports.ingest.outputs[0]?.text, 'a red cup')
  } finally {
    await genvora.close()
  }
})

test('a failed Gemini generation deletes the uploaded file and refunds', async () => {
  const ports = createMemoryPorts()
  const mock = mockClient({ fail: true })
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      gemini: { apiKey: 'gemini-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createGeminiProvider({ client: mock.client })],
      ports,
    },
    {},
  )
  ports.media.items.set('img-1', {
    subjectId: 'subject-fail',
    bytes: Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    contentType: 'image/png',
  })
  subject(ports, 'subject-fail', 'gemini-3-1-pro-multimodal', {
    prompt: 'look',
    referenceImageAssetIds: ['img-1'],
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-fail', { openQueue: async () => queue() })
    await assert.rejects(() => genvora.jobs.dispatch({ name: GENVORA_JOB.geminiGenerate, data: { subjectId: 'subject-fail' } }))
    assert.equal(ports.submissions.subjects.get('subject-fail')?.status, 'failed')
    assert.equal(ports.billing.refunds[0]?.reason, 'PROVIDER_FAILED')
    assert.deepEqual(mock.deleted, ['files/1'])
    assert.equal(mock.uploads[0], 'image/png')
    assert.equal(ports.ingest.outputs.length, 0)
    assert.equal(JSON.stringify(ports.submissions.statuses).includes('gemini-test-key'), false)
    assert.match(JSON.stringify(ports.submissions.statuses), /\[redacted\]/)
  } finally {
    await genvora.close()
  }
})

test('a missing Gemini key refunds and an explicit option wins', async () => {
  const ports = createMemoryPorts()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createGeminiProvider({ client: mockClient().client })],
      ports,
    },
    {},
  )
  subject(ports, 'subject-missing', 'gemini-4-argon', { prompt: 'hello' })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-missing', { openQueue: async () => queue() })
    await genvora.jobs.dispatch({ name: GENVORA_JOB.geminiGenerate, data: { subjectId: 'subject-missing' } })
    assert.equal(ports.submissions.subjects.get('subject-missing')?.status, 'failed')
    assert.equal(ports.billing.refunds[0]?.reason, 'GEMINI_API_KEY_MISSING')
  } finally {
    await genvora.close()
  }

  const chosen = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      gemini: { apiKey: 'explicit-gemini' },
      providers: [createGeminiProvider({ client: mockClient().client })],
      ports: createMemoryPorts(),
    },
    { GEMINI_API_KEY: 'env-gemini' },
  )
  assert.equal(chosen.config.gemini.apiKey, 'explicit-gemini')
  assert.equal(providerChecks(chosen.config, ['fal']).gemini, undefined)
  await chosen.close()
})

test('a file path sets the mime and video keeps the prompt last', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'genvora-gemini-'))
  const ports = createMemoryPorts()
  const mock = mockClient()
  const webm = path.join(directory, 'clip.webm')
  const wav = path.join(directory, 'voice.wav')
  writeFileSync(webm, Buffer.from([1, 2, 3]))
  writeFileSync(wav, Buffer.from([4, 5, 6]))
  ports.media.openRead = async ({ mediaId }) => ({
    kind: 'path',
    path: mediaId === 'voice' ? wav : webm,
  })
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      gemini: { apiKey: 'gemini-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createGeminiProvider({ client: mock.client })],
      ports,
    },
    {},
  )
  subject(ports, 'subject-path', 'gemini-3-1-pro-multimodal', {
    prompt: 'listen',
    videoAssetIds: ['clip'],
    audioAssetIds: ['voice'],
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-path', { openQueue: async () => queue() })
    assert.equal(ports.billing.debits[0]?.credits, 50)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.geminiGenerate, data: { subjectId: 'subject-path' } })
    assert.deepEqual(mock.uploads, ['video/webm', 'audio/wav'])
    const parts = mock.requests[0]?.parts ?? []
    assert.equal(parts[0] && 'videoFps' in parts[0] ? parts[0].videoFps : undefined, 6)
    assert.equal(parts[1] && 'fileUri' in parts[1] ? true : false, true)
    assert.equal(parts[2] && 'text' in parts[2] ? parts[2].text.includes('listen') : false, true)
    assert.deepEqual(mock.deleted, ['files/1', 'files/2'])
  } finally {
    await genvora.close()
    rmSync(directory, { recursive: true, force: true })
  }
})

test('an image stays after the prompt, empty text refunds, and a failed file is deleted', async () => {
  const ports = createMemoryPorts()
  const empty = mockClient({ empty: true })
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      gemini: { apiKey: 'gemini-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createGeminiProvider({ client: empty.client })],
      ports,
    },
    {},
  )
  ports.media.items.set('img-webp', {
    subjectId: 'subject-empty',
    bytes: Uint8Array.of(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50),
    contentType: 'image/webp',
  })
  subject(ports, 'subject-empty', 'gemini-3-1-pro-multimodal', {
    prompt: 'look',
    referenceImageAssetIds: ['img-webp'],
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-empty', { openQueue: async () => queue() })
    await assert.rejects(() => genvora.jobs.dispatch({ name: GENVORA_JOB.geminiGenerate, data: { subjectId: 'subject-empty' } }))
    assert.equal(empty.uploads[0], 'image/webp')
    const parts = empty.requests[0]?.parts ?? []
    assert.equal(parts[0] && 'text' in parts[0] ? parts[0].text.startsWith('look') : false, true)
    assert.equal(parts[1] && 'fileUri' in parts[1] ? true : false, true)
    assert.equal(ports.billing.refunds[0]?.reason, 'PROVIDER_FAILED')
    assert.equal(ports.ingest.outputs.length, 0)
    assert.deepEqual(empty.deleted, ['files/1'])
  } finally {
    await genvora.close()
  }

  const failedPorts = createMemoryPorts()
  const failed = mockClient({ fileFailed: true })
  const failedGen = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      gemini: { apiKey: 'gemini-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createGeminiProvider({ client: failed.client })],
      ports: failedPorts,
    },
    {},
  )
  failedPorts.media.items.set('aud-1', {
    subjectId: 'subject-file',
    bytes: Uint8Array.of(1, 2, 3),
    contentType: 'audio/mpeg',
  })
  subject(failedPorts, 'subject-file', 'gemini-4-argon', { prompt: 'hear', audioAssetIds: ['aud-1'] })
  try {
    await failedGen.migrate()
    await failedGen.submissions.process('subject-file', { openQueue: async () => queue() })
    assert.equal(failedPorts.billing.debits[0]?.credits, 20)
    await assert.rejects(() => failedGen.jobs.dispatch({ name: GENVORA_JOB.geminiGenerate, data: { subjectId: 'subject-file' } }))
    assert.equal(failed.requests.length, 0)
    assert.equal(failed.uploads[0], 'audio/mpeg')
    assert.deepEqual(failed.deleted, ['files/1'])
    assert.equal(failedPorts.billing.refunds[0]?.reason, 'PROVIDER_FAILED')
  } finally {
    await failedGen.close()
  }
})
