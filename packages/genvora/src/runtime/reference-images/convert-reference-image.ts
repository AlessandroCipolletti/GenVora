import { createRequire } from 'node:module'
import type { ImageInputRestrictions } from '../../registry/types.js'

/**
 * Sharp is a worker dependency.
 * Do not import this module from a browser path.
 */
const require = createRequire(import.meta.url)

export type ReferenceImageCompressionRules = Pick<
  ImageInputRestrictions,
  'maxWidth' | 'maxHeight' | 'maxFileSizeBytes'
>

type SharpInstance = {
  metadata(): Promise<{ width?: number; height?: number }>
  rotate(): SharpInstance
  resize(
    width: number,
    height: number,
    options: { fit: 'inside'; withoutEnlargement: boolean },
  ): SharpInstance
  png(options: { compressionLevel: number; adaptiveFiltering: boolean }): SharpInstance
  toBuffer(): Promise<Buffer>
}

type SharpFactory = (input?: Buffer | Uint8Array) => SharpInstance

function loadSharp(): SharpFactory {
  const loaded = require('sharp') as SharpFactory | { default?: SharpFactory }
  if (typeof loaded === 'function') return loaded
  if (loaded.default && typeof loaded.default === 'function') return loaded.default
  throw new Error('SHARP_UNAVAILABLE')
}

export function referenceImageMeetsRestrictions(
  inspection: { width: number; height: number; fileSizeBytes: number },
  rules?: ReferenceImageCompressionRules,
): boolean {
  if (!rules?.maxWidth && !rules?.maxHeight && !rules?.maxFileSizeBytes) return true
  return (
    (!rules.maxWidth || inspection.width <= rules.maxWidth) &&
    (!rules.maxHeight || inspection.height <= rules.maxHeight) &&
    (!rules.maxFileSizeBytes || inspection.fileSizeBytes <= rules.maxFileSizeBytes)
  )
}

/**
 * Resize a reference image so it fits optional max dimensions and file size.
 * Returns null when the buffer cannot be made to fit.
 */
export async function convertReferenceImageBuffer(
  inputBuffer: Buffer | Uint8Array,
  rules: ReferenceImageCompressionRules | undefined,
): Promise<{ buffer: Buffer; width: number; height: number } | null> {
  const sharp = loadSharp()
  const source = Buffer.isBuffer(inputBuffer) ? inputBuffer : Buffer.from(inputBuffer)
  const meta = await sharp(source).metadata()
  const originalWidth = meta.width ?? 0
  const originalHeight = meta.height ?? 0
  if (!originalWidth || !originalHeight) return null

  const maxWidth = rules?.maxWidth ?? originalWidth
  const maxHeight = rules?.maxHeight ?? originalHeight
  const maxFileSizeBytes = rules?.maxFileSizeBytes
  const pngOptions = { compressionLevel: 9, adaptiveFiltering: true }
  let scale = 1
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const targetW = Math.max(1, Math.floor(Math.min(originalWidth, maxWidth) * scale))
    const targetH = Math.max(1, Math.floor(Math.min(originalHeight, maxHeight) * scale))
    const candidate = await sharp(source)
      .rotate()
      .resize(targetW, targetH, { fit: 'inside', withoutEnlargement: true })
      .png(pngOptions)
      .toBuffer()
    const candidateMeta = await sharp(candidate).metadata()
    const width = candidateMeta.width ?? 0
    const height = candidateMeta.height ?? 0
    const okResolution = (!rules?.maxWidth || width <= rules.maxWidth) && (!rules?.maxHeight || height <= rules.maxHeight)
    const okSize = maxFileSizeBytes == null || candidate.length <= maxFileSizeBytes
    if (okResolution && okSize) return { buffer: candidate, width, height }
    scale *= 0.85
  }
  return null
}
