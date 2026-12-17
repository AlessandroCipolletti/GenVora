import { randomUUID } from 'node:crypto'
import { roundCredits, roundDollars } from '../registry/creditsMath.js'
import { costInCredits, costInDollars, getFeature } from '../registry/index.js'
import { readDebit } from './debits.js'
import type { GenVoraPorts } from '../server/ports.js'
import type { SqlDriver } from './driver.js'
import { GenVoraStorageError } from './errors.js'
import { isUniqueViolation } from './sql-errors.js'
import type {
  CreateSucceededLogInput,
  GenerationLog,
  GenerationLogPage,
  ListGenerationLogsQuery,
  SucceededForSubjectOptions,
} from './types.js'

const FAILED_STATUSES = new Set(['failed', 'error', 'failure', 'cancelled', 'canceled'])

const LOG_COLUMNS = `id, workflow_id, user_id, workspace_id, run_id, host_asset_id, feature_id, feature_label, template_id, credits_cost, dollars_cost, created_at`

type LogRow = {
  id: string
  workflow_id: string
  user_id: string
  workspace_id: string | null
  run_id: string | null
  host_asset_id: string | null
  feature_id: string
  feature_label: string | null
  template_id: string | null
  credits_cost: number
  dollars_cost: number
  created_at: string
}

function mapLog(row: LogRow): GenerationLog {
  return {
    id: String(row.id),
    workflowId: String(row.workflow_id),
    userId: String(row.user_id),
    workspaceId: row.workspace_id === null || row.workspace_id === undefined ? null : String(row.workspace_id),
    runId: row.run_id === null || row.run_id === undefined ? null : String(row.run_id),
    hostAssetId: row.host_asset_id === null || row.host_asset_id === undefined ? null : String(row.host_asset_id),
    featureId: String(row.feature_id),
    featureLabel: row.feature_label === null || row.feature_label === undefined ? null : String(row.feature_label),
    templateId: row.template_id === null || row.template_id === undefined ? null : String(row.template_id),
    creditsCost: roundCredits(Number(row.credits_cost)),
    dollarsCost: roundDollars(Number(row.dollars_cost)),
    createdAt: String(row.created_at),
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

function finiteNumber(value: number, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new GenVoraStorageError('INVALID_INPUT', `${field} must be a finite number`)
  }
  return value
}

function pageLimit(value: number | undefined): number {
  if (value === undefined) return 50
  if (!Number.isInteger(value) || value < 1 || value > 100) {
    throw new GenVoraStorageError('INVALID_INPUT', 'limit must be an integer from 1 to 100')
  }
  return value
}

function encodeCursor(row: GenerationLog): string {
  return Buffer.from(`${row.createdAt}\n${row.id}`, 'utf8').toString('base64url')
}

function decodeCursor(cursor: string): { createdAt: string; id: string } {
  try {
    const text = Buffer.from(cursor, 'base64url').toString('utf8')
    const splitAt = text.indexOf('\n')
    if (splitAt <= 0 || splitAt === text.length - 1) {
      throw new Error('invalid')
    }
    return { createdAt: text.slice(0, splitAt), id: text.slice(splitAt + 1) }
  } catch {
    throw new GenVoraStorageError('INVALID_CURSOR', 'cursor is not valid')
  }
}

async function selectById(db: SqlDriver, id: string): Promise<GenerationLog | undefined> {
  const row = await db.get<LogRow>(`SELECT ${LOG_COLUMNS} FROM genvora_generation_logs WHERE id = ?`, [id])
  return row ? mapLog(row) : undefined
}

async function selectByHostAsset(db: SqlDriver, hostAssetId: string): Promise<GenerationLog | undefined> {
  const row = await db.get<LogRow>(
    `SELECT ${LOG_COLUMNS} FROM genvora_generation_logs WHERE host_asset_id = ?`,
    [hostAssetId],
  )
  return row ? mapLog(row) : undefined
}

export type GenerationLogStore = {
  createSucceeded(input: CreateSucceededLogInput): Promise<GenerationLog>
  createSucceededForSubject(
    subjectId: string,
    options?: SucceededForSubjectOptions,
  ): Promise<GenerationLog | null>
  list(query: ListGenerationLogsQuery): Promise<GenerationLogPage>
}

export function createGenerationLogStore(input: {
  db: () => Promise<SqlDriver>
  ports: GenVoraPorts
}): GenerationLogStore {
  return {
    async createSucceeded(entry) {
      const workflowId = requiredText(entry.workflowId, 'workflowId')
      const userId = requiredText(entry.userId, 'userId')
      const featureId = requiredText(entry.featureId, 'featureId')
      const creditsCost = roundCredits(finiteNumber(entry.creditsCost, 'creditsCost'))
      const dollarsCost = roundDollars(finiteNumber(entry.dollarsCost, 'dollarsCost'))
      const hostAssetId = optionalText(entry.hostAssetId)
      const id = randomUUID()
      const createdAt = new Date().toISOString()
      const db = await input.db()
      return db.transaction(async () => {
        if (hostAssetId) {
          const existing = await selectByHostAsset(db, hostAssetId)
          if (existing) return existing
        }
        try {
          await db.run(
            `INSERT INTO genvora_generation_logs (
              id, workflow_id, user_id, workspace_id, run_id, host_asset_id, feature_id, feature_label, template_id, credits_cost, dollars_cost, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              workflowId,
              userId,
              optionalText(entry.workspaceId),
              optionalText(entry.runId),
              hostAssetId,
              featureId,
              optionalText(entry.featureLabel),
              optionalText(entry.templateId),
              creditsCost,
              dollarsCost,
              createdAt,
            ],
          )
        } catch (error) {
          if (!hostAssetId || !isUniqueViolation(error)) throw error
          const existing = await selectByHostAsset(db, hostAssetId)
          if (!existing) throw error
          return existing
        }
        const created = await selectById(db, id)
        if (!created) throw new GenVoraStorageError('LOG_NOT_STORED', 'Generation log was not stored')
        return created
      })
    },

    async createSucceededForSubject(subjectId, options) {
      const id = requiredText(subjectId, 'subjectId')
      const context = await Promise.resolve(input.ports.submissions.get(id))
      if (FAILED_STATUSES.has(context.status.trim().toLowerCase())) return null
      const featureId = optionalText(options?.featureId) ?? requiredText(context.featureId, 'featureId')
      const feature = getFeature(featureId)
      const generationInput = context.input === undefined ? {} : context.input
      const db = await input.db()
      const debit = await readDebit(db, id)
      const creditsCost =
        options?.creditsCost !== undefined
          ? options.creditsCost
          : debit
            ? debit.credits
            : costInCredits(featureId, generationInput)
      const dollarsCost =
        options?.dollarsCost !== undefined
          ? options.dollarsCost
          : debit
            ? debit.dollars
            : costInDollars(featureId, generationInput)
      const workspaceId = optionalText(context.workspaceId)
      const workflowId =
        optionalText(context.workflowId) ?? (workspaceId ? `direct-${workspaceId}` : `direct-${id}`)
      const featureLabel =
        options?.featureLabel !== undefined ? options.featureLabel : (feature?.displayName ?? null)
      return this.createSucceeded({
        workflowId,
        userId: requiredText(context.userId, 'userId'),
        workspaceId,
        runId: context.runId,
        hostAssetId: context.hostAssetId,
        featureId,
        featureLabel,
        templateId: options?.templateId,
        creditsCost,
        dollarsCost,
      })
    },

    async list(query) {
      const workspaceId = requiredText(query.workspaceId, 'workspaceId')
      const limit = pageLimit(query.limit)
      const cursor = query.cursor === undefined ? undefined : decodeCursor(query.cursor)
      const db = await input.db()
      const rows = cursor
        ? await db.all<LogRow>(
            `SELECT ${LOG_COLUMNS} FROM genvora_generation_logs
             WHERE workspace_id = ?
               AND (created_at < ? OR (created_at = ? AND id < ?))
             ORDER BY created_at DESC, id DESC
             LIMIT ?`,
            [workspaceId, cursor.createdAt, cursor.createdAt, cursor.id, limit + 1],
          )
        : await db.all<LogRow>(
            `SELECT ${LOG_COLUMNS} FROM genvora_generation_logs
             WHERE workspace_id = ?
             ORDER BY created_at DESC, id DESC
             LIMIT ?`,
            [workspaceId, limit + 1],
          )
      const page = rows.slice(0, limit).map((row) => mapLog(row))
      const last = page.length === limit && rows.length > limit ? page[page.length - 1] : undefined
      return {
        items: page,
        nextCursor: last ? encodeCursor(last) : null,
      }
    },
  }
}
