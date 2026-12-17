import { openDriver, type SqlDriver } from './driver.js'
import { GenVoraStorageError } from './errors.js'
import { runMigrations } from './migrations.js'

export async function migrateCli(databaseUrl: string): Promise<number> {
  let db: SqlDriver | undefined
  try {
    db = await openDriver(databaseUrl)
    await runMigrations(db)
    process.stdout.write('genvora: schema up to date\n')
    return 0
  } catch (error) {
    const code = error instanceof GenVoraStorageError ? error.code : 'MIGRATE_FAILED'
    process.stderr.write(`genvora: migrate failed: ${code}\n`)
    return 1
  } finally {
    if (db) await db.close()
  }
}
