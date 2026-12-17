import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createGenVora } from 'genvora/server'
import { createMemoryPorts } from 'genvora/testing'
import { debitMigrationSql, migrationSql, versionTableSql } from '../src/storage/schema.ts'

const packageRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const bin = path.join(packageRoot, 'bin/genvora.js')

const FAL_KEY = '11111111-1111-4111-8111-111111111111:superSecretKeyValue'
const WEBHOOK_TOKEN = 'whsec_webhookTokenValue'

function instance(databaseUrl: string) {
  const ports = createMemoryPorts()
  const genvora = createGenVora(
    {
      storage: { databaseUrl },
      ports,
    },
    {},
  )
  return { genvora, ports }
}

function succeededSubject(
  ports: ReturnType<typeof createMemoryPorts>,
  subjectId: string,
  patch: Partial<{
    status: string
    hostAssetId: string
    workspaceId: string
    workflowId: string
    userId: string
    featureId: string
  }> = {},
) {
  ports.submissions.subjects.set(subjectId, {
    featureId: patch.featureId ?? 'remove-background',
    status: patch.status ?? 'succeeded',
    input: {},
    accountId: 'acct-1',
    userId: patch.userId ?? 'user-1',
    workspaceId: patch.workspaceId ?? 'ws-1',
    workflowId: patch.workflowId,
    hostAssetId: patch.hostAssetId,
  })
}

test('sqlite and mysql migration statements describe the same tables', () => {
  for (const dialect of ['sqlite', 'postgres', 'mysql'] as const) {
    const sql = `${versionTableSql(dialect)}\n${migrationSql(dialect)}`
    assert.match(sql, /genvora_schema_migrations/)
    assert.match(sql, /genvora_generation_logs/)
    assert.match(sql, /genvora_provider_requests/)
    assert.match(sql, /genvora_split_state/)
    assert.match(debitMigrationSql(dialect), /genvora_debits/)
    assert.match(debitMigrationSql(dialect), /debit_idempotency_key/)
    assert.equal(sql.includes('REFERENCES'), false)
    assert.match(sql, /received_chunk_urls/)
    assert.match(sql, /chunk_retry_counts/)
    assert.match(sql, /request_id_to_chunk_index/)
    assert.match(sql, /chunk_errors/)
    assert.match(sql, /completed_chunks/)
  }
  assert.match(migrationSql('sqlite'), /WHERE host_asset_id IS NOT NULL/)
  assert.match(migrationSql('postgres'), /WHERE host_asset_id IS NOT NULL/)
  assert.equal(migrationSql('mysql').includes('WHERE host_asset_id IS NOT NULL'), false)
  assert.match(migrationSql('mysql'), /host_asset_id VARCHAR\(191\)/)
})

test('migrate on sqlite memory is idempotent and success logs do not double-count', async () => {
  const { genvora, ports } = instance('sqlite::memory:')
  const first = await genvora.migrate()
  const second = await genvora.migrate()
  assert.equal(first.migrated, true)
  assert.equal(first.version, 2)
  assert.equal(first.pending.length, 0)
  assert.equal(second.migrated, true)
  assert.equal(second.applied.length, 2)
  assert.equal(second.appliedAt, first.appliedAt)
  assert.equal(second.version, first.version)

  const created = await genvora.generationLogs.createSucceeded({
    workflowId: 'wf-1',
    userId: 'user-1',
    workspaceId: 'ws-1',
    hostAssetId: 'asset-1',
    featureId: 'remove-background',
    creditsCost: 4,
    dollarsCost: 0.04,
  })
  const replay = await genvora.generationLogs.createSucceeded({
    workflowId: 'wf-other',
    userId: 'user-other',
    workspaceId: 'ws-1',
    hostAssetId: 'asset-1',
    featureId: 'remove-background',
    creditsCost: 99,
    dollarsCost: 0.99,
  })
  assert.equal(replay.id, created.id)
  assert.equal(replay.creditsCost, 4)
  assert.equal(replay.dollarsCost, 0.04)

  const withoutAssetA = await genvora.generationLogs.createSucceeded({
    workflowId: 'direct-ws-1',
    userId: 'user-1',
    workspaceId: 'ws-1',
    featureId: 'remove-background',
    creditsCost: 1,
    dollarsCost: 0.01,
  })
  const withoutAssetB = await genvora.generationLogs.createSucceeded({
    workflowId: 'direct-ws-1',
    userId: 'user-1',
    workspaceId: 'ws-1',
    featureId: 'remove-background',
    creditsCost: 1,
    dollarsCost: 0.01,
  })
  assert.notEqual(withoutAssetA.id, withoutAssetB.id)

  succeededSubject(ports, 'subject-ok', { hostAssetId: 'asset-subject', workspaceId: 'ws-1' })
  const fromSubject = await genvora.generationLogs.createSucceededForSubject('subject-ok', {
    creditsCost: 7,
    dollarsCost: 0.07,
  })
  assert.ok(fromSubject)
  assert.equal(fromSubject.workflowId, 'direct-ws-1')
  assert.equal(fromSubject.featureLabel, 'Remove image background')
  assert.equal(fromSubject.creditsCost, 7)
  const fromSubjectAgain = await genvora.generationLogs.createSucceededForSubject('subject-ok')
  assert.ok(fromSubjectAgain)
  assert.equal(fromSubjectAgain.id, fromSubject.id)
  assert.equal(fromSubjectAgain.creditsCost, 7)

  succeededSubject(ports, 'subject-computed', { hostAssetId: 'asset-computed', workspaceId: 'ws-1' })
  const computed = await genvora.generationLogs.createSucceededForSubject('subject-computed')
  assert.ok(computed)
  assert.equal(computed.creditsCost, 1)
  assert.equal(computed.dollarsCost, 0.01)

  succeededSubject(ports, 'subject-failed', {
    status: 'failed',
    hostAssetId: 'asset-failed',
    workspaceId: 'ws-1',
  })
  const failedLog = await genvora.generationLogs.createSucceededForSubject('subject-failed')
  assert.equal(failedLog, null)

  const accepted = await genvora.providerRequests.recordAccepted({
    subjectId: 'subject-failed',
    provider: 'fal',
    modelId: 'fal-ai/imageutils/rembg',
    requestId: 'req-failed',
    gatewayRequestId: 'gw-failed',
    chunkIndex: 0,
  })
  assert.equal(accepted.status, 'accepted')
  const failedRequest = await genvora.providerRequests.markFailed(accepted.id, {
    code: 'provider_error',
    message: `Fal rejected the call fal_key=${FAL_KEY} token=${WEBHOOK_TOKEN} model fal-ai/imageutils/rembg`,
  })
  assert.equal(failedRequest.status, 'failed')
  assert.equal(failedRequest.modelId, 'fal-ai/imageutils/rembg')
  assert.equal(failedRequest.errorMessage?.includes(FAL_KEY), false)
  assert.equal(failedRequest.errorMessage?.includes(WEBHOOK_TOKEN), false)
  assert.equal(failedRequest.errorMessage?.includes('fal-ai/imageutils/rembg'), true)
  assert.equal((failedRequest.errorMessage ?? '').length <= 500, true)

  await ports.billing.refund({ accountId: 'acct-1', idempotencyKey: 'refund-1', reason: 'provider failed' })

  const page = await genvora.generationLogs.list({ workspaceId: 'ws-1', limit: 20 })
  assert.equal(page.items.some((row) => row.hostAssetId === 'asset-1'), true)
  assert.equal(page.items.filter((row) => row.hostAssetId === 'asset-1').length, 1)
  assert.equal(page.items.some((row) => row.hostAssetId === 'asset-failed'), false)
  assert.equal(page.items.some((row) => row.featureId === 'fal-ai/imageutils/rembg'), false)
  assert.equal(page.items.some((row) => (row.featureLabel ?? '').includes(FAL_KEY)), false)
  assert.equal(page.nextCursor, null)
  const hostAssets = page.items.map((row) => row.hostAssetId)
  assert.equal(hostAssets.filter((id) => id === 'asset-1').length, 1)
  assert.equal(page.items.length, 5)

  await genvora.close()
})

test('migrate on a fresh sqlite file is a no-op the second time', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'genvora-migrate-'))
  const dbPath = path.join(directory, 'genvora.sqlite')
  const databaseUrl = `sqlite:${dbPath}`
  const { genvora } = instance(databaseUrl)
  try {
    const first = await genvora.migrate()
    const second = await genvora.migrate()
    assert.equal(second.appliedAt, first.appliedAt)
    assert.equal(second.applied.length, 2)
    await genvora.generationLogs.createSucceeded({
      workflowId: 'wf-file',
      userId: 'user-file',
      workspaceId: 'ws-file',
      hostAssetId: 'asset-file',
      featureId: 'remove-background',
      creditsCost: 2,
      dollarsCost: 0.02,
    })
    await genvora.generationLogs.createSucceeded({
      workflowId: 'wf-file',
      userId: 'user-file',
      workspaceId: 'ws-file',
      hostAssetId: 'asset-file',
      featureId: 'remove-background',
      creditsCost: 8,
      dollarsCost: 0.08,
    })
    const listed = await genvora.generationLogs.list({ workspaceId: 'ws-file' })
    assert.equal(listed.items.length, 1)
    assert.equal(listed.items[0]?.creditsCost, 2)
    await genvora.close()

    const db = new DatabaseSync(dbPath)
    try {
      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'genvora_%' ORDER BY name")
        .all() as { name: string }[]
      assert.deepEqual(
        tables.map((row) => row.name),
        [
          'genvora_debits',
          'genvora_generation_logs',
          'genvora_provider_requests',
          'genvora_schema_migrations',
          'genvora_split_state',
        ],
      )
      const definitions = db
        .prepare("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL")
        .all() as { sql: string }[]
      for (const row of definitions) {
        assert.equal(row.sql.includes('REFERENCES'), false)
        assert.equal(/payload/i.test(row.sql), false)
      }
      const versions = db.prepare('SELECT version, applied_at FROM genvora_schema_migrations').all() as {
        version: number
        applied_at: string
      }[]
      assert.equal(versions.length, 2)
      assert.equal(versions[0]?.version, 1)
      assert.equal(versions[1]?.version, 2)
      assert.equal(versions[1]?.applied_at, first.appliedAt)
      const logs = db.prepare('SELECT COUNT(*) AS count FROM genvora_generation_logs').get() as { count: number }
      assert.equal(Number(logs.count), 1)
    } finally {
      db.close()
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('genvora migrate against a sqlite file creates tables and a second run is a no-op', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'genvora-cli-migrate-'))
  const dbPath = path.join(directory, 'cli.sqlite')
  const databaseUrl = `sqlite:${dbPath}`
  try {
    const first = spawnSync(process.execPath, [bin, 'migrate', '--database-url', databaseUrl], { encoding: 'utf8' })
    assert.equal(first.status, 0, first.stderr)
    assert.match(first.stdout ?? '', /schema up to date/)
    assert.equal((first.stdout ?? '').includes(databaseUrl), false)
    const db = new DatabaseSync(dbPath)
    const before = db.prepare('SELECT version, applied_at FROM genvora_schema_migrations').all() as {
      version: number
      applied_at: string
    }[]
    db.close()
    assert.equal(before.length, 2)

    const second = spawnSync(process.execPath, [bin, 'migrate', '--database-url', databaseUrl], { encoding: 'utf8' })
    assert.equal(second.status, 0, second.stderr)
    const afterDb = new DatabaseSync(dbPath)
    try {
      const after = afterDb.prepare('SELECT version, applied_at FROM genvora_schema_migrations').all() as {
        version: number
        applied_at: string
      }[]
      assert.deepEqual(after, before)
      const tables = afterDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'genvora_%' ORDER BY name")
        .all() as { name: string }[]
      assert.deepEqual(
        tables.map((row) => row.name),
        [
          'genvora_debits',
          'genvora_generation_logs',
          'genvora_provider_requests',
          'genvora_schema_migrations',
          'genvora_split_state',
        ],
      )
    } finally {
      afterDb.close()
    }

    const bareEnv = { ...process.env }
    delete bareEnv.GENVORA_DATABASE_URL
    const bare = spawnSync(process.execPath, [bin, 'migrate'], { encoding: 'utf8', env: bareEnv })
    assert.equal(bare.status, 1)
    assert.match(bare.stderr ?? '', /DATABASE_URL_MISSING/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
