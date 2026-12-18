import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { falProvider } from 'genvora/fal'
import { createGenVoraHandler } from 'genvora/http'
import { createGenVora, type GenVoraPorts, type ProviderOutput } from 'genvora/server'

/**
 * Mock Fal. Ingest writes the provider URL to data/ingest.json.
 *
 * Doctor against this directory, after migrate:
 *   GENVORA_DATABASE_URL=sqlite:./data/genvora.sqlite
 *   FAL_MOCK_MODE=true
 *   npx genvora doctor --json
 *
 * Expected shape. ffmpeg is { "ok": true } when the binary is on PATH.
 * When ffmpeg is absent the check is { "ok": false, "code": "FFMPEG_UNAVAILABLE" }.
 * The report never includes NGROK_AUTHTOKEN, FAL_KEY, ELEVENLABS_API_KEY,
 * WEBHOOK_SECRET, or a database password.
 *
 * {
 *   "ok": false,
 *   "checks": {
 *     "database": { "ok": true },
 *     "redis": { "ok": false, "code": "REDIS_UNAVAILABLE" },
 *     "ffmpeg": { "ok": false, "code": "FFMPEG_UNAVAILABLE" },
 *     "webhookBaseUrl": { "state": "skipped" },
 *     "fal": { "mockMode": true, "keyConfigured": false },
 *     "elevenLabs": { "keyConfigured": false },
 *     "openai": { "keyConfigured": false }
 *   }
 * }
 *
 * genvora init --dry-run --json exits 0 in this directory.
 */

const here = path.dirname(fileURLToPath(import.meta.url))
const databaseUrl = 'sqlite:./data/genvora.sqlite'

const ports: GenVoraPorts = {
  media: {
    resolveUrl(input) {
      return `https://example.invalid/${input.subjectId}/${input.mediaId}`
    },
    openRead(input) {
      return { kind: 'path', path: input.mediaId }
    },
    probe() {
      return {}
    },
    putTemp(input) {
      return { storagePath: `${input.subjectId}.bin`, url: `https://example.invalid/tmp/${input.subjectId}` }
    },
  },
  submissions: {
    get(subjectId) {
      return {
        featureId: 'nano-banana-pro',
        status: 'pending',
        input: { prompt: 'example' },
        accountId: 'account-from-host-session',
        userId: 'user-from-host-session',
        hostAssetId: subjectId,
      }
    },
    markStatus() {
      return undefined
    },
    appendProviderRequestId() {
      return undefined
    },
    replaceInput() {
      return undefined
    },
  },
  billing: {
    tryDebitWithAutoTopUp() {
      return { debited: true }
    },
    refund() {
      return undefined
    },
  },
  ingest: {
    onProviderOutput(output: ProviderOutput) {
      const directory = path.join(here, 'data')
      mkdirSync(directory, { recursive: true })
      const url = output.url ?? null
      writeFileSync(path.join(directory, 'ingest.json'), `${JSON.stringify({ subjectId: output.subjectId, url })}\n`)
    },
  },
}

const exampleEnv: NodeJS.ProcessEnv = {
  FAL_MOCK_MODE: 'true',
  GENVORA_DATABASE_URL: databaseUrl,
  SKIP_TUNNELS: '1',
}

export const genvora = createGenVora(
  {
    storage: { databaseUrl },
    fal: { mockMode: true },
    providers: [falProvider],
    ports,
  },
  exampleEnv,
)

export const handler = createGenVoraHandler({ genvora })
