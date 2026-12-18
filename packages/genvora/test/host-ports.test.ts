import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { getFeature } from 'genvora/registry'
import {
  GenVoraConfigError,
  MEDIA_TRANSFORM_UNAVAILABLE,
  MediaTransformUnavailableError,
  callMediaTransform,
  configFromEnv,
  createGenVora,
  resolveElevenLabsApiKey,
} from 'genvora/server'
import {
  createMemoryBillingPort,
  createMemoryIngestPort,
  createMemoryMediaPort,
  createMemoryPorts,
  createTestGenVora,
} from 'genvora/testing'
import type { BillingPort, MediaPort, ResolvedGenVoraConfig } from 'genvora/types'

const packageRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

function hostPorts() {
  return createMemoryPorts()
}

test('createGenVora returns the step 02 registry and does not call ports', async () => {
  const ports = hostPorts()
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      ports,
    },
    {},
  )
  const config: ResolvedGenVoraConfig = genvora.config
  const media: MediaPort = genvora.ports.media
  const billing: BillingPort = genvora.ports.billing

  assert.equal(getFeature('nano-banana-pro')?.featureId, 'nano-banana-pro')
  assert.equal(genvora.registry.getFeature('nano-banana-pro'), undefined)
  assert.equal(genvora.registry.getFeature('text-to-speech'), undefined)
  assert.equal(genvora.registry.listFeatures().length, 0)
  assert.equal(config.autoMigrate, false)
  assert.equal(config.queue.name, 'genvora')
  assert.equal(config.fal.apiKey, undefined)
  assert.equal(config.fal.mockMode, false)
  assert.equal(config.elevenLabs.apiKey, undefined)
  assert.equal(genvora.ports, ports)
  assert.equal(typeof media.resolveUrl, 'function')
  assert.equal(typeof billing.tryDebitWithAutoTopUp, 'function')
  assert.equal(ports.billing.debits.length, 0)
  assert.equal(ports.billing.refunds.length, 0)
  assert.equal(ports.ingest.outputs.length, 0)
  assert.equal(ports.media.items.size, 0)

  await assert.rejects(
    () => callMediaTransform(media, 'applyAudioSpeed', { subjectId: 'subject', mediaId: 'clip', speed: 1.1 }),
    (error: unknown) => {
      assert.ok(error instanceof MediaTransformUnavailableError)
      assert.equal(error.code, MEDIA_TRANSFORM_UNAVAILABLE)
      assert.equal(error.method, 'applyAudioSpeed')
      return true
    },
  )
})

test('autoMigrate true is stored and does not create a database', () => {
  const dbPath = path.join(tmpdir(), `genvora-no-migrate-${Date.now()}.sqlite`)
  const genvora = createGenVora(
    {
      storage: { databaseUrl: `sqlite:${dbPath}` },
      autoMigrate: true,
      ports: hostPorts(),
    },
    {},
  )
  assert.equal(genvora.config.autoMigrate, true)
  assert.equal(existsSync(dbPath), false)
})

test('explicit config overrides env and configFromEnv fills gaps', () => {
  const env = {
    GENVORA_DATABASE_URL: 'sqlite:file:./from-env.db',
    FAL_KEY: 'fal-from-env',
    ELEVENLABS_API_KEY: 'eleven-from-env',
    ELEVENLABS_DIALOGUE_MODEL_ID: 'eleven_v3',
    WEBHOOK_BASE_URL: 'https://env.example',
    WEBHOOK_SECRET: 'env-secret',
    REDIS_URL: 'redis://127.0.0.1:6379/9',
    FAL_MOCK_MODE: 'true',
    NGROK_AUTHTOKEN: 'ngrok-test-token',
    ENABLE_NGROK: '1',
    NGROK_CUSTOM_DOMAIN: 'hooks.example.dev',
    SKIP_TUNNELS: '1',
  }
  const fromEnv = configFromEnv(env)
  assert.equal(fromEnv.storage?.databaseUrl, env.GENVORA_DATABASE_URL)
  assert.equal(fromEnv.fal.apiKey, 'fal-from-env')
  assert.equal(fromEnv.fal.mockMode, true)
  assert.equal(fromEnv.ngrok.enabled, true)
  assert.equal(fromEnv.ngrok.skipTunnels, true)
  assert.equal(fromEnv.ngrok.authToken, 'ngrok-test-token')

  const genvora = createGenVora(
    {
      fal: { apiKey: 'fal-explicit' },
      queue: { name: 'custom-queue' },
      ports: hostPorts(),
    },
    env,
  )
  assert.equal(genvora.config.fal.apiKey, 'fal-explicit')
  assert.equal(genvora.config.fal.mockMode, true)
  assert.equal(genvora.config.storage.databaseUrl, env.GENVORA_DATABASE_URL)
  assert.equal(genvora.config.elevenLabs.apiKey, 'eleven-from-env')
  assert.equal(genvora.config.elevenLabs.dialogueModelId, 'eleven_v3')
  assert.equal(genvora.config.webhooks.baseUrl, 'https://env.example')
  assert.equal(genvora.config.webhooks.secret, 'env-secret')
  assert.equal(genvora.config.queue.redisUrl, env.REDIS_URL)
  assert.equal(genvora.config.queue.name, 'custom-queue')
  assert.equal(genvora.config.ngrok.authToken, 'ngrok-test-token')
  assert.equal(genvora.config.ngrok.enabled, true)
  assert.equal(genvora.config.ngrok.customDomain, 'hooks.example.dev')
  assert.equal(genvora.config.ngrok.skipTunnels, true)
  assert.equal(JSON.stringify(genvora.config).includes('fal-from-env'), false)

  const overridden = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      ngrok: { enabled: false, authToken: 'explicit-token' },
      ports: hostPorts(),
    },
    env,
  )
  assert.equal(overridden.config.ngrok.enabled, false)
  assert.equal(overridden.config.ngrok.authToken, 'explicit-token')
  assert.equal(overridden.config.ngrok.customDomain, 'hooks.example.dev')
  assert.equal(overridden.config.fal.apiKey, 'fal-from-env')
})

test('tunnel flags accept only the documented values and are not printed', () => {
  assert.equal(configFromEnv({ FAL_MOCK_MODE: 'false' }).fal.mockMode, false)
  assert.equal(configFromEnv({ FAL_MOCK_MODE: '1' }).fal.mockMode, false)
  assert.equal(configFromEnv({ ENABLE_NGROK: 'true' }).ngrok.enabled, false)
  assert.equal(configFromEnv({ ENABLE_NGROK: '1' }).ngrok.enabled, true)
  assert.equal(configFromEnv({ SKIP_TUNNELS: '1' }).ngrok.skipTunnels, true)
  assert.equal(configFromEnv({ SKIP_TUNNELS: 'true' }).ngrok.skipTunnels, false)

  const configSource = readFileSync(path.join(packageRoot, 'src/server/config.ts'), 'utf8')
  assert.match(
    configSource,
    /A tunnel is allowed only when ENABLE_NGROK=1, WEBHOOK_BASE_URL is empty, no matching tunnel is already on the local agent, and SKIP_TUNNELS is not 1/,
  )
  assert.match(configSource, /doctor \(step 11\) reports missing keys/)
  assert.match(configSource, /Fal submit \(step 06\) is when a missing Fal key fails/)
  assert.match(configSource, /does not start ngrok, does not open a tunnel, and does not print the authtoken/)

  const serverDir = path.join(packageRoot, 'src/server')
  for (const name of readdirSync(serverDir)) {
    if (!name.endsWith('.ts')) continue
    const source = readFileSync(path.join(serverDir, name), 'utf8')
    assert.equal(source.includes('console.'), false, name)
    assert.equal(source.includes('process.stdout'), false, name)
    assert.equal(source.includes('process.stderr'), false, name)
  }
})

test('per-call ElevenLabs apiKey overrides the platform key and is not stored', () => {
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      elevenLabs: { apiKey: 'platform-key' },
      ports: hostPorts(),
    },
    {},
  )
  assert.equal(genvora.resolveElevenLabsApiKey({ apiKey: 'workspace-key' }), 'workspace-key')
  assert.equal(genvora.resolveElevenLabsApiKey({ apiKey: '  ' }), 'platform-key')
  assert.equal(genvora.resolveElevenLabsApiKey(), 'platform-key')
  assert.equal(genvora.config.elevenLabs.apiKey, 'platform-key')
  assert.equal(JSON.stringify(genvora.config).includes('workspace-key'), false)
  assert.equal(resolveElevenLabsApiKey('platform-key', { apiKey: 'workspace-key' }), 'workspace-key')
})

test('a provided transform runs and a missing one does not skip', async () => {
  const media = createMemoryMediaPort()
  const transform = {
    calls: 0,
    applyAudioSpeed(input: { speed: number }) {
      this.calls += 1
      assert.equal(input.speed, 1.1)
      return { storagePath: 'sped', url: 'https://genvora.test/sped' }
    },
  }
  media.transform = transform
  const output = await callMediaTransform(media, 'applyAudioSpeed', {
    subjectId: 'subject',
    mediaId: 'audio',
    speed: 1.1,
  })
  assert.equal(transform.calls, 1)
  assert.equal(output.storagePath, 'sped')
  await assert.rejects(
    () => callMediaTransform(media, 'fitVideo', { subjectId: 'subject', mediaId: 'video' }),
    (error: unknown) => {
      assert.ok(error instanceof MediaTransformUnavailableError)
      assert.equal(error.code, 'MEDIA_TRANSFORM_UNAVAILABLE')
      return true
    },
  )
})

test('ports and database URL are required and missing Fal key is allowed', () => {
  assert.throws(
    () => createGenVora(undefined, {}),
    (error: unknown) => {
      assert.ok(error instanceof GenVoraConfigError)
      assert.equal(error.code, 'INVALID_CONFIG')
      assert.equal(error.issues.some((issue) => issue.path === 'ports'), true)
      return true
    },
  )
  assert.throws(
    () => createGenVora({ ports: hostPorts() }, {}),
    (error: unknown) => {
      assert.ok(error instanceof GenVoraConfigError)
      assert.equal(error.issues.some((issue) => issue.path.startsWith('storage.databaseUrl')), true)
      return true
    },
  )
  const genvora = createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:' },
      ports: hostPorts(),
    },
    { FAL_KEY: '' },
  )
  assert.equal(genvora.config.fal.apiKey, '')
})

test('createTestGenVora uses in-memory ports and Fal mock mode', () => {
  const billing = createMemoryBillingPort()
  const ingest = createMemoryIngestPort()
  const genvora = createTestGenVora({ ports: { billing, ingest } })
  assert.equal(genvora.submitProviderRequest, genvora.submissions.process)
  assert.equal(genvora.config.fal.mockMode, true)
  assert.equal(genvora.config.autoMigrate, false)
  assert.equal(genvora.config.queue.name, 'genvora')
  assert.equal(genvora.registry.getFeature('text-to-speech')?.featureId, 'text-to-speech')
  assert.equal(genvora.registry.getFeature('translate-audio'), undefined)
  assert.equal(genvora.ports.billing, billing)
  assert.equal(genvora.ports.ingest, ingest)
  assert.equal(billing.debits.length, 0)
  assert.equal(ingest.outputs.length, 0)
  assert.equal(existsSync(path.join(packageRoot, 'genvora-production-store.json')), false)
})

function codeWithoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}

test('configFromEnv is the only process.env read and it is not at import time', () => {
  const srcRoot = path.join(packageRoot, 'src')
  const files: string[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === 'dist') continue
      const full = path.join(dir, name)
      if (statSync(full).isDirectory()) walk(full)
      else if (name.endsWith('.ts')) files.push(full)
    }
  }
  walk(srcRoot)
  const configFile = path.join(srcRoot, 'server/config.ts')
  for (const file of files) {
    if (file === configFile) continue
    assert.equal(codeWithoutComments(readFileSync(file, 'utf8')).includes('process.env'), false, file)
  }
  const configSource = codeWithoutComments(readFileSync(configFile, 'utf8'))
  const beforeFunction = configSource.split('export function configFromEnv')[0] ?? ''
  assert.equal(beforeFunction.includes('process.env'), false)
  assert.match(configSource, /export function configFromEnv[\s\S]*process\.env/)
  assert.equal(configFromEnv({}).storage, undefined)
})
