# ADR 0011: Gemini multimodal generate

## Status

Accepted

## Problem

ADR 0010 left Gemini in the host. A parent that wants the two multimodal text models should load one module and one optional key, with the same quotes, file caps, and Files API behavior the host already uses. Gemini Live translate stays in the host.

## Decision

`genvora/gemini` registers `gemini-3-1-pro-multimodal` and `gemini-4-argon`. The route is `gemini_generate_content` and the job is `genvora.gemini.generate`. The client uses `@google/genai`. Media bytes from the host media port are uploaded through the Files API, sampled at 6 fps for video, and deleted in a `finally` block. The returned text is ingested. `gemini-omni-flash` stays a Fal feature. `translate-audio` stays in the host.

API model ids are `gemini-3.1-pro-preview` and `gemini-4-argon`. Shared input limits are a 250,000 character prompt, 6 images, 3 videos, 3 audios, and a 2 GiB file cap. Gemini 3.1 Pro costs 30 credits, or 50 when a video is attached. Argon uses the flagship basket at $4 and $20 per million, which is 20 credits, or the $0.35 video quote, which is 35 credits. Argon sets `maxOutputTokens` to 65,536 and medium thinking. `costInDollars` follows those quotes. Debit uses `costInCredits` before the call. Token usage does not change the debit.

`GEMINI_API_KEY` is optional. An explicit `gemini.apiKey` wins. A per-call key overrides it and is not stored. A missing key on this job is `GEMINI_API_KEY_MISSING` and refunds. Doctor reports the key and does not fail `ok`. A parent that never calls Gemini does not set it. `genvora/server` does not import this module. `genvora/all` does.

This extends ADR 0008, ADR 0009, and ADR 0010 for these two ids only.

## Rejected alternatives

Requiring the key at construction. Loading Gemini from `genvora/server`. Registering Gemini Live translate in this decision. Inlining files under 20 MiB instead of the Files API the host method uses.

## Tests

`packages/genvora/test/gemini-generate.test.ts` covers text-only credits, video credits for both models, ingest of the returned text, file cleanup on failure, and the missing-key refund.
