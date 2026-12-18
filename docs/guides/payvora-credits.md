# Payvora credits

GenVora spends credits through `BillingPort`. It does not sell plans, talk to Stripe, or store a balance. A host without Payvora implements the port itself. A host with Payvora uses `createPayvoraBillingPort` from `genvora/payvora` and passes the Payvora instance in. That entry does not import Payvora, and `payvora` is not a package dependency.

## Account id

`tryDebitWithAutoTopUp` sends `mapAccountId(accountId)` as Payvora `accountId`. The default map is identity, so the submission `accountId` is the Payvora account. A host that bills a workspace passes that workspace id as the submission account id.

Auto top-up runs only when that Payvora account already has it enabled. GenVora does not turn it on.

## Idempotency key

The debit key is `genvora:debit:{subjectId}`. Payvora stores it on the credit ledger. The adapter forwards debit `metadata`, including `billableCharacterCount` for text to speech, on that same call. Replaying `submissions.process` for that subject reads `genvora_debits` and does not debit again. The same key is `originalDebitKey` on refund. The refund ledger row uses `refund:genvora:debit:{subjectId}`, so a second failure does not move credits again and does not delete the debit row.

## Success log and refund

Credits are debited before enqueue. The amount is the registry cost after media enrichment (duration and character count). If the provider, prep, or ingest fails before the host receives a file, GenVora refunds that debit once and does not write a generation log. The Payvora ledger is the refund record.

On ingest success, `genvora_generation_logs.credits_cost` is the stored debit, not a price computed again later. The provider request metadata keeps the debit snapshot.

## Example

```ts
import { allProviders } from 'genvora/all'
import { createPayvoraBillingPort } from 'genvora/payvora'
import { createGenVora } from 'genvora/server'
import { createPayvora } from 'payvora/server'

const payvora = createPayvora({ /* host storage and Stripe config */ })
const billing = createPayvoraBillingPort({
  payvora,
  mapAccountId: (workspaceId) => workspaceId,
})

const genvora = createGenVora({
  providers: allProviders,
  ports: { media, submissions, billing, ingest },
})

await genvora.migrate()
await genvora.submissions.process(subjectId)
```
