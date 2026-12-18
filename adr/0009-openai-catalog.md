# ADR 0009: Remaining OpenAI catalog

## Status

Accepted

## Problem

ADR 0008 registered only `gpt-5-4-mini`. The host still owns the other OpenAI chat models, text summary, text translate, and caption transcription.

## Decision

`genvora/openai` also registers `gpt-6-astra`, `gpt-6-1-sol`, `gpt-5-6-sol`, `gpt-5-6-terra`, `gpt-5-6-luna`, `gpt-6-luna`, and `gpt-5-5`. Reasoning doubles every chat quote. `costInDollars` stays 0.

`text-summary` and `text-translate` use the same chat job and `gpt-5.4-mini`, with a flat 10-credit debit. Translate takes a target language. Token USD may be stored on the generation log and does not change the debit.

`transcribe-captions` uses `genvora.openai.transcribe`. The debit is 15 credits. The default model is `whisper-1`, overridable by `OPENAI_TRANSCRIPTION_MODEL`. A missing key is still `OPENAI_API_KEY_MISSING` and refunds.

Anthropic and Gemini stay in the host. This extends ADR 0008. It does not load these modules from `genvora/server`.

## Rejected alternatives

A second HTTP client for summary and translate. A token-priced debit. Registering Anthropic or Gemini in this decision.

## Tests

`packages/genvora/src/registry/registry.test.ts` locks each quote. `packages/genvora/test/openai-chat.test.ts` mocks chat and transcription.
