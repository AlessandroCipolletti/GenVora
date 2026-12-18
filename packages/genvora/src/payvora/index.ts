import type { BillingDebitResult, BillingPort, BillingRefundInput } from '../server/ports.js'
import { INSUFFICIENT_CREDITS } from '../server/ports.js'
import { PACKAGE_VERSION } from '../version.js'

export { PACKAGE_VERSION }

/**
 * The credit methods GenVora calls. The host passes its Payvora instance.
 * This module does not import payvora, so the package loads when payvora is not installed.
 */
export type PayvoraCreditsClient = {
  tryDebitWithAutoTopUp(input: {
    accountId: string
    amount: number
    reason: string
    idempotencyKey: string
    metadata?: Record<string, unknown>
  }): Promise<unknown>
  refund(input: {
    accountId: string
    amount: number
    reason: string
    idempotencyKey: string
    originalDebitKey?: string
  }): Promise<unknown>
}

export type PayvoraBillingClient = {
  credits: PayvoraCreditsClient
}

export type PayvoraBillingPortOptions = {
  payvora: PayvoraBillingClient
  /** Defaults to identity. A host can pass its workspace id through unchanged. */
  mapAccountId?: (accountId: string) => string
}

const DEBIT_REASON = 'genvora'

/**
 * BillingPort over Payvora credits.
 * Debit key is `genvora:debit:{subjectId}`. Refund reverses that debit and does not delete ledger rows.
 */
export function createPayvoraBillingPort(options: PayvoraBillingPortOptions): BillingPort {
  const mapAccountId = options.mapAccountId ?? ((accountId: string) => accountId)
  return {
    async tryDebitWithAutoTopUp(input) {
      const amount = wholeCredits(input.credits)
      if (amount == null) {
        return { debited: false, insufficient: { code: INSUFFICIENT_CREDITS, pending: false } }
      }
      try {
        const snapshot = await options.payvora.credits.tryDebitWithAutoTopUp({
          accountId: mapAccountId(input.accountId),
          amount,
          reason: DEBIT_REASON,
          idempotencyKey: input.idempotencyKey,
          ...(input.metadata ? { metadata: input.metadata } : {}),
        })
        return { debited: true, snapshot }
      } catch (error) {
        const insufficient = insufficientResult(error)
        if (insufficient) return insufficient
        throw error
      }
    },
    async refund(input: BillingRefundInput) {
      const amount = wholeCredits(input.credits)
      if (amount == null) return
      const originalDebitKey = input.idempotencyKey
      await options.payvora.credits.refund({
        accountId: mapAccountId(input.accountId),
        amount,
        reason: input.reason,
        idempotencyKey: refundKey(originalDebitKey),
        originalDebitKey,
      })
    },
  }
}

function wholeCredits(value: number | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const amount = Math.round(value)
  if (!Number.isSafeInteger(amount) || amount <= 0) return null
  return amount
}

function refundKey(debitKey: string): string {
  return debitKey.startsWith('refund:') ? debitKey : `refund:${debitKey}`
}

function insufficientResult(error: unknown): BillingDebitResult | null {
  const code = payvoraCode(error)
  if (code === 'INSUFFICIENT_CREDITS_RECOVERABLE') {
    return { debited: false, insufficient: { code: INSUFFICIENT_CREDITS, pending: true } }
  }
  if (code === INSUFFICIENT_CREDITS) {
    return { debited: false, insufficient: { code: INSUFFICIENT_CREDITS, pending: false } }
  }
  return null
}

function payvoraCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object' || !('code' in error)) return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' ? code : undefined
}
