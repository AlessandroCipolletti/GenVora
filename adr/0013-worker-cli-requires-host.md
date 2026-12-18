# ADR 0013: The worker CLI does not subscribe

## Status

Accepted

## Problem

ADR 0006 says `genvora worker` subscribes to queue `genvora`. The CLI started that subscription with an empty handler map. A Fal or ElevenLabs job then failed `UNKNOWN_JOB` and left the queue. Those handlers need the host ports, which exist only on the `createGenVora` instance.

## Decision

`genvora worker` checks the queue name and Redis, then exits `WORKER_HOST_REQUIRED`. It does not open a BullMQ consumer and does not take jobs off the queue.

Generation jobs run through `jobs.runWorker()` on the instance that holds the host ports and the provider list. That call still subscribes only to queue `genvora`, logs the queue name, and does not print the Redis password or start a tunnel. This replaces the ADR 0006 and ADR 0007 instruction to start `genvora worker` as the subscriber.

## Rejected alternatives

Register every provider inside the CLI with no ports. The jobs would pass the name check and then fail when they read the host subject. Keep the empty subscription. It deletes work from Redis.

## Tests

A reachable Redis makes `workerCli` exit `WORKER_HOST_REQUIRED` and does not print the Redis password. A missing Redis URL and a forbidden queue name still fail before that. `jobs.runWorker()` remains the subscription path.
