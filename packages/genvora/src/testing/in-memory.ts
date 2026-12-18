import { Readable } from 'node:stream'
import { allProviders } from '../all/index.js'
import type { GenVoraConfigInput } from '../server/config.js'
import { createGenVora, type GenVora } from '../server/create-genvora.js'
import type {
  BillingDebitInput,
  BillingPort,
  BillingRefundInput,
  GenVoraPorts,
  IngestPort,
  MediaPort,
  ProviderOutput,
  SubmissionContext,
  SubmissionContextPort,
  SubmissionError,
  TempMedia,
} from '../server/ports.js'

/**
 * In-memory port fakes for tests. There is no production asset store.
 * `createTestGenVora` sets Fal mock mode and does not read the host environment.
 */

export type MemoryMediaPort = MediaPort & {
  items: Map<string, { subjectId: string; bytes: Uint8Array; contentType: string }>
}

export type MemorySubmissionPort = SubmissionContextPort & {
  subjects: Map<string, SubmissionContext>
  statuses: { subjectId: string; status: string; errors?: readonly SubmissionError[] }[]
  requestIds: { subjectId: string; requestId: string }[]
}

export type MemoryBillingPort = BillingPort & {
  debits: BillingDebitInput[]
  refunds: BillingRefundInput[]
}

export type MemoryIngestPort = IngestPort & {
  outputs: ProviderOutput[]
}

export function createMemoryMediaPort(): MemoryMediaPort {
  const items = new Map<string, { subjectId: string; bytes: Uint8Array; contentType: string }>()
  let tempCount = 0
  return {
    items,
    resolveUrl({ subjectId, mediaId, purpose }) {
      const subject = encodeURIComponent(subjectId)
      const media = encodeURIComponent(mediaId)
      return `https://genvora.test/media/${subject}/${media}?purpose=${purpose}`
    },
    openRead({ mediaId }) {
      const item = items.get(mediaId)
      if (item) {
        return { kind: 'stream' as const, stream: Readable.from([item.bytes]) }
      }
      return { kind: 'path' as const, path: mediaId }
    },
    readText({ mediaId }) {
      const item = items.get(mediaId)
      if (!item) return ''
      return new TextDecoder().decode(item.bytes)
    },
    probe() {
      return {}
    },
    putTemp({ subjectId, bytes, contentType }): TempMedia {
      tempCount += 1
      const storagePath = `temp/${tempCount}`
      items.set(storagePath, { subjectId, bytes, contentType })
      return { storagePath, url: `https://genvora.test/${storagePath}` }
    },
  }
}

export function createMemorySubmissionPort(): MemorySubmissionPort {
  const subjects = new Map<string, SubmissionContext>()
  const statuses: MemorySubmissionPort['statuses'] = []
  const requestIds: MemorySubmissionPort['requestIds'] = []
  return {
    subjects,
    statuses,
    requestIds,
    get(subjectId) {
      const found = subjects.get(subjectId)
      if (!found) {
        throw new Error(`Unknown subject: ${subjectId}`)
      }
      return found
    },
    markStatus(subjectId, status, errors) {
      const current = subjects.get(subjectId)
      if (current) subjects.set(subjectId, { ...current, status })
      statuses.push({ subjectId, status, errors })
    },
    appendProviderRequestId(subjectId, requestId) {
      requestIds.push({ subjectId, requestId })
    },
    replaceInput(subjectId, input) {
      const current = subjects.get(subjectId)
      if (!current) throw new Error(`Unknown subject: ${subjectId}`)
      subjects.set(subjectId, { ...current, input })
    },
  }
}

export function createMemoryBillingPort(): MemoryBillingPort {
  const debits: BillingDebitInput[] = []
  const refunds: BillingRefundInput[] = []
  return {
    debits,
    refunds,
    tryDebitWithAutoTopUp(input) {
      debits.push(input)
      return { debited: true }
    },
    refund(input) {
      refunds.push(input)
    },
  }
}

export function createMemoryIngestPort(): MemoryIngestPort {
  const outputs: ProviderOutput[] = []
  return {
    outputs,
    onProviderOutput(output) {
      outputs.push(output)
    },
  }
}

export function createMemoryPorts(): GenVoraPorts & {
  media: MemoryMediaPort
  submissions: MemorySubmissionPort
  billing: MemoryBillingPort
  ingest: MemoryIngestPort
} {
  return {
    media: createMemoryMediaPort(),
    submissions: createMemorySubmissionPort(),
    billing: createMemoryBillingPort(),
    ingest: createMemoryIngestPort(),
  }
}

export type TestGenVoraInput = Omit<GenVoraConfigInput, 'ports' | 'fal'> & {
  ports?: Partial<GenVoraPorts>
  /** `'mock'` stores Fal mock mode. `NODE_ENV=test` does not. */
  fal?: GenVoraConfigInput['fal'] | 'mock'
}

/** Test instance with in-memory ports and `FAL_MOCK_MODE` stored as `fal.mockMode`. */
export function createTestGenVora(input: TestGenVoraInput = {}): GenVora {
  const defaults = createMemoryPorts()
  const ports: GenVoraPorts = {
    media: input.ports?.media ?? defaults.media,
    submissions: input.ports?.submissions ?? defaults.submissions,
    billing: input.ports?.billing ?? defaults.billing,
    ingest: input.ports?.ingest ?? defaults.ingest,
  }
  const falInput = input.fal === 'mock' ? { mockMode: true } : input.fal
  return createGenVora(
    {
      storage: { databaseUrl: 'sqlite::memory:', ...input.storage },
      fal: { ...falInput, mockMode: falInput?.mockMode ?? true },
      elevenLabs: { apiKey: 'test-elevenlabs', ...input.elevenLabs },
      webhooks: {
        baseUrl: 'https://genvora.test/genvora',
        secret: 'test-webhook-secret',
        ...input.webhooks,
      },
      queue: { redisUrl: 'redis://127.0.0.1:6379', name: 'genvora', ...input.queue },
      autoMigrate: input.autoMigrate ?? false,
      ngrok: input.ngrok,
      providers: input.providers ?? allProviders,
      ports,
    },
    {},
  )
}
