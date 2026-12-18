# Quick start

Node `>=22.13`. GenVora uses the host database, the host `REDIS_URL`, and `ffmpeg` on `PATH`. It does not store assets and it does not open a second Redis.

## 1. Database, Redis, ffmpeg, keys

The supported variables are listed in [.env.example](../.env.example). Copy the ones this host uses into the host project's env file. GenVora does not load that example and does not keep an env file of its own.

SQLite:

```bash
export GENVORA_DATABASE_URL=sqlite:./genvora.sqlite
```

Postgres uses a `postgres:` or `postgresql:` URL. Install the optional peer `pg`. MySQL or MariaDB uses `mysql:` or `mariadb:`. Install the optional peer `mysql2`.

```bash
export REDIS_URL=redis://127.0.0.1:6379
```

Use the Redis the host already runs. The queue name is `genvora`.

`ffmpeg` must be on `PATH` for the worker. GenVora does not download it.

`FAL_KEY`, `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, and `GEMINI_API_KEY` are optional. Set a key only for a provider this host will call. Omit any of them. An explicit `createGenVora({ fal: { apiKey }, elevenLabs: { apiKey }, openai: { apiKey }, anthropic: { apiKey }, gemini: { apiKey } })` value wins over the environment. Pass `providers` from `genvora/fal`, `genvora/elevenlabs`, `genvora/openai`, `genvora/anthropic`, `genvora/gemini`, or `genvora/all`. Construction does not read the environment on import. A missing key fails only the call that needs that provider. `FAL_MOCK_MODE=true` skips live Fal and skips ngrok.

## 2. Migrate, handler, worker, doctor

```bash
npx genvora init --dry-run --json
npx genvora migrate
npx genvora doctor --json
```

Mount `createGenVoraHandler` from `genvora/http`, or call `handleFalWebhook` from a route the host already owns. Submit with `submissions.process(subjectId)`. The same function is `submitProviderRequest`. Implement the four ports in [host integration](agents/host-integration.md). `accountId` comes from the host session.

Generic routers resolve through `genvora/registry`:

| Router | Default feature |
| --- | --- |
| `image`, `image-generation` | `nano-banana-3` |
| `video`, `video-generation` | `seedance-2-5` |
| `motion`, `motion-control` | `kling-motion-v2-6-pro` |
| `extend-video` | `muse-video-2-extend` |

The constants are `DEFAULT_IMAGE_FEATURE_ID`, `DEFAULT_VIDEO_FEATURE_ID`, `DEFAULT_MOTION_FEATURE_ID`, and `DEFAULT_EXTEND_FEATURE_ID`. `genvora features list --json` includes `costFunction`, which is `costInCredits`.

Call `jobs.runWorker()` on that same instance. That is the process that executes Fal, ElevenLabs, and direct-provider jobs. `npx genvora worker` checks Redis and exits `WORKER_HOST_REQUIRED` without taking jobs off the queue. Do not run FFmpeg in the HTTP process.

## Webhook URL

Production sets `WEBHOOK_BASE_URL` to the public origin. Leave `ENABLE_NGROK` off.

Local real providers set `ENABLE_NGROK=1` and take `NGROK_AUTHTOKEN` from the parent environment. Reuse a tunnel that is already listening on `http://127.0.0.1:4040`. Do not start a second ngrok.

`SKIP_TUNNELS=1` and `FAL_MOCK_MODE=true` skip ngrok. A public `WEBHOOK_BASE_URL` is used as-is even when mock mode is on. A second agent on the same domain fails with `ERR_NGROK_6030`.

Doctor reports the webhook base URL as `public`, `reused`, `skipped`, or `missing`.
