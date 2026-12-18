import { roundCredits, roundDollars } from '../registry/creditsMath.js'
import type { GenerationFeatureConfig } from '../registry/types.js'
import {
  INSUFFICIENT_CREDITS,
  type BillingPort,
  type BillingDebitResult,
} from '../server/ports.js'
import type { DebitRecord } from '../storage/types.js'
import type { SaveDebitInput } from '../storage/debits.js'

export function debitKey(subjectId: string): string {
  return `genvora:debit:${subjectId}`
}

export type ChargeOk = { ok: true; credits: number }
export type ChargeRejected = { ok: false; code: string; pending: boolean }
export type ChargeResult = ChargeOk | ChargeRejected

export type DebitLookup = {
  findDebit(subjectId: string): Promise<DebitRecord | null>
  saveDebit(input: SaveDebitInput): Promise<DebitRecord>
  markDebitRefunded(subjectId: string): Promise<void>
}

/**
 * Debits once per subject before enqueue.
 * A stored idempotency key means a replay does not call the port again.
 * A zero registry cost does not call the port and does not open the debit table.
 */
export async function chargeSubmission(args: {
  subjectId: string
  accountId: string
  feature: GenerationFeatureConfig
  input: Record<string, unknown>
  billing: BillingPort
  debits: DebitLookup
}): Promise<ChargeResult> {
  const credits = roundCredits(args.feature.costInCredits(args.input as never))
  if (!(credits > 0)) return { ok: true, credits: 0 }

  const existing = await args.debits.findDebit(args.subjectId)
  if (existing) return { ok: true, credits: existing.credits }

  const dollars = roundDollars(args.feature.costInDollars(args.input as never))
  const idempotencyKey = debitKey(args.subjectId)
  let result: BillingDebitResult
  try {
    result = await args.billing.tryDebitWithAutoTopUp({
      accountId: args.accountId,
      credits,
      idempotencyKey,
      metadata: debitMetadata(args.feature.featureId, args.subjectId, args.input),
    })
  } catch (error) {
    const pending = pendingInsufficient(error)
    if (pending !== null) return { ok: false, code: INSUFFICIENT_CREDITS, pending }
    return { ok: false, code: errorCode(error) ?? 'BILLING_FAILED', pending: false }
  }
  if (!result.debited) {
    return {
      ok: false,
      code: result.insufficient?.code ?? INSUFFICIENT_CREDITS,
      pending: result.insufficient?.pending === true,
    }
  }
  const charged = postedCredits(result.snapshot) ?? credits
  await args.debits.saveDebit({
    subjectId: args.subjectId,
    accountId: args.accountId,
    idempotencyKey,
    credits: charged,
    dollars,
    snapshot: result.snapshot ?? null,
  })
  return { ok: true, credits: charged }
}

/**
 * Refunds a stored launch debit once.
 * A second call is a no-op. When no row exists, the port is called only if `callWithoutRow` is set.
 */
export async function refundRecordedDebit(args: {
  subjectId: string
  accountId: string
  reason: string
  billing: BillingPort
  debits: Pick<DebitLookup, 'findDebit' | 'markDebitRefunded'>
  callWithoutRow?: boolean
}): Promise<void> {
  const row = await args.debits.findDebit(args.subjectId)
  if (row?.refundedAt) return
  if (!row && args.callWithoutRow !== true) return
  await args.billing.refund({
    accountId: args.accountId,
    idempotencyKey: row?.idempotencyKey ?? debitKey(args.subjectId),
    reason: args.reason,
    ...(row ? { credits: row.credits } : {}),
  })
  if (row) await args.debits.markDebitRefunded(args.subjectId)
}

function debitMetadata(
  featureId: string,
  subjectId: string,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const metadata: Record<string, unknown> = { featureId, subjectId }
  const count = input.billableCharacterCount
  if (typeof count === 'number' && Number.isFinite(count)) {
    metadata.billableCharacterCount = Math.max(0, Math.floor(count))
  }
  return metadata
}

function postedCredits(snapshot: unknown): number | undefined {
  if (!snapshot || typeof snapshot !== 'object') return undefined
  const amount = (snapshot as { amount?: unknown }).amount
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0) return undefined
  return amount
}

function pendingInsufficient(error: unknown): boolean | null {
  const code = errorCode(error)
  if (code === 'INSUFFICIENT_CREDITS_RECOVERABLE') return true
  if (code === INSUFFICIENT_CREDITS) {
    return error !== null && typeof error === 'object' && 'pending' in error && error.pending === true
  }
  return null
}

function errorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object' || !('code' in error)) return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' && code.trim().length > 0 ? code : undefined
}
