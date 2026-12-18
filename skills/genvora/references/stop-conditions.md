# Stop conditions

Stop and tell the user when the request needs any of these:

- **Filevora ingest inside GenVora.** GenVora does not download provider output into an asset library. `ingest.onProviderOutput` hands the host a URL or text. The host enqueues its own file pipeline.
- **A second Redis.** GenVora uses `REDIS_URL` and the queue name `genvora`. It refuses `filevora` and `filevora-processing` with `FORBIDDEN_QUEUE`. Do not install another Redis server for GenVora.
- **Stripe plans or a GenVora account.** Billing is a host port. Payvora is optional. GenVora does not sell plans and does not store a balance.
- **A model that is not in `genvora features list`.** Prices, limits, and provider routes live in the registry. Do not call Fal or ElevenLabs from the host for a feature id that is already listed. Do not add a model id that `features list` does not return.
- **Secrets in logs.** Do not log `FAL_KEY`, `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `NGROK_AUTHTOKEN`, `WEBHOOK_SECRET`, Redis userinfo, or a database password. Doctor output omits them. A per-call OpenAI, Anthropic, Gemini, or ElevenLabs key is not stored.
- **Sharing Filevora's queue name.** Two worker processes may share one Redis and one `ffmpeg` binary. They do not share a queue.
- **A second ngrok.** When the parent already starts a tunnel, reuse it. Production sets `WEBHOOK_BASE_URL` and leaves `ENABLE_NGROK` off. A second agent on the same domain fails with `ERR_NGROK_6030`.
- **FFmpeg in the HTTP process.** Long work runs in `jobs.runWorker()`. A missing binary is `FFMPEG_UNAVAILABLE`. Do not download FFmpeg. `npx genvora worker` does not execute jobs.
- **An unregistered LLM, a voice catalog, or an asset UI.** Registered OpenAI chat, summary, translate, and caption transcription live on `genvora/openai`. Registered Anthropic chat lives on `genvora/anthropic`. `gemini-4-argon`, `gemini-3-1-pro-multimodal`, and `translate-audio` live on `genvora/gemini`. FFmpeg edits, local text tools, and Video Intelligence stay in the host. See [Limitations](../../../docs/limitations.md).
- **Trusting identity from the browser body.** `accountId` and `userId` come from the host session.
- **Publishing the package.** `pnpm release` is a maintainer action. Do not read or write `.env.release.local`.
- **MCP submitting a generation.** `genvora mcp` only looks up the manifest, doctor, and features.
