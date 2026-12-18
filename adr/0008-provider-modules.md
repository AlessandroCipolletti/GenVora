# ADR 0008: Provider modules

## Status

Accepted

## Problem

ADR 0001 kept every LLM chat node in the host, and `createGenVora` always loaded Fal and ElevenLabs. A parent that wants one provider should not load the others, and it should not have to supply every API key.

## Decision

`createGenVora({ providers })` loads only the modules in that list. An omitted or empty list is valid and registers no features. `genvora/server` does not import a provider. `genvora/fal`, `genvora/elevenlabs`, and `genvora/openai` each export one module and do not import each other. `genvora/all` is the only entry that imports every provider.

`gpt-5-4-mini` is registered OpenAI chat on `genvora/openai`. Submit debits the catalog quote, enqueues `genvora.openai.chat`, and refunds on failure. A missing key is `OPENAI_API_KEY_MISSING` on that job. Construction and doctor stay healthy when the key is absent. Doctor reports a key only for a registered provider. The CLI reports Fal, ElevenLabs, and OpenAI. A per-call `apiKey` overrides `OPENAI_API_KEY` and is not stored.

This supersedes the ADR 0001 sentence that every LLM chat node stays in the host, for registered OpenAI chat only. Anthropic and Gemini LLM nodes stay in the host. It also extends the ADR 0007 doctor key list with `OPENAI_API_KEY`.

## Rejected alternatives

Loading every provider from `genvora/server`. Requiring `OPENAI_API_KEY` at construction. Registering the rest of the OpenAI catalog in this decision.

## Tests

`packages/genvora/test/provider-imports.test.ts` checks the import boundary. `packages/genvora/test/openai-chat.test.ts` covers the quote, the mocked chat, the missing-key refund, and an unregistered feature.
