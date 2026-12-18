/**
 * Host recipes. Offline. Mock Fal. No ngrok. No provider keys.
 *
 * Order: doctor-smoke, fal-image-mock, elevenlabs-tts-mock, fal-split-mock, payvora-debit.
 * payvora-debit runs only when GENVORA_PAYVORA_RECIPE=1, and then it uses the Payvora stub.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createGenVoraHandler } from 'genvora/http'
import { createPayvoraBillingPort } from 'genvora/payvora'
import { createMemoryPorts, createTestGenVora } from 'genvora/testing'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const bin = path.join(root, 'packages/genvora/bin/genvora.js')
const TOKEN = 'test-webhook-secret'
const VOICE = '11111111-1111-4111-8111-111111111111'
const SPEECH = 'Hello there'
const STRIPPED_ENV = [
  'NGROK_AUTHTOKEN',
  'FAL_KEY',
  'ELEVENLABS_API_KEY',
  'ENABLE_NGROK',
  'WEBHOOK_BASE_URL',
  'REDIS_URL',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
]

function fail(recipe, message) {
  console.error(`recipe ${recipe}: ${message}`)
  process.exit(1)
}

function recipeEnv(databaseUrl) {
  const env = { ...process.env }
  for (const key of STRIPPED_ENV) delete env[key]
  env.FAL_MOCK_MODE = 'true'
  env.SKIP_TUNNELS = '1'
  env.GENVORA_DATABASE_URL = databaseUrl
  return env
}

for (const key of STRIPPED_ENV) delete process.env[key]
process.env.FAL_MOCK_MODE = 'true'
process.env.SKIP_TUNNELS = '1'
process.env.GENVORA_DATABASE_URL = 'sqlite::memory:'

function ffmpegMissing() {
  const probe = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8', timeout: 3000 })
  const text = `${probe.stdout ?? ''}${probe.stderr ?? ''}`.toLowerCase()
  return probe.status !== 0 || !text.includes('ffmpeg version')
}

function refuseNetwork(allowedOrigin) {
  const original = globalThis.fetch
  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    if (allowedOrigin && url.startsWith(allowedOrigin)) {
      return new Response(Uint8Array.from([1, 2, 3]), {
        status: 200,
        headers: { 'content-type': 'audio/mpeg' },
      })
    }
    throw new Error(`recipe refused network fetch: ${url}`)
  }
  return () => {
    globalThis.fetch = original
  }
}

async function openRecipe(databaseUrl) {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({
    ports,
    storage: { databaseUrl },
    fal: 'mock',
    elevenLabs: { apiKey: 'recipe-elevenlabs' },
    webhooks: { baseUrl: 'https://genvora.test/genvora', secret: TOKEN },
  })
  await genvora.migrate()
  return { ports, genvora }
}

async function postFal(genvora, subjectId, body, chunk) {
  const params = new URLSearchParams({ token: TOKEN })
  if (chunk !== undefined) params.set('chunk', String(chunk))
  const handler = createGenVoraHandler({ genvora })
  return handler(
    new Request(`http://127.0.0.1/genvora/webhook/fal/${subjectId}?${params}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
}

async function doctorSmoke() {
  const recipe = 'doctor-smoke'
  const dir = mkdtempSync(path.join(tmpdir(), 'genvora-recipe-'))
  const databaseUrl = `sqlite:${path.join(dir, 'genvora.sqlite')}`
  const missing = ffmpegMissing()
  const env = recipeEnv(databaseUrl)
  let result
  if (missing) {
    const doctorUrl = pathToFileURL(path.join(root, 'packages/genvora/dist/cli/doctor.js')).href
    const { doctorCli } = await import(doctorUrl)
    let stdout = ''
    const write = process.stdout.write.bind(process.stdout)
    process.stdout.write = (chunk) => {
      stdout += String(chunk)
      return true
    }
    let status = 1
    try {
      status = await doctorCli({ json: true, env, ffmpegFixture: 'skipped' })
    } finally {
      process.stdout.write = write
    }
    result = { status, stdout, stderr: '' }
  } else {
    result = spawnSync(process.execPath, [bin, 'doctor', '--json'], {
      cwd: root,
      env,
      encoding: 'utf8',
      timeout: 20000,
    })
  }
  try {
    if (result.status !== 0) fail(recipe, result.stderr || result.stdout || 'doctor exited non-zero')
    const report = JSON.parse(result.stdout)
    if (report.checks?.database?.ok !== true) fail(recipe, 'database check was not ok')
    if (report.checks?.fal?.mockMode !== true) fail(recipe, 'Fal was not in mock mode')
    if (report.checks?.webhookBaseUrl?.state !== 'skipped') fail(recipe, 'webhook base URL was not skipped')
    const ffmpeg = report.checks?.ffmpeg
    if (missing) {
      if (ffmpeg?.ok === true || ffmpeg?.code !== 'skipped') {
        fail(recipe, 'missing ffmpeg must be skipped, not ok')
      }
    } else if (ffmpeg?.ok !== true) {
      fail(recipe, 'ffmpeg on PATH must be ok')
    }
    const rendered = `${result.stdout}${result.stderr ?? ''}`
    if (rendered.includes('ngrok')) fail(recipe, 'doctor output mentioned ngrok')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

async function falImageMock() {
  const recipe = 'fal-image-mock'
  const restore = refuseNetwork()
  const { ports, genvora } = await openRecipe('sqlite::memory:')
  ports.submissions.subjects.set('image-1', {
    featureId: 'nano-banana-pro',
    status: 'pending',
    input: { prompt: 'crimson table', aspectRatio: '1:1', resolution: '1K' },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'ws-image',
  })
  try {
    const processed = await genvora.submissions.process('image-1')
    if (processed.outcome !== 'accepted') fail(recipe, `process outcome ${processed.outcome}`)
    const fixture = genvora.fal.lastMockSubmission()?.fixture
    if (!fixture) fail(recipe, 'mock Fal did not record a webhook fixture')
    const response = await postFal(genvora, 'image-1', fixture)
    if (response.status !== 200) fail(recipe, `webhook status ${response.status}`)
    if (ports.ingest.outputs.length !== 1) fail(recipe, 'ingest was not called')
    const logs = await genvora.generationLogs.list({ workspaceId: 'ws-image' })
    if (logs.items.length !== 1) fail(recipe, `expected one generation log, got ${logs.items.length}`)
  } finally {
    restore()
    await genvora.close()
  }
}

async function elevenLabsTtsMock() {
  const recipe = 'elevenlabs-tts-mock'
  const restore = refuseNetwork('https://api.elevenlabs.io/')
  const { ports, genvora } = await openRecipe('sqlite::memory:')
  ports.submissions.subjects.set('speech-1', {
    featureId: 'text-to-speech',
    status: 'pending',
    input: {
      voiceId: VOICE,
      inlineSourceText: SPEECH,
      emotionsEnabled: false,
      speed: 1,
    },
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'ws-speech',
  })
  try {
    const processed = await genvora.submissions.process('speech-1', {
      openQueue: async (queueName) => ({
        name: queueName,
        async add() {
          return { id: 'recipe-tts' }
        },
        async close() {},
      }),
    })
    if (processed.outcome !== 'enqueued') fail(recipe, `process outcome ${processed.outcome}`)
    const debit = ports.billing.debits[0]
    if (debit?.metadata?.billableCharacterCount !== SPEECH.length) {
      fail(recipe, 'debit metadata is missing the character count')
    }
    await genvora.jobs.dispatch({ name: 'genvora.elevenlabs.tts', data: { subjectId: 'speech-1' } })
    const audio = ports.ingest.outputs.filter((output) => output.subjectId === 'speech-1')
    if (audio.length !== 1) fail(recipe, 'ingest was not called')
    if (audio[0]?.kind !== 'bytes') fail(recipe, 'audio ingest was not bytes')
  } finally {
    restore()
    await genvora.close()
  }
}

async function falSplitMock() {
  const recipe = 'fal-split-mock'
  const restore = refuseNetwork()
  const { ports, genvora } = await openRecipe('sqlite::memory:')
  ports.media.transform = {
    concatVideo({ urls }) {
      return { storagePath: 'joined', url: `https://genvora.test/joined.mp4?parts=${urls.length}` }
    },
  }
  ports.submissions.subjects.set('split-1', {
    featureId: 'remove-background',
    status: 'accepted',
    input: {},
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'ws-split',
  })
  try {
    await genvora.splitState.save({ subjectId: 'split-1', totalChunks: 2 })
    await postFal(
      genvora,
      'split-1',
      { request_id: 'chunk-0', status: 'OK', payload: { video: { url: 'https://cdn.example/chunk-0.mp4' } } },
      0,
    )
    if (ports.ingest.outputs.length !== 0) fail(recipe, 'chunk 0 called ingest')
    await postFal(
      genvora,
      'split-1',
      { request_id: 'chunk-1', status: 'OK', payload: { video: { url: 'https://cdn.example/chunk-1.mp4' } } },
      1,
    )
    if (ports.ingest.outputs.length !== 1) fail(recipe, 'ingest was not called once')
  } finally {
    restore()
    await genvora.close()
  }
}

async function payvoraDebit() {
  const recipe = 'payvora-debit'
  if (process.env.GENVORA_PAYVORA_RECIPE !== '1') {
    console.log('recipe payvora-debit: skipped')
    return
  }
  const restore = refuseNetwork()
  const ports = createMemoryPorts()
  const debits = []
  const billing = createPayvoraBillingPort({
    payvora: {
      credits: {
        async tryDebitWithAutoTopUp(input) {
          debits.push(input)
          return { amount: input.amount, idempotencyKey: input.idempotencyKey, replayed: false }
        },
        async refund() {
          return { replayed: false }
        },
      },
    },
  })
  const genvora = createTestGenVora({
    ports: { ...ports, billing },
    storage: { databaseUrl: 'sqlite::memory:' },
    fal: 'mock',
  })
  ports.submissions.subjects.set('paid-1', {
    featureId: 'nano-banana-pro',
    status: 'pending',
    input: { prompt: 'crimson table', aspectRatio: '1:1', resolution: '1K' },
    accountId: 'ws-1',
    userId: 'user-1',
    workspaceId: 'ws-1',
  })
  try {
    await genvora.migrate()
    const first = await genvora.submissions.process('paid-1')
    if (first.outcome !== 'accepted') fail(recipe, `process outcome ${first.outcome}`)
    if (debits.length !== 1) fail(recipe, 'stub was not debited once')
    if (debits[0]?.reason !== 'genvora') fail(recipe, 'stub debit reason was not genvora')
    if (debits[0]?.idempotencyKey !== 'genvora:debit:paid-1') fail(recipe, 'stub idempotency key mismatch')
    const replay = await genvora.submissions.process('paid-1')
    if (replay.outcome !== 'skipped') fail(recipe, 'replay was not skipped')
    if (debits.length !== 1) fail(recipe, 'replay debited again')
    console.log('recipe payvora-debit: ok')
  } finally {
    restore()
    await genvora.close()
  }
}

await doctorSmoke()
console.log('recipe doctor-smoke: ok')
await falImageMock()
console.log('recipe fal-image-mock: ok')
await elevenLabsTtsMock()
console.log('recipe elevenlabs-tts-mock: ok')
await falSplitMock()
console.log('recipe fal-split-mock: ok')
await payvoraDebit()
