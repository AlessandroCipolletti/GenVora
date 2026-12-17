import type { ImageInputRestrictions } from '../../registry/types.js'
import type { MediaPort, MediaProbe } from '../../server/ports.js'
import { readMediaBytes } from '../jobs/media-bytes.js'
import { PrepFailedError } from '../prep/fail.js'
import {
  convertReferenceImageBuffer,
  type ReferenceImageCompressionRules,
} from './convert-reference-image.js'

/**
 * Reads a reference image through MediaPort and stores a resized copy with putTemp
 * when the probe shows it exceeds the Fal payload limits.
 * Sharp stays inside the converter and is a worker dependency.
 */
export async function resolveProviderImageId(input: {
  media: MediaPort
  subjectId: string
  mediaId: string
  rules?: ReferenceImageCompressionRules
}): Promise<string> {
  const rules = input.rules
  if (!rules?.maxWidth && !rules?.maxHeight && !rules?.maxFileSizeBytes) return input.mediaId
  const probe = await input.media.probe({ subjectId: input.subjectId, mediaId: input.mediaId })
  if (!imageExceedsRestrictions(probe, rules)) return input.mediaId
  const bytes = await readMediaBytes(input.media, input.subjectId, input.mediaId)
  const converted = await convertReferenceImageBuffer(bytes, rules)
  if (!converted) {
    throw new PrepFailedError('Unable to compress image to meet restrictions')
  }
  const stored = await input.media.putTemp({
    subjectId: input.subjectId,
    bytes: new Uint8Array(converted.buffer),
    contentType: 'image/png',
  })
  return stored.storagePath
}

export function imageExceedsRestrictions(probe: MediaProbe, rules?: ImageInputRestrictions): boolean {
  if (!rules) return false
  if (rules.maxWidth != null && rules.maxWidth > 0 && typeof probe.width === 'number' && probe.width > rules.maxWidth) {
    return true
  }
  if (
    rules.maxHeight != null &&
    rules.maxHeight > 0 &&
    typeof probe.height === 'number' &&
    probe.height > rules.maxHeight
  ) {
    return true
  }
  if (
    rules.maxFileSizeBytes != null &&
    rules.maxFileSizeBytes > 0 &&
    typeof probe.fileSizeBytes === 'number' &&
    probe.fileSizeBytes > rules.maxFileSizeBytes
  ) {
    return true
  }
  return false
}
