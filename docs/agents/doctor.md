# Doctor

```bash
npx genvora doctor --json
```

The command does not migrate, does not start ngrok, and does not call Fal, ElevenLabs, OpenAI, or Anthropic. Exit 0 means a report was written. Read `ok` before telling the user setup is finished. `ok` is true when database, Redis, and ffmpeg succeed. A missing provider key and a missing webhook URL do not fail `ok` unless the parent is running live Fal (a Fal key is set and mock mode is off). In that case the webhook state must be `public`, `reused`, or `skipped`. The CLI reports every shipped provider. A host instance reports keys only for the providers it passed.

## JSON keys

| Key | Meaning |
| --- | --- |
| `ok` | Every required check passed |
| `checks.database` | `{ ok, code? }`. `DATABASE_URL_MISSING` when the URL is empty. Open failures use the storage code or `DATABASE_UNAVAILABLE` |
| `checks.redis` | `{ ok, code? }`. Missing or unreachable Redis is `REDIS_UNAVAILABLE` |
| `checks.ffmpeg` | `{ ok: true }`, `{ ok: false, code: "FFMPEG_UNAVAILABLE" }`, or `{ ok: false, code: "skipped" }` when `--ffmpeg-fixture=skipped` is set. That flag does not probe the binary. |
| `checks.webhookBaseUrl.state` | `public`, `reused`, `skipped`, or `missing` |
| `checks.webhookBaseUrl.url` | Present for `public` and `reused` |
| `checks.fal.mockMode` | True when `FAL_MOCK_MODE=true` |
| `checks.fal.keyConfigured` | True when a Fal key is set. The key is not printed. `false` does not fail `ok` |
| `checks.elevenLabs.keyConfigured` | True when an ElevenLabs key is set. The key is not printed. `false` does not fail `ok` |
| `checks.openai.keyConfigured` | True when an OpenAI key is set. The key is not printed. `false` does not fail `ok`. Omitted when OpenAI was not registered |
| `checks.anthropic.keyConfigured` | True when an Anthropic key is set. The key is not printed. `false` does not fail `ok`. Omitted when Anthropic was not registered |

`public` is `WEBHOOK_BASE_URL`. Production sets that public origin and leaves `ENABLE_NGROK` off. `reused` is a matching tunnel already on the local agent. Local real providers set `ENABLE_NGROK=1` only when no tunnel is already listening. `skipped` is `SKIP_TUNNELS=1` or `FAL_MOCK_MODE=true` when no public URL is set. `missing` is no URL and no matching tunnel. A second agent on the same domain is `ERR_NGROK_6030`. Doctor does not start ngrok.

Text mode prints `webhook base url: <state>` and, when there is a URL, the URL on the same line.

Never print `NGROK_AUTHTOKEN`. The same scrub removes `FAL_KEY`, `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `WEBHOOK_SECRET`, and a database password if they would have appeared.

An absent ffmpeg binary is a check result, not a crash of the test suite. The example comment in `examples/node-sqlite/host.ts` shows `{ "ok": false, "code": "FFMPEG_UNAVAILABLE" }`.
