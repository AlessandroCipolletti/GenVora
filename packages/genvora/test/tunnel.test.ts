import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { describeWebhookBaseUrl, ensureWebhookBaseUrl } from 'genvora/server'
import type { AgentTunnel } from 'genvora/server'

const packageRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const bin = path.join(packageRoot, 'bin/genvora.js')
const TOKEN = 'super-secret-ngrok-token'

function counters() {
  return { spawned: 0, fetched: 0 }
}

test('with WEBHOOK_BASE_URL set, tunnel setup does not spawn', async () => {
  const calls = counters()
  const report = await ensureWebhookBaseUrl({
    env: {
      WEBHOOK_BASE_URL: 'https://public.example/',
      ENABLE_NGROK: '1',
      NGROK_AUTHTOKEN: TOKEN,
    },
    fetchAgent: async () => {
      calls.fetched += 1
      return []
    },
    spawnAgent: async () => {
      calls.spawned += 1
    },
  })
  assert.equal(calls.spawned, 0)
  assert.equal(calls.fetched, 0)
  assert.deepEqual(report, { state: 'public', url: 'https://public.example' })
  assert.equal(JSON.stringify(report).includes(TOKEN), false)
})

test('a matching local tunnel is reused and a second agent is not spawned', async () => {
  const calls = counters()
  const tunnels: AgentTunnel[] = [
    { public_url: 'https://other.example', config: { addr: 'http://localhost:4041' } },
    { public_url: 'https://hooks.example.dev', config: { addr: 'http://localhost:3006' } },
  ]
  const report = await ensureWebhookBaseUrl({
    env: {
      ENABLE_NGROK: '1',
      NGROK_CUSTOM_DOMAIN: 'hooks.example.dev',
      NGROK_AUTHTOKEN: TOKEN,
    },
    fetchAgent: async () => {
      calls.fetched += 1
      return tunnels
    },
    spawnAgent: async () => {
      calls.spawned += 1
    },
  })
  assert.equal(calls.spawned, 0)
  assert.equal(calls.fetched, 1)
  assert.equal(report.state, 'reused')
  assert.equal(report.url, 'https://hooks.example.dev')
  assert.equal(JSON.stringify(report).includes(TOKEN), false)
})

test('the configured local port is reused when no custom domain is set', async () => {
  const calls = counters()
  const report = await ensureWebhookBaseUrl({
    env: { ENABLE_NGROK: '1', API_PORT: '3006', NGROK_AUTHTOKEN: TOKEN },
    fetchAgent: async () => {
      calls.fetched += 1
      return [
        { public_url: 'https://other.example', config: { addr: 'http://localhost:4041' } },
        { public_url: 'https://port.example', config: { addr: 'http://localhost:3006' } },
      ]
    },
    spawnAgent: async () => {
      calls.spawned += 1
    },
  })
  assert.equal(calls.spawned, 0)
  assert.equal(report.state, 'reused')
  assert.equal(report.url, 'https://port.example')
})

test('an existing agent without a matching tunnel does not spawn a second agent', async () => {
  const calls = counters()
  const report = await ensureWebhookBaseUrl({
    env: { ENABLE_NGROK: '1', API_PORT: '3006', NGROK_AUTHTOKEN: TOKEN },
    fetchAgent: async () => {
      calls.fetched += 1
      return [{ public_url: 'https://other.example', config: { addr: 'http://localhost:4041' } }]
    },
    spawnAgent: async () => {
      calls.spawned += 1
    },
  })
  assert.equal(calls.spawned, 0)
  assert.equal(calls.fetched, 1)
  assert.deepEqual(report, { state: 'missing' })
})

test('ENABLE_NGROK unset does not spawn', async () => {
  const calls = counters()
  const report = await ensureWebhookBaseUrl({
    env: { NGROK_AUTHTOKEN: TOKEN },
    fetchAgent: async () => {
      calls.fetched += 1
      return []
    },
    spawnAgent: async () => {
      calls.spawned += 1
    },
  })
  assert.equal(calls.spawned, 0)
  assert.equal(calls.fetched, 0)
  assert.deepEqual(report, { state: 'missing' })
})

test('SKIP_TUNNELS=1 skips the tunnel', async () => {
  const calls = counters()
  const report = await ensureWebhookBaseUrl({
    env: { ENABLE_NGROK: '1', SKIP_TUNNELS: '1', NGROK_AUTHTOKEN: TOKEN },
    fetchAgent: async () => {
      calls.fetched += 1
      return []
    },
    spawnAgent: async () => {
      calls.spawned += 1
    },
  })
  assert.equal(calls.spawned, 0)
  assert.equal(calls.fetched, 0)
  assert.deepEqual(report, { state: 'skipped' })
})

test('FAL_MOCK_MODE skips the tunnel', async () => {
  const calls = counters()
  const report = await ensureWebhookBaseUrl({
    env: { ENABLE_NGROK: '1', FAL_MOCK_MODE: 'true', NGROK_AUTHTOKEN: TOKEN },
    spawnAgent: async () => {
      calls.spawned += 1
    },
    fetchAgent: async () => {
      calls.fetched += 1
      return []
    },
  })
  assert.equal(calls.spawned, 0)
  assert.equal(calls.fetched, 0)
  assert.deepEqual(report, { state: 'skipped' })
})

test('describeWebhookBaseUrl never includes the authtoken', async () => {
  const report = await describeWebhookBaseUrl({
    env: {
      WEBHOOK_BASE_URL: 'https://public.example',
      ENABLE_NGROK: '1',
      NGROK_AUTHTOKEN: TOKEN,
    },
    fetchAgent: async () => {
      throw new Error('agent should not be read when the public URL is set')
    },
  })
  assert.equal(report.state, 'public')
  assert.equal(report.url, 'https://public.example')
  assert.equal(JSON.stringify(report).includes(TOKEN), false)
})

test('genvora doctor prints the webhook base url state and does not print the authtoken', () => {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    WEBHOOK_BASE_URL: 'https://public.example',
    NGROK_AUTHTOKEN: TOKEN,
    ENABLE_NGROK: '1',
    SKIP_TUNNELS: '0',
    FAL_MOCK_MODE: 'false',
    GENVORA_DATABASE_URL: 'sqlite::memory:',
    FAL_KEY: 'fal-planted-secret-value',
    ELEVENLABS_API_KEY: 'eleven-planted-secret-value',
    WEBHOOK_SECRET: 'whsec-planted-secret-value',
  }
  delete env.REDIS_URL
  const result = spawnSync(process.execPath, [bin, 'doctor'], {
    encoding: 'utf8',
    env,
    timeout: 20000,
  })
  assert.equal(result.status, 0)
  assert.match(result.stdout ?? '', /webhook base url: public https:\/\/public\.example/)
  assert.doesNotMatch(result.stderr ?? '', /NOT_IMPLEMENTED/)
  const combined = `${result.stdout ?? ''}${result.stderr ?? ''}`
  assert.equal(combined.includes(TOKEN), false)
  assert.equal(combined.includes('fal-planted-secret-value'), false)
  assert.equal(combined.includes('eleven-planted-secret-value'), false)
  assert.equal(combined.includes('whsec-planted-secret-value'), false)
})
