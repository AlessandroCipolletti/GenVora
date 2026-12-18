# GenVora

Headless TypeScript SDK for Fal.ai and ElevenLabs generation. No GenVora account.

GenVora is a library for your own application. There is no hosted control plane. Registry, webhooks, and logs are the product direction. `migrate()` creates `genvora_*` tables in the host database, and a successful generation can write one log row.

Start at [llms.txt](llms.txt).

## Entry points

Each entry exports `PACKAGE_VERSION`. `createGenVora` from `genvora/server` accepts host config and the four ports. Construction does not migrate, does not connect to Redis, and does not call providers. `genvora/http` accepts Fal webhooks. `genvora/manifest` reads `capabilities.json`. `genvora/mcp` looks up the manifest, doctor, and features. It does not submit a generation. `genvora/worker` runs long work on the BullMQ queue `genvora` and does not start a tunnel. GenVora does not store assets and does not open a second Redis.

- `genvora/server`
- `genvora/http`
- `genvora/registry`
- `genvora/types`
- `genvora/testing`
- `genvora/manifest`
- `genvora/worker`
- `genvora/mcp`
- `genvora/payvora` — optional Payvora credit adapter. The base package does not depend on payvora.
- `genvora/fal`, `genvora/elevenlabs`, `genvora/openai`, `genvora/anthropic`, `genvora/gemini` — one provider each. Pass them to `createGenVora({ providers })`.
- `genvora/all` — every shipped provider. A parent that wants the full registry imports this.

## Install

Node `>=22.13`. The package name is `genvora`. The repository URL is still a placeholder in `packages/genvora/package.json`.

```bash
pnpm add genvora
```

`genvora --help` exits 0. `init --dry-run --json` exits 0 and lists planned files and `genvora_*` tables. `init --apply` writes a handler stub and an env example and refuses to overwrite unless `--force`. `doctor --json` reports database, Redis, ffmpeg, the webhook base URL (`public`, `reused`, `skipped`, or `missing`), and whether the Fal, ElevenLabs, OpenAI, Anthropic, and Gemini keys are configured. A missing provider key does not fail `ok`. It does not print `NGROK_AUTHTOKEN`, `FAL_KEY`, `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `WEBHOOK_SECRET`, or a database password, and it does not start a tunnel. `manifest` and `features list` accept `--json`. `features list` rows include `featureId`, `providerKind`, `executionRoute`, and `costFunction` (`costInCredits`). `genvora worker --help` documents `REDIS_URL` and the queue name `genvora`. `genvora migrate` exits 1 with `DATABASE_URL_MISSING` unless `GENVORA_DATABASE_URL` or `--database-url` is set, in which case it creates `genvora_*` tables and does not use the network. `genvora mcp` exits with `MCP_PEER_MISSING` when `@modelcontextprotocol/server` is not installed.

Router defaults from `genvora/registry` are `nano-banana-3`, `seedance-2-5`, `kling-motion-v2-6-pro`, and `muse-video-2-extend`. `submitProviderRequest` is `submissions.process`. `handleFalWebhook` is exported from `genvora/http`.

## Webhooks

`createGenVoraHandler({ genvora, basePath })` from `genvora/http` returns `(request: Request) => Promise<Response>`. The default `basePath` is `/genvora`.

- `POST /genvora/webhook/fal/:subjectId?token=&chunk=`
- `GET /genvora/health` returns `{ ok: true }`. The database is optional. The body has no secrets.
- `webhooks.legacyFalPath: true` also accepts `POST /api/webhook/fal/:subjectId`.

The `token` query must match `WEBHOOK_SECRET`. A mismatch returns HTTP 200 `{ ok: false, error: 'WEBHOOK_TOKEN_INVALID' }` and does not change the subject. A finished provider body is handed to the host ingest port as a URL or as text. GenVora does not download the file into an asset library.

Production uses `WEBHOOK_BASE_URL` and does not start ngrok. A tunnel is opened only when `ENABLE_NGROK=1`, `WEBHOOK_BASE_URL` is empty, and `http://127.0.0.1:4040/api/tunnels` does not already list a matching tunnel for `NGROK_CUSTOM_DOMAIN` or the local port. `SKIP_TUNNELS=1` and `FAL_MOCK_MODE=true` skip the tunnel. `describeWebhookBaseUrl()` reports `public`, `reused`, `skipped`, or `missing` and never includes the authtoken. The worker only reads that URL.

## Develop this repository

```bash
pnpm install
pnpm run ci
pnpm run verify
```

`pnpm run verify` is the contributor pre-release check. It runs ci, package tests, release-script tests, and recipes. `pnpm release` stays maintainer-only.

Repository notes for agents: AGENTS.md.
