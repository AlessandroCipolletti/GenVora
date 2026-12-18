import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { GENVORA_JOB } from 'genvora/worker'
import {
  ELEVENLABS_HTTP_MAX_ATTEMPTS,
  ELEVENLABS_HTTP_RETRY_DELAY_MS,
  ELEVENLABS_PLATFORM_ACCOUNT_LIMIT,
  ELEVENLABS_SYSTEM_BUSY,
  ELEVENLABS_WORKSPACE_ACCOUNT_LIMIT,
  ElevenLabsHttpError,
  errorCodeFromElevenLabsFailure,
} from 'genvora/elevenlabs'
import { MEDIA_TRANSFORM_UNAVAILABLE, PROMPT_REWRITE_UNAVAILABLE } from 'genvora/server'
import { createMemoryPorts, createTestGenVora } from 'genvora/testing'
import type { GenVora } from 'genvora/server'
import type { MemoryIngestPort, MemoryMediaPort, MemorySubmissionPort } from '../src/testing/in-memory.ts'

const VOICE = '22222222-2222-4222-8222-222222222222'
const AUDIO = '44444444-4444-4444-8444-444444444444'
const VIDEO = '11111111-1111-4111-8111-111111111111'
const TEXT = '55555555-5555-4555-8555-555555555555'
const MP3 = Uint8Array.from([1, 2, 3, 4])

type FetchCall = { url: string; init?: RequestInit }

function installFetch(handler: (call: FetchCall, index: number) => Response | Promise<Response>): {
  calls: FetchCall[]
  restore: () => void
} {
  const calls: FetchCall[] = []
  const original = globalThis.fetch
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : input instanceof URL ? input.toString() : String(input)
    const call = { url, init }
    calls.push(call)
    return handler(call, calls.length - 1)
  }
  return {
    calls,
    restore() {
      globalThis.fetch = original
    },
  }
}

function audioResponse(bytes: Uint8Array = MP3, status = 200, requestId = 'req-1'): Response {
  const copy = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(copy).set(bytes)
  return new Response(copy, {
    status,
    headers: { 'request-id': requestId, 'content-type': 'audio/mpeg' },
  })
}

function textResponse(body: unknown, requestId = 'req-scribe'): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'request-id': requestId, 'content-type': 'application/json' },
  })
}

function pathname(url: string): string {
  return new URL(url).pathname
}

function header(init: RequestInit | undefined, name: string): string | undefined {
  const headers = init?.headers
  if (!headers) return undefined
  if (headers instanceof Headers) return headers.get(name) ?? undefined
  if (Array.isArray(headers)) {
    const found = headers.find(([key]) => key.toLowerCase() === name.toLowerCase())
    return found?.[1]
  }
  const record = headers as Record<string, string>
  const key = Object.keys(record).find((item) => item.toLowerCase() === name.toLowerCase())
  return key ? record[key] : undefined
}

function zipStored(files: Record<string, Uint8Array>): Uint8Array {
  const parts: Uint8Array[] = []
  for (const [name, data] of Object.entries(files)) {
    const nameBytes = new TextEncoder().encode(name)
    const headerBytes = new Uint8Array(30 + nameBytes.length + data.length)
    const view = new DataView(headerBytes.buffer)
    view.setUint32(0, 0x04034b50, true)
    view.setUint16(8, 0, true)
    view.setUint32(18, data.length, true)
    view.setUint32(22, data.length, true)
    view.setUint16(26, nameBytes.length, true)
    headerBytes.set(nameBytes, 30)
    headerBytes.set(data, 30 + nameBytes.length)
    parts.push(headerBytes)
  }
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

type Ports = {
  media: MemoryMediaPort
  submissions: MemorySubmissionPort
  ingest: MemoryIngestPort
  billing: { debits: unknown[] }
}

async function boot(): Promise<{ genvora: GenVora; ports: Ports }> {
  const ports = createMemoryPorts()
  const genvora = createTestGenVora({ ports })
  await genvora.migrate()
  return { genvora, ports }
}

function seed(
  ports: Ports,
  subjectId: string,
  featureId: string,
  input: Record<string, unknown>,
  status = 'queued',
): void {
  ports.submissions.subjects.set(subjectId, {
    featureId,
    status,
    input,
    accountId: 'acct-1',
    userId: 'user-1',
    workspaceId: 'ws-1',
  })
}

function putAudio(ports: Ports, mediaId: string): void {
  ports.media.items.set(mediaId, { subjectId: 'seed', bytes: MP3, contentType: 'audio/mpeg' })
}

describe('elevenlabs runtime', { concurrency: 1 }, () => {
  test('retry constants are 3 attempts and 1 second, and account-limit codes classify', () => {
    assert.equal(ELEVENLABS_HTTP_MAX_ATTEMPTS, 3)
    assert.equal(ELEVENLABS_HTTP_RETRY_DELAY_MS, 1000)
    const denied = new ElevenLabsHttpError('no', 402, '', 'text-to-speech', false)
    assert.equal(errorCodeFromElevenLabsFailure(denied, 'platform'), ELEVENLABS_PLATFORM_ACCOUNT_LIMIT)
    assert.equal(
      errorCodeFromElevenLabsFailure(denied, 'workspace_integration'),
      ELEVENLABS_WORKSPACE_ACCOUNT_LIMIT,
    )
    assert.equal(
      errorCodeFromElevenLabsFailure(new ElevenLabsHttpError('no', 500, '', 'text-to-speech', true), 'platform'),
      ELEVENLABS_SYSTEM_BUSY,
    )
    assert.equal(
      errorCodeFromElevenLabsFailure(new ElevenLabsHttpError('no', 429, '', 'text-to-speech', true), 'platform'),
      ELEVENLABS_SYSTEM_BUSY,
    )
    assert.equal(
      errorCodeFromElevenLabsFailure(new ElevenLabsHttpError('no', 401, '', 'text-to-speech', false), 'platform'),
      undefined,
    )
  })

  test('each ElevenLabs operation calls its URL and ingest receives bytes or text', async () => {
    const { genvora, ports } = await boot()
    const events: string[] = []
    ports.media.transform = {
      async applyAudioSpeed({ subjectId, speed }) {
        events.push(`speed:${speed}`)
        return ports.media.putTemp({ subjectId, bytes: Uint8Array.from([9]), contentType: 'audio/mpeg' })
      },
      async extractAudio({ subjectId, mediaId }) {
        events.push(`extract:${mediaId}`)
        return ports.media.putTemp({ subjectId, bytes: MP3, contentType: 'audio/wav' })
      },
      async muxAudioOntoVideo({ subjectId, videoMediaId }) {
        events.push(`mux:${videoMediaId}`)
        return ports.media.putTemp({ subjectId, bytes: Uint8Array.from([8, 8]), contentType: 'video/mp4' })
      },
    }
    const originalIngest = ports.ingest.onProviderOutput.bind(ports.ingest)
    ports.ingest.onProviderOutput = async (output) => {
      events.push(`ingest:${output.kind}`)
      await originalIngest(output)
    }
    const fetchMock = installFetch(async (call) => {
      const path = pathname(call.url)
      if (path.includes('/v1/music/stem-separation')) {
        return audioResponse(
          zipStored({
            'vocals.mp3': Uint8Array.from([9, 9]),
            'instrumental.mp3': Uint8Array.from([4, 5, 6]),
          }),
        )
      }
      if (path === '/v1/speech-to-text') {
        const model = await (call.init?.body as FormData).get('model_id')
        assert.equal(model, 'scribe_v2')
        return textResponse({ text: 'hello [sigh] there' })
      }
      return audioResponse()
    })
    try {
      seed(ports, 'tts', 'text-to-speech', {
        voiceId: VOICE,
        inlineSourceText: 'Hello',
        emotionsEnabled: false,
        speed: 1.1,
      })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'tts' } })

      seed(ports, 'tts-plain', 'text-to-speech', {
        voiceId: VOICE,
        inlineSourceText: 'Hello',
        emotionsEnabled: false,
        speed: 1,
      })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'tts-plain' } })

      putAudio(ports, AUDIO)
      seed(ports, 'sts', 'speech-to-speech', { voiceId: VOICE, audioAssetId: AUDIO, speed: 1 })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsSts, data: { subjectId: 'sts' } })

      seed(ports, 'iso', 'voice-isolation', { audioAssetId: AUDIO })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsVoiceIsolation, data: { subjectId: 'iso' } })

      seed(ports, 'music-iso', 'music-isolation', { audioAssetId: AUDIO })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsMusicIsolation, data: { subjectId: 'music-iso' } })

      seed(ports, 'music', 'ai-music', { inlineSourceText: 'soft piano', musicLengthMs: 3000, forceInstrumental: true })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsAiMusic, data: { subjectId: 'music' } })

      seed(ports, 'sfx', 'sound-effects', { inlineSourceText: 'door', durationSeconds: 2, loop: false })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsSoundEffects, data: { subjectId: 'sfx' } })

      seed(ports, 'scribe', 'transcribe-audio', { audioAssetId: AUDIO })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTranscribe, data: { subjectId: 'scribe' } })

      putAudio(ports, VIDEO)
      seed(ports, 'voice', 'change-voice', { voiceId: VOICE, videoAssetId: VIDEO })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsChangeVoice, data: { subjectId: 'voice' } })

      seed(ports, 'video', 'transcribe-video', { videoAssetId: VIDEO })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTranscribeVideo, data: { subjectId: 'video' } })

      const paths = fetchMock.calls.map((call) => pathname(call.url))
      assert.ok(paths.some((path) => path.startsWith('/v1/text-to-speech/')))
      assert.ok(paths.some((path) => path.startsWith('/v1/speech-to-speech/')))
      assert.ok(paths.includes('/v1/audio-isolation'))
      assert.ok(paths.includes('/v1/music/stem-separation'))
      assert.ok(paths.includes('/v1/music'))
      assert.ok(paths.includes('/v1/sound-generation'))
      assert.ok(paths.includes('/v1/speech-to-text'))
      assert.equal(ports.ingest.outputs.find((output) => output.subjectId === 'scribe')?.kind, 'text')
      assert.equal(ports.ingest.outputs.find((output) => output.subjectId === 'scribe')?.text, 'hello there')
      assert.equal(ports.ingest.outputs.find((output) => output.subjectId === 'video')?.text, 'hello there')
      const stem = ports.ingest.outputs.find((output) => output.subjectId === 'music-iso')
      assert.deepEqual(stem?.bytes, Uint8Array.from([4, 5, 6]))
      const changed = ports.ingest.outputs.find((output) => output.subjectId === 'voice')
      assert.equal(changed?.kind, 'bytes')
      assert.deepEqual(changed?.bytes, Uint8Array.from([8, 8]))
      assert.equal(events.filter((event) => event === 'speed:1.1').length, 1)
      assert.equal(events.includes('speed:1'), false)
      const speedAt = events.indexOf('speed:1.1')
      const ingestAt = events.findIndex((event) => event === 'ingest:bytes')
      assert.ok(speedAt >= 0 && ingestAt > speedAt)
      assert.equal(events.includes('extract:' + VIDEO), true)
      assert.equal(events.includes('mux:' + VIDEO), true)
      assert.equal(ports.billing.debits.length, 0)
      const logs = await genvora.generationLogs.list({ workspaceId: 'ws-1' })
      assert.ok(logs.items.length >= 1)
    } finally {
      fetchMock.restore()
      await genvora.close()
    }
  })

  test('a 401 is not retried and a 500 is retried up to 3', async () => {
    const { genvora, ports } = await boot()
    const fetchMock = installFetch(async () => new Response('no', { status: 401 }))
    try {
      seed(ports, 'auth', 'text-to-speech', {
        voiceId: VOICE,
        inlineSourceText: 'Hello',
        emotionsEnabled: false,
        speed: 1,
      })
      await assert.rejects(
        () => genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'auth' } }),
        (error: unknown) => error instanceof ElevenLabsHttpError && error.status === 401,
      )
      assert.equal(fetchMock.calls.length, 1)
      assert.equal(ports.submissions.subjects.get('auth')?.status, 'failed')
    } finally {
      fetchMock.restore()
      await genvora.close()
    }

    const busy = await boot()
    let attempts = 0
    const retryDelays: number[] = []
    const originalSetTimeout = globalThis.setTimeout
    globalThis.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
      const delay = timeout ?? 0
      if (delay === ELEVENLABS_HTTP_RETRY_DELAY_MS && typeof handler === 'function') {
        retryDelays.push(delay)
        return originalSetTimeout(handler, 0, ...args)
      }
      return originalSetTimeout(handler as TimerHandler, delay, ...args)
    }) as typeof setTimeout
    const busyFetch = installFetch(async () => {
      attempts += 1
      return new Response('busy', { status: 500 })
    })
    try {
      seed(busy.ports, 'busy', 'text-to-speech', {
        voiceId: VOICE,
        inlineSourceText: 'Hello',
        emotionsEnabled: false,
        speed: 1,
      })
      await assert.rejects(() =>
        busy.genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'busy' } }),
      )
      assert.equal(attempts, 3)
      assert.equal(busyFetch.calls.length, 3)
      assert.deepEqual(retryDelays, [ELEVENLABS_HTTP_RETRY_DELAY_MS, ELEVENLABS_HTTP_RETRY_DELAY_MS])
      const errors = busy.ports.submissions.statuses.filter((entry) => entry.subjectId === 'busy' && entry.status === 'failed')
      assert.equal(errors.at(-1)?.errors?.[0]?.code, ELEVENLABS_SYSTEM_BUSY)
    } finally {
      globalThis.setTimeout = originalSetTimeout
      busyFetch.restore()
      await busy.genvora.close()
    }
  })

  test('workspace and platform account limits are stored and a per-call key is not persisted', async () => {
    const { genvora, ports } = await boot()
    const fetchMock = installFetch(async () => new Response('limit', { status: 402 }))
    try {
      seed(ports, 'platform', 'sound-effects', { inlineSourceText: 'rain', durationSeconds: 1 })
      await assert.rejects(() =>
        genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsSoundEffects, data: { subjectId: 'platform' } }),
      )
      assert.equal(
        ports.submissions.statuses.find((entry) => entry.subjectId === 'platform' && entry.status === 'failed')?.errors?.[0]
          ?.code,
        ELEVENLABS_PLATFORM_ACCOUNT_LIMIT,
      )
      assert.equal(header(fetchMock.calls[0]?.init, 'xi-api-key'), 'test-elevenlabs')

      seed(ports, 'workspace', 'sound-effects', { inlineSourceText: 'rain', durationSeconds: 1 })
      await assert.rejects(() =>
        genvora.jobs.dispatch({
          name: GENVORA_JOB.elevenlabsSoundEffects,
          data: { subjectId: 'workspace', apiKey: 'workspace-key-should-not-be-stored' },
        }),
      )
      assert.equal(header(fetchMock.calls[1]?.init, 'xi-api-key'), 'workspace-key-should-not-be-stored')
      assert.equal(
        ports.submissions.statuses.find((entry) => entry.subjectId === 'workspace' && entry.status === 'failed')?.errors?.[0]
          ?.code,
        ELEVENLABS_WORKSPACE_ACCOUNT_LIMIT,
      )
      assert.equal(JSON.stringify(ports.submissions.subjects.get('workspace')?.input).includes('workspace-key'), false)
      assert.equal(JSON.stringify(genvora.config).includes('workspace-key'), false)
    } finally {
      fetchMock.restore()
      await genvora.close()
    }
  })

  test('speed 1 skips applyAudioSpeed and a missing transform does not skip', async () => {
    const { genvora, ports } = await boot()
    let speedCalls = 0
    ports.media.transform = {
      async applyAudioSpeed({ subjectId }) {
        speedCalls += 1
        return ports.media.putTemp({ subjectId, bytes: Uint8Array.from([3]), contentType: 'audio/mpeg' })
      },
    }
    const fetchMock = installFetch(async () => audioResponse())
    try {
      seed(ports, 'one', 'text-to-speech', {
        voiceId: VOICE,
        inlineSourceText: 'Hello',
        emotionsEnabled: false,
        speed: 1,
      })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'one' } })
      assert.equal(speedCalls, 0)
      assert.equal(ports.ingest.outputs.length, 1)
    } finally {
      fetchMock.restore()
      await genvora.close()
    }

    const missing = await boot()
    const missingFetch = installFetch(async () => audioResponse())
    try {
      seed(missing.ports, 'fast', 'text-to-speech', {
        voiceId: VOICE,
        inlineSourceText: 'Hello',
        emotionsEnabled: false,
        speed: 1.1,
      })
      await assert.rejects(
        () => missing.genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'fast' } }),
        (error: unknown) => {
          assert.equal((error as { code?: string }).code, MEDIA_TRANSFORM_UNAVAILABLE)
          return true
        },
      )
      assert.equal(missing.ports.ingest.outputs.length, 0)
    } finally {
      missingFetch.restore()
      await missing.genvora.close()
    }
  })

  test('emotions require prompt rewrite and do not drop tags', async () => {
    const { genvora, ports } = await boot()
    const fetchMock = installFetch(async () => audioResponse())
    try {
      seed(ports, 'emo', 'text-to-speech', {
        voiceId: VOICE,
        inlineSourceText: 'Hello',
        emotionsEnabled: true,
        speed: 1,
      })
      await assert.rejects(
        () => genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'emo' } }),
        (error: unknown) => (error as { code?: string }).code === PROMPT_REWRITE_UNAVAILABLE,
      )
      assert.equal(fetchMock.calls.length, 0)
      assert.equal(ports.ingest.outputs.length, 0)
    } finally {
      fetchMock.restore()
      await genvora.close()
    }

    const tagged = await boot()
    tagged.genvora.ports.promptRewrite = {
      async rewrite({ text }) {
        return `[excited] ${text}`
      },
    }
    const taggedFetch = installFetch(async (call) => {
      const body = JSON.parse(String(call.init?.body)) as { inputs?: Array<{ text?: string }> }
      assert.equal(body.inputs?.[0]?.text, '[excited] Hello')
      return audioResponse()
    })
    try {
      seed(tagged.ports, 'tags', 'text-to-speech', {
        voiceId: VOICE,
        inlineSourceText: 'Hello',
        emotionsEnabled: true,
        speed: 1,
      })
      await tagged.genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'tags' } })
      assert.equal(pathname(taggedFetch.calls[0]?.url ?? ''), '/v1/text-to-dialogue')
      assert.equal(tagged.ports.ingest.outputs[0]?.kind, 'bytes')
    } finally {
      taggedFetch.restore()
      await tagged.genvora.close()
    }
  })

  test('two speech clips are crossfaded once and one clip is not joined', async () => {
    const { genvora, ports } = await boot()
    const events: string[] = []
    const joined = Uint8Array.from([7, 7, 7])
    const sped = Uint8Array.from([9])
    ports.media.transform = {
      async crossfadeAudio(input) {
        events.push('crossfade')
        assert.deepEqual(Object.keys(input).sort(), ['crossfadeSeconds', 'mediaIds', 'subjectId'])
        assert.equal(input.mediaIds.length, 2)
        assert.equal(input.crossfadeSeconds, 0.25)
        return ports.media.putTemp({ subjectId: input.subjectId, bytes: joined, contentType: 'audio/mpeg' })
      },
      async applyAudioSpeed({ subjectId, speed }) {
        events.push(`speed:${speed}`)
        return ports.media.putTemp({ subjectId, bytes: sped, contentType: 'audio/mpeg' })
      },
    }
    const fetchMock = installFetch(async () => audioResponse(Uint8Array.from([1])))
    const longScript = `${'a'.repeat(359)}. Short end.`
    try {
      seed(ports, 'two', 'text-to-speech', {
        voiceId: VOICE,
        inlineSourceText: longScript,
        emotionsEnabled: false,
        speed: 1,
      })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'two' } })
      assert.equal(fetchMock.calls.length, 2)
      assert.deepEqual(events, ['crossfade'])
      assert.deepEqual(ports.ingest.outputs.find((output) => output.subjectId === 'two')?.bytes, joined)

      seed(ports, 'one-clip', 'text-to-speech', {
        voiceId: VOICE,
        inlineSourceText: 'Hello',
        emotionsEnabled: false,
        speed: 1,
      })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'one-clip' } })
      assert.equal(fetchMock.calls.length, 3)
      assert.deepEqual(events, ['crossfade'])

      events.length = 0
      seed(ports, 'two-fast', 'text-to-speech', {
        voiceId: VOICE,
        inlineSourceText: longScript,
        emotionsEnabled: false,
        speed: 1.1,
      })
      await genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'two-fast' } })
      assert.deepEqual(events, ['crossfade', 'speed:1.1'])
      assert.deepEqual(ports.ingest.outputs.find((output) => output.subjectId === 'two-fast')?.bytes, sped)
    } finally {
      fetchMock.restore()
      await genvora.close()
    }

    const missing = await boot()
    const missingFetch = installFetch(async () => audioResponse(Uint8Array.from([1])))
    try {
      seed(missing.ports, 'two-missing', 'text-to-speech', {
        voiceId: VOICE,
        inlineSourceText: longScript,
        emotionsEnabled: false,
        speed: 1,
      })
      await assert.rejects(
        () => missing.genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'two-missing' } }),
        (error: unknown) => {
          assert.equal((error as { code?: string }).code, MEDIA_TRANSFORM_UNAVAILABLE)
          return true
        },
      )
      assert.equal(missing.ports.ingest.outputs.length, 0)
    } finally {
      missingFetch.restore()
      await missing.genvora.close()
    }
  })

  test('ingest failure does not write the success log', async () => {
    const { genvora, ports } = await boot()
    const fetchMock = installFetch(async () => audioResponse(MP3, 200, 'req-ingest'))
    ports.ingest.onProviderOutput = () => {
      throw new Error('ingest down')
    }
    try {
      seed(ports, 'ingest', 'text-to-speech', {
        voiceId: VOICE,
        inlineSourceText: 'Hello',
        emotionsEnabled: false,
        speed: 1,
      })
      await assert.rejects(() =>
        genvora.jobs.dispatch({ name: GENVORA_JOB.elevenlabsTts, data: { subjectId: 'ingest' } }),
      )
      const logs = await genvora.generationLogs.list({ workspaceId: 'ws-1' })
      assert.equal(logs.items.length, 0)
      const request = await genvora.providerRequests.findByRequestIds('ingest', ['req-ingest'])
      assert.equal(request?.status, 'failed')
      assert.notEqual(request?.status, 'succeeded')
      assert.equal(ports.submissions.subjects.get('ingest')?.status, 'failed')
    } finally {
      fetchMock.restore()
      await genvora.close()
    }
  })

  test('billing enrichment stores character count and probed duration', async () => {
    const ports = createMemoryPorts()
    const genvora = createTestGenVora({ ports })
    const added: { name: string; apiKey?: string }[] = []
    ports.media.items.set(TEXT, { subjectId: 'seed', bytes: new TextEncoder().encode('Hello asset'), contentType: 'text/plain' })
    ports.media.probe = async ({ mediaId }) => (mediaId === AUDIO ? { durationSeconds: 12.5 } : {})
    ports.submissions.subjects.set('tts-inline', {
      featureId: 'text-to-speech',
      status: 'pending',
      input: { voiceId: VOICE, inlineSourceText: 'Hello', emotionsEnabled: false, speed: 1 },
      accountId: 'acct-1',
      userId: 'user-1',
      workspaceId: 'ws-1',
    })
    ports.submissions.subjects.set('tts-asset', {
      featureId: 'text-to-speech',
      status: 'pending',
      input: { voiceId: VOICE, textAssetId: TEXT, emotionsEnabled: false, speed: 1 },
      accountId: 'acct-1',
      userId: 'user-1',
    })
    ports.submissions.subjects.set('sts', {
      featureId: 'speech-to-speech',
      status: 'pending',
      input: { voiceId: VOICE, audioAssetId: AUDIO, speed: 1, apiKey: 'not-stored-key' },
      accountId: 'acct-1',
      userId: 'user-1',
    })
    try {
      await genvora.migrate()
      await genvora.submissions.process('tts-inline', {
        openQueue: async () => ({
          name: 'genvora',
          async add(name, data) {
            added.push({ name, apiKey: data.apiKey })
            return { id: '1' }
          },
          async close() {},
        }),
      })
      await genvora.submissions.process('tts-asset', {
        openQueue: async () => ({
          name: 'genvora',
          async add() {
            return { id: '2' }
          },
          async close() {},
        }),
      })
      await genvora.submissions.process('sts', {
        openQueue: async () => ({
          name: 'genvora',
          async add(_name, data) {
            added.push({ name: 'sts', apiKey: data.apiKey })
            return { id: '3' }
          },
          async close() {},
        }),
      })
      const inline = ports.submissions.subjects.get('tts-inline')?.input as { billableCharacterCount?: number }
      const asset = ports.submissions.subjects.get('tts-asset')?.input as { billableCharacterCount?: number }
      const speech = ports.submissions.subjects.get('sts')?.input as { audioDurationSeconds?: number; apiKey?: string }
      assert.equal(inline.billableCharacterCount, 5)
      assert.equal(asset.billableCharacterCount, 'Hello asset'.length)
      assert.equal(speech.audioDurationSeconds, 12.5)
      assert.equal(speech.apiKey, undefined)
      assert.equal(added.find((job) => job.name === 'sts')?.apiKey, 'not-stored-key')
      assert.equal(ports.billing.debits.length, 3)
      assert.equal(ports.billing.debits[0]?.idempotencyKey, 'genvora:debit:tts-inline')
      assert.equal(ports.billing.debits[0]?.metadata?.billableCharacterCount, 5)
      assert.equal(ports.submissions.subjects.get('tts-inline')?.status, 'queued')
    } finally {
      await genvora.close()
    }
  })
})
