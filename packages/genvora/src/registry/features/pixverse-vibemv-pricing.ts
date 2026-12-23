/**
 * Fal list prices for PixVerse VibeMV.
 * https://fal.ai/models/pixverse/music-video/vibemv
 * Audio is billed in whole seconds, rounded up, with a 10-second minimum and a 6-minute maximum.
 */

import {
  PIXVERSE_VIBEMV_AUDIO_MAX_SECONDS,
  PIXVERSE_VIBEMV_AUDIO_MIN_SECONDS,
} from './pixverse-vibemv-fal-limits.js'

export type PixverseVibeMvResolution = '720p' | '1080p'

export const PIXVERSE_VIBEMV_USD_PER_SECOND: Record<PixverseVibeMvResolution, number> = {
  '720p': 0.06,
  '1080p': 0.09,
}

export function pixverseVibeMvUsdPerSecond(resolution: PixverseVibeMvResolution): number {
  return PIXVERSE_VIBEMV_USD_PER_SECOND[resolution]
}

/** Whole seconds Fal bills for a known audio length. A host quote without duration uses the 10-second minimum. */
export function pixverseVibeMvBillableSeconds(durationSeconds: number | undefined): number {
  if (durationSeconds == null || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return PIXVERSE_VIBEMV_AUDIO_MIN_SECONDS
  }
  const rounded = Math.ceil(durationSeconds)
  if (rounded < PIXVERSE_VIBEMV_AUDIO_MIN_SECONDS) return PIXVERSE_VIBEMV_AUDIO_MIN_SECONDS
  if (rounded > PIXVERSE_VIBEMV_AUDIO_MAX_SECONDS) return PIXVERSE_VIBEMV_AUDIO_MAX_SECONDS
  return rounded
}
