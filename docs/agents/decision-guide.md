# Decision guide

Use the registry for prices and limits. `genvora features list` prints `featureId`, `providerKind`, `executionRoute`, and `costFunction`. `costFunction` is `costInCredits`. `costInDollars` is the dollar amount. Both take `(featureId, input)`.

Image routers default to `nano-banana-3`. Video routers default to `seedance-2-5`. Motion routers default to `kling-motion-v2-6-pro`. Extend routers default to `muse-video-2-extend`. `resolveFeatureFromRouter` applies those defaults.

Do not call Fal from the host if a feature id exists. Do not call ElevenLabs from the host for a listed feature. Submit with `submissions.process(subjectId)`.

If `features list` does not contain the model, stop. Do not invent a feature id or a provider payload.

Registered OpenAI chat, summary, translate, caption transcription, Anthropic chat, the two Gemini multimodal models, and translate-audio are submitted with `submissions.process`. FFmpeg edits, local text tools, Video Intelligence, and a voice catalog stay in the host. See [limitations](../limitations.md).

Mock Fal with `FAL_MOCK_MODE=true` while wiring ports. Turn it off before telling the user live providers are ready. Doctor reports `fal.mockMode`.
