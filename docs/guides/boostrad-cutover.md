# Boostrad cutover

This is a later swap. Do not edit Boostrad while installing GenVora. The local command stays `bun run dev`. The production deploy stays `.github/workflows/deploy-prod.yml`. GenVora's worker starts from the entrypoints those launches already use. GenVora does not start a second ngrok.

Capabilities and tests win over this page. `docs/agents/capabilities.json` is the feature claim. `docs/internal/extraction-inventory.md` is the full move and stay table. This page is the wiring.

## Launch

Local: the repo script `dev` is `bun run scripts/dev-with-tunnels.ts`. That script starts one ngrok agent for the API port (3006), sets `WEBHOOK_BASE_URL` from that tunnel, then starts the API and `apps/backend/src/worker-all.ts`. After the swap, start `runWorker` from `genvora/worker` inside `apps/backend/src/worker-all.ts` (same process or a child that file already owns). Do not add a second dev command. Do not start a second ngrok. GenVora sees `WEBHOOK_BASE_URL` and reports `public`.

Production: `.github/workflows/deploy-prod.yml` already injects `WEBHOOK_BASE_URL` and `WEBHOOK_SECRET` into the app runtime secret. Leave `ENABLE_NGROK` unset. GenVora reads that public origin and does not open a tunnel. Start the GenVora worker from the production jobs worker `apps/backend/src/worker.ts`, which `scripts/start-workers.ts` (`pnpm start:workers`, `MAIN_WORKERS_COUNT`) already spawns. Preview (`workflow-previews-worker.ts`) and asset processing (`asset-processing-worker.ts`) stay as they are. Do not add a deploy workflow.

`SKIP_TUNNELS=1` skips the parent tunnel for a mock run. `FAL_MOCK_MODE=true` lets GenVora skip its own tunnel when the public URL is empty. A second agent on the same domain fails with `ERR_NGROK_6030`.

## Names that are already shipped

`providerKind` is `fal-webhook`, `elevenlabs`, or `pipeline`. Do not rename those to `elevenlabs-sync` or `host-pipeline`.

`submitProviderRequest(subjectId)` is `genvora.submissions.process(subjectId)`. Both names are on the instance and they are the same function. It validates, debits when the credit cost is above 0, then enqueues or submits. `buildProviderRequest(featureId, input)` from `genvora/registry` only builds a payload.

`handleFalWebhook` is exported from `genvora/http`. `createGenVoraHandler` calls it. A Nest route that stays can call `handleFalWebhook({ genvora, subjectId, token, chunk, body })` instead of mounting the handler.

Image, video, motion, and extend defaults stay `nano-banana-3`, `seedance-2-5`, `kling-motion-v2-6-pro`, and `muse-video-2-extend`. Those are `DEFAULT_IMAGE_FEATURE_ID`, `DEFAULT_VIDEO_FEATURE_ID`, `DEFAULT_MOTION_FEATURE_ID`, and `DEFAULT_EXTEND_FEATURE_ID` on `genvora/registry`. Do not point the image router back at `nano-banana-pro`.

## Port wiring

`subjectId` is the asset id. `accountId` is the workspace id from the signed-in session. `userId` comes from that session. Do not read either id from the webhook body or a browser body.

| Port | Boostrad call | What GenVora expects |
| --- | --- | --- |
| `media.resolveUrl` | `FilevoraFilesService.signedUrlsFor` in `apps/backend/src/asset/filevora-files.service.ts` | An HTTPS URL Fal can fetch. |
| `media.openRead` | Asset bytes behind `apps/backend/src/asset/asset.service.ts` | A stream or path for ElevenLabs multipart. |
| `media.probe` | Duration, dimensions, and byte size already stored on the asset | Numbers used before debit and prep. |
| `media.putTemp` | The existing `tmp-generation` upload | A short-lived id GenVora can read back. |
| `media` transform | The FFmpeg helpers the moved jobs call today (speed, mux, fit, split, chunk) | Optional. Missing methods return `MEDIA_TRANSFORM_UNAVAILABLE`. |
| `submissions.get` | The pending asset row | `{ featureId, status, input, workspaceId, accountId, userId }`. |
| `submissions.markStatus` | `AssetService.updateStatus` | Host asset status. GenVora does not own the row. |
| `submissions.appendProviderRequestId` | The field the asset already stores for the Fal request id | Correlation only. |
| `billing.tryDebitWithAutoTopUp` | `CreditsService.tryDebitWithAutoTopUp` in `apps/backend/src/billing/credits.service.ts`, or `createPayvoraBillingPort` from `genvora/payvora` | Idempotency key `genvora:debit:{subjectId}`. Skip the call when `costInCredits` is 0. Payvora is not a dependency of `genvora/server`. |
| `billing.refund` | `CreditsService.refundGenerationDebit`, or the Payvora credit refund through the same adapter | Once. A second failure does not move credits again. |
| `ingest.onProviderOutput` | `AssetService.encodeExistingMediaWithFilevora({ assetId, fileUrl })`, which enqueues `asset:filevora-finalize` | One call for the final URL or text. GenVora does not create an asset and does not enqueue Filevora itself. Text results use the existing `GenerationLifecycleService.markSucceeded` path. |

Chunk webhooks store each URL and do not ingest. When every chunk is present, GenVora concatenates, then calls ingest once.

## Legacy webhook

`WebhookController` in `apps/backend/src/generation/webhook.controller.ts` is `@Controller('api/webhook')` and `@Post('fal/:assetId')`, so the live path is `POST /api/webhook/fal/:assetId`.

Set `webhooks.legacyFalPath: true` on `createGenVora`. The handler then accepts `POST /api/webhook/fal/:subjectId` with the same `token` and `chunk` query. The token must match `WEBHOOK_SECRET`. A bad token returns HTTP 200 `{ ok: false, error: 'WEBHOOK_TOKEN_INVALID' }` and does not change status. Leave the controller in place until that mount or `handleFalWebhook` call is live, then delete the Fal branch of the controller.

The default GenVora path, used by new hosts, is `POST /genvora/webhook/fal/:subjectId`.

## Files to delete

Delete a file only after the host calls GenVora for that path. Rows whose inventory disposition is `stay` remain.

Delete the moved feature modules under `libs/shared/src/generation/features/` (every inventory feature id marked `move`, including shared shards `elevenlabs-scribe-shared.ts`, `bria-video-matting-shared.ts`, `kling-motion-control-common.ts`, `kling-4-0-*.ts`, `wan-3-0-common.ts`, `minimax-reference.ts`, `scene-type-definitions.ts`). Leave a host copy of `elevenlabs-scribe-shared.ts` and `scene-type-definitions.ts` until `translate-audio` and `describe-video-scenes` no longer import them.

Also delete these shared helpers once nothing stayed behind imports them: `creditsMath.ts`, `resolveInputRestrictions.ts`, `falImageSize.ts`, `elevenlabsStemSeparation.ts`, `imageInputAspectRatio.ts`, `videoInputProviderFit.ts`. Do not delete `reasonCodes.ts` wholesale. Workflow-graph codes stay. Do not delete `utils.ts`, `generationNodeTypes.ts`, `adminActorLibraryImageGeneration.ts`, `customActorPromptEnhancement.ts`, `promptVideoEditingEnrichment.ts`, `formatWorkflowPriceScenarioEn.ts`, `nodePricingReferenceEn.ts`, or `transcriptionUpToDate.ts`.

Delete the moved provider and job files:

- `apps/backend/src/generation/fal.service.ts`
- `apps/backend/src/generation/fal-queue-polling.ts`
- `apps/backend/src/generation/elevenlabs-transcription.service.ts`
- `apps/backend/src/generation/provider-payload-adapters/` (the moved adapters)
- `apps/backend/src/generation/video-split-generation.service.ts`
- `apps/backend/src/generation/convert-reference-image.ts`
- `apps/backend/src/generation/local-reference-image.service.ts`
- `apps/backend/src/utils/elevenlabsHttpRetry.ts`
- `apps/backend/src/utils/elevenlabsErrorClassification.ts`
- Handlers and schemas for `text-to-speech:generate`, `speech-to-speech:generate`, `change-voice:generate`, `audio:apply-playback-speed`, `elevenlabs:transcribe`, `elevenlabs:voice-isolation`, `elevenlabs:music-isolation`, `elevenlabs:ai-music`, `elevenlabs:sound-effects`, `transcribe-video:extract-audio`, `video-split:split-and-submit`, `video-split:concatenate-and-process`, `video-provider-fit:compress-and-requeue`, `lip-sync:normalize-media`, `image-to-lipsync:prepare-chunks`
- `apps/backend/src/jobs/handlers/extract-actor-from-video.handler.ts` only if the host no longer grabs frames. GenVora does not grab frames. Fal submit uses frames the host already attached. If the host still extracts frames, keep that handler and stop before Fal.

Do not delete `apps/backend/src/generation/generation.service.ts`. It is the Nest shell. Remove the Fal and ElevenLabs branches of `processGenerationSubmission` and call `submissions.process`. Do not delete `generation-log.service.ts` until admin reads use `genvora_generation_logs`.

Keep these. They are not GenVora:

- LLM handlers that are not registered yet. `gpt-5-4-mini` is `genvora.openai.chat`. Keep Gemini, Anthropic, and the other OpenAI models (`gemini.service.ts`, `openai-llm.service.ts`, `anthropic-llm.service.ts`, and the `gemini:`, `openai-llm-generate`, `anthropic-llm-generate` jobs) until their steps land.
- `translate-audio`, `text-summary`, `text-translate`, `text-concatenation`, `text-split`, `transcribe-captions`
- Local FFmpeg tools: cut, mute, concat, extract-frame, extract-audio, change-audio-speed, change-video-speed
- Remotion, Twelve Labs, Video Intelligence (`describe-video-scenes`, `plan-video-scenes`)
- Voice catalog and workspace key crypto: `apps/backend/src/voices/voices.service.ts`, `elevenlabs-platform-voices-sync`, `apps/backend/src/workspaces/elevenlabs-api-key-crypto.service.ts`
- `apps/backend/src/prisma/prisma.service.ts`, `apps/backend/src/asset/asset.service.ts`, `apps/backend/src/billing/credits.service.ts`, `apps/backend/src/jobs/job-queue.service.ts`

Workflow nodes and the canvas stay. Point their registry imports at `genvora/registry` during the transition. `featureId` strings are the same slugs.
