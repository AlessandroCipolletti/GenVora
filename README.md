# GenVora

Headless TypeScript SDK for Fal.ai and ElevenLabs generation. No GenVora account.

GenVora is a library for your own application. There is no hosted control plane. Registry, webhooks, and logs are the product direction. `migrate()` creates `genvora_*` tables in the host database, and a successful generation can write one log row.

Start at [llms.txt](llms.txt).

## Entry points

Each entry exports `PACKAGE_VERSION`. `createGenVora` from `genvora/server` accepts host config and ports. Construction does not migrate, does not connect to Redis, and does not call providers. Manifest and MCP remain stubs. `genvora/http` accepts Fal webhooks. `genvora/worker` runs long work on the BullMQ queue `genvora` and does not start a tunnel.

- `genvora/server`
- `genvora/http`
- `genvora/registry`
- `genvora/types`
- `genvora/testing`
- `genvora/manifest`
- `genvora/worker`
- `genvora/mcp`
- `genvora/payvora` — optional Payvora credit adapter. The base package does not depend on payvora.

## Install

Node `>=22.13`. The package name is `genvora`. The repository URL is still a placeholder in `packages/genvora/package.json`.

```bash
pnpm add genvora
```

`genvora --help` lists the CLI commands and exits 0. `doctor` prints the webhook base URL state, then exits 2 and prints `NOT_IMPLEMENTED`. It does not print `NGROK_AUTHTOKEN` and it does not start a tunnel. `manifest`, `features`, and `init` exit 2 and print `NOT_IMPLEMENTED`. `genvora worker --help` documents `REDIS_URL` and the queue name `genvora`. `genvora migrate` exits 2 unless `GENVORA_DATABASE_URL` or `--database-url` is set, in which case it creates `genvora_*` tables and does not use the network.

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

Repository notes for agents: AGENTS.md.
