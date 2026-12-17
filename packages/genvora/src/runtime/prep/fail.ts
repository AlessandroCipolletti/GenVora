import type { BillingPort, GenVoraPorts } from '../../server/ports.js'

export const PREP_FAILED = 'PREP_FAILED'

const TERMINAL = new Set(['succeeded', 'failed', 'canceled', 'cancelled', 'skipped', 'error', 'failure'])

export class PrepFailedError extends Error {
  readonly code = PREP_FAILED

  constructor(message = PREP_FAILED) {
    super(message)
    this.name = 'PrepFailedError'
  }
}

export function isPrepFailed(error: unknown): boolean {
  if (error instanceof PrepFailedError) return true
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === PREP_FAILED
  )
}

export function prepRefundKey(subjectId: string): string {
  return `genvora:debit:${subjectId}`
}

export async function refundPrep(billing: BillingPort, accountId: string, subjectId: string): Promise<void> {
  await billing.refund({
    accountId,
    idempotencyKey: prepRefundKey(subjectId),
    reason: PREP_FAILED,
  })
}

/** Marks the subject failed and refunds the launch debit. Does not call Fal. */
export async function markPrepFailed(ports: GenVoraPorts, subjectId: string, accountId: string): Promise<void> {
  const current = await ports.submissions.get(subjectId)
  if (!TERMINAL.has(current.status.trim().toLowerCase())) {
    await ports.submissions.markStatus(subjectId, 'failed', [{ code: PREP_FAILED, message: PREP_FAILED }])
  }
  await refundPrep(ports.billing, accountId, subjectId)
}
