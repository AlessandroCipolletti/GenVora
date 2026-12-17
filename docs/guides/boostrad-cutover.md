# Boostrad cutover

This is a later swap. Do not edit Boostrad while installing GenVora. The local command stays `bun run dev`. The production deploy stays the existing workflow. GenVora's worker and the ngrok setup start from those entrypoints.

## What stays

`bun run dev` runs `scripts/dev-with-tunnels.ts`. That script starts one ngrok agent for the API port (3006), sets `WEBHOOK_BASE_URL` from that tunnel, then starts the API and `apps/backend/src/worker-all.ts`. After the swap, start the GenVora worker from `apps/backend/src/worker-all.ts` (the same process or a child that file already owns). Do not add a second dev command and do not start a second ngrok.

Production deploy stays `.github/workflows/deploy-prod.yml`. `WEBHOOK_BASE_URL` is the public origin already injected for the API and the jobs worker. `ENABLE_NGROK` stays off. GenVora reads that public URL and does not open a tunnel.

## Port wiring

Keep identity on the host session.

| Port | Boostrad source |
| --- | --- |
| media | Host asset bytes. Reads and temp writes stay in the host storage layer. GenVora does not copy the asset service. |
| submissions | The generation subject row. `accountId` and `userId` come from the signed-in session. |
| billing | The host credit service, or `createPayvoraBillingPort` when Payvora is the ledger. |
| ingest | The host file pipeline. It stores the provider URL. It may enqueue Filevora. It is not a GenVora asset table. |

Mount `createGenVoraHandler` on the API process that already receives Fal callbacks.

## Legacy webhook

Boostrad accepts `POST /api/webhook/fal/:assetId`. Set `webhooks.legacyFalPath: true` so GenVora accepts `POST /api/webhook/fal/:subjectId` on the same path. The token query still has to match `WEBHOOK_SECRET`. Leave `apps/backend/src/generation/webhook.controller.ts` in place until that mount is live, then the controller can go with the other moved generation files.

## Files to delete

Delete only after the host calls GenVora for those paths. Use `docs/internal/extraction-inventory.md` in the GenVora repo. Every row whose disposition is `move` is a candidate. Rows whose disposition is `stay` remain in Boostrad.

Delete the moved feature modules under `libs/shared/src/generation/features/` and the moved job handlers and schemas under `apps/backend/src/jobs/` that the inventory marks `move` (Fal submit, ElevenLabs jobs, prep, split, provider-fit, lip-sync normalize, reference-image conversion).

Keep the stay rows: LLM handlers (Gemini, OpenAI, Anthropic), Remotion, the voice catalog, local-only edits (cut, mute, extract frame, concatenation), Twelve Labs, and the Nest shell. Do not delete `apps/backend/src/prisma/prisma.service.ts`, `apps/backend/src/asset/asset.service.ts`, or `apps/backend/src/billing/credits.service.ts`. Those are host ports, not GenVora code.

## Tunnel

One ngrok agent, started by `scripts/dev-with-tunnels.ts`. GenVora sees `WEBHOOK_BASE_URL` and reports `public`. A second agent on the same domain fails with `ERR_NGROK_6030`. `SKIP_TUNNELS=1` skips the parent tunnel for a mock run. `FAL_MOCK_MODE=true` lets GenVora skip its own tunnel when the public URL is empty. Production does not set `ENABLE_NGROK`.
