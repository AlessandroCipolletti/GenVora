# Errors

Codes the SDK throws or returns. Doctor and logs must not include secrets next to these codes.

## Config and CLI

| Code | When |
| --- | --- |
| `INVALID_CONFIG` | `createGenVora` rejected the config. `GenVoraConfigError.issues` lists paths. |
| `DATABASE_URL_MISSING` | `migrate` or doctor has no database URL. |
| `DATABASE_UNAVAILABLE` | Doctor could not open the database and the driver did not return a storage code. |
| `DOCTOR_FAILED` | Doctor threw before it could build a report. |
| `REFUSE_OVERWRITE` | `init --apply` found an existing stub or env example and `--force` was not set. |
| `MCP_PEER_MISSING` | `genvora mcp` and `@modelcontextprotocol/server` is not installed. |
| `NOT_IMPLEMENTED` | Exported constant. The CLI commands in this step do not return it. |

## Storage

| Code | When |
| --- | --- |
| `NOT_MIGRATED` | Generation logs were used before `migrate()`. |
| `UNSUPPORTED_DATABASE` | The URL is not sqlite, postgres, or mysql. |
| `STORAGE_DRIVER_MISSING` | `pg` or `mysql2` is not installed. |
| `MIGRATE_FAILED` | Migrate failed and the error was not a `GenVoraStorageError`. |
| `INVALID_INPUT` | A required log, debit, or provider-request field is missing or the wrong type. |
| `INVALID_CURSOR` | A generation-log list cursor is not valid. |
| `LOG_NOT_STORED` | The success log insert did not return a row. |
| `REQUEST_NOT_STORED` | The provider-request insert did not return a row. |
| `PROVIDER_REQUEST_NOT_FOUND` | Update targeted a missing provider request. |
| `DEBIT_NOT_STORED` | The debit insert did not return a row. |
| `SPLIT_NOT_STORED` | The split-state insert did not return a row. |

## Queue and worker

| Code | When |
| --- | --- |
| `REDIS_UNAVAILABLE` | Redis URL is missing or the ping failed. |
| `WORKER_HOST_REQUIRED` | `genvora worker` reached Redis and did not subscribe. Generation jobs run through `jobs.runWorker()` on the `createGenVora` instance that holds the host ports. |
| `FORBIDDEN_QUEUE` | Queue name is empty, `filevora`, or `filevora-processing`. |
| `UNKNOWN_JOB` | The worker has no handler for that job name. Not retried. |
| `INPUT_RESTRICTION` | The job rejected its input. Not retried. |
| `FFMPEG_UNAVAILABLE` | `ffmpeg` is not on `PATH`, timed out, or `-version` failed. |

## Submit and providers

| Code | When |
| --- | --- |
| `UNKNOWN_FEATURE` | The feature id is not in the instance registry. A module that was not passed to `createGenVora` does not debit. |
| `INPUT_INVALID` | Stored generation input failed the feature schema. |
| `ENRICH_FAILED` | Media enrichment failed before enqueue. |
| `UNKNOWN_ROUTE` | The feature route has no job. |
| `ENQUEUE_FAILED` | The queue refused the job. |
| `FRAMES_REQUIRED` | Extract-actor was submitted before the host attached frames. |
| `SUBMIT_FAILED` | Submit failed after the route was chosen. |
| `FAL_KEY_MISSING` | A live Fal call has no `FAL_KEY`. Construction and doctor do not return this. |
| `WEBHOOK_URL_MISSING` | Fal submit has no webhook base URL. |
| `ELEVENLABS_API_KEY_MISSING` | An ElevenLabs job has no platform key and no per-call key. The job refunds. Construction and doctor do not return this. |
| `OPENAI_API_KEY_MISSING` | An OpenAI chat, summary, translate, or caption job has no platform key and no per-call key. The job refunds. Construction and doctor do not return this. |
| `ANTHROPIC_API_KEY_MISSING` | An Anthropic chat job has no platform key and no per-call key. The job refunds. Construction and doctor do not return this. |
| `GEMINI_API_KEY_MISSING` | A Gemini multimodal or Live translate job has no platform key and no per-call key. The job refunds. Construction and doctor do not return this. |
| `ELEVENLABS_REQUEST_FAILED` | ElevenLabs HTTP failed and did not match a more specific code. |
| `ELEVENLABS_PLATFORM_ACCOUNT_LIMIT` | Platform key received HTTP 402 or 403. |
| `ELEVENLABS_WORKSPACE_ACCOUNT_LIMIT` | A per-call workspace key received HTTP 402 or 403. |
| `ELEVENLABS_SYSTEM_BUSY` | Retries exhausted on HTTP 408, 429, or 5xx. |
| `PREP_FAILED` | Prep could not produce provider-ready media. |
| `MEDIA_TRANSFORM_UNAVAILABLE` | The host media port has no method for that transform. |
| `PROMPT_REWRITE_UNAVAILABLE` | Text-to-speech needed a rewrite and no port was set. |
| `SHARP_UNAVAILABLE` | Reference-image conversion could not load Sharp. |
| `PROVIDER_FAILED` | The Fal webhook reported an error or no output. |
| `INGEST_FAILED` | The host ingest port threw. |
| `WEBHOOK_TOKEN_INVALID` | HTTP 200 body `{ ok: false, error }`. The subject is unchanged. |
| `INVALID_BODY` | The webhook body was not JSON. |
| `SUBJECT_NOT_FOUND` | `submissions.get` threw for that subject. |

## Billing

| Code | When |
| --- | --- |
| `INSUFFICIENT_CREDITS` | The debit did not spend credits. `pending: true` keeps the subject pending. |
| `INSUFFICIENT_CREDITS_RECOVERABLE` | Recognized from Payvora and treated as a pending insufficient debit. |
| `BILLING_FAILED` | The billing port threw some other error. |

## Input limits

Registry checks return these reason codes on invalid media or prompts:

`GENERATION_PROMPT_EMPTY`, `GENERATION_PROMPT_TOO_SHORT`, `GENERATION_PROMPT_TOO_LONG`, `GENERATION_VIDEO_TOO_SHORT`, `GENERATION_VIDEO_TOO_LONG`, `GENERATION_VIDEO_EXCEEDS_SINGLE_CHUNK_MAX`, `GENERATION_VIDEO_RESOLUTION_TOO_LOW`, `GENERATION_VIDEO_RESOLUTION_TOO_HIGH`, `GENERATION_VIDEO_ASPECT_RATIO_OUT_OF_RANGE`, `GENERATION_VIDEO_FPS_TOO_LOW`, `GENERATION_VIDEO_FPS_TOO_HIGH`, `GENERATION_VIDEO_DIMENSIONS_UNAVAILABLE`, `GENERATION_IMAGE_DIMENSIONS_UNAVAILABLE`, `GENERATION_IMAGE_ASPECT_RATIO_OUT_OF_RANGE`, `GENERATION_IMAGE_INPUT_DIMENSIONS_UNAVAILABLE`, `GENERATION_IMAGE_INPUT_RESOLUTION_TOO_LOW`, `GENERATION_VIDEO_EXPECTED_TOO_SHORT`, `GENERATION_VIDEO_EXPECTED_TOO_LONG`, `GENERATION_AUDIO_TOO_LONG`, `GENERATION_REFERENCE_IMAGES_NOT_SUPPORTED`, `GENERATION_REFERENCE_VIDEO_FPS_TOO_LOW`, `GENERATION_REFERENCE_VIDEO_FPS_TOO_HIGH`, `GENERATION_REFERENCE_VIDEO_RESOLUTION_TOO_HIGH`, `GENERATION_REFERENCE_VIDEO_ASPECT_OUT_OF_RANGE`, `GENERATION_REFERENCE_VIDEOS_TOTAL_TOO_LONG`, `GENERATION_REFERENCE_AUDIOS_TOTAL_TOO_LONG`, `GENERATION_REFERENCE_CLIP_TOO_SHORT`, `GENERATION_REFERENCE_CLIP_TOO_LONG`.

## Tunnel

`ERR_NGROK_6030` is an ngrok agent error when a second tunnel claims the same domain. GenVora does not invent that code. Stop the extra agent and reuse the parent tunnel.
