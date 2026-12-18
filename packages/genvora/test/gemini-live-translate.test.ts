import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createGeminiProvider,
  type GeminiLiveTranslateClient,
  type GeminiLiveTranslateRequest,
} from 'genvora/gemini'
import { createGenVora } from 'genvora/server'
import { createMemoryPorts } from 'genvora/testing'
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

function mockLive(options?: { fail?: boolean }): {
  client: (apiKey: string) => GeminiLiveTranslateClient
  requests: GeminiLiveTranslateRequest[]
  keys: string[]
} {
  const requests: GeminiLiveTranslateRequest[] = []
  const keys: string[] = []
  const client = (apiKey: string): GeminiLiveTranslateClient => {
    keys.push(apiKey)
    return {
      async translate(input) {
        requests.push(input)
        if (options?.fail) {
          const error = new Error(`Gemini Live translation failed for ${apiKey}`)
          Object.assign(error, { code: 'PROVIDER_FAILED' })
          throw error
        }
        return { wav: Uint8Array.of(0x52, 0x49, 0x46, 0x46) }
      },
    }
  }
  return { client, requests, keys }
}

function subject(
  ports: ReturnType<typeof createMemoryPorts>,
  id: string,
  input: Record<string, unknown>,
): void {
  ports.submissions.subjects.set(id, {
    featureId: 'translate-audio',
    status: 'pending',
    input,
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
}

test('translate-audio debits the probed minute quote and ingests wav', async () => {
  const ports = createMemoryPorts()
  const live = mockLive()
  ports.media.probe = async () => ({ durationSeconds: 61 })
  ports.media.items.set('clip', { subjectId: 'subject-live', bytes: Uint8Array.of(1, 2, 3), contentType: 'audio/mpeg' })
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      gemini: { apiKey: 'platform-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createGeminiProvider({ live: live.client })],
      ports,
    },
    {},
  )
  subject(ports, 'subject-live', { audioAssetId: 'clip', targetLanguage: 'French', echoTargetLanguage: false, apiKey: 'call-key' })
  try {
    await genvora.migrate()
    const started = await genvora.submissions.process('subject-live', { openQueue: async () => queue() })
    assert.equal(started.outcome, 'enqueued')
    if (started.outcome !== 'enqueued') return
    assert.equal(started.jobName, GENVORA_JOB.geminiLiveTranslate)
    assert.equal(ports.billing.debits[0]?.credits, 24)
    assert.equal(JSON.stringify(ports.submissions.subjects.get('subject-live')).includes('call-key'), false)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.geminiLiveTranslate, data: { subjectId: 'subject-live', apiKey: 'call-key' } })
    assert.deepEqual(live.keys, ['call-key'])
    assert.equal(live.requests[0]?.model, 'gemini-3.5-live-translate-preview')
    assert.equal(live.requests[0]?.targetLanguageCode, 'fr')
    assert.equal(live.requests[0]?.echoTargetLanguage, false)
    assert.equal(live.requests[0]?.sourceDurationSeconds, 61)
    assert.deepEqual(live.requests[0]?.sourceBytes, Uint8Array.of(1, 2, 3))
    assert.equal(ports.ingest.outputs[0]?.contentType, 'audio/wav')
    assert.equal(ports.ingest.outputs[0]?.bytes?.byteLength, 4)
    const logs = await genvora.generationLogs.list({ workspaceId: 'acct-1' })
    const log = logs.items.find((item) => item.featureId === 'translate-audio')
    assert.equal(log?.creditsCost, 24)
    assert.equal(log?.dollarsCost, 0.04)
  } finally {
    await genvora.close()
  }
})

test('translate-audio rejects audio over 300 seconds before debit', async () => {
  const ports = createMemoryPorts()
  const live = mockLive()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      gemini: { apiKey: 'gemini-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createGeminiProvider({ live: live.client })],
      ports,
    },
    {},
  )
  subject(ports, 'subject-long', { audioAssetId: 'clip', audioDurationSeconds: 301 })
  try {
    await genvora.migrate()
    const started = await genvora.submissions.process('subject-long', { openQueue: async () => queue() })
    assert.equal(started.outcome, 'failed')
    if (started.outcome === 'failed') assert.equal(started.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 0)
    assert.equal(live.requests.length, 0)
  } finally {
    await genvora.close()
  }
})

test('a probed translate-audio clip over 300 seconds is not debited', async () => {
  const ports = createMemoryPorts()
  const live = mockLive()
  ports.media.probe = async () => ({ durationSeconds: 301 })
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      gemini: { apiKey: 'gemini-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createGeminiProvider({ live: live.client })],
      ports,
    },
    {},
  )
  subject(ports, 'subject-probed', { audioAssetId: 'clip' })
  try {
    await genvora.migrate()
    const started = await genvora.submissions.process('subject-probed', { openQueue: async () => queue() })
    assert.equal(started.outcome, 'failed')
    if (started.outcome === 'failed') assert.equal(started.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 0)
    assert.equal(live.requests.length, 0)
  } finally {
    await genvora.close()
  }
})

test('translate-audio defaults to English and redacts a session error', async () => {
  const ports = createMemoryPorts()
  const live = mockLive({ fail: true })
  ports.media.probe = async () => ({ durationSeconds: 10 })
  ports.media.items.set('clip', { subjectId: 'subject-default', bytes: Uint8Array.of(9), contentType: 'audio/mpeg' })
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      gemini: { apiKey: 'gemini-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createGeminiProvider({ live: live.client })],
      ports,
    },
    {},
  )
  subject(ports, 'subject-default', { audioAssetId: 'clip' })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-default', { openQueue: async () => queue() })
    assert.equal(ports.billing.debits[0]?.credits, 12)
    await assert.rejects(() =>
      genvora.jobs.dispatch({ name: GENVORA_JOB.geminiLiveTranslate, data: { subjectId: 'subject-default' } }),
    )
    assert.equal(live.requests[0]?.targetLanguageCode, 'en')
    assert.equal(live.requests[0]?.echoTargetLanguage, true)
    assert.equal(ports.billing.refunds[0]?.reason, 'PROVIDER_FAILED')
    assert.equal(ports.ingest.outputs.length, 0)
    assert.equal(JSON.stringify(ports.submissions.statuses).includes('gemini-test-key'), false)
    assert.match(JSON.stringify(ports.submissions.statuses), /\[redacted\]/)
  } finally {
    await genvora.close()
  }
})

test('a missing Gemini key refunds translate-audio', async () => {
  const ports = createMemoryPorts()
  const live = mockLive()
  ports.media.probe = async () => ({ durationSeconds: 30 })
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createGeminiProvider({ live: live.client })],
      ports,
    },
    {},
  )
  subject(ports, 'subject-missing', { audioAssetId: 'clip' })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-missing', { openQueue: async () => queue() })
    assert.equal(ports.billing.debits[0]?.credits, 12)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.geminiLiveTranslate, data: { subjectId: 'subject-missing' } })
    assert.equal(ports.submissions.subjects.get('subject-missing')?.status, 'failed')
    assert.equal(ports.billing.refunds[0]?.reason, 'GEMINI_API_KEY_MISSING')
    assert.equal(live.requests.length, 0)
  } finally {
    await genvora.close()
  }
})
