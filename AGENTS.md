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
| `pnpm run ci` | Typecheck, ESLint, branding check, `manifest:check`. No tests. Husky pre-commit runs this. |
| `pnpm run verify` | `ci` plus package tests, release-script tests, and recipes. Run before opening a pull request. |
| `pnpm test` | Package tests under `packages/genvora/test/`. |
| `pnpm run recipes` | Stub. No host scenarios yet. |
| `pnpm release` / `pnpm release:dry` | Maintainer publish flow (see [docs/releasing.md](docs/releasing.md)). |

GitHub Actions: `.github/workflows/ci.yml` runs `pnpm run ci` on push and pull request to `main` or `master`. `.github/workflows/monthly.yml` runs `pnpm run verify` on a schedule.

## Layout

- `packages/genvora` is the publishable package (`genvora`). Public entry points are `genvora/server`, `genvora/http`, `genvora/registry`, `genvora/types`, `genvora/testing`, `genvora/manifest`, `genvora/worker`, `genvora/mcp`, and `genvora/payvora`. `genvora/payvora` exports `createPayvoraBillingPort`. It does not import payvora, and payvora is not a dependency. Each exports `PACKAGE_VERSION`. `genvora/server` exports `createGenVora`, which stores host config and ports. Importing it does not open a database, connect to Redis, or migrate. `autoMigrate` defaults to false and does not run SQL. The host calls `migrate()`. Construction does not call providers. `genvora/http` serves `POST /genvora/webhook/fal/:subjectId` and `GET /genvora/health`. `webhooks.legacyFalPath: true` also accepts `POST /api/webhook/fal/:subjectId`. Manifest and MCP remain stubs. `genvora/worker` runs long work on the BullMQ queue `genvora` (`REDIS_URL` or `queue.redisUrl`). It does not use Filevora's processing queue and it does not start a tunnel. Generation logs, provider requests, and split state live in `genvora_*` tables. Queue rules are in [adr/0006-shared-redis-distinct-queues.md](adr/0006-shared-redis-distinct-queues.md).
- The private root package depends on `genvora` with `workspace:*`, so those entry points resolve from this repository.
- `pnpm build` copies the root `README.md`, `LICENSE`, `llms.txt`, and `genvora.integration.json` into `packages/genvora`. Edit those files at the repo root.
- `docs/agents/capabilities.json` must match `packages/genvora/capabilities.json`. Only `core` is present, and it is not tested. `pnpm manifest:check` enforces that, the integration manifest, and the step 00 package contract (name, description, exports, placeholder `repository.url`). Update `scripts/manifest-check.mjs` in the same change that intentionally changes the contract, including when a later step adds a feature or sets the real repository URL.
- `scripts/release-lib.ts` holds the npm package name, version files, and tarball rules. `packages/genvora/bin/genvora.js` is local only: `--help` exits 0; `doctor` prints the webhook base URL state (`public`, `reused`, `skipped`, or `missing`), then exits 2 and prints `NOT_IMPLEMENTED`. It does not print `NGROK_AUTHTOKEN` and it does not start a tunnel. `manifest`, `features`, and `init` exit 2 and print `NOT_IMPLEMENTED`. `worker` processes queue `genvora` until SIGTERM and logs the queue name, never the Redis password. It reads `WEBHOOK_BASE_URL` and does not spawn ngrok. `migrate` exits 2 unless `GENVORA_DATABASE_URL` or `--database-url` is set, in which case it creates `genvora_*` tables. Unimplemented commands do not use the network.

## Git and collaboration

- Direct pushes to `main` or `master` are for the repository owner only. Other contributors use pull requests.
- On GitHub, protect the default branch: require a pull request before merge and restrict who can push (owner only).

## Safety

- Never log provider keys (Fal, ElevenLabs, or any other secret).
- Never read or write `.env.release.local`.
- Never run `pnpm release` or `pnpm release:dry` unless the user explicitly asks for a release in the current request.
