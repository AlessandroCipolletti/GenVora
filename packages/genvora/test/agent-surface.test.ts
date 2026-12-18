import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { doctorCli } from '../dist/cli/doctor.js'
import { MCP_TOOL_NAMES } from 'genvora/mcp'

const packageRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.join(packageRoot, '../..')
const bin = path.join(packageRoot, 'bin/genvora.js')
const example = path.join(repoRoot, 'examples/node-sqlite')

const PLANTED = {
  NGROK_AUTHTOKEN: 'planted-ngrok-token-value',
  FAL_KEY: 'planted-fal-key-value',
  ELEVENLABS_API_KEY: 'planted-eleven-key-value',
  WEBHOOK_SECRET: 'planted-webhook-secret-value',
  DATABASE_PASSWORD: 'planted-db-password-value',
}

function exampleEnv(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    FAL_MOCK_MODE: 'true',
    SKIP_TUNNELS: '1',
    ENABLE_NGROK: '0',
    GENVORA_DATABASE_URL: 'sqlite:./data/genvora.sqlite',
    WEBHOOK_BASE_URL: '',
    ...PLANTED,
    ...extra,
  }
  delete env.REDIS_URL
  return env
}

test('init --dry-run --json exits 0 in examples/node-sqlite', () => {
  const result = spawnSync(process.execPath, [bin, 'init', '--dry-run', '--json'], {
    cwd: example,
    encoding: 'utf8',
    env: exampleEnv(),
  })
  assert.equal(result.status, 0, result.stderr)
  const plan = JSON.parse(result.stdout ?? '') as { ok: boolean; dryRun: boolean; tables: string[]; files: { path: string }[] }
  assert.equal(plan.ok, true)
  assert.equal(plan.dryRun, true)
  assert.ok(plan.tables.includes('genvora_generation_logs'))
  assert.ok(plan.tables.includes('genvora_debits'))
  assert.deepEqual(
    plan.files.map((file) => file.path),
    ['genvora-handler.ts', 'genvora.env.example'],
  )
  assert.equal(existsSync(path.join(example, 'genvora-handler.ts')), false)
})

test('init --apply refuses to overwrite unless --force', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'genvora-init-'))
  try {
    const first = spawnSync(process.execPath, [bin, 'init', '--apply', '--json'], {
      cwd: directory,
      encoding: 'utf8',
    })
    assert.equal(first.status, 0, first.stderr)
    assert.equal(existsSync(path.join(directory, 'genvora-handler.ts')), true)
    const second = spawnSync(process.execPath, [bin, 'init', '--apply', '--json'], {
      cwd: directory,
      encoding: 'utf8',
    })
    assert.equal(second.status, 1)
    assert.equal(JSON.parse(second.stdout ?? '').code, 'REFUSE_OVERWRITE')
    const forced = spawnSync(process.execPath, [bin, 'init', '--apply', '--force', '--json'], {
      cwd: directory,
      encoding: 'utf8',
    })
    assert.equal(forced.status, 0, forced.stderr)
    assert.match(readFileSync(path.join(directory, 'genvora.env.example'), 'utf8'), /FAL_KEY=/)
    assert.doesNotMatch(readFileSync(path.join(directory, 'genvora.env.example'), 'utf8'), /NGROK_AUTHTOKEN=.+/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('doctor --json against the example sqlite reports database, ffmpeg, and mock Fal', async () => {
  const env = exampleEnv({ FAL_KEY: '' })
  const migrate = spawnSync(process.execPath, [bin, 'migrate', '--database-url', 'sqlite:./data/genvora.sqlite'], {
    cwd: example,
    encoding: 'utf8',
    env,
  })
  assert.equal(migrate.status, 0, migrate.stderr)
  const result = spawnSync(process.execPath, [bin, 'doctor', '--json'], {
    cwd: example,
    encoding: 'utf8',
    env,
    timeout: 20000,
  })
  assert.equal(result.status, 0, result.stderr)
  const report = JSON.parse(result.stdout ?? '') as {
    ok: boolean
    checks: {
      database: { ok: boolean; code?: string }
      redis: { ok: boolean; code?: string }
      ffmpeg: { ok: boolean; code?: string }
      webhookBaseUrl: { state: string }
      fal: { mockMode: boolean; keyConfigured: boolean }
      elevenLabs: { keyConfigured: boolean }
    }
  }
  assert.equal(report.checks.database.ok, true)
  assert.equal(report.checks.redis.code, 'REDIS_UNAVAILABLE')
  assert.equal(report.checks.webhookBaseUrl.state, 'skipped')
  assert.equal(report.checks.fal.mockMode, true)
  assert.equal(report.checks.fal.keyConfigured, false)
  assert.equal(report.checks.elevenLabs.keyConfigured, true)
  if (report.checks.ffmpeg.ok) assert.equal(report.checks.ffmpeg.code, undefined)
  else assert.equal(report.checks.ffmpeg.code, 'FFMPEG_UNAVAILABLE')
  const help = spawnSync(process.execPath, [bin, '--help'], { encoding: 'utf8' })
  assert.doesNotMatch(help.stdout ?? '', /ffmpeg-fixture/)
  const fixtureEnv = exampleEnv({
    GENVORA_DATABASE_URL: `sqlite:${path.join(example, 'data/genvora.sqlite')}`,
  })
  let captured = ''
  const write = process.stdout.write.bind(process.stdout)
  process.stdout.write = ((chunk: string | Uint8Array) => {
    captured += chunk.toString()
    return true
  }) as typeof process.stdout.write
  let fixtureStatus = 1
  try {
    fixtureStatus = await doctorCli({ json: true, env: fixtureEnv, ffmpegFixture: 'skipped' })
  } finally {
    process.stdout.write = write
  }
  assert.equal(fixtureStatus, 0)
  const skipped = JSON.parse(captured) as {
    checks: { ffmpeg: { ok: boolean; code?: string } }
  }
  assert.equal(skipped.checks.ffmpeg.ok, false)
  assert.equal(skipped.checks.ffmpeg.code, 'skipped')
  const combined = `${result.stdout ?? ''}${result.stderr ?? ''}`
  for (const secret of Object.values(PLANTED)) assert.equal(combined.includes(secret), false, secret)
  rmSync(path.join(example, 'data/genvora.sqlite'), { force: true })
})

test('doctor JSON omits secrets present on the config', () => {
  const secrets = {
    ngrok: 'planted-ngrok-token-value',
    fal: 'planted-fal-key-value',
    eleven: 'planted-eleven-key-value',
    webhook: 'planted-webhook-secret-value',
    password: 'planted-db-password-value',
  }
  const databaseUrl = `postgres://genvora:${secrets.password}@127.0.0.1:1/genvora`
  const env = exampleEnv({
    NGROK_AUTHTOKEN: secrets.ngrok,
    FAL_KEY: secrets.fal,
    ELEVENLABS_API_KEY: secrets.eleven,
    WEBHOOK_SECRET: secrets.webhook,
    GENVORA_DATABASE_URL: databaseUrl,
    WEBHOOK_BASE_URL: 'https://hooks.example.test/callback',
    FAL_MOCK_MODE: 'true',
    ENABLE_NGROK: '1',
  })
  const result = spawnSync(process.execPath, [bin, 'doctor', '--json'], {
    cwd: example,
    encoding: 'utf8',
    env,
    timeout: 20000,
  })
  assert.equal(result.status, 0, result.stderr)
  const report = JSON.parse(result.stdout ?? '') as {
    checks: {
      fal: { mockMode: boolean; keyConfigured: boolean }
      elevenLabs: { keyConfigured: boolean }
      webhookBaseUrl: { state: string; url?: string }
    }
  }
  assert.equal(report.checks.fal.mockMode, true)
  assert.equal(report.checks.fal.keyConfigured, true)
  assert.equal(report.checks.elevenLabs.keyConfigured, true)
  assert.equal(report.checks.webhookBaseUrl.state, 'public')
  assert.equal(report.checks.webhookBaseUrl.url, 'https://hooks.example.test/callback')
  const combined = `${result.stdout ?? ''}${result.stderr ?? ''}`
  for (const secret of [secrets.ngrok, secrets.fal, secrets.eleven, secrets.webhook, secrets.password, databaseUrl]) {
    assert.equal(combined.includes(secret), false, secret)
  }
})

test('features list --json includes featureId, providerKind, and executionRoute', () => {
  const result = spawnSync(process.execPath, [bin, 'features', 'list', '--json'], {
    cwd: example,
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, result.stderr)
  const body = JSON.parse(result.stdout ?? '') as {
    features: Array<{
      featureId: string
      providerKind: string
      executionRoute: string
      costFunction: string
    }>
  }
  assert.ok(body.features.length > 0)
  for (const row of body.features) {
    assert.equal(typeof row.featureId, 'string')
    assert.ok(row.featureId.length > 0)
    assert.equal(typeof row.providerKind, 'string')
    assert.ok(row.providerKind.length > 0)
    assert.equal(typeof row.executionRoute, 'string')
    assert.ok(row.executionRoute.length > 0)
    assert.equal(row.costFunction, 'costInCredits')
  }
  assert.ok(body.features.some((row) => row.providerKind === 'elevenlabs'))
  assert.ok(body.features.some((row) => row.executionRoute === 'fal_prepare_and_submit'))
})

test('doctor does not print a database password', () => {
  const env = exampleEnv({
    GENVORA_DATABASE_URL: 'postgres://genvora:planted-db-password-value@127.0.0.1:1/genvora',
  })
  const result = spawnSync(process.execPath, [bin, 'doctor', '--json'], {
    cwd: example,
    encoding: 'utf8',
    env,
    timeout: 20000,
  })
  assert.equal(result.status, 0, result.stderr)
  const combined = `${result.stdout ?? ''}${result.stderr ?? ''}`
  assert.equal(combined.includes('planted-db-password-value'), false)
  const report = JSON.parse(result.stdout ?? '') as { checks: { database: { ok: boolean; code?: string } } }
  assert.equal(report.checks.database.ok, false)
  assert.ok(report.checks.database.code === 'STORAGE_DRIVER_MISSING' || report.checks.database.code === 'DATABASE_UNAVAILABLE')
})

test('mcp without the optional peer exits MCP_PEER_MISSING', () => {
  const result = spawnSync(process.execPath, [bin, 'mcp'], {
    encoding: 'utf8',
    input: '',
    timeout: 8000,
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr ?? '', /MCP_PEER_MISSING/)
  assert.match(result.stderr ?? '', /npm install @modelcontextprotocol\/server/)
  assert.deepEqual([...MCP_TOOL_NAMES], ['manifest_lookup', 'doctor', 'feature_lookup'])
  const source = readFileSync(path.join(packageRoot, 'src/mcp/cli.ts'), 'utf8')
  assert.equal(source.includes('submissions.process'), false)
})

test('migrate status --json omits the database url', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'genvora-status-'))
  const databaseUrl = `sqlite:${path.join(directory, 'genvora.sqlite')}`
  try {
    const migrated = spawnSync(process.execPath, [bin, 'migrate', '--database-url', databaseUrl, '--json'], {
      encoding: 'utf8',
    })
    assert.equal(migrated.status, 0, migrated.stderr)
    assert.equal((migrated.stdout ?? '').includes(databaseUrl), false)
    const status = spawnSync(process.execPath, [bin, 'migrate', 'status', '--database-url', databaseUrl, '--json'], {
      encoding: 'utf8',
    })
    assert.equal(status.status, 0, status.stderr)
    const body = JSON.parse(status.stdout ?? '') as { ok: boolean; migrated: boolean; latestVersion: number }
    assert.equal(body.ok, true)
    assert.equal(body.migrated, true)
    assert.equal(body.latestVersion, 2)
    assert.equal((status.stdout ?? '').includes(databaseUrl), false)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
