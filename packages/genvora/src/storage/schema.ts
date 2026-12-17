export type SchemaDialect = 'sqlite' | 'postgres' | 'mysql'

/** Tables `migrate()` creates. Init prints this list before it writes files. */
export const GENVORA_TABLES = [
  'genvora_schema_migrations',
  'genvora_generation_logs',
  'genvora_provider_requests',
  'genvora_split_state',
  'genvora_debits',
] as const

/**
 * Ordered schema for sqlite and postgres.
 * `dialectSql` rewrites the same statements for mysql.
 * Host ids are strings. There are no foreign keys.
 */
const MIGRATION_SQL = `
CREATE TABLE IF NOT EXISTS genvora_generation_logs (
  id TEXT PRIMARY KEY,
  workflow_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  workspace_id TEXT,
  run_id TEXT,
  host_asset_id TEXT,
  feature_id TEXT NOT NULL,
  feature_label TEXT,
  template_id TEXT,
  credits_cost REAL NOT NULL,
  dollars_cost REAL NOT NULL,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_genvora_generation_logs_host_asset
  ON genvora_generation_logs (host_asset_id)
  WHERE host_asset_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_genvora_generation_logs_workspace
  ON genvora_generation_logs (workspace_id);
CREATE INDEX IF NOT EXISTS idx_genvora_generation_logs_feature
  ON genvora_generation_logs (feature_id);
CREATE INDEX IF NOT EXISTS idx_genvora_generation_logs_user
  ON genvora_generation_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_genvora_generation_logs_created
  ON genvora_generation_logs (created_at);
CREATE TABLE IF NOT EXISTS genvora_provider_requests (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  model_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  gateway_request_id TEXT,
  status TEXT NOT NULL,
  chunk_index INTEGER,
  error_code TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (provider IN ('fal', 'elevenlabs')),
  CHECK (status IN ('accepted', 'succeeded', 'failed'))
);
CREATE INDEX IF NOT EXISTS idx_genvora_provider_requests_subject
  ON genvora_provider_requests (subject_id);
CREATE INDEX IF NOT EXISTS idx_genvora_provider_requests_request
  ON genvora_provider_requests (request_id);
CREATE INDEX IF NOT EXISTS idx_genvora_provider_requests_status
  ON genvora_provider_requests (status);
CREATE TABLE IF NOT EXISTS genvora_split_state (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL UNIQUE,
  total_chunks INTEGER NOT NULL,
  completed_chunks INTEGER NOT NULL DEFAULT 0,
  received_chunk_urls TEXT NOT NULL,
  chunk_retry_counts TEXT,
  request_id_to_chunk_index TEXT,
  chunk_errors TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`

const VERSION_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS genvora_schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);
`

const HOST_ASSET_UNIQUE =
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_genvora_generation_logs_host_asset ON genvora_generation_logs (host_asset_id) WHERE host_asset_id IS NOT NULL'

const HOST_ASSET_UNIQUE_MYSQL =
  'CREATE UNIQUE INDEX idx_genvora_generation_logs_host_asset ON genvora_generation_logs (host_asset_id)'

export function dialectSql(sql: string, dialect: SchemaDialect): string {
  const compact = sql.replace(/\s+/g, ' ').trim()
  if (dialect === 'sqlite' || dialect === 'postgres') {
    return `${compact}\n`
  }
  return `${compact
    .replace(HOST_ASSET_UNIQUE, HOST_ASSET_UNIQUE_MYSQL)
    .replace(/CREATE UNIQUE INDEX IF NOT EXISTS/g, 'CREATE UNIQUE INDEX')
    .replace(/CREATE INDEX IF NOT EXISTS/g, 'CREATE INDEX')
    .replace(/\bid TEXT PRIMARY KEY\b/g, 'id VARCHAR(64) PRIMARY KEY')
    .replace(/\bsubject_id TEXT NOT NULL UNIQUE\b/g, 'subject_id VARCHAR(191) NOT NULL UNIQUE')
    .replace(/\bsubject_id TEXT NOT NULL\b/g, 'subject_id VARCHAR(191) NOT NULL')
    .replace(/\bhost_asset_id TEXT\b/g, 'host_asset_id VARCHAR(191)')
    .replace(/\bworkflow_id TEXT NOT NULL\b/g, 'workflow_id VARCHAR(191) NOT NULL')
    .replace(/\buser_id TEXT NOT NULL\b/g, 'user_id VARCHAR(191) NOT NULL')
    .replace(/\bworkspace_id TEXT\b/g, 'workspace_id VARCHAR(191)')
    .replace(/\bfeature_id TEXT NOT NULL\b/g, 'feature_id VARCHAR(191) NOT NULL')
    .replace(/\bprovider TEXT NOT NULL\b/g, 'provider VARCHAR(32) NOT NULL')
    .replace(/\bmodel_id TEXT NOT NULL\b/g, 'model_id VARCHAR(191) NOT NULL')
    .replace(/\brequest_id TEXT NOT NULL\b/g, 'request_id VARCHAR(191) NOT NULL')
    .replace(/\bstatus TEXT NOT NULL\b/g, 'status VARCHAR(32) NOT NULL')
    .replace(/\bcreated_at TEXT NOT NULL\b/g, 'created_at VARCHAR(40) NOT NULL')
    .replace(/\bupdated_at TEXT NOT NULL\b/g, 'updated_at VARCHAR(40) NOT NULL')}\n`
}

export function versionTableSql(dialect: SchemaDialect): string {
  return dialectSql(VERSION_TABLE_SQL, dialect)
}

export function migrationSql(dialect: SchemaDialect): string {
  return dialectSql(MIGRATION_SQL, dialect)
}

/**
 * Adds the launch-debit table and the provider-request debit columns.
 * Version 1 stays as first shipped. Existing databases pick this up as version 2.
 */
const DEBIT_SQL = `
ALTER TABLE genvora_provider_requests ADD COLUMN debit_idempotency_key TEXT;
ALTER TABLE genvora_provider_requests ADD COLUMN metadata TEXT;
CREATE TABLE IF NOT EXISTS genvora_debits (
  subject_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  credits INTEGER NOT NULL,
  dollars REAL NOT NULL,
  snapshot TEXT,
  refunded_at TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_genvora_debits_idempotency
  ON genvora_debits (idempotency_key);
`

export function debitMigrationSql(dialect: SchemaDialect): string {
  const sql = dialectSql(DEBIT_SQL, dialect)
  if (dialect !== 'mysql') return sql
  return sql
    .replace(/debit_idempotency_key TEXT/g, 'debit_idempotency_key VARCHAR(191)')
    .replace(/idempotency_key TEXT NOT NULL/g, 'idempotency_key VARCHAR(191) NOT NULL')
    .replace(/subject_id TEXT PRIMARY KEY/g, 'subject_id VARCHAR(191) PRIMARY KEY')
}
