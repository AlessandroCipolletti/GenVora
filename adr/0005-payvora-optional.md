# ADR 0005: Payvora optional

## Status

Accepted

## Problem

Some hosts debit credits through Payvora. Others debit their own ledger. Making Payvora required would force Stripe into every install.

## Decision

Billing is a port: `tryDebitWithAutoTopUp` and `refund`. A host without Payvora implements the port. A host with Payvora passes `createPayvoraBillingPort` from `genvora/payvora`. That entry does not import `payvora`, and `payvora` is not a dependency. GenVora does not sell plans, store a balance, or talk to Stripe. `INSUFFICIENT_CREDITS` is the rejection code. The Payvora account id is the submission `accountId` from the host session.

## Rejected alternatives

A required `payvora` dependency. Stripe Checkout inside GenVora.

## Tests

`packages/genvora/test/payvora-billing.test.ts` and `packages/genvora/test/billing.test.ts`.
