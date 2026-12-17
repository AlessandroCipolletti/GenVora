import { callMediaTransform, type MediaPort } from '../../server/ports.js'
import { readMediaBytes } from './media-bytes.js'
import { schema } from '../job-schemas/audio-apply-playback-speed.js'

const SPEED_EPSILON = 1e-4

/** Eleven v4 has no native speed. A speed of 1 does not call the transform. */
export function playbackSpeedNeedsTransform(speed: number): boolean {
  return Math.abs(speed - 1) > SPEED_EPSILON
}

/**
 * Applies playback speed through MediaPort, then returns the finished bytes.
 * Speed is the number already stored on the generation input. This does not read shell arguments.
 * A missing `applyAudioSpeed` throws `MEDIA_TRANSFORM_UNAVAILABLE` instead of returning the original bytes.
 */
export async function applyPlaybackSpeed(
  media: MediaPort,
  subjectId: string,
  bytes: Uint8Array,
  contentType: string,
  speed: number,
): Promise<Uint8Array> {
  if (!playbackSpeedNeedsTransform(speed)) return bytes
  const temp = await media.putTemp({ subjectId, bytes, contentType })
  const parsed = schema.parse({ subjectId, mediaId: temp.storagePath, speed })
  const transformed = await callMediaTransform(media, 'applyAudioSpeed', {
    subjectId: parsed.subjectId,
    mediaId: parsed.mediaId,
    speed: parsed.speed,
  })
  return readMediaBytes(media, subjectId, transformed.storagePath)
}
