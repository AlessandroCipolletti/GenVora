/**
 * Shared MiniMax H3 / H3 Max reference-to-video caps.
 * Each reference video or audio is 2–15s, and each modality totals at most 15s.
 */

export const MINIMAX_REF_IMAGES_MAX = 9
export const MINIMAX_REF_VIDEOS_MAX = 3
export const MINIMAX_REF_AUDIOS_MAX = 3
export const MINIMAX_REF_CLIP_MIN_SECONDS = 2
export const MINIMAX_REF_CLIP_MAX_SECONDS = 15
export const MINIMAX_REF_TOTAL_MAX_SECONDS = 15
export const MINIMAX_REF_DURATION_TOLERANCE_SECONDS = 0.05

export type MinimaxReferenceClipMeta = {
  durationSeconds?: number
}

export type MinimaxReferenceMediaIssue =
  | 'clip_too_short'
  | 'clip_too_long'
  | 'videos_total'
  | 'audios_total'

function knownDuration(
  clip: MinimaxReferenceClipMeta | undefined,
): number | null {
  const seconds = clip?.durationSeconds
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null
  return seconds
}

function clipIssue(
  clips: MinimaxReferenceClipMeta[] | undefined,
): MinimaxReferenceMediaIssue | null {
  const min =
    MINIMAX_REF_CLIP_MIN_SECONDS - MINIMAX_REF_DURATION_TOLERANCE_SECONDS
  const max =
    MINIMAX_REF_CLIP_MAX_SECONDS + MINIMAX_REF_DURATION_TOLERANCE_SECONDS
  for (const clip of clips ?? []) {
    const seconds = knownDuration(clip)
    if (seconds == null) continue
    if (seconds < min) return 'clip_too_short'
    if (seconds > max) return 'clip_too_long'
  }
  return null
}

function totalSeconds(clips: MinimaxReferenceClipMeta[] | undefined): number {
  return (clips ?? []).reduce(
    (sum, clip) => sum + (knownDuration(clip) ?? 0),
    0,
  )
}

export function getMinimaxReferenceMediaIssue(input: {
  referenceVideos?: MinimaxReferenceClipMeta[]
  referenceAudios?: MinimaxReferenceClipMeta[]
}): MinimaxReferenceMediaIssue | null {
  const videoClip = clipIssue(input.referenceVideos)
  if (videoClip) return videoClip
  const audioClip = clipIssue(input.referenceAudios)
  if (audioClip) return audioClip
  const maxTotal =
    MINIMAX_REF_TOTAL_MAX_SECONDS + MINIMAX_REF_DURATION_TOLERANCE_SECONDS
  if (totalSeconds(input.referenceVideos) > maxTotal) return 'videos_total'
  if (totalSeconds(input.referenceAudios) > maxTotal) return 'audios_total'
  return null
}
