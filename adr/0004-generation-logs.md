# ADR 0004: Generation logs

## Status

Accepted

## Problem

The host needs a record of a successful generation: feature, user, credits, and time. Provider error text can contain secrets if it is stored raw.

## Decision

`genvora_generation_logs` stores one success row. Credits on that row are the stored debit, not a price computed again later. Provider requests live in `genvora_provider_requests`. Error codes and messages are redacted before insert. Failed prep and failed provider calls do not write a success log. Logs are queried by workspace id. GenVora does not invent users.

## Rejected alternatives

A log row for every failed attempt. Storing raw provider payloads that may contain keys.

## Tests

`packages/genvora/test/storage.test.ts` creates, replays, and lists generation logs.
