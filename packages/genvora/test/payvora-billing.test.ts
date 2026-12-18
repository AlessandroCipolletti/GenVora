import assert from 'node:assert/strict'
import test from 'node:test'
import { INSUFFICIENT_CREDITS } from 'genvora/server'
import { createPayvoraBillingPort } from 'genvora/payvora'

type DebitCall = {
  accountId: string
  amount: number
  reason: string
  idempotencyKey: string
  metadata?: Record<string, unknown>
}

type RefundCall = {
  accountId: string
  amount: number
  reason: string
  idempotencyKey: string
  originalDebitKey?: string
}

test('adapter debits and refunds through a payvora.credits stub', async () => {
  const debits: DebitCall[] = []
  const refunds: RefundCall[] = []
  const credits = {
    async tryDebitWithAutoTopUp(input: DebitCall) {
      debits.push(input)
      return { amount: input.amount, idempotencyKey: input.idempotencyKey, balanceAfter: 40, replayed: false, kind: 'debit' }
    },
    async refund(input: RefundCall) {
      refunds.push(input)
      return { amount: input.amount, idempotencyKey: input.idempotencyKey, replayed: false, kind: 'refund' }
    },
  }
  const port = createPayvoraBillingPort({ payvora: { credits } })
  const debited = await port.tryDebitWithAutoTopUp({
    accountId: 'ws-1',
    credits: 10,
    idempotencyKey: 'genvora:debit:subject-1',
    metadata: { featureId: 'text-to-speech', subjectId: 'subject-1', billableCharacterCount: 5 },
  })
  assert.equal(debited.debited, true)
  assert.equal(debits.length, 1)
  assert.equal(debits[0]?.accountId, 'ws-1')
  assert.equal(debits[0]?.amount, 10)
  assert.equal(debits[0]?.reason, 'genvora')
  assert.equal(debits[0]?.idempotencyKey, 'genvora:debit:subject-1')
  assert.equal(debits[0]?.metadata?.billableCharacterCount, 5)
  assert.equal((debited.snapshot as { kind?: string }).kind, 'debit')

  await port.refund({
    accountId: 'ws-1',
    credits: 10,
    idempotencyKey: 'genvora:debit:subject-1',
    reason: 'PROVIDER_FAILED',
  })
  assert.equal(refunds.length, 1)
  assert.equal(refunds[0]?.accountId, 'ws-1')
  assert.equal(refunds[0]?.amount, 10)
  assert.equal(refunds[0]?.reason, 'PROVIDER_FAILED')
  assert.equal(refunds[0]?.originalDebitKey, 'genvora:debit:subject-1')
  assert.equal(refunds[0]?.idempotencyKey, 'refund:genvora:debit:subject-1')

  const mapped = createPayvoraBillingPort({
    payvora: { credits },
    mapAccountId: (accountId) => `payvora:${accountId}`,
  })
  await mapped.tryDebitWithAutoTopUp({
    accountId: 'ws-1',
    credits: 4,
    idempotencyKey: 'genvora:debit:subject-2',
  })
  assert.equal(debits[1]?.accountId, 'payvora:ws-1')
  assert.equal(debits[1]?.amount, 4)
})

test('adapter turns a recoverable Payvora shortfall into a pending result', async () => {
  const credits = {
    async tryDebitWithAutoTopUp() {
      throw { name: 'PayvoraError', code: 'INSUFFICIENT_CREDITS_RECOVERABLE' }
    },
    async refund() {
      throw new Error('refund should not run')
    },
  }
  const port = createPayvoraBillingPort({ payvora: { credits } })
  const result = await port.tryDebitWithAutoTopUp({
    accountId: 'ws-1',
    credits: 10,
    idempotencyKey: 'genvora:debit:subject-3',
  })
  assert.equal(result.debited, false)
  assert.equal(result.insufficient?.code, INSUFFICIENT_CREDITS)
  assert.equal(result.insufficient?.pending, true)
})
