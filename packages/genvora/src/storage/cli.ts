import { openDriver, type SqlDriver } from './driver.js'
import { GenVoraStorageError } from './errors.js'
import { readMigrationStatus, runMigrations } from './migrations.js'
import type { MigrationStatus } from './types.js'

export async function migrateCli(databaseUrl: string, json = false): Promise<number> {
  return withDriver(databaseUrl, json, async (db) => {
    const status = await runMigrations(db)
    writeStatus(status, json, 'genvora: schema up to date\n')
    return 0
  })
}

export async function migrateStatusCli(databaseUrl: string, json = false): Promise<number> {
  return withDriver(databaseUrl, json, async (db) => {
    const status = await readMigrationStatus(db)
    const pending = status.pending.length > 0 ? status.pending.join(',') : 'none'
    writeStatus(status, json, `genvora: schema version ${status.version} of ${status.latestVersion}; pending ${pending}\n`)
    return 0
  })
}

async function withDriver(
  databaseUrl: string,
  json: boolean,
  run: (db: SqlDriver) => Promise<number>,
): Promise<number> {
  let db: SqlDriver | undefined
  try {
    db = await openDriver(databaseUrl)
    return await run(db)
  } catch (error) {
    const code = error instanceof GenVoraStorageError ? error.code : 'MIGRATE_FAILED'
    if (json) process.stdout.write(`${JSON.stringify({ ok: false, code })}\n`)
    else process.stderr.write(`genvora: migrate failed: ${code}\n`)
    return 1
  } finally {
    if (db) await db.close()
  }
}

function writeStatus(status: MigrationStatus, json: boolean, line: string): void {
  if (json) {
    process.stdout.write(`${JSON.stringify({ ok: true, ...status })}\n`)
    return
  }
  process.stdout.write(line)
}
