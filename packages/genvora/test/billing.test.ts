import assert from 'node:assert/strict'
import test from 'node:test'
import { createGenVoraHandler } from 'genvora/http'
import { falProvider } from 'genvora/fal'
import { INSUFFICIENT_CREDITS, createGenVora } from 'genvora/server'
import { createMemoryPorts, createTestGenVora } from 'genvora/testing'
import type { BillingDebitInput, BillingPort } from 'genvora/types'
import { GENVORA_JOB } from '../src/queue/jobs.ts'
import type { GenVoraQueueClient } from '../src/queue/enqueue.ts'

const PROMPT = 'crimson-table-scene-8841'
const VIDEO_ID = '11111111-1111-4111-8111-111111111111'
const TOKEN = 'test-webhook-secret'

function countingBilling(snapshotAmount?: number): BillingPort & { debits: BillingDebitInput[]; refunds: number } {
  const debits: BillingDebitInput[] = []
  let refunds = 0
  const port: BillingPort & { debits: BillingDebitInput[]; refunds: number } = {
    debits,
    get refunds() {
      return refunds
    },
    async tryDebitWithAutoTopUp(input) {
      debits.push(input)
      return {
        debited: true,
        snapshot: { amount: snapshotAmount ?? input.credits, marker: 'ledger-1' },
      }
    },
    async refund() {
      refunds += 1
    },
  }
  return port
}

test('success debits once and the log uses that amount', async () => {
  const ports = createMemoryPorts()
  const billing = countingBilling()
  const genvora = createTestGenVora({
    ports: {
      media: ports.media,
      submissions: ports.submissions,
      billing,
      ingest: ports.ingest,
    },
    storage: { databaseUrl: 'sqlite::memory:' },
  })
  ports.submissions.subjects.set('subject-ok', {
    featureId: 'nano-banana-pro',
    status: 'pending',
    input: { prompt: PROMPT, aspectRatio: '1:1', resolution: '1K' },
    accountId: 'ws-1',
    userId: 'user-1',
    workspaceId: 'ws-1',
  })
  try {
    await genvora.migrate()
    const first = await genvora.submissions.process('subject-ok')
    assert.equal(first.outcome, 'accepted')
    if (first.outcome !== 'accepted') return
    assert.equal(billing.debits.length, 1)
    assert.equal(billing.debits[0]?.credits, 10)
    assert.equal(billing.debits[0]?.idempotencyKey, 'genvora:debit:subject-ok')
    assert.equal(billing.debits[0]?.accountId, 'ws-1')
    assert.equal(first.providerRequest.debitIdempotencyKey, 'genvora:debit:subject-ok')
    assert.equal(first.providerRequest.metadata?.credits, 10)
    const snapshot = first.providerRequest.metadata?.snapshot as { marker?: string } | null
    assert.equal(snapshot?.marker, 'ledger-1')

    const current = ports.submissions.subjects.get('subject-ok')
    assert.ok(current)
    ports.submissions.subjects.set('subject-ok', {
      ...current,
      input: { prompt: PROMPT, aspectRatio: '1:1', resolution: '4K' },
    })
    const handler = createGenVoraHandler({ genvora })
    const response = await handler(
      new Request(
        `http://127.0.0.1/genvora/webhook/fal/subject-ok?token=${TOKEN}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            request_id: first.requestId,
            status: 'OK',
            payload: { images: [{ url: 'https://cdn.example/out.png' }] },
          }),
        },
      ),
    )
    assert.equal(response.status, 200)
    const logs = await genvora.generationLogs.list({ workspaceId: 'ws-1' })
    assert.equal(logs.items.length, 1)
    assert.equal(logs.items[0]?.creditsCost, 10)

    const again = await genvora.submissions.process('subject-ok')
    assert.equal(again.outcome, 'skipped')
    assert.equal(billing.debits.length, 1)
    assert.equal(billing.refunds, 0)
  } finally {
    await genvora.close()
  }
})

test('provider error refunds once and writes no success log', async () => {
  const ports = createMemoryPorts()
  const billing = countingBilling()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      fal: { mockMode: false },
      webhooks: { baseUrl: 'https://genvora.test/genvora', secret: TOKEN },
      providers: [falProvider],
      ports: {
        media: ports.media,
        submissions: ports.submissions,
        billing,
        ingest: ports.ingest,
      },
    },
    {},
  )
  ports.submissions.subjects.set('subject-fail', {
    featureId: 'nano-banana-pro',
    status: 'pending',
    input: { prompt: PROMPT, resolution: '1K' },
    accountId: 'ws-9',
    userId: 'user-1',
    workspaceId: 'ws-9',
  })
  try {
    await genvora.migrate()
    const failed = await genvora.submissions.process('subject-fail')
    assert.equal(failed.outcome, 'failed')
    if (failed.outcome !== 'failed') return
    assert.equal(failed.code, 'FAL_KEY_MISSING')
    assert.equal(billing.debits.length, 1)
    assert.equal(billing.refunds, 1)
    assert.equal(ports.submissions.requestIds.length, 0)
    const logs = await genvora.generationLogs.list({ workspaceId: 'ws-9' })
    assert.equal(logs.items.length, 0)

    const current = ports.submissions.subjects.get('subject-fail')
    assert.ok(current)
    ports.submissions.subjects.set('subject-fail', { ...current, status: 'pending' })
    const replay = await genvora.submissions.process('subject-fail')
    assert.equal(replay.outcome, 'failed')
    assert.equal(billing.debits.length, 1)
    assert.equal(billing.refunds, 1)
    await genvora.refundLaunchDebit('subject-fail', 'ws-9', 'PROVIDER_FAILED')
    assert.equal(billing.refunds, 1)
  } finally {
    await genvora.close()
  }
})

test('ingest failure refunds the stored debit once and writes no success log', async () => {
  const ports = createMemoryPorts()
  ports.ingest.onProviderOutput = async () => {
    throw new Error('ingest failed')
  }
  const genvora = createTestGenVora({
    ports,
    storage: { databaseUrl: 'sqlite::memory:' },
  })
  ports.submissions.subjects.set('subject-ingest', {
    featureId: 'nano-banana-pro',
    status: 'pending',
    input: { prompt: PROMPT, aspectRatio: '1:1', resolution: '1K' },
    accountId: 'ws-1',
    userId: 'user-1',
    workspaceId: 'ws-1',
  })
  try {
    await genvora.migrate()
    const first = await genvora.submissions.process('subject-ingest')
    assert.equal(first.outcome, 'accepted')
    if (first.outcome !== 'accepted') return
    const credits = ports.billing.debits[0]?.credits
    assert.equal(Number.isInteger(credits), true)
    assert.ok(credits && credits > 0)
    const handler = createGenVoraHandler({ genvora })
    const body = JSON.stringify({
      request_id: first.requestId,
      status: 'OK',
      payload: { images: [{ url: 'https://cdn.example/out.png' }] },
    })
    const request = () =>
      handler(
        new Request(`http://127.0.0.1/genvora/webhook/fal/subject-ingest?token=${TOKEN}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body,
        }),
      )
    const response = await request()
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: false, error: 'INGEST_FAILED' })
    assert.equal(ports.billing.refunds.length, 1)
    assert.equal(ports.billing.refunds[0]?.credits, credits)
    assert.equal(ports.billing.refunds[0]?.idempotencyKey, 'genvora:debit:subject-ingest')
    assert.equal(ports.billing.refunds[0]?.reason, 'INGEST_FAILED')
    assert.equal(ports.submissions.subjects.get('subject-ingest')?.status, 'failed')
    const logs = await genvora.generationLogs.list({ workspaceId: 'ws-1' })
    assert.equal(logs.items.length, 0)

    const again = await request()
    assert.equal(again.status, 200)
    assert.equal(ports.billing.refunds.length, 1)
    assert.equal(ports.billing.debits.length, 1)
    const logsAgain = await genvora.generationLogs.list({ workspaceId: 'ws-1' })
    assert.equal(logsAgain.items.length, 0)
  } finally {
    await genvora.close()
  }
})

test('missing provider key refunds the stored debit once and writes no success log', async () => {
  const ports = createMemoryPorts()
  const queue: GenVoraQueueClient & { added: string[] } = {
    name: 'genvora',
    added: [],
    async add(name) {
      queue.added.push(name)
      return { id: 'job-1' }
    },
    async close() {},
  }
  const genvora = createTestGenVora({
    ports,
    storage: { databaseUrl: 'sqlite::memory:' },
    elevenLabs: { apiKey: '' },
  })
  ports.submissions.subjects.set('subject-tts', {
    featureId: 'text-to-speech',
    status: 'pending',
    input: {
      voiceId: '22222222-2222-4222-8222-222222222222',
      inlineSourceText: 'Hello',
      emotionsEnabled: false,
      speed: 1,
    },
    accountId: 'ws-tts',
    userId: 'user-1',
    workspaceId: 'ws-tts',
  })
  try {
    await genvora.migrate()
    const started = await genvora.submissions.process('subject-tts', { openQueue: async () => queue })
    assert.equal(started.outcome, 'enqueued')
    assert.equal(ports.billing.debits.length, 1)
    const credits = ports.billing.debits[0]?.credits
    assert.equal(Number.isInteger(credits), true)
    assert.ok(credits && credits > 0)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'subject-tts' } })
    assert.equal(ports.submissions.subjects.get('subject-tts')?.status, 'failed')
    assert.equal(ports.billing.refunds.length, 1)
    assert.equal(ports.billing.refunds[0]?.credits, credits)
    assert.equal(ports.billing.refunds[0]?.idempotencyKey, 'genvora:debit:subject-tts')
    assert.equal(ports.billing.refunds[0]?.reason, 'ELEVENLABS_API_KEY_MISSING')
    const logs = await genvora.generationLogs.list({ workspaceId: 'ws-tts' })
    assert.equal(logs.items.length, 0)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'subject-tts' } })
    await genvora.refundLaunchDebit('subject-tts', 'ws-tts', 'ELEVENLABS_API_KEY_MISSING')
    assert.equal(ports.billing.refunds.length, 1)
    assert.equal(ports.billing.debits.length, 1)
  } finally {
    await genvora.close()
  }
})

test('zero-cost path does not call debit', async () => {
  const ports = createMemoryPorts()
  let called = 0
  ports.billing.tryDebitWithAutoTopUp = () => {
    called += 1
    throw new Error('debit should not run')
  }
  const queue: GenVoraQueueClient & { added: string[] } = {
    name: 'genvora',
    added: [],
    async add(name) {
      queue.added.push(name)
      return { id: 'job-1' }
    },
    async close() {},
  }
  const genvora = createTestGenVora({ ports })
  ports.submissions.subjects.set('subject-free', {
    featureId: 'remove-video-background',
    status: 'pending',
    input: { videoAssetId: VIDEO_ID },
    accountId: 'ws-1',
    userId: 'user-1',
  })
  try {
    const result = await genvora.submissions.process('subject-free', { openQueue: async () => queue })
    assert.equal(result.outcome, 'enqueued')
    if (result.outcome !== 'enqueued') return
    assert.equal(result.jobName, GENVORA_JOB.prepFitVideo)
    assert.equal(called, 0)
    assert.equal(ports.submissions.subjects.get('subject-free')?.status, 'preparing')
  } finally {
    await genvora.close()
  }
})

test('insufficient credits marks failed and does not enqueue', async () => {
  const ports = createMemoryPorts()
  let enqueued = 0
  ports.billing.tryDebitWithAutoTopUp = async () => ({
    debited: false,
    insufficient: { code: INSUFFICIENT_CREDITS, pending: false },
  })
  const queue: GenVoraQueueClient = {
    name: 'genvora',
    async add() {
      enqueued += 1
      return { id: 'job-1' }
    },
    async close() {},
  }
  const genvora = createTestGenVora({ ports, storage: { databaseUrl: 'sqlite::memory:' } })
  ports.submissions.subjects.set('subject-none', {
    featureId: 'nano-banana-pro',
    status: 'pending',
    input: { prompt: PROMPT, resolution: '1K' },
    accountId: 'ws-1',
    userId: 'user-1',
    workspaceId: 'ws-1',
  })
  try {
    await genvora.migrate()
    const result = await genvora.submissions.process('subject-none', { openQueue: async () => queue })
    assert.equal(result.outcome, 'failed')
    if (result.outcome !== 'failed') return
    assert.equal(result.code, INSUFFICIENT_CREDITS)
    assert.equal(ports.submissions.subjects.get('subject-none')?.status, 'failed')
    assert.equal(enqueued, 0)
    assert.equal(ports.submissions.requestIds.length, 0)
    assert.equal(genvora.fal.lastMockSubmission(), null)
    const logs = await genvora.generationLogs.list({ workspaceId: 'ws-1' })
    assert.equal(logs.items.length, 0)
  } finally {
    await genvora.close()
  }
})

test('recoverable insufficient credits stays pending and does not enqueue', async () => {
  const ports = createMemoryPorts()
  ports.billing.tryDebitWithAutoTopUp = async () => ({
    debited: false,
    insufficient: { code: INSUFFICIENT_CREDITS, pending: true },
  })
  const genvora = createTestGenVora({ ports, storage: { databaseUrl: 'sqlite::memory:' } })
  ports.submissions.subjects.set('subject-short', {
    featureId: 'nano-banana-pro',
    status: 'pending',
    input: { prompt: PROMPT, resolution: '1K' },
    accountId: 'ws-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const result = await genvora.submissions.process('subject-short')
    assert.equal(result.outcome, 'failed')
    if (result.outcome !== 'failed') return
    assert.equal(result.code, INSUFFICIENT_CREDITS)
    assert.equal(ports.submissions.subjects.get('subject-short')?.status, 'pending')
    assert.equal(ports.submissions.requestIds.length, 0)
    assert.equal(genvora.fal.lastMockSubmission(), null)
  } finally {
    await genvora.close()
  }
})
