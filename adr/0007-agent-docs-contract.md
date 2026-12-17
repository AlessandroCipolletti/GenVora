# ADR 0007: Agent docs contract

## Status

Accepted

## Problem

An agent with only this repository has to install GenVora, see what it will not do, and stop before it invents an asset store or a second Redis. Prose that drifts from tests will be trusted by mistake.

## Decision

`llms.txt` is the index. It links capabilities, the skill, quickstart, host integration, coexistence, limitations, and errors. Capabilities and tests win over prose. `docs/agents/capabilities.json` and `packages/genvora/capabilities.json` stay identical. A feature is `tested` only when an allowlisted test file covers it. `pnpm manifest:check` fails when the copies differ or when `llms.txt` drops host integration, limitations, coexistence, or the skill.

The skill is nine steps: read capabilities, confirm services, `init --dry-run`, `init --apply` without overwriting, migrate, mount the handler and the four ports, start `genvora worker`, require `doctor --json`, then list human steps. Step 9 names the Fal key, the ElevenLabs key, parent `WEBHOOK_BASE_URL` or `NGROK_AUTHTOKEN` plus `ENABLE_NGROK`, and Payvora account mapping. It does not tell the user to start a second ngrok.

`genvora doctor --json` reports database, redis, ffmpeg, webhook base URL (`public`, `reused`, `skipped`, or `missing`), and mock Fal. It never prints `NGROK_AUTHTOKEN`, `FAL_KEY`, `ELEVENLABS_API_KEY`, `WEBHOOK_SECRET`, or a database password. `genvora mcp` exposes only `manifest_lookup`, `doctor`, and `feature_lookup`.

Shared Redis and the queue name `genvora` stay as in ADR 0006.

## Rejected alternatives

A docs site that contradicts the capability file. A doctor that prints the ngrok authtoken. An MCP tool that submits a generation.

## Tests

`packages/genvora/test/agent-surface.test.ts` runs `init --dry-run --json` in `examples/node-sqlite` and checks doctor JSON. `scripts/manifest-check.mjs` checks the capability copies and the `llms.txt` links.
