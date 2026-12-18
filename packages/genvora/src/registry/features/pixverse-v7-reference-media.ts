/**
 * PixVerse V7 reference clips.
 * Each video or audio clip is 3–30 seconds. Each modality totals at most 30 seconds.
 * Billable video input rounds the combined duration up once, not per clip.
 */

import {
  PIXVERSE_V7_FAL_REF_CLIP_MAX_SECONDS,
  PIXVERSE_V7_FAL_REF_CLIP_MIN_SECONDS,
  PIXVERSE_V7_FAL_REF_DURATION_TOLERANCE_SECONDS,
  PIXVERSE_V7_FAL_REF_TOTAL_MAX_SECONDS,
} from './pixverse-v7-fal-limits.js'

export type PixverseV7ReferenceClipMeta = {
  durationSeconds?: number
}

export type PixverseV7ReferenceMediaIssue =
  | 'clip_too_short'
  | 'clip_too_long'
  | 'videos_total'
  | 'audios_total'

function knownDuration(clip: PixverseV7ReferenceClipMeta | undefined): number | null {
  const seconds = clip?.durationSeconds
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null
  return seconds
}

function clipIssue(
  clips: PixverseV7ReferenceClipMeta[] | undefined,
): PixverseV7ReferenceMediaIssue | null {
  const min = PIXVERSE_V7_FAL_REF_CLIP_MIN_SECONDS - PIXVERSE_V7_FAL_REF_DURATION_TOLERANCE_SECONDS
  const max = PIXVERSE_V7_FAL_REF_CLIP_MAX_SECONDS + PIXVERSE_V7_FAL_REF_DURATION_TOLERANCE_SECONDS
  for (const clip of clips ?? []) {
    const seconds = knownDuration(clip)
    if (seconds == null) continue
    if (seconds < min) return 'clip_too_short'
    if (seconds > max) return 'clip_too_long'
  }
  return null
}

function totalSeconds(clips: PixverseV7ReferenceClipMeta[] | undefined): number {
  return (clips ?? []).reduce((sum, clip) => sum + (knownDuration(clip) ?? 0), 0)
}

export function getPixverseV7ReferenceMediaIssue(input: {
  referenceVideos?: PixverseV7ReferenceClipMeta[]
  referenceAudios?: PixverseV7ReferenceClipMeta[]
}): PixverseV7ReferenceMediaIssue | null {
  const videoClip = clipIssue(input.referenceVideos)
  if (videoClip) return videoClip
  const audioClip = clipIssue(input.referenceAudios)
  if (audioClip) return audioClip
  const maxTotal = PIXVERSE_V7_FAL_REF_TOTAL_MAX_SECONDS + PIXVERSE_V7_FAL_REF_DURATION_TOLERANCE_SECONDS
  if (totalSeconds(input.referenceVideos) > maxTotal) return 'videos_total'
  if (totalSeconds(input.referenceAudios) > maxTotal) return 'audios_total'
  return null
}

/** Fal rounds the sum of reference-video durations up once. */
export function pixverseV7BillableReferenceVideoSeconds(totalSeconds: number): number {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return 0
  return Math.ceil(totalSeconds)
}
