# Compatibility

| Requirement | Support |
| --- | --- |
| Node | `>=22.13` |
| Module format | ESM package. The `exports` map also allows `require` of the built files. |
| SQLite | `sqlite:` file path or `sqlite::memory:`. Prefers optional `better-sqlite3`, then `node:sqlite`. |
| Postgres | `postgres:` and `postgresql:`. Optional peer `pg`. Missing module is `STORAGE_DRIVER_MISSING`. |
| MySQL / MariaDB | `mysql:` and `mariadb:`. Optional peer `mysql2`. |
| Redis | `REDIS_URL`. BullMQ queue `genvora`. Redis 6+ is enough for BullMQ. One server shared with other workers. |
| ffmpeg | On `PATH` for the worker. Probed with `ffmpeg -version`. Not bundled. |
| Sharp | Dependency of the package. The worker uses it to convert reference images. A missing native build throws `SHARP_UNAVAILABLE`. The HTTP process does not need to convert images. |

GenVora does not require Docker, a hosted control plane, or a GenVora account.
