# CLI

`genvora --help` exits 0. Data commands accept `--json`.

## init

```bash
npx genvora init --dry-run --json
npx genvora init --apply
npx genvora init --apply --force
```

`--dry-run` writes nothing and exits 0. The JSON lists `files` (`genvora-handler.ts`, `genvora.env.example`) and `tables` (`genvora_schema_migrations`, `genvora_generation_logs`, `genvora_provider_requests`, `genvora_split_state`, `genvora_debits`).

`--apply` writes the handler stub and the env example. If a file exists, the command writes nothing, exits 1, and returns `REFUSE_OVERWRITE` unless `--force` is set.

A bare `genvora init` is a dry run.

## doctor

```bash
npx genvora doctor
npx genvora doctor --json
npx genvora doctor --json --ffmpeg-fixture=skipped
```

`--ffmpeg-fixture=skipped` reports ffmpeg as skipped and does not probe the binary. The check is not `ok`.

Checks are `database`, `redis`, `ffmpeg`, `webhookBaseUrl`, `fal`, `elevenLabs`, `openai`, `anthropic`, and `gemini`. See [doctor](../agents/doctor.md). `ok` follows database, Redis, and ffmpeg. A missing provider key does not fail `ok`. Exit 0 means the report was printed. Read `ok` for health. The process does not print `NGROK_AUTHTOKEN`, `FAL_KEY`, `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `WEBHOOK_SECRET`, or a database password, and it does not start a tunnel.

Text mode includes `webhook base url: <state>` and the URL when the state has one.

## migrate

```bash
npx genvora migrate
npx genvora migrate status
npx genvora migrate --database-url sqlite:./genvora.sqlite --json
```

Uses `GENVORA_DATABASE_URL` or `--database-url`. Without a URL the command exits 1 and prints `DATABASE_URL_MISSING`. It does not call the network.

`migrate` applies pending versions and prints `genvora: schema up to date` or, with `--json`, `{ "ok": true, ...status }`.

`migrate status` prints the current version and pending list and does not apply SQL.

## manifest

```bash
npx genvora manifest --json
```

Prints `capabilities.json`. `--json` is one line. Without `--json` the same document is indented.

## features

```bash
npx genvora features list
npx genvora features list --json
```

Each row is `featureId`, `providerKind`, `executionRoute`, and `costFunction`. `costFunction` is `costInCredits`. Call `costInCredits(featureId, input)` from `genvora/registry`. Dollars are `costInDollars`. `genvora features` without `list` exits 1.

`--json` prints `{ "features": [ { "featureId", "providerKind", "executionRoute", "costFunction" } ] }`.

## worker

```bash
npx genvora worker
npx genvora worker --queue genvora --redis-url "$REDIS_URL"
npx genvora worker --json
```

Processes queue `genvora` until SIGTERM. `--json` prints startup failures as `{ "ok": false, "code" }` on stdout. The listen line is the queue name and never the Redis password. The worker does not start a tunnel. `genvora worker --help` exits 0.

## mcp

```bash
npx genvora mcp
```

Tools: `manifest_lookup`, `doctor`, `feature_lookup`. No tool submits a generation. If `@modelcontextprotocol/server` is missing, exit 1 with `MCP_PEER_MISSING` and the line `npm install @modelcontextprotocol/server`. `--json` prints `{ "ok": false, "code": "MCP_PEER_MISSING", "hint": "npm install @modelcontextprotocol/server" }`.
