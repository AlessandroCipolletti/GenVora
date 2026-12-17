# Decision guide

Use the registry for prices and limits. `genvora features list` prints `featureId`, `providerKind`, and `executionRoute`. `registry.costInCredits` and `registry.costInDollars` use that feature id.

Do not call Fal from the host if a feature id exists. Do not call ElevenLabs from the host for a listed feature. Submit with `submissions.process(subjectId)`.

If `features list` does not contain the model, stop. Do not invent a feature id or a provider payload.

LLM chat nodes, a voice catalog, and local-only edits stay in the host. See [limitations](../limitations.md).

Mock Fal with `FAL_MOCK_MODE=true` while wiring ports. Turn it off before telling the user live providers are ready. Doctor reports `fal.mockMode`.
