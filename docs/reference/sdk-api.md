# SDK API

Import paths are the package `exports`. Construction and import do not migrate, do not connect to Redis, and do not call a provider.

## genvora/server

`createGenVora(input?, env?)` returns:

| Member | Behavior |
| --- | --- |
| `config` | Resolved config. `ngrok.authToken` is stored and must not be logged. |
| `ports` | The four host ports. |
| `registry` | Features from `providers` only. `getFeature`, `listFeatures`, `costInCredits`, `costInDollars`, `validateGenerationInput`, `buildProviderRequest`, `resolveFeatureFromRouter`, `resolveFeatureInputRestrictions`. |
| `migrate()` | Creates `genvora_*` tables. |
| `migrateStatus()` | Reports version and pending migrations. |
| `generationLogs` | `createSucceeded`, `createSucceededForSubject`, `list`. |
| `providerRequests` | Accepted, succeeded, and failed provider calls. Error text is redacted before storage. |
| `splitState` | Chunk progress for split video. |
| `submissions.process(subjectId, options?)` | Validate, debit when cost is above 0, enqueue or submit. |
| `submitProviderRequest(subjectId, options?)` | The same function as `submissions.process`. Older notes use this name. There is no second submit function. |
| `jobs.enqueue` | Adds a job. Does not run ffmpeg. |
| `jobs.dispatch` | Runs a handler in-process. Unknown names are `UNKNOWN_JOB`. |
| `jobs.runWorker` | Processes queue `genvora` until abort or SIGTERM. `providers` registers that list only. |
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

`handleFalWebhook({ genvora, subjectId, token, chunk, body })` is the function that handler calls. A host that already owns the HTTP route calls this export instead of mounting the handler. A bad token returns HTTP 200 `{ ok: false, error: 'WEBHOOK_TOKEN_INVALID' }` and does not change status. Success calls ingest once. A provider error refunds once. A replay does not write a second log. Chunks are stored until the set is complete, then concatenated, then ingested once.

## genvora/registry

The same registry functions as `genvora.registry`, without a database.

Router defaults, also exported as constants:

| Constant | featureId | Router kinds |
| --- | --- | --- |
| `DEFAULT_IMAGE_FEATURE_ID` | `nano-banana-3` | `image`, `image-generation` |
| `DEFAULT_VIDEO_FEATURE_ID` | `seedance-2-5` | `video`, `video-generation` |
| `DEFAULT_MOTION_FEATURE_ID` | `kling-motion-v2-6-pro` | `motion`, `motion-control` |
| `DEFAULT_EXTEND_FEATURE_ID` | `muse-video-2-extend` | `extend-video` |

`resolveFeatureFromRouter(routerKind, params?)` uses those defaults when `params.model` is missing or unknown. `lip-sync` and `image-to-lip-sync` stay on those feature ids.

`costInCredits(featureId, input)` and `costInDollars(featureId, input)` are the cost functions. `buildProviderRequest(featureId, input)` builds the payload and does not submit. `validateGenerationInput(featureId, input)` checks the feature schema.

## genvora/manifest

`readManifest()` reads `capabilities.json`.

## genvora/fal, genvora/elevenlabs, genvora/openai, genvora/anthropic, genvora/gemini, genvora/all

`falProvider`, `elevenLabsProvider`, `openaiProvider`, `anthropicProvider`, and `geminiProvider` each export one `ProviderModule`. `genvora/openai` registers the OpenAI chat models, text summary, text translate, and caption transcription. `genvora/anthropic` registers the Claude chat models. `genvora/gemini` registers `gemini-3-1-pro-multimodal`, `gemini-4-argon`, and `translate-audio`. `genvora/all` exports `createGenVora` and `allProviders`. `allProviders` is the only entry that imports every provider. A sibling provider entry does not import the others.

## genvora/worker

`jobs.runWorker()` subscribes to queue `genvora` for the providers on that instance. `genvora worker` checks Redis and exits `WORKER_HOST_REQUIRED`. It does not register handlers.

## genvora/payvora

`createPayvoraBillingPort({ payvora, mapAccountId? })`. This entry does not import `payvora`.

## genvora/mcp

Tool names: `manifest_lookup`, `doctor`, `feature_lookup`. `mcpCli` serves them on stdio when the optional peer is installed. It does not submit a generation.

## genvora/testing

`createTestGenVora` builds an instance with in-memory ports and Fal mock mode. It does not read the host environment and it is not a production database.
