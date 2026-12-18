import { readFile } from 'node:fs/promises'
import type { Readable } from 'node:stream'
import type { MediaByteStream, MediaPort } from '../../server/ports.js'

/** Bytes for a media id. A path read uses the filesystem. A stream is collected. */
export async function readMediaBytes(media: MediaPort, subjectId: string, mediaId: string): Promise<Uint8Array> {
  return bytesFromMediaRead(await media.openRead({ subjectId, mediaId }))
}

/** Bytes for an already opened media read. */
export async function bytesFromMediaRead(opened: Awaited<ReturnType<MediaPort['openRead']>>): Promise<Uint8Array> {
  if (opened.kind === 'path') {
    return new Uint8Array(await readFile(opened.path))
  }
  return readByteStream(opened.stream)
}

/** Text for billing and prompts. `readText` wins. Otherwise the bytes are decoded as UTF-8. */
export async function readMediaText(media: MediaPort, subjectId: string, mediaId: string): Promise<string> {
  if (typeof media.readText === 'function') {
    return (await media.readText({ subjectId, mediaId })).trim()
  }
  const bytes = await readMediaBytes(media, subjectId, mediaId)
  return new TextDecoder().decode(bytes).trim()
}

export async function resolveSourceText(
  media: MediaPort,
  subjectId: string,
  input: { inlineSourceText?: unknown; textAssetId?: unknown },
): Promise<string> {
  const inline = typeof input.inlineSourceText === 'string' ? input.inlineSourceText.trim() : ''
  if (inline.length > 0) return inline
  const textAssetId = typeof input.textAssetId === 'string' ? input.textAssetId.trim() : ''
  if (!textAssetId) throw new Error('Text source is missing')
  const text = await readMediaText(media, subjectId, textAssetId)
  if (!text) throw new Error('Source text is empty')
  return text
}

async function readByteStream(stream: MediaByteStream): Promise<Uint8Array> {
  if (isNodeStream(stream)) {
    const chunks: Buffer[] = []
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }
    return new Uint8Array(Buffer.concat(chunks))
  }
  const reader = stream.getReader()
  const parts: Uint8Array[] = []
  for (;;) {
    const next = await reader.read()
    if (next.done) break
    if (next.value) parts.push(next.value)
  }
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.byteLength
  }
  return out
}

function isNodeStream(stream: MediaByteStream): stream is Readable {
  return typeof (stream as Readable)[Symbol.asyncIterator] === 'function'
}
