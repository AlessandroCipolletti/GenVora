import assert from 'node:assert/strict'
import test from 'node:test'
import { createOpenAiProvider } from 'genvora/openai'
import { falProvider } from 'genvora/fal'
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

function chatResponse(text: string): Response {
  return new Response(JSON.stringify({ id: 'chatcmpl-test', choices: [{ message: { content: text } }] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

test('gpt-5-4-mini debits the catalog quote and returns mocked chat text', async () => {
  const ports = createMemoryPorts()
  let body = ''
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      openai: { apiKey: 'openai-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createOpenAiProvider({
          fetchImpl: async (_url, init) => {
            body = String(init?.body ?? '')
            const headers = new Headers(init?.headers)
            assert.equal(headers.get('authorization'), 'Bearer openai-test-key')
            return chatResponse('a red cup')
          },
        }),
      ],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-chat', {
    featureId: 'gpt-5-4-mini',
    status: 'pending',
    input: { prompt: 'describe a red cup', reasoning: false },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    const started = await genvora.submissions.process('subject-chat', { openQueue: async () => queue() })
    assert.equal(started.outcome, 'enqueued')
    if (started.outcome !== 'enqueued') return
    assert.equal(started.jobName, GENVORA_JOB.openaiChat)
    assert.equal(ports.billing.debits[0]?.credits, 10)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.openaiChat, data: { subjectId: 'subject-chat' } })
    assert.equal(ports.submissions.subjects.get('subject-chat')?.status, 'succeeded')
    assert.equal(ports.ingest.outputs[0]?.text, 'a red cup')
    const sent = JSON.parse(body) as {
      reasoning_effort?: string
      messages: { role: string; content: string | { type: string; text?: string }[] }[]
    }
    assert.equal(sent.reasoning_effort, undefined)
    assert.equal(sent.messages[0]?.role, 'system')
    assert.match(String(sent.messages[0]?.content), /Return only the deliverable/)
    assert.equal(JSON.stringify(ports.submissions.subjects.get('subject-chat')).includes('openai-test-key'), false)
  } finally {
    await genvora.close()
  }
})

test('reasoning doubles the gpt-5-4-mini quote and sets reasoning_effort', async () => {
  const ports = createMemoryPorts()
  let body = ''
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      openai: { apiKey: 'openai-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createOpenAiProvider({
          fetchImpl: async (_url, init) => {
            body = String(init?.body ?? '')
            return chatResponse('reasoned')
          },
        }),
      ],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-reason', {
    featureId: 'gpt-5-4-mini',
    status: 'pending',
    input: { prompt: 'explain the cup', reasoning: true },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    const started = await genvora.submissions.process('subject-reason', { openQueue: async () => queue() })
    assert.equal(started.outcome, 'enqueued')
    assert.equal(ports.billing.debits[0]?.credits, 20)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.openaiChat, data: { subjectId: 'subject-reason' } })
    assert.equal(JSON.parse(body).reasoning_effort, 'medium')
    assert.equal(ports.ingest.outputs[0]?.text, 'reasoned')
  } finally {
    await genvora.close()
  }
})

test('a missing OpenAI key refunds and an unregistered feature does not debit', async () => {
  const ports = createMemoryPorts()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createOpenAiProvider()],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-missing', {
    featureId: 'gpt-5-4-mini',
    status: 'pending',
    input: { prompt: 'hello', reasoning: false },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  ports.submissions.subjects.set('subject-fal', {
    featureId: 'nano-banana-pro',
    status: 'pending',
    input: { prompt: 'a red cup' },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const missing = await genvora.submissions.process('subject-missing', { openQueue: async () => queue() })
    assert.equal(missing.outcome, 'enqueued')
    await genvora.jobs.dispatch({ name: GENVORA_JOB.openaiChat, data: { subjectId: 'subject-missing' } })
    assert.equal(ports.submissions.subjects.get('subject-missing')?.status, 'failed')
    assert.equal(ports.billing.refunds[0]?.reason, 'OPENAI_API_KEY_MISSING')

    const unknown = await genvora.submissions.process('subject-fal', { openQueue: async () => queue() })
    assert.equal(unknown.outcome, 'failed')
    if (unknown.outcome !== 'failed') return
    assert.equal(unknown.code, 'UNKNOWN_FEATURE')
    assert.equal(ports.billing.debits.length, 1)
  } finally {
    await genvora.close()
  }
})

test('an explicit OpenAI key wins and doctor reports only registered providers', async () => {
  const chosen = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      openai: { apiKey: 'explicit-openai' },
      providers: [falProvider],
      ports: createMemoryPorts(),
    },
    { OPENAI_API_KEY: 'env-openai', FAL_KEY: '' },
  )
  assert.equal(chosen.config.openai.apiKey, 'explicit-openai')
  assert.equal(chosen.registry.getFeature('gpt-5-4-mini'), undefined)
  assert.equal(chosen.registry.getFeature('nano-banana-pro')?.featureId, 'nano-banana-pro')
  const checks = providerChecks(chosen.config, ['fal'])
  assert.equal(checks.openai, undefined)
  assert.equal(checks.elevenLabs, undefined)
  assert.equal(checks.fal?.keyConfigured, false)
  await chosen.close()
})

test('a per-call OpenAI key overrides the platform key and is not stored', async () => {
  const ports = createMemoryPorts()
  let authorization = ''
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      openai: { apiKey: 'platform-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createOpenAiProvider({
          fetchImpl: async (_url, init) => {
            authorization = new Headers(init?.headers).get('authorization') ?? ''
            const body = JSON.parse(String(init?.body ?? '{}')) as {
              messages: { content: { type: string; image_url?: { url: string } }[] }[]
            }
            assert.equal(body.messages[1]?.content[1]?.image_url?.url, 'https://genvora.test/media/subject-call/img-1?purpose=download')
            return chatResponse('with image')
          },
        }),
      ],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-call', {
    featureId: 'gpt-5-4-mini',
    status: 'pending',
    input: { prompt: 'what is this', reasoning: false, apiKey: 'call-key', referenceImageAssetIds: ['img-1'] },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-call', { openQueue: async () => queue() })
    const stored = JSON.stringify(ports.submissions.subjects.get('subject-call'))
    assert.equal(stored.includes('call-key'), false)
    assert.equal(stored.includes('platform-key'), false)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.openaiChat, data: { subjectId: 'subject-call', apiKey: 'call-key' } })
    assert.equal(authorization, 'Bearer call-key')
    assert.equal(ports.ingest.outputs[0]?.text, 'with image')
  } finally {
    await genvora.close()
  }
})

test('eleven reference images and an unknown reasoning effort do not debit', async () => {
  const ports = createMemoryPorts()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      openai: { apiKey: 'openai-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createOpenAiProvider()],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-images', {
    featureId: 'gpt-5-4-mini',
    status: 'pending',
    input: { prompt: 'hello', referenceImageAssetIds: Array.from({ length: 11 }, (_, index) => `img-${index}`) },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  ports.submissions.subjects.set('subject-effort', {
    featureId: 'gpt-5-4-mini',
    status: 'pending',
    input: { prompt: 'hello', reasoningEffort: 'banana' },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    const images = await genvora.submissions.process('subject-images', { openQueue: async () => queue() })
    const effort = await genvora.submissions.process('subject-effort', { openQueue: async () => queue() })
    assert.equal(images.outcome, 'failed')
    assert.equal(effort.outcome, 'failed')
    if (images.outcome !== 'failed' || effort.outcome !== 'failed') return
    assert.equal(images.code, 'INPUT_INVALID')
    assert.equal(effort.code, 'INPUT_INVALID')
    assert.equal(ports.billing.debits.length, 0)
  } finally {
    await genvora.close()
  }
})

test('an OpenAI HTTP failure refunds and does not echo the key', async () => {
  const ports = createMemoryPorts()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      openai: { apiKey: 'openai-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createOpenAiProvider({
          fetchImpl: async () => new Response('openai-test-key', { status: 500 }),
        }),
      ],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-http', {
    featureId: 'gpt-5-4-mini',
    status: 'pending',
    input: { prompt: 'hello', reasoning: false },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-http', { openQueue: async () => queue() })
    await assert.rejects(() => genvora.jobs.dispatch({ name: GENVORA_JOB.openaiChat, data: { subjectId: 'subject-http' } }))
    const subject = ports.submissions.subjects.get('subject-http')
    assert.equal(subject?.status, 'failed')
    assert.equal(ports.billing.refunds[0]?.reason, 'PROVIDER_FAILED')
    assert.equal(JSON.stringify(subject).includes('openai-test-key'), false)
  } finally {
    await genvora.close()
  }
})

test('gpt-6-astra debits the flagship quote and sends low effort when reasoning is off', async () => {
  const ports = createMemoryPorts()
  let body = ''
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      openai: { apiKey: 'openai-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createOpenAiProvider({
          fetchImpl: async (_url, init) => {
            body = String(init?.body ?? '')
            return chatResponse('astra')
          },
        }),
      ],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-astra', {
    featureId: 'gpt-6-astra',
    status: 'pending',
    input: { prompt: 'hello', reasoning: false },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    const started = await genvora.submissions.process('subject-astra', { openQueue: async () => queue() })
    assert.equal(started.outcome, 'enqueued')
    assert.equal(ports.billing.debits[0]?.credits, 50)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.openaiChat, data: { subjectId: 'subject-astra' } })
    const sent = JSON.parse(body) as { model: string; reasoning_effort?: string }
    assert.equal(sent.model, 'gpt-6-astra')
    assert.equal(sent.reasoning_effort, 'low')
  } finally {
    await genvora.close()
  }
})

test('text-summary debits 10 and stores token USD on the log only', async () => {
  const ports = createMemoryPorts()
  let body = ''
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      openai: { apiKey: 'openai-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createOpenAiProvider({
          fetchImpl: async (_url, init) => {
            body = String(init?.body ?? '')
            return new Response(
              JSON.stringify({
                id: 'chatcmpl-sum',
                choices: [{ message: { content: 'short' } }],
                usage: { prompt_tokens: 40_000, completion_tokens: 0 },
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            )
          },
        }),
      ],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-sum', {
    featureId: 'text-summary',
    status: 'pending',
    input: { inlineSourceText: 'a long source that should be summarized', compressionPercentage: 50 },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    const started = await genvora.submissions.process('subject-sum', { openQueue: async () => queue() })
    assert.equal(started.outcome, 'enqueued')
    if (started.outcome !== 'enqueued') return
    assert.equal(started.jobName, GENVORA_JOB.openaiChat)
    assert.equal(ports.billing.debits[0]?.credits, 10)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.openaiChat, data: { subjectId: 'subject-sum' } })
    const sent = JSON.parse(body) as { model: string; messages: { content: string }[] }
    assert.equal(sent.model, 'gpt-5.4-mini')
    assert.match(sent.messages[1]?.content ?? '', /TEXT TO SUMMARIZE START/)
    assert.equal(ports.ingest.outputs[0]?.text, 'short')
    const logs = await genvora.generationLogs.list({ workspaceId: 'acct-1' })
    assert.equal(logs.items[0]?.creditsCost, 10)
    assert.equal(logs.items[0]?.dollarsCost, 0.01)
    assert.equal(ports.billing.debits.length, 1)
  } finally {
    await genvora.close()
  }
})

test('text-translate sends the target language and debits 10', async () => {
  const ports = createMemoryPorts()
  let body = ''
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      openai: { apiKey: 'openai-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createOpenAiProvider({
          fetchImpl: async (_url, init) => {
            body = String(init?.body ?? '')
            return chatResponse('ciao')
          },
        }),
      ],
      ports,
    },
    {},
  )
  ports.media.items.set('doc-1', {
    subjectId: 'subject-tr',
    bytes: new TextEncoder().encode('hello'),
    contentType: 'text/plain',
  })
  ports.submissions.subjects.set('subject-tr', {
    featureId: 'text-translate',
    status: 'pending',
    input: { textAssetId: 'doc-1', targetLanguage: 'Italian' },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-tr', { openQueue: async () => queue() })
    assert.equal(ports.billing.debits[0]?.credits, 10)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.openaiChat, data: { subjectId: 'subject-tr' } })
    const sent = JSON.parse(body) as { messages: { content: string }[] }
    assert.match(sent.messages[1]?.content ?? '', /Target language: Italian/)
    assert.match(sent.messages[1]?.content ?? '', /hello/)
    assert.equal(ports.ingest.outputs[0]?.text, 'ciao')
  } finally {
    await genvora.close()
  }
})

test('transcribe-captions debits 15 and ingests caption JSON', async () => {
  const ports = createMemoryPorts()
  let model = ''
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      openai: { apiKey: 'openai-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createOpenAiProvider({
          fetchImpl: async (url, init) => {
            if (String(url).includes('/audio/transcriptions')) {
              model = String((init?.body as FormData).get('model') ?? '')
              return new Response(
                JSON.stringify({
                  segments: [{ start: 0, end: 1.2, text: 'hello there', words: [{ word: 'hello', start: 0, end: 0.4 }] }],
                }),
                { status: 200, headers: { 'content-type': 'application/json' } },
              )
            }
            return new Response(new Uint8Array([1, 2, 3]))
          },
        }),
      ],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-cap', {
    featureId: 'transcribe-captions',
    status: 'pending',
    input: { videoAssetId: 'vid-1', videoInputFingerprint: 'finger' },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    const started = await genvora.submissions.process('subject-cap', { openQueue: async () => queue() })
    assert.equal(started.outcome, 'enqueued')
    if (started.outcome !== 'enqueued') return
    assert.equal(started.jobName, GENVORA_JOB.openaiTranscribe)
    assert.equal(ports.billing.debits[0]?.credits, 15)
    await genvora.jobs.dispatch({ name: GENVORA_JOB.openaiTranscribe, data: { subjectId: 'subject-cap' } })
    assert.equal(model, 'whisper-1')
    const caption = JSON.parse(ports.ingest.outputs[0]?.text ?? '{}') as { segments: { text: string }[] }
    assert.equal(caption.segments[0]?.text, 'hello there')
  } finally {
    await genvora.close()
  }
})

test('OPENAI_TRANSCRIPTION_MODEL overrides the whisper default', async () => {
  const ports = createMemoryPorts()
  let model = ''
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      openai: { apiKey: 'openai-test-key' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createOpenAiProvider({
          fetchImpl: async (url, init) => {
            if (String(url).includes('/audio/transcriptions')) {
              model = String((init?.body as FormData).get('model') ?? '')
              return new Response(JSON.stringify({ segments: [] }), { status: 200 })
            }
            return new Response(new Uint8Array([1]))
          },
        }),
      ],
      ports,
    },
    { OPENAI_TRANSCRIPTION_MODEL: 'whisper-large' },
  )
  ports.submissions.subjects.set('subject-model', {
    featureId: 'transcribe-captions',
    status: 'pending',
    input: { videoAssetId: 'vid-1', videoInputFingerprint: 'finger' },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-model', { openQueue: async () => queue() })
    await genvora.jobs.dispatch({ name: GENVORA_JOB.openaiTranscribe, data: { subjectId: 'subject-model' } })
    assert.equal(model, 'whisper-large')
  } finally {
    await genvora.close()
  }
})

test('an explicit transcription model wins and a non-Whisper model uses json text', async () => {
  const ports = createMemoryPorts()
  let format = ''
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      openai: { apiKey: 'openai-test-key', transcriptionModel: 'gpt-4o-mini-transcribe' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [
        createOpenAiProvider({
          fetchImpl: async (url, init) => {
            if (String(url).includes('/audio/transcriptions')) {
              const form = init?.body as FormData
              assert.equal(form.get('model'), 'gpt-4o-mini-transcribe')
              format = String(form.get('response_format') ?? '')
              return new Response(JSON.stringify({ text: 'plain caption' }), { status: 200 })
            }
            return new Response(new Uint8Array([1]))
          },
        }),
      ],
      ports,
    },
    { OPENAI_TRANSCRIPTION_MODEL: 'whisper-from-env' },
  )
  ports.submissions.subjects.set('subject-explicit', {
    featureId: 'transcribe-captions',
    status: 'pending',
    input: { videoAssetId: 'vid-1', videoInputFingerprint: 'finger' },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-explicit', { openQueue: async () => queue() })
    await genvora.jobs.dispatch({ name: GENVORA_JOB.openaiTranscribe, data: { subjectId: 'subject-explicit' } })
    assert.equal(format, 'json')
    const caption = JSON.parse(ports.ingest.outputs[0]?.text ?? '{}') as { segments: { text: string }[] }
    assert.equal(caption.segments[0]?.text, 'plain caption')
  } finally {
    await genvora.close()
  }
})

test('a missing OpenAI key refunds caption transcription', async () => {
  const ports = createMemoryPorts()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [createOpenAiProvider()],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-cap-missing', {
    featureId: 'transcribe-captions',
    status: 'pending',
    input: { videoAssetId: 'vid-1', videoInputFingerprint: 'finger' },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'acct-1',
  })
  try {
    await genvora.migrate()
    await genvora.submissions.process('subject-cap-missing', { openQueue: async () => queue() })
    await genvora.jobs.dispatch({ name: GENVORA_JOB.openaiTranscribe, data: { subjectId: 'subject-cap-missing' } })
    assert.equal(ports.submissions.subjects.get('subject-cap-missing')?.status, 'failed')
    assert.equal(ports.billing.refunds[0]?.reason, 'OPENAI_API_KEY_MISSING')
  } finally {
    await genvora.close()
  }
})
