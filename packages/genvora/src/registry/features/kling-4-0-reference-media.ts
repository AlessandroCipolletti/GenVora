/**
 * Kling 4.0 reference-to-video reference clip limits (Fal OpenAPI).
 */

import { validateImageAspectRatioPixels } from '../imageInputAspectRatio.js'
import { videoInputExceedsMaxLongestSide } from '../videoInputProviderFit.js'
import type { VideoInputRestrictions } from '../types.js'
import {
  KLING_40_FAL_PROVIDER_VIDEO_RESTRICTIONS,
  KLING_40_FAL_REF_VIDEO_TOTAL_MAX_SECONDS,
  KLING_40_FAL_VIDEO_MAX_DURATION_TOLERANCE_SECONDS,
  KLING_40_FAL_VIDEO_MAX_FPS,
  KLING_40_FAL_VIDEO_MAX_SECONDS,
  KLING_40_FAL_VIDEO_MIN_FPS,
  KLING_40_FAL_VIDEO_MIN_SECONDS,
} from './kling-4-0-fal-limits.js'
import {
  KLING_40_FLASH_FAL_REF_VIDEO_MAX_SECONDS,
  KLING_40_FLASH_FAL_REF_VIDEO_MIN_SECONDS,
  KLING_40_FLASH_FAL_REF_VIDEO_TOTAL_MAX_SECONDS,
} from './kling-4-0-flash-limits.js'

export const KLING_40_REF_VIDEO_MIN_SECONDS = KLING_40_FAL_VIDEO_MIN_SECONDS
export const KLING_40_REF_VIDEO_MAX_SECONDS = KLING_40_FAL_VIDEO_MAX_SECONDS
export const KLING_40_REF_VIDEO_TOTAL_MAX_SECONDS =
  KLING_40_FAL_REF_VIDEO_TOTAL_MAX_SECONDS
export const KLING_40_REF_DURATION_TOLERANCE_SECONDS =
  KLING_40_FAL_VIDEO_MAX_DURATION_TOLERANCE_SECONDS

/** Per-model reference video duration bounds (Kling 4.0 vs Kling 4.0 Flash). */
export type Kling40ReferenceVideoLimits = {
  minSeconds: number
  maxSeconds: number
  totalMaxSeconds: number
}

export const KLING_40_REFERENCE_VIDEO_LIMITS: Kling40ReferenceVideoLimits = {
  minSeconds: KLING_40_REF_VIDEO_MIN_SECONDS,
  maxSeconds: KLING_40_REF_VIDEO_MAX_SECONDS,
  totalMaxSeconds: KLING_40_REF_VIDEO_TOTAL_MAX_SECONDS,
}

export const KLING_40_FLASH_REFERENCE_VIDEO_LIMITS: Kling40ReferenceVideoLimits =
  {
    minSeconds: KLING_40_FLASH_FAL_REF_VIDEO_MIN_SECONDS,
    maxSeconds: KLING_40_FLASH_FAL_REF_VIDEO_MAX_SECONDS,
    totalMaxSeconds: KLING_40_FLASH_FAL_REF_VIDEO_TOTAL_MAX_SECONDS,
  }

export type Kling40ReferenceVideoClipMeta = {
  durationSeconds?: number
  frameRate?: number
  width?: number
  height?: number
}

export type Kling40ReferenceMediaIssue =
  | 'clip_too_short'
  | 'clip_too_long'
  | 'videos_total'
  | 'video_fps_too_low'
  | 'video_fps_too_high'
  | 'video_resolution_too_low'
  | 'video_resolution_too_high'
  | 'video_aspect_out_of_range'

function knownDuration(
  clip: Kling40ReferenceVideoClipMeta | undefined,
): number | null {
  const seconds = clip?.durationSeconds
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null
  return seconds
}

function clipDurationIssue(
  clips: Kling40ReferenceVideoClipMeta[] | undefined,
  limits: Kling40ReferenceVideoLimits,
): 'clip_too_short' | 'clip_too_long' | null {
  const min = limits.minSeconds - KLING_40_REF_DURATION_TOLERANCE_SECONDS
  const max = limits.maxSeconds + KLING_40_REF_DURATION_TOLERANCE_SECONDS
  for (const clip of clips ?? []) {
    const seconds = knownDuration(clip)
    if (seconds == null) continue
    if (seconds < min) return 'clip_too_short'
    if (seconds > max) return 'clip_too_long'
  }
  return null
}

function totalSeconds(
  clips: Kling40ReferenceVideoClipMeta[] | undefined,
): number {
  return (clips ?? []).reduce(
    (sum, clip) => sum + (knownDuration(clip) ?? 0),
    0,
  )
}

function clipProviderVideoIssue(
  clip: Kling40ReferenceVideoClipMeta,
  rules: VideoInputRestrictions,
): Exclude<
  Kling40ReferenceMediaIssue,
  'clip_too_short' | 'clip_too_long' | 'videos_total'
> | null {
  const fps = clip.frameRate
  if (
    fps != null &&
    Number.isFinite(fps) &&
    fps > 0 &&
    rules.minFrameRate != null &&
    fps < rules.minFrameRate
  ) {
    return 'video_fps_too_low'
  }
  if (
    fps != null &&
    Number.isFinite(fps) &&
    fps > 0 &&
    rules.maxFrameRate != null &&
    fps > rules.maxFrameRate
  ) {
    return 'video_fps_too_high'
  }

  const w = clip.width
  const h = clip.height
  const hasDims =
    w != null &&
    h != null &&
    Number.isFinite(w) &&
    Number.isFinite(h) &&
    w > 0 &&
    h > 0

  if (hasDims) {
    const minW = rules.minWidth
    const minH = rules.minHeight
    if (
      (minW != null && minW > 0 && w < minW) ||
      (minH != null && minH > 0 && h < minH)
    ) {
      return 'video_resolution_too_low'
    }
    if (
      videoInputExceedsMaxLongestSide(w, h, rules.maxInputLongestSidePixels)
    ) {
      return 'video_resolution_too_high'
    }
    const minAr = rules.minAspectRatioWidthOverHeight
    const maxAr = rules.maxAspectRatioWidthOverHeight
    if (
      minAr != null &&
      maxAr != null &&
      Number.isFinite(minAr) &&
      Number.isFinite(maxAr) &&
      !validateImageAspectRatioPixels(w, h, minAr, maxAr)
    ) {
      return 'video_aspect_out_of_range'
    }
  }

  return null
}

export function getKling40ReferenceMediaIssue(
  input: {
    referenceVideos?: Kling40ReferenceVideoClipMeta[]
  },
  limits: Kling40ReferenceVideoLimits = KLING_40_REFERENCE_VIDEO_LIMITS,
): Kling40ReferenceMediaIssue | null {
  const durationIssue = clipDurationIssue(input.referenceVideos, limits)
  if (durationIssue) return durationIssue

  const rules = KLING_40_FAL_PROVIDER_VIDEO_RESTRICTIONS
  for (const clip of input.referenceVideos ?? []) {
    const providerIssue = clipProviderVideoIssue(clip, rules)
    if (providerIssue) return providerIssue
  }

  const maxTotal =
    limits.totalMaxSeconds + KLING_40_REF_DURATION_TOLERANCE_SECONDS
  if (totalSeconds(input.referenceVideos) > maxTotal) return 'videos_total'
  return null
}

export function kling40ReferenceVideoFpsBoundsForMessages(): {
  minFps: number
  maxFps: number
} {
  return {
    minFps: KLING_40_FAL_VIDEO_MIN_FPS,
    maxFps: KLING_40_FAL_VIDEO_MAX_FPS,
  }
}
