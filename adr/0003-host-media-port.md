# ADR 0003: Host media port

## Status

Accepted

## Problem

Provider calls need bytes and a place to put the result. Copying the host asset service into GenVora would create a second store.

## Decision

The host implements `media` (resolve, read, probe, temp write, optional transforms) and `ingest`. GenVora does not store assets. Ingest receives a URL, bytes, or text. The host writes that URL into its own pipeline, which may enqueue Filevora. Temp files from `putTemp` are host storage. Account and user ids come from the host session, not the browser body.

## Rejected alternatives

An asset table in GenVora. Trusting `accountId` from a request body.

## Tests

Webhook and prep tests call the ingest port with a URL and do not open an object store.
