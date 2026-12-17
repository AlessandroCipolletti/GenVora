# GenVora

Headless TypeScript SDK for Fal.ai and ElevenLabs generation. No GenVora account.

GenVora is a library for your own application. There is no hosted control plane. Registry, webhooks, and logs are the product direction. Webhooks and provider calls are not implemented yet. `migrate()` creates `genvora_*` tables in the host database, and a successful generation can write one log row.

Start at [llms.txt](llms.txt).

## Entry points

Each entry exports `PACKAGE_VERSION`. `createGenVora` from `genvora/server` accepts host config and ports. Construction does not migrate and does not call providers. HTTP, manifest, worker, and MCP remain stubs.

- `genvora/server`
- `genvora/http`
- `genvora/registry`
- `genvora/types`
- `genvora/testing`
- `genvora/manifest`
- `genvora/worker`
- `genvora/mcp`

## Install

Node `>=22.13`. The package name is `genvora`. The repository URL is still a placeholder in `packages/genvora/package.json`.

```bash
pnpm add genvora
```

`genvora --help` lists the CLI commands and exits 0. `doctor`, `manifest`, `features`, `init`, and `worker` exit 2 and print `NOT_IMPLEMENTED`. `genvora migrate` does the same unless `GENVORA_DATABASE_URL` or `--database-url` is set, in which case it creates `genvora_*` tables and does not use the network.

## Develop this repository

```bash
pnpm install
pnpm run ci
pnpm run verify
```

Repository notes for agents: AGENTS.md.
