# ADR 0012: Gemini Live translate-audio

## Status

Accepted

## Problem

ADR 0011 left Live translate in the host. A parent that wants spoken translation should use the same optional Gemini key and the same per-minute quote the host already charges.

## Decision

`translate-audio` is registered on `genvora/gemini`. The route is `gemini_live_translate` and the job is `genvora.gemini.live-translate`. The model is `gemini-3.5-live-translate-preview`. The handler resamples the source to 16 kHz PCM, streams it on a Live session, and ingests WAV bytes. It does not enqueue another product and it does not start a tunnel.

Credits are 12 per ceiled minute, with a minimum of 3 when duration is missing. Provider dollars are $0.0368 per minute. The debit uses the credit quote from the probed duration before the session starts. Source audio longer than 300 seconds is rejected. A missing `GEMINI_API_KEY` and no per-call key is `GEMINI_API_KEY_MISSING` and refunds.

FFmpeg edits, local text tools, and Video Intelligence stay in the host. The host handler stays until the parent calls GenVora. `genvora/server` does not import this module.

This extends ADR 0011.

## Rejected alternatives

A second Gemini package. Requiring the key at construction. Deleting the host handler in this change.

## Tests

`packages/genvora/test/gemini-live-translate.test.ts` covers the per-minute quote, the 300 second cap, ingest of the returned audio, and the missing-key refund.
