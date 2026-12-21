---
name: genvora
description: Integrate genvora for Fal.ai and ElevenLabs generation in a host app. Registry, webhooks, logs, and a worker. No GenVora account, no asset store, and no second Redis.
---

# GenVora integration

1. Read `llms.txt` and `docs/agents/capabilities.json`. Do not mark a feature tested unless that file says `tested`. Capabilities and tests win over prose.
2. Confirm the host can provide a database, `REDIS_URL`, and `ffmpeg` on `PATH`. `FAL_KEY`, `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, and `GEMINI_API_KEY` are optional. Confirm a key only for a provider this host will call. Pass that provider from `genvora/fal`, `genvora/elevenlabs`, `genvora/openai`, `genvora/anthropic`, `genvora/gemini`, or `genvora/all`.
3. Run `npx genvora init --dry-run --json`. Show the planned files and `genvora_*` tables before writing.
4. `init --apply` writes a handler stub and env example. Refuse to overwrite unless `--force`.
5. `npx genvora migrate`.
6. Mount `createGenVoraHandler`, or call `handleFalWebhook` from a route the host already owns. Implement the four ports. Submit with `submissions.process` (`submitProviderRequest` is the same call). Tenant and account id come from the host session, not the browser body. Image, video, motion, and extend routers default to `nano-banana-3`, `seedance-2-5`, `kling-motion-v2-6-pro`, and `muse-video-2-extend`. `features list --json` includes `costFunction` (`costInCredits`).
7. Call `jobs.runWorker()` on the `createGenVora` instance that holds the ports. Do not rely on `npx genvora worker` to execute jobs. It exits `WORKER_HOST_REQUIRED`. Do not run FFmpeg in the HTTP process.
8. `npx genvora doctor --json` must report the required checks ok before the agent tells the user it is done.
9. List the human steps still open: a Fal key only if this host calls Fal, an ElevenLabs key only if this host calls ElevenLabs, an OpenAI key only if this host calls OpenAI, parent `WEBHOOK_BASE_URL` or `NGROK_AUTHTOKEN` plus `ENABLE_NGROK` when live Fal needs a public URL, and Payvora account mapping. Any provider key may be omitted. Do not tell the user to run a second ngrok command when the parent already has one.

## What GenVora will not do

Stop before inventing any of these. The same list is in [Stop conditions](references/stop-conditions.md).

- An asset store, object bucket, or Filevora ingest implementation inside GenVora. The ingest port receives the provider URL. The host stores the file.
- A second Redis. Use the host `REDIS_URL`. The queue name is `genvora`, not `filevora` and not `filevora-processing`.
- Stripe plans, a GenVora account, or a hosted control plane.
- A model that is not in `genvora features list`.
- A second ngrok process. Reuse the parent tunnel or set `WEBHOOK_BASE_URL`.

A host may notify people with NotiVora by calling `actorNotice` from `notivora/types` and `send` when a generation finishes. GenVora works without NotiVora.

## Ports

| Port | Host provides |
| --- | --- |
| media | Read and temp-write bytes the host already owns |
| submissions | The pending subject. `accountId` and `userId` come from the session |
| billing | Debit and refund. Payvora is optional |
| ingest | Accept the final provider URL or text and store it in the host |

## Commands

`init`, `doctor`, `migrate`, `migrate status`, `manifest`, `features list`, and worker startup errors accept `--json`. `genvora mcp` exposes `manifest_lookup`, `doctor`, and `feature_lookup`. It does not submit a generation. If `@modelcontextprotocol/server` is missing, the command exits with `MCP_PEER_MISSING` and `npm install @modelcontextprotocol/server`.

## References

- [Stop conditions](references/stop-conditions.md)
- [Quick start](../../docs/quickstart.md)
- [Host integration](../../docs/agents/host-integration.md)
- [Coexistence](../../docs/agents/coexistence.md)
- [Limitations](../../docs/limitations.md)
- [Errors](../../docs/reference/errors.md)
