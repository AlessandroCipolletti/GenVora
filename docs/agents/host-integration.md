# Host integration

`createGenVora` stores config and the four ports. It does not migrate, connect to Redis, start a tunnel, or call a provider. The host calls `migrate()` and `submissions.process(subjectId)`.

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

`webhooks.legacyFalPath: true` also accepts `POST /api/webhook/fal/:subjectId`.

Prices and limits come from `genvora.registry` or `genvora features list`. Do not call Fal from the host when a feature id exists.
