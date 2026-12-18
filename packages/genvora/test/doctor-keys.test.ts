import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { doctorIsHealthy, runDoctor, type DoctorReport } from '../dist/cli/doctor.js'
import { GENVORA_JOB } from '../src/queue/jobs.ts'
import type { GenVoraQueueClient } from '../src/queue/enqueue.ts'
import { elevenLabsProvider } from 'genvora/elevenlabs'
import { falProvider } from 'genvora/fal'
import { createGenVora } from 'genvora/server'
import { createMemoryPorts } from 'genvora/testing'

const ready = { ok: true as const }

function checks(patch: Partial<DoctorReport['checks']> = {}): DoctorReport['checks'] {
  return {
    database: ready,
    redis: ready,
    ffmpeg: ready,
    webhookBaseUrl: { state: 'missing' },
    fal: { mockMode: false, keyConfigured: false },
    elevenLabs: { keyConfigured: false },
    ...patch,
  }
}

test('doctor stays healthy without provider keys or a webhook URL', () => {
  assert.equal(doctorIsHealthy(checks()), true)
  assert.equal(doctorIsHealthy(checks({ elevenLabs: { keyConfigured: true } })), true)
  assert.equal(
    doctorIsHealthy(
      checks({
        fal: { mockMode: true, keyConfigured: false },
        webhookBaseUrl: { state: 'skipped' },
      }),
    ),
    true,
  )
})

test('live Fal still requires a webhook URL and a missing key does not', () => {
  assert.equal(
    doctorIsHealthy(
      checks({
        fal: { mockMode: false, keyConfigured: true },
        webhookBaseUrl: { state: 'missing' },
      }),
    ),
    false,
  )
  assert.equal(
    doctorIsHealthy(
      checks({
        fal: { mockMode: false, keyConfigured: true },
        webhookBaseUrl: { state: 'public', url: 'https://hooks.example.test' },
      }),
    ),
    true,
  )
  assert.equal(doctorIsHealthy(checks({ database: { ok: false, code: 'DATABASE_URL_MISSING' } })), false)
})

test('createGenVora succeeds with neither provider key and an explicit key wins', async () => {
  const bare = createGenVora({ storage: { databaseUrl: 'sqlite::memory:' }, ports: createMemoryPorts() }, {})
  assert.equal(bare.config.fal.apiKey, undefined)
  assert.equal(bare.config.elevenLabs.apiKey, undefined)
  await bare.close()

  const chosen = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      fal: { apiKey: 'explicit-fal' },
      elevenLabs: { apiKey: 'explicit-eleven' },
      ports: createMemoryPorts(),
    },
    { FAL_KEY: 'env-fal', ELEVENLABS_API_KEY: 'env-eleven' },
  )
  assert.equal(chosen.config.fal.apiKey, 'explicit-fal')
  assert.equal(chosen.config.elevenLabs.apiKey, 'explicit-eleven')
  await chosen.close()
})

test('doctor JSON reports missing keys and does not print them', async () => {
  const fal = 'planted-fal-key-value'
  const eleven = 'planted-eleven-key-value'
  const report = await runDoctor(
    {
      GENVORA_DATABASE_URL: 'sqlite::memory:',
      FAL_KEY: '',
      ELEVENLABS_API_KEY: '',
      FAL_MOCK_MODE: 'true',
    },
    { ffmpegFixture: 'skipped' },
  )
  assert.ok(report.checks.fal)
  assert.ok(report.checks.elevenLabs)
  assert.ok(report.checks.openai)
  assert.ok(report.checks.anthropic)
  assert.ok(report.checks.gemini)
  assert.equal(report.checks.fal.keyConfigured, false)
  assert.equal(report.checks.elevenLabs.keyConfigured, false)
  assert.equal(report.checks.openai.keyConfigured, false)
  assert.equal(report.checks.anthropic.keyConfigured, false)
  assert.equal(report.checks.gemini.keyConfigured, false)
  assert.equal(report.ok, false)
  const printed = JSON.stringify(report)
  assert.equal(printed.includes(fal), false)
  assert.equal(printed.includes(eleven), false)

  const anthropic = 'planted-anthropic-key-value'
  const gemini = 'planted-gemini-key-value'
  const withKeys = await runDoctor({
    GENVORA_DATABASE_URL: 'sqlite::memory:',
    FAL_KEY: fal,
    ELEVENLABS_API_KEY: eleven,
    ANTHROPIC_API_KEY: anthropic,
    GEMINI_API_KEY: gemini,
    FAL_MOCK_MODE: 'true',
  })
  assert.ok(withKeys.checks.fal)
  assert.ok(withKeys.checks.elevenLabs)
  assert.ok(withKeys.checks.anthropic)
  assert.ok(withKeys.checks.gemini)
  assert.equal(withKeys.checks.fal.keyConfigured, true)
  assert.equal(withKeys.checks.elevenLabs.keyConfigured, true)
  assert.equal(withKeys.checks.anthropic.keyConfigured, true)
  assert.equal(withKeys.checks.gemini.keyConfigured, true)
  assert.equal(JSON.stringify(withKeys).includes(fal), false)
  assert.equal(JSON.stringify(withKeys).includes(eleven), false)
  assert.equal(JSON.stringify(withKeys).includes(anthropic), false)
  assert.equal(JSON.stringify(withKeys).includes(gemini), false)
})

test('a Fal submit without a key returns FAL_KEY_MISSING', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'genvora-keys-'))
  const ports = createMemoryPorts()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: `sqlite:${path.join(dir, 'genvora.sqlite')}` },
      fal: { mockMode: false },
      webhooks: { baseUrl: 'https://genvora.test/genvora', secret: 'webhook-token' },
      providers: [falProvider],
      ports,
    },
    {},
  )
  ports.submissions.subjects.set('subject-live', {
    featureId: 'nano-banana-pro',
    status: 'pending',
    input: { prompt: 'a red cup' },
    accountId: 'acct-1',
    userId: 'user-1',
  })
  try {
    await genvora.migrate()
    const result = await genvora.submissions.process('subject-live')
    assert.equal(result.outcome, 'failed')
    if (result.outcome !== 'failed') return
    assert.equal(result.code, 'FAL_KEY_MISSING')
  } finally {
    await genvora.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('an ElevenLabs job without a key returns ELEVENLABS_API_KEY_MISSING and refunds', async () => {
  const ports = createMemoryPorts()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      elevenLabs: { apiKey: '' },
      queue: { redisUrl: 'redis://127.0.0.1:6379' },
      providers: [elevenLabsProvider],
      ports,
    },
    {},
  )
  const queue: GenVoraQueueClient & { added: string[] } = {
    name: 'genvora',
    added: [],
    async add(name) {
      queue.added.push(name)
      return { id: 'job-1' }
    },
    async close() {},
  }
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
    await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'subject-tts' } })
    assert.equal(ports.submissions.subjects.get('subject-tts')?.status, 'failed')
    assert.equal(ports.billing.refunds[0]?.reason, 'ELEVENLABS_API_KEY_MISSING')
  } finally {
    await genvora.close()
  }
})
