# Install

```bash
pnpm add genvora
```

Node `>=22.13`. The package name is `genvora`. There is no GenVora account and no hosted control plane.

The host project's env file holds the GenVora variables. The catalog is [.env.example](../../.env.example). GenVora does not load it. `genvora init --apply` writes the same keys to `genvora.env.example` in the host directory.

Optional peers, installed only when the host uses them:

| Peer | When |
| --- | --- |
| `pg` | `GENVORA_DATABASE_URL` is Postgres |
| `mysql2` | `GENVORA_DATABASE_URL` is MySQL or MariaDB |
| `payvora` | The host bills through Payvora. `genvora/payvora` does not import it |
| `@modelcontextprotocol/server` | `genvora mcp`. Missing peer exits with `MCP_PEER_MISSING` |

SQLite uses `node:sqlite` when `better-sqlite3` is not installed. `ffmpeg` is a binary on `PATH`, not an npm dependency. Sharp ships with the package and runs on the worker for reference-image conversion.

Imports: `genvora/server`, `genvora/http`, `genvora/registry`, `genvora/types`, `genvora/testing`, `genvora/manifest`, `genvora/worker`, `genvora/mcp`, `genvora/payvora`, `genvora/fal`, `genvora/elevenlabs`, `genvora/openai`, `genvora/anthropic`, `genvora/gemini`, `genvora/all`.
