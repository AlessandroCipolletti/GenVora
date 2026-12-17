# GenVora checklist

This repository is already named GenVora. Use this list when you add product behavior.

## 1. Identity

- [x] npm package name: `genvora`
- [x] Package folder: `packages/genvora`
- [x] `packages/genvora/package.json` (`name`, `description`, `repository`, `exports`, `files`, `bin`)
- [x] `genvora.integration.json` at the repo root and under `packages/genvora/`
- [x] `scripts/release-lib.ts`: `NPM_PACKAGE_NAME`, `INTEGRATION_BASENAME`, `SDK_DIR`, `VERSION_FILES`, `REQUIRED_PACK_FILES`

## 2. Manifest

- [x] `docs/agents/capabilities.json` matches `packages/genvora/capabilities.json` (`pnpm manifest:check`). Only `core` is present, and it is not tested. The checker encodes that contract. Update `scripts/manifest-check.mjs` when a later step adds a feature.
- [ ] Add `docs/agents/host-integration.md` and grow `llms.txt` as the SDK grows.

## 3. Tooling

- [x] `pnpm run ci` — static gate, no tests.
- [x] `pnpm run verify` runs `ci`, the package tests, the release-script tests, and the recipes stub.
- [ ] Add generation tests to `pnpm run verify` when that behavior exists.
- [x] `.husky/pre-commit` → `pnpm run ci`.
- [x] `.github/workflows/ci.yml` → `pnpm run ci` on `main` / PR.
- [x] `.github/workflows/monthly.yml` → `pnpm run verify`.

## 4. Code

- [ ] Replace the stub exports under `packages/genvora/src/` with real generation behavior.
- [ ] Extend `packages/genvora/test/*.test.ts`.
- [ ] Replace `scripts/recipes.mjs` with real recipes.

## 5. GitHub

- [ ] Set `repository.url` in `packages/genvora/package.json`. It is `PLACEHOLDER_REPOSITORY_URL` until a real remote exists.
- [ ] Branch protection on `main`: PR required; only the owner can push directly.
