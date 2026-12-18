# GenVora checklist

This repository is already named GenVora. Use this list when you add product behavior.

## 1. Identity

- [x] npm package name: `genvora`
- [x] Package folder: `packages/genvora`
- [x] `packages/genvora/package.json` (`name`, `description`, `repository`, `exports`, `files`, `bin`)
- [x] `genvora.integration.json` at the repo root and under `packages/genvora/`
- [x] `scripts/release-lib.ts`: `NPM_PACKAGE_NAME`, `INTEGRATION_BASENAME`, `SDK_DIR`, `VERSION_FILES`, `REQUIRED_PACK_FILES`

## 2. Manifest

- [x] `docs/agents/capabilities.json` matches `packages/genvora/capabilities.json` (`pnpm manifest:check`). Tested features include `core`, registry, Fal, ElevenLabs, logs, worker, Payvora billing, and the OpenAI, Anthropic, and Gemini generation features. The checker encodes that contract. Update `scripts/manifest-check.mjs` when a later step adds a feature.
- [x] `docs/agents/host-integration.md` and `llms.txt` describe the host install. Grow them when the public surface grows.

## 3. Tooling

- [x] `pnpm run ci` — static gate, no tests.
- [x] `pnpm run verify` runs `ci`, the package tests, the release-script tests, and the recipes.
- [x] Generation tests run inside `pnpm run verify`.
- [x] `.husky/pre-commit` → `pnpm run ci`.
- [x] `.github/workflows/ci.yml` → `pnpm run ci` on `main` / PR.
- [x] `.github/workflows/monthly.yml` → `pnpm run verify`.

## 4. Code

- [x] `packages/genvora/src/` serves Fal, ElevenLabs, and the direct provider jobs. It is not a stub.
- [x] `packages/genvora/test/*.test.ts` covers those jobs.
- [x] `scripts/recipes.mjs` runs the advertised mock recipes.

## 5. GitHub

- [ ] Set `repository.url` in `packages/genvora/package.json`. It is `PLACEHOLDER_REPOSITORY_URL` until a real remote exists.
- [ ] Branch protection on `main`: PR required; only the owner can push directly.
