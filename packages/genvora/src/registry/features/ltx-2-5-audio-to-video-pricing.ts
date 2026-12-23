/**
 * Fal list prices for LTX 2.5 audio-to-video.
 * Pro: $0.17 per second of input audio at 1080p.
 * Fast: $0.13 per second of input audio at 1080p.
 * Native audio is included. Fal does not publish a round-up rule, so a quote uses the known duration.
 * A host quote without duration uses the 2-second minimum.
 */

import { LTX_25_A2V_AUDIO_MIN_SECONDS } from './ltx-2-5-audio-to-video-fal-limits.js'

export type Ltx25AudioToVideoVariant = 'pro' | 'fast'

export const LTX_25_A2V_USD_PER_SECOND: Record<Ltx25AudioToVideoVariant, number> = {
  pro: 0.17,
  fast: 0.13,
}

export function ltx25AudioToVideoUsdPerSecond(variant: Ltx25AudioToVideoVariant): number {
  return LTX_25_A2V_USD_PER_SECOND[variant]
}

export function ltx25AudioToVideoBillableSeconds(durationSeconds: number | undefined): number {
  if (durationSeconds == null || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return LTX_25_A2V_AUDIO_MIN_SECONDS
  }
  return durationSeconds
}
