import { randomUUID } from 'node:crypto'
import { debitRequestMetadata, readDebit } from './debits.js'
import type { SqlDriver } from './driver.js'
import { GenVoraStorageError } from './errors.js'
import { redactErrorCode, redactErrorMessage } from './redact.js'
import type { ProviderName, ProviderRequest, ProviderRequestError, RecordAcceptedInput } from './types.js'

const REQUEST_COLUMNS = `id, subject_id, provider, model_id, request_id, gateway_request_id, status, chunk_index, error_code, error_message, debit_idempotency_key, metadata, created_at, updated_at`

type RequestRow = {
  id: string
  subject_id: string
  provider: string
  model_id: string
  request_id: string
  gateway_request_id: string | null
  status: string
  chunk_index: number | null
  error_code: string | null
  error_message: string | null
  debit_idempotency_key: string | null
  metadata: string | null
  created_at: string
  updated_at: string
}

function parseMetadata(value: string | null): Record<string, unknown> | null {
  if (value == null || value.trim().length === 0) return null
  try {
    const parsed = JSON.parse(value) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}

function requiredText(value: string, field: string): string {
  const trimmed = value.trim()
  if (!trimmed) throw new GenVoraStorageError('INVALID_INPUT', `${field} is required`)
  return trimmed
}

function optionalText(value: string | null | undefined): string | null {
  if (value == null) return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function mapRequest(row: RequestRow): ProviderRequest {
  const provider = row.provider === 'elevenlabs' ? 'elevenlabs' : 'fal'
  const status = row.status === 'succeeded' || row.status === 'failed' ? row.status : 'accepted'
  return {
    id: String(row.id),
    subjectId: String(row.subject_id),
    provider,
    modelId: String(row.model_id),
    requestId: String(row.request_id),
    gatewayRequestId:
      row.gateway_request_id === null || row.gateway_request_id === undefined
        ? null
        : String(row.gateway_request_id),
    status,
    chunkIndex: row.chunk_index === null || row.chunk_index === undefined ? null : Number(row.chunk_index),
    errorCode: row.error_code === null || row.error_code === undefined ? null : String(row.error_code),
    errorMessage: row.error_message === null || row.error_message === undefined ? null : String(row.error_message),
    debitIdempotencyKey:
      row.debit_idempotency_key === null || row.debit_idempotency_key === undefined
        ? null
        : String(row.debit_idempotency_key),
    metadata: parseMetadata(row.metadata),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }
}

function providerName(value: string): ProviderName {
  if (value !== 'fal' && value !== 'elevenlabs') {
    throw new GenVoraStorageError('INVALID_INPUT', 'provider must be fal or elevenlabs')
  }
  return value
}

function chunkIndex(value: number | null | undefined): number | null {
  if (value === undefined || value === null) return null
  if (!Number.isInteger(value) || value < 0) {
    throw new GenVoraStorageError('INVALID_INPUT', 'chunkIndex must be a non-negative integer')
  }
  return value
}

async function selectById(db: SqlDriver, id: string): Promise<ProviderRequest | undefined> {
  const row = await db.get<RequestRow>(
    `SELECT ${REQUEST_COLUMNS} FROM genvora_provider_requests WHERE id = ?`,
    [id],
  )
  return row ? mapRequest(row) : undefined
}

export type ProviderRequestStore = {
  recordAccepted(input: RecordAcceptedInput): Promise<ProviderRequest>
  findByRequestIds(subjectId: string, requestIds: readonly string[]): Promise<ProviderRequest | null>
  markSucceeded(id: string): Promise<ProviderRequest>
  markFailed(id: string, error?: ProviderRequestError): Promise<ProviderRequest>
}

export function createProviderRequestStore(input: { db: () => Promise<SqlDriver> }): ProviderRequestStore {
  return {
    async recordAccepted(entry) {
      const now = new Date().toISOString()
      const id = randomUUID()
      const db = await input.db()
      const subjectId = requiredText(entry.subjectId, 'subjectId')
      const debit = await readDebit(db, subjectId)
      const metadata = debit ? JSON.stringify(debitRequestMetadata(debit)) : null
      await db.run(
        `INSERT INTO genvora_provider_requests (
          id, subject_id, provider, model_id, request_id, gateway_request_id, status, chunk_index, error_code, error_message, debit_idempotency_key, metadata, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'accepted', ?, NULL, NULL, ?, ?, ?, ?)`,
        [
          id,
          subjectId,
          providerName(entry.provider),
          requiredText(entry.modelId, 'modelId'),
          requiredText(entry.requestId, 'requestId'),
          optionalText(entry.gatewayRequestId),
          chunkIndex(entry.chunkIndex),
          debit?.idempotencyKey ?? null,
          metadata,
          now,
          now,
        ],
      )
      const stored = await selectById(db, id)
      if (!stored) throw new GenVoraStorageError('REQUEST_NOT_STORED', 'Provider request was not stored')
      return stored
    },

    async findByRequestIds(subjectId, requestIds) {
      const ids = [...new Set(requestIds.map((value) => value.trim()).filter((value) => value.length > 0))]
      if (ids.length === 0) return null
      const db = await input.db()
      const clauses: string[] = []
      const params: unknown[] = [requiredText(subjectId, 'subjectId')]
      for (const id of ids) {
        clauses.push('request_id = ? OR gateway_request_id = ?')
        params.push(id, id)
      }
      const row = await db.get<RequestRow>(
        `SELECT ${REQUEST_COLUMNS} FROM genvora_provider_requests
         WHERE subject_id = ? AND (${clauses.join(' OR ')})
         ORDER BY updated_at DESC
         LIMIT 1`,
        params,
      )
      return row ? mapRequest(row) : null
    },

    async markSucceeded(id) {
      const requestId = requiredText(id, 'id')
      const db = await input.db()
      const updatedAt = new Date().toISOString()
      await db.run(
        `UPDATE genvora_provider_requests
         SET status = 'succeeded', error_code = NULL, error_message = NULL, updated_at = ?
         WHERE id = ?`,
        [updatedAt, requestId],
      )
      const stored = await selectById(db, requestId)
      if (!stored || stored.status !== 'succeeded') {
        throw new GenVoraStorageError('PROVIDER_REQUEST_NOT_FOUND', 'Provider request was not found')
      }
      return stored
    },

    async markFailed(id, error) {
      const requestId = requiredText(id, 'id')
      const db = await input.db()
      const updatedAt = new Date().toISOString()
      await db.run(
        `UPDATE genvora_provider_requests
         SET status = 'failed', error_code = ?, error_message = ?, updated_at = ?
         WHERE id = ?`,
        [redactErrorCode(error?.code), redactErrorMessage(error?.message), updatedAt, requestId],
      )
      const stored = await selectById(db, requestId)
      if (!stored || stored.status !== 'failed') {
        throw new GenVoraStorageError('PROVIDER_REQUEST_NOT_FOUND', 'Provider request was not found')
      }
      return stored
    },
  }
}
