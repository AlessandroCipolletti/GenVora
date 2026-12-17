# SDK API

Import paths are the package `exports`. Construction and import do not migrate, do not connect to Redis, and do not call a provider.

## genvora/server

`createGenVora(input?, env?)` returns:

| Member | Behavior |
| --- | --- |
| `config` | Resolved config. `ngrok.authToken` is stored and must not be logged. |
| `ports` | The four host ports. |
| `registry` | `getFeature`, `listFeatures`, `costInCredits`, `costInDollars`, `validateGenerationInput`, `buildProviderRequest`, `resolveFeatureFromRouter`, `resolveFeatureInputRestrictions`. |
| `migrate()` | Creates `genvora_*` tables. |
| `migrateStatus()` | Reports version and pending migrations. |
| `generationLogs` | `createSucceeded`, `createSucceededForSubject`, `list`. |
| `providerRequests` | Accepted, succeeded, and failed provider calls. Error text is redacted before storage. |
| `splitState` | Chunk progress for split video. |
| `submissions.process(subjectId)` | Validate, debit, enqueue or submit. |
| `jobs.enqueue` | Adds a job. Does not run ffmpeg. |
| `jobs.dispatch` | Runs a handler in-process. Unknown names are `UNKNOWN_JOB`. |
| `jobs.runWorker` | Processes queue `genvora` until abort or SIGTERM. |
| `webhooks.falUrl(subjectId)` | Public Fal callback URL. |
| `refundLaunchDebit` | Refunds the stored debit once. |
| `fal.mockMode` | Mirrors `FAL_MOCK_MODE`. |
| `close()` | Closes the database. |

`describeWebhookBaseUrl` and `ensureWebhookBaseUrl` report `public`, `reused`, `skipped`, or `missing`. Only `ensureWebhookBaseUrl` may start ngrok, and only when `ENABLE_NGROK=1`, `WEBHOOK_BASE_URL` is empty, skip and mock are off, and no agent is already listening.

`resolveElevenLabsApiKey` prefers a per-call key. It does not store that key.

`PACKAGE_VERSION` is on every entry.

## genvora/http

`createGenVoraHandler({ genvora, basePath? })` returns `(request: Request) => Promise<Response>`. Default base path is `/genvora`.

- `GET /genvora/health` returns `{ ok: true }` and no secrets.
- `POST /genvora/webhook/fal/:subjectId?token=&chunk=`
- With `webhooks.legacyFalPath`, also `POST /api/webhook/fal/:subjectId`.

## genvora/registry

The same registry functions as `genvora.registry`, without a database.

## genvora/manifest

`readManifest()` reads `capabilities.json`.

## genvora/worker

`runWorker` for hosts that start the worker inside their own process. The CLI is `genvora worker`.

## genvora/payvora

`createPayvoraBillingPort({ payvora, mapAccountId? })`. This entry does not import `payvora`.

## genvora/mcp

Tool names: `manifest_lookup`, `doctor`, `feature_lookup`. `mcpCli` serves them on stdio when the optional peer is installed. It does not submit a generation.

## genvora/testing

In-memory helpers for package tests. Not a production database.
