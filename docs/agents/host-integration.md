# Host integration

`createGenVora` stores config and the four ports. It does not migrate, connect to Redis, start a tunnel, or call a provider. The host calls `migrate()` and `submissions.process(subjectId)`. `submitProviderRequest` is that same method. `buildProviderRequest` from `genvora/registry` only builds a payload.

`accountId` and `userId` come from the host session. Do not read them from the browser body.

```ts
import { createGenVora } from 'genvora/server'
import { createGenVoraHandler } from 'genvora/http'

const genvora = createGenVora({
  storage: { databaseUrl: process.env.GENVORA_DATABASE_URL },
  ports: {
    media: {
      resolveUrl: ({ subjectId, mediaId, purpose }) => hostMediaUrl(subjectId, mediaId, purpose),
      openRead: ({ subjectId, mediaId }) => hostOpenRead(subjectId, mediaId),
      probe: ({ subjectId, mediaId }) => hostProbe(subjectId, mediaId),
      putTemp: ({ subjectId, bytes, contentType }) => hostPutTemp(subjectId, bytes, contentType),
    },
    submissions: {
      get: (subjectId) => hostSubjectFromSession(subjectId),
      markStatus: (subjectId, status, errors) => hostMark(subjectId, status, errors),
      appendProviderRequestId: (subjectId, requestId) => hostAppendRequest(subjectId, requestId),
      replaceInput: (subjectId, input) => hostReplaceInput(subjectId, input),
    },
    billing: {
      tryDebitWithAutoTopUp: (input) => hostDebit(input),
      refund: (input) => hostRefund(input),
    },
    ingest: {
      onProviderOutput: async (output) => {
        await hostStoreProviderUrl(output.subjectId, output.url)
      },
    },
  },
})

await genvora.migrate()
export const handler = createGenVoraHandler({ genvora })
```

`media` reads bytes the host already owns and writes short-lived temp files. `ingest` is where the host keeps the result. GenVora does not create an asset row.

A host that already runs Filevora enqueues Filevora from `ingest`. See [coexistence](coexistence.md).

`webhooks.legacyFalPath: true` also accepts `POST /api/webhook/fal/:subjectId`. A host that keeps its own route calls `handleFalWebhook` from `genvora/http` with the subject id, token, optional chunk, and JSON body. A bad token returns HTTP 200 and does not change status.

Prices and limits come from `genvora.registry` or `genvora features list`. `costFunction` on each row is `costInCredits`. Dollars are `costInDollars`. Do not call Fal from the host when a feature id exists.

`resolveFeatureFromRouter` defaults are `nano-banana-3` (image), `seedance-2-5` (video), `kling-motion-v2-6-pro` (motion), and `muse-video-2-extend` (extend). The exports are `DEFAULT_IMAGE_FEATURE_ID`, `DEFAULT_VIDEO_FEATURE_ID`, `DEFAULT_MOTION_FEATURE_ID`, and `DEFAULT_EXTEND_FEATURE_ID`.
