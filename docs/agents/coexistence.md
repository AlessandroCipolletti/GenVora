# Coexistence

One host can run GenVora next to Filevora and Payvora. GenVora does not import either package.

## Redis and ffmpeg

One `REDIS_URL`. GenVora's queue name is `genvora`. Filevora's processing queue is `filevora-processing`. Do not point GenVora at that name. `FORBIDDEN_QUEUE` refuses `filevora` and `filevora-processing`.

One `ffmpeg` binary on `PATH`. There is no second binary and no shared encoder daemon.

Filevora's worker is `filevora worker`. GenVora jobs run through `jobs.runWorker()` on the host instance. A host may start both `runWorker` functions in one process. They still use different queue names. `npx genvora worker` does not subscribe.

## Payvora

The submission `accountId` is the Payvora account id, taken from the host session. Pass `createPayvoraBillingPort` from `genvora/payvora` when the host already has Payvora. GenVora does not sell plans. See [Payvora credits](../guides/payvora-credits.md).

## Ingest

`ingest.onProviderOutput` receives the provider URL. The host enqueues Filevora for that URL. GenVora does not implement Filevora ingest and does not store the object.

## One ngrok agent

The parent process owns the tunnel. Production sets `WEBHOOK_BASE_URL` to the public origin and leaves `ENABLE_NGROK` off. Local real providers set `ENABLE_NGROK=1` and take `NGROK_AUTHTOKEN` from the parent environment only when that tunnel does not already exist. GenVora reads `WEBHOOK_BASE_URL` when it is already set (`public`) or reuses a matching tunnel on `http://127.0.0.1:4040` (`reused`). It does not claim the domain for itself. A second agent on the same domain is `ERR_NGROK_6030`. Do not start another ngrok.

`SKIP_TUNNELS=1` and `FAL_MOCK_MODE=true` skip ngrok when no public URL is set.
