# Verification

| Command | What it runs |
| --- | --- |
| `pnpm run ci` | Typecheck, ESLint, branding, `manifest:check`, extraction inventory. No tests. Husky and GitHub Actions `ci.yml` run this. |
| `pnpm test` | Package tests, including doctor shape and `init --dry-run`. |
| `pnpm run verify` | `ci`, package tests, release-script tests, and recipes. This is the contributor pre-release check. `pnpm release` is maintainer-only. |

`manifest:check` fails when the two `capabilities.json` files differ, when a feature is marked tested without its allowlisted test file, or when `llms.txt` drops a required link: host integration, limitations, coexistence, or the skill.

`pnpm check:extraction` fails when a registry `featureId` has no inventory row, and when a stayed feature such as an LLM node, cut, or mute is exported from the registry. A sibling source checkout, or `GENVORA_SOURCE_ROOT`, also checks that inventory against the source registry. A clean clone skips that cross-check. A set `GENVORA_SOURCE_ROOT` that does not exist still fails.

Unit tests mock Redis. `pnpm test` and `pnpm run verify` do not need a Redis service. The monthly workflow does not start one.

## Recipes

`pnpm run recipes` runs `scripts/recipes.mjs` with a temp sqlite file or `sqlite::memory:`, `FAL_MOCK_MODE=true`, and `SKIP_TUNNELS=1`. Nothing calls Fal or ElevenLabs. No recipe starts ngrok or reads `NGROK_AUTHTOKEN`.

1. `doctor-smoke` — `genvora doctor --json` on a temp database. The public command always probes ffmpeg. If the binary is missing, the recipe calls `doctorCli` with `ffmpegFixture: 'skipped'` and the ffmpeg check is `skipped`, not `ok`.
2. `fal-image-mock` — process one image feature, POST the mock webhook, and require one ingest plus one generation log.
3. `elevenlabs-tts-mock` — character-count debit metadata and one audio ingest.
4. `fal-split-mock` — two chunk webhooks, ingest once.
5. `payvora-debit` — skipped unless `GENVORA_PAYVORA_RECIPE=1`. When set, it uses the Payvora credit stub, not Stripe.
