import assert from 'node:assert/strict'
import test from 'node:test'
import { createAnthropicProvider } from 'genvora/anthropic'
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

function messagesResponse(text: string): Response {
  return new Response(JSON.stringify({ id: 'msg-test', content: [{ type: 'text', text }] }), { status: 200 })
}

test('claude-fable-5 debits 50, sends low effort, and a call key is not stored', async () => {
  const ports = createMemoryPorts()
  let body = ''
  let apiKey = ''
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      anthropic: { apiKey: 'platform-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createAnthropicProvider({
          fetchImpl: async (_url, init) => {
            body = String(init?.body ?? '')
            apiKey = new Headers(init?.headers).get('x-api-key') ?? ''
            assert.equal(new Headers(init?.headers).get('anthropic-version'), '2023-06-01')
            return messagesResponse('a red cup')
          },
        }),
      ],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-fable', {
    featureId: 'claude-fable-5',
    status: 'pending',
    input: { prompt: 'describe a red cup', apiKey: 'call-key' },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    const started = await genvora.submissions.process('subject-fable', { openQueue: async () => queue() })
    assert.equal(started.outcome, 'enqueued')
    if (started.outcome !== 'enqueued') return
    assert.equal(started.jobName, GENVORA_JOB.anthropicMessages)
    assert.equal(ports.billing.debits[0]?.credits, 50)
    assert.equal(JSON.stringify(ports.submissions.subjects.get('subject-fable')).includes('call-key'), false)
    await genvora.jobs.dispatch({
      name: GENVORA_JOB.anthropicMessages,
      data: { subjectId: 'subject-fable', apiKey: 'call-key' },
    })
    assert.equal(ports.ingest.outputs[0]?.text, 'a red cup')
    assert.equal(apiKey, 'call-key')
    const sent = JSON.parse(body) as {
      model: string
      max_tokens: number
      output_config?: { effort: string }
      thinking?: { type: string }
    }
    assert.equal(sent.model, 'claude-fable-5')
    assert.equal(sent.max_tokens, Math.ceil(100_000 / 3))
    assert.equal(sent.output_config?.effort, 'low')
    assert.equal(sent.thinking, undefined)
  } finally {
    await genvora.close()
  }
})

test('reasoning doubles claude-fable-5 and sends high effort with adaptive thinking', async () => {
  const ports = createMemoryPorts()
  let body = ''
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      anthropic: { apiKey: 'anthropic-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createAnthropicProvider({
          fetchImpl: async (_url, init) => {
            body = String(init?.body ?? '')
            return messagesResponse('reasoned')
          },
        }),
      ],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-reason', {
    featureId: 'claude-fable-5',
    status: 'pending',
    input: { prompt: 'think', reasoning: true },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-reason', { openQueue: async () => queue() })
    assert.equal(ports.billing.debits[0]?.credits, 100)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.anthropicMessages, data: { subjectId: 'subject-reason' } })
    const sent = JSON.parse(body) as { output_config?: { effort: string }; thinking?: { type: string } }
    assert.equal(sent.output_config?.effort, 'high')
    assert.equal(sent.thinking?.type, 'adaptive')
  } finally {
    await genvora.close()
  }
})

test('Haiku 4.5 does not double for reasoning and clamps output tokens', async () => {
  const ports = createMemoryPorts()
  let body = ''
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      anthropic: { apiKey: 'anthropic-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createAnthropicProvider({
          fetchImpl: async (_url, init) => {
            body = String(init?.body ?? '')
            return messagesResponse('short')
          },
        }),
      ],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-haiku', {
    featureId: 'claude-haiku-4-5',
    status: 'pending',
    input: { prompt: 'hello', reasoning: true, maxOutputCharacters: 192_000 },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-haiku', { openQueue: async () => queue() })
    assert.equal(ports.billing.debits[0]?.credits, 10)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.anthropicMessages, data: { subjectId: 'subject-haiku' } })
    const sent = JSON.parse(body) as {
      model: string
      max_tokens: number
      output_config?: unknown
      thinking?: unknown
    }
    assert.equal(sent.model, 'claude-haiku-4-5-20251001')
    assert.equal(sent.max_tokens, 64_000)
    assert.equal(sent.output_config, undefined)
    assert.equal(sent.thinking, undefined)
  } finally {
    await genvora.close()
  }
})

test('a reference image is sniffed and sent as base64 before the prompt', async () => {
  const ports = createMemoryPorts()
  const png = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
  let image: { type?: string; source?: { media_type?: string; data?: string } } | undefined
  let textFollows = false
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      anthropic: { apiKey: 'anthropic-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createAnthropicProvider({
          fetchImpl: async (url, init) => {
            if (String(url).includes('api.anthropic.com')) {
              const sent = JSON.parse(String(init?.body ?? '')) as {
                messages: { content: { type?: string; text?: string; source?: { media_type?: string; data?: string } }[] }[]
              }
              const content = sent.messages[0]?.content ?? []
              image = content[0]
              textFollows = content[1]?.type === 'text'
              return messagesResponse('seen')
            }
            return new Response(png, { headers: { 'content-type': 'application/octet-stream' } })
          },
        }),
      ],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-image', {
    featureId: 'claude-sonnet-5-5',
    status: 'pending',
    input: { prompt: 'what is this', referenceImageAssetIds: ['img-1'] },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-image', { openQueue: async () => queue() })
    await genvora.jobs.dispatch({ name: GENVORA_JOB.anthropicMessages, data: { subjectId: 'subject-image' } })
    assert.equal(image?.type, 'image')
    assert.equal(image?.source?.media_type, 'image/png')
    assert.equal(image?.source?.data, Buffer.from(png).toString('base64'))
    assert.equal(textFollows, true)
    assert.equal(ports.ingest.outputs[0]?.text, 'seen')
  } finally {
    await genvora.close()
  }
})

test('a non-image reference refunds the Anthropic job', async () => {
  const ports = createMemoryPorts()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      anthropic: { apiKey: 'anthropic-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createAnthropicProvider({
          fetchImpl: async (url) => {
            if (String(url).includes('api.anthropic.com')) return messagesResponse('unused')
            return new Response(Uint8Array.of(1, 2, 3, 4), { headers: { 'content-type': 'application/octet-stream' } })
          },
        }),
      ],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-bad-image', {
    featureId: 'claude-sonnet-5-5',
    status: 'pending',
    input: { prompt: 'what is this', referenceImageAssetIds: ['img-1'] },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-bad-image', { openQueue: async () => queue() })
    await assert.rejects(() =>
      genvora.jobs.dispatch({ name: GENVORA_JOB.anthropicMessages, data: { subjectId: 'subject-bad-image' } }),
    )
    assert.equal(ports.submissions.subjects.get('subject-bad-image')?.status, 'failed')
    assert.equal(ports.billing.refunds[0]?.reason, 'PROVIDER_FAILED')
    assert.equal(ports.ingest.outputs.length, 0)
  } finally {
    await genvora.close()
  }
})

test('a missing Anthropic key refunds and an explicit option wins', async () => {
  const ports = createMemoryPorts()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createAnthropicProvider()],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-missing', {
    featureId: 'claude-haiku-5-5',
    status: 'pending',
    input: { prompt: 'hello' },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-missing', { openQueue: async () => queue() })
    await genvora.jobs.dispatch({ name: GENVORA_JOB.anthropicMessages, data: { subjectId: 'subject-missing' } })
    assert.equal(ports.submissions.subjects.get('subject-missing')?.status, 'failed')
    assert.equal(ports.billing.refunds[0]?.reason, 'ANTHROPIC_API_KEY_MISSING')
  } finally {
    await genvora.close()
  }

  const chosen = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      anthropic: { apiKey: 'explicit-anthropic' },
      providers: [createAnthropicProvider()],
      ports: createMemoryPorts(),
    },
    { ANTHROPIC_API_KEY: 'env-anthropic' },
  )
  assert.equal(chosen.config.anthropic.apiKey, 'explicit-anthropic')
  const checks = providerChecks(chosen.config, ['fal'])
  assert.equal(checks.anthropic, undefined)
  await chosen.close()
})
