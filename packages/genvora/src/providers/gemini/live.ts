import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai'
import { GEMINI_LIVE_TRANSLATE_MODEL_ID, TRANSLATE_AUDIO_MAX_DURATION_SECONDS } from '../../registry/direct/translate-audio.js'

const execFileAsync = promisify(execFile)

const PCM_INPUT_RATE_HZ = 16_000
const PCM_OUTPUT_RATE_HZ = 24_000
const LEADING_SILENCE_SECONDS = 3
const CHUNK_BYTES = 3_200
const CHUNK_PACE_MS = 100
const SETUP_TIMEOUT_MS = 30_000
const OUTPUT_IDLE_MS = 15_000
const MIN_WAIT_AFTER_UPLOAD_MS = 15_000
const OUTPUT_DURATION_MARGIN = 1.15
const MIN_OUTPUT_FRACTION = 0.75
const PCM_MIME = 'audio/pcm;rate=16000'

export type GeminiLiveTranslateRequest = {
  sourceBytes: Uint8Array
  sourceDurationSeconds?: number
  targetLanguageCode: string
  echoTargetLanguage: boolean
  model: string
}

export type GeminiLiveTranslateClient = {
  translate(input: GeminiLiveTranslateRequest): Promise<{ wav: Uint8Array }>
}

/** Google Live session. Tests pass their own client and do not call this. */
export function createGoogleGeminiLiveClient(apiKey: string): GeminiLiveTranslateClient {
  return {
    async translate(input) {
      if (input.model !== GEMINI_LIVE_TRANSLATE_MODEL_ID) {
        throw coded('INPUT_INVALID', 'Translate Audio model is not the Live translate model')
      }
      const directory = await mkdtemp(join(tmpdir(), 'genvora-gemini-live-'))
      try {
        const sourcePath = join(directory, 'source.bin')
        const pcmPath = join(directory, 'input.pcm')
        await writeFile(sourcePath, input.sourceBytes)
        await resampleToPcm16k(sourcePath, pcmPath)
        const pcm = await readFile(pcmPath)
        const sourceDurationSeconds = Math.max(0, pcm.length / 32_000 - LEADING_SILENCE_SECONDS)
        if (sourceDurationSeconds < 0.1 || pcm.length < 2) {
          throw coded('INPUT_INVALID', 'Gemini Live translation requires audible speech in the source audio')
        }
        if (sourceDurationSeconds > TRANSLATE_AUDIO_MAX_DURATION_SECONDS) {
          throw coded('INPUT_INVALID', `Audio must be ${TRANSLATE_AUDIO_MAX_DURATION_SECONDS} seconds or less`)
        }
        const collected = await streamLiveSession(apiKey, pcm, input, sourceDurationSeconds)
        return { wav: wavFromPcm24k(collected, sourceDurationSeconds * OUTPUT_DURATION_MARGIN) }
      } finally {
        await rm(directory, { recursive: true, force: true }).catch(() => undefined)
      }
    },
  }
}

async function resampleToPcm16k(sourcePath: string, outputPath: string): Promise<void> {
  const args = [
    '-f',
    'lavfi',
    '-t',
    String(LEADING_SILENCE_SECONDS),
    '-i',
    `anullsrc=r=${PCM_INPUT_RATE_HZ}:cl=mono`,
    '-i',
    sourcePath,
    '-filter_complex',
    '[0:a][1:a]concat=n=2:v=0:a=1',
    '-vn',
    '-ac',
    '1',
    '-ar',
    String(PCM_INPUT_RATE_HZ),
    '-f',
    's16le',
    '-acodec',
    'pcm_s16le',
    '-y',
    outputPath,
  ]
  await execFileAsync('ffmpeg', args).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') throw coded('FFMPEG_UNAVAILABLE', 'ffmpeg is not on PATH')
    throw coded('INPUT_INVALID', 'Gemini Live translation could not read the source audio')
  })
}

async function streamLiveSession(
  apiKey: string,
  pcm: Buffer,
  input: GeminiLiveTranslateRequest,
  sourceDurationSeconds: number,
): Promise<Buffer[]> {
  const ai = new GoogleGenAI({ apiKey })
  const outputChunks: Buffer[] = []
  const seen = new Set<string>()
  let outputByteCount = 0
  let lastOutputAt = 0
  let liveError: Error | null = null
  let closed = false
  let generationComplete = false
  let setupComplete = false
  let acceptOutput = false
  let resolveSetup: (() => void) | null = null
  let rejectSetup: ((error: Error) => void) | null = null
  const setupPromise = new Promise<void>((resolve, reject) => {
    resolveSetup = resolve
    rejectSetup = reject
  })
  const setupTimeout = setTimeout(() => {
    if (!setupComplete) rejectSetup?.(coded('PROVIDER_FAILED', 'Gemini Live translation setup timed out'))
  }, SETUP_TIMEOUT_MS)

  const append = (data: string | Uint8Array | undefined) => {
    if (!acceptOutput || data == null) return
    const key = typeof data === 'string' ? data : Buffer.from(data).toString('base64')
    if (seen.has(key)) return
    seen.add(key)
    let chunk = typeof data === 'string' ? Buffer.from(data, 'base64') : Buffer.from(data)
    if (chunk.length < 2) return
    if (chunk.length % 2 !== 0) chunk = chunk.subarray(0, chunk.length - 1)
    if (chunk.length === 0) return
    outputChunks.push(chunk)
    outputByteCount += chunk.length
    lastOutputAt = Date.now()
  }

  const session = await ai.live.connect({
    model: input.model,
    config: {
      responseModalities: [Modality.AUDIO],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      translationConfig: {
        targetLanguageCode: input.targetLanguageCode,
        echoTargetLanguage: input.echoTargetLanguage,
      },
    },
    callbacks: {
      onmessage: (message: LiveServerMessage) => {
        if (message.setupComplete && !setupComplete) {
          setupComplete = true
          clearTimeout(setupTimeout)
          resolveSetup?.()
        }
        const content = message.serverContent
        if (content?.interrupted) {
          outputChunks.length = 0
          seen.clear()
          outputByteCount = 0
          lastOutputAt = 0
        }
        if (content?.generationComplete || content?.turnComplete) generationComplete = true
        for (const part of content?.modelTurn?.parts ?? []) {
          append(part.inlineData?.data)
        }
      },
      onerror: (error: { message?: string; error?: unknown }) => {
        const nested = error.error
        const message =
          error.message ||
          (nested instanceof Error ? nested.message : typeof nested === 'string' ? nested : 'Gemini Live translation failed')
        liveError = coded('PROVIDER_FAILED', message)
        if (!setupComplete) {
          clearTimeout(setupTimeout)
          rejectSetup?.(liveError)
        }
      },
      onclose: () => {
        closed = true
        if (!setupComplete) {
          clearTimeout(setupTimeout)
          rejectSetup?.(coded('PROVIDER_FAILED', 'Gemini Live translation connection closed before setup'))
        }
      },
    },
  })

  try {
    await setupPromise
    acceptOutput = true
    for (let offset = 0; offset < pcm.length; offset += CHUNK_BYTES) {
      const chunk = pcm.subarray(offset, offset + CHUNK_BYTES)
      session.sendRealtimeInput({
        audio: { data: chunk.toString('base64'), mimeType: PCM_MIME },
      })
      if (offset + CHUNK_BYTES < pcm.length) await sleep(CHUNK_PACE_MS)
    }
    session.sendRealtimeInput({ audioStreamEnd: true })
    const uploadFinishedAt = Date.now()
    const pacedUploadMs = Math.ceil((pcm.length / 32_000) * 1_000)
    const maxOutputByteCount = Math.ceil(sourceDurationSeconds * 48_000 * OUTPUT_DURATION_MARGIN)
    const minOutputByteCount = Math.floor(sourceDurationSeconds * 48_000 * MIN_OUTPUT_FRACTION)
    const maxWaitMs = Math.min(600_000, pacedUploadMs + Math.ceil(sourceDurationSeconds * 1_000) * 4 + 90_000)
    try {
      await waitForOutput({
        hasOutput: () => outputChunks.length > 0,
        getOutputByteCount: () => outputByteCount,
        isGenerationComplete: () => generationComplete,
        isClosed: () => closed,
        getLastOutputAt: () => lastOutputAt,
        getUploadFinishedAt: () => uploadFinishedAt,
        getError: () => liveError,
        maxWaitMs,
        idleMs: OUTPUT_IDLE_MS,
        minWaitAfterUploadMs: MIN_WAIT_AFTER_UPLOAD_MS,
        maxOutputByteCount,
        minOutputByteCount,
      })
    } catch (error) {
      const outputTooShort = outputChunks.length > 0 && outputByteCount < minOutputByteCount
      if (outputChunks.length === 0 || outputTooShort) throw error
    }
    if (liveError) throw liveError
    if (outputChunks.length === 0) {
      throw coded(
        'PROVIDER_FAILED',
        input.echoTargetLanguage
          ? 'Gemini Live translation returned empty audio'
          : 'Gemini Live translation returned no audio',
      )
    }
    return outputChunks
  } finally {
    clearTimeout(setupTimeout)
    session.close()
  }
}

async function waitForOutput(params: {
  hasOutput(): boolean
  getOutputByteCount(): number
  isGenerationComplete(): boolean
  isClosed(): boolean
  getLastOutputAt(): number
  getUploadFinishedAt(): number
  getError(): Error | null
  maxWaitMs: number
  idleMs: number
  minWaitAfterUploadMs: number
  maxOutputByteCount: number
  minOutputByteCount: number
}): Promise<void> {
  const startedAt = Date.now()
  while (Date.now() - startedAt < params.maxWaitMs) {
    const error = params.getError()
    if (error) throw error
    const uploadFinishedAt = params.getUploadFinishedAt()
    const elapsedSinceUpload = uploadFinishedAt > 0 ? Date.now() - uploadFinishedAt : 0
    const minWaitSatisfied = uploadFinishedAt === 0 || elapsedSinceUpload >= params.minWaitAfterUploadMs
    if (params.isGenerationComplete() && !params.hasOutput() && minWaitSatisfied) return
    if (params.hasOutput()) {
      const outputByteCount = params.getOutputByteCount()
      if (outputByteCount >= params.maxOutputByteCount) return
      const idleElapsed = params.getLastOutputAt() > 0 ? Date.now() - params.getLastOutputAt() : 0
      if (params.isGenerationComplete() && minWaitSatisfied && idleElapsed >= 2_000) return
      if (idleElapsed >= params.idleMs && minWaitSatisfied && outputByteCount >= params.minOutputByteCount) return
    }
    if (params.isClosed() && minWaitSatisfied && (!params.hasOutput() || params.getOutputByteCount() >= params.minOutputByteCount)) {
      return
    }
    await sleep(250)
  }
  throw coded('PROVIDER_FAILED', 'Gemini Live translation timed out while waiting for output')
}

function wavFromPcm24k(chunks: Buffer[], maxDurationSeconds: number): Uint8Array {
  let pcm: Buffer = Buffer.concat(chunks)
  if (Number.isFinite(maxDurationSeconds) && maxDurationSeconds > 0) {
    const maxBytes = Math.ceil(maxDurationSeconds * PCM_OUTPUT_RATE_HZ * 2)
    if (maxBytes < pcm.length) pcm = pcm.subarray(0, maxBytes)
  }
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(PCM_OUTPUT_RATE_HZ, 24)
  header.writeUInt32LE(PCM_OUTPUT_RATE_HZ * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(pcm.length, 40)
  return new Uint8Array(Buffer.concat([header, pcm]))
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function coded(code: string, message: string): Error {
  const error = new Error(message)
  Object.assign(error, { code })
  return error
}
