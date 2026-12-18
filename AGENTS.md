# Agents working in this repository

GenVora is a headless TypeScript SDK for Fal.ai and ElevenLabs generation. Registry, webhooks, and logs. There is no GenVora account and no hosted control plane. Fal webhooks are accepted by `genvora/http`. The worker reads the resolved webhook URL and does not start a tunnel.

## Commands

From the repository root, with pnpm and Node `>=22.13`:

```bash
pnpm install
pnpm run ci
pnpm run verify
```

| Script | Purpose |
|--------|---------|
| `pnpm run ci` | Typecheck, ESLint, branding check, `manifest:check`, extraction inventory. No tests. Husky pre-commit runs this. The inventory check does not need the sibling source checkout. |
| `pnpm run verify` | `ci` plus package tests, release-script tests, and recipes. Run before opening a pull request. |
| `pnpm test` | Package tests under `packages/genvora/test/`. |
| `pnpm run recipes` | doctor-smoke, fal-image-mock, elevenlabs-tts-mock, fal-split-mock, and payvora-debit. Mock Fal. The Payvora recipe uses the credit stub. No ngrok. |
| `pnpm release` / `pnpm release:dry` | Maintainer publish flow (see [docs/releasing.md](docs/releasing.md)). Never run these unless the user explicitly asks for a release in the current request. |

GitHub Actions: `.github/workflows/ci.yml` runs `pnpm run ci` on push and pull request to `main` or `master`. `.github/workflows/monthly.yml` runs `pnpm run verify` on a schedule.

## Layout

- `packages/genvora` is the publishable package (`genvora`). Public entry points are `genvora/server`, `genvora/http`, `genvora/registry`, `genvora/types`, `genvora/testing`, `genvora/manifest`, `genvora/worker`, `genvora/mcp`, `genvora/payvora`, `genvora/fal`, `genvora/elevenlabs`, `genvora/openai`, `genvora/anthropic`, `genvora/gemini`, and `genvora/all`. `genvora/server` does not import a provider. `createGenVora({ providers })` loads only the modules passed in. An empty list is valid. `genvora/all` is the only entry that imports every provider. `genvora/payvora` exports `createPayvoraBillingPort`. It does not import payvora, and payvora is not a dependency. Each exports `PACKAGE_VERSION`. `genvora/server` exports `createGenVora`, which stores host config and ports. Importing it does not open a database, connect to Redis, or migrate. `autoMigrate` defaults to false and does not run SQL. The host calls `migrate()`. Construction does not call providers. `genvora/http` serves `POST /genvora/webhook/fal/:subjectId` and `GET /genvora/health`. `webhooks.legacyFalPath: true` also accepts `POST /api/webhook/fal/:subjectId`. `genvora/manifest` reads `capabilities.json`. `genvora/mcp` exposes `manifest_lookup`, `doctor`, and `feature_lookup`. It does not submit a generation. `genvora/worker` runs long work on the BullMQ queue `genvora` (`REDIS_URL` or `queue.redisUrl`). It does not use Filevora's processing queue and it does not start a tunnel. Generation logs, provider requests, and split state live in `genvora_*` tables. Queue rules are in [adr/0006-shared-redis-distinct-queues.md](adr/0006-shared-redis-distinct-queues.md).
- The private root package depends on `genvora` with `workspace:*`, so those entry points resolve from this repository.
- `pnpm build` copies the root `README.md`, `LICENSE`, `llms.txt`, `llms-full.txt`, and `genvora.integration.json` into `packages/genvora`. Edit those files at the repo root.
- `docs/agents/capabilities.json` must match `packages/genvora/capabilities.json`. Features are `core`, `registry`, `fal-generation`, `elevenlabs-generation`, `generation-logs`, `worker`, `payvora-billing`, `openai-generation`, `anthropic-generation`, and `gemini-generation`. The registered direct models are the OpenAI chat, summary, translate, and caption ids, the Claude chat ids, `gemini-4-argon`, `gemini-3-1-pro-multimodal`, and `translate-audio`. FFmpeg edits, local text tools, and Video Intelligence stay in the host. Mark a feature `tested` only when an allowlisted test file covers it. `pnpm manifest:check` fails when the copies differ, when that allowlist is missing, or when `llms.txt` drops host integration, limitations, coexistence, or the skill. It also enforces the package contract (name, description, exports, placeholder `repository.url`). Update `scripts/manifest-check.mjs` in the same change that intentionally changes the contract.
- `scripts/release-lib.ts` holds the npm package name, version files, and tarball rules. `genvora --help` exits 0. `init --dry-run` and `init --apply` are implemented. `--apply` refuses to overwrite unless `--force`. `doctor --json` reports database, Redis, ffmpeg, webhook base URL (`public`, `reused`, `skipped`, or `missing`), and whether Fal, ElevenLabs, OpenAI, Anthropic, and Gemini keys are configured. A missing provider key does not fail `ok`. It does not print `NGROK_AUTHTOKEN`, `FAL_KEY`, `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `GEMINI_API_KEY`, and it does not start a tunnel. `manifest` and `features list` accept `--json`. `worker` checks Redis and exits `WORKER_HOST_REQUIRED` without subscribing. Generation jobs run through `jobs.runWorker()` and log the queue name, never the Redis password. It reads `WEBHOOK_BASE_URL` and does not spawn ngrok. `migrate` exits 1 with `DATABASE_URL_MISSING` unless `GENVORA_DATABASE_URL` or `--database-url` is set. `mcp` exits with `MCP_PEER_MISSING` when the optional peer is absent. Do not add `@modelcontextprotocol/server` as a required dependency.

## Git and collaboration

- Direct pushes to `main` or `master` are for the repository owner only. Other contributors use pull requests.
- On GitHub, protect the default branch: require a pull request before merge and restrict who can push (owner only).

## Safety

- Never log provider keys (Fal, ElevenLabs, or any other secret). Never print `NGROK_AUTHTOKEN`.
- Never read or write `.env.release.local`.
- Never run `pnpm release` or `pnpm release:dry` unless the user explicitly asks for a release in the current request.
