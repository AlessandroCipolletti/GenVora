import { randomUUID } from 'node:crypto'
import type { SqlDriver } from './driver.js'
import { GenVoraStorageError } from './errors.js'
import type { SaveSplitStateInput, SplitState } from './types.js'

const SPLIT_COLUMNS = `id, subject_id, total_chunks, completed_chunks, received_chunk_urls, request_id_to_chunk_index`

type SplitRow = {
  id: string
  subject_id: string
  total_chunks: number
  completed_chunks: number
  received_chunk_urls: string
  request_id_to_chunk_index: string | null
}

function requiredText(value: string, field: string): string {
  const trimmed = value.trim()
  if (!trimmed) throw new GenVoraStorageError('INVALID_INPUT', `${field} is required`)
  return trimmed
}

function parseUrls(value: unknown, totalChunks: number): (string | null)[] {
  let parsed: unknown = []
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value) as unknown
    } catch {
      parsed = []
    }
  } else if (Array.isArray(value)) {
    parsed = value
  }
  const urls = Array.isArray(parsed)
    ? parsed.map((item) => (typeof item === 'string' && item.trim().length > 0 ? item.trim() : null))
    : []
  while (urls.length < totalChunks) urls.push(null)
  return urls.slice(0, Math.max(totalChunks, urls.length))
}

function parseIndexMap(value: unknown): Record<string, number> {
  let parsed: unknown = {}
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value) as unknown
    } catch {
      parsed = {}
    }
  } else if (value && typeof value === 'object') {
    parsed = value
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  const map: Record<string, number> = {}
  for (const [key, item] of Object.entries(parsed)) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 0) map[key] = item
  }
  return map
}

function isComplete(urls: readonly (string | null)[], totalChunks: number): boolean {
  if (!Number.isInteger(totalChunks) || totalChunks < 1) return false
  for (let index = 0; index < totalChunks; index += 1) {
    const url = urls[index]
    if (!url) return false
  }
  return true
}

function mapSplit(row: SplitRow): SplitState {
  const totalChunks = Number(row.total_chunks)
  const receivedChunkUrls = parseUrls(row.received_chunk_urls, totalChunks)
  return {
    id: String(row.id),
    subjectId: String(row.subject_id),
    totalChunks,
    completedChunks: Number(row.completed_chunks),
    receivedChunkUrls,
    requestIdToChunkIndex: parseIndexMap(row.request_id_to_chunk_index),
    complete: isComplete(receivedChunkUrls, totalChunks),
  }
}

async function selectBySubject(db: SqlDriver, subjectId: string): Promise<SplitState | null> {
  const row = await db.get<SplitRow>(
    `SELECT ${SPLIT_COLUMNS} FROM genvora_split_state WHERE subject_id = ?`,
    [subjectId],
  )
  return row ? mapSplit(row) : null
}

export type SplitStateStore = {
  get(subjectId: string): Promise<SplitState | null>
  save(input: SaveSplitStateInput): Promise<SplitState>
  recordChunkUrl(subjectId: string, chunkIndex: number, url: string): Promise<SplitState | null>
  assignRequestChunk(subjectId: string, requestId: string, chunkIndex: number): Promise<SplitState | null>
}

export function createSplitStateStore(input: { db: () => Promise<SqlDriver> }): SplitStateStore {
  return {
    async get(subjectId) {
      const db = await input.db()
      return selectBySubject(db, requiredText(subjectId, 'subjectId'))
    },

    async save(entry) {
      const subjectId = requiredText(entry.subjectId, 'subjectId')
      if (!Number.isInteger(entry.totalChunks) || entry.totalChunks < 1) {
        throw new GenVoraStorageError('INVALID_INPUT', 'totalChunks must be a positive integer')
      }
      const db = await input.db()
      const existing = await selectBySubject(db, subjectId)
      if (existing) return existing
      const now = new Date().toISOString()
      const urls = Array.from({ length: entry.totalChunks }, () => null)
      await db.run(
        `INSERT INTO genvora_split_state (
          id, subject_id, total_chunks, completed_chunks, received_chunk_urls, chunk_retry_counts, request_id_to_chunk_index, chunk_errors, created_at, updated_at
        ) VALUES (?, ?, ?, 0, ?, '{}', ?, '{}', ?, ?)`,
        [
          randomUUID(),
          subjectId,
          entry.totalChunks,
          JSON.stringify(urls),
          JSON.stringify(entry.requestIdToChunkIndex ?? {}),
          now,
          now,
        ],
      )
      const stored = await selectBySubject(db, subjectId)
      if (!stored) throw new GenVoraStorageError('SPLIT_NOT_STORED', 'Split state was not stored')
      return stored
    },

    async recordChunkUrl(subjectId, chunkIndex, url) {
      const id = requiredText(subjectId, 'subjectId')
      const mediaUrl = requiredText(url, 'url')
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
        throw new GenVoraStorageError('INVALID_INPUT', 'chunkIndex must be a non-negative integer')
      }
      const db = await input.db()
      const current = await selectBySubject(db, id)
      if (!current) return null
      if (chunkIndex >= current.totalChunks) return current
      const urls = current.receivedChunkUrls.slice()
      while (urls.length < current.totalChunks) urls.push(null)
      urls[chunkIndex] = mediaUrl
      const completed = urls.slice(0, current.totalChunks).filter((item) => item && item.length > 0).length
      const now = new Date().toISOString()
      await db.run(
        `UPDATE genvora_split_state
         SET received_chunk_urls = ?, completed_chunks = ?, updated_at = ?
         WHERE subject_id = ?`,
        [JSON.stringify(urls), completed, now, id],
      )
      return selectBySubject(db, id)
    },

    async assignRequestChunk(subjectId, requestId, chunkIndex) {
      const id = requiredText(subjectId, 'subjectId')
      const request = requiredText(requestId, 'requestId')
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
        throw new GenVoraStorageError('INVALID_INPUT', 'chunkIndex must be a non-negative integer')
      }
      const db = await input.db()
      const current = await selectBySubject(db, id)
      if (!current) return null
      const map = { ...current.requestIdToChunkIndex, [request]: chunkIndex }
      const now = new Date().toISOString()
      await db.run(
        `UPDATE genvora_split_state
         SET request_id_to_chunk_index = ?, updated_at = ?
         WHERE subject_id = ?`,
        [JSON.stringify(map), now, id],
      )
      return selectBySubject(db, id)
    },
  }
}
