# SQLite example

Mock Fal. The ingest port writes the provider URL to `data/ingest.json`. There is no asset store and no second Redis.

```bash
GENVORA_DATABASE_URL=sqlite:./data/genvora.sqlite FAL_MOCK_MODE=true npx genvora migrate
GENVORA_DATABASE_URL=sqlite:./data/genvora.sqlite FAL_MOCK_MODE=true npx genvora doctor --json
npx genvora init --dry-run --json
```

Run those commands from this directory. `init --dry-run --json` exits 0. Doctor reports `checks.database`, `checks.ffmpeg`, and `checks.fal.mockMode`. When ffmpeg is missing, `checks.ffmpeg` is `{ "ok": false, "code": "FFMPEG_UNAVAILABLE" }`. The comment in `host.ts` shows that shape. Doctor does not print secrets.

`FAL_MOCK_MODE=true` skips ngrok. Do not start a tunnel for this example.
