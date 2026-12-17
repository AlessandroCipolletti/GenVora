import type { SqlDriver } from './driver.js'
import { debitMigrationSql, migrationSql, versionTableSql, type SchemaDialect } from './schema.js'
import { isMissingTable } from './sql-errors.js'
import type { AppliedMigration, MigrationStatus } from './types.js'

export const LATEST_SCHEMA_VERSION = 2

const MIGRATIONS: { version: number; sql: (dialect: SchemaDialect) => string }[] = [
  { version: 1, sql: migrationSql },
  { version: 2, sql: debitMigrationSql },
]

function nowIso(): string {
  return new Date().toISOString()
}

async function readApplied(db: SqlDriver): Promise<AppliedMigration[]> {
  try {
    const rows = await db.all<{ version: number; applied_at: string }>(
      'SELECT version, applied_at FROM genvora_schema_migrations ORDER BY version ASC',
    )
    return rows.map((row) => ({ version: Number(row.version), appliedAt: String(row.applied_at) }))
  } catch (error) {
    if (isMissingTable(error)) return []
    throw error
  }
}

export function statusFrom(applied: readonly AppliedMigration[]): MigrationStatus {
  const latest = applied.length > 0 ? applied[applied.length - 1] : undefined
  const have = new Set(applied.map((row) => row.version))
  const pending = MIGRATIONS.map((migration) => migration.version).filter((version) => !have.has(version))
  return {
    version: latest?.version ?? 0,
    latestVersion: LATEST_SCHEMA_VERSION,
    appliedAt: latest?.appliedAt ?? null,
    pending,
    migrated: pending.length === 0,
    applied: [...applied],
  }
}

export async function readMigrationStatus(db: SqlDriver): Promise<MigrationStatus> {
  return statusFrom(await readApplied(db))
}

export async function runMigrations(db: SqlDriver): Promise<MigrationStatus> {
  await db.exec(versionTableSql(db.dialect))
  const applied = await readApplied(db)
  const have = new Set(applied.map((row) => row.version))
  for (const migration of MIGRATIONS) {
    if (have.has(migration.version)) continue
    const appliedAt = nowIso()
    await db.exec(migration.sql(db.dialect))
    await db.run('INSERT INTO genvora_schema_migrations (version, applied_at) VALUES (?, ?)', [
      migration.version,
      appliedAt,
    ])
    applied.push({ version: migration.version, appliedAt })
    have.add(migration.version)
  }
  return statusFrom(applied)
}
