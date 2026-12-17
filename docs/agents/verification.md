# Verification

| Command | What it runs |
| --- | --- |
| `pnpm run ci` | Typecheck, ESLint, branding, `manifest:check`, extraction inventory. No tests. Husky and GitHub Actions `ci.yml` run this. |
| `pnpm test` | Package tests, including doctor shape and `init --dry-run`. |
| `pnpm run verify` | `ci`, package tests, release-script tests, and recipes. Run this before a pull request. |

`manifest:check` fails when the two `capabilities.json` files differ, when a feature is marked tested without its allowlisted test file, or when `llms.txt` drops a required link: host integration, limitations, coexistence, or the skill.

## Recipes

`pnpm run recipes` runs `genvora init --dry-run --json` in `examples/node-sqlite` and expects exit 0. It also runs `genvora doctor --json` against that example's sqlite file and checks the JSON shape. A missing ffmpeg binary is `FFMPEG_UNAVAILABLE` on the ffmpeg check. The recipe still passes.

Recipes do not call Fal, ElevenLabs, or Stripe. They do not start ngrok.
