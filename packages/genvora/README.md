# GenVora

Headless TypeScript SDK for Fal.ai and ElevenLabs generation. No GenVora account.

GenVora is a library for your own application. There is no hosted control plane. Registry, webhooks, and logs are the product direction. That behavior is not implemented yet.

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

`genvora --help` lists the CLI commands and exits 0. `doctor`, `migrate`, `manifest`, `features`, `init`, and `worker` exit 2 and print `NOT_IMPLEMENTED`.

## Develop this repository

```bash
pnpm install
pnpm run ci
pnpm run verify
```

Repository notes for agents: AGENTS.md.
