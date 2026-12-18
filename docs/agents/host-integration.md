# Host integration

`createGenVora` stores config and the four ports. It does not migrate, connect to Redis, start a tunnel, or call a provider. The host calls `migrate()` and `submissions.process(subjectId)`. `submitProviderRequest` is that same method. `buildProviderRequest` from `genvora/registry` only builds a payload.

`createGenVora({ providers })` loads only the modules in that list. An omitted or empty list is valid and registers no features. `genvora/server` does not import a provider. Import the entries this host uses.

`FAL_KEY`, `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, and `GEMINI_API_KEY` are optional. The parent may omit any key. Pass `fal.apiKey`, `elevenLabs.apiKey`, `openai.apiKey`, `anthropic.apiKey`, or `gemini.apiKey` on `createGenVora`, or set the environment variable on the parent process. The explicit option wins. Importing the package does not read the environment. Doctor reports a key only for a registered provider and stays healthy when a key is absent. A live Fal submit with no key returns `FAL_KEY_MISSING`. An ElevenLabs job with no platform key and no per-call key returns `ELEVENLABS_API_KEY_MISSING` and refunds. An OpenAI chat, summary, translate, or caption job with no platform key and no per-call key returns `OPENAI_API_KEY_MISSING` and refunds. Caption transcription defaults to `whisper-1`. `OPENAI_TRANSCRIPTION_MODEL` or `openai.transcriptionModel` overrides it, and the explicit option wins. An Anthropic chat job with no platform key and no per-call key returns `ANTHROPIC_API_KEY_MISSING` and refunds. A Gemini multimodal or Live translate job with no platform key and no per-call key returns `GEMINI_API_KEY_MISSING` and refunds. A parent that never calls Gemini does not set that key. `translate-audio` uses that same key. Submitting a feature whose module was not registered returns `UNKNOWN_FEATURE` and does not debit.

Fal only:

```ts
import { createGenVora } from 'genvora/server'
import { falProvider } from 'genvora/fal'

const genvora = createGenVora({
  storage: { databaseUrl: process.env.GENVORA_DATABASE_URL },
  providers: [falProvider],
  ports,
})
```

Every shipped provider, including the OpenAI chat, summary, translate, and caption models, the Anthropic chat models, and the two Gemini multimodal models:

```ts
import { createGenVora } from 'genvora/server'
import { allProviders } from 'genvora/all'

const genvora = createGenVora({
  storage: { databaseUrl: process.env.GENVORA_DATABASE_URL },
  providers: allProviders,
  ports,
})
```

`accountId` and `userId` come from the host session. Do not read them from the browser body.

```ts
import { allProviders } from 'genvora/all'
import { createGenVoraHandler } from 'genvora/http'
import { createGenVora } from 'genvora/server'

const genvora = createGenVora({
  storage: { databaseUrl: process.env.GENVORA_DATABASE_URL },
  providers: allProviders,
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
