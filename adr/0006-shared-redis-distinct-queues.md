# ADR 0006: Shared Redis, distinct queues

## Status

Accepted

## Problem

A host that already runs Filevora has one Redis server and one `ffmpeg` binary. GenVora needs the same Redis for long work, and the same binary for later prep. Putting GenVora jobs on Filevora's processing queue would mix two workers and two job shapes.

## Decision

GenVora uses BullMQ on the Redis URL in `queue.redisUrl` or `REDIS_URL`. The queue name is `genvora` unless `queue.name` is set. It never defaults to `filevora` or to Filevora's processing queue, `filevora-processing`.

`genvora worker` subscribes only to the GenVora queue. Enqueue adds a job. It does not run ffmpeg. The worker does not start ngrok and does not open a tunnel. It reads `webhooks.baseUrl` / `WEBHOOK_BASE_URL` already on config.

A host may run `filevora worker` and `genvora worker` as two processes, or as one process that starts both `runWorker` functions. They share `REDIS_URL` and the `ffmpeg` binary on `PATH`. They do not share a queue. There is no shared encoder daemon and no second binary to install. A GenVora-only install runs `genvora worker` against its own `REDIS_URL` and does not install Filevora.

Job names are prefixed with `genvora.` (`genvora.fal.submit`, `genvora.prep.fit-video`, `genvora.prep.split-video`, `genvora.elevenlabs.tts`, and the other prep and ElevenLabs names). Unknown names fail with `UNKNOWN_JOB` and are not retried. Transient I/O uses 3 attempts. `INPUT_RESTRICTION` is not retried. Logs include the queue name and never the Redis password or URL userinfo. A missing ffmpeg binary is `FFMPEG_UNAVAILABLE` when probed, not a crash at import.

Host coexistence notes for agents are written in step 11 at `docs/agents/coexistence.md`.

## Rejected alternatives

A second Redis server for GenVora. One queue shared with Filevora. Downloading a private ffmpeg build. Starting a tunnel inside the worker.

## Tests

The default queue name is `genvora`. The suite fails if that name equals `filevora` or `filevora-processing`. Enqueue uses the configured name. Start and enqueue refuse those two names. The checks do not import the Filevora package and do not require a live Redis server.
