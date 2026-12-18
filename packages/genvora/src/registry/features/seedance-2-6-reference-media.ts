/**
 * Seedance 2.6 reference clips.
 * Each video or audio clip is 1.8–30.2 seconds. Each modality totals at most 30.2 seconds.
 * Images, videos, and audios together stay at or under 50 files.
 */

import {
  SEEDANCE_26_REF_AUDIOS_MAX,
  SEEDANCE_26_REF_AUDIO_MAX_FILE_BYTES,
  SEEDANCE_26_REF_CLIP_MAX_SECONDS,
  SEEDANCE_26_REF_CLIP_MIN_SECONDS,
  SEEDANCE_26_REF_DURATION_TOLERANCE_SECONDS,
  SEEDANCE_26_REF_IMAGES_MAX,
  SEEDANCE_26_REF_IMAGE_MAX_FILE_BYTES,
  SEEDANCE_26_REF_TOTAL_MAX,
  SEEDANCE_26_REF_TOTAL_MAX_SECONDS,
  SEEDANCE_26_REF_VIDEOS_MAX,
  SEEDANCE_26_REF_VIDEO_MAX_ASPECT,
  SEEDANCE_26_REF_VIDEO_MAX_FILE_BYTES,
  SEEDANCE_26_REF_VIDEO_MAX_FPS,
  SEEDANCE_26_REF_VIDEO_MAX_SIDE_PX,
  SEEDANCE_26_REF_VIDEO_MIN_ASPECT,
  SEEDANCE_26_REF_VIDEO_MIN_FPS,
  SEEDANCE_26_REF_VIDEO_MIN_SIDE_PX,
} from './seedance-2-6-fal-limits.js'

export type Seedance26ReferenceClip = {
  durationSeconds?: number
  fileSizeBytes?: number
  frameRate?: number
  width?: number
  height?: number
}

export type Seedance26ReferenceMediaIssue =
  | 'too_many'
  | 'clip_too_short'
  | 'clip_too_long'
  | 'videos_total'
  | 'audios_total'
  | 'image_too_large'
  | 'video_too_large'
  | 'audio_too_large'
  | 'fps_out_of_range'
  | 'dimensions'
  | 'aspect_ratio'

function knownNumber(value: number | undefined): number | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null
  return value
}

function durationIssue(clips: Seedance26ReferenceClip[] | undefined): Seedance26ReferenceMediaIssue | null {
  const min = SEEDANCE_26_REF_CLIP_MIN_SECONDS - SEEDANCE_26_REF_DURATION_TOLERANCE_SECONDS
  const max = SEEDANCE_26_REF_CLIP_MAX_SECONDS + SEEDANCE_26_REF_DURATION_TOLERANCE_SECONDS
  for (const clip of clips ?? []) {
    const seconds = knownNumber(clip.durationSeconds)
    if (seconds == null) continue
    if (seconds < min) return 'clip_too_short'
    if (seconds > max) return 'clip_too_long'
  }
  return null
}

function totalSeconds(clips: Seedance26ReferenceClip[] | undefined): number {
  return (clips ?? []).reduce((sum, clip) => sum + (knownNumber(clip.durationSeconds) ?? 0), 0)
}

function fileTooLarge(clips: Seedance26ReferenceClip[] | undefined, maxBytes: number): boolean {
  return (clips ?? []).some((clip) => {
    const bytes = knownNumber(clip.fileSizeBytes)
    return bytes != null && bytes > maxBytes
  })
}

function videoFrameIssue(clips: Seedance26ReferenceClip[] | undefined): Seedance26ReferenceMediaIssue | null {
  for (const clip of clips ?? []) {
    const fps = knownNumber(clip.frameRate)
    if (fps != null && (fps < SEEDANCE_26_REF_VIDEO_MIN_FPS || fps > SEEDANCE_26_REF_VIDEO_MAX_FPS)) {
      return 'fps_out_of_range'
    }
    const width = knownNumber(clip.width)
    const height = knownNumber(clip.height)
    if (
      (width != null && (width < SEEDANCE_26_REF_VIDEO_MIN_SIDE_PX || width > SEEDANCE_26_REF_VIDEO_MAX_SIDE_PX)) ||
      (height != null && (height < SEEDANCE_26_REF_VIDEO_MIN_SIDE_PX || height > SEEDANCE_26_REF_VIDEO_MAX_SIDE_PX))
    ) {
      return 'dimensions'
    }
    if (width != null && height != null) {
      const ratio = width / height
      if (ratio < SEEDANCE_26_REF_VIDEO_MIN_ASPECT || ratio > SEEDANCE_26_REF_VIDEO_MAX_ASPECT) {
        return 'aspect_ratio'
      }
    }
  }
  return null
}

export function getSeedance26ReferenceMediaIssue(input: {
  referenceImages?: Seedance26ReferenceClip[]
  referenceVideos?: Seedance26ReferenceClip[]
  referenceAudios?: Seedance26ReferenceClip[]
}): Seedance26ReferenceMediaIssue | null {
  const images = input.referenceImages?.length ?? 0
  const videos = input.referenceVideos?.length ?? 0
  const audios = input.referenceAudios?.length ?? 0
  if (
    images > SEEDANCE_26_REF_IMAGES_MAX ||
    videos > SEEDANCE_26_REF_VIDEOS_MAX ||
    audios > SEEDANCE_26_REF_AUDIOS_MAX ||
    images + videos + audios > SEEDANCE_26_REF_TOTAL_MAX
  ) {
    return 'too_many'
  }
  const videoDuration = durationIssue(input.referenceVideos)
  if (videoDuration) return videoDuration
  const audioDuration = durationIssue(input.referenceAudios)
  if (audioDuration) return audioDuration
  const maxTotal = SEEDANCE_26_REF_TOTAL_MAX_SECONDS + SEEDANCE_26_REF_DURATION_TOLERANCE_SECONDS
  if (totalSeconds(input.referenceVideos) > maxTotal) return 'videos_total'
  if (totalSeconds(input.referenceAudios) > maxTotal) return 'audios_total'
  if (fileTooLarge(input.referenceImages, SEEDANCE_26_REF_IMAGE_MAX_FILE_BYTES)) return 'image_too_large'
  if (fileTooLarge(input.referenceVideos, SEEDANCE_26_REF_VIDEO_MAX_FILE_BYTES)) return 'video_too_large'
  if (fileTooLarge(input.referenceAudios, SEEDANCE_26_REF_AUDIO_MAX_FILE_BYTES)) return 'audio_too_large'
  return videoFrameIssue(input.referenceVideos)
}
