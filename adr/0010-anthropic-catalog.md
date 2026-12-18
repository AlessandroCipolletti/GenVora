# ADR 0010: Anthropic chat catalog

## Status

Accepted

## Problem

ADR 0009 left Anthropic chat in the host. A parent that wants Claude should load one module and one optional key, with the same quotes and output caps the host already uses.

## Decision

`genvora/anthropic` registers `claude-fable-5-1`, `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`, `claude-haiku-4-5`, `claude-sonnet-4-6`, `claude-opus-4-8`, and `claude-fable-5`. The route is `anthropic_messages` and the job is `genvora.anthropic.messages`. The client posts to `https://api.anthropic.com/v1/messages`.

Credits match the host fixed quotes. Reasoning doubles a quote only when the model accepts output effort or adaptive thinking. Haiku 4.5 does not double. `costInDollars` stays 0. Haiku 4.5 uses model id `claude-haiku-4-5-20251001`, a 64k output cap, and a 200k context window. The others use the host output cap and context window. Sonnet 4.6 is 128k output and 1,000,000 context. `maxOutputCharacters` converts with the host characters-per-token estimate and clamps to `maxOutputTokens`.

`ANTHROPIC_API_KEY` is optional. An explicit `anthropic.apiKey` wins. A per-call key overrides it and is not stored. A missing key on this job is `ANTHROPIC_API_KEY_MISSING` and refunds. Doctor reports the key and does not fail `ok`. `genvora/server` does not import this module. `genvora/all` does.

Gemini stays in the host. This extends ADR 0008 and ADR 0009.

## Rejected alternatives

Requiring the key at construction. Loading Anthropic from `genvora/server`. Registering Gemini in this decision.

## Tests

`packages/genvora/test/anthropic-messages.test.ts` covers a reasoning double, Haiku 4.5, the character-to-token clamp, and the missing-key refund.
