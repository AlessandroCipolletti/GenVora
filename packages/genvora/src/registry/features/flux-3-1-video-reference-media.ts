/**
 * FLUX 3.1 Video accepts 1 to 8 references across images, videos, and audio.
 * Audio clips may be 60 seconds. Fal uses the first 20 seconds of each clip.
 */

import {
  FLUX_31_VIDEO_IMAGE_MAX_FILE_BYTES,
  FLUX_31_VIDEO_REF_AUDIO_MAX_FILE_BYTES,
  FLUX_31_VIDEO_REF_AUDIO_MAX_SECONDS,
  FLUX_31_VIDEO_REF_TOTAL_MAX,
  FLUX_31_VIDEO_REF_VIDEO_MAX_FILE_BYTES,
} from './flux-3-1-video-fal-limits.js'

export type Flux31VideoReferenceMedia = {
  durationSeconds?: number
  fileSizeBytes?: number
}

export type Flux31VideoReferenceIssue =
  | 'too_many'
  | 'audio_too_long'
  | 'image_too_large'
  | 'video_too_large'
  | 'audio_too_large'

function knownNumber(value: number | undefined): number | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null
  return value
}

function fileTooLarge(items: Flux31VideoReferenceMedia[] | undefined, maxBytes: number): boolean {
  return (items ?? []).some((item) => {
    const bytes = knownNumber(item.fileSizeBytes)
    return bytes != null && bytes > maxBytes
  })
}

export function getFlux31VideoReferenceIssue(input: {
  referenceImages?: Flux31VideoReferenceMedia[]
  referenceVideos?: Flux31VideoReferenceMedia[]
  referenceAudios?: Flux31VideoReferenceMedia[]
}): Flux31VideoReferenceIssue | null {
  const total =
    (input.referenceImages?.length ?? 0) +
    (input.referenceVideos?.length ?? 0) +
    (input.referenceAudios?.length ?? 0)
  if (total > FLUX_31_VIDEO_REF_TOTAL_MAX) return 'too_many'
  if (fileTooLarge(input.referenceImages, FLUX_31_VIDEO_IMAGE_MAX_FILE_BYTES)) return 'image_too_large'
  if (fileTooLarge(input.referenceVideos, FLUX_31_VIDEO_REF_VIDEO_MAX_FILE_BYTES)) return 'video_too_large'
  if (fileTooLarge(input.referenceAudios, FLUX_31_VIDEO_REF_AUDIO_MAX_FILE_BYTES)) return 'audio_too_large'
  for (const clip of input.referenceAudios ?? []) {
    const seconds = knownNumber(clip.durationSeconds)
    if (seconds != null && seconds > FLUX_31_VIDEO_REF_AUDIO_MAX_SECONDS) return 'audio_too_long'
  }
  return null
}
