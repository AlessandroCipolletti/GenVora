# Changelog

## Unreleased

- FLUX.1 schnell is a Fal image feature. Text-to-image uses `fal-ai/flux/schnell`. An image input uses Redux at `fal-ai/flux/schnell/redux`. Steps are 1 to 12. Image count is 1 to 4. Custom sides are 1 to 14142. Dollar quotes follow the $0.003 or $0.025 per-megapixel rate after rounding up, and scale with the image count. Credits use the library cent rounding, so a quote under half a cent stays at 0 credits. Empty size and format values fall back to the Fal defaults. Redux hides guidance and refuses a missing image URL after debit, then refunds.
- Nano Banana 2.1 is a Fal image feature. Text-to-image uses `google/nano-banana-2.1`. Edit uses `google/nano-banana-2.1/edit` when the request has reference images, a video, a PDF, or a YouTube URL with a video id. Prompt length is 3 to 50,000 characters. Output is 1K, 2K, or 4K. Credits follow Fal token rates, add estimated prompt tokens above the short-prompt baseline, and scale with the image count. A known video or PDF over 15 MB is refused before debit. Webhook ingest stores the first returned image.
- PixVerse VibeMV is a Fal audio-to-video feature. A 10-second to 6-minute track can take an optional character image, Custom style image, lyrics, and lip sync. Credits follow the 720p or 1080p per-second rate after rounding audio up to a whole second. Submit probes the audio length and refuses a missing or out-of-range duration before debit.
- FLUX 3 Max is a Fal video feature. Text, a start frame with an optional end frame, and up to 10 keyframes select different endpoints. Duration is 5 to 20 seconds. Credits follow the shared per-second rate. Seed is an optional safe integer. Mock Fal returns a video fixture for `to-video` endpoints.
- Seedance 2.6 is a Fal video feature. Text, start-frame, and reference inputs select different endpoints. Credits follow Fal's token rates, including reference-video seconds.
- Fal and ElevenLabs keys are optional. OpenAI, Anthropic, and Gemini load as separate provider modules, including Live `translate-audio`.
- Extraction inventory passes on a clean clone. The sibling source cross-check runs only when that checkout is present.
- The Payvora billing adapter forwards debit metadata, including `billableCharacterCount`.
- `genvora doctor` always probes ffmpeg. Recipes skip that probe through `doctorCli` when the binary is missing.
- `genvora worker` no longer subscribes with an empty handler map. It exits `WORKER_HOST_REQUIRED`. Generation jobs run through `jobs.runWorker()`.
- The `payvora-debit` recipe always runs against the credit stub. `pnpm run recipes` no longer prints it as skipped.

## 0.0.1-rc.0 - 2026-12-17

- First release candidate. Fal and ElevenLabs generation, generation logs, the worker, and optional Payvora billing. This is not a skeleton.
- `genvora manifest` prints the capability manifest. `genvora features list` prints `featureId`, `providerKind`, `executionRoute`, and `costFunction`.
- `genvora mcp` serves `manifest_lookup`, `doctor`, and `feature_lookup`. It does not submit a generation. The optional peer is `@modelcontextprotocol/server`. A missing peer exits `MCP_PEER_MISSING`.

## 0.0.0 - 2026-03-20

- Starting version. Not published.
