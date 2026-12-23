/**
 * Fal list price for Mirelo SFX 2.0.
 * $0.015 per second of generated audio, per sample.
 * Two 10-second samples cost $0.30. return_speech is not billed.
 * Fal does not publish a round-up rule, so a quote uses the known duration.
 * A video quote clamps that duration to the known video length.
 */

import { roundDollars } from '../creditsMath.js'
import {
  MIRELO_SFX_20_NUM_SAMPLES_DEFAULT,
  MIRELO_SFX_20_NUM_SAMPLES_MAX,
  mireloSfx20DurationBounds,
} from './mirelo-sfx-2-0-fal-limits.js'

export const MIRELO_SFX_20_USD_PER_SECOND = 0.015

export type MireloSfx20Mode = 'text-to-audio' | 'video-to-audio' | 'video-to-video'

export function mireloSfx20BillableSeconds(input: {
  mode: MireloSfx20Mode
  duration?: number
  videoDurationSeconds?: number
}): number {
  const bounds = mireloSfx20DurationBounds(input.mode)
  const requested =
    typeof input.duration === 'number' && Number.isFinite(input.duration) && input.duration > 0
      ? Math.min(bounds.max, Math.max(bounds.min, input.duration))
      : bounds.fallback
  if (
    input.mode !== 'text-to-audio' &&
    typeof input.videoDurationSeconds === 'number' &&
    Number.isFinite(input.videoDurationSeconds) &&
    input.videoDurationSeconds > 0
  ) {
    return Math.min(requested, input.videoDurationSeconds)
  }
  return requested
}

export function mireloSfx20SampleCount(numSamples: unknown): number {
  if (typeof numSamples === 'number' && Number.isInteger(numSamples) && numSamples >= 1) {
    return Math.min(MIRELO_SFX_20_NUM_SAMPLES_MAX, numSamples)
  }
  if (typeof numSamples === 'string' && /^-?\d+$/.test(numSamples.trim())) {
    const parsed = Number(numSamples.trim())
    if (Number.isInteger(parsed) && parsed >= 1) return Math.min(MIRELO_SFX_20_NUM_SAMPLES_MAX, parsed)
  }
  return MIRELO_SFX_20_NUM_SAMPLES_DEFAULT
}

export function mireloSfx20CostUsd(input: {
  mode: MireloSfx20Mode
  duration?: number
  videoDurationSeconds?: number
  numSamples?: unknown
}): number {
  return roundDollars(
    mireloSfx20BillableSeconds(input) * mireloSfx20SampleCount(input.numSamples) * MIRELO_SFX_20_USD_PER_SECOND,
  )
}
