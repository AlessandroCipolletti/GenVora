export type GenerationLog = {
  id: string
  workflowId: string
  userId: string
  workspaceId: string | null
  runId: string | null
  hostAssetId: string | null
  featureId: string
  featureLabel: string | null
  templateId: string | null
  creditsCost: number
  dollarsCost: number
  createdAt: string
}

export type CreateSucceededLogInput = {
  workflowId: string
  userId: string
  workspaceId?: string | null
  runId?: string | null
  hostAssetId?: string | null
  featureId: string
  featureLabel?: string | null
  templateId?: string | null
  creditsCost: number
  dollarsCost: number
}

export type SucceededForSubjectOptions = {
  featureId?: string
  featureLabel?: string | null
  templateId?: string | null
  creditsCost?: number
  dollarsCost?: number
}

export type ListGenerationLogsQuery = {
  workspaceId: string
  limit?: number
  cursor?: string
}

export type GenerationLogPage = {
  items: GenerationLog[]
  nextCursor: string | null
}

export type ProviderName = 'fal' | 'elevenlabs'

export type ProviderRequestStatus = 'accepted' | 'succeeded' | 'failed'

export type ProviderRequest = {
  id: string
  subjectId: string
  provider: ProviderName
  modelId: string
  requestId: string
  gatewayRequestId: string | null
  status: ProviderRequestStatus
  chunkIndex: number | null
  errorCode: string | null
  errorMessage: string | null
  debitIdempotencyKey: string | null
  /** Debit snapshot copied from genvora_debits when the request is stored. */
  metadata: Record<string, unknown> | null
  createdAt: string
  updatedAt: string
}

export type DebitRecord = {
  subjectId: string
  accountId: string
  idempotencyKey: string
  credits: number
  dollars: number
  snapshot: unknown
  refundedAt: string | null
  createdAt: string
}

export type RecordAcceptedInput = {
  subjectId: string
  provider: ProviderName
  modelId: string
  requestId: string
  gatewayRequestId?: string | null
  chunkIndex?: number | null
}

export type ProviderRequestError = {
  code?: string | null
  message?: string | null
}

export type SplitState = {
  id: string
  subjectId: string
  totalChunks: number
  completedChunks: number
  receivedChunkUrls: (string | null)[]
  requestIdToChunkIndex: Record<string, number>
  complete: boolean
}

export type SaveSplitStateInput = {
  subjectId: string
  totalChunks: number
  requestIdToChunkIndex?: Record<string, number>
}

export type AppliedMigration = {
  version: number
  appliedAt: string
}

export type MigrationStatus = {
  version: number
  latestVersion: number
  appliedAt: string | null
  pending: number[]
  migrated: boolean
  applied: AppliedMigration[]
}
