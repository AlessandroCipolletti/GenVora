/**
 * HappyWan reference clips (non-Prime).
 */

import {
  HAPPY_WAN_REF_AUDIO_MAX_FILE_BYTES,
  HAPPY_WAN_REF_CLIP_MAX_SECONDS,
  HAPPY_WAN_REF_CLIP_MIN_SECONDS,
  HAPPY_WAN_REF_DURATION_TOLERANCE_SECONDS,
  HAPPY_WAN_REF_TOTAL_MAX_SECONDS,
  HAPPY_WAN_REF_VIDEO_MAX_FILE_BYTES,
  HAPPY_WAN_REF_VIDEO_MAX_FPS,
  HAPPY_WAN_REF_VIDEO_MIN_FPS,
} from './happy-wan-fal-limits.js'

export type HappyWanReferenceClip = {
  durationSeconds?: number
  fileSizeBytes?: number
  frameRate?: number
}

export type HappyWanReferenceMediaIssue =
  | 'clip_too_short'
  | 'clip_too_long'
  | 'videos_total'
  | 'audios_total'
  | 'video_too_large'
  | 'audio_too_large'
  | 'fps_out_of_range'

function knownNumber(value: number | undefined): number | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null
  return value
}

function durationIssue(clips: HappyWanReferenceClip[] | undefined): HappyWanReferenceMediaIssue | null {
  const min = HAPPY_WAN_REF_CLIP_MIN_SECONDS - HAPPY_WAN_REF_DURATION_TOLERANCE_SECONDS
  const max = HAPPY_WAN_REF_CLIP_MAX_SECONDS + HAPPY_WAN_REF_DURATION_TOLERANCE_SECONDS
  for (const clip of clips ?? []) {
    const seconds = knownNumber(clip.durationSeconds)
    if (seconds == null) continue
    if (seconds < min) return 'clip_too_short'
    if (seconds > max) return 'clip_too_long'
  }
  return null
}

function totalSeconds(clips: HappyWanReferenceClip[] | undefined): number {
  return (clips ?? []).reduce((sum, clip) => sum + (knownNumber(clip.durationSeconds) ?? 0), 0)
}

export function getHappyWanReferenceMediaIssue(input: {
  sourceVideo?: HappyWanReferenceClip
  referenceVideos?: HappyWanReferenceClip[]
  referenceAudios?: HappyWanReferenceClip[]
}): HappyWanReferenceMediaIssue | null {
  const videos = input.sourceVideo ? [input.sourceVideo, ...(input.referenceVideos ?? [])] : input.referenceVideos
  const videoDuration = durationIssue(videos)
  if (videoDuration) return videoDuration
  const audioDuration = durationIssue(input.referenceAudios)
  if (audioDuration) return audioDuration
  const maxTotal = HAPPY_WAN_REF_TOTAL_MAX_SECONDS + HAPPY_WAN_REF_DURATION_TOLERANCE_SECONDS
  if (totalSeconds(videos) > maxTotal) return 'videos_total'
  if (totalSeconds(input.referenceAudios) > maxTotal) return 'audios_total'
  for (const clip of videos ?? []) {
    const bytes = knownNumber(clip.fileSizeBytes)
    if (bytes != null && bytes > HAPPY_WAN_REF_VIDEO_MAX_FILE_BYTES) return 'video_too_large'
    const fps = knownNumber(clip.frameRate)
    if (fps != null && (fps < HAPPY_WAN_REF_VIDEO_MIN_FPS || fps > HAPPY_WAN_REF_VIDEO_MAX_FPS)) {
      return 'fps_out_of_range'
    }
  }
  for (const clip of input.referenceAudios ?? []) {
    const bytes = knownNumber(clip.fileSizeBytes)
    if (bytes != null && bytes > HAPPY_WAN_REF_AUDIO_MAX_FILE_BYTES) return 'audio_too_large'
  }
  return null
}