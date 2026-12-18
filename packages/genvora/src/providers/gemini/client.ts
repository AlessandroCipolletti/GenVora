import { createPartFromUri, createUserContent, GoogleGenAI, ThinkingLevel } from '@google/genai'

export const GEMINI_API_KEY_MISSING = 'GEMINI_API_KEY_MISSING'

export type GeminiUploadedFile = {
  name?: string
  uri?: string
  mimeType?: string
  state?: string
}

export type GeminiContentPart =
  | { text: string }
  | { fileUri: string; mimeType: string; videoFps?: number }

export type GeminiGenerateRequest = {
  model: string
  parts: readonly GeminiContentPart[]
  maxOutputTokens?: number
  thinkingLevel?: 'medium'
}

export type GeminiGenerateClient = {
  upload(input: { bytes: Uint8Array; mimeType: string }): Promise<GeminiUploadedFile>
  getFile(name: string): Promise<GeminiUploadedFile>
  deleteFile(name: string): Promise<void>
  generateContent(input: GeminiGenerateRequest): Promise<{ text: string }>
}

const FILE_ACTIVE_TIMEOUT_MS = 120_000
const FILE_ACTIVE_POLL_MS = 1_500

/** Google GenAI client. Tests pass their own `GeminiGenerateClient` and do not call this. */
export function createGoogleGeminiClient(apiKey: string): GeminiGenerateClient {
  const ai = new GoogleGenAI({ apiKey })
  return {
    async upload({ bytes, mimeType }) {
      const copy = new Uint8Array(bytes.byteLength)
      copy.set(bytes)
      const uploaded = await ai.files.upload({
        file: new Blob([copy.buffer], { type: mimeType }),
        config: { mimeType },
      })
      return normalizeFile(uploaded)
    },
    async getFile(name) {
      return normalizeFile(await ai.files.get({ name }))
    },
    async deleteFile(name) {
      await ai.files.delete({ name })
    },
    async generateContent(input) {
      const parts = input.parts.map((part) => {
        if ('text' in part) return part.text
        if (part.videoFps != null) {
          return {
            fileData: { fileUri: part.fileUri, mimeType: part.mimeType },
            videoMetadata: { fps: part.videoFps },
          }
        }
        return createPartFromUri(part.fileUri, part.mimeType)
      })
      const config: { maxOutputTokens?: number; thinkingConfig?: { thinkingLevel: ThinkingLevel } } = {}
      if (input.maxOutputTokens != null) config.maxOutputTokens = input.maxOutputTokens
      if (input.thinkingLevel === 'medium') config.thinkingConfig = { thinkingLevel: ThinkingLevel.MEDIUM }
      const response = await ai.models.generateContent({
        model: input.model,
        contents: createUserContent(parts),
        ...(Object.keys(config).length > 0 ? { config } : {}),
      })
      return { text: response.text?.trim() ?? '' }
    },
  }
}

export async function waitForGeminiFile(
  client: GeminiGenerateClient,
  uploaded: GeminiUploadedFile,
): Promise<GeminiUploadedFile> {
  if (!uploaded.name) return uploaded
  const deadline = Date.now() + FILE_ACTIVE_TIMEOUT_MS
  let last = fileState(uploaded.state)
  while (Date.now() < deadline) {
    const file = await client.getFile(uploaded.name)
    last = fileState(file.state) ?? last
    if (last === 'ACTIVE') return file
    if (last === 'FAILED') throw coded('PROVIDER_FAILED', 'Gemini file failed to process')
    await new Promise((resolve) => setTimeout(resolve, FILE_ACTIVE_POLL_MS))
  }
  throw coded('PROVIDER_FAILED', 'Gemini file did not become ACTIVE')
}

function normalizeFile(file: { name?: string; uri?: string; mimeType?: string; state?: unknown }): GeminiUploadedFile {
  return {
    name: file.name,
    uri: file.uri,
    mimeType: file.mimeType,
    state: fileState(file.state) ?? undefined,
  }
}

function fileState(state: unknown): string | undefined {
  if (typeof state === 'string') return state.toUpperCase()
  if (state && typeof state === 'object' && 'name' in state && typeof (state as { name?: unknown }).name === 'string') {
    return (state as { name: string }).name.toUpperCase()
  }
  return undefined
}

function coded(code: string, message: string): Error {
  const error = new Error(message)
  Object.assign(error, { code })
  return error
}
