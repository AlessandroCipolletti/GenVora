import type { SqlDriver } from './driver.js'
import { GenVoraStorageError } from './errors.js'
import { isUniqueViolation } from './sql-errors.js'
import type { DebitRecord } from './types.js'

const DEBIT_COLUMNS = `subject_id, account_id, idempotency_key, credits, dollars, snapshot, refunded_at, created_at`

type DebitRow = {
  subject_id: string
  account_id: string
  idempotency_key: string
  credits: number
  dollars: number
  snapshot: string | null
  refunded_at: string | null
  created_at: string
}

export type SaveDebitInput = {
  subjectId: string
  accountId: string
  idempotencyKey: string
  credits: number
  dollars: number
  snapshot: unknown
}

function requiredText(value: string, field: string): string {
  const trimmed = value.trim()
  if (!trimmed) throw new GenVoraStorageError('INVALID_INPUT', `${field} is required`)
  return trimmed
}

function parseSnapshot(value: string | null): unknown {
  if (value == null || value.trim().length === 0) return null
  try {
    return JSON.parse(value) as unknown
  } catch {
    return null
  }
}

function mapDebit(row: DebitRow): DebitRecord {
  return {
    subjectId: String(row.subject_id),
    accountId: String(row.account_id),
    idempotencyKey: String(row.idempotency_key),
    credits: Number(row.credits),
    dollars: Number(row.dollars),
    snapshot: parseSnapshot(row.snapshot),
    refundedAt: row.refunded_at == null ? null : String(row.refunded_at),
    createdAt: String(row.created_at),
  }
}

export async function readDebit(db: SqlDriver, subjectId: string): Promise<DebitRecord | null> {
  const row = await db.get<DebitRow>(
    `SELECT ${DEBIT_COLUMNS} FROM genvora_debits WHERE subject_id = ?`,
    [requiredText(subjectId, 'subjectId')],
  )
  return row ? mapDebit(row) : null
}

export function debitRequestMetadata(debit: DebitRecord): Record<string, unknown> {
  return {
    idempotencyKey: debit.idempotencyKey,
    credits: debit.credits,
    dollars: debit.dollars,
    snapshot: debit.snapshot,
  }
}

export type DebitStore = {
  get(subjectId: string): Promise<DebitRecord | null>
  save(input: SaveDebitInput): Promise<DebitRecord>
  markRefunded(subjectId: string): Promise<void>
}

export function createDebitStore(input: { db: () => Promise<SqlDriver> }): DebitStore {
  return {
    get(subjectId) {
      return input.db().then((db) => readDebit(db, subjectId))
    },

    async save(entry) {
      const subjectId = requiredText(entry.subjectId, 'subjectId')
      const existing = await readDebit(await input.db(), subjectId)
      if (existing) return existing
      const createdAt = new Date().toISOString()
      const snapshot = entry.snapshot === undefined ? null : JSON.stringify(entry.snapshot)
      const db = await input.db()
      try {
        await db.run(
          `INSERT INTO genvora_debits (
            subject_id, account_id, idempotency_key, credits, dollars, snapshot, refunded_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
          [
            subjectId,
            requiredText(entry.accountId, 'accountId'),
            requiredText(entry.idempotencyKey, 'idempotencyKey'),
            entry.credits,
            entry.dollars,
            snapshot,
            createdAt,
          ],
        )
      } catch (error) {
        if (!isUniqueViolation(error)) throw error
        const raced = await readDebit(db, subjectId)
        if (raced) return raced
        throw error
      }
      const stored = await readDebit(db, subjectId)
      if (!stored) throw new GenVoraStorageError('DEBIT_NOT_STORED', 'Debit was not stored')
      return stored
    },

    async markRefunded(subjectId) {
      const id = requiredText(subjectId, 'subjectId')
      const db = await input.db()
      await db.run(
        `UPDATE genvora_debits SET refunded_at = ? WHERE subject_id = ? AND refunded_at IS NULL`,
        [new Date().toISOString(), id],
      )
    },
  }
}
