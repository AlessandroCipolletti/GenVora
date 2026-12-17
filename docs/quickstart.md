# Quick start

Node `>=22.13`. GenVora uses the host database, the host `REDIS_URL`, and `ffmpeg` on `PATH`. It does not store assets and it does not open a second Redis.

## 1. Database, Redis, ffmpeg, keys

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

Set `FAL_KEY` and `ELEVENLABS_API_KEY` when those providers will run. `FAL_MOCK_MODE=true` skips live Fal and skips ngrok.

## 2. Migrate, handler, worker, doctor

```bash
npx genvora init --dry-run --json
npx genvora migrate
npx genvora worker
npx genvora doctor --json
```

Mount `createGenVoraHandler` from `genvora/http`. Implement the four ports in [host integration](agents/host-integration.md). `accountId` comes from the host session.

`genvora worker` is its own process. Do not run FFmpeg in the HTTP process.

## Webhook URL

Production sets `WEBHOOK_BASE_URL` to the public origin. Leave `ENABLE_NGROK` off.

Local real providers set `ENABLE_NGROK=1` and take `NGROK_AUTHTOKEN` from the parent environment. Reuse a tunnel that is already listening on `http://127.0.0.1:4040`. Do not start a second ngrok.

`SKIP_TUNNELS=1` and `FAL_MOCK_MODE=true` skip ngrok. A public `WEBHOOK_BASE_URL` is used as-is even when mock mode is on. A second agent on the same domain fails with `ERR_NGROK_6030`.

Doctor reports the webhook base URL as `public`, `reused`, `skipped`, or `missing`.
