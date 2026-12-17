# Troubleshooting

| Symptom | What to do |
| --- | --- |
| Webhook returns `WEBHOOK_TOKEN_INVALID` | The `token` query does not match `WEBHOOK_SECRET`. The subject is unchanged. Fix the secret on the URL GenVora builds. Do not log the secret. |
| `FFMPEG_UNAVAILABLE` | `ffmpeg` is not on `PATH` for the worker. Install it on the worker machine. Do not download a binary from GenVora. The HTTP process should not run ffmpeg. |
| Doctor shows `fal.mockMode: true` | `FAL_MOCK_MODE=true` is still on. Live Fal calls are skipped. Turn it off when the host should call Fal. |
| Debit rejected | `INSUFFICIENT_CREDITS`. `pending: true` leaves the subject pending so the host can retry. Otherwise the subject fails. GenVora does not open a Stripe checkout. |
| `ERR_NGROK_6030` | A second tunnel claimed the same domain. Stop the extra ngrok agent. Reuse the parent tunnel or set `WEBHOOK_BASE_URL`. Production leaves `ENABLE_NGROK` off. `SKIP_TUNNELS=1` and `FAL_MOCK_MODE=true` skip ngrok when the public URL is empty. Do not start another ngrok. |
| `WEBHOOK_URL_MISSING` | Fal submit has no public base URL. Set `WEBHOOK_BASE_URL`, or `ENABLE_NGROK=1` with `NGROK_AUTHTOKEN` from the parent environment when no tunnel exists yet. |
| `REDIS_UNAVAILABLE` | `REDIS_URL` is missing or Redis did not answer. Use the host Redis. Do not start a second Redis for GenVora. |
| `FORBIDDEN_QUEUE` | The queue name is `filevora` or `filevora-processing`. Use `genvora`. |
| `MCP_PEER_MISSING` | Install the optional peer: `npm install @modelcontextprotocol/server`. MCP does not submit a generation. |
| `DATABASE_URL_MISSING` | Set `GENVORA_DATABASE_URL` or pass `--database-url` before `migrate`. |

Doctor never prints `NGROK_AUTHTOKEN`, `FAL_KEY`, `ELEVENLABS_API_KEY`, `WEBHOOK_SECRET`, or a database password.
