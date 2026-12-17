# ADR 0002: Registry single source

## Status

Accepted

## Problem

Prices, input limits, and provider routes drift when the host and the SDK each keep a copy. A second list of model ids invites the host to call Fal for a feature the registry already owns.

## Decision

`packages/genvora/src/registry` is the only source of `featureId`, `providerKind`, `executionRoute`, price, and input limits. `genvora features list` prints those three fields from that registry. If a feature id exists, the host submits through GenVora and does not call Fal or ElevenLabs itself. A model that is not in the list is not added ad hoc.

## Rejected alternatives

A second price table in the host. Direct Fal calls beside a listed feature id.

## Tests

`packages/genvora/src/registry/registry.test.ts` lists features and rejects unknown ids with `UNKNOWN_FEATURE`.
