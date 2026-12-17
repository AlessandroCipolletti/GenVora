# ADR 0001: Scope

## Status

Accepted

## Problem

A host that already generates with Fal and ElevenLabs needs a library for the registry, webhooks, and logs. A hosted control plane, a GenVora account, or an asset store would duplicate the host.

## Decision

GenVora is a headless TypeScript SDK. It has no hosted control plane and no GenVora account. It submits Fal and ElevenLabs work, records generation logs, and returns provider output through the ingest port. The host owns users, sessions, assets, and billing. LLM chat nodes, a voice catalog, and local-only edits stay in the host.

## Rejected alternatives

A GenVora cloud, GenVora accounts, and storing object bytes inside the SDK.

## Tests

`hostedControlPlane` is `unsupported` in `capabilities.json`. `needs_account` is false in `genvora.integration.json`.
