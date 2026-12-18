# Limitations

GenVora is a library inside the host application.

- No hosted control plane.
- No GenVora account and no signup.
- No asset store, object bucket, or file library. The ingest port returns a URL or text to the host.
- No Stripe plans and no stored credit balance. Billing is a host port. Payvora is optional.
- Direct OpenAI chat, text summary, text translate, and caption transcription are in the registry for the models that have been registered. Direct Anthropic chat is in the registry for the Claude models that have been registered. `gemini-4-argon` and `gemini-3-1-pro-multimodal` are in the registry. Gemini Live translate stays in the host.
- No voice catalog and no workspace key encryption. A per-call ElevenLabs key is passed in and not stored.
- No UI components.
- Diagnostic MCP only: `manifest_lookup`, `doctor`, and `feature_lookup`. MCP does not submit a generation.
- No second Redis and no shared queue with Filevora.
- FFmpeg is not downloaded. A missing binary is `FFMPEG_UNAVAILABLE`.
- `filesystem` object storage is out of scope because GenVora does not store objects.

Feature claims live in `docs/agents/capabilities.json`. This page does not add any.
