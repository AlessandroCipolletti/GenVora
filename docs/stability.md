# Stability

Public surface for 1.x, once a 1.x version exists. The package version is still `0.0.0`. Until 1.0, fields can change. The names below are the contract agents should code against.

## Exports

`genvora/server`, `genvora/http`, `genvora/registry`, `genvora/types`, `genvora/testing`, `genvora/manifest`, `genvora/worker`, `genvora/mcp`, `genvora/payvora`, `genvora/fal`, `genvora/elevenlabs`, `genvora/openai`, `genvora/anthropic`, `genvora/gemini`, `genvora/all`.

`createGenVora` and `createGenVoraHandler` stay. The four ports stay: `media`, `submissions`, `billing`, `ingest`.

## Identifiers

`featureId` strings from `genvora features list` stay for a listed feature. Removing a feature id is a breaking change. Adding one is not.

Table prefix `genvora_` stays. Tables: `genvora_schema_migrations`, `genvora_generation_logs`, `genvora_provider_requests`, `genvora_split_state`, `genvora_debits`.

## Error codes

Codes in [errors](reference/errors.md) stay spelled the same way. New codes can be added. Renaming a code is a breaking change.

## Defaults

`autoMigrate` stays false. The queue name stays `genvora`. Importing the package does not migrate, does not connect to Redis, and does not call a provider.

Router defaults stay `nano-banana-3`, `seedance-2-5`, `kling-motion-v2-6-pro`, and `muse-video-2-extend` (`DEFAULT_IMAGE_FEATURE_ID`, `DEFAULT_VIDEO_FEATURE_ID`, `DEFAULT_MOTION_FEATURE_ID`, `DEFAULT_EXTEND_FEATURE_ID`). `submitProviderRequest` stays an alias of `submissions.process`. `handleFalWebhook` stays on `genvora/http`.
