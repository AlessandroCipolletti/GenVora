import { inflateRawSync } from 'node:zlib'
import { pickInstrumentalStemEntryName } from '../../registry/elevenlabsStemSeparation.js'

/**
 * Reads stored and deflate entries from a ZIP local-file sequence.
 * Music isolation uses this to pick the instrumental stem. It does not shell out.
 */
export function unzipEntries(zip: Uint8Array): Map<string, Uint8Array> {
  const entries = new Map<string, Uint8Array>()
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
  let offset = 0
  while (offset + 30 <= zip.length) {
    const signature = view.getUint32(offset, true)
    if (signature === 0x02014b50 || signature === 0x06054b50) break
    if (signature !== 0x04034b50) break
    const flags = view.getUint16(offset + 6, true)
    const method = view.getUint16(offset + 8, true)
    const compressedSize = view.getUint32(offset + 18, true)
    const nameLength = view.getUint16(offset + 26, true)
    const extraLength = view.getUint16(offset + 28, true)
    const nameStart = offset + 30
    const name = new TextDecoder().decode(zip.subarray(nameStart, nameStart + nameLength))
    const dataStart = nameStart + nameLength + extraLength
    if ((flags & 0x8) !== 0 && compressedSize === 0) {
      throw new Error('ZIP data descriptors are not supported')
    }
    if (dataStart + compressedSize > zip.length) {
      throw new Error('ZIP entry exceeds the archive')
    }
    const compressed = zip.subarray(dataStart, dataStart + compressedSize)
    const data = inflateEntry(method, compressed)
    if (name.length > 0 && !name.endsWith('/')) entries.set(name, data)
    offset = dataStart + compressedSize
  }
  return entries
}

function inflateEntry(method: number, compressed: Uint8Array): Uint8Array {
  if (method === 0) return compressed
  if (method === 8) return new Uint8Array(inflateRawSync(compressed))
  throw new Error(`Unsupported ZIP method ${method}`)
}

/** Instrumental stem bytes from an ElevenLabs stem-separation ZIP. */
export function extractInstrumentalStem(zip: Uint8Array): Uint8Array {
  const entries = unzipEntries(zip)
  const name = pickInstrumentalStemEntryName([...entries.keys()])
  const data = entries.get(name)
  if (!data?.length) throw new Error(`Instrumental stem file is empty: ${name}`)
  return data
}
