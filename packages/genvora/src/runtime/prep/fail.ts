import { refundRecordedDebit, debitKey } from '../billing.js'
import type { BillingPort, GenVoraPorts } from '../../server/ports.js'
import type { GenVoraStorage } from '../../storage/session.js'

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
  return debitKey(subjectId)
}

export async function refundPrep(billing: BillingPort, accountId: string, subjectId: string): Promise<void> {
  await billing.refund({
    accountId,
    idempotencyKey: prepRefundKey(subjectId),
    reason: PREP_FAILED,
  })
}

/**
 * Refunds the stored launch debit, then marks the subject failed.
 * A stored row sends that credit amount. A second call is a no-op.
 * When storage cannot be opened, the port is still called with the debit key.
 * Does not call Fal and does not write a generation log.
 */
export async function markPrepFailed(
  ports: GenVoraPorts,
  subjectId: string,
  accountId: string,
  openStorage?: () => Promise<GenVoraStorage>,
): Promise<void> {
  let store: GenVoraStorage | null = null
  if (openStorage) {
    try {
      store = await openStorage()
    } catch {
      store = null
    }
  }
  const opened = store
  if (opened) {
    await refundRecordedDebit({
      subjectId,
      accountId,
      reason: PREP_FAILED,
      billing: ports.billing,
      debits: {
        findDebit: (id) => opened.debits.get(id),
        markDebitRefunded: (id) => opened.debits.markRefunded(id),
      },
    })
  } else {
    await refundPrep(ports.billing, accountId, subjectId)
  }
  const current = await ports.submissions.get(subjectId)
  if (!TERMINAL.has(current.status.trim().toLowerCase())) {
    await ports.submissions.markStatus(subjectId, 'failed', [{ code: PREP_FAILED, message: PREP_FAILED }])
  }
}
